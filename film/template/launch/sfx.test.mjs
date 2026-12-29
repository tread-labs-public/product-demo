// node --test: the film's sound effects (sfx.mjs), read off the fixture's clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FPS, scenesOf } from './compose.mjs';
import { LAUNCH_SFX, launchCues } from './sfx.mjs';
import { synth } from '../sfx.mjs';

const read = (f) => JSON.parse(readFileSync(join(import.meta.dirname, '../../../test/fixtures/launch', f), 'utf8'));
const FIXTURE = { ...read('film.json'), brand: read('brand.json') };
const at = (cues, sound) => cues.filter((c) => c.sound === sound).map((c) => +(c.f / FPS).toFixed(3));
const near = (xs, t) => xs.some((x) => Math.abs(x - t) < 1e-3);

test('every sound has its cause: title, clicks, cuts, the drop, the roll, the hit, the recede and the end card', () => {
  const cues = launchCues(FIXTURE), { shots, starts, durs } = scenesOf(FIXTURE), s = (id) => starts[shots.findIndex((x) => x.id === id)];
  const sh = (id) => FIXTURE.shots[id];
  // a click on each cursor click, the body's and the end card's
  const clicks = at(cues, 'click');
  assert.ok(near(clicks, s('bridge') + sh('bridge').layout.pointer.click) && near(clicks, s('resolve') + sh('resolve').layout.pointer.click));
  assert.ok(near(clicks, s('end') + (FIXTURE.bookends.end.click ?? 2.05)));
  assert.equal(clicks.length, 3, 'nothing clicks but the cursor');
  // a whoosh peaking on each dive or whip cut: setup dives, bridge whips out (hero whips in on the same cut: one whoosh)
  const cutAt = (id) => s(id) + durs[shots.findIndex((x) => x.id === id)] - (sh(id).overlap ?? 0);
  const peaks = cues.filter((c) => c.sound === 'whoosh' && c.frames === 10).map((c) => +((c.f + 5) / FPS).toFixed(3));
  assert.deepEqual(peaks, [cutAt('setup'), cutAt('bridge')].map((x) => +x.toFixed(3)));
  assert.deepEqual(cues.find((c) => near([(c.f + 5) / FPS], cutAt('bridge')) && c.sound === 'whoosh').pan, [LAUNCH_SFX.pan, -LAUNCH_SFX.pan], 'a whip pans right to left');
  // the dropped resolve card lands, then bounces softer
  const pops = cues.filter((c) => c.sound === 'pop' && c.f / FPS > s('resolve') && c.f / FPS < s('resolve') + 1);
  assert.deepEqual(pops.map((c) => c.gain), [LAUNCH_SFX.land, LAUNCH_SFX.bounce]);
  // the setup's roll ticks and lands; the hit dips the bed; the URL ticks once a character
  const roll = cues.filter((c) => c.sound === 'tick' && c.f / FPS < s('bridge'));
  assert.ok(roll.length > 2 && roll.at(-1).gain === LAUNCH_SFX.rollLand);
  const hit = cues.filter((c) => c.duck);
  assert.equal(hit.length, 1);
  assert.ok(Math.abs(hit[0].f / FPS - (s('hero') + FIXTURE.hit.at)) < 1e-3);
  assert.equal(cues.filter((c) => c.sound === 'tick' && c.f / FPS > s('end')).length, FIXTURE.brand.url.length);
  // sorted, and all of them sounds the synth knows
  assert.deepEqual(cues.map((c) => c.f), [...cues.map((c) => c.f)].sort((a, b) => a - b));
  assert.doesNotThrow(() => synth(cues, { seconds: scenesOf(FIXTURE).T, fps: FPS, rate: 8000, seed: 'f' }));
});

test('swaps: a soft tick as each lands, the plain reveal first; none under a roll that already ticks', () => {
  const s = (id) => { const { shots, starts } = scenesOf(FIXTURE); return starts[shots.findIndex((x) => x.id === id)]; };
  const ticks = (K, id) => launchCues(K).filter((c) => c.sound === 'tick' && c.f / FPS >= s(id) && c.f / FPS < s(id) + K.shots[id].D);
  const got = ticks(FIXTURE, 'bridge');
  assert.deepEqual(got.map((c) => +(c.f / FPS - s('bridge')).toFixed(2)), [1.1, 1.25]);
  assert.ok(got.every((c) => c.gain === LAUNCH_SFX.swap));
  const K = structuredClone(FIXTURE), n = ticks(K, 'setup').length;
  K.shots.setup.layout.swaps = [{ region: 'count', at: 1.2, dur: 0.1 }, { region: 'count', at: 1.8, dur: 0.1 }];
  assert.equal(ticks(K, 'setup').length, n + 1);
});

test('no cursor, no click; no hit, no dip; the same film, the same cues', () => {
  const K = structuredClone(FIXTURE);
  for (const s of Object.values(K.shots)) delete s.layout?.pointer;
  delete K.hit;
  const cues = launchCues(K);
  assert.equal(at(cues, 'click').length, 1, 'only the end card\'s');
  assert.equal(cues.filter((c) => c.duck).length, 0);
  assert.deepEqual(launchCues(FIXTURE), launchCues(structuredClone(FIXTURE)));
});

test('the sunrise title: air as the horizon rises, a chime as the line is lit, a whoosh as the rim sweeps out', () => {
  const cues = launchCues(FIXTURE).filter((c) => c.f / FPS < 2.61);
  // the line is lit 1.7 s before the rim leaves: 3 words at 2.5 a second, and half a second
  assert.deepEqual(cues.map((c) => [c.sound, +(c.f / FPS).toFixed(3)]), [['air', 0], ['chime', 0.9], ['whoosh', 2.6]]);
});
