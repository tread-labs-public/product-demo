// node --test: the Pro Max schema, clock, sounds, framing and numbers, all in Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndex } from '../spec.mjs';
import { series, valueText } from './evidence.mjs';
import { destination, project, travel } from './geometry.mjs';
import { lint } from './lint.mjs';
import { score } from './score.mjs';
import { OVERVIEW, TIMING, plan, validate } from './spec.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/pro-max');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json'), BRAND = read('brand.json');
const INDEX = buildIndex(read('lifts/lift-report.json'), { board: read('lifts/board/parts.json') });
const codes = (film, index) => validate(film, index).map((e) => e.code);
const edit = (path, value, from = FILM) => {
  const film = structuredClone(from), keys = path.split('.'), last = keys.pop();
  const o = keys.reduce((v, k) => v[k], film);
  if (value === undefined) delete o[last]; else o[last] = value;
  return film;
};

test('validate: the fixture and the example pass', () => {
  assert.deepEqual(validate(FILM), []);
  assert.deepEqual(validate(FILM, INDEX), []);
  const example = JSON.parse(readFileSync(join(import.meta.dirname, '../../../examples/tasks/styles/pro-max/film.json'), 'utf8'));
  assert.deepEqual(validate(example), []);
});

test('validate: each broken value gives its code', () => {
  for (const [path, value, code] of [
    ['style', 'launch', 'SPEC_SCHEMA'], ['goal', 'advert', 'SPEC_SCHEMA'], ['goal', 'constructor', 'SPEC_SCHEMA'], ['goal', undefined, 'SPEC_SCHEMA'],
    ['id', 'a b', 'SPEC_SCHEMA'], ['brief', '', 'SPEC_SCHEMA'], ['lifts', '../other', 'SPEC_SCHEMA'], ['lifts', '/etc', 'SPEC_SCHEMA'], ['lifts', 'https://x.example', 'SPEC_SCHEMA'],
    ['url', 'https://x.example', 'SPEC_SCHEMA'], ['title', ['one'], 'SPEC_COPY'], ['title', ['x'.repeat(23), 'b'], 'SPEC_COPY'], ['title', ['a\nb', 'c'], 'SPEC_COPY'],
    ['title', ['a\u202eb', 'c'], 'SPEC_COPY'], ['close', [' a', 'b'], 'SPEC_COPY'], ['steps', [], 'SPEC_SCHEMA'], ['steps', Array(6).fill(FILM.steps[0]), 'SPEC_SCHEMA'],
    ['steps.0.lift', '__proto__', 'SPEC_SCHEMA'], ['steps.0.part', 'go;x', 'SPEC_SCHEMA'], ['steps.0.part', 'go.0', 'SPEC_SCHEMA'], ['steps.0.action', 'drag', 'SPEC_SCHEMA'],
    ['steps.0.caption', ['x'.repeat(20), 'b'], 'SPEC_COPY'], ['steps.0.hold', 91, 'SPEC_SCHEMA'], ['steps.0.hold', 1.5, 'SPEC_SCHEMA'],
    ['steps.1.layers', ['job.1', 'job.1'], 'SPEC_SCHEMA'], ['steps.1.layers', ['jobs'], 'SPEC_SCHEMA'], ['steps.1.layers', {}, 'SPEC_SCHEMA'],
    ['proof.kind', 'pie', 'PRO_MAX_PROOF'], ['proof.label', 'x'.repeat(28), 'PRO_MAX_PROOF'], ['proof.unit', 'two words', 'PRO_MAX_PROOF'], ['proof.unit', '$$', 'PRO_MAX_PROOF'],
    ['proof.unit', '%', 'PRO_MAX_PROOF'], ['proof.items', FILM.proof.items.slice(0, 1), 'PRO_MAX_PROOF'], ['proof.items.0.value', -1, 'PRO_MAX_PROOF'], ['proof.items.0.value', '4', 'PRO_MAX_PROOF'],
    ['proof.items.0.value', 2e9, 'PRO_MAX_PROOF'], ['proof.items.0.detail', 'x', 'SPEC_SCHEMA'], ['proof.kind', 'sequence', 'PRO_MAX_PROOF'],
  ]) assert.ok(codes(edit(path, value)).includes(code), `${path} = ${JSON.stringify(value)}: ${codes(edit(path, value))}`);
  assert.deepEqual(codes(edit('proof.items', [{ label: 'a', value: 0 }, { label: 'b', value: 0 }])), ['PRO_MAX_PROOF'], 'nothing to share out');
});

