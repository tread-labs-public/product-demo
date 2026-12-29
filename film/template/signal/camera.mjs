// The app's four screens and the camera over them. One screen shows at a time; the cuts between them hide under a press,
// a tab or the typed line.
import { luminance } from '../brand.mjs';
import { backdrop, loadLifts, region, rgba } from '../parts.mjs';
import { buildIndex } from '../spec.mjs';
import { PRESS, validate } from './spec.mjs';
import { blend, center, ease, mix, node, progress as time, pulse, px, tone } from './motion.mjs';

const project = ({ x, y, z }, b) => ({ x: x + z * b.x, y: y + z * b.y, w: b.w * z, h: b.h * z });
const fitOf = ({ w, h }) => Math.min(1920 / w, 1080 / h);
/** How far the camera goes in on a part: until it fills `share` of the lift's width, at most `max` times. */
export const ZOOM = { source: [3.65, .41], choice: [2.93, .36], draft: [2.67, .7] };
export const zoomOf = (role, size, b) => Math.max(1, Math.min(ZOOM[role][0], ZOOM[role][1] * size.w / b.w));
export const scaleOf = (role, size, b) => fitOf(size) * zoomOf(role, size, b);

// Magnification changes in log space, so the push has an even speed. target lands at (x, y) when a is 1.
function lens({ size }, target, scale, a, x = 960, y = 540) {
  const base = fitOf(size), c = center(target), z = base * scale ** a;
  return { x: mix(960 + base * (c.x - size.w / 2), x, a) - z * c.x, y: mix(540 + base * (c.y - size.h / 2), y, a) - z * c.y, z };
}

