// node --test: the Signal schema, its clock, its lint and its cues. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndex } from '../spec.mjs';
import { lint } from './lint.mjs';
import { signalCues } from './sfx.mjs';
import { BEATS, FRAMES, PRESS, validate } from './spec.mjs';

const ROOT = join(import.meta.dirname, '../../..'), FIXTURE = join(ROOT, 'test/fixtures/signal');
const read = (...p) => JSON.parse(readFileSync(join(...p), 'utf8'));
const FILM = read(FIXTURE, 'film.json'), BRAND = read(FIXTURE, 'brand.json');
const report = read(FIXTURE, 'lifts/lift-report.json');
const parts = Object.fromEntries(Object.keys(report.lifts).map((n) => [n, read(FIXTURE, 'lifts', n, 'parts.json')]));
const index = () => buildIndex(report, structuredClone(parts));
const PROOFS = {
  radar: FILM.proof,
  ratio: { kind: 'ratio', labels: ['Alone', 'Together'], values: [4, 18], unit: 'h' },
  path: { kind: 'path', labels: ['Two people', 'One day'] },
};

const change = (path, value) => {
  const film = structuredClone(FILM), keys = path.split('.'), last = keys.pop(), at = keys.reduce((o, k) => o[k], film);
  if (value === undefined) delete at[last]; else at[last] = value;
  return film;
};
const codes = (errors) => errors.map((e) => `${e.code} ${e.shot}`);

test('a good film passes, with and without the lifts, for every kind of proof and symbol', () => {
  assert.deepEqual(validate(read(ROOT, 'examples/tasks/styles/signal/film.json')), []);
  for (const proof of Object.values(PROOFS)) for (const symbol of ['fingerprint', 'stack', 'network']) assert.deepEqual(validate({ ...FILM, proof, symbol }, index()), []);
});

test('the chips can be left out', () => assert.deepEqual(validate(change('profile.chips', undefined), index()), []));

test('each broken key gives one error, on its scene', () => {
  for (const [path, value, want] of [
    ['colour', 'red', 'VOCAB_GAP null'], ['style', 'launch', 'VOCAB_GAP null'], ['symbol', 'crown', 'VOCAB_GAP identity'],
    ['inputs.0.icon', 'logo.svg', 'VOCAB_GAP sources'], ['proof.kind', 'pie', 'VOCAB_GAP proof'], ['profile.price', 'x', 'VOCAB_GAP identity'],
    ['hook', ['One', 'two'], 'SPEC_SCHEMA hook'], ['hook', ['A word too long here', 'b', 'c'], 'SPEC_SCHEMA hook'], ['question', undefined, 'SPEC_SCHEMA proof'],
    ['question', 'q'.repeat(49), 'SPEC_SCHEMA proof'], ['question', 'two\nlines', 'SPEC_SCHEMA proof'], ['question', ' ', 'SPEC_SCHEMA proof'],
    ['inputs', [FILM.inputs[0]], 'SPEC_SCHEMA sources'], ['profile.chips', ['One'], 'SPEC_SCHEMA identity'], ['instruction', 7, 'SPEC_SCHEMA instruction'],
    ['proof.values', [5, 8], 'SPEC_SCHEMA proof'], ['proof.values', [5, 11, 4], 'SPEC_SCHEMA proof'], ['proof.values', [5, -1, 4], 'SPEC_SCHEMA proof'],
    ['proof.max', 0, 'SPEC_SCHEMA proof'], ['proof', { ...PROOFS.ratio, values: [0, 4] }, 'SPEC_SCHEMA proof'],
    ['screens.source.lift', 'gone', 'SPEC_PART_MISSING sources'], ['screens.draft.part', 'gone', 'SPEC_REGION_MISSING instruction'],
    ['screens.profile.graph', 'gone', 'SPEC_REGION_MISSING identity'], ['inputs.1.part', 'gone', 'SPEC_REGION_MISSING sources'],
  ]) assert.ok(codes(validate(change(path, value), index())).includes(want), `${path}: ${JSON.stringify(validate(change(path, value), index()))}`);
});

