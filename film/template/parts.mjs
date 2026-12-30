// Lifted parts inside a film: loading a lift set, finding named regions, region masks, the digit roll and each part's
// app surface. DOM only; every setter is a pure function of its arguments.
import { TYPED, loadPart } from './mount.mjs';

// A lift set behind its report: a missing report or part, or a report that recorded failures, throws. part(host, name)
// mounts one part; degraded lists the parts that fell back to their reference image.
export async function loadLifts(base) {
  const res = await fetch(`${base}/lift-report.json`);
  if (!res.ok) throw new Error(`LIFT_MISSING: ${base}/lift-report.json`);
  const report = await res.json();
  if (report.failures?.length) throw new Error(`LIFTS_FAILED: ${report.failures.join(' | ')}`);
  const degraded = [];
  const part = (host, name) => {
    const m = report.lifts[name]?.mode;
    if (!m) throw new Error(`LIFT_MISSING: ${name} in ${base}/lift-report.json`);
    if (m !== 'lift' && m !== 'image') throw new Error(`LIFT_FAILED: ${name} is "${m}" in lift-report.json`);
    if (m === 'image' && !degraded.includes(name)) degraded.push(name);
    return loadPart(host, `${base}/${name}`, m);
  };
  return { report, part, degraded };
}

// The element a lift marked as part `name`. { part, text } names a word inside a part's running text: a DOM Range over
// the one place the part's shown text reads `text` (spaces collapsed). Words in a field give the whole field: the letters
// in it have no boxes of their own. No match, or more than one, throws.
export function region(root, name) {
  if (name && typeof name === 'object') return textRange(region(root, name.part), name.text, `part "${name.part}"`);
  const n = root.querySelector(`[data-lift-part~="${name}"]`);
  if (!n) throw new Error(`REGION_MISSING: ${name}`);
  return n;
}
function textRange(node, text, label = 'the part') {
  const at = []; // every shown character of node's text as [text node, offset]; a run of spaces is one
  let s = '';
  const field = (n) => /^(input|textarea)$/.test(n?.localName);
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let t = walk.currentNode; t; t = walk.nextNode()) {
    const el = t.nodeType === 3 ? t.parentElement : t;
    if (!el?.getClientRects().length) continue; // hidden: display none
    const data = t.nodeType === 3 ? (field(el) ? '' : t.data) : field(t) && TYPED.test(t.type) ? ` ${t.value} ` : '';
    for (let i = 0; i < data.length; i += 1) {
      const sp = /\s/.test(data[i]);
      if (sp && (!s || s.endsWith(' '))) continue;
      s += sp ? ' ' : data[i];
      at.push([t, i]);
    }
  }
  const want = String(text).replace(/\s+/g, ' ').trim();
  const hits = [];
  for (let i = want ? s.indexOf(want) : -1; i >= 0; i = s.indexOf(want, i + 1)) hits.push(i);
  if (hits.length !== 1) {
    throw new Error(`${hits.length ? 'REGION_TEXT_AMBIGUOUS' : 'REGION_TEXT_MISSING'}: "${want}" matches ${hits.length} places in ${label} (it reads "${s.trim().slice(0, 120)}"): name a run of its text that is there once`);
  }
  const [a, z] = [at[hits[0]], at[hits[0] + want.length - 1]];
  const range = document.createRange();
  if (field(a[0])) range.setStartBefore(a[0]); else range.setStart(a[0], a[1]);
  if (field(z[0])) range.setEndAfter(z[0]); else range.setEnd(z[0], z[1] + 1);
  return range;
}

// Shows only the given regions of an overlay lift, each at its own alpha (one mask layer per region).
// display, not visibility: the lift shell's all:initial resets inherited visibility. invert masks the base under a
// crossfade with the complement, pixel for pixel, so the stage can add the two (plus-lighter) into a true dissolve.
export function setMask(host, regions, invert = false) {
  const live = regions.filter((r) => r.a > 0);
  if (invert) { // the base under a crossfade: all of it, less each region by its alpha (subtract: 1 - a)
    if (!live.length) { host.style.maskImage = 'none'; return; }
    const M = 100; // past the box, unclipped: the base keeps its own edges and overflow up to 100 px
    const full = { box: { x: -M, y: -M, w: host.offsetWidth + 2 * M, h: host.offsetHeight + 2 * M }, a: 1 };
    const layers = [full, ...live];
    host.style.maskImage = layers.map((r) => `linear-gradient(rgba(0,0,0,${r.a}), rgba(0,0,0,${r.a}))`).join(', ');
    host.style.maskSize = layers.map((r) => `${r.box.w}px ${r.box.h}px`).join(', ');
    host.style.maskPosition = layers.map((r) => `${r.box.x}px ${r.box.y}px`).join(', ');
    host.style.maskRepeat = 'no-repeat';
    host.style.maskClip = 'no-clip';
    // The regions add up first: padded regions can overlap, and exclude would show the base again where two meet.
    host.style.maskComposite = layers.map((_, i) => (i ? 'add' : 'subtract')).join(', ');
    return;
  }
  host.style.display = live.length ? 'block' : 'none';
  if (!live.length) return;
  host.style.maskImage = live.map((r) => `linear-gradient(rgba(0,0,0,${r.a}), rgba(0,0,0,${r.a}))`).join(', ');
  host.style.maskSize = live.map((r) => `${r.box.w}px ${r.box.h}px`).join(', ');
  host.style.maskPosition = live.map((r) => `${r.box.x}px ${r.box.y}px`).join(', ');
  host.style.maskRepeat = 'no-repeat';
  // Unclipped like the base's, so a region in a rounded corner shows the after-state's card shadow there too (Chrome
  // clips a border-box mask to the corner's curve), and the two add up to one shadow.
  host.style.maskClip = 'no-clip';
}

