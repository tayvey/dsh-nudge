import * as React from 'react'
import { createDelivery, type Delivery } from './delivery.js'
import { categories, defaultTones, entryId, toneIds, toneLabels, type Settings, type SwitchKey, type Tone } from './settings.js'
import { createUpdates, currentVersion, type PluginManager, type ReleaseNotes, type ReleaseTag, type Updates } from './updates.js'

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
  get(name: 'remote.pluginManager'): PluginManager | undefined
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

function NotesPanel({ tags, updates }: { tags: ReleaseTag[]; updates: Updates }) {
  const id = React.useId()
  const [open, setOpen] = React.useState(false)
  const [tag, setTag] = React.useState(tags[0]!)
  const [cache, setCache] = React.useState<Record<string, ReleaseNotes | undefined>>({})
  const notes = cache[tag.name]

  React.useEffect(() => {
    if (!open || notes) return
    const controller = new AbortController()
    void updates.loadNotes(tag, controller.signal).then(result => {
      if (!controller.signal.aborted) setCache(previous => ({ ...previous, [tag.name]: result }))
    })
    return () => controller.abort()
  }, [open, notes, tag, updates])

  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        style={{ font: 'inherit', color: accent, cursor: 'pointer', padding: 0, border: 0, background: 'none' }}>
        {open ? '收起更新内容' : '查看更新内容'}
      </button>
      <div id={id} hidden={!open} style={{ ...card, padding: '10px 14px', flex: '0 0 100%', minWidth: 0,
        boxSizing: 'border-box', color: 'var(--dsw-alias-label-primary, inherit)', fontSize: 13 }}>
        {open && <>
          {tags.length > 1
            ? <select aria-label="更新内容版本" value={tag.name} style={{ ...action, padding: '2px 6px' }}
                onChange={event => setTag(tags[event.currentTarget.selectedIndex]!)}>
                {tags.map(item => <option key={item.name} value={item.name} style={{ background: 'Canvas', color: 'CanvasText' }}>
                  v{item.version}{item.version === currentVersion ? '（当前）' : item === tags[0] ? '（最新）' : ''}
                </option>)}
              </select>
            : <strong>v{tag.version}</strong>}
          <div role="status" style={{ marginTop: 6, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
            maxHeight: 240, overflowY: 'auto', userSelect: 'text' }}>
            {!notes ? '正在读取更新内容…' : 'error' in notes
              ? <>{notes.error} <button type="button" style={action}
                  onClick={() => setCache({ ...cache, [tag.name]: undefined })}>重试</button></>
              : notes.text || '此版本暂无更新说明。'}
          </div>
        </>}
      </div>
    </>
  )
}

function UpdatePanel({ updates, delivery }: { updates: Updates; delivery: Delivery }) {
  const state = React.useSyncExternalStore(updates.subscribe, updates.getSnapshot)
  const [copyStatus, setCopyStatus] = React.useState('')
  const busy = state.phase === 'checking' || state.phase === 'installing'
  React.useEffect(() => { void updates.check() }, [updates])

  const copy = async (spec: string) => {
    try {
      await window.navigator.clipboard.writeText(spec)
      setCopyStatus('已复制')
    } catch {
      setCopyStatus('请手动复制下方地址')
    }
  }
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>{sectionTitle}</h2>
        <span style={{ ...muted, marginRight: 'auto' }} aria-label={'当前版本 ' + currentVersion}>v{currentVersion}</span>
        <button type="button" style={action} onClick={() => void delivery.testToast()}>测试通知</button>
        <button type="button" disabled={busy} style={{ ...action, opacity: busy ? 0.55 : 1 }}
          onClick={() => { setCopyStatus(''); void updates.check() }}>检查更新</button>
      </div>
      <div style={{ ...muted, marginTop: 5 }}>
        {(state.phase === 'available' || state.phase === 'manual') &&
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, margin: '12px 0 5px' }}>
            <div role="status" style={{ flex: 1, color: 'var(--dsw-alias-label-primary, inherit)', fontSize: 14, fontWeight: 600 }}>
              发现新版本 v{state.release.version} · {state.release.source}
            </div>
            {state.phase === 'available'
              ? <button type="button" style={{ ...action, background: accent, color: '#fff', borderColor: 'transparent' }}
                onClick={() => void updates.install()}>更新至 v{state.release.version}</button>
              : <button type="button" style={action} onClick={() => void copy(state.release.spec)}>
                  {copyStatus || '复制安装地址'}
                </button>}
          </div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 10px', alignItems: 'baseline' }}>
          <span role="status">{state.message}</span>
          {'release' in state && state.release.tags.length > 0 &&
            <NotesPanel tags={state.release.tags} updates={updates} />}
        </div>
        {state.phase === 'manual' && <code style={{ display: 'block', userSelect: 'all', overflowWrap: 'anywhere',
          border, borderRadius: 6, padding: '4px 8px', marginTop: 5 }}>{state.release.spec}</code>}
      </div>
    </div>
  )
}

