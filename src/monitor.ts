import type { Context } from '@deepseek-ai/cordis'
import type { Category, Reminder } from './settings.js'

// Only the fields needed from dsh's host events. Never inspect the conversation text.
interface Session {
  header: { cwd?: string; origin?: string }
}

interface Request {
  agent?: { session: Session }
  signal?: AbortSignal
}

type Questions = Request & { questions: { intent?: { kind: string } }[] }
type Next = () => Promise<unknown>

type SessionEvent =
  | { type: 'turn/start'; data: { turn: number } }
  | { type: 'assistant/message'; data: { turn: number; interrupted?: boolean } }
  | { type: 'user/message'; data: { source: { kind: string } } }
  | { type: 'goal/change'; data: { operation: string; goal?: { phase: string } } }
  | { type: 'turn/end'; data: { turn: number; reason: { kind: string } } }

declare module '@deepseek-ai/cordis' {
  interface Events {
    'approval/request'(request: Request, next: Next): Promise<unknown>
    'user-questions/request'(request: Questions, next: Next): Promise<unknown>
    'session/event'(session: Session, event: SessionEvent): void
    'session/disposed'(session: Session): void
    'agent/status'(event: { agent: { session: Session }; status: 'idle' | 'running' }): void
  }
}

interface Activity {
  turn?: number
  replied?: boolean
  activeGoal?: boolean
  goalReported?: boolean
  completed?: boolean
  timer?: NodeJS.Timeout
}

function projectName(session?: Session): string | undefined {
  return session?.header.cwd?.split(/[/\\]/).filter(Boolean).at(-1)?.slice(0, 64)
}

export function monitor(ctx: Context, send: (reminder: Reminder) => void) {
  const activity = new Map<Session, Activity>()
  const waiting = new Map<NodeJS.Timeout, Session | undefined>()

  // A fast decision can be automatic. Let the real answerer run immediately,
  // keeping only a short-lived timer while its promise is pending.
  async function observe(request: Request, next: Next, category: Category, text: string) {
    const session = request.agent?.session
    const timer = setTimeout(() => {
      waiting.delete(timer)
      if (!request.signal?.aborted) send({ category, text, project: projectName(session) })
    }, 500)
    waiting.set(timer, session)
    try {
      return await next()
    } finally {
      clearTimeout(timer)
      waiting.delete(timer)
    }
  }

  ctx.on('approval/request', (request, next) =>
    observe(request, next, 'approval', '有操作需要你授权'), { prepend: true })

  ctx.on('user-questions/request', (request, next) => {
    const kind = request.questions[0]?.intent?.kind
    if (kind === 'plan-review') return observe(request, next, 'approval', '有计划等待你审阅')
    if (kind === 'approval') return observe(request, next, 'approval', '有操作需要你授权')
    return observe(request, next, 'question', '有问题等待你回答')
  }, { prepend: true })

  ctx.on('session/event', (session, event) => {
    if (session.header.origin === 'subagent') return
    if (event.type === 'turn/start' || event.type === 'goal/change') {
      if (!activity.has(session)) activity.set(session, {})
    }
    const state = activity.get(session)
    if (!state) return

    const report = (category: Category, text: string) =>
      send({ category, text, project: projectName(session) })

    switch (event.type) {
      case 'turn/start':
        clearTimeout(state.timer)
        state.turn = event.data.turn
        state.replied = state.completed = state.goalReported = false
        break
      case 'user/message':
        if (event.data.source.kind === 'goal') state.activeGoal = true
        break
      case 'assistant/message':
        if (state.turn === event.data.turn && !event.data.interrupted) state.replied = true
        break
      case 'goal/change': {
        clearTimeout(state.timer)
        state.completed = false
        state.activeGoal = event.data.goal?.phase === 'active'
        const { operation } = event.data
        if (operation === 'complete' || operation === 'block') {
          state.goalReported = true
          if (operation === 'complete') report('success', '目标已完成')
          else report('error', '目标受阻，需要你查看')
        }
        break
      }
      case 'turn/end':
        if (state.turn !== event.data.turn) return
        state.turn = undefined
        // The goal driver can stop without emitting a durable goal/change.
        // A future goal round will identify itself again via user/message.
        if (['error', 'aborted', 'max-tokens'].includes(event.data.reason.kind)) state.activeGoal = false
        switch (event.data.reason.kind) {
          case 'completed':
            state.completed = state.replied && !state.activeGoal && !state.goalReported
            break
          case 'error':
            report('error', '执行失败，请查看会话')
            break
          case 'blocked':
            if (!state.goalReported) report('error', '本轮执行受阻')
            break
          case 'max-tokens':
            report('error', '本轮已达到输出上限')
            break
          // User cancellations, recovery markers and forks are silent.
        }
        break
    }
  })

  ctx.on('agent/status', ({ agent: { session }, status }) => {
    const state = activity.get(session)
    if (!state) return
    if (status === 'running') clearTimeout(state.timer)
    if (status !== 'idle' || !state.completed) return
    state.completed = false
    // A queued follow-up can immediately wake an idle agent.
    state.timer = setTimeout(() => {
      send({ category: 'success', text: '本轮回复已结束', project: projectName(session) })
    }, 800)
  })

  ctx.on('session/disposed', session => {
    clearTimeout(activity.get(session)?.timer)
    activity.delete(session)
    for (const [timer, owner] of waiting) {
      if (owner !== session) continue
      clearTimeout(timer)
      waiting.delete(timer)
    }
  })
  ctx.effect(() => () => {
    for (const timer of waiting.keys()) clearTimeout(timer)
    for (const state of activity.values()) clearTimeout(state.timer)
    waiting.clear()
    activity.clear()
  }, 'dsh-nudge: cancel pending reminders')
}
