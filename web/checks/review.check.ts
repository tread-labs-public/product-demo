import assert from 'node:assert/strict'
import test from 'node:test'
import { carryNotes, frameIn, momentAt } from '../src/bench/cut.ts'
import type { Scene } from '../src/model.ts'

function scenes(...lengths: number[]): Scene[] {
  return lengths.map(seconds => ({ seconds, headline: '', caption: '', kind: 'product' }))
}

test('a review frame on a cut opens the next scene, including after timing changes', () => {
  const cut = scenes(2.8, 3.2, 3.4)
  assert.deepEqual(momentAt(179, cut), { frame: 179, scene: 1, offset: 95 })
  const boundary = momentAt(180, cut)
  assert.deepEqual(boundary, { frame: 180, scene: 2, offset: 0 })
  assert.equal(frameIn(boundary, scenes(4.1, 3.2, 3.4)), 219)
})

test('shortening and restoring a scene preserves the original comment time and identity', () => {
  const first = scenes(3, 4, 3)
  const shorter = scenes(4, 2, 3)
  const note = { id: 7, frame: 200, text: 'Hold the last word' }
  const [carried] = carryNotes([note], first, shorter)
  assert.equal(carried.frame, 179)
  assert.deepEqual(carried.origin, { frame: 200, scene: 1, offset: 110 })
  const next = { id: 'new', frame: 135, text: 'Change the headline' }
  const restored = carryNotes([carried, next], shorter, first)
  assert.deepEqual(restored.map(n => [n.id, n.frame]), [['new', 105], [7, 200]])
  assert.deepEqual(restored[1], { ...note, origin: carried.origin })
})