function SettingsPage({ form, delivery, updates }: { form: ConfigForm; delivery: Delivery; updates: Updates }) {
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

  const header = <UpdatePanel updates={updates} delivery={delivery} />
  if (snapshot.status !== 'ready' || !snapshot.value) {
    return <section>{header}<p role="status">{snapshot.status === 'loading' ? '正在读取提醒设置…' : '当前配置未提供提醒设置。'}</p></section>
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
      {header}
      <div role="status" style={muted}>
        {Object.entries(messages).map(([key, message]) =>
          message && <div key={key} style={{ marginBottom: 10 }}>{message}</div>)}
      </div>
      <div style={{ ...card, overflowX: 'auto' }}>
        <table aria-label="各类提醒方式" style={{ borderCollapse: 'collapse', width: '100%',
          color: 'inherit', fontSize: 'inherit', tableLayout: 'fixed', minWidth: 418 }}>
          <thead>
            <tr style={{ ...muted, height: 42 }}>
              <th scope="col" style={{ textAlign: 'left', fontWeight: 500 }}>提醒类型</th>
              <th scope="col" style={{ width: 58, fontWeight: 500 }}>提示音</th>
              <th scope="col" style={{ width: 144, fontWeight: 500 }}>音效与试听</th>
              <th scope="col" style={{ width: 96, fontWeight: 500 }}>Windows 通知</th>
            </tr>
          </thead>
          <tbody>
            {categories.map(({ id, label, hint }) => {
              const sound = `${id}Sound` as const
              const toast = `${id}Toast` as const
              const toneKey = `${id}Tone` as const
              const tone = settings[toneKey] ?? defaultTones[id]
              return (
                <tr key={id} style={{ borderTop: border }}>
                  <th scope="row" style={{ padding: '13px 0', textAlign: 'left', fontWeight: 500 }}>
                    {label}
                    <div style={{ ...muted, marginTop: 3, fontWeight: 400 }}>{hint}</div>
                  </th>
                  <td style={{ textAlign: 'center' }}>
                    <Switch label={label + '提示音'} checked={settings[sound]}
                      disabled={readOnly || draft[sound] !== undefined} onToggle={() => toggle(sound)} />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                      <select aria-label={label + '音效'} value={tone} disabled={readOnly || draft[toneKey] !== undefined}
                        style={{ ...action, padding: '4px 5px', height: 30, width: 98, cursor: readOnly ? 'default' : 'pointer' }}
                        onChange={event => {
                          const value = event.currentTarget.value as Tone
                          setDraft(current => ({ ...current, [toneKey]: value }))
                          void save(toneKey, value)
                        }}>
                        {toneIds.map(key => <option key={key} value={key} style={{ background: 'Canvas', color: 'CanvasText' }}>
                          {toneLabels[key]}
                        </option>)}
                      </select>
                      <button type="button" aria-label={'试听' + label + '提示音'} disabled={settings.volume === 0}
                        title={settings.volume ? '试听' + toneLabels[tone] : '音量为 0%，请先调高音量'}
                        style={{ ...action, width: 30, height: 30, padding: 0, display: 'grid', placeItems: 'center',
                          opacity: settings.volume ? 1 : 0.5, cursor: settings.volume ? 'pointer' : 'default' }}
                        onClick={() => void delivery.previewSound(settings.volume, tone)}>
                        <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                          <path d="M4 3.2a.9.9 0 0 1 1.36-.77l8 4.8a.9.9 0 0 1 0 1.54l-8 4.8A.9.9 0 0 1 4 12.8Z" />
                        </svg>
                      </button>
                    </div>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <Switch label={label + ' Windows 通知'} checked={settings[toast]}
                      disabled={readOnly || draft[toast] !== undefined} onToggle={() => toggle(toast)} />
                  </td>
                </tr>
              )
            })}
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
          四类提醒共用此音量。调至 0% 会静音，Windows 通知仍按上方设置显示。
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
  const updates = createUpdates(() => ctx.get('remote.pluginManager'))
  ctx.effect(() => {
    const stop = delivery.start()
    return () => { updates.dispose(); stop() }
  }, 'dsh-nudge: client reminders')
  ctx.slots.inject('settings.section', () => ctx.slots.register({
    name: 'settings.section', id: entryId, order: 65, label: sectionTitle,
  }, () => <SettingsPage form={form} delivery={delivery} updates={updates} />))
  ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
    name: 'settings.section.icon', id: entryId,
  }, Bell))
}
