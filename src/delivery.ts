import { reminderPath, type Output } from './settings.js'

type Channel = 'connection' | 'sound' | 'toast'
type Status = Partial<Record<Channel, string>>
const toastHelp = '请检查 Windows 中 DSH NEXT 的通知横幅权限和免打扰设置。'

// Synthesize one soft 450 ms chime. The gain belongs only to this playback.
function createChime(audio: AudioContext) {
  const rate = 22050
  const buffer = audio.createBuffer(1, Math.round(rate * 0.45), rate)
  const samples = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate
    const envelope = Math.min(1, t / 0.008, (samples.length - 1 - i) / 440) * Math.exp(-8 * t)
    const phase = 2 * Math.PI * 880 * t
    samples[i] = envelope * (0.8 * Math.sin(phase) + 0.2 * Math.sin(1.5 * phase)) * 0.8
  }
  return buffer
}

export function createDelivery() {
  const desktop = window.location.protocol === 'dsh-app:'
  let audio: AudioContext | undefined
  let chime: AudioBuffer | undefined
  let resuming: Promise<void> | undefined
  let disposed = false
  let status: Status = {}
  const subscribers = new Set<() => void>()
  const notifications = new Set<Notification>()

  function report(channel: Channel, message?: string) {
    if (disposed || status[channel] === message) return
    status = { ...status, [channel]: message }
    for (const update of subscribers) update()
  }

  async function play(volume: number, preview = false) {
    if (disposed || volume <= 0) return
    try {
      audio ??= new window.AudioContext()
      if (audio.state === 'suspended') {
        // Autoplay may remain blocked until a user gesture. Don't accumulate a
        // queue of reminders to play when the user finally clicks Preview.
        if (resuming && !preview) return
        report('sound', '请点击「试听」启用提示音。')
        const start = performance.now()
        const attempt = audio.resume()
        resuming = attempt
        try {
          await attempt
          if (disposed || attempt !== resuming) return
          report('sound')
          if (performance.now() - start > 1500) return
        } finally {
          if (resuming === attempt) resuming = undefined
        }
      }
      if (audio.state !== 'running') throw new Error('audio unavailable')
      chime ??= createChime(audio)
      const source = audio.createBufferSource()
      const gain = audio.createGain()
      gain.gain.value = Math.min(volume, 100) / 100
      source.buffer = chime
      source.connect(gain)
      gain.connect(audio.destination)
      source.onended = () => { source.disconnect(); gain.disconnect() }
      source.start()
      report('sound')
    } catch {
      report('sound', '提示音播放失败，请检查音频设备和应用音量。')
    }
  }

  async function show(toast: NonNullable<Output['toast']>, preview = false) {
    if (disposed) return
    const NativeNotification = window.Notification
    if (!NativeNotification) return report('toast', '当前窗口不支持系统通知。')
    try {
      let permission = NativeNotification.permission
      if (permission === 'default' && (preview || desktop)) {
        permission = await NativeNotification.requestPermission()
      }
      if (disposed) return
      if (permission === 'default') return report('toast', '请点击「测试通知」并允许发送通知。')
      if (permission !== 'granted') return report('toast', '当前窗口未获通知权限。' + toastHelp)
      const notification = new NativeNotification(toast.title, { body: toast.body, silent: true })
      notifications.add(notification)
      if (preview) notification.onshow = () => report('toast', '系统已接收测试通知。若未看到横幅，' + toastHelp)
      notification.onclick = () => { window.focus(); notification.close() }
      notification.onclose = () => notifications.delete(notification)
      notification.onerror = () => {
        notifications.delete(notification)
        report('toast', '系统未能显示通知。' + toastHelp)
      }
      report('toast', preview ? '已请求发送测试通知。若未出现，' + toastHelp : undefined)
    } catch {
      report('toast', '发送通知失败。' + toastHelp)
    }
  }

  function deliver(output: Output) {
    if (output.toast) void show(output.toast)
    if (output.volume > 0) void play(output.volume)
  }

  const lifetime = new AbortController()
  const { signal } = lifetime
  let retry: number | undefined
  let delay = 1000
  async function connect() {
    try {
      const url = new URL(reminderPath.slice(1), document.baseURI)
      if (desktop) url.searchParams.set('desktop', '1')
      const response = await window.fetch(url, { signal, cache: 'no-store', mode: 'same-origin' })
      if (response.status === 403) return report('connection', '仅会话所有者可以接收任务提醒。')
      if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
        throw new Error('reminder feed unavailable')
      }
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
      let pending = ''
      try {
        while (!signal.aborted) {
          const { done, value } = await reader.read()
          if (signal.aborted || done) break
          delay = 1000
          report('connection')
          const lines = (pending + value).split('\n')
          pending = lines.pop()!
          for (const line of lines) {
            if (line) deliver(JSON.parse(line) as Output)
          }
        }
      } finally {
        await reader.cancel().catch(() => {})
      }
    } catch {
      // The host may be reloading. Reconnect without replaying old requests.
    }
    if (signal.aborted) return
    report('connection', '任务提醒连接已断开，正在重连。')
    retry = window.setTimeout(connect, delay)
    delay = Math.min(15000, 2 * delay)
  }

  return {
    start() {
      void connect()
      return () => {
        disposed = true
        lifetime.abort()
        window.clearTimeout(retry)
        for (const notification of notifications) notification.close()
        notifications.clear()
        if (audio) void audio.close().catch(() => {})
      }
    },
    getSnapshot: () => status,
    subscribe(update: () => void) {
      subscribers.add(update)
      return () => subscribers.delete(update)
    },
    previewSound: (volume: number) => play(volume, true),
    testToast: () => show({ title: 'dsh · 任务提醒', body: '这是一条测试通知。' }, true),
  }
}

export type Delivery = ReturnType<typeof createDelivery>
