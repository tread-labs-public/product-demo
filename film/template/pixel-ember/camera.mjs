// The camera, in stage pixels. Pure: the page draws with it and lint measures with it.
import { F } from './timing.mjs';

export const W = 1920, H = 1080, U = 15; // U: the side of one film pixel
export const unit = (v) => Math.min(1, Math.max(0, v));
export const phase = (f, start, end) => unit((f - start) / (end - start));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => t * t * (3 - 2 * t);
export const snap = (n) => Math.round(n / U) * U;
export const center = (box) => [box.x + box.w / 2, box.y + box.h / 2];
export const project = ({ x, y, z }, box) => ({ x: x + z * box.x, y: y + z * box.y, w: z * box.w, h: z * box.h });

const zoom = (camera, scale, [x, y]) => ({ z: camera.z * scale, x: x + (camera.x - x) * scale, y: y + (camera.y - y) * scale });
// Zooming about a point may bare the app's edge. Keep it off screen when it is off screen in the pose `rest`.
const covered = (cam, rest, screen) => {
  const keep = (n, r, extent, side) => (r + side * rest.z >= extent ? Math.max(n, extent - side * cam.z) : r <= 0 ? Math.min(n, 0) : n);
  return { ...cam, x: keep(cam.x, rest.x, W, screen.w), y: keep(cam.y, rest.y, H, screen.h) };
};
const push = (t) => 1 + 0.09 * t ** 1.8;
const arrive = (age) => (age > 14 ? 1 : 1 - 0.055 * Math.exp(-age / 3.6));

// Clamped to the screen's edges where it can be, but always with room for the four corners at their widest pose and,
// for a control, the pointer.
function detail(screen, target, scale, pointer = false) {
  const z = Math.min(scale, (W - 200) / target.w, (H - 200) / target.h);
  const offset = (extent, side, p, length, tail) => {
    const left = extent - side * z, ideal = extent / 2 - (p + length / 2) * z;
    const bounded = left >= 0 ? left / 2 : Math.max(left, Math.min(0, ideal));
    const safe = pointer ? Math.max(100, tail - (length * z) / 2) : 100;
    return Math.max(100 - p * z, Math.min(extent - safe - (p + length) * z, bounded));
  };
  return { x: offset(W, screen.w, target.x, target.w, 185), y: offset(H, screen.h, target.y, target.h, 265), z };
}

export function camera(f, screen, action, result) {
  const proof = detail(screen, result, 4.3);
  // A big pull back from a close button to a wide result would read as a second flash, so the close-up's area is limited.
  const close = detail(screen, action, Math.min(4.3, Math.max(3 * proof.z, Math.sqrt(47000 / (action.w * action.h)))), true);
  const arriving = (age) => covered(zoom(close, arrive(age), center(project(close, action))), close, screen);
  if (f < F.cut) {
    const fit = Math.min((W - 96) / screen.w, (H - 48) / screen.h);
    const z = fit * (1 - 0.085 * (1 - phase(f, F.reveal, F.wide)) ** 2);
    const wide = { z, x: (W - screen.w * z) / 2, y: (H - screen.h * z) / 2 };
    const lead = 1 + 0.065 * phase(f, F.wide, F.push) ** 1.5;
    const from = zoom(wide, lead * push(phase(f, F.push, F.cut)), center(project(wide, action)));
    const t = smooth(phase(f, F.push - 3, F.cut));
    if (!t) return from;
    // Zoom blends in log space, and the position by the same share, so the control travels in a straight line.
    const to = arriving(0);
    const ratio = to.z / from.z;
    const u = Math.abs(ratio - 1) < 1e-6 ? t : (ratio ** t - 1) / (ratio - 1);
    return { x: mix(from.x, to.x, u), y: mix(from.y, to.y, u), z: mix(from.z, to.z, u) };
  }
  if (f < F.release) return arriving(f - F.cut);
  const box = project(close, result);
  // A result far from the button is cut to, not panned to: a pan would cross empty screen.
  if (Math.max(-box.x - box.w, box.x - W, -box.y - box.h, box.y - H) > H / 4) {
    return zoom(proof, 1 + 0.045 * (1 - phase(f, F.release, F.lock - 2)) ** 3, center(project(proof, result)));
  }
  if (f < F.move) return close;
  const t = smooth(phase(f, F.move, F.lock - 2));
  return { x: mix(close.x, proof.x, t), y: mix(close.y, proof.y, t), z: mix(close.z, proof.z, t) };
}

/** Where the pointer's tip rests on a control whose label ends at `labelEnd`: just past the label, or near the control's end when it is narrow. */
export function tip(box, labelEnd) {
  const [cx, cy] = center(box);
  return [snap(Math.min(W - 12 * U, cx + Math.max(0, Math.min(box.w / 2 - 3 * U, labelEnd + 2 * U - cx)))), snap(Math.min(H - 18 * U, cy))];
}

/** The four corner marks around a box, `age` frames after they land: { x0, y0, x1, y1, arm } in stage pixels and film pixels. */
export function corners(box, age) {
  const edge = (n, max) => Math.min(max - 2 * U, Math.max(U, snap(n)));
  let x0 = edge(box.x - 2 * U, W), x1 = edge(box.x + box.w + U, W), y0 = edge(box.y - 2 * U, H), y1 = edge(box.y + box.h + U, H);
  const gap = (age < 2 ? 3 : age < 4 ? 1 : 0) * U;
  const dx = Math.max(0, Math.min(gap, x0 - U, W - 2 * U - x1)), dy = Math.max(0, Math.min(gap, y0 - U, H - 2 * U - y1));
  x0 -= dx; x1 += dx; y0 -= dy; y1 += dy;
  const arm = Math.min(age < 2 ? 2 : box.h >= 220 ? 4 : 3, Math.floor(Math.min(x1 - x0, y1 - y0) / (2 * U)));
  return { x0, y0, x1, y1, arm };
}
