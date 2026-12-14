import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { monitor } from './monitor.js'
import { entryId, outputFor, type LiveConfig } from './settings.js'
import { notifyWindows } from './windows.js'

export const name = entryId

function toggle(description: string) {
  return Schema.boolean().description(description).default(true).volatile()
}

export const Config = Schema.object({
  successSound: toggle('完成 · 提示音'),
  successToast: toggle('完成 · Windows 通知'),
  approvalSound: toggle('审批 · 提示音'),
  approvalToast: toggle('审批 · Windows 通知'),
  questionSound: toggle('提问 · 提示音'),
  questionToast: toggle('提问 · Windows 通知'),
  errorSound: toggle('异常 · 提示音'),
  errorToast: toggle('异常 · Windows 通知'),
  volume: Schema.number().min(0).max(100).step(1).default(60)
    .description('共享提示音音量（0–100）').volatile(),
})

export function apply(ctx: Context, config: LiveConfig) {
  const lifetime = new AbortController()
  ctx.effect(() => () => lifetime.abort(), 'dsh-nudge: stop Windows helpers')
  monitor(ctx, reminder => {
    const output = outputFor(config, reminder)
    if (!output) return
    void notifyWindows(output, lifetime.signal).catch(error => {
      if (!lifetime.signal.aborted) ctx.logger.warn('dsh-nudge: %s', String(error))
    })
  })
}
