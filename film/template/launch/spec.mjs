// The closed schema of a film.json. validate(film, index?) lists every error at once, [{ code, shot, at, detail }]: shot is
// a shot id ("title", a body shot, "end") or null for the film, at its first frame. Every key the composer reads is named
// below and nothing else is accepted:
//   VOCAB_GAP    an unknown key, or a word outside a vocabulary (an entrance, a reveal, an ease, a bookend style)
//   SPEC_SCHEMA  a wrong type, a missing key, frames off the composer's clock
//   SPEC_COPY    an accent (a word, or words in a row) that is not exactly once in each caption or title line
//   SPEC_PART_MISSING, SPEC_REGION_MISSING, SPEC_REGION_AMBIGUOUS (a { part, text } found in 0 or 2+ places), LIFT_SURFACE,
//   SPEC_STATES_MISALIGNED, SPEC_ROLL_TEXT, LIFTS_FAILED
//                against the lift index (../spec.mjs buildIndex); index undefined checks the schema only
import { accentAt } from './text.mjs';
import { FPS, merge, scenesOf } from './compose.mjs';
import { compileGraphic } from './graphic.mjs';
import { ease } from './ease.mjs';
import { soundtrackProblems } from '../grid.mjs';
import { isCut } from '../mount.mjs';

const BOOKENDS = ['title', 'end'];

// ---------------------------------------------------------------- the vocabulary
// A leaf is [what it must be, test]; { vocab } a word list; EASE an ease token (ease.mjs); { keys, need } a closed
// object; { list } an array of one node; { nul } a node or null.
const EASE = { ease: true };
const leaf = (what, test) => [what, test];
const num = leaf('a number', Number.isFinite);
const pos = leaf('a number above 0', (v) => Number.isFinite(v) && v > 0);
const non = leaf('a number, 0 or more', (v) => Number.isFinite(v) && v >= 0);
const int = leaf('an integer, 0 or more', (v) => Number.isInteger(v) && v >= 0);
// Node cannot ask a browser about a colour name, so only the forms it can check are taken.
const color = leaf('a colour as #rrggbb or a CSS function such as rgb(6, 10, 7)', (v) => typeof v === 'string'
  && /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([\d\sa-z.,%/+-]+\))$/i.test(v));
const bool = leaf('true or false', (v) => typeof v === 'boolean');
const str = leaf('a string', (v) => typeof v === 'string' && v.length > 0);
const nums = (n) => (v) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
const vec2 = leaf('[x, y]', nums(2));
const vec3 = leaf('[rx, ry, rz] degrees', nums(3));
const antic = leaf('[amount, share] of the move', nums(2));
const span = leaf('[at, dur] seconds, both 0 or more', (v) => nums(2)(v) && v[0] >= 0 && v[1] >= 0);
const box4 = leaf('[x, y, w, h] stage px', (v) => nums(4)(v) && v[2] > 0 && v[3] > 0);
export const isRawBox = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).sort().join() === 'h,w,x,y'
  && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(v[k])) && v.w > 0 && v.h > 0;
// { part, text }: the words `text` inside part `part`, boxed alone (../parts.mjs region)
export const isTextRef = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).sort().join() === 'part,text'
  && [v.part, v.text].every((x) => typeof x === 'string' && x.trim().length > 0);
const isName = (v) => typeof v === 'string' && v.length > 0;
// A highlight hole, the cursor's target and a dive's target name a part, or words in one: never a raw box.
const target = leaf('a part name, or { "part", "text" }, never a raw { x, y, w, h } box', (v) => isName(v) || isTextRef(v));
const region = leaf('a part name, { "part", "text" }, or a { x, y, w, h } box in the lift\'s CSS px', (v) => isName(v) || isTextRef(v) || isRawBox(v));
const regionOrNull = leaf('a part name, { "part", "text" }, a { x, y, w, h } box, or null (the whole lift)', (v) => v === null || region[1](v));
const crop = leaf('a part name, a { x, y, w, h } box, or null (the whole lift)', (v) => v === null || isName(v) || isRawBox(v));
const name = leaf('a part name', str[1]);
const fit = { vocab: ['contain', 'width'] };
const nul = (node) => ({ nul: node });
const list = (node) => ({ list: node });
const obj = (keys, need = []) => ({ keys, need });

