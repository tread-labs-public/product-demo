// The closed schema of a pixel-ember film.json, and its beats. validate(film, index?) lists every error at once; without
// an index it checks the file alone.
import { soundtrackProblems } from '../grid.mjs';
import { HIDDEN } from '../plain.mjs';
import { F } from './timing.mjs';

export const SYMBOLS = ['grid', 'clock', 'fold', 'plus', 'check', 'chart', 'link', 'bolt'];
const NAME = /^[\w-]+$/, PART = /^[\w-]+(\.[1-9]\d*)?$/;
const matches = (re) => (v) => typeof v === 'string' && re.test(v);
const picture = (v) => Array.isArray(v) && v.length >= 5 && v.length <= 17
  && v.every((row) => typeof row === 'string' && /^[.X]{5,17}$/.test(row) && row.length === v[0].length) && v.some((row) => row.includes('X'));
const line = (v) => typeof v === 'string' && [...v].length <= 42 && /[\p{L}\p{N}]/u.test(v) && !HIDDEN.test(v) && !/[^\S ]/u.test(v)
  && v.split(' ').length <= 8 && v.split(' ').every((w) => w && [...w].length <= 24);
const COPY = 'one line of 1 to 8 words, 42 characters at most and 24 in a word, with single spaces';

// key: [what it must be, the test, the code of its error, the scene it belongs to]
const KEYS = {
  style: ['"pixel-ember"', (v) => v === 'pixel-ember'],
  hook: [COPY, line, 'SPEC_COPY', 'hook'],
  symbol: [`${SYMBOLS.join(', ')}, or a picture: 5 to 17 rows of 5 to 17 "." and "X", all the same length`, (v) => SYMBOLS.includes(v) || picture(v), 'SPEC_SCHEMA', 'hook'],
  before: ['the name of a lift', matches(NAME), 'SPEC_SCHEMA', 'action'],
  action: ['the name of a part', matches(PART), 'SPEC_SCHEMA', 'action'],
  after: ['the name of a lift', matches(NAME), 'SPEC_SCHEMA', 'result'],
  result: ['the name of a part', matches(PART), 'SPEC_SCHEMA', 'result'],
  payoff: [COPY, line, 'SPEC_COPY', 'result'],
};
const OPTIONAL = {
  id: ['letters, digits, "_" and "-"', matches(NAME)],
  brief: ['text', (v) => typeof v === 'string'],
  soundtrack: ['', () => true], // ../grid.mjs checks it, in validate
  lifts: ['a folder inside the project, such as "lifts"', matches(/^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/)],
};
const ALL = { ...OPTIONAL, ...KEYS };
const own = (o, k) => (o && typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined);

export function validate(film, index) {
  const errors = [], err = (code, shot, detail) => errors.push({ code, shot, detail });
  if (!film || typeof film !== 'object' || Array.isArray(film)) return [{ code: 'SPEC_SCHEMA', shot: null, detail: 'film.json is not an object' }];
  for (const k of Object.keys(film)) if (!Object.hasOwn(ALL, k)) err('VOCAB_GAP', null, `${k}: unknown key (takes: ${Object.keys(ALL).join(', ')})`);
  for (const [k, [what, ok, code = 'SPEC_SCHEMA', shot = null]] of Object.entries(ALL)) {
    if (!Object.hasOwn(film, k)) { if (!Object.hasOwn(OPTIONAL, k)) err('SPEC_SCHEMA', shot, `${k}: missing (${what})`); }
    else if (!ok(film[k])) err(code, shot, `${k}: ${JSON.stringify(film[k])}, not ${what}`);
  }
  if (Object.hasOwn(film, 'soundtrack')) for (const what of soundtrackProblems(film.soundtrack)) err('SPEC_SCHEMA', null, what);
  if (typeof film.before === 'string' && film.before === film.after) err('SPEC_STATES_IDENTICAL', 'result', `before and after are both "${film.before}": capture the app again after the press`);
  if (!index) return errors;

  if (index.failures?.length) err('LIFTS_FAILED', null, index.failures.join(' | '));
  const lifts = [['before', 'action'], ['after', 'result']].map(([key, part]) => {
    const name = own(film, key), at = own(film, part), lift = own(index.lifts, name);
    if (typeof name !== 'string') return null;
    if (!lift) { err('SPEC_PART_MISSING', part, `${key}: no lift "${name}" in lift-report.json (lifts: ${Object.keys(index.lifts).join(', ')})`); return null; }
    const { w, h } = lift;
    if (lift.mode !== 'lift') err('LIFT_SURFACE', part, `${key}: "${name}" is a flat picture, not a live lift: capture it again`);
    if (!(w >= 960 && h >= 540 && w / h >= 1.2 && w / h <= 2.5)) err('EMBER_SCREEN', part, `${key}: "${name}" is ${w} x ${h}. Lift the whole screen, 960 x 540 or more and wider than it is tall`);
    if (typeof at !== 'string') return lift;
    const box = own(lift.regions, at);
    if (!box) err('SPEC_REGION_MISSING', part, `${part}: "${name}" has no part "${at}" (parts: ${Object.keys(lift.regions).join(', ') || 'none'})`);
    else if (!(box.w > 0 && box.h > 0 && box.x >= -0.5 && box.y >= -0.5 && box.x + box.w <= w + 0.5 && box.y + box.h <= h + 0.5)) err('SPEC_REGION_BOUNDS', part, `${part}: "${at}" is not fully inside "${name}"`);
    return lift;
  });
  const [a, b] = lifts;
  if (a && b && (Math.abs(a.w - b.w) > 0.5 || Math.abs(a.h - b.h) > 0.5)) {
    err('SPEC_STATES_MISALIGNED', 'result', `"${film.after}" is ${b.w} x ${b.h}, "${film.before}" ${a.w} x ${a.h}: capture both at the same size`);
  }
  return errors;
}

export const beatsOf = ({ hook, payoff, action, result }) => [
  { name: 'hook', f: F.hookStill, eye: `the symbol, and "${hook}"` },
  { name: 'screen', f: F.wide, eye: 'the whole app, before the press' },
  { name: 'control', f: F.cursor - 1, eye: `corners around "${action}"` },
  { name: 'press', f: F.press, eye: `the pointer presses "${action}"` },
  { name: 'result', f: F.proof, eye: `corners around "${result}": what the press did` },
  { name: 'symbol', f: F.clear - 2, eye: 'the symbol fills the screen' },
  { name: 'end', f: F.finalStill, eye: `the logo, "${payoff}" and the address` },
];
