// The closed schema of a Pro Max film.json, and its clock. The film says what each step means. The style owns the timing,
// camera, type and sound. Runs in Node and in the page.
import { BAR, soundtrackProblems } from '../grid.mjs';
import { HIDDEN } from '../plain.mjs';
export const FPS = 30;
// frames of the title, a step, the proof and the close
export const TIMING = Object.freeze({
  launch: [58, 93, 110, 80],
  walkthrough: [65, 120, 130, 85],
  explainer: [70, 111, 158, 92],
  recap: [53, 90, 168, 75],
});
export const OVERVIEW = 30; // the first step's extra frames, on the whole screen
export const HOLD = 90;
const TOUCH = 17; // a press lands this many frames before its step ends
export const ACTIONS = ['press', 'inspect', 'reveal'];
export const PROOFS = ['allocation', 'comparison', 'trend', 'sequence'];

const plain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const show = (v) => JSON.stringify(v)?.slice(0, 80);
const line = (v, max) => typeof v === 'string' && v.trim() === v && v.length > 0 && [...v].length <= max && !HIDDEN.test(v);
const pair = (v, max) => Array.isArray(v) && v.length === 2 && v.every((t) => line(t, max));
const name = (v) => typeof v === 'string' && /^[\w-]{1,64}$/.test(v) && !(v in {});
const part = (v) => typeof v === 'string' && /^[^.]+(\.[1-9]\d{0,2})?$/.test(v) && name(v.split('.')[0]);
const inside = (r, l) => plain(r) && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(r[k])) && r.w > 0 && r.h > 0
  && r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= l.w + 0.5 && r.y + r.h <= l.h + 0.5;
const isUnit = (v) => v === '' || v === '%' || (typeof v === 'string' && /^(\p{Sc}|\p{L}{1,7})$/u.test(v));