const BEAT = obj({ name: str, at: num, eye: str }, ['name', 'at', 'eye']);
const MOTION = obj({
  enter: EASE, exit: EASE, uiEnter: EASE, uiExit: EASE, camera: EASE, cameraBack: EASE, reveal: EASE, marks: EASE,
  anticipate: obj({ ui: antic, uiOut: antic, camera: antic, cameraBack: antic }), stagger: non, cameraArc: num, twos: bool,
});
const ENTRANCES = ['rise', 'drop', 'depth', 'emerge', 'whip', 'cut'];
const EXITS = ['rise', 'drop', 'depth', 'dive', 'whip', 'hop', 'cut'];
const LAYOUT = obj({
  crop, radius: non, origin: { vocab: ['center', 'bottom'] }, shadow: str, shadowLag: non, shadowAlpha: non,
  floor: obj({ gap: num, w: pos, line: pos, color, contact: non }, ['w', 'color']),
  establish: obj({ region: regionOrNull, box: box4, fit, creep: num, scrim: non }),
  focus: obj({ region: regionOrNull, box: box4, fit, creep: num }),
  reveal: obj({ region: regionOrNull }),
  lights: obj({ dim: non, pad: num, radius: non, ease: EASE, level: list(leaf('[at, dur, to]', (v) => nums(3)(v) && v[1] >= 0)),
    holes: list(obj({ region: target, on: span, off: span }, ['region', 'on'])) }),
  moves: list(obj({ at: num, dur: pos, ease: EASE, to: obj({ region: regionOrNull, box: box4, fit }, ['box']), tilt: vec3, creep: num, scrim: non,
    role: { vocab: ['primary', 'secondary', 'ambient'] }, antic }, ['at', 'dur', 'to'])),
  swaps: list(obj({ region, from: name, at: num, dur: pos }, ['region', 'at', 'dur'])),
  entrance: { vocab: ENTRANCES }, exit: { vocab: EXITS },
  emergeFrom: pos, emergeAt: vec2, whipDist: num, diveTo: target, diveZoom: pos,
  tilt: vec3, tiltFocus: vec3, tiltEase: EASE, tiltLag: non, tiltSettle: bool,
  bounce: bool, squash: non, stretch: non, travel: num, enterFade: bool, crouch: num, exitTravel: num,
  depthFrom: pos, depthTo: pos, depthTurn: num, depthTurnOut: num, depthShift: num, depthBlur: non, perspective: pos,
  marks: obj({ pad: num, from: pos, arm: pos, width: pos }),
  burst: obj({ top: int, side: int, delay: num, dur: pos, len: pos, width: pos, gap: num, travel: num, at: num }),
  pointer: obj({ from: vec2, to: target, tx: num, ty: num, glide: span, ease: EASE, arc: num, leave: span, leaveTo: vec2, fadeOut: span,
    click: num, press: name }, ['from', 'to', 'glide']),
  draw: obj({ region, at: num, dur: pos, ease: EASE }, ['region', 'at', 'dur']),
  typing: obj({ part: name, text: leaf('up to 80 characters on one line', v => typeof v === 'string' && v.trim() && v.length <= 80 && !/[\r\n]/.test(v)), at: non, dur: pos }, ['part', 'text', 'at', 'dur']),
  tint: obj({ region, at: non, color }, ['region', 'at']),
  covers: list(obj({ region, until: num, fade: pos }, ['region', 'until'])),
  scrim: non, scrimLead: pos, text: obj({ headline: vec2 }),
});
const FOCUS = obj({ dim: non, blur: non, pad: num, lead: pos, cut: non });
const REVEAL = obj({ type: { vocab: ['dissolve', 'wipe', 'pop', 'rack', 'roll'] }, ease: EASE, fadeIn: pos,
  from: num, blur: non, preshow: bool, spins: leaf('0 (each digit rolls only its own distance)', (v) => v === 0), stagger: non });
const TEXT = obj({ font: { vocab: ['inter'] }, size: pos, weight: pos, tracking: num, leading: pos, entrance: { vocab: ['blur', 'mask', 'words', 'type', 'track'] },
  ease: EASE, exitEase: EASE, from: num, trackFrom: num, blink: pos, blinks: int });
const TYPE = obj({ headline: TEXT });
const PACING = obj({ ui: obj({ in: nul(span), out: nul(span) }), reveal: nul(span), focus: nul(span), unfocus: nul(span),
  marks: nul(obj({ in: span, out: span })), beats: list(BEAT) });
