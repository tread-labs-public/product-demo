// node --test: the schema, lint, the colours, the camera and the sounds. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndex } from '../spec.mjs';
import { contrast, luminance } from '../brand.mjs';
import { synth } from '../sfx.mjs';
import { camera, center, corners, H, project, tip, W } from './camera.mjs';
import { lint } from './lint.mjs';
import { INK, palette } from './palette.mjs';
import { emberCues } from './sfx.mjs';
import { beatsOf, SYMBOLS, validate } from './spec.mjs';
import { F, FPS, wordFrames } from './timing.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/pixel-ember');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json'), brand = read('brand.json'), REPORT = read('lifts/lift-report.json');
const lifts = () => buildIndex(REPORT, { list: read('lifts/list/parts.json'), done: read('lifts/done/parts.json') });
const codes = (list) => [...new Set(list.map((e) => e.code))];
const PICTURE = ['..X..', '.X.X.', 'X...X', '.X.X.', '..X..'];

test('a good film passes, with every symbol, a picture and the optional keys', () => {
  assert.deepEqual(validate(FILM), []);
  assert.deepEqual(validate(FILM, lifts()), []);
  for (const symbol of [...SYMBOLS, PICTURE, Array(17).fill('X'.repeat(17))]) assert.deepEqual(validate({ ...FILM, symbol }), []);
  assert.deepEqual(validate({ ...FILM, id: 'a_b-1', brief: 'A note.', lifts: 'shots/one' }), []);
  for (const hook of ['Ready?', 'Hello, Zoë!', '12 left', 'Готово.', 'a b c d e f g h']) assert.deepEqual(validate({ ...FILM, hook, payoff: hook }), []);
});

test('a broken film names every error and its scene', () => {
  for (const key of Object.keys(FILM)) {
    const { [key]: _, ...rest } = FILM;
    assert.deepEqual(validate(rest).map((e) => [e.code, e.detail.split(':')[0]]), [['SPEC_SCHEMA', key]]);
  }
  for (const [patch, code, shot] of [
    [{ style: 'launch' }, 'SPEC_SCHEMA', null], [{ zoom: 5 }, 'VOCAB_GAP', null], [{ fps: 30 }, 'VOCAB_GAP', null], [{ symbol: 'rocket' }, 'SPEC_SCHEMA', 'hook'],
    [{ lifts: '../lifts' }, 'SPEC_SCHEMA', null], [{ id: 'a b' }, 'SPEC_SCHEMA', null], [{ after: 'list' }, 'SPEC_STATES_IDENTICAL', 'result'],
    [{ action: 'x"]' }, 'SPEC_SCHEMA', 'action'], [{ result: { x: 0, y: 0, w: 9, h: 9 } }, 'SPEC_SCHEMA', 'result'],
  ]) assert.deepEqual(validate({ ...FILM, ...patch }).map((e) => [e.code, e.shot]), [[code, shot]], JSON.stringify(patch));
  for (const symbol of [[], Array(5).fill('.....'), Array(18).fill('..X..'), Array(5).fill('X'.repeat(18)), ['XXXXX', '..X..', 'XXXX', '..X..', 'XXXXX'], Array(5).fill('..Y..'), [null, 1, 2, 3, 4]]) {
    assert.deepEqual(codes(validate({ ...FILM, symbol })), ['SPEC_SCHEMA']);
  }
  for (const text of ['', ' ', '.', 'Two\nlines', 'A  gap', ' pad', 'A\u00a0b', 'a b c d e f g h i', 'x'.repeat(25), 'This one runs on for far too long to be read.', 7, null, ['a']]) {
    assert.deepEqual(validate({ ...FILM, hook: text, payoff: text }).map((e) => e.code), ['SPEC_COPY', 'SPEC_COPY'], JSON.stringify(text));
  }
});

