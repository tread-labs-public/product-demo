import { createSpark } from './material.mjs';
import { SILVER, blend, ease, figure, label, mix, node, pose, progress as t, px, tone } from './motion.mjs';
import { proofPoint, scaleOf } from './proof.mjs';

/** Which two figures the reply shows: a radar's two highest, else the first two. */
export const leaders = ({ kind, labels, values }) => {
  const order = labels.map((_, i) => i);
  return (kind === 'radar' ? order.sort((a, b) => values[b] - values[a]) : order).slice(0, 2);
};

// Two bars under the reply. The light at each bar's end then flies to its own point on the chart.
export function evidence(stage, parent, proof) {
  const numeric = proof.kind !== 'path';
  const marks = leaders(proof).map((index, k) => {
    const color = (proof.kind === 'ratio') === (k === 1) ? tone('#ff9354') : SILVER; // as the dial colours them
    const share = numeric ? proof.values[index] / scaleOf(proof) : 1;
    const row = node(parent, 'width:855px;height:55px');
    pose(label(row, proof.labels[index], 32, 490, '#dbdddb', 254), 0, 28, 1, 1, 0, 0);
    if (numeric) pose(label(row, figure(proof.values[index], proof.unit), 34, 550, color, 84), 844, 28, 1, 1, 0, 100);
    const track = node(row, 'width:460px;height:9px;border-radius:12px;background:#ffffff10');
    const bar = node(track, `height:9px;border-radius:12px;background:linear-gradient(90deg,${color}78,${color});box-shadow:0 0 21px ${color}50`);
    pose(track, 275, 28, 1, 1, 0, 0);
    const pin = createSpark(row), runner = createSpark(stage), target = proofPoint(proof, index);
    return (f, b, chart, alpha) => {
      const show = t(f, 426 + k * 5, 440 + k * 5, ease.seat), length = share * 460 * t(f, 429 + k * 4, 454 + k * 4, ease.seat);
      const x = 276 + length, y = 422 + k * 67 + 16 * (1 - show);
      bar.style.width = px(length);
      pin({ x, y: 28, size: 8, opacity: show, color });
      pose(row, 57, y, 1, show * alpha, 0, 0);
      const release = t(f, 456 + k * 3, 487 + k * 3, ease.branch);
      const at = blend({ x: b.x + 57 + x, y: b.y + y }, { x: chart.x + (target.x - 280) * chart.z, y: chart.y + (target.y - 278) * chart.z }, release);
      runner({ x: at.x, y: at.y - mix(156, 65, k) * Math.sin(release * Math.PI), color, size: 8.2,
        opacity: t(f, 456 + k * 3, 462 + k * 3) * (1 - t(f, 485 + k * 3, 493 + k * 3)) });
    };
  });
  return (f, b, chart, alpha) => marks.forEach((move) => move(f, b, chart, alpha));
}