/** Every error of a film, [{ code, shot, detail }]; with the lift index (../spec.mjs buildIndex), its lifts and parts too. */
export function validate(film, index) {
  const errors = [];
  const err = (code, shot, detail) => { errors.push({ code, shot, detail }); };
  const closed = (v, shot, path, need, more = []) => {
    if (!plain(v)) { err('SPEC_SCHEMA', shot, `${path}: ${show(v)}, not an object`); return false; }
    for (const k of Object.keys(v)) if (!need.includes(k) && !more.includes(k)) err('SPEC_SCHEMA', shot, `${path}: unknown key "${k}" (takes: ${[...need, ...more].join(', ')})`);
    for (const k of need) if (!Object.hasOwn(v, k)) err('SPEC_SCHEMA', shot, `${path}: "${k}" is missing`);
    return true;
  };
  const words = (v, shot, path, max) => { if (!pair(v, max)) err('SPEC_COPY', shot, `${path}: two lines of text, 1 to ${max} characters each`); };

  if (!closed(film, null, 'film.json', ['style', 'goal', 'title', 'steps', 'proof', 'close'], ['id', 'brief', 'lifts', 'soundtrack'])) return errors;
  if (Object.hasOwn(film, 'soundtrack')) for (const what of soundtrackProblems(film.soundtrack)) err('SPEC_SCHEMA', null, what);
  const optional = (k, ok, what) => { if (Object.hasOwn(film, k) && !ok(film[k])) err('SPEC_SCHEMA', null, `${k}: ${what}`); };
  optional('id', (v) => typeof v === 'string' && /^[\w-]+$/.test(v), 'letters, digits, _ and - only');
  optional('brief', (v) => typeof v === 'string' && v.length > 0, 'a string');
  optional('lifts', (v) => typeof v === 'string' && /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(v), 'a folder inside the project, such as "lifts"');
  if (film.style !== 'pro-max') err('SPEC_SCHEMA', null, 'style: must be "pro-max"');
  if (typeof film.goal !== 'string' || !Object.hasOwn(TIMING, film.goal)) err('SPEC_SCHEMA', null, `goal: ${show(film.goal)}, not one of ${Object.keys(TIMING).join(', ')}`);
  words(film.title, 'title', 'title', 22);
  words(film.close, 'close', 'close', 22);

  if (index?.failures?.length) err('LIFTS_FAILED', null, index.failures.join(' | '));
  const steps = Array.isArray(film.steps) ? film.steps : [];
  if (steps.length < 1 || steps.length > 5) err('SPEC_SCHEMA', null, 'steps: a list of 1 to 5 steps');
  steps.slice(0, 5).forEach((step, i) => {
    const shot = `step-${i + 1}`, before = errors.length;
    if (!closed(step, shot, `steps[${i}]`, ['lift', 'part', 'action', 'caption'], ['layers', 'hold', 'highlight'])) return;
    if (!name(step.lift)) err('SPEC_SCHEMA', shot, `lift: ${show(step.lift)}, not a lift name`);
    if (!part(step.part)) err('SPEC_SCHEMA', shot, `part: ${show(step.part)}, not a part name`);
    if (!ACTIONS.includes(step.action)) err('SPEC_SCHEMA', shot, `action: ${show(step.action)}, not one of ${ACTIONS.join(', ')}`);
    words(step.caption, shot, 'caption', 19);
    const min = step.action === 'inspect' ? -15 : 0;
    if (Object.hasOwn(step, 'hold') && !(Number.isInteger(step.hold) && step.hold >= min && step.hold <= HOLD)) err('SPEC_SCHEMA', shot, `hold: whole frames, ${min} to ${HOLD}`);
    if (Object.hasOwn(step, 'highlight') && (!part(step.highlight) || step.highlight === step.part || step.action !== 'reveal')) {
      err('SPEC_SCHEMA', shot, 'highlight: name one smaller part inside a reveal');
    }
    const layers = Object.hasOwn(step, 'layers') ? step.layers : [];
    if (!Array.isArray(layers) || layers.length > 8 || !layers.every(part) || new Set([...layers, step.part]).size !== layers.length + 1) {
      err('SPEC_SCHEMA', shot, 'layers: up to 8 different part names, none of them the step\'s own part');
    }
    if (!index || errors.length > before) return;
    const l = Object.hasOwn(index.lifts, step.lift) ? index.lifts[step.lift] : null;
    if (!l) { err('SPEC_PART_MISSING', shot, `no lift "${step.lift}" (lifts: ${Object.keys(index.lifts).join(', ')})`); return; }
    if (!(l.w >= 960 && l.h >= 540 && l.w / l.h >= 1.2 && l.w / l.h <= 2.5)) {
      err('PRO_MAX_VIEWPORT', shot, `"${step.lift}" is ${l.w} x ${l.h}: lift the whole desktop screen, at least 960 x 540 and 1.2 to 2.5 times as wide as it is high`);
    }
    if (l.mode === 'image' && (step.action === 'press' || layers.length)) err('PRO_MAX_DOM', shot, `"${step.lift}" is a flat image: nothing in it can be pressed or layered`);
    const parts = new Set([step.part, ...layers]);
    if (step.highlight) parts.add(step.highlight);
    for (const n of parts) {
      if (!Object.hasOwn(l.regions, n)) err('SPEC_REGION_MISSING', shot, `"${step.lift}" has no part "${n}" (parts: ${Object.keys(l.regions).join(', ') || 'none'})`);
      else if (!inside(l.regions[n], l)) err('SPEC_REGION_MISSING', shot, `part "${n}" is not fully on the screen "${step.lift}"`);
    }
    if (step.highlight && errors.length === before) {
      const region = l.regions[step.part], detail = l.regions[step.highlight];
      if (!inside({ ...detail, x: detail.x - region.x, y: detail.y - region.y }, region)) {
        err('PRO_MAX_FRAMING', shot, `"${step.highlight}" must be inside "${step.part}"`);
      }
    }
  });

  const p = film.proof;
  const bad = (detail) => err('PRO_MAX_PROOF', 'proof', detail);
  if (!closed(p, 'proof', 'proof', ['kind', 'label', 'items', 'caption'], ['unit'])) return errors;
  if (!PROOFS.includes(p.kind)) { bad(`kind: ${show(p.kind)}, not one of ${PROOFS.join(', ')}`); return errors; }
  if (!line(p.label, 27)) bad('label: one line, 1 to 27 characters');
  words(p.caption, 'proof', 'caption', 19);
  const path = p.kind === 'sequence', unit = Object.hasOwn(p, 'unit') ? p.unit : '';
  if (!isUnit(unit)) bad('unit: "%", one currency sign, a word of up to 7 letters, or ""');
  else if (path && unit) bad('unit: a sequence has none');
  if (!Array.isArray(p.items) || p.items.length < 2 || p.items.length > 5) { bad('items: a list of 2 to 5 items'); return errors; }
  const before = errors.length;
  p.items.forEach((d, i) => {
    if (!closed(d, 'proof', `proof.items[${i}]`, ['label', path ? 'detail' : 'value'])) return;
    if (!line(d.label, 16)) bad(`items[${i}].label: one line, 1 to 16 characters`);
    if (path ? !line(d.detail, 20) : !(Number.isFinite(d.value) && Math.abs(d.value) <= 1e9 && (p.kind === 'trend' || d.value >= 0))) {
      bad(path ? `items[${i}].detail: one line, 1 to 20 characters` : `items[${i}].value: a number up to a billion, and only a trend goes below 0`);
    }
  });
  if (p.kind === 'allocation' && errors.length === before) {
    const sum = p.items.reduce((n, d) => n + d.value, 0);
    if (!(sum > 0)) bad('items: an allocation needs something to share out');
    else if (unit === '%' && Math.abs(sum - 100) > 1e-5) bad(`items: the shares add up to ${+sum.toFixed(5)} %, not 100 %`);
  }
  return errors;
}

