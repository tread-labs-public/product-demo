// Easing as data. A token is a string the film.json uses, parsed once into u -> progress (0 -> 1, may
// overshoot). Every curve is a pure function; nothing reads the clock.
//
//   "bezier(x1,y1,x2,y2)"  CSS cubic-bezier (y outside 0..1 overshoots)
//   "ae(out,in)"           an After Effects style influence ease that starts and lands at rest (motion.mjs aeEase)
//   "spring(b)"            a damped spring that settles by u = 1; b = Apple's bounce (0 = no overshoot, 0.3 = 4.6 %)
//   "expoOut" "expoIn" "sineInOut"  named shorthands below
//   "linear"               only for ambient channels (lint flags it anywhere else)
// anticipate(ease, a, p): a counter-move of a (fraction of the move) over the first p of the time, then the move.
import { aeEase } from '../motion.mjs';

export function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = (s) => ((ax * s + bx) * s + cx) * s;
  const Y = (s) => ((ay * s + by) * s + cy) * s;
  return (u) => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    let lo = 0, hi = 1, s = u;
    for (let i = 0; i < 48; i += 1) { if (X(s) < u) lo = s; else hi = s; s = (lo + hi) / 2; }
    return Y(s);
  };
}

// The engine's own ease, cubic-bezier(out/100, 0, 1 - in/100, 1): one implementation.
export const ae = (out, inn) => (u) => aeEase(u, out, inn);

// Step response of a damped spring, scaled so its envelope is down to 0.1 % at u = 1 (then exactly 1).
export function spring(bounce = 0.2) {
  const z = Math.min(1, Math.max(0.15, 1 - bounce));
  if (z >= 0.999) { const w = 9.2335; return (u) => (u >= 1 ? 1 : u <= 0 ? 0 : 1 - Math.exp(-w * u) * (1 + w * u)); }
  const w = Math.log(1000) / z, wd = w * Math.sqrt(1 - z * z), k = z / Math.sqrt(1 - z * z);
  return (u) => (u >= 1 ? 1 : u <= 0 ? 0 : 1 - Math.exp(-z * w * u) * (Math.cos(wd * u) + k * Math.sin(wd * u)));
}

const NAMED = {
  linear: (u) => Math.min(1, Math.max(0, u)),
  sineInOut: (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u)),
  expoOut: bezier(0.16, 1, 0.3, 1),
  expoIn: bezier(0.7, 0, 0.84, 0),
  easyEase: ae(33.33, 33.33),
};

const cache = new Map();
export function ease(token) {
  if (typeof token === 'function') return token;
  if (cache.has(token)) return cache.get(token);
  const m = /^(\w+)\(([^)]*)\)$/.exec(String(token).replace(/\s+/g, ''));
  const v = m ? m[2].split(',').map((x) => (x === '' ? NaN : Number(x))) : [];
  const args = (n, ok) => v.length === n && v.every(Number.isFinite) && ok;
  const within = (max, ...xs) => xs.every((x) => x >= 0 && x <= max);
  let f;
  if (Object.hasOwn(NAMED, token)) f = NAMED[token];
  else if (m?.[1] === 'bezier' && args(4, within(1, v[0], v[2]))) f = bezier(...v);
  else if (m?.[1] === 'ae' && args(2, within(100, ...v))) f = ae(...v);
  else if (m?.[1] === 'spring' && args(1, within(1, ...v))) f = spring(v[0]);
  else throw new Error(`EASE_UNKNOWN: "${token}"`);
  cache.set(token, f);
  return f;
}

// Anticipation: back by a over the first p of the tween (eased in and out), then the move from -a to 1.
export function anticipate(main, a = 0, p = 0.3) {
  const f = ease(main);
  if (!(a > 0)) return f;
  return (u) => (u <= 0 ? 0 : u < p ? -a * NAMED.sineInOut(u / p) : -a + (1 + a) * f((u - p) / (1 - p)));
}

export const clamp01 = (u) => (u > 0 ? Math.min(1, u) : 0); // 0 for NaN: the first instant of a move of no length
export const lerp = (a, b, u) => a + (b - a) * u;
