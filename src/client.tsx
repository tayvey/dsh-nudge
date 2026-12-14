import * as React from 'react'
import { createDelivery, type Delivery } from './delivery.js'
import { categories, entryId, type Settings, type SwitchKey } from './settings.js'

interface Snapshot {
  status: 'loading' | 'ready' | 'unavailable'
  value?: Settings
  writable: boolean
}

interface ConfigForm {
  getSnapshot(): Snapshot
  subscribe(listener: () => void): () => void
  set<K extends keyof Settings>(key: K, value: Settings[K]): Promise<boolean>
}

interface ClientContext {
  effect(start: () => () => void, label: string): void
  configForms: { get(id: string): ConfigForm }
  slots: {
    inject(name: string, register: () => () => void): void
    register<P extends object>(options: { name: string; id: string; order?: number; label?: string },
      component: React.ComponentType<P>): () => void
  }
}

const secondary = 'var(--dsw-alias-label-secondary, currentColor)'
const border = '1px solid var(--dsw-alias-border-l2, #8883)'
const card = {
  border: '1px solid var(--dsw-alias-settings-card-stroke, #8883)',
  borderRadius: 'var(--dsw-radius-xl, 14px)',
  background: 'var(--dsw-alias-settings-card-fill, transparent)',
  padding: '0 16px',
} satisfies React.CSSProperties
const muted = { fontSize: 12, lineHeight: '20px', color: secondary }
const accent = 'var(--dsw-alias-accent-primary, #3569df)'
const sectionTitle = '任务提醒'
const action = {
  font: 'inherit', fontSize: 13, color: 'inherit', border, padding: '4px 10px',
  borderRadius: 8, background: 'transparent', cursor: 'pointer',
}

