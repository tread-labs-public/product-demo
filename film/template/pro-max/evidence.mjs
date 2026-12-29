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
    const bar = layer(row, `width:${px((seq ? 0 : bars[i]) * SPAN)};height:7px;border-radius:4px;background:linear-gradient(90deg,${key('bar-a')},${key('bar-b')} 78%,${key('bar-c')})`);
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
    const dot = layer(chart, `width:17px;height:17px;border-radius:50%;background:${key('dot')};box-shadow:0 0 22px ${key('glow', 60)};transform-origin:center`);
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
  const surface = layer(outer, 'overflow:hidden;background:radial-gradient(95% 120% at 12% 0%,#202326,#121416 60%,#0d0f11);box-shadow:0 36px 91px #000b');
  const card = layer(surface, `width:${proofBox.w}px;height:${proofBox.h}px`);
  const title = text(card, proof.label, 39, 736, { color: FOG, weight: 495 });
  const draw = proof.kind === 'trend' ? trend(card, proof) : rows(card, proof, amount);
  const carried = amount && carry(outer, valueText(series(proof).sum, proof.unit), amount);
  const edge = rim(outer), say = phrase(outer, proof.caption, 'caption'), fresh = steps.at(-1).action === 'reveal';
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
    say(t, 12, len + 3, 131, 540);
    place(outer, 0, -210 * end, 1, 1 - end, 6 * end);
  };
}