test('hostile input is refused and never throws', () => {
  const odd = [null, undefined, true, 0, '', 'x', [], [[]], {}, 'constructor', '__proto__', 'toString', { length: 5 }];
  for (const film of [...odd, JSON.parse('{"__proto__":{"style":"pixel-ember"},"constructor":1}')]) for (const index of [undefined, lifts()]) assert.ok(validate(film, index).length, JSON.stringify(film));
  for (const key of Object.keys(FILM)) {
    for (const v of odd) assert.ok(validate({ ...FILM, [key]: v }, lifts()).length || v === 'x' || typeof v === 'string', `${key}: ${JSON.stringify(v)}`);
    for (const name of ['constructor', '__proto__']) if (['before', 'after', 'action', 'result'].includes(key)) assert.ok(validate({ ...FILM, [key]: name }, lifts()).length);
  }
});

test('the lifts must be two whole screens that hold the two parts', () => {
  for (const [edit, code] of [
    [(i) => { i.failures = ['list differs']; }, 'LIFTS_FAILED'], [(i) => { delete i.lifts.done; }, 'SPEC_PART_MISSING'], [(i) => { i.lifts.done.mode = 'image'; }, 'LIFT_SURFACE'],
    [(i) => { i.lifts.done.regions = {}; }, 'SPEC_REGION_MISSING'], [(i) => { i.lifts.done.regions.row.x = 900; }, 'SPEC_REGION_BOUNDS'],
    [(i) => { i.lifts.done.regions.row.w = 0; }, 'SPEC_REGION_BOUNDS'], [(i) => { i.lifts.done.h = 800; }, 'SPEC_STATES_MISALIGNED'],
    [(i) => { for (const l of Object.values(i.lifts)) l.w = 700; }, 'EMBER_SCREEN'],
  ]) {
    const index = lifts();
    edit(index);
    assert.ok(codes(validate(FILM, index)).includes(code), code);
  }
});

test('the clock: each line can be read, one press, the proof holds, and every beat is a frame of the film', () => {
  assert.equal(F.end / FPS, 347 / 30);
  for (const [start, stop] of [[F.hook, F.resolve], [F.payoff, F.end]]) assert.ok(stop - wordFrames('a b c d e f g h', start).at(-1) - 6 >= 24);
  assert.ok(F.reveal < F.wide && F.wide < F.push && F.cut < F.actionLock && F.actionLock < F.cursor && F.cursor < F.press && F.press < F.release && F.release <= F.move && F.move < F.lock);
  assert.ok(F.proof > F.lock + 4 && F.exit - F.proof >= 30 && F.end - F.latch >= 24);
  const beats = beatsOf(FILM);
  assert.ok(beats.every(({ name, eye, f }, i) => name && eye && Number.isInteger(f) && f < F.end && f > (beats[i - 1]?.f ?? -1)));
});

test('lint: the fixture is clean, a part in any corner still gets its four marks, and each rule has a film that breaks it', () => {
  assert.deepEqual(lint({ ...FILM, brand }, lifts()), { errors: [], warnings: [] });
  for (const x of [0, 1280 - 32]) for (const y of [0, 720 - 32]) {
    const i = lifts();
    i.lifts.list.regions.tidy = { x, y, w: 32, h: 32, minTextPx: 14 };
    i.lifts.done.regions.row = { x, y, w: 32, h: 32, minTextPx: 14 };
    assert.deepEqual(lint({ ...FILM, brand }, i).errors, [], `${x},${y}`);
  }
  const run = (box, lift = 'list', part = 'tidy', accent = brand.accent) => {
    const i = lifts();
    i.lifts[lift].regions[part] = { minTextPx: 14, ...box };
    return lint({ ...FILM, brand: { ...brand, accent } }, i);
  };
  assert.deepEqual(codes(run({ x: 0, y: 0, w: 1280, h: 720 }).errors), ['EMBER_GLIDE']);
  assert.deepEqual(codes(run({ x: 600, y: 300, w: 1, h: 1 }, 'done', 'row').errors), ['EMBER_LOCK']);
  assert.deepEqual(codes(run({ x: 60, y: 60, w: 500, h: 500 }, 'done', 'row').warnings), ['PHONE_LEGIBLE']);
  assert.deepEqual(codes(run(lifts().lifts.list.regions.tidy, 'list', 'tidy', '#1a1a40').warnings), ['ACCENT_DARK']);
});