test('validate: units, a share of 100 %, a trend below zero and a sequence', () => {
  for (const unit of ['', 'h', '€', '$', 'tasks']) assert.deepEqual(codes(edit('proof.unit', unit)), [], unit);
  const proof = (p) => edit('proof', { label: 'x', caption: ['a', 'b'], ...p });
  assert.deepEqual(codes(proof({ kind: 'allocation', unit: '%', items: [{ label: 'a', value: 33.3 }, { label: 'b', value: 66.7 }] })), []);
  assert.deepEqual(codes(proof({ kind: 'trend', items: [{ label: 'a', value: -3 }, { label: 'b', value: 2 }] })), []);
  assert.deepEqual(codes(proof({ kind: 'sequence', items: [{ label: 'a', detail: 'b' }, { label: 'c', detail: 'd' }] })), []);
});

test('validate: hostile JSON gives errors and never throws', () => {
  const junk = [null, undefined, 0, NaN, '', '\n', true, [], [null], {}, JSON.parse('{"__proto__": {"x": 1}, "constructor": null}'), [[['']]]];
  for (const v of junk) assert.ok(validate(v, INDEX).length, JSON.stringify(v));
  const paths = ['title', 'steps', 'steps.0', 'steps.0.lift', 'steps.0.part', 'steps.0.action', 'steps.0.caption', 'steps.1.layers', 'proof', 'proof.kind', 'proof.items', 'proof.items.0', 'proof.items.0.label', 'proof.items.0.value', 'close', 'goal', 'style'];
  for (const path of paths) for (const v of junk.filter((x) => x !== undefined)) {
    if ((path === 'steps.1.layers' && Array.isArray(v) && !v.length) || (path === 'proof.items.0.value' && v === 0)) continue;
    assert.ok(validate(edit(path, v), INDEX).length, `${path} = ${JSON.stringify(v)}`);
  }
  for (const n of ['constructor', '__proto__', 'toString']) {
    assert.ok(codes(edit('steps.0.lift', n), INDEX).length);
    assert.ok(codes(edit('steps.0.part', n), INDEX).length);
    assert.ok(codes(JSON.parse(`{"${n}": 1}`)).length);
  }
});

test('validate, with the lifts: a missing lift or part, a part off the screen, a small lift, a flat image', () => {
  assert.deepEqual(codes(edit('steps.0.lift', 'other'), INDEX), ['SPEC_PART_MISSING']);
  assert.deepEqual(codes(edit('steps.0.part', 'other'), INDEX), ['SPEC_REGION_MISSING']);
  const lifts = (path, value) => edit(`lifts.board.${path}`, value, INDEX);
  assert.deepEqual(codes(FILM, lifts('regions.go.x', 1100)), ['SPEC_REGION_MISSING']);
  assert.deepEqual(new Set(codes(FILM, lifts('h', 400))), new Set(['PRO_MAX_VIEWPORT', 'SPEC_REGION_MISSING']));
  assert.deepEqual(codes(FILM, lifts('mode', 'image')), ['PRO_MAX_DOM', 'PRO_MAX_DOM']);
  assert.deepEqual(codes(FILM, { ...INDEX, failures: ['board: x'] }), ['LIFTS_FAILED']);
});

test('plan: every goal and number of steps runs without a gap, and holds make a step longer', () => {
  for (const [goal, [title, step, proof, close]] of Object.entries(TIMING)) for (let n = 1; n <= 5; n += 1) {
    const { frames, shots, hit } = plan({ ...FILM, goal, steps: Array(n).fill({ ...FILM.steps[0], hold: 7 }) });
    assert.equal(frames, title + OVERVIEW + n * (step + 7) + proof + close);
    assert.deepEqual(shots.map((s) => s.id), ['title', ...Array.from({ length: n }, (_, i) => `step-${i + 1}`), 'proof', 'close']);
    shots.forEach((s, i) => {
      assert.equal(s.at, i ? shots[i - 1].end : 0);
      assert.ok(s.still > s.at && s.still < s.end, `${goal} ${s.id}`);
      if (s.id === 'proof') assert.ok(s.still - s.at > 72, `${goal}: the poster waits for the chart's last point`);
      if (s.step) assert.ok(s.at < s.land && s.land < s.touch && s.touch < s.end);
    });
    assert.ok(hit > shots.at(-2).at && hit < shots.at(-2).end);
  }
});

