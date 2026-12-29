// The layers and the pixels. Everything lit (type, symbols, tiles, corners) is a window onto one slow plate of light:
// lit() marks a mask, and end() shows the plate through it. From the bottom: glow, ui (the app), plate, text, fx.
import { mix, unit, H, U, W } from './camera.mjs';
import { INK } from './palette.mjs';
import { rgb } from '../tint.mjs';

const R = Math.round;
export const hash = (x) => { const n = Math.sin(x * 12.9898 + 78.233) * 43758.5453; return n - Math.floor(n); };
const rand = (seed) => { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); };
// Every canvas is drawn on the CPU: a GPU rounds differently from one run to the next, and frames come from many runs.
const context = (c) => c.getContext('2d', { willReadFrequently: true });
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export function element(tag, className, parent, text = '') {
  const n = document.createElement(tag);
  n.className = className;
  n.textContent = text;
  parent.append(n);
  return n;
}

// The plate: noise bent by noise, 320 x 180, coloured by its height.
const PW = 320, PH = 180;
function makePlate(stops) {
  const next = rand(90210), noise = Float32Array.from({ length: 65536 }, next);
  const at = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    const a = noise[y0 + x0], b = noise[y0 + x1], c = noise[y1 + x0], d = noise[y1 + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
  const colours = stops.map(([p, c]) => [p, rgb(c)]);
  const ramp = Uint32Array.from({ length: 256 }, (_, i) => {
    const v = i / 255, k = Math.max(1, colours.findIndex(([p]) => p >= v));
    const [p0, a] = colours[k - 1], [p1, b] = colours[k], q = unit((v - p0) / (p1 - p0));
    const [r, g, bl] = a.map((x, j) => R(mix(x, b[j], q)));
    return ((255 << 24) | (bl << 16) | (g << 8) | r) >>> 0;
  });
  const c = canvas(PW, PH), g = context(c), img = g.createImageData(PW, PH), out = new Uint32Array(img.data.buffer);
  let drawn = null;
  return (t) => {
    if (t === drawn) return c;
    drawn = t;
    const a = t * 0.085;
    let k = 0;
    for (let y = 0; y < PH; y += 1) {
      const v = (y / PH) * 1.55;
      for (let x = 0; x < PW; x += 1) {
        const u = (x / PH) * 1.55;
        const qx = at(u + a * 0.6, v - a * 0.35) * 0.65 + at(u * 2.1 + 3.1 + a * 0.4, v * 2.1 + 1.7) * 0.35;
        const qy = at(u + 5.2 - a * 0.45, v + 1.3 + a * 0.5) * 0.65 + at(u * 2.1 + 8.3, v * 2.1 + 2.8 - a * 0.4) * 0.35;
        const wx = u + 2.3 * qx - a * 0.3, wy = v + 2.3 * qy;
        const f = at(wx, wy) * 0.5 + at(wx * 2.02 + 11.5, wy * 2.02 + 4.7) * 0.27 + at(wx * 4.1 + 2.3, wy * 4.1 + 7.9) * 0.15 + at(wx * 8.2 + 5.1, wy * 8.2 + 1.4) * 0.08;
        out[k++] = ramp[R(unit(0.1 + 0.62 * (1 - (x / PW) * 0.4 - (y / PH) * 0.6) + 1.45 * (f - 0.5)) * 255)];
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  };
}
const SPARKS = (() => { const r = rand(4711); return Array.from({ length: 54 }, () => [R((r() * W) / 5) * 5, R((r() * H) / 5) * 5, r() < 0.3 ? 10 : 5, r()]); })();

let colours, plate, glowX, plateC, plateX, maskC, maskX, used, rims, lights, warmth;
export let ui, text, fx;

export function init(root, palette) {
  colours = palette;
  plate = makePlate(palette.stops);
  const layer = (tag, w = W, h = H) => Object.assign(element(tag, 'ember-layer', root), tag === 'canvas' ? { width: w, height: h } : {});
  const [hi, mid, lo] = palette.black;
  layer('div').style.background = `radial-gradient(ellipse 70% 78% at 50% 50%, ${hi}, ${mid} 58%, ${lo})`;
  glowX = context(layer('canvas', 240, 135));
  ui = layer('div');
  plateC = layer('canvas');
  plateX = context(plateC);
  text = layer('div');
  fx = context(layer('canvas'));
  maskC = canvas(W, H);
  maskX = context(maskC);
  maskX.fillStyle = '#fff';
}

const fill = (g, x, y, w, h) => g.fillRect(R(x), R(y), R(x + w) - R(x), R(y + h) - R(y));
export function begin() {
  maskX.clearRect(0, 0, W, H);
  fx.clearRect(0, 0, W, H);
  used = false; rims = []; lights = []; warmth = 0;
}
export const lit = (x, y, w, h) => { fill(maskX, x, y, w, h); used = true; };
/** A lit pixel with a dark edge, so it also reads on a light app. */
export const litRim = (x, y, s) => { lit(x, y, s, s); rims.push([x, y, s]); };
export const ink = (x, y, w, h, colour) => { fx.fillStyle = colour; fill(fx, x, y, w, h); };
export const glow = (x, y, r, a) => lights.push([x, y, r, a]);
export const warm = (a) => { warmth = a; };

const spot = (g, x, y, r, stops) => { const s = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([p, c]) => s.addColorStop(p, c)); return s; };
export function end(t) {
  plateX.globalCompositeOperation = 'source-over';
  plateX.clearRect(0, 0, W, H);
  if (used) {
    plateX.drawImage(maskC, 0, 0);
    plateX.globalCompositeOperation = 'source-in';
    plateX.imageSmoothingQuality = 'high';
    plateX.drawImage(plate(t), 0, 0, W, H);
    plateX.globalCompositeOperation = 'source-atop';
    plateX.fillStyle = colours.cream;
    const step = Math.floor(t * 7.5);
    SPARKS.forEach(([x, y, s, k], i) => {
      if (hash(i * 3.7 + step * 0.731 + k * 9) <= 0.62) return;
      plateX.globalAlpha = 0.35 + 0.6 * k;
      plateX.fillRect(x, y, s, s);
    });
    plateX.globalAlpha = 1;
  }
  glowX.globalCompositeOperation = 'source-over';
  glowX.clearRect(0, 0, 240, 135);
  if (warmth) { // the plate itself as a soft light behind the end card
    glowX.save();
    glowX.globalAlpha = warmth;
    glowX.drawImage(plate(t), 0, 0, 240, 135);
    glowX.globalCompositeOperation = 'source-atop';
    glowX.globalAlpha = 0.65; // mostly one colour: the plate's light streaks turn grey when they are this dim
    glowX.fillStyle = colours.deep;
    glowX.fillRect(0, 0, 240, 135);
    glowX.globalAlpha = 1;
    glowX.globalCompositeOperation = 'destination-in';
    glowX.translate(120, 70);
    glowX.scale(156, 90);
    glowX.fillStyle = spot(glowX, 0, 0, 1, [[0, '#000'], [0.45, 'rgba(0,0,0,.42)'], [1, 'rgba(0,0,0,0)']]);
    glowX.fillRect(-2, -2, 4, 4);
    glowX.restore();
  }
  glowX.globalCompositeOperation = 'lighter';
  if (used) {
    glowX.globalAlpha = 0.18;
    glowX.filter = 'blur(5px)';
    glowX.drawImage(plateC, 0, 0, 240, 135);
    glowX.filter = 'none';
    glowX.globalAlpha = 1;
  }
  const alpha = (a) => colours.ember + R(a * 255).toString(16).padStart(2, '0');
  for (const [x, y, r, a] of lights) {
    glowX.fillStyle = spot(glowX, x / 8, y / 8, r / 8, [[0, alpha(a)], [0.5, alpha(a * 0.38)], [1, alpha(0)]]);
    glowX.fillRect(0, 0, 240, 135);
  }
  plateX.globalCompositeOperation = 'destination-over';
  plateX.fillStyle = INK;
  for (const [x, y, s] of rims) fill(plateX, x - 5, y - 5, s + 10, s + 10);
}

// ---------------------------------------------------------------- shapes made of pixels
/** The pixels of a drawing: draw(ctx) paints w x h stage pixels from [x, y]; a pixel is on when more than `least` of it is covered. */
export function sample(x, y, w, h, least, draw) {
  const gx = Math.floor(x / U) * U, gy = Math.floor(y / U) * U, cols = Math.ceil((x + w - gx) / U), rows = Math.ceil((y + h - gy) / U);
  const g = context(canvas(cols * U, rows * U));
  g.translate(-gx, -gy);
  draw(g);
  const { data } = g.getImageData(0, 0, cols * U, rows * U), cells = [];
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      let sum = 0;
      for (let b = 0; b < U; b += 1) for (let a = 0; a < U; a += 1) sum += data[((j * U + b) * cols * U + i * U + a) * 4 + 3];
      if (sum / (U * U * 255) > least) cells.push([gx + i * U, gy + j * U]);
    }
  }
  const count = new Map();
  for (const [a, b] of cells) { const key = `${Math.floor(a / 30) * 30} ${Math.floor(b / 30) * 30}`; count.set(key, (count.get(key) ?? 0) + 1); }
  return { cells, blocks: [...count].filter(([, n]) => n > 1).map(([key]) => key.split(' ').map(Number)) };
}

/** The pixels of an element's one line of text, as the page has laid it out. */
export function word(node, least) {
  const r = node.getBoundingClientRect(), cs = getComputedStyle(node), size = parseFloat(cs.fontSize);
  const mark = element('span', '', node);
  mark.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
  const base = mark.getBoundingClientRect().bottom;
  mark.remove();
  return { node, jump: Math.max(U, R((size * 0.29) / U) * U),
    ...sample(r.left - U, base - size * 1.05, r.width + 2 * U, size * 1.5, least, (g) => {
      g.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      g.letterSpacing = cs.letterSpacing;
      g.fillText(node.textContent, r.left, base);
    }) };
}

export const bitmap = (rows) => ({ w: rows[0].length, h: rows.length,
  cells: rows.flatMap((row, y) => [...row].flatMap((ch, x) => (ch === '.' ? [] : [[x, y, ch]]))) });
