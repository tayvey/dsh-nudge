import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import * as React from 'react'
import { Context } from '@deepseek-ai/cordis'
import { Config, apply as applyHost } from '../lib/index.js'

// Connect the built client to the plugin's own route in memory.
async function renderSettings(t, { load, render = true } = {}) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'dsh-app://app/index.html' })
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const { createRoot } = await import('react-dom/client')
  const root = createRoot(document.querySelector('#root'))
  let bundle
  window.__ModuleLoader__ = { load: registration => { bundle = registration } }
  await import('../lib/client.js?' + encodeURIComponent(t.name))
  assert.equal(bundle.id, 'dsh-nudge')
  const client = bundle.factory(name => {
    assert.equal(name, 'react')
    return React
  })
  const host = new Context()
  let route
  host.connection = { fetch: { register: handler => { route = handler } } }
  const initial = Object.fromEntries(Object.entries(Config({})).map(([k, v]) => [k, v.get()]))
  let snapshot = { value: initial, status: 'ready', writable: true }
  applyHost(host, Object.fromEntries(Object.keys(initial).map(key => [key, { get: () => snapshot.value[key] }])))
  assert.equal(route.path, '/api/dsh-nudge/reminders')
  assert.deepEqual(route.methods, ['GET'])
  const requests = []
  window.fetch = (url, options) => {
    requests.push(url.href)
    return load ? load(url, options) : route.fetch(new Request(url, options))
  }
  const notifications = []
  const sounds = []
  window.Notification = class {
    static permission = 'granted'
    constructor(title, options) {
      this.title = title
      this.options = options
      notifications.push(this)
    }
    close() { this.onclose?.() }
  }
  window.AudioContext = class {
    state = 'running'
    createBuffer(channels, frames, rate) {
      const samples = new Float32Array(frames)
      return { channels, rate, getChannelData: () => samples }
    }
    createBufferSource() {
      return {
        connect(gain) { this.gain = gain },
        start() { sounds.push({ buffer: this.buffer, volume: this.gain.gain.value }) },
      }
    }
    createGain() { return { gain: {}, connect() {} } }
    async close() { this.state = 'closed' }
  }
  const listeners = new Set()
  const writes = []
  function publish(update) {
    snapshot = { ...snapshot, ...update }
    for (const listener of listeners) listener()
  }
  const form = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async set(key, value) {
      writes.push([key, value])
      publish({ value: { ...snapshot.value, [key]: value } })
      return true
    },
  }
  let Page, Icon, dispose
  client.apply({
    effect: start => { dispose = start() },
    configForms: { get: id => { assert.equal(id, 'dsh-nudge'); return form } },
    slots: {
      inject: (name, register) => { assert.ok(['settings.section', 'settings.section.icon'].includes(name)); register() },
      register(options, component) {
        assert.equal(options.id, 'dsh-nudge')
        if (options.name === 'settings.section.icon') Icon = component
        else {
          assert.equal(options.name, 'settings.section')
          assert.equal(options.label, '任务提醒')
          Page = component
        }
        return () => {}
      },
    },
  })
  if (render) await React.act(async () => {
    root.render(React.createElement(React.Fragment, null,
      React.createElement(Icon, { size: 16, active: true }), React.createElement(Page)))
    await waitForStream()
  })
  t.after(async () => {
    await React.act(() => root.unmount())
    dispose()
    await host.fiber.dispose()
    assert.equal(listeners.size, 0)
    dom.window.close()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  return { form, writes, publish, root, host, sounds, notifications, requests }
}

function setVolume(value) {
  const slider = document.querySelector('input[type="range"]')
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(slider, String(value))
  slider.dispatchEvent(new window.Event('input', { bubbles: true }))
}

const previewButton = label => [...document.querySelectorAll('button')].find(button => button.textContent === label)
const waitForStream = () => new Promise(resolve => setImmediate(resolve))

async function emitError(host) {
  const session = { header: { cwd: 'C:\\work\\示例项目' } }
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  host.emit('session/event', session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'error' } } })
  await waitForStream()
}

