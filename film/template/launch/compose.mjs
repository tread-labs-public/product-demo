// The composer: one film.json on its lifts: a title, the body's shots in order, an end card, captions on their own
// clock over them, and the blurred world under it all. It publishes the contract render.mjs reads (window.__film:
// duration, fps, seek(t), beats, poster, cues, lift). Every value is a pure function of t.
//
// film.json: the direction groups every shot inherits (motion, layout, focus, reveal, type, background), bookends
// { title, end } (bookends.mjs), captions [{ text, accent, in, out, style }], hit { shot, at } (the poster), and
// shots { <id>: { start, end, D, overlap, omit, regions, roll, read, layout, motion, pacing, reveal, focus, type } } in
// playing order: start and end are lifts, pacing holds the shot's own tracks on its own clock (0 is its first frame).
// Scene k plays over [a_k, a_k + D_k]; the next one starts overlap_k seconds before it ends (the handoff).
//
// Layers, bottom up: background (backgrounds.mjs) | per scene: world: camera > card (entrance, tilt, squash) > lifts
// (start state, end state over it) + focus veil or lights | screen marks (brackets, burst) | the captions.
// Component focus: layout.moves keys the camera onto one part per beat, and layout.lights dims the card round the parts
// each beat names.
import { backdrop, loadLifts, region, rgba, rollDigits, setMask } from '../parts.mjs';
import { el, pointer } from '../world.mjs';
import { ARROW_PX, PRESS, clickAt, table } from '../motion.mjs';
import { anticipate, clamp01, ease, lerp } from './ease.mjs';
import { onAccent } from '../brand.mjs';
import { json, loadProject } from '../project.mjs';
import { background } from './backgrounds.mjs';
import { graphicLayer } from './graphic.mjs';
import { transfer } from './assemble.mjs';
import { textBlock } from './text.mjs';
import { bookendClock, buildBookend } from './bookends.mjs';
import { launchCues } from './sfx.mjs';

const sine = ease('sineInOut');
// An SVG part turns and scales about the whole picture unless told to use its own box.
const ownBox = (n) => { if (n instanceof SVGElement) n.style.transformBox = 'fill-box'; };

export const FPS = 30;
export const STAGE = { w: 1920, h: 1080 };
export const DISPLAY = 400; // the phone width text sizes are reported at
export const CAPTION_MIN = 16; // px at that width: a caption or title below it is an error
const toDisplay = (px) => (px * DISPLAY) / STAGE.w;

// A track: progress 0 -> 1 (may overshoot) over [at, at + dur], eased by a token, optionally with anticipation.
// role: primary (leads the eye; lint allows one at a time), secondary, ambient. kind: in | out | move.
export function track(name, role, kind, span, token, antic) {
  if (!span) return { name, role, kind, at: Infinity, dur: 0, token, none: true, p: () => 0 };
  const [at, dur] = span;
  const f = antic && antic[0] > 0 ? anticipate(token, antic[0], antic[1]) : ease(token);
  return { name, role, kind, at, dur, token, antic: antic || null, p: (t) => (t <= at ? 0 : t >= at + dur ? 1 : f((t - at) / dur)) };
}

// A plain change of state happens in one frame, half way through its span: 0 before, 1 from there on.
export const switched = ({ at, dur }, t) => Number(t + 1e-6 >= at + dur / 2);

// Click the control where it is when pressed. A reveal can move the same named part.
export function pointerBox(K, start, end) {
  const { pointer, swaps } = K.layout;
  if (!pointer) return null;
  const { to, click, glide } = pointer;
  if (!start?.w || !start.h || typeof to !== 'string') return end;
  const at = click ?? glide[0] + glide[1];
  const move = swaps?.find(sw => sw.from === to || sw.region === to);
  if (move) return at < move.at + (move.from ? 0 : move.dur / 2) ? start : end;
  const [when, dur] = K.pacing.reveal ?? [Infinity, 0];
  const change = ['wipe', 'dissolve'].includes(K.reveal?.type ?? 'dissolve') ? when + dur / 2 : when;
  return !K.reveal?.preshow && at < change ? start : end;
}

// Camera: zoom about the focus point fp, its screen position P travelling a straight line while the scale moves in
// log space (equal ratios take equal time). fit() frames a content box inside a screen box.
export const centre = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function fit(R, [x, y, w, h], mode = 'contain') {
  const S = mode === 'width' ? w / R.w : Math.min(w / R.w, h / R.h);
  return { S, a: centre(R), c: { x: x + w / 2, y: y + h / 2 } };
}

// Highlights land on target. textLines: a box per line of every shown text node under
// root (DOM rects), its end spaces trimmed. besides: the text either side of a { part, text } match in its own text
// nodes, spaces trimmed, so the letters next to a word are its neighbours. clampPad: the pad [l, t, r, d] a hole round b may take so it stops
// half way to every box beside it (one that overlaps b is its own or its container, never a neighbour).
function textLines(root) {
  const out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let t = walk.nextNode(); t; t = walk.nextNode()) {
    if (!t.data.trim() || !t.parentElement?.getClientRects().length) continue;
    range.setStart(t, t.data.length - t.data.trimStart().length); // its spaces at either end are no one's box
    range.setEnd(t, t.data.trimEnd().length);
    out.push(...[...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0).map((r) => ({ getBoundingClientRect: () => r })));
  }
  return out;
}
function besides(match) {
  const out = [];
  const side = (node, a, z) => { if (z > a) { const r = document.createRange(); r.setStart(node, a); r.setEnd(node, z); out.push(...[...r.getClientRects()].map((q) => ({ getBoundingClientRect: () => q }))); } };
  const { startContainer: s, startOffset: so, endContainer: e, endOffset: eo } = match;
  if (s.nodeType === 3) side(s, 0, s.data.slice(0, so).trimEnd().length);
  if (e.nodeType === 3) side(e, eo + (e.data.slice(eo).length - e.data.slice(eo).trimStart().length), e.data.length);
  return out;
}
export function clampPad(b, p, boxes) {
  let [l, t, r, d] = [p, p, p, p];
  const e = 0.01;
  for (const n of boxes) {
    if (!(n.w > 0 && n.h > 0)) continue;
    const ox = n.x < b.x + b.w - e && n.x + n.w > b.x + e, oy = n.y < b.y + b.h - e && n.y + n.h > b.y + e;
    if (ox && oy) continue;
    const besideY = n.y < b.y + b.h + p && n.y + n.h > b.y - p, besideX = n.x < b.x + b.w + p && n.x + n.w > b.x - p;
    if (besideY && n.x + n.w <= b.x + e) l = Math.min(l, Math.max(0, (b.x - n.x - n.w) / 2));
    if (besideY && n.x >= b.x + b.w - e) r = Math.min(r, Math.max(0, (n.x - b.x - b.w) / 2));
    if (besideX && n.y + n.h <= b.y + e) t = Math.min(t, Math.max(0, (b.y - n.y - n.h) / 2));
    if (besideX && n.y >= b.y + b.h - e) d = Math.min(d, Math.max(0, (n.y - b.y - b.h) / 2));
  }
  return { l, t, r, d };
}

// The page's loader (film/launch.html), on the project folder render.mjs serves at /project/.
export async function boot(stage) {
  const { film, brand } = await loadProject(), root = document.documentElement.style;
  root.setProperty('--film-accent', brand.accent);
  root.setProperty('--film-on-accent', onAccent(brand.accent));
  return createLaunch(stage, { ...film, brand }, `/project/${film.lifts ?? 'lifts'}`);
}

// Deep merge of plain objects (b wins). Lists are replaced, and so is a region: half a box and half a { part, text } is neither.
export const merge = (a, b) => {
  if (!b) return a;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = k !== 'region' && v && typeof v === 'object' && !Array.isArray(v) && a?.[k] && typeof a[k] === 'object' ? merge(a[k], v) : v;
  return out;
};
// Rounding at a cut can put the first frame just before zero, hiding both scenes.
const mod = (x, m) => {
  const r = x % m;
  return Math.abs(r) < 1e-9 || m - Math.abs(r) < 1e-9 ? 0 : r < 0 ? r + m : r;
};

