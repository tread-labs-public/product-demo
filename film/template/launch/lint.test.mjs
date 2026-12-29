// node --test: the edit rules. The fixture lints clean; each seeded edit of it, still a valid film, breaks one rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { camera, lint } from './lint.mjs';
import { validate } from './spec.mjs';
import { directed } from './compose.mjs';
import { buildIndex } from '../spec.mjs';
import { accentAt, accentMarks } from './text.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/launch');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json'), brand = read('brand.json'), REPORT = read('lifts/lift-report.json');
const INDEX = buildIndex(REPORT, Object.fromEntries(Object.keys(REPORT.lifts).map((n) => [n, read(`lifts/${n}/parts.json`)])));
// an edit of the film and, when given, of its index
const seed = (edit, editIndex) => {
  const film = structuredClone(FILM), index = structuredClone(INDEX);
  edit(film);
  editIndex?.(index);
  assert.deepEqual(validate(film, index), [], 'the seed is still a valid film');
  return lint({ ...film, brand }, index);
};
const codes = (list) => [...new Set(list.map((e) => e.code))];

test('the fixture lints clean; its sizes on a phone are reported', () => {
  const r = lint({ ...FILM, brand }, INDEX);
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.deepEqual(r.legible.filter((x) => x.what.startsWith('caption')).map((x) => x.px), [16.7, 16.7, 16.7]);
});

// Errors stop a run: each seed fails exactly one rule.
const SEEDS = {
  LAUNCH_LENGTH: [(f) => { f.shots.resolve.D = 31.65; }],
  EASE_LINEAR: [(f) => { f.captions[0].style.ease = 'expoIn'; }], // an entrance that accelerates
  CAPTION_READ: [(f) => { f.captions[2].out = [8.7, 0.13]; }], // 0.9 s, under the 3 words' 1.05 s floor
  CAPTION_OVER_END: [(f) => { f.captions[2].out = [9.95, 0.13]; }], // out 0.08 s into the end card
  CAPTION_OVERLAP: [(f) => { f.captions[1].in = [2.3, 0.35]; }], // up 0.3 s before the first one is gone
  PHONE_LEGIBLE: [(f) => { f.type.headline.size = 70; }], // 14.6 px at 400
  HIGHLIGHT_SPILL: [() => {}, (i) => { i.lifts.note.regions.badge = { x: 200, y: 5, w: 100, h: 20, text: 'New', minTextPx: 12 }; }], // a part across the title's end
  END_HOLD: [(f) => { f.bookends.end.urlType = [3.2, 1.2]; }], // the address lands 0.2 s before the end
};
// Style rules warn: each seed warns its rule and fails none.
const WARNS = {
  LAUNCH_LENGTH: [(f) => { f.shots.resolve.D = 25.65; }], // 40.2 s
  ONE_LEAD: [(f) => { f.shots.hero.pacing.reveal = [1.3, 0.5]; }],
  CAPTION_READ: [(f) => { f.captions[2].out = [9.1, 0.13]; }], // 1.3 of 1.7 s, over the floor
  CAPTION_WORDS: [(f) => { f.captions[1].text = 'It fills, checks and finishes itself.'; f.captions[1].accent = 'checks'; }],
  CAPTION_PER_CUT: [(f) => { f.captions = [f.captions[0], { ...f.captions[1], in: [4.9, 0.35], out: [7.4, 0.18] }]; f.captions[0].out = [2.4, 0.2]; }],
  CUTS_PER_SECOND: [(f) => { f.shots.bridge.D = 0.9; f.shots.bridge.pacing = {}; for (const k of ['pointer', 'covers', 'swaps', 'burst']) delete f.shots.bridge.layout[k]; f.captions = []; }],
  CRAMPED: [(f) => { f.shots.hero.layout.focus.box = [0, 500, 1200, 150]; }], // the pill on the stage's left edge
  ACCENT_WORDS: [(f) => { f.captions[2].accent = 'in control'; }],
  HERO_SHORT: [(f) => { f.shots.setup.D = 3.2; }],
};

test('each error seed fails its rule alone', () => {
  for (const [code, [edit, editIndex]] of Object.entries(SEEDS)) assert.deepEqual(codes(seed(edit, editIndex).errors), [code], code);
});