const GRAPHIC = { graphic: true };
const SHOT = obj({ graphic: GRAPHIC, start: name, end: name, D: pos, overlap: non, omit: bool, regions: obj({ row: regionOrNull, value: name }),
  roll: obj({ from: str, to: str }, ['from', 'to']), read: obj({ px: pos, what: str }, ['px', 'what']),
  layout: LAYOUT, motion: MOTION, pacing: PACING, reveal: REVEAL, focus: FOCUS, type: TYPE }, ['start', 'end', 'D']);
const TITLE = obj({ graphic: GRAPHIC, style: { vocab: ['assemble', 'sunrise'] }, parts: list(name), D: pos, overlap: pos, text: str, accent: str, size: pos, y: num, tracking: num,
  rise: span, out: span, wipeEase: EASE, from: num, to: num, unlit: non, dimFrom: non, dim: non, beats: list(BEAT) }, ['style', 'D', 'text', 'accent']);
// The end card's logo, button, address and fine print are brand.json's; these keys place and time them.
const PROOF = obj({ text: leaf('one short result of up to 30 characters', v => typeof v === 'string' && v.trim() && v.length <= 30 && !/[\n\r]/.test(v)),
  accent: str, from: name }, ['text', 'accent']);
const END = obj({ proof: PROOF, graphic: GRAPHIC, style: { vocab: ['signature', 'horizon'] }, D: num, overlap: leaf('0: nothing follows the end card', (v) => v === 0),
  buttonSize: pos, buttonY: num, logoY: num, logoW: pos, urlSize: pos, urlY: num, urlType: span,
  rise: span, from: num, to: num, logo: span, buttonIn: span, glide: span, click: num, pointerFrom: vec2, dim: non, beats: list(BEAT) }, ['style', 'D']);
const CAPTION = obj({ text: str, accent: str, in: span, out: span, style: TEXT, at: vec2 }, ['text', 'accent', 'in', 'out']);
const TOP = obj({
  id: leaf('[A-Za-z0-9_-]+', (v) => typeof v === 'string' && /^[\w-]+$/.test(v)), style: leaf('"launch"', (v) => v === 'launch'),
  brief: str,
  fps: leaf(String(FPS), (v) => v === FPS), frames: leaf('an integer above 0', (v) => Number.isInteger(v) && v > 0),
  hit: obj({ shot: str, at: non }, ['shot', 'at']),
  lifts: leaf('a folder inside the project, such as "lifts"', (v) => typeof v === 'string' && /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(v)),
  motion: MOTION, layout: LAYOUT, focus: FOCUS, reveal: REVEAL, background: obj({
    type: { vocab: ['ink', 'blowup'] }, base: color, lifts: list(name), gap: non, blur: non, brightness: non, saturate: non, anchor: vec2,
    parallax: num, scale: pos, zoomParallax: num, drift: num, vignette: non, grain: obj({ amp: non, fps: pos, seed: int }),
  }, ['type', 'base']),
  soundtrack: leaf('', () => true), // ../grid.mjs checks it, below
  type: TYPE, bookends: obj({ title: TITLE, end: END }, ['end']), captions: list(CAPTION), shots: { shots: SHOT },
}, ['style', 'hit', 'motion', 'layout', 'type', 'background', 'bookends', 'shots']);

const places = (s, w) => { let n = 0; for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) n += 1; return n; }; // overlaps count, as parts.mjs
const plain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => (Object.hasOwn(o, k) ? o[k] : undefined);
const vocabWord = (v) => typeof v === 'string' && v;

