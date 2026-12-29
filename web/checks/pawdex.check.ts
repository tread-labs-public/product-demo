import assert from 'node:assert/strict'
import test from 'node:test'
import { pawdex } from '../src/pawdex.ts'
import { daytrip } from '../src/daytrip.ts'
import { review } from '../src/director.ts'

test('Pawdex offers an editable five-scene story with a valid duration in each style', () => {
  const sample = pawdex('pro-max')
  assert.equal(sample.source.fullName, 'Example/Pawdex')
  assert.equal(sample.plan.accent, '#66ff99')
  assert.equal(sample.plan.scenes.reduce((n, s) => n + s.seconds, 0), 15)
  assert.deepEqual(pawdex('pro-max', '15 seconds in #66ff99'), sample)
  const direction = 'Cream paper, amber accents, gentle fade'
  for (const style of ['launch', 'pro-max', 'signal', 'pixel-ember', 'scratch'] as const) {
    for (let length = 12; length <= 26; length++) {
      const { plan } = pawdex(style, length + ' seconds #ff975f', direction)
      assert.deepEqual(review(plan), [])
      assert.equal(plan.style, style)
      assert.equal(plan.accent, '#ff975f')
      assert.equal(plan.styleBrief, style === 'scratch' ? direction : undefined)
      assert.equal(plan.scenes.length, 5)
      assert.equal(Math.round(plan.scenes.reduce((n, s) => n + s.seconds, 0) * 10), length * 10)
    }
  }
})

test('decimal durations round to the nearest tenth across samples', () => {
  for (const make of [pawdex, daytrip]) {
    for (const [text, seconds] of [['18.5 seconds', 18.5], ['20.0s', 20], ['14.26 secs', 14.3]] as const) {
      const { plan } = make('pro-max', text)
      assert.deepEqual(review(plan), [])
      assert.equal(Math.round(plan.scenes.reduce((n, s) => n + s.seconds, 0) * 10), seconds * 10)
    }
  }
})