function Bell({ size, active }: { size: number; active: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={active ? 2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2v2m-7 7a7 7 0 0 1 14 0c0 3 1 4.2 2 5.5a1 1 0 0 1-.8 1.5H3.8a1 1 0 0 1-.8-1.5C4 15.2 5 14 5 11Z" />
      <path d="M9.8 21a3 3 0 0 0 4.4 0" />
    </svg>
  )
}

function Switch({ label, checked, disabled, onToggle }: {
  label: string; checked: boolean; disabled: boolean; onToggle: () => void
}) {
  return (
    <button type="button" role="switch" aria-label={label} aria-checked={checked}
      disabled={disabled} onClick={onToggle}
      style={{
        cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.5 : 1,
        width: 36, height: 21, padding: 3, borderRadius: 12, border: 0,
        background: checked ? accent : 'rgba(128,128,128,.5)', verticalAlign: 'middle',
      }}>
      <span style={{ display: 'block', width: 15, height: 15, borderRadius: '50%',
        background: 'white', transform: checked ? 'translateX(15px)' : 'none' }} />
    </button>
  )
}

function SettingsPage({ form, delivery }: { form: ConfigForm; delivery: Delivery }) {
  const messages = React.useSyncExternalStore(delivery.subscribe, delivery.getSnapshot)
  const subscribe = React.useCallback((notify: () => void) => form.subscribe(notify), [form])
  const snapshot = React.useSyncExternalStore(subscribe, () => form.getSnapshot())
  const [draft, setDraft] = React.useState<Partial<Settings>>({})
  const [failed, setFailed] = React.useState(false)
  const pendingVolume = React.useRef<number | undefined>(undefined)
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const save = React.useCallback(async <K extends keyof Settings,>(key: K, value: Settings[K]) => {
    setFailed(false)
    try {
      if (!await form.set(key, value)) setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setDraft(current => {
        if (current[key] !== value) return current
        const next = { ...current }
        delete next[key]
        return next
      })
    }
  }, [form])

  // Commit only the last slider position during a drag, including when the
  // settings page closes before the debounce interval has elapsed.
  const flushVolume = React.useCallback(() => {
    clearTimeout(timer.current)
    const volume = pendingVolume.current
    pendingVolume.current = undefined
    if (volume !== undefined) void save('volume', volume)
  }, [save])
  React.useEffect(() => flushVolume, [flushVolume])

  if (snapshot.status !== 'ready' || !snapshot.value) {
    return <p role="status">{snapshot.status === 'loading' ? '正在读取提醒设置…' : '当前配置未提供提醒设置。'}</p>
  }
  const settings = { ...snapshot.value, ...draft }
  const readOnly = !snapshot.writable
  function toggle(key: SwitchKey) {
    const value = !settings[key]
    setDraft(current => ({ ...current, [key]: value }))
    void save(key, value)
  }

  return (
    <section style={{ padding: '8px 0', minWidth: 0, fontSize: 14,
      color: 'var(--dsw-alias-label-primary, inherit)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        <h2 style={{ margin: '0 auto 0 0', fontSize: 18, fontWeight: 500 }}>{sectionTitle}</h2>
        <button type="button" disabled={settings.volume === 0}
          style={{ ...action, opacity: settings.volume ? 1 : 0.5, cursor: settings.volume ? 'pointer' : 'default' }}
          onClick={() => void delivery.previewSound(settings.volume)}>试听</button>
        <button type="button" style={action} onClick={() => void delivery.testToast()}>测试通知</button>
      </div>
      <div role="status" style={muted}>
        {Object.entries(messages).map(([key, message]) =>
          message && <div key={key} style={{ marginBottom: 10 }}>{message}</div>)}
      </div>
      <div style={card}>
        <table aria-label="各类提醒方式" style={{ borderCollapse: 'collapse', width: '100%',
          color: 'inherit', fontSize: 'inherit', tableLayout: 'fixed' }}>
          <thead>
            <tr style={{ ...muted, height: 42 }}>
              <th scope="col" style={{ textAlign: 'left', fontWeight: 500 }}>提醒类型</th>
              <th scope="col" style={{ width: '22%', fontWeight: 500 }}>提示音</th>
              <th scope="col" style={{ width: '26%', fontWeight: 500 }}>Windows 通知</th>
            </tr>
          </thead>
          <tbody>
            {categories.map(({ id, label, hint }) =>
              <tr key={id} style={{ borderTop: border }}>
                <th scope="row" style={{ padding: '13px 0', textAlign: 'left', fontWeight: 500 }}>
                  {label}
                  <div style={{ ...muted, marginTop: 3, fontWeight: 400 }}>{hint}</div>
                </th>
                {(['Sound', 'Toast'] as const).map(channel => {
                  const key = `${id}${channel}` as const
                  return <td key={key} style={{ textAlign: 'center' }}>
                    <Switch label={label + (channel === 'Sound' ? '提示音' : ' Windows 通知')}
                      checked={settings[key]} disabled={readOnly || draft[key] !== undefined}
                      onToggle={() => toggle(key)} />
                  </td>
                })}
              </tr>)}
          </tbody>
        </table>
      </div>
      <div style={{ ...card, marginTop: 20, padding: 16 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span>提示音音量</span>
          <input type="range" min={0} max={100} step={1} value={settings.volume}
            disabled={readOnly} aria-label="提示音音量" aria-valuetext={settings.volume + '%'}
            style={{ flex: 1, minWidth: 0, accentColor: accent }}
            onChange={event => {
              const volume = event.currentTarget.valueAsNumber
              setDraft(current => ({ ...current, volume }))
              pendingVolume.current = volume
              clearTimeout(timer.current)
              timer.current = setTimeout(flushVolume, 200)
            }}
            onPointerUp={flushVolume} onBlur={flushVolume} onKeyUp={flushVolume} />
          <span style={{ minWidth: '4ch', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
            {settings.volume}%
          </span>
        </label>
        <div style={{ ...muted, marginTop: 8 }}>
          四类提醒共用同一种提示音。调至 0% 时，Windows 通知仍按上方设置显示。
        </div>
      </div>
      {readOnly && <p role="status">当前配置为只读。</p>}
      {failed && <p role="alert">未能保存更改，请检查连接后重试。</p>}
    </section>
  )
}

export const inject = ['slots', 'configForms']
export function apply(ctx: ClientContext) {
  const form = ctx.configForms.get(entryId)
  const delivery = createDelivery()
  ctx.effect(delivery.start, 'dsh-nudge: client reminders')
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: entryId, order: 65, label: sectionTitle,
  }, () => <SettingsPage form={form} delivery={delivery} />))
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon', id: entryId,
  }, Bell))
}
