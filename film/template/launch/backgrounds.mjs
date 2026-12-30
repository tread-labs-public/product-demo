// The world under every scene. It moves slower and with less contrast than the foreground, as a pure
// function of t over the film's length T. background() returns set(t, cam), where cam is the leading scene's camera
// ({ S, x, y } and its rest S0, x0, y0) for parallax, or null under a bookend.
//   blowup  the app's own UI (real lifts), blown up, blurred and dimmed, drifting once round a circle over the film
// Every world gets a vignette and, with B.grain, film grain re-drawn on twos.
import { el } from '../world.mjs';

const TAU = Math.PI * 2;
const rand = (seed) => () => { // mulberry32
  seed = (seed + 0x6D2B79F5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

function grainLayer(stage, { amp = 6, fps = 15, seed = 11, T }) {
  const c = el('canvas', 'x-layer x-grain', stage);
  const w = 480, h = 270;
  Object.assign(c, { width: w, height: h });
  c.style.mixBlendMode = 'plus-lighter';
  const ctx = c.getContext('2d');
  const K = Math.max(1, Math.round(T * fps));
  const img = ctx.createImageData(w, h);
  let shown = -1;
  return (t) => {
    const k = Math.floor(t * fps) % K;
    if (k === shown) return;
    shown = k;
    const r = rand(seed * 7919 + k);
    for (let i = 0; i < w * h; i += 1) {
      const v = Math.floor(r() * (amp + 1));
      img.data[4 * i] = 255; img.data[4 * i + 1] = 244; img.data[4 * i + 2] = 234; img.data[4 * i + 3] = v;
    }
    ctx.putImageData(img, 0, 0);
  };
}

function vignette(stage, a) {
  if (!(a > 0)) return;
  const v = el('div', 'x-layer x-vignette', stage);
  v.style.background = `radial-gradient(ellipse 1200px 800px at 960px 540px, transparent 50%, rgba(0,0,0,${a}) 100%)`;
}

const SLIP = 240; // px the camera's parallax can move the world by, at most
const ZOOM_OUT = 0.8; // the least the camera's zoom can shrink it to

/** Where the lifts go so that they fill a box of half-size [hw, hh] about the anchor, whatever their shapes: side by side
 *  from [0, 0], tops level, the row repeated left and right and each lift above and below itself. [{ i, x, y }], i the lift. */
export function tiles(sizes, gap, [ax, ay], [hw, hh]) {
  const period = sizes.reduce((x, s) => x + s.w + gap, 0), out = [];
  let left = 0;
  sizes.forEach(({ w, h }, i) => {
    for (let x = left + Math.floor((ax - hw - left) / period) * period; x < ax + hw; x += period) {
      if (x + w <= ax - hw) continue;
      for (let y = Math.floor((ay - hh) / (h + gap)) * (h + gap); y < ay + hh; y += h + gap) if (y + h > ay - hh) out.push({ i, x, y });
    }
    left += w + gap;
  });
  return out;
}

export async function background(stage, B, { T, lifts }) {
  const layer = el('div', 'x-layer x-bg', stage);
  const sets = [];
  if (B.type === 'ink') {
    layer.style.background = 'radial-gradient(ellipse 58% 64% at 52% 42%,color-mix(in srgb,var(--film-accent) 6%,transparent),transparent)';
    vignette(stage, B.vignette ?? 0.32);
    return B.grain ? grainLayer(stage, { ...B.grain, T }) : () => {};
  }
  const wrap = el('div', 'x-layer x-blowup', layer);
  // Measure the parts without painting an unfinished background during async loads. A partial paint
  // can leave Chrome with a different raster for the cached blur on otherwise identical workers.
  wrap.style.opacity = '0';
  const blur = B.blur ?? 30, gap = B.gap ?? 8, scale = B.scale ?? 2.6, r = B.drift ?? 50, mount = async (i) => {
    const host = el('div', 'x-part', wrap);
    await lifts.part(host, B.lifts[i]);
    return host;
  };
  const spare = [];
  for (const i of B.lifts.keys()) spare.push(await mount(i));
  const sizes = spare.map((n) => ({ w: n.offsetWidth, h: n.offsetHeight }));
  const [ax, ay] = B.anchor || [sizes.reduce((x, s) => x + s.w + gap, 0) / 2, Math.max(...sizes.map((s) => s.h)) / 2];
  // half the wrap: half the stage and all the world can move, at its smallest, and the blur's soft edge kept out of sight
  // (up to a pixel more, so that the lifts sit on whole pixels: Chrome snaps them one way live and another in the picture)
  const [hw, hh] = [[960, ax], [540, ay]].map(([half, a]) => a + Math.ceil((half + Math.abs(r) + SLIP) / (scale * ZOOM_OUT) + 2 * blur - a)), w = 2 * hw, h = 2 * hh;
  for (const { i, x, y } of tiles(sizes, gap, [ax, ay], [hw, hh])) {
    const host = spare[i] ?? await mount(i);
    delete spare[i];
    Object.assign(host.style, { left: `${x - ax + hw}px`, top: `${y - ay + hh}px` });
  }
  spare.forEach((n) => n.remove());
  Object.assign(wrap.style, { opacity: '1', width: `${w}px`, height: `${h}px`, overflow: 'hidden', transformOrigin: '0 0',
    filter: `blur(${blur}px) brightness(${B.brightness ?? 0.32}) saturate(${B.saturate ?? 0.8})` });
  // Drawn once. The blur covers the whole frame at B.scale, and the software compositor did it again for every capture:
  // half of a capture's time. Under render.mjs (__filmFrame) the wrap is laid out alone on the stage's base colour,
  // fitted to the frame (fit) with the blur's reach (m, 3 sigma) round it, and captured; that picture then fills the
  // wrap in place of the parts and the filter, so the wrap moves as before. The picture is smaller than the wrap on
  // screen, which a blur of 8 px or more of it hides (at 28: within 2 levels of the live blur); a sharper
  // world, or any page without the engine (a browser, compose.test.mjs), keeps the parts, blurred live.
  const m = 3 * blur, fit = Math.min(1, 1920 / (w + 2 * m), 1080 / (h + 2 * m));
  if (window.__filmFrame && blur * fit >= 8) {
    wrap.style.transform = `translate(${m * fit}px, ${m * fit}px) scale(${fit})`;
    const img = new Image();
    img.src = `data:image/png;base64,${await window.__filmFrame()}`;
    await img.decode();
    Object.assign(img.style, { position: 'absolute', left: `${-m}px`, top: `${-m}px`, width: `${1920 / fit}px`, height: `${1080 / fit}px` });
    wrap.replaceChildren(img);
    Object.assign(wrap.style, { filter: 'none', overflow: 'visible' });
  }
  // Promote only the moving layer. Promoting the live UI before its one-off blur capture let
  // Chrome keep a different raster across workers.
  wrap.style.willChange = 'transform';
  const slip = (v) => SLIP * Math.tanh(v / SLIP); // as it is for a small move, and never past SLIP
  sets.push((t, cam) => {
    const u = t / T, k = B.parallax ?? 0.15;
    const s = scale * (cam ? Math.max(ZOOM_OUT, (cam.S / cam.S0) ** (B.zoomParallax ?? 0.12)) : 1);
    const px = cam ? slip((cam.x - cam.x0) * k) : 0, py = cam ? slip((cam.y - cam.y0) * k) : 0;
    const cx = 960 + r * Math.cos(TAU * u) + px, cy = 540 + r * Math.sin(TAU * u) * 0.6 + py;
    wrap.style.transform = `translate(${cx - s * hw}px, ${cy - s * hh}px) scale(${s})`;
  });
  vignette(stage, B.vignette ?? 0.45);
  if (B.grain) sets.push(grainLayer(stage, { ...B.grain, T }));
  return (t, cam) => sets.forEach((f) => f(t, cam));
}