// The film's scenes in playing order, each with its start and length D: title, body shots, end card (which carries the
// brand). Pure, so Node reads the same clock as the page.
export function scenesOf(K) {
  const BK = K.bookends || {};
  const story = Object.entries(K.shots || {}).filter(([, s]) => !s.omit).map(([id, s]) => ({ id, ...s }));
  const shots = [BK.title && { id: 'title', bookend: 'title', overlap: 0.7, ...BK.title }, ...story, BK.end && { id: 'end', bookend: 'end', ...BK.end, brand: K.brand }].filter(Boolean);
  const durs = shots.map((sh) => sh.D);
  const ovs = shots.map((sh) => sh.overlap ?? 0);
  const starts = durs.map((_, k) => durs.slice(0, k).reduce((x, d, j) => x + d - ovs[j], 0));
  const T = +durs.reduce((x, d, k) => x + d - ovs[k], 0).toFixed(6);
  return { story, shots, durs, starts, T };
}

// A body shot's direction as the composer reads it: the film's groups under the shot's own, its own pacing.
export const directed = (K, shot) => ({ ...K, pacing: shot.pacing || {}, layout: merge(K.layout, shot.layout), type: merge(K.type, shot.type),
  reveal: merge(K.reveal, shot.reveal), focus: merge(K.focus, shot.focus), motion: merge(K.motion, shot.motion) });

// A body shot's tracks on its own clock, pure (no page), from its directed() K: buildScene draws with them and
// lint.mjs judges the same numbers. moves: the camera keys' tracks (layout.moves); all: every track it plays.
export function shotClock(K) {
  const P = K.pacing, M = K.motion, L = K.layout, R = K.reveal || { type: 'dissolve' }, A = M.anticipate || {};
  const tracks = {
    uiIn: track('ui.in', 'primary', 'in', P.ui?.in, M.uiEnter || M.enter, A.ui),
    uiOut: track('ui.out', 'secondary', 'out', P.ui?.out, M.uiExit || M.exit, A.uiOut),
    reveal: track('reveal', 'primary', 'in', P.reveal, R.ease || M.reveal || M.enter),
    focus: track('focus', 'primary', 'move', P.focus, M.camera, A.camera),
    unfocus: track('unfocus', 'secondary', 'move', P.unfocus, M.cameraBack || M.camera, A.cameraBack),
    marks: track('marks.in', 'secondary', 'in', P.marks?.in, M.marks || M.enter),
    marksOut: track('marks.out', 'secondary', 'out', P.marks?.out, M.exit),
  };
  const moves = (L.moves || []).map((m, i) => track(`move${i + 1}`, m.role || 'primary', 'move', [m.at, m.dur], m.ease || M.camera, m.antic));
  const Pp = L.pointer, Dw = L.draw;
  const extra = [Pp && { name: 'pointer.glide', role: 'secondary', kind: 'move', at: Pp.glide[0], dur: Pp.glide[1], token: Pp.ease || 'ae(40,80)' },
    Dw && { name: 'draw', role: 'primary', kind: 'in', at: Dw.at, dur: Dw.dur, token: Dw.ease || 'ae(25,55)' }].filter(Boolean);
  return { tracks, moves, all: [...Object.values(tracks), ...moves, ...extra].filter((x) => !x.none) };
}

// The captions' styles and tracks, on the body's clock (0 is where the first shot starts), pure.
export const captionTracks = (K) => (K.captions || []).map((cp, i) => {
  const st = merge(K.type.headline, cp.style);
  return { cp, st, tin: track(`caption${i + 1}.in`, 'primary', 'in', cp.in, st.ease || K.motion.enter),
    tout: track(`caption${i + 1}.out`, 'secondary', 'out', cp.out, st.exitEase || K.motion.exit) };
});

// The film's schedule on its own clock, pure (no page): every track (named "<scene>.<track>", the captions'
// "caption<n>.in|out"), the text the film adds (its size at the phone width, its fully shown span), and its beats. The
// page plays the same and lint.mjs judges it.
const trackFields = ({ name, role, kind, at, dur, token }) => ({ name, role, kind, at, dur, token });
export function scheduleOf(K) {
  const { shots, durs, starts, T } = scenesOf(K);
  const capAt = K.bookends?.title ? starts[1] : 0, N = Math.round(T * FPS);
  const scenes = shots.map((sh, k) => (sh.bookend ? bookendClock(sh.bookend, sh, K.motion, durs[k], track)
    : { tracks: shotClock(directed(K, sh)).all, text: [], beats: sh.pacing?.beats || [] }));
  const caps = captionTracks(K);
  const tracks = [...scenes.flatMap((sc, k) => sc.tracks.filter((x) => !x.none).map((x) => ({ ...trackFields(x), at: +(starts[k] + x.at).toFixed(4), name: `${shots[k].id}.${x.name}` }))),
    ...caps.flatMap((c) => [c.tin, c.tout]).map((x) => ({ ...trackFields(x), at: +(capAt + x.at).toFixed(4) }))];
  const text = [...scenes.flatMap((sc, k) => sc.text.map((x) => ({ ...x, key: `${shots[k].id}.${x.key}`, display: +toDisplay(x.size).toFixed(1),
    shown: [starts[k] + x.shown[0], starts[k] + x.shown[0] + (x.shown[1] - x.shown[0])] }))),
  ...caps.map((c, i) => ({ key: `caption${i + 1}`, words: c.cp.text.split(/\s+/).length, chars: c.cp.text.length, size: c.st.size, display: +toDisplay(c.st.size).toFixed(1),
    shown: [capAt + c.tin.at + c.tin.dur, capAt + c.tin.at + c.tin.dur + (c.tout.at - c.tin.at - c.tin.dur)] }))];
  const beats = scenes.flatMap((sc, k) => ((shots[k].bookend && shots[k].beats) || sc.beats)
    .map((b) => ({ ...b, f: Math.min(Math.round((starts[k] + b.at) * FPS), N - 1), name: `${shots[k].id} ${b.name}` })));
  return { T, N, shots, durs, starts, capAt, tracks, text, beats };
}

