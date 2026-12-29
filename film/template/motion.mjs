// Shared motion: the influence ease and the cursor's own numbers.

// A speed-0 bezier: progress at normalized time u of a segment whose start key has influence outInf and end key
// inInf (percent) = CSS cubic-bezier(outInf/100, 0, 1 - inInf/100, 1).
export function aeEase(u, outInf, inInf) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  const a = outInf / 100, b = 1 - inInf / 100;
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { // x(s) is monotonic for a, b in [0, 1]; 60 halvings = full double precision
    const s = (lo + hi) / 2;
    if (3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s < u) lo = s; else hi = s;
  }
  const s = (lo + hi) / 2;
  return s * s * (3 - 2 * s);
}

export const ARROW_PX = 67; // the cursor's height on the 1920 px stage
export const PRESS = [[0, 1], [2, 0.955], [3, 0.973], [4, 0.989], [5, 1]]; // a pressed control's scale, by frame from the click

// A value read off [[frame, value], ...] in straight lines, held at both ends.
export function table(points, f) {
  if (f <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i += 1) {
    const [a, v] = points[i - 1], [b, w] = points[i];
    if (f <= b) return v + (w - v) * ((f - a) / (b - a));
  }
  return points.at(-1)[1];
}

const DIP = [[-1, 1], [0, 0.82], [2, 0.82], [3, 1]];
// The cursor's dip and the ring it leaves at [x, y], f frames from its click.
export const clickAt = (f, [x, y]) => ({ dip: table(DIP, f),
  ring: f >= 0 && f <= 12 ? { x, y, r: ARROW_PX * (1 - (1 - f / 12) ** 3), a: 0.45 * (1 - f / 12) } : null });
