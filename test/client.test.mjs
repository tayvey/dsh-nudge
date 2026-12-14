import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import * as React from 'react'
import { Context } from '@deepseek-ai/cordis'
import { Config, apply as applyHost } from '../lib/index.js'
import pkg from '../package.json' with { type: 'json' }

const head = 'a'.repeat(40)
const api = 'https://api.github.com/repos/tayvey/dsh-nudge'
function githubFixture({ tags = [], version = pkg.version, sha = head } = {}) {
  return (path, options) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    if (path === '/tags?per_page=100&page=1') return Response.json(tags)
    if (path === '/git/ref/heads/main') return Response.json({ object: { type: 'commit', sha } })
    if (path === '/contents/package.json?ref=' + sha) {
      assert.equal(options.headers.Accept, 'application/vnd.github.raw+json')
      return Response.json({ ...pkg, version })
    }
    assert.fail('Unexpected GitHub request ' + path)
  }
}

// Connect the built client to the plugin's own route in memory.
async function renderSettings(t, { load, render = true, github = githubFixture(), manager } = {}) {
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
  const checks = []
  window.fetch = (url, options) => {
    if (typeof url === 'string' && url.startsWith(api + '/')) {
      const path = url.slice(api.length)
      checks.push(path)
      return github(path, options)
    }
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
    get(name) { assert.equal(name, 'remote.pluginManager'); return manager },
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
  const open = async () => React.act(async () => {
    root.render(React.createElement(React.Fragment, null,
      React.createElement(Icon, { size: 16, active: true }), React.createElement(Page)))
    await waitForStream()
  })
  if (render) await open()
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
  return { form, writes, publish, root, host, sounds, notifications, requests, checks, open }
}

function setVolume(value) {
  const slider = document.querySelector('input[type="range"]')
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  setter.call(slider, String(value))
  slider.dispatchEvent(new window.Event('input', { bubbles: true }))
}

const previewButton = label => [...document.querySelectorAll('button')].find(button =>
  button.textContent === label || button.getAttribute('aria-label') === label)
const waitForStream = () => new Promise(resolve => setImmediate(resolve))

async function emitError(host) {
  const session = { header: { cwd: 'C:\\work\\示例项目' } }
  host.emit('session/event', session, { type: 'turn/start', data: { turn: 1 } })
  host.emit('session/event', session, { type: 'turn/end', data: { turn: 1, reason: { kind: 'error' } } })
  await waitForStream()
}

test('task reminders reach the desktop before settings ever opens and respect live changes', async t => {
  const { host, form, sounds, notifications, requests, checks } = await renderSettings(t, { render: false })
  assert.deepEqual(checks, [])
  assert.deepEqual(requests, ['dsh-app://app/api/dsh-nudge/reminders?desktop=1'])
  await emitError(host)
  assert.equal(sounds.length, 1)
  assert.equal(sounds[0].volume, 0.6)
  const samples = sounds[0].buffer.getChannelData(0)
  assert.equal(samples.length, Math.round(22050 * 0.87))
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

test('each row selects and previews its own tone, and real events reuse those buffers', async t => {
  const { host, sounds, writes, notifications } = await renderSettings(t)
  const controls = [...document.querySelectorAll('select')]
  assert.deepEqual(controls.map(select => select.value), ['soft', 'wood', 'rise', 'fall'])
  const error = controls[3]
  const choices = [...error.options].map(option => option.value)
  assert.equal(choices.length, 7)
  const samples = new Set()
  for (const tone of choices) {
    await React.act(async () => {
      error.value = tone
      error.dispatchEvent(new window.Event('change', { bubbles: true }))
    })
    await React.act(async () => previewButton('试听异常提示音').click())
    const preview = sounds.at(-1).buffer
    const pcm = preview.getChannelData(0)
    assert.ok(pcm.every(value => Number.isFinite(value) && Math.abs(value) < 1))
    assert.ok(Math.max(...pcm) > 0.3)
    assert.equal(Math.abs(pcm[0]), 0)
    assert.equal(Math.abs(pcm.at(-1)), 0)
    samples.add(Buffer.from(pcm.buffer).toString('base64'))
    await React.act(() => emitError(host))
    assert.equal(sounds.at(-1).buffer, preview)
  }
  assert.equal(samples.size, choices.length)
  assert.equal(notifications.length, choices.length)
  assert.deepEqual(writes, choices.map(tone => ['errorTone', tone]))
  assert.deepEqual(controls.map(select => select.value), ['soft', 'wood', 'rise', 'classic'])
  await React.act(async () => document.querySelector('[aria-label="异常提示音"]').click())
  await React.act(() => emitError(host))
  assert.equal(sounds.length, 2 * choices.length)
  assert.equal(error.value, 'classic')
})

const firstTags = '/tags?per_page=100&page=1'
const mainRef = '/git/ref/heads/main'
const manifest = '/contents/package.json?ref=' + head
const tag = (name, sha = head) => ({ name, commit: { sha } })
const pinned = 'github:tayvey/dsh-nudge#' + head
const nextMajor = Number(pkg.version.split('.')[0]) + 1
const nextVersion = nextMajor + '.0.0'

function pluginManager(source, outcome = { step: 'install', result: { application: 'applied' } }) {
  const calls = []
  return {
    calls,
    async listBundles(options) {
      assert.deepEqual(options, { names: [pkg.name] })
      const update = /#[a-f0-9]{40}$/.test(source) ? 'git' : undefined
      return { ok: true, value: [{ name: pkg.name, version: pkg.version, update, source }] }
    },
    async updateBundle(...args) {
      calls.push(args)
      return { ok: true, value: outcome }
    },
  }
}

test('entry checks once, no stable tag uses main, manual checks and re-entry refresh the refs', async t => {
  const { checks, open, root, publish } = await renderSettings(t, {
    github: githubFixture({ tags: [tag('v9.0.0-rc.1'), tag('nightly')] }),
  })
  assert.match(document.body.textContent, /已是最新版本 · main/)
  assert.ok(document.body.textContent.includes('v' + pkg.version))
  assert.equal(previewButton('查看更新内容'), undefined)
  assert.deepEqual(checks, [firstTags, mainRef, manifest])
  await React.act(() => publish({ writable: false }))
  assert.equal(checks.length, 3)
  await React.act(async () => previewButton('检查更新').click())
  assert.deepEqual(checks.slice(3), [firstTags, mainRef])
  await React.act(async () => root.render(null))
  await open()
  assert.deepEqual(checks.slice(5), [firstTags, mainRef])
})

test('a stable tag on the current version takes precedence over all untagged main commits', async t => {
  const { checks } = await renderSettings(t, { github: githubFixture({ tags: [tag('v' + pkg.version)] }) })
  assert.deepEqual(checks, [firstTags, manifest])
  assert.match(document.body.textContent, /已是最新版本 · 正式版/)
  assert.doesNotMatch(document.body.textContent, /更新至/)
})

test('release notes are on demand, plain text and independent from the installation target', async t => {
  const manager = pluginManager('github:tayvey/dsh-nudge#' + 'b'.repeat(40))
  const oldTag = 'v' + pkg.version
  const tags = [tag(oldTag), tag('v99.0.0-rc.1'), tag(nextVersion), tag('nightly')]
  const fixture = githubFixture({ tags, version: nextVersion })
  const body = '新增试听功能。\n<img src="https://example.com/">'
  const { checks, writes } = await renderSettings(t, { manager, github: (path, options) => {
    if (path === '/releases/tags/' + nextVersion) return Response.json({ tag_name: nextVersion, body })
    if (path === '/releases/tags/' + oldTag) return Response.json({ tag_name: oldTag, body: '已安装版本的说明' })
    return fixture(path, options)
  } })
  assert.deepEqual(checks, [firstTags, manifest])
  const view = previewButton('查看更新内容')
  assert.equal(view.getAttribute('aria-expanded'), 'false')
  await React.act(async () => view.click())
  assert.equal(view.getAttribute('aria-expanded'), 'true')
  assert.ok(document.body.textContent.includes(body))
  assert.equal(document.querySelector('img'), null)
  assert.deepEqual(checks.slice(2), ['/releases/tags/' + nextVersion])
  const versions = document.querySelector('select[aria-label="更新内容版本"]')
  assert.deepEqual([...versions.options].map(option => option.value), [nextVersion, oldTag])
  await React.act(async () => {
    versions.value = oldTag
    versions.dispatchEvent(new window.Event('change', { bubbles: true }))
  })
  assert.match(document.body.textContent, /已安装版本的说明/)
  assert.ok(!document.body.textContent.includes(body))
  await React.act(async () => view.click())
  assert.doesNotMatch(document.body.textContent, /已安装版本的说明/)
  await React.act(async () => view.click())
  assert.equal(checks.length, 4)
  assert.deepEqual(writes, [])
  assert.deepEqual(manager.calls, [])
  await React.act(async () => previewButton('更新至 v' + nextVersion).click())
  assert.deepEqual(manager.calls, [[pkg.name, nextVersion, { spec: pinned }]])
})

test('the installed release can show its annotated tag when no GitHub Release exists', async t => {
  const name = 'v' + pkg.version
  const sha = 'b'.repeat(40)
  const fixture = githubFixture({ tags: [tag(name)] })
  const { checks } = await renderSettings(t, { github: (path, options) => {
    if (path === '/releases/tags/' + name) return new Response(null, { status: 404 })
    if (path === '/git/ref/tags/' + name) return Response.json({ object: { type: 'tag', sha } })
    if (path === '/git/tags/' + sha) return Response.json({
      tag: name, object: { type: 'commit', sha: head }, message: 'dsh-nudge ' + name + '\n\n插件管理页显示「任务提醒」。\n',
    })
    return fixture(path, options)
  } })
  await React.act(async () => previewButton('查看更新内容').click())
  assert.match(document.body.textContent, /已是最新版本 · 正式版/)
  assert.match(document.body.textContent, /插件管理页显示「任务提醒」。/)
  assert.ok(!document.body.textContent.includes('dsh-nudge ' + name))
  assert.deepEqual(checks.slice(2), ['/releases/tags/' + name, '/git/ref/tags/' + name, '/git/tags/' + sha])
})

test('manual updates still work with rate limits, a retry and a tag without notes', async t => {
  const name = 'v' + nextVersion
  const fixture = githubFixture({ tags: [tag(name)], version: nextVersion })
  let limited = true
  const { checks } = await renderSettings(t, { github: (path, options) => {
    if (path === '/releases/tags/' + name) {
      return limited ? new Response(null, { status: 429 }) : Response.json({ tag_name: name, body: '  ' })
    }
    if (path === '/git/ref/tags/' + name) return Response.json({ object: { type: 'commit', sha: head } })
    return fixture(path, options)
  } })
  await React.act(async () => previewButton('查看更新内容').click())
  assert.match(document.body.textContent, /限制了访问/)
  assert.equal(checks.length, 3)
  limited = false
  await React.act(async () => previewButton('重试').click())
  assert.match(document.body.textContent, /暂无更新说明/)
  assert.ok(previewButton('复制安装地址'))
  assert.equal(document.querySelector('code').textContent, pinned)
})

test('notes for another release or a moved tag are never shown as the selected version', async t => {
  const name = 'v' + pkg.version
  const fixture = githubFixture({ tags: [tag(name)] })
  const sha = 'c'.repeat(40)
  let moved = false
  await renderSettings(t, { github: (path, options) => {
    if (path === '/releases/tags/' + name) {
      return moved ? new Response(null, { status: 404 }) : Response.json({ tag_name: 'v9.0.0', body: '其他版本的说明' })
    }
    if (path === '/git/ref/tags/' + name) return Response.json({ object: { type: 'tag', sha } })
    if (path === '/git/tags/' + sha) return Response.json({
      tag: name, object: { type: 'commit', sha: 'b'.repeat(40) }, message: '其他提交的说明',
    })
    return fixture(path, options)
  } })
  await React.act(async () => previewButton('查看更新内容').click())
  assert.match(document.body.textContent, /所选版本不一致/)
  assert.doesNotMatch(document.body.textContent, /其他版本的说明/)
  moved = true
  await React.act(async () => previewButton('重试').click())
  assert.match(document.body.textContent, /标签已变更/)
  assert.doesNotMatch(document.body.textContent, /其他提交的说明/)
})

test('rechecking cancels pending notes and a late response cannot replace the new version', async t => {
  let fixture = githubFixture({ tags: [tag('v' + nextVersion)], version: nextVersion })
  let signal
  const pending = Promise.withResolvers()
  await renderSettings(t, { github: (path, options) => {
    if (path === '/releases/tags/v' + nextVersion) {
      signal = options.signal
      return pending.promise
    }
    if (path === '/releases/tags/v' + pkg.version) return Response.json({ tag_name: 'v' + pkg.version, body: '当前版本说明' })
    return fixture(path, options)
  } })
  await React.act(async () => previewButton('查看更新内容').click())
  assert.match(document.body.textContent, /正在读取更新内容/)
  fixture = githubFixture({ tags: [tag('v' + pkg.version, 'c'.repeat(40))], sha: 'c'.repeat(40) })
  await React.act(async () => previewButton('检查更新').click())
  assert.equal(signal.aborted, true)
  await React.act(async () => previewButton('查看更新内容').click())
  await React.act(async () => pending.resolve(Response.json({ tag_name: 'v' + nextVersion, body: '过期说明' })))
  assert.match(document.body.textContent, /当前版本说明/)
  assert.doesNotMatch(document.body.textContent, /过期说明/)
})

test('a first tag replaces a newer main offer on the next check without restarting the client', async t => {
  let tagged = false
  const main = githubFixture({ version: nextVersion })
  const stable = githubFixture({ tags: [tag('v' + pkg.version, 'c'.repeat(40))], sha: 'c'.repeat(40) })
  const manager = pluginManager('github:tayvey/dsh-nudge#' + 'b'.repeat(40))
  const { checks } = await renderSettings(t, { manager, github: (...args) => (tagged ? stable : main)(...args) })
  assert.ok(previewButton('更新至 v' + nextVersion))
  tagged = true
  await React.act(async () => previewButton('检查更新').click())
  assert.match(document.body.textContent, /已是最新版本 · 正式版/)
  assert.equal(previewButton('更新至 v' + nextVersion), undefined)
  assert.equal(checks.filter(path => path === mainRef).length, 1)
  assert.deepEqual(manager.calls, [])
})

test('GitHub main installs receive a copyable pinned spec and never trigger an update call', async t => {
  const manager = pluginManager('github:tayvey/dsh-nudge#main')
  const { checks } = await renderSettings(t, { manager, github: githubFixture({ version: nextVersion }) })
  assert.deepEqual(checks, [firstTags, mainRef, manifest])
  assert.match(document.body.textContent, /卸载旧版/)
  assert.equal(document.querySelector('code').textContent, pinned)
  assert.equal(previewButton('更新至 v' + nextVersion), undefined)
  let copied
  window.navigator.clipboard = { writeText: async text => { copied = text } }
  await React.act(async () => previewButton('复制安装地址').click())
  assert.equal(copied, pinned)
  assert.deepEqual(manager.calls, [])
})

test('checks all tag pages by numeric version and updates only on click with the matching commit', async t => {
  const manager = pluginManager('git+https://github.com/tayvey/dsh-nudge.git#' + 'b'.repeat(40), {
    step: 'install', result: { application: 'restart-required' },
  })
  const version = nextMajor + '.10.0'
  const tags = [tag('v' + nextMajor + '.9.0', 'c'.repeat(40)), ...Array(99).fill(tag('v99.0.0-beta.1'))]
  const fixture = githubFixture({ tags, version })
  const { checks } = await renderSettings(t, { manager, github: (path, options) => {
    if (path === '/tags?per_page=100&page=2') return Response.json([tag(version), tag('v' + nextMajor + '.2.0')])
    return fixture(path, options)
  } })
  assert.deepEqual(checks, [firstTags, '/tags?per_page=100&page=2', manifest])
  assert.deepEqual(manager.calls, [])
  const update = previewButton('更新至 v' + version)
  await React.act(async () => { update.click(); update.click() })
  assert.deepEqual(manager.calls, [[pkg.name, version, { spec: pinned }]])
  assert.match(document.body.textContent, /重启 dsh/)
})

test('an unrelated Git origin never receives an update even with a full SHA and update capability', async t => {
  const manager = pluginManager('github:another-user/dsh-nudge#' + head)
  await renderSettings(t, { manager, github: githubFixture({ tags: [tag('v' + nextVersion)], version: nextVersion }) })
  assert.equal(previewButton('更新至 v' + nextVersion), undefined)
  assert.match(document.body.textContent, /不支持直接更新/)
  assert.deepEqual(manager.calls, [])
})

test('tag errors never switch to main, and a mismatched manifest cannot install', async t => {
  const manager = pluginManager('github:tayvey/dsh-nudge#' + 'b'.repeat(40))
  let limited = true
  const fixture = githubFixture({ tags: [tag('v' + nextVersion)] })
  const { checks } = await renderSettings(t, { manager, github: (path, options) =>
    limited ? new Response(null, { status: 403 }) : fixture(path, options) })
  assert.match(document.body.textContent, /限制了访问/)
  assert.deepEqual(checks, [firstTags])
  limited = false
  await React.act(async () => previewButton('检查更新').click())
  assert.match(document.body.textContent, /版本不一致/)
  assert.deepEqual(checks, [firstTags, firstTags, manifest])
  assert.deepEqual(manager.calls, [])
})

test('failed updates report when the plugin manager restored the previous version', async t => {
  const manager = pluginManager('git+ssh://git@github.com/tayvey/dsh-nudge.git#' + 'b'.repeat(40), {
    step: 'install', result: { application: 'failed' }, restore: { application: 'applied' },
  })
  await renderSettings(t, { manager, github: githubFixture({ tags: [tag('v' + nextVersion)], version: nextVersion }) })
  await React.act(async () => previewButton('更新至 v' + nextVersion).click())
  assert.match(document.body.textContent, /已恢复旧版/)
  assert.equal(manager.calls.length, 1)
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
  await React.act(async () => previewButton('试听完成提示音').click())
  assert.equal(sounds[0].volume, 0.6)
  assert.equal(notifications.length, 0)
  await React.act(() => publish({ value: { ...form.getSnapshot().value, volume: 0 } }))
  assert.equal(document.querySelectorAll('button[aria-label^="试听"]:disabled').length, 4)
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
  assert.match(document.body.textContent, /试听按钮启用/)
  await React.act(async () => previewButton('试听完成提示音').click())
  assert.equal(sounds.length, 1)
  assert.doesNotMatch(document.body.textContent, /试听按钮启用/)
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
  assert.equal(document.querySelectorAll(':disabled').length, 13)
})
