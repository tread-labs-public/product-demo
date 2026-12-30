// The proof: a card that grows out of the last step's part and draws its numbers.
import { FOG, WHITE, key, layer, numbers, phrase, place, px, rim, svg, text } from './mat.mjs';
import { mix, proofBox, ramp, rectMix, seat } from './geometry.mjs';

const SPAN = 737; // px across the card's content
const digits = new Intl.NumberFormat('en-US', { maximumFractionDigits: 12 });
/** A value with its unit: "$19,800", "24 h", "62%". */
export function valueText(value, unit = '') {
  const n = digits.format(Math.abs(value)), sign = value < 0 && n !== '0' ? '\u2212' : '';
  return sign + (/^\p{Sc}$/u.test(unit) ? unit + n : unit === '%' ? `${n}%` : unit ? `${n} ${unit}` : n);
}
export function series({ items, unit }) {
  const values = items.map((d) => d.value), sum = values.reduce((n, v) => n + v, 0), max = Math.max(...values), min = Math.min(...values);
  return { sum, shares: values.map((v) => v / (sum || 1)), bars: values.map((v) => v / (unit === '%' ? Math.max(100, max) : max || 1)),
    points: values.map((v, i) => [(i * SPAN) / (values.length - 1), max === min ? 120 : 232 - ((v - min) * 213) / (max - min)]) };
}

function rows(card, p, carried) {
  const seq = p.kind === 'sequence', allocation = p.kind === 'allocation', { sum, shares, bars } = seq ? {} : series(p);
  const start = allocation ? 236 : 163, stride = Math.min(109, (616 - start) / p.items.length);
  const top = start + (616 - start - stride * p.items.length) * 0.35;
  const total = allocation && !carried ? text(card, valueText(sum, p.unit), 84, 735, numbers) : null;
  const rule = layer(card, `height:1px;width:${SPAN}px;background:#ffffff21`);
  // the whole amount, split into its shares
  const splits = allocation ? shares.map((share, i) => {
    const n = layer(card, `height:6px;border-radius:4px;background:${key(`share-${i}`)}`), left = shares.slice(0, i).reduce((a, b) => a + b, 0);
    return (f) => {
      n.style.width = px(Math.max(0, share * SPAN - 5 * ramp(f, 32, 59)));
      place(n, 68 + left * SPAN, 207, 1, ramp(f, 17, 42));
    };
  }) : [];
  const items = p.items.map((d, i) => {
    const row = layer(card, `width:${SPAN}px;height:84px`), last = i === p.items.length - 1;
    const label = text(row, d.label, seq ? 35 : 34, seq ? 280 : 330, { color: seq ? FOG : WHITE });
    const detail = seq ? text(row, d.detail, 35, 375, { color: last ? key('accent') : WHITE, weight: 520 }) : text(row, valueText(d.value, p.unit), 34, 360, numbers);
    const track = layer(row, `width:${SPAN}px;height:${seq ? 1 : 7}px;background:#ffffff12;border-radius:4px`);
    const bar = layer(row, `width:${px((seq ? 0 : bars[i]) * SPAN)};height:7px;border-radius:4px;background:${key('bar-b')}`);
    const bullet = seq ? text(row, String(i + 1).padStart(2, '0'), 26, 47, { color: key('accent') }) : null;
    return (f) => {
      const a = ramp(f, 19 + i * 5, 39 + i * 5, seat);
      place(row, 68, top + stride * i + (1 - a) * 31, 1, a);
      place(label, seq ? 68 : 0, 0);
      if (bullet) place(bullet, 0, 6);
      place(detail, SPAN - detail.natural, 0, 1, a);
      place(track, 0, 49);
      bar.style.transform = `translateY(49px) scaleX(${ramp(f, 22 + i * 5, 46 + i * 5)})`;
    };
  });
  return (f) => {
    const a = ramp(f, 13, 34, seat);
    if (total) place(total, 65, 100 + (1 - a) * 27, 1, a);
    place(rule, 68, allocation ? 209 : 128, 1, a);
    for (const draw of [...splits, ...items]) draw(f);
  };
}

