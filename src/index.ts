import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { monitor } from './monitor.js'
import { defaultTones, entryId, outputFor, toneIds, type Category, type LiveConfig } from './settings.js'
import { openFeed } from './feed.js'

export const name = entryId
export const inject = ['connection']

function toggle(description: string) {
  return Schema.boolean().description(description).default(true).volatile()
}

function tone(category: Category, description: string) {
  return Schema.union(toneIds).description(description).default(defaultTones[category]).volatile()
}

export const Config = Schema.object({
  successSound: toggle('完成 · 提示音'),
  successTone: tone('success', '完成 · 音效'),
  successToast: toggle('完成 · Windows 通知'),
  approvalSound: toggle('审批 · 提示音'),
  approvalTone: tone('approval', '审批 · 音效'),
  approvalToast: toggle('审批 · Windows 通知'),
  questionSound: toggle('提问 · 提示音'),
  questionTone: tone('question', '提问 · 音效'),
  questionToast: toggle('提问 · Windows 通知'),
  errorSound: toggle('异常 · 提示音'),
  errorTone: tone('error', '异常 · 音效'),
  errorToast: toggle('异常 · Windows 通知'),
  volume: Schema.number().min(0).max(100).step(1).default(60)
    .description('共享提示音音量（0–100）').volatile(),
})

export function apply(ctx: Context, config: LiveConfig) {
  const send = openFeed(ctx)
  monitor(ctx, reminder => {
    const output = outputFor(config, reminder)
    if (output) send(output)
  })
}