test('score: only the shared sounds, in range and in order; a click on each press', () => {
  for (const goal of Object.keys(TIMING)) {
    const film = { ...FILM, goal }, clock = plan(film), cues = score(film, clock);
    for (const c of cues) {
      assert.ok(['click', 'tick', 'pop', 'air', 'impact', 'chime'].includes(c.sound), c.sound);
      assert.ok(Number.isInteger(c.f) && c.f >= 0 && c.f < clock.frames, `${c.sound} at ${c.f}`);
      assert.ok(c.gain > 0 && c.gain <= 0.36);
    }
    assert.deepEqual(cues.map((c) => c.f), cues.map((c) => c.f).sort((a, b) => a - b));
    const step = clock.shots.find((s) => s.step?.layers && s.id !== 'step-1'), ticks = cues.filter((c) => c.sound === 'tick' && c.f < step.end);
    assert.ok(ticks.length === step.step.layers.length && ticks.every((c) => c.f >= step.land - 8), 'the layers land once the camera has');
    assert.deepEqual(cues.filter((c) => c.sound === 'click').map((c) => c.f), clock.shots.filter((s) => s.step?.action === 'press').map((s) => s.touch));
  }
});

test('lint: the fixture is clean, and each fault has its code', () => {
  const run = (film = FILM, index = INDEX, brand = BRAND) => { const r = lint({ ...film, brand }, index); return [r.errors, r.warnings].map((x) => x.map((e) => e.code)); };
  assert.deepEqual(run(), [[], []]);
  assert.deepEqual(run(FILM, INDEX, { ...BRAND, accent: '#14148c' }), [[], ['ACCENT_DARK']]);
  assert.deepEqual(run(FILM, INDEX, { ...BRAND, accent: '#000000' }), [['ACCENT_DARK'], []]);
  const box = (part, b) => edit(`lifts.board.regions.${part}`, { ...INDEX.lifts.board.regions[part], ...b }, INDEX);
  assert.deepEqual(run(FILM, box('go', { minTextPx: 3 })), [[], ['PRO_MAX_CONTROL_SIZE']]);
  assert.deepEqual(run(FILM, box('jobs', { x: 0, y: 0, w: 1200, h: 675 })), [[], ['PRO_MAX_WIDE']]);
});

test('the camera: a part rests in its own half, clear of the edges, and travel ends where it says', () => {
  const view = INDEX.lifts.board;
  for (const [part, side] of [['go', -1], ['total', 1]]) {
    const lens = destination(view, view.regions[part]), b = project(view.regions[part], lens);
    assert.equal(lens.side, side);
    assert.ok(Math.abs(b.x + b.w / 2 - (960 + side * 385)) < 1e-6 && Math.abs(b.y + b.h / 2 - 540) < 1e-6);
  }
  const a = { x: 0, y: 0, z: 1 }, b = { x: -300, y: 40, z: 3 };
  assert.deepEqual([travel(a, b, 0), travel(a, b, 1)], [a, b]);
  assert.ok(travel(a, b, 0.5).z > 1 && travel(a, b, 0.5).z < 3);
  assert.deepEqual(travel(a, { ...a, x: 10 }, 0.5), { x: 5, y: 0, z: 1 }, 'the same zoom: a plain pan');
});

test('the numbers: values with their units, shares that fill the line, bars against the largest or 100 %', () => {
  assert.deepEqual([valueText(19800, '$'), valueText(-2.5, '$'), valueText(24, 'h'), valueText(62, '%'), valueText(1e6), valueText(0.1 + 0.2)], ['$19,800', '\u2212$2.5', '24 h', '62%', '1,000,000', '0.3']);
  const s = series(FILM.proof);
  assert.equal(s.sum, 7);
  assert.ok(Math.abs(s.shares.reduce((a, b) => a + b, 0) - 1) < 1e-12);
  const items = (...v) => v.map((value) => ({ label: 'x', value }));
  assert.deepEqual(series({ items: items(50, 25), unit: '%' }).bars, [0.5, 0.25]);
  assert.deepEqual(series({ items: items(50, 25), unit: '' }).bars, [1, 0.5]);
  assert.ok(series({ items: items(3, 3), unit: '' }).points.every(([, y]) => y === 120), 'a flat trend is level');
  assert.ok(series({ items: items(0, 0), unit: '' }).bars.every((v) => v === 0));
});

test('only a reveal can frame one of its own details, only an inspection can trim the reading hold', () => {
  assert.deepEqual(codes(edit('steps.1.highlight', 'job.2'), INDEX), []);
  assert.ok(codes(edit('steps.1.highlight', 'total'), INDEX).includes('PRO_MAX_FRAMING'));
  assert.ok(codes(edit('steps.1.highlight', 'missing'), INDEX).includes('SPEC_REGION_MISSING'));
  assert.ok(codes(edit('steps.0.highlight', 'job.1'), INDEX).includes('SPEC_SCHEMA'));
  assert.ok(codes(edit('steps.0.hold', -1)).includes('SPEC_SCHEMA'));
  assert.ok(codes(edit('steps.2.hold', -16)).includes('SPEC_SCHEMA'));
  const shorter = edit('steps.2.hold', -15);
  assert.deepEqual(codes(shorter, INDEX), []);
  assert.equal(plan(shorter).frames, plan(FILM).frames - 15);
});