async function createLaunch(stage, K, liftsUrl) {
  const lifts = await loadLifts(liftsUrl);
  const sch = scheduleOf(K), { shots, durs, starts, T, N, capAt } = sch;
  const names = [...new Set(shots.filter((s) => !s.bookend).flatMap((s) => [s.start, s.end]))];
  const parts = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await json(`${liftsUrl}/${n}/parts.json`)])));
  stage.style.background = K.background.base;

  // Background first: it owns the bottom layers.
  const bg = await background(stage, K.background, { T, lifts });
  await Promise.all([600, 500].map((w) => document.fonts.load(`${w} 80px "Film Inter"`)));
  await document.fonts.load('500 40px "Launch Plex Mono"');

  const scenes = [];
  for (const [k, shot] of shots.entries()) {
    const layer = el('div', 'x-layer x-scene', stage);
    Object.assign(layer.style, { width: '1920px', height: '1080px' }); // full frame, so a mask on it has the frame to work in
    if (shot.bookend) { scenes.push({ layer, a: starts[k], D: durs[k], ...(await buildBookend(layer, K, shot.bookend, shot, { track, T: durs[k], lifts, first: shots[1].start })) }); continue; }
    scenes.push({ layer, a: starts[k], D: durs[k], ...(await buildScene(layer, directed(K, shot), shot, { lifts, parts, T: durs[k], id: k })) });
  }
  const title = scenes[0], first = scenes[1];
  const from = K.bookends.end.proof?.from;
  if (from) {
    const last = scenes.at(-2);
    const t = last.D - (shots.at(-2).overlap || 0) - 1 / FPS;
    scenes.at(-1).matchProof(...last.project(t, from));
  }
  if (title.match) {
    const t = shots[0].overlap;
    first.seek(t, t, 0);
    title.match(first);
  }
  // Captions on their own track (K.captions, on the body's clock where shot 1 starts at 0), so the words change on
  // their own rhythm, not on every cut. Each is the headline style with its own accent, entrance and timing.
  const capLayer = K.captions ? el('div', 'x-layer x-captions', stage) : null;
  if (capLayer) capLayer.style.zIndex = '5';
  const caps = captionTracks(K).map((c) => ({ ...c, block: textBlock(capLayer, c.cp.text,
    { ...c.st, accent: c.cp.accent ?? c.st.accent, at: c.cp.at || K.layout.text?.headline || [960, 150] }, { tin: c.tin, tout: c.tout, stagger: K.motion.stagger ?? 0.05, T }) }));
  caps.forEach(({ block }, i) => {
    if (toDisplay(block.size) < CAPTION_MIN) throw new Error(`CAPTION_WIDE: caption ${i + 1} "${K.captions[i].text}" only fits the frame at ${Math.floor(block.size)} px, too small to read: use fewer words, or split it with \\n`);
  });
  const seek = (t0) => {
    const t = mod(t0, T);
    // A state change belongs to one output frame, even when the renderer samples the shutter several times.
    const frameT = Math.floor(t * FPS + 1e-6) / FPS;
    // Keep the caption band legible across cuts, including wide shots before the camera pushes in.
    const bodyT = t - capAt;
    const caption = caps.reduce((a, c) => Math.max(a, clamp01(c.tin.p(bodyT)) * (1 - clamp01(c.tout.p(bodyT)))), 0);
    title.handoff?.(false);
    let cam = null, held = 1;
    for (const [k, sc] of scenes.entries()) {
      const tau = mod(t - sc.a, T); // wrapped: a scene not yet started is past its D
      const on = tau < sc.D - 1e-6; // the last scene never shows on frame 0
      sc.layer.style.display = on ? 'block' : 'none';
      sc.layer.style.zIndex = sc.z ? String(sc.z(tau)) : on && tau < sc.D / 2 ? '2' : '1'; // an arriving card is never behind the one leaving (a bookend may say)
      if (!on) continue;
      const own = sc.seek(tau, frameT - sc.a, caption);
      cam = own || cam; // the scene that started last leads the background's parallax
      // a bookend has no camera: it takes the last shot's parallax back over the handoff, or the world jumps when the shot goes
      held = own || !k ? 1 : 1 - sine(clamp01(tau / (shots[k - 1].overlap || 1e-6)));
    }
    if (t < title.D) title.handoff?.(true);
    // a bookend with a window (the title's wipe): every other layer, the captions too, is seen only through it
    const win = scenes.map((sc) => sc.window && sc.layer.style.display !== 'none' && sc.window()).find(Boolean) || 'none';
    for (const n of [...scenes.filter((sc) => !sc.window).map((sc) => sc.layer), capLayer].filter(Boolean)) n.style.webkitMaskImage = n.style.maskImage = win;
    for (const c of caps) c.block.set(bodyT);
    bg(t, cam && { ...cam, S: cam.S0 * (cam.S / cam.S0) ** held, x: lerp(cam.x0, cam.x, held), y: lerp(cam.y0, cam.y, held) });
  };

  // every highlight (lights holes, cursor and dive targets) with its resolved box and padded hole in the lift's CSS px, and
  // the film time it is on (a hole fully lit, the click, the dive's start)
  const highlights = scenes.flatMap((sc, k) => (sc.highlights || []).map((h) => ({ shot: shots[k].id, ...h, at: +(starts[k] + h.at).toFixed(3) })));
  seek(T * 0.5); await new Promise((r) => requestAnimationFrame(r));
  seek(0);
  const hit = shots.findIndex((s) => s.id === K.hit.shot);
  const lr = lifts.report;
  return {
    cues: launchCues(K), duration: T, fps: FPS, seek, beats: sch.beats, degraded: lifts.degraded, highlights,
    poster: Math.min(Math.round((starts[hit] + K.hit.at) * FPS), N - 1),
    // a film lifted on another browser or platform fails LIFT_PLATFORM_MISMATCH in render.mjs
    ...(lr.chrome ? { lift: { chrome: lr.chrome, platform: lr.platform } } : {}),
  };
}

