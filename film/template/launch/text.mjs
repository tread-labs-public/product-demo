// The film's own words (the captions, the bookends' lines) in Inter, each with an entrance.
//   mask   lines rise out of a baseline mask, staggered by line
//   words  each word rises and pops on its own track (a spring ease makes it bounce), staggered by word
//   type   typewriter: characters land on a seeded human cadence, a block caret leads, then blinks
//   blur   the block rises 24 px out of a 12 px blur
//   track  letters converge from wide tracking (st.trackFrom em) while they sharpen and fade up: a title move
// Exits accelerate (the exit track's ease) and run in reverse order. textBlock() returns { set(t), node, size }, set pure in t.
import { el } from '../world.mjs';
import { characters } from '../plain.mjs';
import { clamp01, ease, lerp } from './ease.mjs';

const fade = ease('sineInOut');

export const FONT = '"Film Inter", sans-serif';

// Where a line's accent sits: the index of each word that starts it. The accent is one word, or a phrase (its words in a
// row, split by single spaces), matched in any case, a trailing period or comma aside. The schema wants it once a line.
export function accentAt(words, accent) {
  if (!accent) return [];
  const key = (w) => w.replace(/[.,]$/, '').toLowerCase(), a = accent.split(' ').map(key);
  return words.map((_, i) => i).filter((i) => i + a.length <= words.length && a.every((x, j) => key(words[i + j]) === x));
}
// marks[i]: word i of the line takes the accent colour (every word of each place the accent sits)
export function accentMarks(words, accent) {
  const n = accent ? accent.split(' ').length : 0, marks = words.map(() => false);
  for (const i of accentAt(words, accent)) for (let j = 0; j < n; j++) marks[i + j] = true;
  return marks;
}
// One span per word of a line into parent, a space between, the accent's words also x-accent: the spans
function wordSpans(parent, line, accent, cls = '') {
  const ws = line.split(' '), on = accentMarks(ws, accent);
  return ws.map((w, i) => {
    if (i) parent.append(' ');
    const s = el('span', on[i] ? (cls ? `${cls} x-accent` : 'x-accent') : cls, parent); s.textContent = w;
    return s;
  });
}

const hash = (i) => { // 0..1, seeded by index: the typing cadence
  let a = (i + 1) * 0x9E3779B1;
  a ^= a >>> 15; a = Math.imul(a, 0x85EBCA6B); a ^= a >>> 13; a = Math.imul(a, 0xC2B2AE35); a ^= a >>> 16;
  return (a >>> 0) / 2 ** 32;
};

// Fit every word or line inside its declared cue. Offsetting the whole track cuts off the
// first word mid-exit when the parent hides, or eats into the readable hold on a short entrance.
function sequence(tr, n, gap) {
  const step = n > 1 ? Math.min(gap, tr.dur * 0.4 / (n - 1)) : 0;
  const span = tr.dur - step * (n - 1);
  return (t, i) => tr.none ? 0 : clamp01((t - tr.at - i * step) / span);
}

const EDGE = 60; // px kept clear between a line and the side of the frame

