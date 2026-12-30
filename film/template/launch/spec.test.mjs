// node --test: the closed schema on the fixture film, and one seeded error per rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildIndex } from '../spec.mjs';
import { validate } from './spec.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/launch');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json');
const REPORT = read('lifts/lift-report.json');
const INDEX = buildIndex(REPORT, Object.fromEntries(Object.keys(REPORT.lifts).map((n) => [n, read(`lifts/${n}/parts.json`)])));
const edit = (f) => { const x = structuredClone(FILM); f(x); return x; };
const one = (film, code, shot, re, index = INDEX) => {
  const errs = validate(film, index);
  assert.deepEqual(errs.map((e) => `${e.code} ${e.shot ?? 'film'}`), [`${code} ${shot ?? 'film'}`], errs.map((e) => e.detail).join(' | '));
  assert.match(errs[0].detail, re);
  return errs[0];
};

test('the fixture validates, with its lifts and without', () => {
  assert.deepEqual(validate(FILM, INDEX), []);
  assert.deepEqual(validate(FILM), []);
});

test('an unknown key or word is a VOCAB_GAP, at the top, in a group, in a shot or a bookend', () => {
  one(edit((f) => { f.music = 'bed'; }), 'VOCAB_GAP', null, /^music: unknown key \(film\.json takes: id, style/);
  one(edit((f) => { f.layout.spotBlur = 4; }), 'VOCAB_GAP', null, /^layout\.spotBlur: unknown key/);
  one(edit((f) => { f.shots.hero.layout.entrance = 'scan'; }), 'VOCAB_GAP', 'hero', /^layout\.entrance: "scan" \(vocabulary: rise, drop, depth, emerge, whip, cut\)/);
  one(edit((f) => { f.shots.hero.motion.camera = 'bounce(2)'; }), 'VOCAB_GAP', 'hero', /^motion\.camera: ease "bounce\(2\)"/);
  one(edit((f) => { f.bookends.title.style = 'bar'; }), 'VOCAB_GAP', 'title', /^style: "bar" \(vocabulary: assemble, sunrise\)/);
  one(edit((f) => { f.bookends.end.button = 'Go'; }), 'VOCAB_GAP', 'end', /^button: unknown key/); // brand.json holds it
  one(edit((f) => { f.shots.setup.pacing.beats[0].say = 'hi'; }), 'VOCAB_GAP', 'setup', /^pacing\.beats\[0\]\.say: unknown key/);
  one(edit((f) => { f.captions[0].style.font = 'mono'; }), 'VOCAB_GAP', null, /^captions\[0\]\.style\.font: "mono"/);
});

test('an ease needs its whole, finite, in-range argument list, and is never a name off Object', () => {
  for (const e of ['bezier(1,2)', 'bezier(a,b,c,d)', 'bezier(0.2,,0,1)', 'bezier(1.2,0,0,1)', 'ae(40)', 'ae(40,180)', 'spring(x)', 'spring()', 'spring(-1)', 'constructor', 'toString']) {
    one(edit((f) => { f.motion.camera = e; }), 'VOCAB_GAP', null, /^motion\.camera: ease /);
  }
  for (const e of ['bezier(0.2,-0.4,0,1.6)', 'ae(40, 80)', 'spring(0)']) assert.deepEqual(validate(edit((f) => { f.motion.camera = e; })), [], e);
});

test('shot names that would play out of order, unknown colours and beats outside their scene are refused', () => {
  const e = validate(edit((f) => { f.shots['2'] = f.shots.spare; }));
  assert.deepEqual(e.map((x) => x.code), ['SPEC_SCHEMA']);
  assert.match(e[0].detail, /^shot id "2": add a letter, such as "shot-2"/);
  for (const c of ['notacolour', '#12345', 'url(x.png)', 'rgb(']) one(edit((f) => { f.background.base = c; }), 'SPEC_SCHEMA', null, /^background\.base: .*not a colour/);
  for (const c of ['#000', '#060a07ff', 'rgb(6 10 7 / 50%)', 'oklch(0.2 0.02 150)']) assert.deepEqual(validate(edit((f) => { f.background.base = c; })), [], c);
  for (const at of [99, -9, 3]) one(edit((f) => { f.shots.hero.pacing.beats[0].at = at; }), 'SPEC_SCHEMA', 'hero', /^beats\[0\]\.at .*inside the shot, 0 to under its D 3/);
  one(edit((f) => { f.bookends.end.beats = [{ name: 'late', at: 9, eye: 'x' }]; }), 'SPEC_SCHEMA', 'end', /^beats\[0\]\.at 9/);
  one(edit((f) => { f.bookends.title.overlap = 0; }), 'SPEC_SCHEMA', 'title', /^overlap: 0, not a number above 0/);
});

test('a wrong type or a missing key is SPEC_SCHEMA', () => {
  assert.equal(validate([])[0].code, 'SPEC_SCHEMA');
  one(edit((f) => { f.shots.hero.D = '1.9'; }), 'SPEC_SCHEMA', 'hero', /^D: "1\.9", not a number above 0/);
  one(edit((f) => { f.layout.tilt = [0, 0]; }), 'SPEC_SCHEMA', null, /^layout\.tilt: \[0,0\], not \[rx, ry, rz\]/);
  one(edit((f) => { delete f.hit; }), 'SPEC_SCHEMA', null, /^hit: missing/);
  one(edit((f) => { f.background.lifts = []; }), 'SPEC_SCHEMA', null, /^background\.lifts: name at least one lift/);
  one(edit((f) => { f.bookends.end.D = 6.2; }), 'SPEC_SCHEMA', 'end', /^D: 6\.2, not 4\.2 to 5 s/);
  one(edit((f) => { f.frames = 600; }), 'SPEC_SCHEMA', null, /^frames 600: 516 \(the scenes run 17\.2 s at 30 fps\)/);
  one(edit((f) => { f.hit.at = 2.9; }), 'SPEC_SCHEMA', null, /^hit\.at 2\.9: inside "hero", before it hands off at 2\.85 s/);
  one(edit((f) => { delete f.shots.setup.layout.diveTo; }), 'SPEC_SCHEMA', 'setup', /^layout\.diveTo: missing/);
  one(edit((f) => { delete f.bookends.title; }), 'SPEC_SCHEMA', 'title', /^missing: the film opens on bookends\.title/);
  one(edit((f) => { f.shots.title = f.shots.hero; }), 'SPEC_SCHEMA', null, /^shot id "title": .*not title or end/);
});

test('lifts stays inside the project', () => {
  for (const lifts of ['lifts', 'a/b-2', 'takes/v1.2']) assert.deepEqual(validate(edit((f) => { f.lifts = lifts; }), INDEX), [], lifts);
  for (const lifts of ['../lifts', 'a/../../b', '/etc', './lifts', 'a//b', 'a\\b', '', 'https://example.com']) {
    one(edit((f) => { f.lifts = lifts; }), 'SPEC_SCHEMA', null, /not a folder inside the project/);
  }
});

test('copy: an accent sits exactly once in each line, as one word or as words in a row, in any case', () => {
  one(edit((f) => { f.captions[0] = { ...f.captions[0], text: 'Your view, your call.', accent: 'your' }; }), 'SPEC_COPY', null, /holds the accent "your" 2 times: once per line/);
  one(edit((f) => { f.bookends.title.accent = 'calendar'; }), 'SPEC_COPY', 'title', /^text: line 1 "Meet the planner\." holds the accent "calendar" 0 times/);
  for (const a of ['in  control', ' control', 'control ', 'in\tcontrol']) {
    one(edit((f) => { f.captions[2].accent = a; }), 'SPEC_COPY', null, /^captions\[2\]\.accent: ".*": one word, or words split by single spaces/);
  }
  for (const a of ['in control', 'IN Control']) assert.deepEqual(validate(edit((f) => { f.captions[2].accent = a; }), INDEX), []);
  one(edit((f) => { f.captions[2].accent = 'control stay'; }), 'SPEC_COPY', null, /holds the accent "control stay" 0 times/);
});

test('the lifts: a missing lift, a missing part, an image fallback and misaligned states fail against the index', () => {
  const e = one(edit((f) => { f.shots.hero.start = 'bars'; }), 'SPEC_PART_MISSING', 'hero', /^start: no lift "bars"/);
  assert.equal(e.at, 222, 'the shot\'s first frame');
  one(edit((f) => { f.shots.bridge.layout.pointer.to = 'togle'; }), 'SPEC_REGION_MISSING', 'bridge', /^layout\.pointer\.to: "row-on" has no part "togle" \(parts: row, label/);
  one(edit((f) => { f.background.lifts = ['note', 'noet']; }), 'SPEC_PART_MISSING', null, /^background\.lifts\[1\]: no lift "noet"/);
  const img = structuredClone(INDEX); img.lifts['bar-done'].mode = 'image';
  one(FILM, 'LIFT_SURFACE', 'hero', /^end "bar-done" is an image fallback/, img);
  const big = structuredClone(INDEX); big.lifts['bar-done'].h = 40;
  one(FILM, 'SPEC_STATES_MISALIGNED', 'hero', /"bar-done" is 520 x 40, "bar-active" 520 x 36/, big);
  one(FILM, 'LIFTS_FAILED', null, /count: no such element/, { ...INDEX, failures: ['count: no such element'] });
  one(edit((f) => { f.shots.setup.roll.from = '$1,284'; }), 'SPEC_ROLL_TEXT', 'setup', /the same characters but digits/);
  const field = structuredClone(INDEX); field.lifts[FILM.shots.setup.end].regions[FILM.shots.setup.regions.value].tag = 'input';
  one(FILM, 'SPEC_ROLL_TEXT', 'setup', /is a field/, field);
});

test('highlights name parts: a raw box for a hole, the cursor or a dive is refused; { part, text } must be said once', () => {
  const raw = { x: 21, y: 11, w: 80, h: 24 }, hole = (region) => (f) => { f.shots.hero.layout.lights = { holes: [{ region, on: [0.5, 0.2] }] }; };
  one(edit((f) => { f.shots.bridge.layout.pointer.to = raw; }), 'SPEC_SCHEMA', 'bridge', /^layout\.pointer\.to: .*never a raw \{ x, y, w, h \} box/);
  one(edit((f) => { f.shots.setup.layout.diveTo = raw; }), 'SPEC_SCHEMA', 'setup', /^layout\.diveTo: .*never a raw/);
  one(edit(hole(raw)), 'SPEC_SCHEMA', 'hero', /^layout\.lights\.holes\[0\]\.region: .*never a raw/);
  one(edit((f) => { f.shots.resolve.layout.crop = { part: 'title', text: 'week' }; }), 'SPEC_SCHEMA', 'resolve', /^layout\.crop: /);
  const to = (text, more) => edit((f) => { f.shots.resolve.layout.pointer.to = { part: 'title', text, ...more }; });
  assert.deepEqual(validate(to('week'), INDEX), []);
  one(to('month'), 'SPEC_REGION_MISSING', 'resolve', /"month" matches 0 places in "note" part "title"/);
  one(to('e'), 'SPEC_REGION_AMBIGUOUS', 'resolve', /"e" matches 3 places in "note" part "title" \(it reads "Your week is half planned"\)/);
  one(to('week', { pad: 2 }), 'SPEC_SCHEMA', 'resolve', /^layout\.pointer\.to: /);
  const reads = (n) => { const x = structuredClone(INDEX); x.lifts.note.regions.title.text = 'Your week '.padEnd(n, 'x'); return validate(to('month'), x).map((e) => e.code); };
  assert.deepEqual([reads(300), reads(200)], [['SPEC_REGION_MISSING'], []], 'a long part is checked, and one 0.1.0 cut at 200 characters is not');
});

test('every time sits inside its own scene', () => {
  one(edit((f) => { f.shots.hero.pacing.reveal = [2.8, 0.5]; }), 'SPEC_SCHEMA', 'hero', /^pacing\.reveal: 2\.8 to 3\.3 s, inside the shot, 0 to its D 3/);
  one(edit((f) => { f.shots.bridge.layout.pointer.click = 5; }), 'SPEC_SCHEMA', 'bridge', /^layout\.pointer\.click: 5 s, inside the shot/);
  one(edit((f) => { f.shots.bridge.layout.swaps[0].at = 1.8; }), 'SPEC_SCHEMA', 'bridge', /^layout\.swaps\[0\]: 1\.8 to 2\.1 s/);
  one(edit((f) => { f.bookends.end.click = 9; }), 'SPEC_SCHEMA', 'end', /^click: 9 s/);
  one(edit((f) => { f.bookends.end.rise = [-1, 1.2]; }), 'SPEC_SCHEMA', 'end', /^rise: \[-1,1\.2\], not \[at, dur\] seconds, both 0 or more/);
});

test('camera moves run one after the other', () => {
  one(edit((f) => { f.shots.resolve.layout.moves[1].at = 0.8; }), 'SPEC_SCHEMA', 'resolve', /^layout\.moves\[1\]\.at 0\.8: the move before it ends at 1 s/);
  one(edit((f) => { f.shots.resolve.layout.moves.reverse(); }), 'SPEC_SCHEMA', 'resolve', /^layout\.moves\[1\]\.at 0\.6: the move before it ends at 1\.8 s/);
});

test('no scene outlasts the film', () => {
  one(edit((f) => { f.bookends.end.overlap = 0.3; }), 'SPEC_SCHEMA', 'end', /^overlap: 0\.3, not 0: nothing follows/);
  assert.ok(validate(edit((f) => { f.shots.resolve.D = 9; f.shots.resolve.overlap = 8.9; }), INDEX).some((e) => /the shot would outlast the film/.test(e.detail)));
});

test('a part with no size, and a name off Object, are refused', () => {
  const flat = structuredClone(INDEX); flat.lifts['bar-done'].regions.pill = { ...flat.lifts['bar-done'].regions.pill, w: 0 };
  assert.ok(validate(FILM, flat).some((e) => e.code === 'SPEC_REGION_MISSING' && /so there is nothing to show/.test(e.detail)));
  one(edit((f) => { f.background.lifts = ['constructor']; }), 'SPEC_PART_MISSING', null, /no lift "constructor"/);
  one(edit((f) => { f.shots.bridge.layout.pointer.to = 'constructor'; }), 'SPEC_REGION_MISSING', 'bridge', /has no part "constructor"/);
});

test('an assemble title and each transfer must name visible parts from the starting screen', () => {
  const film = edit((f) => {
    f.background = { type: 'ink', base: '#070809' };
    Object.assign(f.bookends.title, { style: 'assemble', parts: ['count'] });
    f.bookends.end = { style: 'signature', D: 2.4 };
    delete f.frames;
  });
  assert.deepEqual(validate(film, INDEX), []);
  film.bookends.title.parts.push('count');
  one(film, 'SPEC_SCHEMA', 'title', /^parts: up to six/);
  film.bookends.title.parts = ['missing'];
  one(film, 'SPEC_REGION_MISSING', 'title', /^parts\[0\].*"count".*"missing"/);
  film.bookends.title.parts = ['count'];
  const [swap] = film.shots.bridge.layout.swaps;
  swap.from = 'missing';
  one(film, 'SPEC_REGION_MISSING', 'bridge', /swaps\[0\]\.from.*"missing"/);
  swap.from = 'minutes';
  film.shots.bridge.layout.swaps.push(swap);
  one(film, 'SPEC_SCHEMA', 'bridge', /swaps\[1\]\.from: move a part only once/);
});

test('a closing result names an actual part of the last screen and fits a short signature', () => {
  const end = { style: 'signature', D: 2.5, proof: { from: 'chip', text: 'Ready today', accent: 'Ready' } };
  const film = edit(f => { f.bookends.end = end; });
  assert.deepEqual(validate(film, INDEX), []);
  end.proof.from = 'unknown';
  one(film, 'SPEC_REGION_MISSING', 'end', /proof.from/);
  end.proof.from = 'chip';
  end.D = 4.3;
  one(film, 'SPEC_SCHEMA', 'end', /short signature/);
});