test('a lift the camera cannot use is refused', () => {
  for (const [spoil, want] of [
    [(i) => { i.lifts.ask.h = 1200; }, 'SCREEN_SHAPE sources'], [(i) => { i.lifts.ask.mode = 'image'; }, 'LIFT_SURFACE sources'],
    [(i) => { i.failures = ['ask: gone']; }, 'LIFTS_FAILED null'], [(i) => { i.lifts.ask.regions.go.x = 990; }, 'SPEC_REGION_MISSING sources'],
  ]) {
    const i = index();
    spoil(i);
    assert.deepEqual(codes(validate(FILM, i)), [want]);
  }
});

test('hostile input is refused with errors, never a throw', () => {
  for (const film of [null, undefined, 7, 'film', [], {}, { style: 'signal', screens: [], inputs: [null, 1], proof: null, profile: 'x' }]) assert.ok(validate(film, index()).length);
  for (const [path, value] of [
    ['screens.source.lift', '../../etc'], ['screens.source.lift', 'constructor'], ['screens.source.part', 'x"],*{}'], ['screens.source.part', '__proto__'],
    ['lifts', '../lifts'], ['lifts', '/etc'], ['lifts', 'https://example.com'], ['symbol', 'constructor'], ['inputs.0.icon', 'toString'],
    ['proof.kind', 'constructor'], ['proof.kind', ['radar']], ['proof.values', [NaN, 1, 2]], ['proof.values', ['5', 1, 2]], ['profile', []], ['identity', { toString: 'x' }],
  ]) assert.ok(validate(change(path, value), index()).length, `${path} = ${JSON.stringify(value)}`);
  assert.ok(codes(validate(JSON.parse(`{"__proto__": 1, ${JSON.stringify(FILM).slice(1)}`))).includes('VOCAB_GAP null'));
});

test('the clock: the beats run in order inside the film', () => {
  assert.ok(BEATS.every((b, i) => b.f > (BEATS[i - 1]?.f ?? 0) && b.f < FRAMES));
});

test('cues: known sounds, in order, inside the film, a click on each press and none in the reading holds', () => {
  const known = new Set(['click', 'tick', 'pop', 'whoosh', 'air', 'impact', 'chime']);
  for (const proof of Object.values(PROOFS)) {
    const cues = signalCues({ ...FILM, proof });
    cues.forEach((c, i) => {
      assert.ok(known.has(c.sound), c.sound);
      assert.ok(c.f >= 0 && c.f < FRAMES && c.gain > 0 && c.gain <= .4 && Math.abs(c.pan?.[0] ?? c.pan) <= 1, JSON.stringify(c));
      assert.ok(i === 0 || c.f >= cues[i - 1].f);
    });
    assert.deepEqual(cues.filter((c) => c.sound === 'click').map((c) => c.f), Object.values(PRESS));
    for (const [a, b] of [[145, 170], [325, 360], [508, 540], [840, FRAMES]]) assert.deepEqual(cues.filter((c) => c.f > a && c.f < b), [], `${a} to ${b}`);
  }
});

test('lint: quiet on the fixture; a dark accent, small text and words the app does not say each warn', () => {
  const run = (film, i = index(), brand = BRAND) => lint({ ...film, brand }, i).warnings.map((w) => w.code);
  assert.deepEqual(run(FILM), []);
  assert.deepEqual(run(FILM, index(), { ...BRAND, accent: '#14148c' }), ['ACCENT_DARK']);
  assert.deepEqual(lint({ ...FILM, brand: { ...BRAND, accent: '#000000' } }, index()).errors.map((e) => e.code), ['ACCENT_DARK']);
  const small = index();
  small.lifts.ask.regions.go.minTextPx = 4;
  assert.deepEqual(run(FILM, small), ['PHONE_LEGIBLE']);
  assert.deepEqual(run(change('inputs.0.value', '8:00')), ['APP_DIFFERS']);
  assert.deepEqual(run(change('instruction', 'Meet on Fridays')), ['APP_DIFFERS']);
});

test('a ratio too small for the dial to show is refused', () => {
  const ratio = (values) => validate({ ...FILM, proof: { kind: 'ratio', labels: ['Before', 'After'], values, unit: 'h' } }, index()).map((e) => e.detail);
  assert.match(ratio([1000, 4]).join(), /the second 0\.01 to 999 times the first/);
  assert.deepEqual(ratio([10, 45]), []);
});
