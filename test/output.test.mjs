import test from 'node:test'
import assert from 'node:assert/strict'
import { Config } from '../lib/index.js'
import { categories, outputFor } from '../lib/settings.js'
import { chime, windowsRequest } from '../lib/windows.js'

test('eight independent switches and one bounded, shared volume are live settings', () => {
  const defaults = Config({})
  assert.equal(Object.keys(defaults).length, 9)
  assert.equal(defaults.volume.get(), 60)
  for (const volume of [-1, 1.5, 101]) assert.throws(() => Config({ volume }))
  for (const { id } of categories) {
    for (const sound of [true, false]) {
      for (const toast of [true, false]) {
        const config = Config({ [id + 'Sound']: sound, [id + 'Toast']: toast, volume: 34 })
        for (const { id: category } of categories) {
          const output = outputFor(config, { category, text: 'Message' })
          assert.equal(output?.volume ?? 0, category === id && !sound ? 0 : 34)
          assert.equal(Boolean(output?.toast), category !== id || toast)
          if (!sound && !toast && category === id) assert.equal(output, undefined)
        }
      }
    }
  }
})

test('zero volume preserves silent Windows notifications and avoids unnecessary processes', () => {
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

test('all categories use the same WAV, scaled at the sample level', () => {
  const samples = [0, 50, 100].map(chime)
  const full = samples[2]
  assert.equal(full.toString('ascii', 0, 4), 'RIFF')
  assert.equal(full.toString('ascii', 8, 12), 'WAVE')
  assert.equal(full.readUInt32LE(40), full.length - 44)
  let peak = 0
  for (let i = 44; i < full.length; i += 2) {
    assert.equal(samples[0].readInt16LE(i), 0)
    peak = Math.max(peak, Math.abs(full.readInt16LE(i)))
    assert.ok(Math.abs(samples[1].readInt16LE(i) * 2 - full.readInt16LE(i)) <= 1)
  }
  assert.ok(peak > 10000 && peak < 32767)
})

test('PowerShell receives only data via stdin and the toast has no system sound', () => {
  const toast = { title: 'dsh · 研发 & <项目> "$name"', body: '请查看会话' }
  const withToast = windowsRequest({ volume: 0, toast })
  const soundOnly = windowsRequest({ volume: 50 })
  const read = request => JSON.parse(Buffer.from(request.input, 'base64').toString('utf8'))
  assert.deepEqual(withToast.args, soundOnly.args)
  assert.deepEqual(read(withToast), { toast })
  assert.deepEqual(read(soundOnly), { wave: chime(50).toString('base64') })
  const script = withToast.args.at(-1)
  assert.doesNotMatch(script, /"/)
  const template = script.match(/\$doc\.LoadXml\('(.+)'\)/)[1].replaceAll("''", "'")
  assert.match(template, /<audio silent='true'/)
  assert.match(script, /CreateTextNode/)
})
