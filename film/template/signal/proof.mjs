// The proof chart, 560 x 560: a radar, a before and after dial, or a path of named steps.
import { MINT, SILVER, clamp, figure, mix, tone } from './motion.mjs';

const NS = 'http://www.w3.org/2000/svg';
const WHITE = '#fbfcfb';
const C = { x: 280, y: 278 };
const radians = Math.PI / 180;
const phase = (p, a, b) => clamp((p - a) / (b - a));
const smooth = (p) => p * p * (3 - 2 * p);
const coast = (p) => 1 - (1 - p) ** 3;
const between = (a, b, u) => ({ x: mix(a.x, b.x, u), y: mix(a.y, b.y, u) });
const polar = (r, deg) => ({ x: C.x + r * Math.cos(deg * radians), y: C.y + r * Math.sin(deg * radians) });
const xy = ({ x, y }) => x.toFixed(2) + ',' + y.toFixed(2);
const line = (pts) => 'M' + pts.map(xy).join('L');
const circlePoint = (i, n, r) => polar(r, -90 + 360 * i / n);
const radarRadius = 166;
const dialStart = 132, dialSpan = 276, outer = 231;
const stepPoint = (i, n) => ({ x: 88 + (i % 2) * 54, y: 278 + (i - (n - 1) / 2) * Math.min(198, 412 / (n - 1)) });

export const scaleOf = ({ kind, values, max = 100 }) => (kind === 'radar' ? max : Math.max(...values));
export const RADAR_R = radarRadius;

/** Where figure i sits on the finished chart. */
export function proofPoint(proof, i) {
  if (proof.kind === 'path') return stepPoint(i, proof.labels.length);
  const share = proof.values[i] / scaleOf(proof);
  return proof.kind === 'radar' ? circlePoint(i, proof.labels.length, radarRadius * share) : polar(i ? outer : outer - 25, dialStart + dialSpan * share);
}

