// The rules a valid film can still break, measured with the page's own camera and clock.
import { F } from './timing.mjs';
import { camera, corners, H, project, U, W } from './camera.mjs';
import { contrast, luminance } from '../brand.mjs';

const PHONE = 400; // the width, in px, a film is judged at
export function lint(film, index) {
  const errors = [], warnings = [];
  const screen = index.lifts[film.before], action = screen.regions[film.action], result = index.lifts[film.after].regions[film.result];
  const at = (f) => camera(f, screen, action, result);
  if (at(F.cut).z <= at(F.cut - 1).z) errors.push({ code: 'EMBER_GLIDE', shot: 'action', detail: `"${film.action}" is too big to move in on. Name the control itself.` });
  for (const [shot, box, start, end, still] of [['action', action, F.actionLock, F.cursor, F.press], ['result', result, F.lock, F.exit, F.proof]]) {
    const fits = Array.from({ length: end - start }, (_, age) => {
      const b = project(at(start + age), box), c = corners(b, age);
      return c.arm > 0 && Math.min(b.w, b.h) >= U && c.x0 < b.x && c.y0 < b.y && c.x1 >= b.x + b.w - 1 && c.y1 >= b.y + b.h - 1 && c.x1 < W && c.y1 < H;
    });
    if (fits.includes(false)) errors.push({ code: 'EMBER_LOCK', shot, detail: `the four corners do not fit around "${film[shot]}". Name a part of a more ordinary shape.` });
    const px = (v) => +((v * at(still).z * PHONE) / W).toFixed(1);
    if (box.minTextPx && px(box.minTextPx) < 9) warnings.push({ code: 'PHONE_LEGIBLE', shot, detail: `the smallest text in "${film[shot]}" is ${px(box.minTextPx)} px on a ${PHONE} px wide phone (9 or more reads well). Name a smaller part.` });
    if (shot === 'action' && px(box.h) < 16) warnings.push({ code: 'PHONE_LEGIBLE', shot, detail: `"${film.action}" is ${px(box.h)} px high on a ${PHONE} px wide phone (16 or more reads well)` });
  }
  const dark = film.brand ? contrast(luminance(film.brand.accent), 0) : 21;
  if (dark < 3) warnings.push({ code: 'ACCENT_DARK', shot: null, detail: `the accent ${film.brand.accent} is hard to see on black, so the film shows a lighter shade of it` });
  return { errors, warnings };
}
