// Type and surfaces. Every setter is a pure function of its arguments. Text is laid out at its real weight and measured.
import { tint } from '../tint.mjs';
import { clamp, mix, ramp, seat } from './geometry.mjs';

export const WHITE = '#fafafa', FOG = '#adb1b5';
export const key = (name, share = 100) => (share === 100 ? `var(--pm-${name})` : `color-mix(in srgb, var(--pm-${name}) ${share}%, transparent)`);
const SHADES = {
  accent: '#ff8945', 'key-a': '#ffa95c', 'key-b': '#ff6a2a', glow: '#ff6719', line: '#ff934b', dot: '#ffb573',
  'bar-a': '#ad4928', 'bar-b': '#ff8d42', 'bar-c': '#ffbf7b',
  'share-0': '#ff8743', 'share-1': '#ff9e57', 'share-2': '#ffb674', 'share-3': '#ffca95', 'share-4': '#ffddbc',
};
/** Sets the brand's shades on the stage, for key(). */
export function paint(stage, accent) {
  const shade = tint(accent);
  for (const [name, hex] of Object.entries(SHADES)) stage.style.setProperty(`--pm-${name}`, shade(hex));
}

export const px = (n) => `${Number(n.toFixed(5))}px`;
export function layer(parent, css = '') {
  const n = document.createElement('div');
  n.style.cssText = `position:absolute;top:0;left:0;transform-origin:0 0;${css}`;
  parent.append(n);
  return n;
}
export function svg(parent, name, attributes) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(attributes)) n.setAttribute(k, v);
  parent.append(n);
  return n;
}
export function place(n, x, y, scale = 1, opacity = 1, blur = 0) {
  n.style.transform = `translate(${px(x)},${px(y)}) scale(${scale})`;
  n.style.opacity = String(clamp(opacity));
  n.style.filter = blur > 0.12 ? `blur(${px(blur)})` : 'none';
}
/** One line of text, made smaller until it fits `limit`; n.natural is its width. */
export function text(parent, words, size, limit, { color = WHITE, weight = 535, css = '' } = {}) {
  const n = layer(parent, `font-size:${px(size)};font-weight:${weight};line-height:1.1;white-space:pre;color:${color};${css}`);
  n.textContent = words;
  n.natural = n.getBoundingClientRect().width;
  // Inter's shapes change with its size, so a smaller size is measured again
  for (let pass = 0, s = size; pass < 4 && n.natural > limit; pass += 1) {
    s *= (limit - 0.5) / n.natural;
    n.style.fontSize = px(s);
    n.natural = n.getBoundingClientRect().width;
  }
  return n;
}
export const numbers = { weight: 530, css: 'font-variant-numeric:tabular-nums' };

/** Two phrases, the second in the brand's colour: side by side and centred on x, or as a caption in two lines from x. */
export function phrase(parent, words, mode) {
  const wide = mode !== 'caption', size = { opening: 177, closing: 156, caption: 107 }[mode];
  const lines = words.map((w) => text(parent, w, size, Infinity, { css: 'letter-spacing:-0.03em;padding-bottom:0.12em' }));
  lines[1].classList.add('pm-key');
  lines[1].style.removeProperty('color');
  const [a, b] = lines, gap = size * 0.222, width = wide ? a.natural + b.natural + gap : Math.max(a.natural, b.natural);
  const scale = Math.min(1, (wide ? 1620 : 642) / width);
  return (f, at, end, x, y) => {
    const out = ramp(f, end - 14, end, (u) => u ** 2.7);
    lines.forEach((n, i) => {
      const u = ramp(f, at + i * 5, at + 18 + i * 5, seat);
      const left = x - (wide ? (width * scale) / 2 : 0) + (i && wide ? (a.natural + gap) * scale : 0);
      const top = wide ? y - size * scale * 0.55 : y + size * scale * (i - 1.055);
      place(n, left, top + size * scale * (0.45 * (1 - u) - 0.74 * out), scale, u * (1 - out), 11 * (1 - u) + 7 * out);
    });
  };
}

/** The lit edge round the part in focus. fresh: white, for a value that has just changed. dim: how dark all else is.
 *  shut: how far the part itself has gone dark with the rest. */
export function rim(parent) {
  const n = layer(parent, 'border:1px solid');
  const light = layer(n, 'inset:0;border-radius:inherit;mask:linear-gradient(116deg,transparent 10%,#000 61%,transparent 97%);border-bottom:2px solid currentColor;border-right:1px solid currentColor');
  const fire = layer(n, 'width:73%;height:32px;left:15%;bottom:-16px;top:auto;background:radial-gradient(ellipse closest-side,currentColor,transparent);filter:blur(7px)');
  return (box, opacity, power, fresh = false, dim = 0, shut = 0) => {
    const lit = power * (1 - shut);
    const glow = (share) => (fresh ? `rgba(235,242,248,${share})` : key('glow', share * 100));
    Object.assign(n.style, { width: px(box.w), height: px(box.h), borderRadius: px(Math.min(box.h * 0.18, 34)), color: fresh ? WHITE : key('accent'),
      borderColor: `rgba(255,255,255,${0.21 * (1 - shut)})`, backgroundColor: `rgba(4,5,6,${dim * shut})`,
      boxShadow: `0 0 26px ${glow(0.13 * lit)},inset 0 0 23px ${glow(0.065 * lit)},0 0 0 2500px rgba(4,5,6,${dim})` });
    light.style.opacity = String(lit);
    fire.style.opacity = String(0.66 * lit);
    place(n, box.x, box.y, 1, opacity);
  };
}
/** The cursor: it comes in from below, presses at dt 0 and leaves. */
export function cursor(parent) {
  const n = layer(parent, 'width:60px;height:70px');
  svg(svg(n, 'svg', { width: 60, height: 70, viewBox: '0 0 60 70' }), 'path',
    { d: 'M6 5L51 42L28 43L15 62Z', 'stroke-linejoin': 'round', fill: '#101114', stroke: 'white', 'stroke-width': 3.2 });
  return (target, dt, force) => {
    const approach = ramp(dt, -30, -5), release = ramp(dt, 3, 11), drift = 1 - approach;
    const x = target.x + target.w * 0.65, y = target.y + target.h * 0.57, z = mix(1, 0.81, force);
    place(n, x + (x > 960 ? -265 : 265) * drift - 6 * z + 18 * release, y + 205 * drift - 39 * Math.sin(Math.PI * approach) - 5 * z - 31 * release, z,
      ramp(dt, -30, -22) * (1 - release));
  };
}
