// Bookends: a film's title and its end card, scenes with no lift over the same world as the shots. film.json
// bookends = { title: { "style": "sunrise", ... }, end: { "style": "horizon", ... } }; the end card's words and logo
// come from brand.json (compose.mjs scenesOf hands them over as B.brand).
//   sunrise  the headline sits unlit, a horizon rises and its light climbs the letters, the key word stays in the
//            accent, the spark crests the rim like a small sun; then the rim sweeps up through the frame, carries the
//            title off the top and opens the first shot.
//   horizon  the horizon rises, the logo settles, the cursor clicks the button, the address types on.
// buildBookend() returns what compose.mjs buildScene() returns: seek(t), tracks, text, beats, and z(t) and window().
import { el, pointer, spark as sparkLayer } from '../world.mjs';
import { ARROW_PX, PRESS, clickAt, table } from '../motion.mjs';
import { clamp01, ease, lerp } from './ease.mjs';
import { FONT, accentAt, textBlock } from './text.mjs';
import { logo } from '../logo.mjs';
import { graphicLayer } from './graphic.mjs';
import { assemble } from './assemble.mjs';

const sine = ease('sineInOut');
const NONE = { p: () => 0, at: Infinity, dur: 0, none: true };
const tint = (share) => `color-mix(in srgb, var(--film-accent) ${share}%, transparent)`;
const DISC = 4065; // the horizon's radius
const WIDE = 1640; // no line of the film's own text runs wider than this

// The horizon: the limb of a huge black disc, its rim a bright accent line with a glow and an atmosphere of light over
// its apex. between(parent) adds a layer between the air and the disc. set(apex, alpha) puts the rim's top at apex.
function horizon(parent, between = () => {}) {
  const air = el('div', 'x-layer', parent);
  Object.assign(air.style, { width: '1400px', height: '900px', background: `radial-gradient(ellipse 50% 50% at 50% 100%, ${tint(32)}, ${tint(8)} 55%, transparent 100%)` });
  between();
  const disc = el('div', 'x-layer', parent);
  Object.assign(disc.style, { width: `${2 * DISC}px`, height: `${2 * DISC}px`, borderRadius: '50%', background: 'var(--film-canvas)',
    boxShadow: `0 0 0 3px var(--film-accent), 0 0 26px 6px ${tint(75)}, 0 0 120px 30px ${tint(30)}` });
  return (apex, alpha = 1) => {
    disc.style.transform = `translate(${960 - DISC}px, ${apex}px)`;
    air.style.transform = `translate(260px, ${apex - 860}px)`;
    air.style.opacity = String(alpha);
  };
}

// The spark's state for one moment: a scale on every layer (0 = gone), a flare on top, and the twinkle.
const sparkState = (x, y, t, s, flare = 0) => ({
  x, y, theta: 49.5 + 13.9 * t, core: s * (1 + 0.64 * flare), glow: s * (1 + 0.47 * flare), rays: s * (1 + 0.9 * flare), halo: s * (1 + 0.31 * flare),
  armA: 88 * (1 + 0.08 * Math.sin(2 * Math.PI * 1.3 * t)), armB: 88 * (1 + 0.08 * Math.sin(2 * Math.PI * 1.9 * t + 1.7)),
});
const bump = (t, a, p, b) => (t <= a || t >= b ? 0 : t < p ? sine((t - a) / (p - a)) : 1 - sine((t - p) / (b - p)));

export async function buildBookend(stage, K, kind, B, { track, T, lifts, first }) {
  const bk = el('div', 'x-layer x-bk', stage);
  Object.assign(bk.style, { width: '1920px', height: '1080px' });
  const dim = el('div', 'x-layer', bk);
  Object.assign(dim.style, { width: '1920px', height: '1080px', background: 'var(--film-canvas)' });
  const C = bookendClock(kind, B, K.motion, T, track);
  const build = kind !== 'title' ? endHorizon : B.style === 'assemble' ? assemble : titleSunrise;
  const sc = await build({ bk, dim, B, C, lifts, first });
  return { ...C, ...sc };
}

