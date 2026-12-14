import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import * as React from 'react'
import { Config } from '../lib/index.js'

// Load only our built client factory. The settings service is in memory.
async function renderSettings(t) {
  const dom = new JSDOM('<div id="root"></div>')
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
  const initial = Object.fromEntries(Object.entries(Config({})).map(([k, v]) => [k, v.get()]))
  let snapshot = { value: initial, status: 'ready', writable: true }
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
  let Page
  client.apply({
    configForms: { get: id => { assert.equal(id, 'dsh-nudge'); return form } },
    slots: {
      inject: (name, register) => { assert.equal(name, 'settings.section'); register() },
      register(options, component) {
        assert.equal(options.name, 'settings.section')
        assert.equal(options.label, '开发提醒')
        Page = component
        return () => {}
      },
    },
  })
  await React.act(() => root.render(React.createElement(Page)))
  t.after(async () => {
    await React.act(() => root.unmount())
    assert.equal(listeners.size, 0)
    dom.window.close()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  return { form, writes, publish, root }
}

function setVolume(value) {
  const slider = document.querySelector('input[type="range"]')
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(slider, String(value))
  slider.dispatchEvent(new window.Event('input', { bubbles: true }))
}

test('settings page exposes all eight switches and updates only the selected field', async t => {
  const { writes } = await renderSettings(t)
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