async function mount(stage, lifts, ref) {
  const host = node(stage, 'transform-origin:0 0;overflow:hidden');
  const { root, meta } = await lifts.part(host, ref.lift);
  Object.assign(host.style, { width: px(meta.clip.w), height: px(meta.clip.h) });
  const top = root.querySelector('[data-lift-root]'), target = region(root, ref.part);
  backdrop(host, top);
  Object.assign(host.style, { borderRadius: '0', clipPath: 'none' });
  const surface = host.style.backgroundColor || getComputedStyle(top).backgroundColor;
  const hex = `#${rgba(surface).slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const boxes = Object.fromEntries(Object.entries(meta.parts).map(([k, v]) => [k, v.box]));
  const original = target.style.cssText, inline = getComputedStyle(target).display === 'inline';
  const press = (p) => {
    if (inline) return 1;
    const s = 1 - p * .285;
    target.style.cssText = original;
    if (p > 0) for (const [k, v] of [['transform-origin', '50% 50%'], ['scale', String(s)], ['filter', `brightness(${1 + .36 * p})`]]) target.style.setProperty(k, v, 'important');
    return s;
  };
  return { ref, host, target, size: meta.clip, surface, glare: luminance(hex), boxes, press, focus: boxes[ref.part] };
}

// The filled field's own type, so the film's typed line can hand over to it in place. null when the part does not hold
// the instruction: the line then fades where it is.
function fieldOf({ target, focus }, instruction) {
  if (!(target.value ?? target.textContent).includes(instruction)) return null;
  const cs = getComputedStyle(target), size = parseFloat(cs.fontSize), top = parseFloat(cs.paddingTop) + parseFloat(cs.borderTopWidth);
  return { size, x: parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth),
    y: target.localName === 'textarea' ? top + (parseFloat(cs.lineHeight) || size * 1.21) / 2 : focus.h / 2 };
}

export async function camera(stage, film, base) {
  const lifts = await loadLifts(base);
  const names = Object.keys(lifts.report.lifts), read = async (n) => (await fetch(`${base}/${n}/parts.json`)).json();
  const errors = validate(film, buildIndex(lifts.report, Object.fromEntries(await Promise.all(names.map(async (n) => [n, await read(n)])))));
  if (errors.length) throw new Error(errors.map((e) => `${e.code}: ${e.detail}`).join('\n'));
  const gate = node(stage, 'width:1920px;height:1080px;overflow:hidden');
  const screens = {};
  for (const [role, ref] of Object.entries(film.screens)) screens[role] = await mount(gate, lifts, ref);
  const { source, profile, choice, draft } = screens, all = Object.values(screens);
  const field = fieldOf(draft, film.instruction);
  const pushed = (role, x, y) => { const s = screens[role]; return lens(s, s.focus, zoomOf(role, s.size, s.focus), 1, x, y); };
  const actionBox = project(pushed('source', 1010, 548), source.focus);
  const glow = tone('#ff8129');
  const focusStep = node(stage, `border-radius:13px;box-shadow:inset 0 0 0 2px ${tone('#f88d45')}aa,inset 0 0 30px ${glow}29,0 0 23px ${glow}2e`);
  const tab = (s) => s.ref.step && project(lens(s, s.focus, 1, 0), s.boxes[s.ref.step]);
  const before = tab(profile), after = tab(choice);

  return { report: lifts.report, seek(f) {
    // one lit tab slides across the cut between the two screens
    if (before && after) {
      const step = blend(before, after, time(f, 582, 594, ease.branch));
      Object.assign(focusStep.style, { width: px(step.w), height: px(step.h), left: px(step.x), top: px(step.y),
        opacity: String(time(f, 570, 580) * (1 - time(f, 595, 603))) });
    } else focusStep.style.display = 'none';
    const appIn = time(f, 68, 88), appOut = time(f, 737, 756);
    const branch = time(f, 100, 119) * (1 - time(f, 160, 177));
    const change = time(f, 206, 213) * (1 - time(f, 214, 233));
    const focus = time(f, 206, 214) * (1 - time(f, 536, 551));
    const edit = time(f, 633, 645) * (1 - time(f, 704, 729));
    const depth = Math.max(branch, focus, edit);
    const hero = time(f, 223, 247) * (1 - time(f, 286, 311));
    const s = f < 213 ? source : f < 588 ? profile : f < 694 ? choice : draft;
    let cam, press = 0;
    if (s === source) {
      cam = f < 88 ? lens(s, s.focus, 1.21, 1 - appIn, 1600, 740)
        : lens(s, s.focus, zoomOf('source', s.size, s.focus), time(f, 166, 198, ease.push), 1010, 548);
      press = pulse(f, PRESS.source);
    } else if (s === profile) {
      const into = time(f, 520, 538, ease.seat) * (1 - time(f, 548, 572, ease.seat));
      cam = lens(s, s.boxes[s.ref.graph] ?? s.focus, 1.62, into, 1030, 684);
    } else if (s === choice) {
      cam = lens(s, s.focus, zoomOf('choice', s.size, s.focus), time(f, 606, 628, ease.push) * (1 - time(f, 639, 667)), 665, 586);
      press = pulse(f, PRESS.choice);
    } else cam = lens(s, s.focus, zoomOf('draft', s.size, s.focus), time(f, 694, 716), 960, 817);
    const down = s.press(press);
    // the film's own line is on the field until it lands there: never show both
    if (s === draft && field) draft.target.style.setProperty('opacity', f < 728 ? '0' : '1', 'important');
    const night = time(f, 450, 477) * (1 - time(f, 535, 547));
    const visibility = appIn * (1 - appOut);
    // a light app needs more dimming to sit behind white type, and stays dim under the check
    const veil = (.8 + .1 * s.glare) * depth, after704 = .74 * s.glare * time(f, 694, 712);
    gate.style.opacity = String(visibility * (1 - change) * (1 - Math.max(veil, after704)) * (1 - .8 * hero) * (1 - .91 * night));
    gate.style.backgroundColor = s.surface;
    const blur = 9 * (1 - visibility) + depth * (branch ? 3 : 5);
    gate.style.filter = blur > .05 ? `blur(${blur}px)` : 'none';
    for (const x of all) x.host.style.display = x === s ? 'block' : 'none';
    s.host.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.z})`;
    const b = project(cam, s.focus);
    return { actionBox, depth, hero, app: visibility, glare: s.glare, down: press, target: f >= 213 && f < 214 ? actionBox : b,
      field: s === draft && field ? { size: field.size * cam.z, x: field.x * cam.z, y: field.y * cam.z } : null,
      at: (name) => (name && s.boxes[name] ? project(cam, s.boxes[name]) : b) };
  } };
}
