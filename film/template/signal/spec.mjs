// The closed schema of a Signal film.json, and its fixed clock of 900 frames.
//   VOCAB_GAP    an unknown key, or a word outside a list
//   SPEC_SCHEMA  a wrong type, a missing key, text over its limit
//   SPEC_PART_MISSING, SPEC_REGION_MISSING, SCREEN_SHAPE, LIFT_SURFACE, LIFTS_FAILED
//                against the lift index (../spec.mjs buildIndex); index undefined checks the schema only
import { soundtrackProblems } from '../grid.mjs';
import { HIDDEN } from '../plain.mjs';
export const FPS = 30;
export const FRAMES = 900;
export const SCENES = { hook: 0, sources: 80, identity: 213, proof: 363, instruction: 588, close: 743 }; // the frame each starts on
export const HIT = 505; // the chart closes: a song's drop lands here
export const PRESS = { source: 204, send: 408, choice: 633 };
export const SYMBOLS = ['fingerprint', 'stack', 'network'];
export const ICONS = ['calendar', 'chat', 'clock', 'file', 'link', 'moon', 'person', 'sun'];

const plain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const leaf = (what, test) => ({ what, test });
const line = (max) => (v) => typeof v === 'string' && v.length > 0 && v.trim() === v && [...v].length <= max && !HIDDEN.test(v);
const text = (max) => leaf(`one line of text, 1 to ${max} characters`, line(max));
const lines = (...sizes) => leaf(`${sizes.length} lines of text, at most ${sizes.join(', ')} characters`,
  (v) => Array.isArray(v) && v.length === sizes.length && sizes.every((n, i) => line(n)(v[i])));
const many = (min, max, size) => leaf(`${min} to ${max} texts, each at most ${size} characters`,
  (v) => Array.isArray(v) && v.length >= min && v.length <= max && v.every(line(size)));
const numbers = leaf('a list of numbers, 0 or more', (v) => Array.isArray(v) && v.every((n) => Number.isFinite(n) && n >= 0));
const name = (what, re) => leaf(what, (v) => typeof v === 'string' && re.test(v) && !(v in Object.prototype));
const lift = name('the name of a lift', /^[\w-]+$/), part = name('the name of a part', /^[\w-]+(\.[1-9]\d*)?$/);
const vocab = (words) => ({ vocab: words });
const obj = (need, may = {}) => ({ keys: { ...need, ...may }, need: Object.keys(need) });

const unit = text(4);
const PROOF = {
  radar: obj({ kind: vocab(['radar']), labels: many(3, 6, 13), values: numbers }, { unit, max: leaf('a number above 0', (v) => Number.isFinite(v) && v > 0) }),
  ratio: obj({ kind: vocab(['ratio']), labels: many(2, 2, 9), values: numbers }, { unit }),
  path: obj({ kind: vocab(['path']), labels: many(2, 5, 20) }),
};
const FILM = obj({
  style: vocab(['signal']),
  screens: obj({
    source: obj({ lift, part }), profile: obj({ lift, part }, { reply: part, graph: part, step: part }),
    choice: obj({ lift, part }, { step: part }), draft: obj({ lift, part }),
  }),
  hook: lines(16, 16, 28), identity: text(16),
  inputs: { list: obj({ label: text(16), value: text(23), part }, { icon: vocab(ICONS) }), size: 2 },
  link: lines(20, 20), symbol: vocab(SYMBOLS),
  profile: obj({ label: text(27), title: text(24), description: text(78), claim: lines(16, 16) }, { chips: many(2, 4, 10) }),
  question: text(48), answer: text(96), proof: { kinds: PROOF }, insight: lines(20, 20),
  instruction: text(50), instructionLabel: text(27), edit: lines(20, 20), status: text(24), close: lines(20, 20),
}, {
  id: leaf('letters, digits, _ and -', (v) => typeof v === 'string' && /^[\w-]+$/.test(v)),
  brief: leaf('a string', (v) => typeof v === 'string' && v.length > 0),
  soundtrack: leaf('', () => true), // ../grid.mjs checks it, in validate
  lifts: leaf('a folder inside the project, such as "lifts"', (v) => typeof v === 'string' && /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(v)),
});
const SCENE_OF = { __proto__: null, hook: 'hook', inputs: 'sources', link: 'sources', symbol: 'identity', identity: 'identity', profile: 'identity', question: 'proof', answer: 'proof',
  proof: 'proof', insight: 'proof', instruction: 'instruction', instructionLabel: 'instruction', edit: 'instruction', status: 'instruction', close: 'close' };
const SCREEN_SCENE = { __proto__: null, source: 'sources', profile: 'identity', choice: 'instruction', draft: 'instruction' };

const show = (v) => (Array.isArray(v) ? 'a list' : plain(v) ? 'an object' : `${JSON.stringify(v)}`.slice(0, 80));

