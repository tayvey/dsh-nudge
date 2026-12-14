import assert from 'node:assert/strict'
import test from 'node:test'
import { Context } from '@deepseek-ai/cordis'
import { monitor } from '../lib/monitor.js'

function fixture(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const ctx = new Context()
  const session = { header: { cwd: 'C:\\代码\\项目 A' } }
  const events = []
  const tick = ms => t.mock.timers.tick(ms)
  const emit = (type, data, target = session) => ctx.emit('session/event', target, { type, data })
  const status = (status, target = session) => ctx.emit('agent/status', { agent: { session: target }, status })
  const start = (turn, target = session) => {
    status('running', target)
    emit('turn/start', { turn }, target)
  }
  const finish = (turn, kind = 'completed', target = session) => {
    emit('turn/end', { turn, reason: { kind } }, target)
    status('idle', target)
  }
  t.after(() => ctx.fiber.dispose())
  return { ctx, session, events, tick, emit, status, start, finish, mount: () => monitor(ctx, e => events.push(e)) }
}

test('approvals, plan reviews and question batches are observed once without deciding them', async t => {
  const { ctx, session, events, tick, mount } = fixture(t)
  let answer
  // An existing answerer does not call next, just like a UI claiming a request.
  ctx.on('approval/request', () => new Promise(resolve => { answer = resolve }))
  mount()
  const pending = ctx.waterfall('approval/request', { agent: { session } }, assert.fail)
  tick(499)
  assert.equal(events.length, 0)
  tick(1)
  assert.deepEqual(events.map(e => [e.category, e.project]), [['approval', '项目 A']])
  answer('rejected')
  assert.equal(await pending, 'rejected')

  for (const [kind, category] of [['plan-review', 'approval'], ['approval', 'approval'], [undefined, 'question']]) {
    const result = { answers: [] }
    const before = events.length
    const questions = kind ? [{ intent: { kind } }] : [{}, {}]
    const request = ctx.waterfall('user-questions/request', { questions },
      () => new Promise(resolve => { answer = resolve }))
    tick(2500)
    assert.equal(events.length, before + 1)
    assert.equal(events.at(-1).category, category)
    answer(result)
    assert.equal(await request, result)
  }
})

test('automatic decisions, aborted requests and throwing answerers stay silent', async t => {
  const { ctx, events, tick, mount } = fixture(t)
  mount()
  assert.equal(await ctx.waterfall('approval/request', {}, async () => 'allowed-once'), 'allowed-once')
  await assert.rejects(ctx.waterfall('approval/request', {}, () => { throw Error('unavailable') }), /unavailable/)
  const abort = new AbortController()
  const { promise, resolve } = Promise.withResolvers()
  const pending = ctx.waterfall('user-questions/request', { questions: [{}], signal: abort.signal }, () => promise)
  abort.abort()
  tick(1000)
  resolve('cancelled')
  assert.equal(await pending, 'cancelled')
  assert.deepEqual(events, [])
})

test('only a completed reply followed by sustained idle emits success', t => {
  const { events, tick, emit, start, finish, status, mount } = fixture(t)
  mount()
  start(1)
  finish(1)
  tick(2000)
  start(2)
  emit('assistant/message', { turn: 2 })
  finish(2)
  tick(400)
  start(3)
  emit('assistant/message', { turn: 3 })
  emit('turn/end', { turn: 3, reason: { kind: 'completed' } })
  tick(1200)
  assert.equal(events.length, 0)
  status('idle')
  tick(800)
  assert.deepEqual(events.map(e => e.category), ['success'])
})

test('goal continuation suppresses intermediate success and terminal changes take precedence', t => {
  const { events, tick, emit, start, finish, mount } = fixture(t)
  mount()
  start(1)
  emit('user/message', { source: { kind: 'goal' } })
  emit('assistant/message', { turn: 1 })
  finish(1)
  tick(1000)
  start(2)
  emit('goal/change', { operation: 'complete', goal: { phase: 'complete' } })
  emit('assistant/message', { turn: 2 })
  finish(2)
  tick(1000)
  start(3)
  emit('goal/change', { operation: 'block', goal: { phase: 'blocked' } })
  finish(3, 'blocked')
  tick(1000)
  assert.deepEqual(events.map(e => e.category), ['success', 'error'])
  assert.match(events[0].text, /目标/)
})

test('a halted goal does not suppress later replies in the same session', t => {
  const { events, tick, emit, start, finish, mount } = fixture(t)
  mount()
  start(1)
  emit('goal/change', { operation: 'create', goal: { phase: 'active' } })
  finish(1, 'max-tokens')
  start(2)
  emit('assistant/message', { turn: 2 })
  finish(2)
  tick(800)
  assert.deepEqual(events.map(e => e.category), ['error', 'success'])
})

test('errors, limits and blocked turns notify, cancellation and subagent results do not', t => {
  const { events, tick, start, finish, mount } = fixture(t)
  mount()
  const child = { header: { origin: 'subagent' } }
  start(1, child)
  finish(1, 'error', child)
  for (const [turn, kind] of ['error', 'blocked', 'max-tokens', 'aborted', 'forked', 'interrupted'].entries()) {
    start(turn)
    finish(turn, kind)
  }
  tick(2000)
  assert.deepEqual(events.map(e => e.category), ['error', 'error', 'error'])
  assert.equal(new Set(events.map(e => e.text)).size, 3)
})

test('session disposal and plugin unloading cancel pending reminders', async t => {
  const { ctx, session, events, tick, emit, start, finish, mount } = fixture(t)
  mount()
  start(1)
  emit('assistant/message', { turn: 1 })
  finish(1)
  ctx.emit('session/disposed', session)
  tick(1000)
  const { promise, resolve } = Promise.withResolvers()
  const pending = ctx.waterfall('approval/request', {}, () => promise)
  await ctx.fiber.dispose()
  tick(1000)
  resolve('cancelled')
  await pending
  assert.deepEqual(events, [])
})
