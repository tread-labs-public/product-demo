import assert from 'node:assert/strict'
import test from 'node:test'
import { byteRange, originFor } from '../server/http.mjs'

test('serves film fragments for seeking and resuming downloads', () => {
  assert.deepEqual(byteRange('bytes=200-', 300), { start: 200, end: 299 })
  assert.deepEqual(byteRange('bytes=-20', 300), { start: 280, end: 299 })
  assert.deepEqual(byteRange('bytes=10-100', 50), { start: 10, end: 49 })
  for (const h of ['bytes=300-', 'bytes=-0', 'bytes=-', 'bytes=5-2', 'bytes=0-2,4-6']) {
    assert.equal(byteRange(h, 300), false)
  }
})
test('pins the origin when configured and forbids ambiguous hosts', () => {
  assert.equal(originFor('localhost:4185'), 'http://localhost:4185')
  assert.equal(originFor('studio.example.com'), 'https://studio.example.com')
  assert.equal(originFor('localhost', 'https://studio.example.com'), undefined)
  assert.equal(originFor('example.net@localhost'), undefined)
})
test('ignores an explicit default port but refuses malformed ports', () => {
  assert.equal(
    originFor('studio.example.com:443', 'https://studio.example.com'),
    'https://studio.example.com',
  )
  assert.equal(originFor('studio.example.com:99999'), undefined)
})