export function textBlock(stage, text, style0, { tin, tout, stagger }) {
  const node = el('div', 'x-layer x-text', stage);
  const [x, y] = style0.at, st = { ...style0 };
  Object.assign(node.style, {
    left: `${x}px`, top: `${y}px`, font: `${st.weight ?? 600} ${st.size}px/${st.leading ?? 1.12} ${FONT}`,
    letterSpacing: `${st.tracking ?? 0}em`, color: 'var(--x-title)',
    transform: 'translate(-50%, -50%)',
    textAlign: 'center', whiteSpace: 'pre',
  });
  node.textContent = text; // set at its own size first: a line too wide for the frame is made smaller
  st.size *= Math.min(1, Math.max(1, 2 * (Math.min(x, 1920 - x) - EDGE)) / node.offsetWidth);
  node.style.fontSize = `${st.size}px`;
  node.textContent = '';
  const style = st.entrance || 'blur';
  const lines = text.split('\n');

  if (style === 'mask') {
    const rows = lines.map((line) => {
      const wrap = el('div', 'x-mask', node);
      const inner = el('div', 'x-mask-inner', wrap);
      wordSpans(inner, line, st.accent);
      return inner;
    });
    const n = rows.length, enter = sequence(tin, n, stagger * 2), exit = sequence(tout, n, stagger);
    return { node, size: st.size, set(t) {
      const pout = tout.p(t);
      node.style.display = t >= tin.at && pout < 1 ? 'block' : 'none';
      rows.forEach((r, i) => {
        const u = enter(t, i);
        const pin = tin.none ? 1 : tin.p(tin.at + u * tin.dur); // the track's curve, per line
        const q = tout.none ? 0 : tout.p(tout.at + exit(t, n - 1 - i) * tout.dur);
        r.style.transform = `translateY(${(1 - pin) * 112 - q * 112}%)`;
      });
    } };
  }

  if (style === 'words') {
    const words = [];
    lines.forEach((line, li) => {
      const row = el('div', '', node);
      words.push(...wordSpans(row, line, st.accent, 'x-word'));
      if (li < lines.length - 1) row.style.marginBottom = '0';
    });
    const n = words.length, enter = sequence(tin, n, stagger), exit = sequence(tout, n, stagger * 0.5);
    return { node, size: st.size, set(t) {
      const pout = tout.p(t);
      node.style.display = t >= tin.at && pout < 1 ? 'block' : 'none';
      words.forEach((s, i) => {
        const u = enter(t, i), v = exit(t, n - 1 - i);
        const p = tin.p(tin.at + u * tin.dur);
        const q = tout.none ? 0 : clamp01(tout.p(tout.at + v * tout.dur));
        s.style.transform = `translateY(${(1 - p) * 0.5 - q * 0.3}em) scale(${lerp(st.from ?? 0.82, 1, p)})`;
        s.style.opacity = String(clamp01(u / 0.22) * (1 - fade(v)));
      });
    } };
  }

  if (style === 'type') {
    const chars = [];
    lines.forEach((line) => {
      const row = el('div', '', node);
      for (const ch of characters(line)) { const s = el('span', 'x-char', row); s.textContent = ch; chars.push(s); }
    });
    const caret = el('div', 'x-caret', node);
    const n = chars.length;
    // cadence: each character's landing time inside [tin.at, tin.at + tin.dur], human jitter, a pause at spaces
    const gaps = chars.map((c, i) => (c.textContent === ' ' ? 1.6 : 1) * (0.7 + 0.6 * hash(i)));
    const total = gaps.reduce((a, b) => a + b, 0);
    let acc = 0;
    const at = gaps.map((g) => { acc += g; return tin.at + (acc / total) * tin.dur; });
    const blink = st.blink ?? 0.53;
    return { node, size: st.size, set(t) {
      const pout = tout.none ? 0 : tout.p(t);
      node.style.display = t >= tin.at - 0.2 && pout < 1 ? 'block' : 'none';
      let k = 0;
      chars.forEach((c, i) => { const on = t >= at[i]; c.style.opacity = on ? '1' : '0'; if (on) k = i + 1; });
      const last = k ? chars[k - 1] : chars[0];
      const lx = k ? last.offsetLeft + last.offsetWidth : chars[0].offsetLeft;
      const typing = t < tin.at + tin.dur;
      const ph = Math.floor((t - tin.at - tin.dur) / blink); // after typing: off, on, off, on... for st.blinks blinks, then off
      const on = typing || (ph % 2 === 1 && (st.blinks === undefined || ph < 2 * st.blinks));
      Object.assign(caret.style, { left: `${lx + 4}px`, top: `${last.offsetTop + st.size * 0.12}px`, width: `${st.size * 0.55}px`, height: `${st.size * 0.9}px`,
        opacity: String(on && pout <= 0 ? 1 : 0) });
      node.style.opacity = String(1 - clamp01(pout));
      node.style.translate = `0 ${-pout * 18}px`;
    } };
  }

  if (style === 'track') {
    lines.forEach((line) => {
      const row = el('div', '', node);
      wordSpans(row, line, st.accent);
    });
    const base = st.tracking ?? 0, from = st.trackFrom ?? 0.6;
    return { node, size: st.size, set(t) {
      const p = tin.none ? 1 : tin.p(t), q = tout.none ? 0 : clamp01(tout.p(t));
      node.style.display = t >= tin.at && q < 1 ? 'block' : 'none';
      node.style.letterSpacing = `${base + (1 - clamp01(p)) * from + q * 0.12}em`;
      node.style.opacity = String(clamp01(p * 1.5) * (1 - q));
      node.style.filter = `blur(${(1 - clamp01(p)) * 8 + q * 6}px)`;
    } };
  }

  // blur
  lines.forEach((line) => {
    const row = el('div', '', node);
    wordSpans(row, line, st.accent);
  });
  return { node, size: st.size, set(t) {
    const p = tin.none ? 1 : tin.p(t), q = tout.none ? 0 : tout.p(t);
    node.style.display = t >= tin.at && q < 1 ? 'block' : 'none';
    node.style.opacity = String(clamp01(p * 1.8) * (1 - clamp01(q)));
    node.style.filter = `blur(${(1 - clamp01(p)) * 12 + clamp01(q) * 8}px)`;
    node.style.translate = `0 ${(1 - p) * 24 - q * 14}px`;
  } };
}
