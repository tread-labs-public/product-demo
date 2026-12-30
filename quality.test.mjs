import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, cp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { clockOf } from './audio/soundtrack.mjs';
import { reviewFrames, scriptFor, timeline } from './quality.mjs';

const read = file => JSON.parse(readFileSync(new URL('test/fixtures/launch/' + file + '.json', import.meta.url)));

test('sampling gives exactly 48 distinct frames including the press, its two states and the final hold', () => {
  const cues = { scenes: [{ id: 'title', until: 3 }, { typedAt: 4, click: { at: 5.5 }, revealAt: 5.6 }], proofAt: 7 };
  const frames = reviewFrames(300, 10, cues);
  assert.equal(frames.length, 48);
  assert.deepEqual(frames, [...new Set(frames)].sort((a, b) => a - b));
  for (const f of [0, 87, 95, 121, 163, 165, 169, 176, 210, 299]) assert.ok(frames.includes(f), String(f));
  for (const n of [48, 49, 90, 611, 1350]) {
    const samples = reviewFrames(n, n / 30, cues);
    assert.equal(new Set(samples).size, 48);
    assert.ok(samples.every(f => f >= 0 && f < n));
  }
});

test('shared narration is timed to speech and rejects text changed after recording', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'film-script-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const film = read('film'), { scenes } = clockOf(film);
  const lines = scenes.map(s => 'Line for ' + s.id);
  const voice = 'example', model = 'eleven_v4', takes = {};
  await mkdir(join(dir, 'voice'));
  const sample = join(dir, 'take.mp3');
  execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=0.4', '-af', 'adelay=125:all=1', sample]);
  for (const [i, { id }] of scenes.entries()) {
    const name = String(i + 1).padStart(2, '0') + '-' + id + '.mp3';
    await cp(sample, join(dir, 'voice', name));
    takes[name] = createHash('sha256').update(JSON.stringify([voice, model, lines[i]])).digest('hex');
  }
  const save = () => writeFile(join(dir, 'voice.json'), JSON.stringify({ voice, model, lines }));
  await save();
  await writeFile(join(dir, 'voice/takes.json'), JSON.stringify(takes));
  const script = await scriptFor(dir, film, join);
  assert.deepEqual(script.map(s => s.text), lines);
  assert.equal(script[0].at, 0.25);
  assert.ok(Math.abs(script[0].until - 0.65) < 0.02);
  lines[0] = 'New copy';
  await save();
  assert.equal(await scriptFor(dir, film, join), undefined);
});

test('a child swatch and its parent have distinct click targets, even when they show the same color', () => {
  const film = read('film');
  film.layout = { establish: { region: null, box: [0, 0, 1920, 1080] }, focus: { region: null, box: [0, 0, 1920, 1080] } };
  const pointer = { click: 1.5, to: 'dark', glide: [0.25, 0.6] };
  film.shots = { choose: { D: 5, start: 'before', end: 'after', layout: { pointer }, pacing: { reveal: [1.6, 0.3] } } };
  film.hit = { shot: 'choose', at: 3 };
  const lift = { w: 400, h: 200, regions: { tile: { x: 50, y: 25, w: 300, h: 150 }, dark: { x: 180, y: 35, w: 80, h: 70 } } };
  const index = { lifts: { before: lift, after: lift } };
  const click = { x: 80, y: 145, box: [55, 130, 50, 30] };
  const run = () => timeline(film, index, { lifts: { before: { click } } });
  assert.match(run().issues[0].fix, /Target tile with tx 0.1 and ty 0.8/);
  Object.assign(pointer, { to: 'tile', tx: 0.1, ty: 0.8 });
  assert.deepEqual(run().issues, []);
  pointer.fadeOut = [0.8, 0.2];
  assert.match(run().issues[0].problem, /not settled/);
  delete pointer.fadeOut;
  film.bookends.end.proof = { from: 'dark' };
  film.layout.establish.box = [1000, 2000, 400, 200];
  assert.equal(run().issues.length, 2);
});