test('task reminders reach the desktop before settings ever opens and respect live changes', async t => {
  const { host, form, sounds, notifications, requests } = await renderSettings(t, { render: false })
  assert.deepEqual(requests, ['dsh-app://app/api/dsh-nudge/reminders?desktop=1'])
  await emitError(host)
  assert.equal(sounds.length, 1)
  assert.equal(sounds[0].volume, 0.6)
  const samples = sounds[0].buffer.getChannelData(0)
  assert.equal(samples.length, Math.round(22050 * 0.45))
  assert.ok(Math.max(...samples) > 0.25 && Math.max(...samples) <= 1)
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].title, 'dsh · 示例项目')
  assert.deepEqual(notifications[0].options, { body: '执行失败，请查看会话', silent: true })
  await form.set('errorToast', false)
  await form.set('volume', 42)
  await emitError(host)
  assert.equal(sounds.length, 2)
  assert.equal(sounds[1].buffer, sounds[0].buffer)
  assert.equal(sounds[1].volume, 0.42)
  assert.equal(notifications.length, 1)
  await form.set('errorSound', false)
  await form.set('errorToast', true)
  await emitError(host)
  assert.equal(sounds.length, 2)
  assert.equal(notifications.length, 2)
})

test('a pending approval reaches both channels once without exposing the command or deciding it', async t => {
  const { host, sounds, notifications } = await renderSettings(t, { render: false })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { promise, resolve } = Promise.withResolvers()
  const request = { agent: { session: { header: { cwd: '/work/example' } } }, command: 'private command' }
  const pending = host.waterfall('approval/request', request, () => promise)
  t.mock.timers.tick(499)
  await waitForStream()
  assert.equal(sounds.length + notifications.length, 0)
  t.mock.timers.tick(1500)
  await waitForStream()
  assert.equal(sounds.length, 1)
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].title, 'dsh · example')
  assert.deepEqual(notifications[0].options, { body: '有操作需要你授权', silent: true })
  resolve('rejected')
  assert.equal(await pending, 'rejected')
})

test('preview buttons operate independently, honor mute, and never write preferences', async t => {
  const { sounds, notifications, writes, form, publish } = await renderSettings(t)
  await React.act(async () => previewButton('试听').click())
  assert.equal(sounds[0].volume, 0.6)
  assert.equal(notifications.length, 0)
  await React.act(() => publish({ value: { ...form.getSnapshot().value, volume: 0 } }))
  assert.equal(previewButton('试听').disabled, true)
  window.Notification.permission = 'default'
  window.Notification.requestPermission = async () => 'granted'
  await React.act(async () => previewButton('测试通知').click())
  assert.equal(notifications.length, 1)
  assert.deepEqual(notifications[0].options, { body: '这是一条测试通知。', silent: true })
  assert.match(document.body.textContent, /已请求发送测试通知/)
  await React.act(() => notifications[0].onshow())
  assert.match(document.body.textContent, /系统已接收测试通知/)
  assert.equal(sounds.length, 1)
  assert.deepEqual(writes, [])
  await React.act(() => notifications[0].onerror())
  assert.match(document.body.textContent, /系统未能显示通知/)
})

test('denied notification permission does not prevent audio or trigger repeated permission requests', async t => {
  const { host, sounds, notifications } = await renderSettings(t)
  window.Notification.permission = 'denied'
  await React.act(() => emitError(host))
  assert.equal(sounds.length, 1)
  assert.equal(notifications.length, 0)
  assert.match(document.body.textContent, /未获通知权限/)
})

test('failed audio does not suppress system notifications', async t => {
  const { host, notifications } = await renderSettings(t)
  window.AudioContext = undefined
  await React.act(() => emitError(host))
  assert.equal(notifications.length, 1)
  assert.match(document.body.textContent, /提示音播放失败/)
})

