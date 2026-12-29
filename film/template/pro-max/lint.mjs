import { darkAccent } from '../brand.mjs';
import { destination, project } from './geometry.mjs';
import { plan } from './spec.mjs';

const PHONE = 632 / 1920; // the film's width on a phone held sideways, in CSS px

/** The framing of a film the schema passed, read off the camera the page uses. */
export function lint(film, index) {
  const errors = [], warnings = [];
  const dark = film.brand && darkAccent(film.brand.accent);
  if (dark) (dark.fatal ? errors : warnings).push(dark.issue);
  for (const { id: shot, step } of plan(film).shots) {
    if (!step) continue;
    const view = index.lifts[step.lift], box = view.regions[step.part], lens = destination(view, box, step.action), b = project(box, lens);
    if (b.x < 64 || b.y < 72 || b.x + b.w > 1856 || b.y + b.h > 1008) errors.push({ code: 'PRO_MAX_FRAMING', shot, detail: `"${step.part}" does not fit in the frame` });
    const px = (box.minTextPx ?? Math.min(box.w, box.h)) * lens.z * PHONE;
    if (step.action === 'press' && px < 10) warnings.push({ code: 'PRO_MAX_CONTROL_SIZE', shot, detail: `"${step.part}" reads at ${px.toFixed(1)} px on a phone (at least 10): name a smaller part around the control` });
    if (lens.z < 0.85 * Math.min(1920 / view.w, 1080 / view.h)) warnings.push({ code: 'PRO_MAX_WIDE', shot, detail: `"${step.part}" is so large that the camera backs away from it: name a smaller part` });
  }
  return { errors, warnings };
}
