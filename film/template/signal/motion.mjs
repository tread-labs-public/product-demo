// Time is in frames. Every pose is a pure function of it.
import { onAccent } from '../brand.mjs';
import { characters } from '../plain.mjs';
import { REFERENCE, rgb, tint } from '../tint.mjs';

export const clamp = (x) => Math.min(1, Math.max(0, x));
export const mix = (a, b, t) => a + (b - a) * t;
const out = (n) => (u) => 1 - (1 - u) ** n;
const inOut = (n) => (u) => (u < .5 ? (2 * u) ** n / 2 : 1 - (2 - 2 * u) ** n / 2);
export const ease = {
  split: inOut(4), push: inOut(4), branch: inOut(3), rise: inOut(2), seat: out(4), land: out(6), linear: (t) => t,
};
export const progress = (f, a, b, easing = ease.rise) => easing(clamp((f - a) / (b - a)));
export const pulse = (f, at) => progress(f, at - 4, at) * (1 - progress(f, at + 2, at + 8, ease.seat));
export const px = (n) => `${n}px`;
export const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const blend = (a, b, u) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], u)]));
export const box = (x, y, w, h) => ({ x: x - w / 2, y: y - h / 2, w, h });

// The brand's colour, set once by boot before anything is drawn. tone('#ff8537') is the accent itself.
export let tone, flame, dark;
export const SILVER = '#c9d4da', MINT = '#48e8ac'; // MINT only says "done"
export const channels = (hex) => rgb(hex).join(',');
export function setAccent(accent) {
  tone = tint(accent);
  flame = `linear-gradient(108deg,${tone('#ffb573')} 0%,${tone('#ff863a')} 35%,${tone('#ff6330')} 80%,${tone('#ff8c43')} 100%)`;
  dark = onAccent(accent).startsWith('rgb') ? tone('#251507') : '#fff4ea'; // what reads on a face of the accent
}
setAccent(REFERENCE);

export function node(parent, css = '', tag = 'div') {
  const e = document.createElement(tag);
  e.style.cssText = `position:absolute;left:0;top:0;transform-origin:50% 50%;${css}`;
  parent.append(e);
  return e;
}
export function pose(e, x, y, z = 1, opacity = 1, blur = 0, anchor = 50) {
  e.visibleMode ??= e.style.display || 'block';
  e.style.display = opacity > .0001 && z > .0001 ? e.visibleMode : 'none';
  if (e.style.display === 'none') return;
  e.style.transformOrigin = `${anchor}% 50%`;
  e.style.transform = `translate(${x}px,${y}px) translate(-${anchor}%,-50%) scale(${z})`;
  e.style.opacity = String(clamp(opacity));
  e.style.filter = blur > .05 ? `blur(${blur}px)` : 'none';
}
export function ink(e, c) {
  // the padding gives back the last letter's negative tracking, which the clipped gradient would cut
  if (c.startsWith('linear-')) Object.assign(e.style, { backgroundImage: c, backgroundClip: 'text', color: 'transparent', paddingRight: '.05em' });
  else Object.assign(e.style, { backgroundImage: 'none', color: c });
}
export function label(parent, value, size, weight = 530, color = '#fafaf8', limit = 1700) {
  const e = node(parent, `white-space:pre;width:max-content;letter-spacing:-.046em;line-height:1.16;font-weight:${weight}`);
  e.textContent = value;
  e.style.fontSize = px(size);
  ink(e, color);
  const w = e.getBoundingClientRect().width;
  if (w > limit) e.style.fontSize = px(size * limit / w);
  e.natural = e.getBoundingClientRect().width;
  return e;
}
export function paragraph(parent, value, w, h, size, color = '#e7e8e8') {
  const e = label(parent, value, size, 455, color, 1e5);
  Object.assign(e.style, { whiteSpace: 'normal', textWrap: 'balance', overflowWrap: 'anywhere', width: px(w), letterSpacing: '-.029em', lineHeight: '1.21' });
  for (let s = size; e.offsetHeight > h && s > 14;) e.style.fontSize = px(s -= 1);
  return e;
}
export function typed(parent, value, width, size) {
  const run = label(parent, value, size, 475, '#f8f8f6', width - 16);
  const caret = node(run, `left:100%;margin-left:5px;top:8%;height:85%;width:3px;background:${tone('#ff8537')};box-shadow:0 0 13px ${tone('#ff7c39')}66`);
  const glyphs = characters(value);
  const write = (x, y, t, alpha = 1, z = 1, cursor = true) => {
    run.firstChild.nodeValue = glyphs.slice(0, Math.round(clamp(t) * glyphs.length)).join('');
    caret.style.opacity = cursor ? '1' : '0';
    pose(run, x, y, z, alpha, 0, 0);
  };
  write.width = run.natural;
  write.size = parseFloat(run.style.fontSize);
  return write;
}
export function claim(parent, words, width, size) {
  const rows = words.map((s, i) => label(parent, s, size, 548, i ? flame : '#fbfbf9', width));
  const em = Math.min(...rows.map((e) => parseFloat(e.style.fontSize)));
  rows.forEach((e) => { e.style.fontSize = px(em); });
  return (f, start, x, y, opacity, align = 0) => rows.forEach((e, i) => {
    const u = progress(f, start + 4 * i, start + 14 + 4 * i, ease.seat);
    pose(e, x, y + (i - .5) * em * 1.035 + 26 * (1 - u), .97 + .03 * u, opacity * u, 10 * (1 - u), align);
  });
}

const BEFORE = /^[$€£¥₹]$/;
/** A figure with its unit: "$12,400", "7.5 h", "80%". */
export function figure(value, unit = '', digits = String(value).split('.')[1]?.length ?? 0) {
  const n = value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return BEFORE.test(unit) ? unit + n : /^\p{L}/u.test(unit) ? `${n} ${unit}` : n + unit;
}
export const rgbMix = (a, b, u) => { const [p, q] = [rgb(a), rgb(b)]; return `rgb(${p.map((v, i) => mix(v, q[i], u)).join(',')})`; };