test('the camera carries the control in without a jump, and holds still through the press', () => {
  const screen = { w: 1280, h: 720 }, action = { x: 290, y: 120, w: 80, h: 24 }, far = { x: 900, y: 600, w: 200, h: 60 };
  const poses = Array.from({ length: F.actionLock - F.wide + 1 }, (_, i) => { const c = camera(F.wide + i, screen, action, action); return { z: c.z, at: center(project(c, action)) }; });
  for (let i = 1; i < poses.length; i += 1) {
    const step = Math.hypot(...poses[i].at.map((v, k) => v - poses[i - 1].at[k]));
    assert.ok(poses[i].z > poses[i - 1].z && poses[i].z / poses[i - 1].z < 1.45 && step < 160, `frame ${F.wide + i}: ${poses[i].z / poses[i - 1].z}, ${step}`);
  }
  assert.deepEqual(camera(F.release, screen, action, action), camera(F.release - 1, screen, action, action));
  for (let f = F.release; f <= F.lock; f += 1) { // a far result is in the picture from the first frame
    const b = project(camera(f, screen, action, far), far);
    assert.ok(b.x > 0 && b.y > 0 && b.x + b.w < W && b.y + b.h < H);
  }
  const right = camera(F.cut, screen, { x: 1060, y: 90, w: 190, h: 56 }, far);
  assert.ok(right.x + right.z * screen.w >= W - 0.01, 'the first close frame shows no bare edge');
  const c = corners({ x: 300, y: 300, w: 400, h: 100 }, 9);
  assert.deepEqual([c.x1 - c.x0, c.arm], [450, 3]);
});

test('the pointer presses inside the control: past the label of a wide one, near the end of a narrow one', () => {
  assert.deepEqual(tip({ x: 300, y: 500, w: 1300, h: 90 }, 1050), [1080, 540]);
  assert.deepEqual(tip({ x: 800, y: 500, w: 300, h: 90 }, 1050), [1050, 540]);
});

test('any accent gives a plate with depth, type that reads on black, and a dark symbol that reads on the plate', () => {
  for (const accent of ['#ff8537', '#86cf4c', '#4f7dff', '#ff5a5f', '#d946ef', '#facc15', '#000000', '#ffffff', '#0a0a40']) {
    const p = palette(accent), light = p.stops.map(([, c]) => luminance(c));
    assert.ok(light.every((l, i) => !i || l >= light[i - 1]), `${accent}: ${light}`);
    assert.ok((light.at(-1) + 0.05) / (light[0] + 0.05) > 1.7, `${accent} is flat: ${light}`);
    assert.ok(light.every((l) => contrast(l, luminance(INK)) >= 1.9), `${accent}: the symbol sinks into the plate`);
    assert.ok(contrast(luminance(p.ember), 0) >= 4 && contrast(luminance(p.apricot), 0) >= 6 && contrast(luminance(p.cream), 0) >= 14, accent);
    for (const c of [p.ember, p.deep, p.apricot, p.peach, p.cream, ...p.black, ...p.stops.map(([, s]) => s)]) assert.match(c, /^#[0-9a-f]{6}$/);
  }
});

test('the sounds: inside the film, quiet, one click on the press, silence while the result and the ending are read', () => {
  for (const symbol of [...SYMBOLS, PICTURE]) {
    const cues = emberCues({ symbol });
    assert.ok(cues.every((c, i) => c.f >= (cues[i - 1]?.f ?? 0) && c.f < F.finalStill && c.gain > 0 && c.gain <= 0.36));
    assert.deepEqual(cues.filter((c) => c.sound === 'click').map((c) => c.f), [F.press, F.latch]);
    assert.ok(!cues.some((c) => c.f > F.lock && c.f < F.exit));
    const { left } = synth(cues, { seconds: F.end / FPS, fps: FPS, rate: 8000, seed: 'test' });
    assert.ok(left.some((v) => v) && left.every((v) => Math.abs(v) < 1));
  }
  assert.notDeepEqual(emberCues({ symbol: 'grid' }), emberCues({ symbol: 'fold' }));
});