function svg(parent, tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  parent.appendChild(el);
  return el;
}
function path(parent, stroke, width, d, alpha = 1) {
  return svg(parent, 'path', { d, fill: 'none', stroke, 'stroke-width': width, 'stroke-opacity': alpha,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
}
function text(parent, x, y, value, size, weight, fill, anchor = 'middle') {
  const node = svg(parent, 'text', { x, y, 'text-anchor': anchor, 'font-size': size, 'font-weight': weight,
    fill, 'letter-spacing': '-.035em' });
  node.textContent = value;
  return node;
}
function move(node, p, opacity = 1) {
  node.setAttribute('transform', 'translate(' + xy(p) + ')');
  node.setAttribute('opacity', opacity);
}
function pin(parent, color, r) {
  const root = svg(parent, 'g');
  const glow = svg(root, 'g');
  for (let i = 1; i <= 9; ++i) svg(glow, 'circle', { r: r * (1.1 + i * .53), fill: color, opacity: .16 / i });
  svg(root, 'circle', { r, fill: color });
  svg(root, 'circle', { r: r * .48, fill: WHITE });
  return (pt, opacity, heat) => {
    move(root, pt, opacity);
    glow.setAttribute('opacity', heat);
  };
}

function radar(root, proof) {
  const { labels, values, unit } = proof, scale = scaleOf(proof), AMBER = tone('#ff8537');
  const N = labels.length, axis = (i, fraction) => circlePoint(i, N, fraction * radarRadius);
  const guides = svg(root, 'g');
  const vertices = labels.map((_, i) => axis(i, 1));
  const poly = (ratio) => line(vertices.map((_, i) => axis(i, ratio))) + 'Z';
  for (const k of [.25, .5, .75, 1]) path(guides, '#d9dedc', k === 1 ? 1.7 : 1.1, poly(k), k === 1 ? .24 : .13);
  const ticks = [];
  vertices.forEach((point, i) => {
    path(guides, '#dde3df', 1.2, line([C, point]), .23);
    const tangent = (i * 360 / N) * radians;
    for (let k = 1; k <= 10; ++k) {
      const pt = axis(i, k / 10), len = k % 5 === 0 ? 5 : 2;
      const a = (s) => ({ x: pt.x + Math.cos(tangent) * s, y: pt.y + Math.sin(tangent) * s });
      ticks.push(line([a(-len), a(len)]));
    }
  });
  path(guides, '#e8eceb', 1.1, ticks.join(''), .34);
  const fill = svg(root, 'path', { fill: AMBER, 'fill-opacity': .145 });
  const contour = path(root, AMBER, 3.2, '');
  const rays = values.map(() => path(root, AMBER, 1.4, '', .65));
  const pins = values.map(() => pin(root, AMBER, 5.8));
  const pen = pin(root, tone('#ffb36c'), 4.8);
  const rows = labels.map((label, i) => {
    const g = svg(root, 'g');
    const direction = axis(i, 1);
    const side = Math.abs(direction.x - C.x) > 136;
    const at = side ? { x: direction.x < C.x ? 60 : 500, y: direction.y - 5 } : axis(i, 1.37);
    const title = text(g, 0, -8, label, 22, 490, '#dedfdf');
    const width = title.getComputedTextLength();
    const limit = side ? 111 : 156;
    if (width > limit) { title.setAttribute('textLength', limit); title.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    const last = figure(values[i], unit), number = text(g, 0, 30, last, 34, 570, tone('#ff9b51'));
    number.setAttribute('font-size', Math.min(34, 34 * 118 / number.getComputedTextLength()));
    return { g, at, number, digits: String(values[i]).split('.')[1]?.length ?? 0 };
  });
  return (p, textAlpha) => {
    const intro = coast(phase(p, 0, .38));
    const s = .9 + .1 * intro;
    guides.setAttribute('transform', 'translate(' + xy(C) + ') scale(' + s + ') translate(-280,-278)');
    guides.setAttribute('opacity', intro);
    const pts = values.map((value, i) => {
      const delay = .29 * i / N;
      const a = smooth(phase(p, .05 + delay, .5 + delay));
      const pt = axis(i, value / scale * a);
      const { g, at, number, digits } = rows[i];
      const labelIn = coast(phase(p, .06 + delay, .29 + delay));
      move(g, { x: at.x, y: at.y + (1 - labelIn) * 12 }, labelIn * textAlpha);
      number.textContent = figure(value * a, unit, digits);
      rays[i].setAttribute('d', line([C, pt]));
      pins[i](pt, clamp(a * 5), .21 + .79 * Math.sin(a * Math.PI));
      return pt;
    });
    const n = smooth(phase(p, .18, .83)) * N, i = Math.min(N - 1, Math.floor(n));
    const tip = between(pts[i], pts[(i + 1) % N], n - i);
    contour.setAttribute('d', n === 0 ? '' : line([...pts.slice(0, i + 1), tip]));
    fill.setAttribute('d', line(pts) + 'Z');
    fill.setAttribute('opacity', smooth(phase(p, .44, .83)));
    pen(tip, smooth(phase(p, .18, .25)) * (1 - smooth(phase(p, .77, .87))), 1);
  };
}

function ratio(root, { labels, values }) {
  const colours = [SILVER, tone('#ff8537')];
  const guides = svg(root, 'g');
  const tickLines = [];
  for (let i = 0; i <= 72; ++i) {
    const a = dialStart + dialSpan * i / 72;
    tickLines.push(line([polar(i % 6 ? 253 : 246, a), polar(258, a)]));
  }
  path(guides, '#c5c3c5', 1.5, tickLines.join(''), .44);
  const arc = (r, p) => 'M' + xy(polar(r, dialStart)) + 'A' + r + ',' + r + ' 0 ' +
    (dialSpan * p > 180 ? '1' : '0') + ',1 ' + xy(polar(r, dialStart + dialSpan * p));
  const rings = colours.map((color, i) => {
    const r = i ? outer : outer - 25;
    path(guides, '#ceced4', 11.5, arc(r, 1), .18);
    return { r, bar: path(root, color, 12.5, ''), tip: pin(root, color, 10) };
  });
  const legend = svg(root, 'g');
  const a = text(legend, 243, 355, labels[0], 28, 490, colours[0], 'end');
  const b = text(legend, 317, 355, labels[1], 28, 490, colours[1], 'start');
  for (const node of [a, b]) if (node.getComputedTextLength() > 137) {
    node.setAttribute('textLength', 137); node.setAttribute('lengthAdjust', 'spacingAndGlyphs');
  }
  path(legend, '#d7d7d7', 2.3, 'M259,345H300M289,334L300,345L289,356');
  const result = values[1] / values[0];
  const size = Math.min(147, 440 / Math.max(3, result.toFixed(1).length));
  const number = text(root, 280, 303, '', size, 580, WHITE);
  const amount = svg(number, 'tspan');
  svg(number, 'tspan', { 'font-size': '.66em', 'font-weight': 410, dx: 4 }).textContent = '×';
  return (p) => {
    guides.setAttribute('opacity', smooth(phase(p, 0, .27)));
    const e = smooth(phase(p, .11, .81));
    const value = mix(1, result, e);
    amount.textContent = value.toFixed(value < .1 ? 2 : 1);
    number.setAttribute('opacity', coast(phase(p, .02, .2)));
    legend.setAttribute('opacity', smooth(phase(p, .14, .34)));
    rings.forEach(({ r, bar, tip }, i) => {
      const u = smooth(phase(p, .08 + .05 * i, .63 + .21 * i));
      const q = u * values[i] / Math.max(...values);
      bar.setAttribute('d', q === 0 ? '' : arc(r, q));
      tip(polar(r, dialStart + dialSpan * q), clamp(u * 10), .24 + .76 * Math.sin(Math.PI * u));
    });
  };
}

function route(root, { labels }) {
  const AMBER = tone('#ff8537');
  const points = labels.map((_, i) => stepPoint(i, labels.length));
  const links = points.slice(1).map((b, i) => {
    const a = points[i], mid = (a.y + b.y) / 2;
    const d = 'M' + xy(a) + 'C' + a.x + ',' + mid + ' ' + b.x + ',' + mid + ' ' + xy(b);
    path(root, '#efedeb', 2, d, .14);
    const stroke = path(root, AMBER, 2.7, d);
    stroke.setAttribute('pathLength', '1');
    stroke.setAttribute('stroke-dasharray', '1 1');
    return stroke;
  });
  const pen = pin(root, AMBER, 6);
  const stops = points.map((pt, i) => {
    const color = i === points.length - 1 ? MINT : AMBER;
    svg(root, 'circle', { cx: pt.x, cy: pt.y, r: 15, fill: 'none', stroke: color, 'stroke-opacity': .6, 'stroke-width': 1.3 });
    const row = text(root, pt.x + 36, pt.y + 11, labels[i], 35, 530, WHITE, 'start');
    const available = 554 - pt.x - 36;
    if (row.getComputedTextLength() > available) {
      row.setAttribute('textLength', available); row.setAttribute('lengthAdjust', 'spacingAndGlyphs');
    }
    return { pt, row, dot: pin(root, color, 7) };
  });
  return (p) => {
    const n = phase(p, .07, .7) * links.length;
    links.forEach((link, i) => {
      const q = smooth(clamp(n - i));
      link.setAttribute('stroke-dashoffset', 1 - q);
      if (q > 0 && q < 1) pen(link.getPointAtLength(q * link.getTotalLength()), 1, .9);
    });
    if (n === Math.floor(n)) pen(points[Math.floor(n)], 0, 0);
    stops.forEach(({ pt, row, dot }, i) => {
      const start = .07 + .63 * i / links.length;
      const u = coast(phase(p, start, start + .17));
      dot(pt, u, .34 + .66 * Math.sin(Math.PI * u));
      move(row, { x: 16 * (1 - u), y: 0 }, u);
    });
  };
}

export function createProof(parent, proof) {
  const root = svg(parent, 'svg', { width: 560, height: 560, viewBox: '0 0 560 560', 'aria-hidden': 'true' });
  root.style.cssText = 'display:block;position:absolute;left:0;top:0;font-family:"Film Inter",sans-serif;font-variant-numeric:tabular-nums;pointer-events:none';
  const seek = { radar, ratio, path: route }[proof.kind](root, proof);
  const set = (p, textAlpha = 1) => {
    root.style.opacity = String(smooth(phase(p, 0, .14)));
    seek(clamp(p), textAlpha);
  };
  set(0);
  return set;
}
