import test from 'node:test'
import assert from 'node:assert/strict'
import { Config } from '../lib/index.js'
import { categories, defaultTones, outputFor, toneIds } from '../lib/settings.js'
import { readFile, readdir } from 'node:fs/promises'
import { Context } from '@deepseek-ai/cordis'
import { openFeed } from '../lib/feed.js'

test('plugin manager can resolve localized titles without changing the package name', async () => {
  const { default: pkg } = await import('dsh-nudge/package.json', { with: { type: 'json' } })
  assert.equal(pkg.name, 'dsh-nudge')
  for (const [language, title] of [['en', 'Task Reminders'], ['zh', '任务提醒']]) {
    const { default: locale } = await import(`${pkg.name}/locale/${language}.json`, { with: { type: 'json' } })
    assert.equal(locale.meta.title, title)
  }
})

test('eight independent switches, four tones and one bounded, shared volume are live settings', () => {
  const defaults = Config({})
  assert.equal(Object.keys(defaults).length, 13)
  assert.equal(defaults.volume.get(), 60)
  for (const volume of [-1, 1.5, 101]) assert.throws(() => Config({ volume }))
  for (const { id } of categories) {
    assert.equal(defaults[id + 'Tone'].get(), defaultTones[id])
    assert.throws(() => Config({ [id + 'Tone']: 'missing' }))
    for (const tone of toneIds) {
      const config = Config({ [id + 'Tone']: tone })
      for (const { id: category } of categories) {
        const output = outputFor(config, { category, text: 'Message' })
        assert.equal(output.tone, category === id ? tone : defaultTones[category])
      }
    }
    for (const sound of [true, false]) {
      for (const toast of [true, false]) {
        const config = Config({ [id + 'Sound']: sound, [id + 'Toast']: toast, volume: 34 })
        for (const { id: category } of categories) {
          const output = outputFor(config, { category, text: 'Message' })
          assert.equal(output?.volume ?? 0, category === id && !sound ? 0 : 34)
          assert.equal(output?.tone, category === id && !sound ? undefined : defaultTones[category])
          assert.equal(Boolean(output?.toast), category !== id || toast)
          if (!sound && !toast && category === id) assert.equal(output, undefined)
        }
      }
    }
  }
})

test('zero volume preserves silent notifications and suppresses sound-only events', () => {
  const request = { category: 'approval', text: 'Waiting' }
  assert.deepEqual(outputFor(Config({ volume: 0 }), request), {
    volume: 0, toast: { title: 'dsh', body: 'Waiting' },
  })
  assert.equal(outputFor(Config({ volume: 0, approvalToast: false }), request), undefined)
  const config = Config({})
  let level = 11
  const live = { ...config, volume: { get: () => level } }
  assert.equal(outputFor(live, request).volume, 11)
  level = 96
  assert.equal(outputFor(live, request).volume, 96)
})

test('only one window receives a reminder, with desktop priority and no replay', async () => {
  const host = new Context()
  let route
  host.connection = { fetch: { register: handler => { route = handler } } }
  const send = openFeed(host)
  async function connect(desktop) {
    const controller = new AbortController()
    const response = await route.fetch(new Request('https://app' + route.path + (desktop ? '?desktop=1' : ''), {
      signal: controller.signal,
    }))
    assert.match(response.headers.get('cache-control'), /no-store/)
    const reader = response.body.getReader()
    const read = async () => new TextDecoder().decode((await reader.read()).value)
    assert.equal(await read(), '\n')
    return { reader, read, abort: () => controller.abort() }
  }
  send({ volume: 1 })
  const desktop = await connect(true)
  const web = await connect(false)
  const latest = await connect(true)
  send({ volume: 2 })
  assert.deepEqual(JSON.parse(await latest.read()), { volume: 2 })
  latest.abort()
  assert.ok((await latest.reader.read()).done)
  send({ volume: 3 })
  assert.deepEqual(JSON.parse(await desktop.read()), { volume: 3 })
  await desktop.reader.cancel()
  send({ volume: 4 })
  assert.deepEqual(JSON.parse(await web.read()), { volume: 4 })
  await host.fiber.dispose()
  assert.ok((await web.reader.read()).done)
})

test('the shipped plugin has no shell or process launcher', async () => {
  const lib = new URL('../lib/', import.meta.url)
  for (const name of await readdir(lib)) {
    const source = await readFile(new URL(name, lib), 'utf8')
    assert.doesNotMatch(source, /powershell|child_process|execFile|cmd\.exe/i)
  }
})