// A text element -> one clipped column per character of `to`; digit columns hold 3 turns of 0-9 so each
// rolls from its `from` digit past one full turn to its `to` digit (position d0 + n x progress, in
// steps). The element must read `from` or `to`, and both strings must share their non-digit characters.
// Fonts with kerning or digits of unequal width: each column is held at its character's own width in `to`.
// Throws if the split still moves the text.
export function rollDigits(node, ...ends) {
  const nb = (s) => s.replace(/ /g, '\u00a0'); // a column would collapse a plain space
  const [from, to] = ends.map(nb), text = nb(node.textContent.trim());
  const shape = (s) => s.replace(/\d/g, '0');
  if ((text !== to && text !== from) || shape(from) !== shape(to)) {
    throw new Error(`ROLL_SPLIT: reads "${node.textContent}" (want "${from}" or "${to}", same shape)`);
  }
  const range = document.createRange();
  range.selectNodeContents(node);
  const before = range.getBoundingClientRect(), was = text === to;
  node.style.whiteSpace = 'nowrap'; // inline-block columns: a sub-pixel overflow must not wrap the last one
  node.textContent = to;
  let i0 = 0;
  const widths = [...to].map((ch) => { range.setStart(node.firstChild, i0); range.setEnd(node.firstChild, i0 += ch.length); return range.getBoundingClientRect().width; });
  range.selectNodeContents(node);
  const after = range.getBoundingClientRect();
  node.textContent = '';
  const line = document.createElement('div'); // `normal` has no number: the height of a line set in it
  line.textContent = '0';
  node.append(line);
  const lh = parseFloat(getComputedStyle(node).lineHeight) || line.offsetHeight;
  line.remove();
  node.style.lineHeight = `${lh}px`;
  const step = Math.ceil(lh); // whole pixels: at a fraction, Chrome draws a digit further down the strip off its line
  const cols = [];
  [...to].forEach((ch, i) => {
    const col = document.createElement('span');
    col.style.cssText = `display:inline-block;vertical-align:top;height:${lh}px;overflow:hidden`;
    const strip = document.createElement('span');
    strip.style.display = 'block';
    if (/\d/.test(ch)) {
      for (let k = 0; k < 30; k += 1) {
        const d = document.createElement('span');
        d.style.cssText = `display:block;height:${step}px`;
        d.textContent = String(k % 10);
        strip.append(d);
      }
      const d0 = Number(from[i]);
      cols.push({ strip, d0, n: ((Number(ch) - d0 + 10) % 10) + 10 });
    } else strip.textContent = ch;
    col.append(strip);
    node.append(col);
  });
  const moved = () => {
    const l = node.firstChild.getBoundingClientRect().left, r = node.lastChild.getBoundingClientRect().right;
    return Math.abs(l - after.left) > 0.5 || Math.abs(r - after.right) > 0.5;
  };
  if (moved()) {
    // clip-path, not overflow: a digit wider than its column keeps its sides
    [...node.children].forEach((col, i) => { col.style.width = `${widths[i]}px`; col.style.overflow = 'visible'; col.style.clipPath = 'inset(0 -0.3em)'; });
  }
  if (moved() || (was && Math.abs(after.width - before.width) > 0.5)) {
    throw new Error(`ROLL_SPLIT: "${to}" cannot roll without moving its text, as when part of it is set in another size or it wraps. Name a part that holds only the number, or use a pop or rack reveal`);
  }
  return { step, cols };
}

// Any CSS colour the browser takes (oklch and color() too) as [r, g, b, alpha 0 to 1].
let ctx; // made on first use: Node imports this module too
export function rgba(colour) {
  ctx ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b, a / 255];
}

// The app surface under a lift's root, painted on its host beneath the shadow tree, so no lifted part is see-through.
// The capture keeps the root's ancestors as display:contents stand-ins, which paint nothing but still compute their
// styles: their background colours, composited top down on the browser's white, are the colour the app painted under
// the root. A root with a silhouette of its own (corner radii, clip-path) keeps it; a cut-out (a table, a grid) takes
// the corner radii of the nearest stand-in that paints. A root in its own opaque colour needs nothing.
// Colours only: an ancestor's background image (a gradient tint) is left out of the surface.
export function backdrop(host, root) {
  const bg = (n) => rgba(getComputedStyle(n).backgroundColor);
  const cs = getComputedStyle(root), own = bg(root)[3] === 1;
  if (own && cs.opacity === '1' && cs.filter === 'none' && cs.maskImage === 'none') return;
  const chain = [];
  for (let n = root.parentElement; n && !n.hasAttribute('data-lift-shell'); n = n.parentElement) chain.unshift(n);
  let c = [255, 255, 255];
  for (const n of chain) { const [r, g, b, a] = bg(n); c = [r, g, b].map((x, i) => x * a + c[i] * (1 - a)); }
  const card = !own && cs.borderRadius === '0px' && cs.clipPath === 'none' // a root in its own colour keeps its own box
    && chain.reverse().find((n) => !/^lift-(body|html)$/.test(n.localName) && bg(n)[3] > 0);
  Object.assign(host.style, { backgroundColor: `rgb(${c.map(Math.round).join(', ')})` },
    card ? { borderRadius: getComputedStyle(card).borderRadius, overflow: 'hidden' } : { borderRadius: cs.borderRadius, clipPath: cs.clipPath });
}
