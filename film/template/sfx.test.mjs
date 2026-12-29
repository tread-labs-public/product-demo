// node --test: synth draws cues seeded: the same film sounds the same, silence before its first cue, no clipping.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ducks, synth, wav } from './sfx.mjs';

const CUES = [{ f: 6, sound: 'air', gain: 0.1, pan: 0, frames: 12 }, { f: 12, sound: 'click', gain: 0.3, pan: 0.6 }, { f: 15, sound: 'impact', gain: 0.32, pan: 0, duck: true },
  { f: 15, sound: 'chime', gain: 0.16, pan: 0, note: 880 }, { f: 20, sound: 'whoosh', gain: 0.28, pan: [0.6, -0.6], frames: 10 }, { f: 30, sound: 'tick', gain: 0.09, pan: 0 }, { f: 34, sound: 'pop', gain: 0.15, pan: 0 }];

test('ducks: the music dips under the hit only; an unknown sound is refused', () => {
  assert.deepEqual(ducks(CUES), [15]);
  assert.throws(() => synth([{ f: 0, sound: 'boing', gain: 1, pan: 0 }], { seconds: 1, fps: 30, rate: 8000, seed: 'x' }), /unknown sound "boing"/);
});

test('synth: seeded, silent before the first cue, sound after it, within full scale; wav: a stereo float WAV', () => {
  const opts = { seconds: 2, fps: 30, rate: 48000, seed: 'a-film' };
  const cues = CUES;
  const a = synth(cues, opts), b = synth(cues, opts), c = synth(cues, { ...opts, seed: 'another-film' });
  assert.equal(a.left.length, 96000);
  assert.deepEqual(a.left, b.left, 'the same film, the same samples');
  assert.notDeepEqual(a.left, c.left, 'another film, other noise');
  const first = Math.round((cues[0].f / 30) * 48000);
  assert.ok(first > 0 && a.left.subarray(0, first).every((x) => x === 0) && a.right.subarray(0, first).every((x) => x === 0), 'nothing before the first cue');
  const peak = [...a.left, ...a.right].reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert.ok(peak > 0.05 && peak < 1, `peak ${peak}`);
  assert.ok(synth([], opts).left.every((x) => x === 0), 'no cues, silence');
  const w = wav(a, 48000), v = new DataView(w.buffer);
  assert.equal(String.fromCharCode(...w.subarray(0, 4)), 'RIFF');
  assert.deepEqual([v.getUint16(20, true), v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true)], [3, 2, 48000, 32]);
  assert.equal(w.length, 44 + 96000 * 8);
  assert.equal(v.getFloat32(44 + first * 8 + 8 * 100, true), a.left[first + 100]);
});