// The frame every step, the proof, its hit and the close start on. With a soundtrack they move to its beats: the first step,
// the hit and the close to bar lines, the rest to the nearest beat. The title and the close keep their length.
function clock({ goal, steps, soundtrack }) {
  const [open, beat, data, tail] = TIMING[goal], lengths = steps.map((s, i) => beat + (i ? 0 : OVERVIEW) + (s.hold ?? 0));
  const sums = (from, all) => all.reduce((out, n) => [...out, out.at(-1) + n], [from]);
  const starts = sums(open, lengths), proof = starts.at(-1), peak = Math.round(data * 0.61);
  if (!soundtrack) return { starts, hit: proof + peak, close: proof + data, frames: proof + data + tail, touch: TOUCH };
  const one = (FPS * 60) / soundtrack.bpm, beats = lengths.map((n) => Math.round(n / one)), rise = Math.round(peak / one);
  const over = beats.reduce((a, b) => a + b, rise) % BAR;
  // One beat past a bar is taken back from the longest step, unless a beat is long (under 80 a minute) and the step would be
  // cut short. Otherwise the steps share the beats missing, the last one first.
  if (over === 1 && one <= 22.5) beats[beats.indexOf(Math.max(...beats))] -= 1;
  else for (let n = (BAR - over) % BAR, i = beats.length - 1; n > 0; n -= 1, i = (i || beats.length) - 1) beats[i] += 1;
  const at = sums(0, beats), hit = at.at(-1) + rise, close = hit + BAR * Math.max(1, Math.ceil((data - peak) / one / BAR - 0.25));
  const frame = (n) => open + Math.round(hit * one) - Math.round((hit - n) * one); // counted from the hit's own frame, where the drop lands
  return { starts: at.map(frame), hit: frame(hit), close: frame(close), frames: frame(close) + tail, touch: Math.round(Math.max(1, Math.round(TOUCH / one)) * one) };
}

/** A valid film on its clock, in frames: { frames, shots: [{ id, at, end, still, step?, land?, touch? }], hit }. */
export function plan(film) {
  const { starts, hit, close, frames, touch: back } = clock(film), shots = [{ id: 'title', at: 0, end: starts[0], still: starts[0] - 19 }];
  film.steps.forEach((step, i) => {
    const at = starts[i], end = starts[i + 1], land = at + (i ? 0 : OVERVIEW) + 32, touch = end - back;
    shots.push({ id: `step-${i + 1}`, at, end, still: step.action === 'press' ? touch - 6 : land + 16, step, land, touch });
  });
  // the hit is where the figure lands; a chart's last point and its label take until frame 72 of the shot (evidence.mjs)
  shots.push({ id: 'proof', at: starts.at(-1), end: close, still: Math.min(Math.max(hit, starts.at(-1) + 73), close - 16) }, { id: 'close', at: close, end: frames, still: frames - 20 });
  return { frames, shots, hit };
}