// ---- clocks --------------------------------------------------------------------------------------------------------
// The title's and the end card's clocks, pure (no page): their tracks, text and beats. The page draws with them and
// lint (through compose.mjs scheduleOf) judges the same numbers.
// The title's numbers: the rim's apex under the frame, at rest and gone (stage px), the headline's size and centre, how
// far the rise has gone when the last letter is lit, and the spark's height over the rim (born under it, at rest above).
export const SUNRISE = { from: 1092, to: 850, gone: -150, size: 152, y: 480, lit: 0.88, spark: [30, -96] };
const sineAt = (p) => Math.acos(1 - 2 * p) / Math.PI; // where sineInOut reaches p
export function bookendClock(kind, B, M, T, track) {
  if (kind === 'title') {
    // The rise is as long as the read time leaves: the line is lit and still for words / 2.5 + 0.5 s before the wipe.
    const words = B.text.split(' ').length, ov = B.overlap, read = words / 2.5 + 0.5, [r0, r1] = B.rise ?? [0, 1.4];
    const riseDur = Math.max(0.3, Math.min(r1, (T - ov - read - r0) / sineAt(SUNRISE.lit)));
    if (B.style === 'assemble') {
      const rise = track('title.in', 'primary', 'in', [r0, Math.min(riseDur, 0.78)], 'expoOut');
      const out = track('title.out', 'secondary', 'out', B.out ?? [T - ov, ov], B.wipeEase || 'expoIn');
      const lit = rise.at + rise.dur;
      return { tr: { rise, out }, lit, tracks: [rise, out],
        text: [{ key: 'headline', words, chars: B.text.length, size: B.size ?? 152, shown: [lit, out.at] }],
        beats: [{ name: 'opening', at: 0.22, eye: 'The opening phrase comes into focus.' },
          { name: 'title', at: lit + 0.08, eye: B.text },
          ...(B.graphic ? [{ name: 'graphic', at: out.at * 0.76, eye: 'The visual change before the handoff.' }] : []),
          { name: 'handoff', at: out.at + out.dur * 0.78, eye: 'The app takes over as the title leaves.' }] };
    }
    // The rise and the spark's crest are moves, not entrances (an entrance decelerates): the rim's glow is on the
    // frame's edge at frame 0 and the light front is locked to the rim, so the sunrise eases in and out evenly.
    const tr = {
      rise: track('horizon.rise', 'primary', 'move', [r0, riseDur], 'sineInOut'),
      spark: track('spark.crest', 'secondary', 'move', [r0 + 0.03 * riseDur, 0.72 * riseDur], 'sineInOut'),
      out: track('horizon.wipe', 'secondary', 'out', B.out ?? [T - ov, ov], B.wipeEase || 'bezier(0.5,0,0.85,0.625)'), // still accelerating on the last frame
    };
    const lit = r0 + sineAt(SUNRISE.lit) * riseDur, [o0, o1] = SUNRISE.spark;
    const crest = tr.spark.at + tr.spark.dur * sineAt(o0 / (o0 - o1)); // the spark's centre is on the rim
    return { tr, lit, crest, tracks: Object.values(tr),
      text: [{ key: 'headline', words, chars: B.text.length, size: B.size ?? SUNRISE.size, shown: [lit, tr.out.at] }],
      beats: [{ name: 'dawn', at: 0.1, eye: `"${B.text}" is in place but unlit, a dim silhouette; a thin glow on the bottom edge` },
        { name: 'crest', at: crest, eye: 'the horizon\'s rim rises, the spark crests its apex and the light climbs the letters from below' },
        { name: 'title', at: lit + 0.05, eye: `"${B.text}" is lit, cream with "${B.accent}" in the accent colour; the spark rests above the rim` },
        { name: 'wipe', at: tr.out.at + tr.out.dur * 0.7, eye: 'the rim sweeps up through the frame and carries the title off the top; the first shot is under it' }] };
  }
  if (B.style === 'signature' && T < 4.2) {
    const logo = track('logo.in', 'primary', 'in', B.logo ?? [0.14, 0.77], M.enter);
    const proof = B.proof && track('proof.in', 'secondary', 'in', [0, 0.6], M.enter);
    const text = proof ? [{ key: 'proof', words: B.proof.text.split(/\s+/).length, chars: B.proof.text.length,
      size: 108, shown: [proof.dur, T] }] : [];
    return { tr: { logo, proof }, tracks: [logo, proof].filter(Boolean), text, beats: [
      { name: 'logo', at: logo.at + logo.dur, eye: 'The brand mark arrives.' },
      { name: 'hold', at: T - 0.25, eye: B.proof?.text ?? B.brand.name },
    ] };
  }
  const tr = {
    rise: track(B.style === 'signature' ? 'signature.in' : 'horizon.in', 'secondary', 'in', B.rise ?? [0, 1.2], M.enter),
    logo: track('logo.in', 'primary', 'in', B.logo ?? [0.3, 0.7], M.enter),
    button: track('button.in', 'primary', 'in', B.buttonIn ?? [1.1, 0.35], 'spring(0.4)'), // once the logo has settled
    glide: track('pointer.glide', 'secondary', 'move', B.glide ?? [1.5, 0.5], 'ae(40,80)'),
    // text.mjs type lands the characters on its own cadence; by default it lands 1 s before the end (lint.mjs END_HOLD)
    // on any D the schema allows, typing faster on a card under 4.6 s
    url: track('url.type', 'secondary', 'in', B.urlType ?? [2.4, Math.min(1.2, T - 3.4)], M.enter),
  };
  const { url, button } = B.brand, click = B.click ?? 2.05, typed = tr.url.at + tr.url.dur;
  return { tr, click, typed, tracks: Object.values(tr),
    text: [{ key: 'button', words: button.split(' ').length, chars: button.length, size: B.buttonSize ?? 54, shown: [tr.button.at + tr.button.dur, T] },
      { key: 'url', words: 1, chars: url.length, size: B.urlSize ?? 52, shown: [typed, T] }],
    beats: [{ name: 'rise', at: 0.6, eye: B.style === 'signature' ? 'The brand mark rises into place.' : 'the horizon rises into the frame, its rim glowing' },
      { name: 'logo', at: tr.logo.at + tr.logo.dur, eye: 'the logo settles above it' },
      { name: 'click', at: click + 0.1, eye: `the cursor clicks "${button}"` },
      { name: 'url', at: typed + 0.05, eye: `${url} has typed on` },
      { name: 'hold', at: T - 0.25, eye: `the logo, the button and ${url} hold` }] };
}