test('a preview unblocks suspended audio without playing accumulated reminders', async t => {
  const { host, sounds, notifications } = await renderSettings(t)
  let unblock
  window.AudioContext = class extends window.AudioContext {
    state = 'suspended'
    async resume() {
      if (!unblock) return new Promise(resolve => { unblock = resolve })
      this.state = 'running'
      unblock()
    }
  }
  await React.act(() => emitError(host))
  await React.act(() => emitError(host))
  assert.equal(notifications.length, 2)
  assert.equal(sounds.length, 0)
  assert.match(document.body.textContent, /点击「试听」/)
  await React.act(async () => previewButton('试听').click())
  assert.equal(sounds.length, 1)
  assert.doesNotMatch(document.body.textContent, /点击「试听」/)
})

test('a non-owner cannot connect and sees a specific status', async t => {
  await renderSettings(t, { load: () => new Response(null, { status: 403 }) })
  assert.match(document.body.textContent, /仅会话所有者/)
})

test('lost connections retry, decode split UTF-8, and clear the offline status', async t => {
  let requests = 0
  let reconnect
  const { notifications } = await renderSettings(t, { load: (url, { signal }) => {
    if (!requests++) {
      window.setTimeout = (callback, delay) => {
        assert.equal(delay, 1000)
        reconnect = callback
        return 1
      }
      return new Response(null, { status: 503 })
    }
    return new Response(new ReadableStream({
      start(controller) {
        const bytes = new TextEncoder().encode('\n{"volume":0,"toast":{"title":"项目","body":"等待审批"}}\n')
        for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
        signal.addEventListener('abort', () => controller.close())
      },
    }), { headers: { 'content-type': 'application/x-ndjson' } })
  } })
  assert.match(document.body.textContent, /正在重连/)
  await React.act(async () => {
    void reconnect()
    await waitForStream()
  })
  assert.equal(requests, 2)
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].options.body, '等待审批')
  assert.doesNotMatch(document.body.textContent, /正在重连/)
})

test('settings page exposes all eight switches and updates only the selected field', async t => {
  const { writes } = await renderSettings(t)
  assert.equal(document.querySelector('h2').textContent, '任务提醒')
  assert.equal(document.querySelector('svg').getAttribute('width'), '16')
  assert.equal(document.querySelector('svg').getAttribute('stroke'), 'currentColor')
  const switches = [...document.querySelectorAll('[role=switch]')]
  assert.equal(switches.length, 8)
  assert.equal(new Set(switches.map(el => el.getAttribute('aria-label'))).size, 8)
  assert.equal(document.querySelectorAll('input[type=range]').length, 1)
  for (const [i, control] of switches.entries()) {
    assert.equal(control.getAttribute('aria-checked'), 'true')
    await React.act(async () => control.click())
    assert.equal(control.getAttribute('aria-checked'), 'false')
    assert.equal(writes.length, i + 1)
  }
  assert.deepEqual(writes, ['success', 'approval', 'question', 'error'].flatMap(category =>
    [[category + 'Sound', false], [category + 'Toast', false]]))
  assert.equal(document.querySelector('input').value, '60')
})

test('slider coalesces input, accepts mute, and commits the final value when closing', async t => {
  const { writes, root } = await renderSettings(t)
  await React.act(async () => {
    setVolume(85)
    setVolume(0)
    document.querySelector('input').dispatchEvent(new window.Event('pointerup', { bubbles: true }))
  })
  assert.deepEqual(writes, [['volume', 0]])
  assert.equal(document.querySelector('input').value, '0')
  await React.act(() => setVolume(92))
  await React.act(async () => root.unmount())
  assert.deepEqual(writes, [['volume', 0], ['volume', 92]])
})

test('a rejected change restores the last accepted value and read-only forms cannot edit', async t => {
  const { form, publish } = await renderSettings(t)
  form.set = async () => false
  const control = document.querySelector('[role=switch]')
  await React.act(async () => control.click())
  assert.equal(control.getAttribute('aria-checked'), 'true')
  assert.match(document.querySelector('[role=alert]').textContent, /未能保存/)
  await React.act(() => publish({ writable: false }))
  assert.equal(document.querySelectorAll(':disabled').length, 9)
})
