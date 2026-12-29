// The page: two whole screens of the app under one camera, and the pixel layers over them. On `release` the second
// screen takes the first one's place without the camera moving, so only the app changes.
import { backdrop, loadLifts, region, rgba } from '../parts.mjs';
import { buildIndex } from '../spec.mjs';
import { loadProject } from '../project.mjs';
import { camera, project } from './camera.mjs';
import { closing, lock, opening, pointer } from './graphics.mjs';
import { palette } from './palette.mjs';
import { begin, element, end, init, ui } from './px.mjs';
import { emberCues } from './sfx.mjs';
import { beatsOf, validate } from './spec.mjs';
import { F, FPS } from './timing.mjs';
import { typography } from './type.mjs';

const check = (issues) => { if (issues.length) throw new Error(issues.map(({ code, detail }) => `${code}: ${detail}`).join(' | ')); };

// The box round what a part shows. A heading or paragraph is as wide as its column, so when it paints nothing of its
// own the corners go round its words. The box on the page is the lift's own size until the camera first moves.
function wordsOf(node, box) {
  const css = getComputedStyle(node), range = document.createRange();
  if (css.backgroundImage !== 'none' || css.boxShadow !== 'none' || rgba(css.backgroundColor)[3] || css.borderWidth !== '0px') return box;
  range.selectNodeContents(node);
  const own = node.getBoundingClientRect(), r = range.getBoundingClientRect();
  const x0 = Math.max(own.left, r.left), y0 = Math.max(own.top, r.top), w = Math.min(own.right, r.right) - x0, h = Math.min(own.bottom, r.bottom) - y0;
  return w > 0 && h > 0 ? { ...box, x: box.x + x0 - own.left, y: box.y + y0 - own.top, w, h } : box;
}

export async function boot(stage) {
  const { film, brand } = await loadProject();
  check(validate(film));
  const colours = palette(brand.accent);
  init(stage, colours);
  const lifts = await loadLifts(`/project/${film.lifts ?? 'lifts'}`);
  const screen = async (name) => {
    const host = element('div', 'ember-app', ui), { root, meta } = await lifts.part(host, name);
    if (root) backdrop(host, root.querySelector('[data-lift-root]'));
    return { host, root, meta };
  };
  const [before, after] = await Promise.all([screen(film.before), screen(film.after)]);
  const index = buildIndex(lifts.report, { [film.before]: before.meta, [film.after]: after.meta });
  check(validate(film, index));
  const size = index.lifts[film.before], action = size.regions[film.action];
  const result = wordsOf(region(after.root, film.result), index.lifts[film.after].regions[film.result]);
  const type = await typography(film, brand, colours), control = region(before.root, film.action), button = control.style, own = button.getPropertyValue('scale');
  const label = document.createRange();
  label.selectNodeContents(control);
  const labelEnd = action.x + label.getBoundingClientRect().right - control.getBoundingClientRect().left;

  function seek(t) {
    const exact = Math.max(0, Math.min(t * FPS, F.end - 1)), f = Math.floor(exact + 1e-6);
    const cam = camera(exact, size, action, result), shown = f >= F.reveal && f < F.plate ? (f < F.release ? before : after) : null;
    const box = project(cam, f < F.release ? action : result);
    for (const { host } of [before, after]) {
      host.style.display = shown?.host === host ? 'block' : 'none';
      host.style.transform = `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`;
    }
    button.setProperty('scale', f >= F.press ? '.94' : own, 'important');
    begin();
    opening(f, film.symbol, box, colours.cream);
    if (f >= F.actionLock && f < F.cursor) lock(box, f - F.actionLock);
    if (f >= F.lock && f < F.exit) lock(box, f - F.lock);
    pointer(f, project(cam, action), cam.x + cam.z * labelEnd, colours.cream);
    closing(f, film.symbol, box);
    type(f);
    end(exact / FPS);
  }
  seek(0);
  const { chrome, platform } = lifts.report;
  return { duration: F.end / FPS, fps: FPS, seek, beats: beatsOf(film), poster: F.hookStill, cues: emberCues(film), degraded: lifts.degraded,
    ...(chrome ? { lift: { chrome, platform } } : {}) };
}