// ---------------------------------------------------------------- validate
export function validate(film, index) {
  const errors = [];
  const landings = [];
  const err = (code, shot, detail) => errors.push({ code, shot, at: null, detail });
  if (!plain(film)) { err('SPEC_SCHEMA', null, 'not an object'); return errors; }
  const where = (path) => { // the shot a path lies in, and the path inside it
    const m = /^(?:shots\.([\w-]+)|bookends\.(title|end))(?:\.(.*))?$/.exec(path);
    return m ? [m[1] ?? m[2], m[3] ?? '(the shot)'] : [null, path];
  };
  const at = (path, code, what) => { const [shot, p] = where(path); err(code, shot, `${p}: ${what}`); };

  const walk = (node, v, path) => {
    if (Array.isArray(node)) { if (!node[1](v)) at(path, 'SPEC_SCHEMA', `${JSON.stringify(v)}, not ${node[0]}`); return; }
    if (node === GRAPHIC) {
      try { compileGraphic(v, path === 'bookends.title.graphic' ? name => landings.push(name) : undefined); }
      catch (e) { at(path, 'SPEC_SCHEMA', e.message); }
      return;
    }
    if (node === EASE) {
      if (typeof v !== 'string') { at(path, 'SPEC_SCHEMA', `${JSON.stringify(v)}, not an ease token`); return; }
      try { ease(v); } catch { at(path, 'VOCAB_GAP', `ease "${v}" (vocabulary: bezier(x1,y1,x2,y2) with x1 and x2 from 0 to 1, ae(out,in) from 0 to 100, spring(b) from 0 to 1, expoOut, expoIn, sineInOut, easyEase, linear)`); }
      return;
    }
    if (node.vocab) { if (!node.vocab.includes(v)) at(path, vocabWord(v) ? 'VOCAB_GAP' : 'SPEC_SCHEMA', `${JSON.stringify(v)} (vocabulary: ${node.vocab.join(', ')})`); return; }
    if (node.nul) { if (v !== null) walk(node.nul, v, path); return; }
    if (node.list) {
      if (!Array.isArray(v)) { at(path, 'SPEC_SCHEMA', `${JSON.stringify(v)}, not a list`); return; }
      v.forEach((x, i) => walk(node.list, x, `${path}[${i}]`));
      return;
    }
    if (node.shots) { // the body: { <id>: shot } in playing order
      if (!plain(v) || !Object.keys(v).length) { at(path, 'SPEC_SCHEMA', 'an object of shots, { "<id>": { start, end, D, ... } }, at least one'); return; }
      for (const [id, s] of Object.entries(v)) {
        if (!/^[\w-]+$/.test(id) || BOOKENDS.includes(id)) { err('SPEC_SCHEMA', null, `shot id "${id}": [A-Za-z0-9_-]+, not ${BOOKENDS.join(' or ')} (the bookends' ids)`); continue; }
        if (/^\d+$/.test(id)) err('SPEC_SCHEMA', null, `shot id "${id}": add a letter, such as "shot-${id}" (JSON puts all-digit keys first, so the shots would play out of order)`);
        walk(node.shots, s, `shots.${id}`);
      }
      if (!Object.values(v).some((s) => plain(s) && s.omit !== true)) err('SPEC_SCHEMA', null, 'shots: every shot is omitted');
      return;
    }
    if (!plain(v)) { at(path, 'SPEC_SCHEMA', `${JSON.stringify(v)}, not an object`); return; }
    for (const [k, x] of Object.entries(v)) {
      if (!Object.hasOwn(node.keys, k)) at(path ? `${path}.${k}` : k, 'VOCAB_GAP', `unknown key (${path || 'film.json'} takes: ${Object.keys(node.keys).join(', ')})`);
      else walk(node.keys[k], x, path ? `${path}.${k}` : k);
    }
    for (const k of node.need) if (!Object.hasOwn(v, k)) at(path ? `${path}.${k}` : k, 'SPEC_SCHEMA', 'missing');
  };
  walk(TOP, film, '');
  if (Object.hasOwn(film, 'soundtrack')) for (const what of soundtrackProblems(film.soundtrack)) err('SPEC_SCHEMA', null, what);
  if (film.background?.type === 'blowup' && film.background.lifts === undefined) at('background.lifts', 'SPEC_SCHEMA', 'missing');
  if (Array.isArray(film.background?.lifts) && !film.background.lifts.length) err('SPEC_SCHEMA', null, 'background.lifts: name at least one lift, the world is drawn from it');

  // Copy: the accent once per caption or title line.
  const accent = (path, text, a, lines) => {
    if (typeof text !== 'string' || typeof a !== 'string') return;
    if (a.split(' ').some((w) => !w || /\s/.test(w))) { at(`${path}.accent`, 'SPEC_COPY', `"${a}": one word, or words split by single spaces`); return; }
    if (lines === 1 && text.includes('\n')) at(`${path}.text`, 'SPEC_SCHEMA', 'one line');
    // text.mjs and bookends.mjs colour every place it sits (text.mjs accentAt: each word in any case, its trailing period or comma aside)
    text.split('\n').forEach((line, i) => {
      const n = accentAt(line.split(' '), a).length;
      if (n !== 1) at(`${path}.text`, 'SPEC_COPY', `line ${i + 1} "${line}" holds the accent "${a}" ${n} times: once per line`);
    });
  };
  const BK = plain(film.bookends) ? film.bookends : {};
  if (Number.isFinite(BK.end?.D)) {
    const min = BK.end.style === 'signature' ? 2 : 4.2;
    if (BK.end.D < min || BK.end.D > 5) at('bookends.end.D', 'SPEC_SCHEMA', `${BK.end.D}, not ${min} to 5 s`);
  }
  if (BK.end?.proof !== undefined || BK.end?.graphic !== undefined) {
    if (BK.end.style !== 'signature' || BK.end.D >= 4.2) err('SPEC_SCHEMA', 'end', 'proof and graphic need a short signature');
    if (BK.end.proof && BK.end.logoY !== undefined && !(BK.end.logoY >= 180 && BK.end.logoY <= 570)) err('SPEC_SCHEMA', 'end', 'logoY must leave room for the result (180 to 570)');
    if (BK.end.proof) accent('bookends.end.proof', BK.end.proof.text, BK.end.proof.accent, 1);
  }
  if (!plain(BK.title)) err('SPEC_SCHEMA', 'title', 'missing: the film opens on bookends.title { "style": "assemble", "D", "text", "accent" }');
  else accent('bookends.title', BK.title.text, BK.title.accent, 1);
  if (BK.title?.graphic !== undefined && BK.title.style !== 'assemble') at('bookends.title.graphic', 'SPEC_SCHEMA', 'graphics need an assemble title');
  const intro = Array.isArray(BK.title?.parts) ? BK.title.parts : [];
  if (intro.length && (BK.title.style !== 'assemble' || intro.length > 6 || new Set(intro).size !== intro.length)) {
    at('bookends.title.parts', 'SPEC_SCHEMA', 'up to six different parts from the first screen for an assemble title');
  }
  const caps = Array.isArray(film.captions) ? film.captions : [];
  caps.forEach((c, i) => {
    if (!plain(c)) return;
    accent(`captions[${i}]`, c.text, c.accent);
  });

  // Each shot as the composer builds it: the film's direction groups under the shot's own.
  const shots = plain(film.shots) ? Object.entries(film.shots).filter(([id, s]) => plain(s) && /^[\w-]+$/.test(id) && !BOOKENDS.includes(id)) : [];
  const groups = ['layout', 'motion', 'reveal', 'focus', 'type'];
  const merged = (s) => Object.fromEntries(groups.map((g) => [g, merge(plain(film[g]) ? film[g] : {}, plain(s[g]) ? s[g] : undefined)]));
  for (const [id, s] of shots) {
    const p = `shots.${id}`, G = merged(s), L = G.layout;
    for (const k of ['establish', 'focus']) if (!plain(L[k]) || L[k].box === undefined) at(`${p}.layout.${k}.box`, 'SPEC_SCHEMA', 'missing (here or in the film\'s layout): [x, y, w, h] the camera frames it in');
    for (const k of ['enter', 'exit', 'camera']) if (G.motion[k] === undefined) at(`${p}.motion.${k}`, 'SPEC_SCHEMA', 'missing (here or in the film\'s motion): the default ease');
    if (L.exit === 'dive' && L.diveTo === undefined) at(`${p}.layout.diveTo`, 'SPEC_SCHEMA', 'missing: a dive aims at the part it flies through');
    if (plain(L.pointer) && L.pointer.leave !== undefined && L.pointer.leaveTo === undefined) at(`${p}.layout.pointer.leaveTo`, 'SPEC_SCHEMA', 'missing: where the cursor leaves to');
    const moved = new Set();
    if (Array.isArray(L.swaps)) L.swaps.forEach((sw, i) => {
      if (!sw?.from) return;
      if (moved.has(sw.from)) at(`${p}.layout.swaps[${i}].from`, 'SPEC_SCHEMA', 'move a part only once');
      if (!isName(sw.region)) at(`${p}.layout.swaps[${i}].region`, 'SPEC_SCHEMA', 'name the part it becomes');
      moved.add(sw.from);
    });
    const rv = G.reveal.type ?? 'dissolve';
    if (['pop', 'rack', 'roll'].includes(rv) && s.regions?.value === undefined) at(`${p}.regions.value`, 'SPEC_SCHEMA', `missing: the part a ${rv} reveal moves`);
    if (rv === 'roll' && s.roll === undefined) at(`${p}.roll`, 'SPEC_SCHEMA', 'missing: { "from", "to" }, the value\'s digits before and after');
    if (plain(s.roll) && typeof s.roll.from === 'string' && typeof s.roll.to === 'string' && s.roll.from.replace(/\d/g, '0') !== s.roll.to.replace(/\d/g, '0')) {
      at(`${p}.roll`, 'SPEC_ROLL_TEXT', `"${s.roll.from}" -> "${s.roll.to}": the same characters but digits`);
    }
  }
  if (caps.length && !(film.type?.headline?.size > 0)) at('type.headline.size', 'SPEC_SCHEMA', 'missing: the captions\' size');

  // A beat is a frame of its own scene.
  for (const [id, b, beats] of [...shots.map(([id, s]) => [id, s, s.pacing?.beats]), ['title', BK.title, BK.title?.beats], ['end', BK.end, BK.end?.beats]]) {
    if (!plain(b) || !pos[1](b.D) || !Array.isArray(beats)) continue;
    beats.forEach((x, i) => { if (plain(x) && Number.isFinite(x.at) && !(x.at >= 0 && x.at < b.D)) err('SPEC_SCHEMA', id, `beats[${i}].at ${x.at}: inside the shot, 0 to under its D ${b.D}`); });
  }

  // Every move and moment sits inside its own scene: one past the end never plays, and its sound lands in a later shot.
  const inside = (id, D, times) => {
    for (const [path, at, dur = 0] of times) {
      if (Number.isFinite(at) && Number.isFinite(dur) && !(at >= 0 && at + dur <= D + 1e-6)) err('SPEC_SCHEMA', id, `${path}: ${dur ? `${at} to ${+(at + dur).toFixed(3)} s` : `${at} s`}, inside the shot, 0 to its D ${D}`);
    }
  };
  const spans = (o, path, keys) => (plain(o) ? keys : []).filter((k) => span[1](o[k])).map((k) => [`${path}${k}`, ...o[k]]);
  const each = (v) => (Array.isArray(v) ? v : []);
  for (const [id, s] of shots) {
    if (!pos[1](s.D)) continue;
    const L = merged(s).layout, P = plain(s.pacing) ? s.pacing : {};
    const timedList = (k) => each(L[k]).filter(plain).map((x, i) => [`layout.${k}[${i}]`, x.at, x.dur]);
    if (plain(L.typing) && (!Array.isArray(P.reveal) || L.typing.at + L.typing.dur > P.reveal[0] + 1e-6 || merged(s).reveal.preshow)) {
      err('SPEC_SCHEMA', id, 'layout.typing needs a start state and must finish before pacing.reveal');
    }
    inside(id, s.D, [...spans(P, 'pacing.', ['reveal', 'focus', 'unfocus']), ...spans(P.ui, 'pacing.ui.', ['in', 'out']), ...spans(P.marks, 'pacing.marks.', ['in', 'out']),
      ['layout.typing', L.typing?.at, L.typing?.dur], ['layout.tint', L.tint?.at, 0.16],
      ...spans(L.pointer, 'layout.pointer.', ['glide', 'leave', 'fadeOut']), ['layout.pointer.click', L.pointer?.click], ['layout.draw', L.draw?.at, L.draw?.dur], ['layout.burst.at', L.burst?.at],
      ...timedList('moves'), ...timedList('swaps'), ...each(L.covers).map((c, i) => [`layout.covers[${i}].until`, c?.until]),
      ...each(L.lights?.level).filter(Array.isArray).map((x, i) => [`layout.lights.level[${i}]`, x[0], x[1]]), ...each(L.lights?.holes).flatMap((h, i) => spans(h, `layout.lights.holes[${i}].`, ['on', 'off']))]);
    each(L.moves).forEach((m, i, all) => {
      const last = all[i - 1];
      if (plain(m) && plain(last) && m.at < last.at + last.dur - 1e-6) err('SPEC_SCHEMA', id, `layout.moves[${i}].at ${m.at}: the move before it ends at ${+(last.at + last.dur).toFixed(3)} s, and the camera would jump`);
    });
  }
  for (const [id, b, keys] of [['title', BK.title, ['rise', 'out']], ['end', BK.end, ['rise', 'logo', 'buttonIn', 'glide', 'urlType']]]) {
    if (plain(b) && pos[1](b.D)) inside(id, b.D, [...spans(b, '', keys), ['click', b.click]]);
  }

  // The clock: frames are the composer's (render.mjs renders round(duration x fps)); the hit is on a body shot.
  let clock = null;
  const timed = (b) => plain(b) && pos[1](b.D) && (b.overlap === undefined || (non[1](b.overlap) && b.overlap < b.D));
  for (const [id, b] of [...shots, ['title', BK.title], ['end', BK.end]]) {
    if (plain(b) && pos[1](b.D) && non[1](b.overlap) && b.overlap >= b.D) err('SPEC_SCHEMA', id, `overlap ${b.overlap}: less than D ${b.D}`);
  }
  if (shots.length === Object.keys(film.shots ?? {}).length && [...shots.map(([, s]) => s), BK.title, BK.end].every(timed)) {
    clock = scenesOf(film);
    // the clock wraps, so a scene that outlasts the film would show on its first frames
    clock.shots.slice(0, -1).forEach((sh, k) => { if (clock.starts[k] + sh.D > clock.T + 1e-6) err('SPEC_SCHEMA', sh.id, `overlap ${sh.overlap}: the shot would outlast the film, which ends at ${clock.T} s`); });
    const want = Math.round(clock.T * FPS);
    if (film.frames !== undefined && film.frames !== want) err('SPEC_SCHEMA', null, `frames ${film.frames}: ${want} (the scenes run ${clock.T} s at ${FPS} fps)`);
  }
  if (plain(film.hit) && typeof film.hit.shot === 'string') {
    const s = film.shots?.[film.hit.shot];
    if (BOOKENDS.includes(film.hit.shot) || !plain(s) || s.omit === true) err('SPEC_SCHEMA', null, `hit.shot "${film.hit.shot}": a body shot the film plays (the moment the whole film builds to)`);
    else if (non[1](film.hit.at) && timed(s) && !(film.hit.at < s.D - (s.overlap ?? 0))) err('SPEC_SCHEMA', null, `hit.at ${film.hit.at}: inside "${film.hit.shot}", before it hands off at ${+(s.D - (s.overlap ?? 0)).toFixed(3)} s`);
  }

  // The lifts: every lift a shot or the world names, every part a region names, in the lift the composer reads it from.
  if (index) {
    if (index.failures?.length) err('LIFTS_FAILED', null, index.failures.join(' | '));
    const lift = (shot, path, n) => {
      if (typeof n !== 'string') return null;
      const L = own(index.lifts, n);
      if (!L) err('SPEC_PART_MISSING', shot, `${path}: no lift "${n}" in lift-report.json (lifts: ${Object.keys(index.lifts).join(', ')})`);
      return L || null;
    };
    (Array.isArray(film.background?.lifts) ? film.background.lifts : []).forEach((n, i) => lift(null, `background.lifts[${i}]`, n));
    for (const [id, s] of shots) {
      const [A, B] = [lift(id, 'start', s.start), lift(id, 'end', s.end)];
      for (const [k, L] of s.start === s.end ? [['start', A]] : [['start', A], ['end', B]]) if (L?.mode === 'image') err('LIFT_SURFACE', id, `${k} "${s[k]}" is an image fallback (ref@2x.png): its surface is unknown; capture it again`);
      if (A && B && s.start !== s.end && (Math.abs(A.w - B.w) > 0.5 || Math.abs(A.h - B.h) > 0.5)) {
        err('SPEC_STATES_MISALIGNED', id, `"${s.end}" is ${B.w} x ${B.h}, "${s.start}" ${A.w} x ${A.h}: the states must share one box (capture both at the same size)`);
      }
      if (!B) continue;
      const L = merged(s).layout;
      if (id === shots.findLast(([, sh]) => !sh.omit)?.[0] && isName(BK.end?.proof?.from)) {
        const source = own(B.regions, BK.end.proof.from);
        if (!(source?.w > 0 && source?.h > 0)) err('SPEC_REGION_MISSING', 'end', 'proof.from needs a visible part in the last screen');
      }
      const origin = (path, part, shot) => {
        if (!A || !isName(part)) return;
        const b = own(A.regions, part);
        if (!(b?.w > 0 && b?.h > 0)) err('SPEC_REGION_MISSING', shot, `${path}: "${s.start}" needs a visible part "${part}"`);
      };
      if (id === shots.find(([, sh]) => !sh.omit)?.[0]) {
        intro.forEach((part, i) => origin(`parts[${i}]`, part, 'title'));
        landings.forEach(part => origin('graphic.land', part, 'title'));
      }
      if (Array.isArray(L.swaps)) L.swaps.forEach((sw, i) => origin(`layout.swaps[${i}].from`, sw?.from, id));
      origin('layout.typing.part', L.typing?.part, id);
      // [path, value, in the start lift too]: the composer boxes a region on the end lift; press, draw and covers also
      // read the start lift's DOM (the pressed part on both states, the surface colour under a draw or a cover)
      const refs = [['layout.crop', L.crop], ['layout.establish.region', L.establish?.region], ['layout.focus.region', L.focus?.region],
        ['layout.tint.region', L.tint?.region],
        ['layout.reveal.region', L.reveal?.region], ['layout.diveTo', L.diveTo], ['layout.pointer.to', L.pointer?.to],
        ['layout.pointer.press', L.pointer?.press, true], ['layout.draw.region', L.draw?.region, true], ['regions.row', s.regions?.row], ['regions.value', s.regions?.value],
        ...(Array.isArray(L.lights?.holes) ? L.lights.holes : []).map((h, i) => [`layout.lights.holes[${i}].region`, h?.region]),
        ...(Array.isArray(L.moves) ? L.moves : []).map((m, i) => [`layout.moves[${i}].to.region`, m?.to?.region]),
        ...(Array.isArray(L.swaps) ? L.swaps : []).map((w, i) => [`layout.swaps[${i}].region`, w?.region]),
        ...(Array.isArray(L.covers) ? L.covers : []).map((c, i) => [`layout.covers[${i}].region`, c?.region, true])];
      for (const [path, r, both] of refs) {
        const part = isTextRef(r) ? r.part : r;
        if (typeof part !== 'string') continue;
        for (const [n, X] of both && A && s.start !== s.end ? [[s.end, B], [s.start, A]] : [[s.end, B]]) {
          const P = own(X.regions, part);
          if (!P) { err('SPEC_REGION_MISSING', id, `${path}: "${n}" has no part "${part}" (parts: ${Object.keys(X.regions).join(', ') || 'none'})`); continue; }
          // the camera, a light and the cursor all measure the part in the end lift
          if (X === B && !(P.w > 0 && P.h > 0)) { err('SPEC_REGION_MISSING', id, `${path}: part "${part}" is ${P.w} x ${P.h} in "${n}", so there is nothing to show`); continue; }
          // the words, once, in the part's text (if parts.json cut it, the page's resolver decides)
          const said = typeof P.text === 'string' && !isCut(P.text) && isTextRef(r) ? places(P.text, r.text.replace(/\s+/g, ' ').trim()) : 1;
          if (said !== 1) err(said ? 'SPEC_REGION_AMBIGUOUS' : 'SPEC_REGION_MISSING', id, `${path}: "${r.text}" matches ${said} places in "${n}" part "${part}" (it reads "${P.text.slice(0, 120)}"): name a run of its text that is there once`);
        }
      }
      const v = typeof s.regions?.value === 'string' ? own(B.regions, s.regions.value) : null;
      if (v && plain(s.roll) && merged(s).reveal.type === 'roll') {
        if (/^(input|textarea)$/.test(v.tag)) err('SPEC_ROLL_TEXT', id, `"${s.regions.value}" is a field, and the digits in a field cannot roll: name a part that is plain text`);
        else if (v.text !== s.roll.from && v.text !== s.roll.to) err('SPEC_ROLL_TEXT', id, `"${s.regions.value}" reads "${v.text}", not "${s.roll.from}" or "${s.roll.to}"`);
      }
    }
  }

  // Each error's frame: its shot's first, once the clock is known.
  if (clock) {
    const first = Object.fromEntries(clock.shots.map((sh, k) => [sh.id, Math.round(clock.starts[k] * FPS)]));
    for (const e of errors) e.at = e.shot === null ? null : first[e.shot] ?? null;
  }
  return errors;
}