// ---- title, sunrise -----------------------------------------------------------------------------------------------
// Frame 0: the headline in place but unlit (cream at B.unlit) over the dark world, a thin glow on the bottom edge. The
// horizon's rim rises from under the frame and its light climbs the letters: a front that is a circle about the disc's
// own centre, a line of the rim's height (so the two are locked on every frame), the accent at its edge, cream behind; the
// key word keeps the accent. The spark sits between the horizon's air and its disc, so the limb hides it until it crests
// the apex; it settles above the rim. Hold. Hand-off: the rim accelerates up through the frame carrying the title off
// the top; this layer is cut away under the rim and the first shot is seen only there (window()).
async function titleSunrise({ bk, dim, B, C }) {
  const S = SUNRISE, R = DISC, KEY = 'var(--film-accent)', CREAM = '#FFF4EA', GLOW = tint(45);
  const BAND = 56, LEAD = 56, TAIL = 64; // the light's edge on the letters (accent to cream), its start under the ink, its glow ahead
  const words = B.text.split(' '), at = accentAt(words, B.accent)[0], n = B.accent.split(' ').length;
  const items = [...words.slice(0, at), words.slice(at, at + n).join(' '), ...words.slice(at + n)]; // the accent's words as one item
  const cy = B.y ?? S.y, a0 = B.from ?? S.from, a1 = B.to ?? S.to;
  const { tr } = C;

  let setSpark; // the spark sits between the horizon's air and its disc, so the limb hides it until it crests
  const setHorizon = horizon(bk, () => { setSpark = sparkLayer(bk); });

  // The headline: one inline-block per item, each filled by its own gradient through its glyphs (background-clip: text).
  const head = el('div', 'x-layer', bk);
  Object.assign(head.style, { font: `600 ${B.size ?? S.size}px/1.12 ${FONT}`, letterSpacing: `${B.tracking ?? -0.035}em`, whiteSpace: 'pre', color: 'transparent' });
  const spans = items.map((w, i) => {
    if (i) head.append(' ');
    const s = el('span', '', head);
    s.textContent = w;
    // the padding keeps descenders and side bearings inside the box the background paints
    Object.assign(s.style, { display: 'inline-block', padding: '0.2em 0.1em', margin: '-0.2em -0.1em', webkitBackgroundClip: 'text', backgroundClip: 'text' });
    return s;
  });
  const size = (B.size ?? S.size) * Math.min(1, WIDE / head.offsetWidth); // any title fits the frame
  head.style.fontSize = `${size}px`;
  const hw = head.offsetWidth / 2, left = 960 - hw, top = cy - head.offsetHeight / 2;
  Object.assign(head.style, { left: `${left}px`, top: `${top}px` });
  const probe = el('span', '', head); // a zero box sits on the baseline
  Object.assign(probe.style, { display: 'inline-block', width: '0', height: '0' });
  const base = top + probe.offsetTop;
  probe.remove();
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = `600 ${size}px ${FONT}`;
  const ink = ctx.measureText(B.text), inkTop = base - ink.actualBoundingBoxAscent, inkBot = base + ink.actualBoundingBoxDescent;
  const box = spans.map((s, i) => ({ s, x: left + s.offsetLeft, y: top + s.offsetTop, lit: i === at ? KEY : CREAM }));

  // The light front, c px above the rim, is a line of the rise's progress: LEAD under the ink at 0, and the farthest top
  // corner of the ink lit (BAND behind the front) when the rise reaches S.lit.
  const aLit = lerp(a0, a1, S.lit), c0 = a0 - (inkBot + LEAD), c1 = Math.hypot(hw, aLit + R - inkTop) + BAND + 2 - R;
  const B0 = 1080 - a1 + 12; // the black limb under the rim at rest: all of the disc the frame shows
  let win = null;

  const seek = (t) => {
    const p = tr.rise.p(t), w = tr.out.p(t);
    const rise = lerp(a0, a1, p), apex = rise + (S.gone - a1) * w; // the wipe carries the rim, the spark and the title up together
    dim.style.opacity = String(lerp(B.dimFrom ?? 0.62, B.dim ?? 0.5, p)); // the world lightens a little with the dawn
    setHorizon(apex, lerp(0.3, 1, p));
    head.style.transform = `translateY(${apex - rise}px)`;
    const F = R + lerp(c0, c1, p / S.lit);
    for (const b of box) {
      b.s.style.backgroundImage = `radial-gradient(circle at ${960 - b.x}px ${rise + R - b.y}px, ${b.lit} ${F - BAND}px, ${KEY} ${F}px, ${GLOW} ${F + 10}px, rgba(255, 244, 234, ${B.unlit ?? 0.17}) ${F + TAIL}px)`;
    }
    // the spark: behind the limb, it crests the apex, settles above the rim and breathes; it rides the rim out
    const ps = tr.spark.p(t), s = lerp(0.55, 0.8, ps) * (1 + 0.03 * Math.sin(2 * Math.PI * 0.4 * t));
    setSpark(sparkState(960, apex + lerp(S.spark[0], S.spark[1], ps), t, s, 0.7 * bump(t, C.crest - 0.25, C.crest, C.crest + 0.5) + 0.8 * w));
    // the hand-off: the cut starts a limb (B0) under the rim, where the disc is black and off the frame, and closes up to
    // the rim as the rim speeds up, so the first shot never pops in against black
    const band = B0 * (1 - clamp01(w / 0.3)) ** 2, r1 = R - band, r0 = r1 - 4 - 0.35 * band;
    bk.style.webkitMaskImage = bk.style.maskImage = w > 0 ? `radial-gradient(circle at 960px ${apex + R}px, transparent ${r0}px, #000 ${r1}px)` : 'none';
    win = t < tr.out.at ? null : `radial-gradient(circle at 960px ${apex + R}px, #000 ${r0}px, transparent ${r1}px)`;
  };
  // the size it was set at (a long title is set smaller)
  return { seek, z: () => 3, window: () => win, text: C.text.map((x) => ({ ...x, size: +size.toFixed(1) })) };
}

