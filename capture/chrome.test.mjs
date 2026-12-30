import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startChrome } from './chrome.mjs';

test('a Chrome that never answers is closed and replaced; one that never does ends in an error', async (t) => {
  const alive = setInterval(() => {}, 1_000); // a real Chrome's process keeps Node running while it hangs
  t.after(() => clearInterval(alive));
  const closed = [];
  const fake = (hangs) => { let n = 0; return async () => { const id = ++n; return { id, newContext: () => (id <= hangs ? new Promise(() => {}) : Promise.resolve({ close: async () => {} })), close: async () => { closed.push(id); } }; }; };
  assert.equal((await startChrome({}, { waits: [20, 20, 20], launch: fake(2) })).id, 3);
  assert.deepEqual(closed, [1, 2]);
  await assert.rejects(startChrome({}, { waits: [20, 20], launch: fake(9) }), /never answered/);
});
