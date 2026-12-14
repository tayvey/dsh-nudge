export const entryId = 'dsh-nudge'
export const reminderPath = '/api/dsh-nudge/reminders'
export const categories = [
  { id: 'success', label: '完成', hint: '本轮回复结束或目标完成' },
  { id: 'approval', label: '审批', hint: '需要授权或审阅计划' },
  { id: 'question', label: '提问', hint: '需要回答问题或选择选项' },
  { id: 'error', label: '异常', hint: '执行失败、受阻或达到输出上限' },
] as const

export type Category = (typeof categories)[number]['id']
export type Channel = 'Sound' | 'Toast'
export type SwitchKey = `${Category}${Channel}`
export type Settings = Record<SwitchKey, boolean> & { volume: number }

export interface Reminder {
  category: Category
  text: string
  project?: string
}

export interface Output {
  volume: number
  toast?: { title: string; body: string }
}

// Read each live reference when a notification is due, including after a delay.
export type LiveConfig = { [K in keyof Settings]: { get(): Settings[K] } }

export function outputFor(config: LiveConfig, reminder: Reminder): Output | undefined {
  const { category, project, text } = reminder
  const volume = config[`${category}Sound`].get() ? config.volume.get() : 0
  if (!config[`${category}Toast`].get()) return volume > 0 ? { volume } : undefined
  const title = project ? 'dsh · ' + project : 'dsh'
  return { volume, toast: { title, body: text } }
}