// ---- end, horizon -------------------------------------------------------------------------------------------------
// The horizon rises the last of the way into the frame, the logo settles above it, then the button springs up and the
// cursor clicks it, and the address types on behind a block caret; fine print, if any, sits on the disc.
const LOGO_H = 200; // the logo's box: B.logoW wide, this high, between the frame's top and the button

async function endHorizon({ bk, dim, B, C }) {
  const { tr } = C, { brand } = B;
  const signature = B.style === 'signature', setHorizon = signature ? null : horizon(bk);
  const graphic = B.graphic && graphicLayer(bk, B.graphic, B.D);
  const ly = B.logoY ?? (B.proof ? 420 : !tr.url ? 540 : signature ? 378 : 330);
  const lens = el('div', 'x-layer', bk);
  Object.assign(lens.style, { width: '1920px', height: '1080px', transformOrigin: `960px ${ly}px` });
  const mark = await logo(lens, brand, { w: B.logoW ?? (signature ? 770 : 620), h: LOGO_H, wide: WIDE });
  Object.assign(mark.style, { left: `${960 - mark.offsetWidth / 2}px`, top: `${ly - mark.offsetHeight / 2}px` });
  if (B.proof && brand.logo && mark.naturalWidth <= 1.4 * mark.naturalHeight) {
    const name = await logo(lens, { name: brand.name }, { w: WIDE - 236, size: 166 });
    const x = 960 - (name.offsetWidth + 236) / 2;
    Object.assign(mark.style, { left: x + 'px', width: '200px' });
    Object.assign(name.style, { left: (x + 236) + 'px', top: (ly - name.offsetHeight / 2) + 'px' });
  }
  let fine = null;
  if (brand.fine) {
    fine = el('div', 'x-layer', bk);
    fine.textContent = brand.fine;
    Object.assign(fine.style, { font: '500 26px/1 "Launch Plex Mono", monospace', letterSpacing: '0.06em', color: 'var(--x-muted)', whiteSpace: 'pre' });
    fine.style.fontSize = `${26 * Math.min(1, WIDE / fine.offsetWidth)}px`;
    Object.assign(fine.style, { left: `${960 - fine.offsetWidth / 2}px`, top: `${994 - fine.offsetHeight / 2}px` });
  }
  if (!tr.url) {
    const y = ly + 246;
    const proof = B.proof && textBlock(bk, B.proof.text, {
      size: C.text[0].size, weight: 550, tracking: -0.049, at: [960, y], accent: B.proof.accent,
    }, { tin: tr.proof, tout: NONE });
    let dx = 0, dy = 0;
    const matchProof = (x, top) => {
      if (x >= 0 && x <= 1920 && top >= 0 && top <= 1080) { dx = x - 960; dy = top - y; }
    };
    return { matchProof, seek(t) {
      dim.style.opacity = String(B.dim ?? 0);
      graphic?.(t);
      const p = tr.logo.p(t);
      lens.style.transform = `translateY(${(1 - p) * (proof ? 68 : 230)}px)`;
      lens.style.opacity = String(clamp01(p * 1.6));
      if (proof) {
        const q = clamp01(tr.proof.p(t));
        proof.set(t);
        proof.node.style.translate = `${dx * (1 - q)}px ${dy * (1 - q)}px`;
        proof.node.style.transform = `translate(-50%, -50%) scale(${lerp(0.55, 1, q)})`;
      }
      if (fine) fine.style.opacity = String(clamp01(p));
    } };
  }
  const size = B.buttonSize ?? 54;
  const btn = el('div', 'x-layer', bk);
  btn.textContent = brand.button;
  Object.assign(btn.style, { font: `600 ${size}px/1 ${FONT}`, color: 'var(--film-on-accent)', padding: `${0.6 * size}px ${1.4 * size}px`, borderRadius: `${0.45 * size}px`, whiteSpace: 'pre',
    background: 'linear-gradient(180deg, color-mix(in srgb, var(--film-accent) 78%, var(--film-headline)), var(--film-accent))', boxShadow: `0 12px 44px ${tint(38)}` });
  if (signature) Object.assign(btn.style, { background: 'var(--film-accent)', boxShadow: 'none', borderRadius: '24px', letterSpacing: '-0.035em' });
  const by = B.buttonY ?? (signature ? 586 : 520);
  Object.assign(btn.style, { left: `${960 - btn.offsetWidth / 2}px`, top: `${by - btn.offsetHeight / 2}px`, transformOrigin: '50% 50%' });
  const url = textBlock(bk, brand.url, { size: B.urlSize ?? 52, weight: 500, tracking: -0.01, leading: 1, entrance: 'type', blinks: signature ? 0 : 2, at: [960, B.urlY ?? (signature ? 755 : 668)] },
    { tin: tr.url, tout: NONE, stagger: 0 });
  const ptr = pointer(bk.parentNode, ARROW_PX);
  const from = B.pointerFrom ?? [1500, 1010], click = B.click ?? 2.05;
  // Land in the button's right padding so the tip clears the last letter, even under compression.
  const tx = 960 + btn.offsetWidth / 2 - size * 0.72, ty = by + size * 0.35;
  const seek = (t) => {
    dim.style.opacity = String(B.dim ?? 0);
    const rise = tr.rise.p(t);
    setHorizon?.(lerp(B.from ?? 1090, B.to ?? 820, rise), clamp01(rise));
    const p = tr.logo.p(t);
    lens.style.transform = signature ? `translateY(${(1 - p) * 110 + (1 - rise) * 160}px)` : `translateY(${(1 - p) * 40}px) scale(${lerp(0.9, 1, p)})`;
    lens.style.filter = p < 0.99 ? `blur(${(1 - clamp01(p)) * 16}px)` : 'none';
    lens.style.opacity = String(clamp01(p * 2.5));
    const pb = tr.button.p(t), f = (t - click) * 30, press = f < 0 ? 1 : table(PRESS, f);
    btn.style.opacity = String(clamp01(pb * 4));
    btn.style.transform = `translateY(${(1 - Math.min(1, pb)) * 24}px) scale(${lerp(0.86, 1, pb) * press})`;
    url.set(t);
    if (fine) fine.style.opacity = String(sine(clamp01((t - tr.url.at) / 0.5)));
    // Clear the cursor once the ring has finished, before the final URL hold.
    const e = tr.glide.p(t), dx = tx - from[0], dy = ty - from[1], dd = Math.hypot(dx, dy) || 1, bow = 60 * Math.sin(Math.PI * e);
    const x = lerp(from[0], tx, e) - (dy / dd) * bow, y = lerp(from[1], ty, e) + (dx / dd) * bow;
    const alpha = clamp01((t - tr.glide.at) / 0.12) * (1 - sine(clamp01((f - 12) / 6)));
    ptr.set({ x, y, alpha, ...clickAt(f, [tx, ty]) });
  };
  return { seek };
}