export function validate(film, index) {
  const errors = [];
  const err = (code, shot, detail) => errors.push({ code, shot, detail });
  if (!plain(film)) { err('SPEC_SCHEMA', null, 'film.json is not an object'); return errors; }
  if (Object.hasOwn(film, 'soundtrack')) for (const what of soundtrackProblems(film.soundtrack)) err('SPEC_SCHEMA', null, what);
  const at = (path, code, what) => {
    const [top, screen] = path.split(/[.[]/);
    err(code, (top === 'screens' ? SCREEN_SCENE[screen] : SCENE_OF[top]) ?? null, `${path}: ${what}`);
  };
  const walk = (node, v, path) => {
    if (node.test) { if (!node.test(v)) at(path, 'SPEC_SCHEMA', `${show(v)}, not ${node.what}`); return; }
    if (node.vocab) { if (!node.vocab.includes(v)) at(path, typeof v === 'string' ? 'VOCAB_GAP' : 'SPEC_SCHEMA', `${show(v)} (takes: ${node.vocab.join(', ')})`); return; }
    if (node.list) {
      if (!Array.isArray(v) || v.length !== node.size) at(path, 'SPEC_SCHEMA', `a list of ${node.size}`);
      else v.forEach((x, i) => walk(node.list, x, `${path}[${i}]`));
      return;
    }
    if (!plain(v)) { at(path, 'SPEC_SCHEMA', `${show(v)}, not an object`); return; }
    if (node.kinds) {
      if (typeof v.kind !== 'string' || !Object.hasOwn(node.kinds, v.kind)) at(`${path}.kind`, typeof v.kind === 'string' ? 'VOCAB_GAP' : 'SPEC_SCHEMA', `${show(v.kind)} (takes: ${Object.keys(node.kinds).join(', ')})`);
      else walk(node.kinds[v.kind], v, path);
      return;
    }
    const under = (k) => (path ? `${path}.${k}` : k);
    for (const k of Object.keys(v)) {
      if (!Object.hasOwn(node.keys, k)) at(under(k.slice(0, 40)), 'VOCAB_GAP', `unknown key (${path || 'film.json'} takes: ${Object.keys(node.keys).join(', ')})`);
      else walk(node.keys[k], v[k], under(k));
    }
    for (const k of node.need) if (!Object.hasOwn(v, k)) at(under(k), 'SPEC_SCHEMA', 'missing');
  };
  walk(FILM, film, '');

  const d = film.proof;
  if (plain(d) && Array.isArray(d.labels) && numbers.test(d.values)) {
    if (d.values.length !== d.labels.length) at('proof.values', 'SPEC_SCHEMA', `${d.values.length} values for ${d.labels.length} labels`);
    const max = d.max ?? 100;
    if (d.kind === 'radar' && d.values.some((v) => v > max)) at('proof.values', 'SPEC_SCHEMA', `a value above ${show(max)}: set proof.max to the end of the scale`);
    if (d.kind === 'ratio' && !(d.values.every((v) => v > 0) && d.values[1] / d.values[0] >= .01 && d.values[1] / d.values[0] <= 999)) at('proof.values', 'SPEC_SCHEMA', 'both above 0, the second 0.01 to 999 times the first');
  }

  if (!index) return errors;
  if (index.failures?.length) err('LIFTS_FAILED', null, index.failures.join(' | '));
  for (const [role, scene] of Object.entries(SCREEN_SCENE)) {
    const s = plain(film.screens) ? film.screens[role] : null;
    if (!plain(s) || !lift.test(s.lift)) continue;
    const L = Object.hasOwn(index.lifts, s.lift) ? index.lifts[s.lift] : null;
    if (!L) { err('SPEC_PART_MISSING', scene, `screens.${role}: no lift "${s.lift}" (lifts: ${Object.keys(index.lifts).join(', ')})`); continue; }
    if (L.mode !== 'lift') err('LIFT_SURFACE', scene, `screens.${role}: "${s.lift}" is a flat image: capture it again`);
    if (!(L.w >= 960 && L.h >= 540 && L.w / L.h >= 1.2 && L.w / L.h <= 2.5)) {
      err('SCREEN_SHAPE', scene, `screens.${role}: "${s.lift}" is ${L.w} x ${L.h}: lift the whole app window, at least 960 x 540 and wider than tall`);
    }
    const parts = Object.entries(s).filter(([k]) => k !== 'lift');
    if (role === 'source' && Array.isArray(film.inputs)) film.inputs.forEach((x, i) => parts.push([`inputs[${i}].part`, x?.part]));
    for (const [k, n] of parts) {
      if (!part.test(n)) continue;
      const b = Object.hasOwn(L.regions, n) ? L.regions[n] : null, where = k.startsWith('inputs') ? k : `screens.${role}.${k}`;
      if (!b) err('SPEC_REGION_MISSING', scene, `${where}: "${s.lift}" has no part "${n}" (parts: ${Object.keys(L.regions).join(', ') || 'none'})`);
      else if (!(b.w > 0 && b.h > 0 && b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= L.w + 0.5 && b.y + b.h <= L.h + 0.5)) {
        err('SPEC_REGION_MISSING', scene, `${where}: part "${n}" is not fully inside "${s.lift}"`);
      }
    }
  }
  return errors;
}

export const BEATS = [
  ['hook 1', 'the first word lands and the pair reads as one line', 33], ['hook 2', 'the badge opens the gap between the words', 60],
  ['sources 1', 'the whole app, the badge on its own input', 96], ['sources 2', 'two inputs, one link, both values readable', 146],
  ['sources 3', 'the pointer presses the control', 205], ['identity 1', 'both inputs stream into the middle', 238],
  ['identity 2', 'the finished symbol, alone', 277], ['identity 3', 'the profile card and its claim', 337],
  ['proof 1', 'the question, half typed', 388], ['proof 2', 'the answer, two bars and the insight', 448],
  ['proof 3', 'the chart at rest, every figure readable', 508], ['proof 4', 'the same chart in the app', 540], ['proof 5', 'the whole result screen', 571],
  ['instruction 1', 'the pointer on the option', 628], ['instruction 2', 'the instruction typed, and its claim', 694],
  ['instruction 3', 'the check over the filled field', 733], ['close 1', 'the closing line with both badges and the symbol', 793],
  ['close 2', 'the logo at rest', 840], ['close 3', 'the logo, the call and the address', 880],
].map(([n, eye, f]) => ({ name: n, eye, f }));