test('each style seed warns its rule and never stops a render', () => {
  for (const [code, [edit, editIndex]] of Object.entries(WARNS)) {
    const r = seed(edit, editIndex);
    assert.deepEqual(r.errors, [], code);
    assert.ok(codes(r.warnings).includes(code), `${code}: ${codes(r.warnings)}`);
  }
});

test('an accent too dark for the film\'s black warns, and one that cannot be seen is an error', () => {
  const dark = (accent) => { const r = lint({ ...FILM, brand: { ...brand, accent } }, INDEX); return [codes(r.errors), codes(r.warnings)]; };
  assert.deepEqual([dark('#14148c'), dark('#ff7a1a'), dark('#000000')], [[[], ['ACCENT_DARK']], [[], []], [['ACCENT_DARK'], []]]);
});

test('captions up at the same time may sit apart', () => {
  assert.deepEqual(codes(seed((f) => { f.captions[1].in = [2.3, 0.35]; f.captions[1].at = [960, 900]; }).errors), []);
});

test('a shot\'s region replaces the film\'s: a box over words in a part leaves only the box', () => {
  const box = { x: 0, y: 0, w: 100, h: 20 }, film = { ...FILM, layout: { ...FILM.layout, focus: { ...FILM.layout.focus, region: { part: 'title', text: 'week' } } } };
  const { focus } = directed(film, { id: 'x', layout: { focus: { region: box } } }).layout;
  assert.deepEqual([focus.region, focus.fit], [box, 'width']);
});

test('the title: its rise shortens so a 4-word line keeps its read time; under the floor it fails', () => {
  const read = (D) => { const r = seed((f) => { f.bookends.title = { ...f.bookends.title, D, text: 'Meet your new planner.' }; }); return [codes(r.errors), codes(r.warnings)].map((c) => c.includes('CAPTION_READ')); };
  assert.deepEqual([read(3.75), read(3.3)], [[false, false], [false, false]]);
  assert.deepEqual(read(2.1), [true, false]);
});

test('END_HOLD: the end card\'s defaults hold 1 s on any D the schema allows', () => {
  for (const D of [4.2, 4.4, 4.6, 5]) assert.deepEqual(seed((f) => { f.bookends.end.D = D; }).errors, [], `D ${D}`);
});

test('accentAt and accentMarks: where the accent sits, and every word of it, as the page colours them (text.mjs, bookends.mjs)', () => {
  const ws = (s) => s.split(' ');
  assert.deepEqual(accentMarks(ws('Stay in control.'), 'control'), [false, false, true]);
  assert.deepEqual(accentMarks(ws('Right in your week view.'), 'week view'), [false, false, false, true, true]);
  assert.deepEqual(accentMarks(ws('Right in your Week View.'), 'week VIEW'), [false, false, false, true, true]);
  assert.deepEqual(accentAt(ws('Your view, your view.'), 'your view'), [0, 2]);
  assert.deepEqual(accentMarks(ws('Your view, your view.'), 'your view'), [true, true, true, true]);
  assert.deepEqual(accentMarks(ws('Stay in control.'), 'control.'), [false, false, true]);
  assert.deepEqual(accentAt(ws('Stay in control.'), 'control stay'), []);
  for (const a of [null, undefined, '']) assert.deepEqual(accentMarks(ws('Stay in control.'), a), [false, false, false]);
});

test('camera: the keys land where the page puts them (compose.test.mjs, the fixture\'s resolve)', () => {
  const sh = { id: 'resolve', ...FILM.shots.resolve }, lift = INDEX.lifts[sh.end], cam = camera(directed(FILM, sh), lift);
  const at = (t, part) => cam.screen(cam.at(t), lift.regions[part]);
  const title = at(1.0, 'title'), chip = at(1.8, 'chip'), S = Math.min(600 / 64, 300 / 20);
  assert.ok(Math.abs(title.x + title.w / 2 - 960) < 0.5 && Math.abs(title.y + title.h / 2 - 660) < 0.5 && Math.abs(title.w - 1840) < 0.5, JSON.stringify(title));
  assert.ok(Math.abs(chip.x + chip.w / 2 - 960) < 0.5 && Math.abs(chip.y + chip.h / 2 - 530) < 0.5 && Math.abs(chip.w - 64 * S) < 0.5, JSON.stringify(chip));
});