function trend(card, p) {
  const { points } = series(p), last = p.items.at(-1);
  const value = text(card, valueText(last.value, p.unit), 76, 725, numbers), label = text(card, last.label, 31, 715, { color: FOG });
  for (let i = 0; i < 3; i += 1) place(layer(card, `width:${SPAN}px;height:1px;background:#ffffff13`), 68, 279 + i * 128);
  const chart = layer(card, `left:68px;top:274px;width:${SPAN}px;height:260px`), d = `M${points.map((q) => q.join(' ')).join(' L')}`;
  const plot = svg(chart, 'svg', { width: SPAN, height: 260, style: 'overflow:visible' });
  const fade = svg(plot, 'linearGradient', { id: 'pm-fade', x2: '0%', y2: '100%' });
  svg(fade, 'stop', { style: `stop-color:${key('glow')};stop-opacity:.29` });
  svg(fade, 'stop', { offset: 1, style: `stop-color:${key('glow')};stop-opacity:0` });
  const area = svg(plot, 'path', { d: `${d} L${SPAN} 260 H0Z`, fill: 'url(#pm-fade)' });
  svg(plot, 'path', { d, fill: 'none', style: `stroke:${key('line')}`, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const marks = points.map(([x, y], i) => {
    const dot = layer(chart, `width:17px;height:17px;border-radius:50%;background:${key('dot')};transform-origin:center`);
    const slot = SPAN / points.length, name = text(card, p.items[i].label, 25, slot - 16, { color: FOG });
    const left = 68 + Math.max(i * slot, Math.min((i + 1) * slot - name.natural, x - name.natural / 2));
    return (u) => {
      const a = ramp(u, i / (points.length - 1), i / (points.length - 1) + 0.08, seat);
      place(dot, x - 8.5, y - 8.5, a, a);
      place(name, left, 558, 1, a);
    };
  });
  return (f) => {
    const u = ramp(f, 18, 66), arrived = ramp(f, 53, 72, seat);
    plot.style.clipPath = `inset(-6px ${px(SPAN * (1 - u) - 5)} -6px -6px)`;
    area.style.opacity = String(ramp(f, 43, 70));
    for (const draw of marks) draw(u + 0.08 * ramp(f, 66, 71));
    place(value, 65, 103 + 25 * (1 - arrived), 1, arrived);
    place(label, 68, 199, 1, arrived);
  };
}

/** The total on its way from the app's own type to the card's: starts as wide, as heavy and as closely set. */
function carry(parent, words, { box, color, weight, spacing }) {
  const n = text(parent, words, 84, 735, numbers);
  const dress = (v) => { n.style.fontWeight = String(Math.round(mix(weight, 530, v))); n.style.letterSpacing = `${mix(spacing, 0, v).toFixed(5)}em`; };
  dress(0);
  const first = box.w / n.getBoundingClientRect().width;
  return (t) => {
    const v = ramp(t, 0, 24), scale = mix(first, 1, v);
    dress(v);
    place(n, mix(box.x, proofBox.x + 65, v), mix(box.y + box.h / 2, proofBox.y + 146, v) - Math.sin(Math.PI * v) * 49 - scale * 46, scale);
    n.style.color = `color-mix(in srgb, ${color} ${100 * (1 - ramp(t, 1, 8))}%, white)`;
  };
}

/** from: the box the card grows out of. amount: the total as the last screen shows it, or null. */
export function evidence(stage, { proof, steps }, shot, from, amount) {
  const outer = layer(stage, 'inset:0');
  const surface = layer(outer, 'overflow:hidden;background:#101216;box-shadow:0 36px 91px #000b');
  const card = layer(surface, `width:${proofBox.w}px;height:${proofBox.h}px`);
  const title = text(card, proof.label, 39, 736, { color: FOG, weight: 495 });
  const draw = proof.kind === 'trend' ? trend(card, proof) : rows(card, proof, amount);
  const carried = amount && carry(outer, valueText(series(proof).sum, proof.unit), amount);
  const light = cardLight(outer), edge = rim(outer), say = phrase(outer, proof.caption, 'caption'), fresh = steps.at(-1).action === 'reveal';
  return (f) => {
    const t = f - shot.at, len = shot.end - shot.at, a = ramp(t, 0, 23), end = ramp(t, len - 15, len, (u) => u ** 3), hop = Math.sin(Math.PI * a) * 49;
    const b = rectMix(from, proofBox, a), z = Math.min(b.w / proofBox.w, b.h / proofBox.h);
    b.y -= hop;
    Object.assign(surface.style, { width: px(b.w), height: px(b.h), borderRadius: px(Math.min(34, b.h * 0.18)) });
    place(surface, b.x, b.y, 1, ramp(t, 0, 7));
    place(card, (b.w - proofBox.w * z) / 2, (b.h - proofBox.h * z) / 2, z, ramp(t, 7, 21));
    place(title, 68, 51 + 22 * (1 - a), 1, a);
    draw(t);
    if (carried) carried(t);
    edge(b, 1, 0.67 + 0.33 * Math.sin(a * Math.PI), fresh && t < 8);
    light(t - 23);
    say(t, 12, len + 3, 131, 540);
    place(outer, 0, -210 * end, 1, 1 - end, 6 * end);
  };
}

// The title previews the actual shape of the proof. Values and shares use the chart's own scale.
export function overture(parent, proof) {
  const art = layer(parent, 'inset:0;transform-origin:50% 50%;mask-image:linear-gradient(#000 23%,transparent 44%,transparent 56%,#000 77%)');
  const ink = svg(art, 'svg', { width: 1920, height: 1080, fill: 'none' });
  const n = proof.items.length, { points, shares, bars } = proof.kind === 'sequence' ? {} : series(proof);
  if (proof.kind === 'allocation') {
    let offset = 0;
    for (const [i, share] of shares.entries()) {
      svg(ink, 'circle', { cx: 960, cy: 540, r: 426, pathLength: 1, stroke: key(`share-${i}`, 52),
        'stroke-width': 3, 'stroke-dasharray': `${Math.max(0, share - 0.008)} 1`, 'stroke-dashoffset': -offset });
      offset += share;
    }
    for (let i = 0; i < 120; i += 1) {
      const major = i % 10 === 0;
      svg(ink, 'path', { d: `M960 130v${major ? 38 : 14}`, stroke: key('accent', major ? 67 : 32),
        'stroke-width': major ? 4 : 2, transform: `rotate(${3 * i} 960 540)` });
    }
  } else if (proof.kind === 'trend') {
    svg(ink, 'polyline', { points: points.map(([x, y]) => [80 + 1760 * x / SPAN, 138 + 3.2 * y].join(',')).join(' '),
      stroke: key('line', 42), 'stroke-width': 5, 'stroke-linejoin': 'round' });
  } else {
    const space = 1440 / n;
    for (let i = 0; i < n; i += 1) {
      const x = 240 + (i + 0.5) * space;
      if (bars) {
        const h = bars[i] * 766;
        svg(ink, 'rect', { x: x - space * 0.41, y: 930 - h, width: space * 0.82, height: h, rx: 32, fill: key('bar-b', 11) });
      } else {
        svg(ink, 'path', { d: `M${x} 230v620`, stroke: key('accent', 33), 'stroke-width': 2, 'stroke-dasharray': '4 9' });
        svg(ink, 'circle', { cx: x, cy: 230, r: 16, stroke: key('line', 55), 'stroke-width': 4 });
      }
    }
  }
  return (f, end) => {
    const arrival = ramp(f, -5, 27, seat), leave = ramp(f, end - 19, end - 2);
    place(art, 0, -165 * leave, mix(1.4, 1, arrival), arrival * (1 - leave));
  };
}

// The featured card alone gets one clockwise passage. The full width at half brightness
// is 17% of its perimeter. The light leaves before the figures finish settling.
function cardLight(parent) {
  const { x, y, w, h } = proofBox;
  const canvas = svg(parent, 'svg', { width: w, height: h, style: `position:absolute;left:${x}px;top:${y}px;overflow:visible;filter:drop-shadow(0 0 6px #ce632a99) drop-shadow(0 0 16px #a34a2166)` });
  const gradient = svg(canvas, 'linearGradient', { id: 'pm-rim', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 0, x2: 512, y2: 512 });
  for (const [offset, a] of [[0, 0], [.12, .15], [.25, .5], [.38, .85], [.5, 1], [.62, .85], [.75, .5], [.88, .15], [1, 0]]) {
    svg(gradient, 'stop', { offset, 'stop-color': '#f0a26b', 'stop-opacity': a });
  }
  svg(canvas, 'path', { d: `M34 0H${w - 34}Q${w} 0 ${w} 34V${h - 34}`, stroke: 'url(#pm-rim)', fill: 'none', 'stroke-width': 2 });
  const length = 2 * (w + h - 136) + 68 * Math.PI;
  return (f) => {
    const a = ramp(f, 0, 7) * (1 - ramp(f, 30, 39));
    canvas.style.opacity = String(a);
    gradient.setAttribute('gradientTransform', `translate(${length * (0.102 + f / 138) - 512} 0)`);
  };
}
