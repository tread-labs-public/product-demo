// Camera and easing on the 1920 x 1080 stage. Pure, so lint reads the framing the page draws.
export const clamp = (u) => Math.min(1, Math.max(0, u));
export const mix = (a, b, u) => a + (b - a) * u;
export const glide = (u) => u * u * u * (10 + u * (6 * u - 15));
export const seat = (u) => 1 - (1 - u) ** 4;
export const ramp = (f, a, b, curve = glide) => curve(clamp((f - a) / (b - a)));
/** The frame of its step a layer starts to land on. After a cut the camera arrives first, so the landing is seen. */
export const layerAt = (i, first) => (first ? -9 : 24) + i * 3;
/** How far a control is pressed, f frames from its touch: four frames down, eight back up. */
export const press = (f) => ramp(f, -4, 0) * (1 - ramp(f, 0, 8));
export const center = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export const grow = (b, p) => ({ x: b.x - p, y: b.y - p, w: b.w + p * 2, h: b.h + p * 2 });
export const rectMix = (a, b, u) => Object.fromEntries(['x', 'y', 'w', 'h'].map((k) => [k, mix(a[k], b[k], u)]));

/** The camera that fits a whole screen on the stage. */
export function screen({ w, h }) {
  const z = Math.min(1920 / w, 1080 / h);
  return { x: (1920 - w * z) / 2, y: (1080 - h * z) / 2, z };
}
/** A box of the app as the camera puts it on the stage, scaled about its own middle. */
export const project = (b, { x, y, z }, scale = 1) => (
  { x: x + z * (b.x + (b.w * (1 - scale)) / 2), y: y + z * (b.y + (b.h * (1 - scale)) / 2), w: b.w * z * scale, h: b.h * z * scale });

/** The part sits below the caption (0) or in the opposite half of the stage (1 right, -1 left). */
export function destination(view, box, action = 'inspect', reading = false) {
  const c = center(box), side = c.x >= view.w * 0.49 ? 1 : -1;
  // a bright button blown up as far as text can go would flash as it crosses the frame, so its area is capped
  const limit = action === 'press' ? Math.sqrt(97000 / (box.w * box.h)) : Infinity;
  const max = view.mode === 'image' ? 1.5 : 4.65;
  if (action === 'press' || (action === 'reveal' && box.w > box.h * 1.3)) {
    const [width, height, y] = action === 'press' ? [1540, 664, 635] : reading ? [1760, 920, 540] : [1656, 740, 625];
    const z = Math.min(max, width / box.w, height / box.h, limit);
    return { x: 960 - z * c.x, y: y - z * c.y, z, side: 0 };
  }
  const z = Math.min(max, (side > 0 ? 926 : 930) / box.w, 660 / box.h);
  return { x: 960 + side * 385 - z * c.x, y: 540 - z * c.y, z, side };
}
/** Between two cameras. The pan follows the zoom, so the part never backtracks on the way. */
export function travel(a, b, u) {
  if (u === 0) return a;
  if (u === 1) return b;
  const z = a.z * (b.z / a.z) ** u, k = Math.abs(a.z - b.z) < 1e-6 ? u : (z - a.z) / (b.z - a.z);
  return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z };
}
export const proofBox = Object.freeze({ x: 912, y: 213, w: 873, h: 654 });