// One shot as a scene: its card, camera, veil, reveal, marks and scrim, on the scene's own clock (0 .. T).
async function buildScene(stage, K, shot, { lifts, parts, T, id }) {
  // a region: a lift part's name (its parts.json box), { part, text } (the words alone, measured in the mounted end lift:
  // parts.mjs region), an explicit box { x, y, w, h } in the lift's CSS px, or null for the whole lift
  const isText = (r) => Boolean(r) && typeof r === 'object' && r.part !== undefined;
  const box = (name) => (isText(name) ? liftBox(region(over.root, name)) : name && typeof name === 'object' ? name
    : name ? parts[shot.end].parts[name].box : { x: 0, y: 0, ...parts[shot.end].size });
  const P = K.pacing, M = K.motion, L = K.layout, Fo = K.focus || {}, R = K.reveal || { type: 'dissolve' };
  const { tracks, moves: mvTracks } = shotClock(K);

  // World: the camera wrapper (content coordinates = the lift's CSS px), the card (the layout's crop of the lift).
  const world = el('div', 'x-layer x-world', stage);
  const camNode = el('div', 'x-cam', world);
  const crop = L.crop ? box(L.crop) : box(null);
  const floor = L.floor ? el('div', 'x-floor', camNode) : null;
  const contact = L.floor ? el('div', 'x-contact', camNode) : null;
  const shadow = L.shadow ? el('div', 'x-shadow', camNode) : null;
  const card = el('div', 'x-card', camNode);
  const inner = el('div', 'x-card-inner', card);
  for (const n of [card, shadow].filter(Boolean)) {
    Object.assign(n.style, { left: `${crop.x}px`, top: `${crop.y}px`, width: `${crop.w}px`, height: `${crop.h}px`,
      borderRadius: `${L.radius ?? 0}px`, transformOrigin: L.origin === 'bottom' ? '50% 100%' : '50% 50%' });
  }
  if (shadow) shadow.style.boxShadow = L.shadow;
  Object.assign(inner.style, { left: `${-crop.x}px`, top: `${-crop.y}px` });
  if (floor) {
    const y = crop.y + crop.h + (L.floor.gap ?? 14);
    Object.assign(floor.style, { left: `${crop.x + crop.w / 2 - L.floor.w / 2}px`, top: `${y}px`, width: `${L.floor.w}px`, height: `${L.floor.line ?? 0.6}px`, background: L.floor.color });
    Object.assign(contact.style, { left: `${crop.x}px`, top: `${y - 7}px`, width: `${crop.w}px`, height: '14px' });
  }
  const mount = async (name) => {
    const host = el('div', 'x-part', inner);
    const { root } = await lifts.part(host, name);
    if (!root) throw new Error(`LIFT_SURFACE: ${name} fell back to its image`);
    backdrop(host, root.querySelector('[data-lift-root]'));
    return { host, root };
  };
  const base = await mount(shot.start);
  const over = await mount(shot.end);
  inner.style.isolation = 'isolate';
  over.host.style.mixBlendMode = 'plus-lighter'; // a dissolve of two opaque states stays opaque
  // A DOM node's or Range's box in the end lift's CSS px, the frame parts.json boxes are in. Measured now, before the
  // first seek sets any camera or card transform; k undoes a page scaled as a whole.
  const liftRoot = over.root.querySelector('[data-lift-root]');
  const liftBox = (n) => {
    const o = liftRoot.getBoundingClientRect(), k = o.width / parts[shot.end].size.w, r = n.getBoundingClientRect();
    return { x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k };
  };
  // The pad a hole takes on each side of a named region: never past half the gap to a neighbouring part or line of text,
  // so chips 1 px apart each keep their own hole. A raw box or the whole lift keeps
  // its whole pad. Returns { b: the region's box, l, t, r, d }; a hole is b grown by those (x - l, w + (l + r)).
  const near = [...Object.values(parts[shot.end].parts).map((q) => q.box), ...textLines(liftRoot).map(liftBox)]; // before a roll splits a value
  const holeOf = (r, p) => {
    const b = box(r);
    if (!r || (typeof r === 'object' && !isText(r))) return { b, l: p, t: p, r: p, d: p };
    return { b, ...clampPad(b, p, isText(r) ? [...near, ...besides(region(over.root, r)).map(liftBox)] : near) };
  };
  const grown = ({ b, l, t, r, d }) => ({ x: b.x - l, y: b.y - t, w: b.w + (l + r), h: b.h + (t + d) });

  // The focus veil: dims (and optionally blurs, Fo.blur in screen px) the card outside the focus box, as four panes
  // round the hole (a backdrop-filter ignores a clip-path's hole), inside the card so it tilts with it. Fo.cut fades
  // the card itself outside the hole instead, so the focus box floats over the background. Fo.lead: the veil reaches
  // full strength at that share of the camera move (context darkens before the target lands, Disney staging).
  const F = box(L.focus.region);
  const FH = holeOf(L.focus.region, Fo.pad ?? 4);
  const hole = { x: F.x - crop.x - FH.l, y: F.y - crop.y - FH.t, w: F.w + (FH.l + FH.r), h: F.h + (FH.t + FH.d) };
  // The blur has its own panes, cut to the card and under the dim ones. A backdrop-filter that reaches past the card
  // reads pixels the card never draws, and what it reads there depends on the captures before, so two renders could
  // differ. The dim panes keep the overhang, so the card's clip stays their only edge.
  const OV = 80; // the dim panes overhang the card, which clips them
  const veil = (Fo.dim || Fo.blur) && !L.lights && !L.moves ? [ // lights and moves bring their own dimming
    { x: -OV, y: -OV, w: crop.w + 2 * OV, h: hole.y + OV },
    { x: -OV, y: hole.y + hole.h, w: crop.w + 2 * OV, h: crop.h - hole.y - hole.h + OV },
    { x: -OV, y: hole.y, w: hole.x + OV, h: hole.h },
    { x: hole.x + hole.w, y: hole.y, w: crop.w - hole.x - hole.w + OV, h: hole.h },
  ] : [];
  const pane = (b) => {
    const n = el('div', 'x-veil', card);
    Object.assign(n.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${Math.max(0, b.w)}px`, height: `${Math.max(0, b.h)}px` });
    return n;
  };
  const inCard = (b) => { const x = Math.max(0, b.x), y = Math.max(0, b.y); return { x, y, w: Math.min(crop.w, b.x + b.w) - x, h: Math.min(crop.h, b.y + b.h) - y }; };
  const blurs = Fo.blur ? veil.map((b) => pane(inCard(b))) : [];
  const panes = veil.map(pane);
  const setCut = (a) => { // outside the hole at alpha 1 - a, the hole at 1: two mask layers, added
    if (!(a > 0)) { card.style.maskImage = 'none'; return; }
    const g = (x) => `linear-gradient(rgba(0,0,0,${x}), rgba(0,0,0,${x}))`;
    Object.assign(card.style, { maskImage: `${g(1 - a)}, ${g(a)}`, maskSize: `${crop.w}px ${crop.h}px, ${hole.w}px ${hole.h}px`,
      maskPosition: `0px 0px, ${hole.x}px ${hole.y}px`, maskRepeat: 'no-repeat', maskComposite: 'add' });
  };

  // The reveal: change a UI state on a single frame. A crossfade or a moving edge would show a number
  // that neither state holds. pop: the value scales up on a spring. rack: the value racks into
  // focus. roll: the value's digits roll from shot.roll.from (R.spins 0: each digit only its own distance; R.stagger
  // s per column). The skeleton crossfades out over R.fadeIn of the reveal.
  // The boxes a changed region covers: the part's in the end lift, and in the start lift when it is larger or elsewhere
  // there, so nothing of the old state is left beside the new one.
  const changed = (reg) => {
    const pad = (b) => ({ x: b.x - 2, y: b.y - 2, w: b.w + 4, h: b.h + 4 });
    const b = box(reg), was = typeof reg === 'string' ? parts[shot.start].parts[reg]?.box : null;
    const inside = !was || (was.x >= b.x && was.y >= b.y && was.x + was.w <= b.x + b.w && was.y + was.h <= b.y + b.h);
    return (inside ? [b] : [b, was]).map(pad);
  };
  const rowBoxes = changed(L.reveal?.region || shot.regions?.row);
  let valueNode = null, roll = null;
  if (['pop', 'roll', 'rack'].includes(R.type)) {
    valueNode = region(over.root, shot.regions.value);
    if (getComputedStyle(valueNode).display === 'inline') valueNode.style.display = 'inline-block';
    valueNode.style.transformOrigin = '100% 60%';
    ownBox(valueNode);
    if (R.type === 'roll') {
      roll = rollDigits(valueNode, shot.roll.from, shot.roll.to);
      if (R.spins === 0) roll.cols.forEach((c) => { c.n -= 10; });
    }
  }
  // L.swaps [{ region, at, dur }]: more of the end state, each switching on its own beat (a second change in the
  // same shot, after the reveal: a status that flips once the bar has filled)
  const swaps = (L.swaps || []).flatMap((sw) => changed(sw.region).map((b) => ({ ...sw, box: b })));
  const transfers = (L.swaps || []).filter((sw) => sw.from).map((sw) => transfer(inner, base.root, over.root, parts[shot.start].parts[sw.from].box, box(sw.region), sw, shot.start === shot.end));
  const swapMasks = (frameT) => swaps.map((sw) => ({ box: sw.box, a: sw.from ? Number(frameT + 1e-6 >= sw.at + sw.dur) : switched(sw, frameT) }));
  const type = L.typing && (() => {
    const { part, text, at, dur } = L.typing;
    const field = region(base.root, part);
    const input = field.matches('input, textarea');
    let node = field;
    if (!input) {
      const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
      for (let child; (child = walker.nextNode());) if (child.data.trim()) node = child;
      if (node === field) node = (field.querySelector('p') || field).appendChild(document.createTextNode(''));
    }
    const key = input ? 'value' : 'data', initial = node[key];
    const letters = Array.from(new Intl.Segmenter().segment(text), c => c.segment);
    return (t, revealed) => {
      const n = revealed ? 0 : Math.floor(clamp01((t - at) / dur) * letters.length);
      const value = initial + letters.slice(0, n).join('');
      if (node[key] !== value) node[key] = value;
    };
  })();
  const setReveal = (t, S, frameT) => {
    transfers.forEach((move) => move(frameT));
    const tr = tracks.reveal, p = tr.p(t);
    // R.preshow: the end state shows from the start, at its from-value (a roll waits on shot.roll.from), so a value
    // the scene arrives with can count up in place instead of swapping in
    const swap = R.type === 'wipe' || R.type === 'dissolve';
    const a = R.preshow && R.type !== 'wipe' ? 1 : swap ? switched(tr, frameT) : clamp01(p / (R.fadeIn ?? 0.15));
    type?.(frameT, a > 0);
    const masks = [...rowBoxes.map((b) => ({ box: b, a })), ...swapMasks(frameT)];
    setMask(over.host, masks);
    setMask(base.host, masks, true);
    if (R.type === 'pop') {
      valueNode.style.transform = `scale(${lerp(R.from ?? 0.6, 1, p)})`;
      valueNode.style.opacity = String(clamp01(p / 0.3));
    } else if (R.type === 'rack') {
      valueNode.style.filter = p < 1 ? `blur(${((R.blur ?? 14) * (1 - clamp01(p))) / S}px)` : 'none';
      valueNode.style.transform = `scale(${lerp(R.from ?? 1.06, 1, p)})`;
      valueNode.style.opacity = String(clamp01(p * 1.6));
    } else if (R.type === 'roll') {
      const m = roll.cols.length, st = R.stagger ?? 0, span = Math.max(0.05, tr.dur - st * (m - 1));
      roll.cols.forEach((c, j) => {
        const lt = clamp01((t - tr.at - j * st) / span);
        const u = Math.min(1.12, Math.max(0, tr.p(tr.at + lt * tr.dur)));
        c.strip.style.transform = `translateY(${-(c.d0 + c.n * u) * roll.step}px)`;
      });
    }
  };

  // L.lights: the card dims, and holes in the dimming light up the parts each beat names:
  // { dim, pad, radius, ease, level: [[at, dur, to], ...], holes: [{ region, on: [at, dur], off: [at, dur] }] }.
  // Inside the card, so it turns with it: any number of holes, each eased on (and off, if told), so a list can light up
  // item by item and stay lit. level is the dimming's own strength (sine between keys, 0 to start).
  // Drawn as one black layer under nested CSS masks, one per hole (nested masks multiply). A hole's mask is a data: SVG
  // that cuts its rounded rect, under a solid layer of alpha 1 - lit (mask-composite add): 1 - lit * hole, per pixel,
  // the same as one SVG <mask> with a black rect per hole. No same-document url(#id): render.mjs decodes every url() a
  // computed mask-image names as an image, and a fragment of the page is none.
  const LT = L.lights;
  const lit = []; // the highlights: lights holes, the cursor's target, the dive's (window.__film.highlights)
  let lightsAt = () => 0, setLights = () => {}, holes = [], lights = null;
  if (LT) {
    const OVL = 80, W = crop.w + 2 * OVL, H = crop.h + 2 * OVL;
    const layer = (parent) => {
      const n = el('div', 'x-lights', parent);
      Object.assign(n.style, { position: 'absolute', left: '0', top: '0', width: `${W}px`, height: `${H}px`, pointerEvents: 'none' });
      return n;
    };
    lights = layer(card);
    Object.assign(lights.style, { left: `${-OVL}px`, top: `${-OVL}px` });
    const lpad = LT.pad ?? 6, hE = ease(LT.ease || 'bezier(0.2,0,0,1)');
    let host = lights;
    holes = (LT.holes || []).map((h, i) => {
      const c = holeOf(h.region, lpad), b = c.b;
      lit.push({ kind: 'hole', region: h.region, box: b, hole: grown(c), at: h.on[0] + h.on[1] });
      const r = { x: b.x - crop.x - c.l + OVL, y: b.y - crop.y - c.t + OVL, width: b.w + (c.l + c.r), height: b.h + (c.t + c.d) };
      const cut = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">`
        + `<rect width="${W}" height="${H}" fill="#fff"/><rect x="${r.x}" y="${r.y}" width="${r.width}" height="${r.height}" rx="${LT.radius ?? 8}" fill="#000"/></mask>`
        + `<rect width="${W}" height="${H}" mask="url(#m)"/></svg>`;
      host = layer(host);
      Object.assign(host.style, { maskImage: `linear-gradient(rgba(0,0,0,var(--off)), rgba(0,0,0,var(--off))), url("data:image/svg+xml,${encodeURIComponent(cut)}")`,
        maskSize: '100% 100%', maskRepeat: 'no-repeat' });
      host.style.setProperty('--off', '1');
      return { ...h, n: i + 1, hole: grown(c), r, node: host, p: 0 };
    });
    const dimR = layer(host);
    Object.assign(dimR.style, { background: '#000', opacity: '0' });
    const prog = (sp, t) => sp ? (sp[1] ? hE(clamp01((t - sp[0]) / sp[1])) : Number(t >= sp[0])) : 0;
    lightsAt = (t) => {
      let v = 0;
      for (const [a, d, to] of LT.level || []) { if (t < a) break; v = d ? lerp(v, to, sine(clamp01((t - a) / d))) : to; }
      return v;
    };
    setLights = (t) => {
      const v = lightsAt(t);
      lights.style.display = v > 0.001 ? 'block' : 'none';
      dimR.style.opacity = String((LT.dim ?? 0.7) * v);
      for (const h of holes) { h.p = clamp01(prog(h.on, t) * (1 - prog(h.off, t))); h.node.style.setProperty('--off', String(1 - h.p)); }
    };
  }

  // Camera: establishing frame E, focus frame F, about the focus point; u = focus - unfocus (overshoots allowed).
  const E = fit(box(L.establish.region), L.establish.box, L.establish.fit);
  const Fc = fit(box(L.focus.region), L.focus.box, L.focus.fit);
  const fp = centre(box(L.focus.region));
  const P0 = { x: E.c.x + E.S * (fp.x - E.a.x), y: E.c.y + E.S * (fp.y - E.a.y) };
  const P1 = { x: Fc.c.x + Fc.S * (fp.x - Fc.a.x), y: Fc.c.y + Fc.S * (fp.y - Fc.a.y) };
  // L.focus.creep: a slow push through the hold (log scale, sine in and out) that the pull-out takes back, so a hold
  // breathes without drifting; M.cameraArc: the screen path bows by that many px, one way in and the other way out.
  const creep = L.focus.creep || 0, arc = M.cameraArc || 0;
  const c0 = tracks.focus.at + tracks.focus.dur, c1 = tracks.unfocus.none ? T : tracks.unfocus.at;
  const dx = P1.x - P0.x, dy = P1.y - P0.y, dl = Math.hypot(dx, dy) || 1;
  const toScreen = (c, b) => ({ x: c.x + c.S * (b.x - fp.x), y: c.y + c.S * (b.y - fp.y), w: c.S * b.w, h: c.S * b.h });
  // Camera transitions (L.entrance / L.exit), done by the camera so the veil, marks and pointer ride along:
  //   dive    the camera accelerates into L.diveTo (a region) by L.diveZoom; fade as the target fills the frame
  //   emerge  the continuation: the next shot starts far (L.emergeFrom) and decelerates in about L.emergeAt (screen px)
  //   whip    the frame pans L.whipDist px (in: from the right, out: to the left), blurred along the travel
  const enterK = L.entrance || 'rise', exitK = L.exit || enterK;
  // the boxes seek reads, resolved once here: a { part, text } is measured only while no transform is set
  const diveBox = exitK === 'dive' ? box(L.diveTo) : null;
  if (diveBox) lit.push({ kind: 'dive', region: L.diveTo, box: diveBox, at: tracks.uiOut.none ? T / 2 : tracks.uiOut.at });
  const pivot = (c, m, [qx, qy]) => ({ ...c, S: c.S * m, x: qx + m * (c.x - qx), y: qy + m * (c.y - qy) });
  // L.moves: camera keys, for a shot that reads several parts in turn, one per beat. The camera starts on the
  // establishing frame; each move { at, dur, ease, to: { region, box, fit }, tilt, creep, scrim } eases to its own
  // frame: the target's centre glides straight to its place while the scale moves in log space (the focus move's own
  // law). tilt: the card's pose at that key, reached on L.tiltEase, L.tiltLag behind the camera. creep: the hold on
  // that key breathes closer (log scale, sine in and out) until the next move takes it back. scrim: the caption scrim's
  // strength at that key (kept from the key before when unset). The opening hold's creep and scrim are
  // L.establish.creep and .scrim. A shot with moves has no focus or unfocus tracks.
  const MV = L.moves || null;
  const keys = MV ? [{ F: E, a: centre(box(L.establish.region)), tilt: L.tilt || [0, 0, 0], creep: L.establish.creep || 0, scrim: L.establish.scrim }] : [];
  if (MV) MV.forEach((m) => { const R0 = box(m.to.region); keys.push({ F: fit(R0, m.to.box, m.to.fit), a: centre(R0), tilt: m.tilt || keys.at(-1).tilt, creep: m.creep || 0, scrim: m.scrim ?? keys.at(-1).scrim }); });
  const keyScrim = keys.some((k) => k.scrim !== undefined);
  const keyAt = (t, f) => { // [the move under way (or next), its progress]
    for (let i = 0; i < mvTracks.length; i += 1) {
      const tr = mvTracks[i];
      if (t < tr.at + tr.dur) return [i, t <= tr.at ? 0 : f ? f(i, t) : tr.p(t)];
    }
    return [mvTracks.length - 1, 1];
  };
  const camMoves = (t) => {
    if (!mvTracks.length) return { S: E.S, x: P0.x, y: P0.y, scrim: keys[0].scrim ?? 0 }; // moves: [] holds the establishing frame (the lights do the work)
    const [i, p] = keyAt(t), k0 = keys[i], k1 = keys[i + 1], q = k1.a;
    const S = Math.exp(lerp(Math.log(k0.F.S), Math.log(k1.F.S), p));
    const x = lerp(k0.F.c.x + k0.F.S * (q.x - k0.F.a.x), k1.F.c.x, p), y = lerp(k0.F.c.y + k0.F.S * (q.y - k0.F.a.y), k1.F.c.y, p);
    let c = { S, x: x + S * (fp.x - q.x), y: y + S * (fp.y - q.y), scrim: lerp(k0.scrim ?? 0, k1.scrim ?? 0, p) };
    keys.forEach((k, j) => { // each key's creep, about where its target sits on screen
      if (!k.creep) return;
      const a = j ? mvTracks[j - 1].at + mvTracks[j - 1].dur : 0, nx = mvTracks[j], b = nx ? nx.at : T;
      if (t <= a) return;
      const ln = k.creep * sine(clamp01((t - a) / Math.max(0.1, b - a))) * (nx ? 1 - clamp01((t - nx.at) / nx.dur) : 1);
      if (ln) c = pivot(c, Math.exp(ln), [k.F.c.x, k.F.c.y]);
    });
    return c;
  };
  // Project the actual point on the card before applying the camera. The cursor and a dive must share that
  // point even on a tilted, offset card. Reuse the CSS transform without forcing layout during a seek.
  const origin = { x: crop.x + crop.w / 2, y: crop.y + crop.h * (L.origin === 'bottom' ? 1 : 0.5) };
  const targetAt = (c, matrix, b, tx = 0.5, ty = 0.5) => {
    const p = matrix.transformPoint({ x: b.x + b.w * tx - origin.x, y: b.y + b.h * ty - origin.y });
    return [c.x + c.S * (origin.x + p.x / p.w - fp.x), c.y + c.S * (origin.y + p.y / p.w - fp.y)];
  };
  const camAt = (t, matrix) => {
    let c;
    if (MV) c = { ...camMoves(t), u: lightsAt(t) };
    else {
      const back = tracks.unfocus.p(t);
      const u = tracks.focus.p(t) - back;
      let lnS = lerp(Math.log(E.S), Math.log(Fc.S), u);
      if (creep && t > c0) lnS += creep * sine(clamp01((t - c0) / Math.max(0.1, c1 - c0))) * (1 - clamp01(back));
      const bow = arc * Math.sin(Math.PI * clamp01(u)) * (back > 0 ? -1 : 1);
      c = { u, S: Math.exp(lnS), x: lerp(P0.x, P1.x, u) - (dy / dl) * bow, y: lerp(P0.y, P1.y, u) + (dx / dl) * bow };
    }
    const pin = tracks.uiIn.none ? 1 : tracks.uiIn.p(t), pout = tracks.uiOut.none ? 0 : tracks.uiOut.p(t);
    if (enterK === 'emerge') c = pivot(c, Math.exp(lerp(Math.log(L.emergeFrom ?? 0.3), 0, Math.min(1.2, pin))), L.emergeAt ?? [960, 540]);
    if (enterK === 'whip') c = { ...c, x: c.x + (L.whipDist ?? 2400) * (1 - pin) };
    if (exitK === 'dive' && pout > 0) {
      c = pivot(c, Math.exp(Math.log(L.diveZoom ?? 8) * clamp01(pout)), targetAt(c, matrix, diveBox));
    }
    if (exitK === 'whip') c = { ...c, x: c.x - (L.whipDist ?? 2400) * pout };
    return c;
  };

  // The card's own pose: entrance and exit; tilt that settles toward L.tiltFocus as the card becomes the subject, on
  // its own lagged track (L.tiltLag s, L.tiltEase, a spring settles past it); a drop that bounces off the floor
  // (L.bounce: the spring's overshoot reflects into decaying hops); squash on each impact (L.squash), stretch with
  // speed (L.stretch); a hop exit that crouches first (its anticipation squashes instead of moving down).
  const tilt0 = L.tilt || [0, 0, 0], tilt1 = L.tiltFocus || [0, 0, 0];
  const tiltEase = ease(L.tiltEase || M.camera);
  const tiltMoves = (t) => { // the keys' tilts, a lag behind the camera, on the tilt's own ease
    if (!mvTracks.length) return keys[0].tilt;
    const [i, p] = keyAt(t - (L.tiltLag || 0), (j, x) => tiltEase(clamp01((x - mvTracks[j].at) / mvTracks[j].dur)));
    return keys[i].tilt.map((a, j) => lerp(a, keys[i + 1].tilt[j], p));
  };
  const settleAt = (t) => {
    if (L.tiltSettle === false) return 0;
    const a = tracks.focus, b = tracks.unfocus;
    if (L.tiltLag === undefined && !L.tiltEase) return clamp01(a.p(t) - b.p(t));
    const s1 = a.none ? 0 : tiltEase(clamp01((t - a.at - (L.tiltLag || 0)) / a.dur));
    const s2 = b.none ? 0 : tiltEase(clamp01((t - b.at) / b.dur));
    return s1 - s2;
  };
  const enter = L.entrance || 'rise', exitKind = L.exit || enter;
  const pinAt = (t) => { const p = tracks.uiIn.none ? 1 : tracks.uiIn.p(t); return L.bounce && p > 1 ? 2 - p : p; };
  // impacts: where the (reflected) entrance meets the floor, with the speed it arrives at
  const impacts = [];
  if (L.squash && !tracks.uiIn.none) {
    const { at, dur } = tracks.uiIn, h = 1 / 240;
    let vmax = 1e-6;
    for (let t = at; t < at + dur; t += h) vmax = Math.max(vmax, Math.abs(pinAt(t + h) - pinAt(t)) / h);
    for (let t = at + h; t < at + dur; t += h) {
      const [a, b, c] = [pinAt(t - h), pinAt(t), pinAt(t + h)];
      if (b >= a && b >= c && b > 0.97) impacts.push({ t, k: Math.abs(b - a) / h / vmax });
    }
  }
  const squashAt = (t) => impacts.reduce((sum, i) => sum + (t >= i.t ? i.k * Math.exp(-(t - i.t) / 0.07) : 0), 0);
  const cardPose = (t) => {
    const pin = pinAt(t), pout = tracks.uiOut.p(t);
    const settle = settleAt(t);
    let ty = 0, tx = 0, s = 1, ry = 0, op = 1, sy = 1, sx = 1;
    const d = L.travel ?? 300;
    const fade = L.enterFade === false ? () => 1 : (k) => clamp01(pin / k);
    if (enter === 'rise') { ty += (1 - pin) * d; op *= fade(0.25); }
    if (enter === 'drop') { ty -= (1 - pin) * d; op *= fade(0.15); }
    if (enter === 'depth') { s *= lerp(L.depthFrom ?? 0.84, 1, pin); ry += (1 - pin) * (L.depthTurn ?? -12); op *= clamp01(pin / 0.35); tx += (1 - pin) * (L.depthShift ?? 0); }
    if (exitKind === 'hop') {
      if (pout < 0) sy *= 1 + pout * (L.crouch ?? 0.6); // the crouch before the jump
      else { ty -= pout * (L.exitTravel ?? d); op *= 1 - clamp01((pout - 0.55) / 0.45); }
    }
    if (exitKind === 'rise') { ty -= pout * (L.exitTravel ?? d); op *= 1 - clamp01((pout - 0.55) / 0.45); }
    if (exitKind === 'drop') { ty += pout * (L.exitTravel ?? d); op *= 1 - clamp01((pout - 0.55) / 0.45); }
    if (exitKind === 'depth') { s *= lerp(1, L.depthTo ?? 0.88, clamp01(pout)); ry += pout * (L.depthTurnOut ?? 8); op *= 1 - clamp01((pout - 0.25) / 0.75); tx -= pout * (L.depthShift ?? 0); }
    // A bright button can fill the stage in a single frame. Ease out its exposure
    // as it grows, keeping the zoom and incoming shot on the same path.
    if (exitKind === 'dive') op *= 1 - sine(clamp01((pout - 0.08) / 0.72));
    if (L.squash) { const q = Math.min(0.25, L.squash * squashAt(t)); sy *= 1 - q; sx *= 1 + q * 0.6; }
    if (L.stretch) {
      const v = Math.abs(pinAt(t + 0.02) - pinAt(t - 0.02)) / 0.04 + Math.abs(tracks.uiOut.p(t + 0.02) - tracks.uiOut.p(t - 0.02)) / 0.04;
      const k = Math.min(1, v / 4) * L.stretch; sy *= 1 + k; sx /= 1 + k * 0.5;
    }
    const [rx, ryT, rz] = MV ? tiltMoves(t) : tilt0.map((a, i) => lerp(a, tilt1[i], settle));
    return { tx, ty, s, sx, sy, op, rx, ry: ryT + ry, rz, persp: L.perspective ?? 1400 };
  };
  const poseCss = (p) => `perspective(${p.persp}px) translate(${p.tx}px, ${p.ty}px) scale(${p.s * p.sx}, ${p.s * p.sy}) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg)`;

  // Brackets: four accent corners that lock onto the focus box in screen space.
  const marks = L.marks ? el('div', 'x-layer x-marks', stage) : null;
  const corners = marks ? [0, 1, 2, 3].map(() => el('div', 'x-corner', marks)) : [];
  const setMarks = (t, c) => {
    if (!marks) return;
    const pin = tracks.marks.p(t), pout = tracks.marksOut.p(t);
    const vis = clamp01(pin / 0.4) * (1 - clamp01(pout));
    marks.style.display = vis > 0 ? 'block' : 'none';
    if (!(vis > 0)) return;
    const b = toScreen(c, F), mpad = L.marks.pad ?? 18;
    const grow = lerp(L.marks.from ?? 1.35, 1, pin) * lerp(1, 1.08, clamp01(pout));
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, hw = (b.w / 2 + mpad) * grow, hh = (b.h / 2 + mpad) * grow;
    const arm = L.marks.arm ?? 34, th = L.marks.width ?? 4;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      Object.assign(corners[i].style, { left: `${cx + sx * hw - (sx > 0 ? arm : 0)}px`, top: `${cy + sy * hh - (sy > 0 ? arm : 0)}px`, width: `${arm}px`, height: `${arm}px`,
        borderLeft: sx < 0 ? `${th}px solid` : 'none', borderRight: sx > 0 ? `${th}px solid` : 'none',
        borderTop: sy < 0 ? `${th}px solid` : 'none', borderBottom: sy > 0 ? `${th}px solid` : 'none', opacity: String(vis) });
    });
  };

  // Burst: short accent ticks fly out from the focus box at the reveal's impact and are gone in L.burst.dur.
  const burst = L.burst ? el('div', 'x-layer x-marks', stage) : null;
  const ticks = burst ? (() => {
    const out = [];
    const { top = 3, side = 1 } = L.burst;
    for (let i = 0; i < top; i += 1) { const f = (i + 1) / (top + 1); out.push([f, 0, 0, -1], [f, 1, 0, 1]); }
    for (let i = 0; i < side; i += 1) { const f = (i + 1) / (side + 1); out.push([0, f, -1, 0], [1, f, 1, 0]); }
    return out.map((d) => ({ d, n: el('div', 'x-tick', burst) }));
  })() : [];
  const setBurst = (t, c) => {
    if (!burst) return;
    const { delay = 0.04, dur = 0.34, len = 34, width = 5, gap = 22, travel = 56 } = L.burst;
    const q = (t - (L.burst.at ?? tracks.reveal.at + delay)) / dur; // L.burst.at: its own beat (a shot with no reveal)
    burst.style.display = q > 0 && q < 1 ? 'block' : 'none';
    if (!(q > 0 && q < 1)) return;
    const e = ease('expoOut')(q), b = toScreen(c, F);
    for (const { d: [fx, fy, nx, ny], n } of ticks) {
      const x = b.x + fx * b.w + nx * (gap + travel * e), y = b.y + fy * b.h + ny * (gap + travel * e);
      const l = len * (1 - 0.7 * e), horiz = nx !== 0;
      Object.assign(n.style, { left: `${horiz ? x - (nx < 0 ? l : 0) : x - width / 2}px`, top: `${horiz ? y - width / 2 : y - (ny < 0 ? l : 0)}px`,
        width: `${horiz ? l : width}px`, height: `${horiz ? width : l}px`, opacity: String(1 - clamp01((q - 0.45) / 0.55)) });
    }
  };

  // The pointer (L.pointer): the desktop arrow and click ring (world.mjs pointer). It glides on an arc from
  // `from` (screen px) to a region of the lift that it follows through camera moves, dips and rings on `click`, presses
  // the part `press` (motion.mjs PRESS), then leaves toward `leaveTo`.
  const Pp = L.pointer;
  const ptBox = Pp && pointerBox(K, parts[shot.start].parts[Pp.to]?.box, box(Pp.to));
  if (Pp) lit.push({ kind: 'cursor', region: Pp.to, box: ptBox, at: Pp.click ?? Pp.glide[0] + Pp.glide[1] });
  const ptr = Pp ? pointer(stage, ARROW_PX) : null;
  const pressed = Pp?.press ? [base.root, over.root].map((r) => region(r, Pp.press)) : [];
  pressed.forEach((n) => { if (getComputedStyle(n).display === 'inline') n.style.display = 'inline-block'; n.style.transformOrigin = '50% 50%'; ownBox(n); });
  const glide = ease(Pp?.ease || 'ae(40,80)'), leave = ease('expoIn');
  const setPointer = (t, c, matrix) => {
    if (!ptr) return;
    const tg = targetAt(c, matrix, ptBox, Pp.tx, Pp.ty);
    const [g0, gd] = Pp.glide, e = glide(clamp01((t - g0) / gd));
    const ddx = tg[0] - Pp.from[0], ddy = tg[1] - Pp.from[1], dd = Math.hypot(ddx, ddy) || 1, bow = (Pp.arc ?? 70) * Math.sin(Math.PI * e);
    let x = lerp(Pp.from[0], tg[0], e) - (ddy / dd) * bow, y = lerp(Pp.from[1], tg[1], e) + (ddx / dd) * bow;
    if (Pp.leave && t > Pp.leave[0]) { const v = leave(clamp01((t - Pp.leave[0]) / Pp.leave[1])); x = lerp(x, Pp.leaveTo[0], v); y = lerp(y, Pp.leaveTo[1], v); }
    const alpha = t < g0 ? 0 : clamp01((t - g0) / 0.12) * (Pp.fadeOut ? 1 - clamp01((t - Pp.fadeOut[0]) / Pp.fadeOut[1]) : 1);
    const f = (t - (Pp.click ?? -99)) * 30;
    ptr.set({ x, y, alpha, ...clickAt(f, tg) });
    const sc = f < 0 ? 1 : table(PRESS, f);
    pressed.forEach((n) => { n.style.transform = sc === 1 ? '' : `scale(${sc})`; });
  };
  // The chart draws on in its own colours, with no added edge or trail that could read as data.
  // The cover is the colour the app paints under that region.
  const Dw = L.draw;
  const drawBox = Dw ? box(Dw.region) : null;
  const cover = Dw ? el('div', 'x-cover', card) : null;
  const drawE = ease(Dw?.ease || 'ae(25,55)');
  const surfaceOf = (reg) => {
    // A box can sit inside a tinted panel. Start at its smallest named container in the original screen.
    const b = box(reg);
    let part = typeof reg === 'string' ? reg : reg?.part;
    if (!Object.hasOwn(parts[shot.start].parts, part)) {
      let area = Infinity;
      for (const [name, { box: r }] of Object.entries(parts[shot.start].parts)) {
        if (r.w * r.h >= area || r.x > b.x || r.y > b.y || r.x + r.w < b.x + b.w || r.y + r.h < b.y + b.h) continue;
        part = name;
        area = r.w * r.h;
      }
    }
    const node = part && Object.hasOwn(parts[shot.start].parts, part) ? region(base.root, part) : base.root.querySelector('[data-lift-root]');
    let rgb = [0, 0, 0], remaining = 1;
    for (let n = node; n && remaining > 0; n = n.parentElement || n.getRootNode().host) {
      const c = rgba(getComputedStyle(n).backgroundColor);
      rgb = rgb.map((x, i) => x + remaining * c[3] * c[i]);
      remaining *= 1 - c[3];
    }
    return 'rgb(' + rgb.map(x => Math.round(x + remaining * 17)).join(',') + ')';
  };
  if (cover) cover.style.background = surfaceOf(Dw.region);
  // Covers (L.covers [{region, until, fade}]): a region waits under the app's surface colour and dissolves in at `until`
  // (a figure that would contradict a value still counting up, for example).
  const covers = (L.covers || []).map((cv) => {
    const n = el('div', 'x-cover', card), b = box(cv.region);
    Object.assign(n.style, { left: `${b.x - crop.x - 1}px`, top: `${b.y - crop.y - 1}px`, width: `${b.w + 2}px`, height: `${b.h + 2}px`, background: surfaceOf(cv.region) });
    return { n, cv };
  });
  const setCovers = (t) => covers.forEach(({ n, cv }) => { n.style.opacity = String(1 - sine(clamp01((t - cv.until) / (cv.fade ?? 0.2)))); });
  const tint = L.tint && (() => {
    const b = box(L.tint.region), node = el('div', 'x-cover x-tint', card);
    const [r, g, blue] = rgba(L.tint.color ?? K.brand.accent);
    const rgb = [r, g, blue].join(',');
    Object.assign(node.style, { left: (b.x - crop.x) + 'px', top: (b.y - crop.y) + 'px',
      width: b.w + 'px', height: b.h + 'px', background: 'rgba(' + rgb + ',0.14)',
      boxShadow: 'inset 2px 0 rgb(' + rgb + ')', borderRadius: '2px' });
    return t => { node.style.opacity = String(sine(clamp01((t - L.tint.at) / 0.16))); };
  })();
  const setDraw = (t) => {
    if (!cover) return;
    const R2 = drawBox, p = drawE(clamp01((t - Dw.at) / Dw.dur));
    const x = R2.x - crop.x + R2.w * p;
    Object.assign(cover.style, { display: p < 1 ? 'block' : 'none', left: `${x}px`, top: `${R2.y - crop.y - 2}px`, width: `${R2.w * (1 - p) + 2}px`, height: `${R2.h + 4}px` });
  };
  // The whip's blur: one SVG Gaussian along x, its width from the camera's speed (a 180 degree shutter at 30 fps).
  const svgNS = 'http://www.w3.org/2000/svg';
  const whipF = enterK === 'whip' || exitK === 'whip' ? (() => {
    const svg = el('svg', 'x-defs', stage, true), f = document.createElementNS(svgNS, 'filter'), g = document.createElementNS(svgNS, 'feGaussianBlur');
    f.id = `x-whip-${id}`; for (const [k, v] of [['x', '-20%'], ['y', '-5%'], ['width', '140%'], ['height', '110%']]) f.setAttribute(k, v);
    f.append(g); svg.append(f); return g;
  })() : null;

  // The scrim: a screen-space darkening behind the caption band while the camera is in (no plates: the UI's exposure
  // drops under the words instead). Its solid band reaches just past the caption, from its position and size.
  const scrim = L.scrim ? el('div', 'x-layer x-scrim', stage) : null;
  if (scrim) {
    const hs = K.type.headline?.size ?? 80, hy = L.text?.headline?.[1] ?? 160, top = Math.round(hy + 0.7 * hs);
    const k = 'rgba(0, 0, 0, 0.92)', z = 'rgba(0, 0, 0, 0)';
    scrim.style.background = `linear-gradient(to bottom, ${k} 0, ${k} ${top}px, ${z} ${top + 180}px)`;
  }

  const graphic = shot.graphic && graphicLayer(stage, shot.graphic, T);
  const twos = M.twos ? (t) => Math.floor(t * 15 + 1e-6) / 15 : (t) => t;
  const lag = L.shadowLag ?? 0;
  const seek = (t, frameT, caption) => {
    const tf = twos(t);
    graphic?.(tf);
    const pose = cardPose(tf), transform = poseCss(pose);
    const matrix = ptr || diveBox ? new DOMMatrix(transform) : null;
    const c = camAt(tf, matrix);
    camNode.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.S}) translate(${-fp.x}px, ${-fp.y}px)`;
    if (whipF) { // from the whip's own travel only: a zoom or a snap in the same shot is not smeared sideways
      const off = (x) => (enterK === 'whip' ? (L.whipDist ?? 2400) * (1 - (tracks.uiIn.none ? 1 : tracks.uiIn.p(x))) : 0) - (exitK === 'whip' ? (L.whipDist ?? 2400) * tracks.uiOut.p(x) : 0);
      const v = Math.abs(off(tf + 1 / 120) - off(tf - 1 / 120)) * 60; // px/s
      const sigma = Math.min(90, (v / 30) * 0.5 * 0.35);
      whipF.setAttribute('stdDeviation', `${sigma.toFixed(2)} 0`);
      world.style.filter = sigma > 0.5 ? `url(#x-whip-${id})` : 'none';
    }
    card.style.transform = transform;
    card.style.opacity = String(pose.op);
    if (L.depthBlur) { // the lens: the card racks into focus as it arrives from depth, and out as it leaves
      const pin = tracks.uiIn.none ? 1 : clamp01(tracks.uiIn.p(tf)), px = (L.depthBlur * ((1 - pin) + clamp01(tracks.uiOut.p(tf)))) / c.S;
      card.style.filter = px > 0.05 ? `blur(${px}px)` : 'none';
    }
    if (shadow) { const ps = cardPose(Math.max(0, tf - lag)); shadow.style.transform = poseCss(ps); shadow.style.opacity = String(ps.op * (L.shadowAlpha ?? 1)); }
    if (contact) { // the contact shadow on the floor: full when the card rests on it, faint while it is in the air
      const lift = Math.min(1, Math.abs(pose.ty) / (L.travel ?? 300));
      contact.style.opacity = String((1 - lift) * pose.op * (L.floor.contact ?? 0.5));
      contact.style.transform = `scaleX(${lerp(1, 0.6, lift)})`;
    }
    const v = clamp01(c.u / (Fo.lead ?? 1));
    for (const n of panes) {
      n.style.background = `rgba(0, 0, 0, ${(Fo.dim || 0) * v})`;
      n.style.display = v > 0 ? 'block' : 'none';
    }
    for (const n of blurs) {
      n.style.backdropFilter = v > 0 ? `blur(${(Fo.blur * v) / c.S}px)` : 'none';
      n.style.display = v > 0 ? 'block' : 'none';
    }
    if (Fo.cut && !LT && !MV) setCut(Fo.cut * v);
    if (floor) floor.style.opacity = String(1 - v); // the floor belongs to the wide shot: the veil takes it with the context
    // the scrim: the keys' own strength (moves), else it follows the lights' dimming, else the camera's push
    if (scrim) {
      const exposure = keyScrim ? c.scrim : LT ? lightsAt(tf) : clamp01(c.u / (L.scrimLead ?? Fo.lead ?? 1));
      scrim.style.opacity = String(Math.max(exposure, caption) * L.scrim);
    }
    setLights(tf);
    setReveal(tf, c.S, twos(frameT));
    setDraw(tf);
    setCovers(tf);
    tint?.(tf);
    setPointer(tf, c, matrix);
    setMarks(tf, c);
    setBurst(tf, c);
    return { S: c.S, x: c.x, y: c.y, S0: E.S, x0: P0.x, y0: P0.y };
  };

  const project = (t, part) => {
    const matrix = new DOMMatrix(poseCss(cardPose(twos(t))));
    return targetAt(camAt(twos(t), matrix), matrix, box(part));
  };
  return { seek, base: base.root, project, highlights: lit };
}
