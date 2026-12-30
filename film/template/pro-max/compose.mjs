// The Pro Max composer: whole app screens under one camera, a caption beside each, a proof card, and the brand.
import { json, loadProject } from '../project.mjs';
import { logo } from '../logo.mjs';
import { backdrop, loadLifts, region, rgba } from '../parts.mjs';
import { buildIndex } from '../spec.mjs';
import { evidence, overture, series, valueText } from './evidence.mjs';
import { center, destination, grow, layerAt, mix, press, project, ramp, rectMix, screen, seat, travel } from './geometry.mjs';
import { FOG, WHITE, cursor, key, layer, paint, phrase, place, px, rim, text } from './mat.mjs';
import { score } from './score.mjs';
import { FPS, OVERVIEW, plan, validate } from './spec.mjs';

const show = (n, on) => { n.style.display = on ? 'block' : 'none'; };
const force = (n, name, value) => n.style.setProperty(name, String(value), 'important'); // over the app's own rules

export async function boot(stage) {
  const { film, brand } = await loadProject();
  const check = (index) => { const [e] = validate(film, index); if (e) throw new Error(`${e.code}: ${e.shot ?? 'film'}: ${e.detail}`); };
  check();
  await document.fonts.load('535 100px "Film Inter"'); // every line is measured as it is built
  return compose(stage, film, brand, check);
}

async function mount(parent, lifts, name) {
  const host = layer(parent, 'overflow:hidden'), { root, meta } = await lifts.part(host, name);
  Object.assign(host.style, { width: px(meta.size.w), height: px(meta.size.h) });
  let light = false; // a white app needs far more dark round the part, or the frame is a grey glare
  if (root) {
    const app = root.querySelector('[data-lift-root]');
    backdrop(host, app);
    const [r, g, b] = [app, host].map((n) => rgba(getComputedStyle(n).backgroundColor)).find((c) => c[3] === 1) ?? [0, 0, 0];
    light = r * 0.3 + g * 0.59 + b * 0.11 > 128;
  } else place(host.firstChild, -(meta.offset?.x ?? 0), -(meta.offset?.y ?? 0));
  const styles = new Map(); // each node the film changes, and the app's own style for it
  const keep = (n) => {
    if (n && !styles.has(n)) styles.set(n, n.style.cssText);
    return n;
  };
  return { host, meta, light, keep, element: (part) => keep(root && region(root, part)), restore: () => { for (const [n, css] of styles) n.style.cssText = css; } };
}

/** The proof's total where the last part shows it as a text of its own, so the film can carry it into the card. */
function carriedAmount(stage, { proof }, { view, target, lens }) {
  if (proof.kind !== 'allocation' || !target) return null;
  const total = valueText(series(proof).sum, proof.unit), o = stage.getBoundingClientRect();
  for (const n of [target, ...target.querySelectorAll('*')]) {
    if (n.children.length || n.textContent.trim() !== total) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    const { color, fontWeight, fontSize, letterSpacing } = getComputedStyle(n);
    if (r.width && r.height) return { box: project({ x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height }, lens), node: view.keep(n), color, weight: +fontWeight, spacing: (parseFloat(letterSpacing) || 0) / parseFloat(fontSize) };
  }
  return null;
}

async function track(stage, film, { shots }, check) {
  const lifts = await loadLifts(`/project/${film.lifts ?? 'lifts'}`), app = layer(stage, 'inset:0;overflow:hidden'), views = new Map();
  for (const { lift } of film.steps) if (!views.has(lift)) views.set(lift, await mount(app, lifts, lift));
  const index = buildIndex(lifts.report, Object.fromEntries([...views].map(([name, v]) => [name, v.meta])));
  check(index);
  const shade = layer(app, 'inset:0'), scrim = layer(app, 'inset:0'), captions = layer(app, 'inset:0;z-index:1'), edge = rim(app), pointer = cursor(app);
  const selection = layer(app, 'border-radius:14px;border:3px solid #ffffffce;box-shadow:0 0 0 2px #07090bc9;box-sizing:border-box');
  const cuts = film.steps.map((step, i) => {
    const view = views.get(step.lift), info = index.lifts[step.lift], box = info.regions[step.part], words = layer(captions, 'inset:0');
    const shot = shots[i + 1], entry = destination(info, box, step.action);
    const held = step.action === 'reveal' && !entry.side && step.hold >= 24 && shot.end - shot.land >= 76;
    const lens = held ? destination(info, box, step.action, true) : entry;
    return { step, view, info, box, words, say: phrase(words, step.caption, lens.side ? 'caption' : 'above'), entry, lens, shot,
      target: view.element(step.part), layers: (step.layers ?? []).map(view.element) };
  });
  const last = cuts.at(-1), amount = carriedAmount(stage, film, last), proofAt = shots.at(-2).at;

  function seek(f) {
    const at = Math.max(0, cuts.findLastIndex((c) => c.shot.at <= f)), cut = cuts[at], prev = cuts[at - 1], next = cuts[at + 1];
    const { step, view, info, entry, lens, box, shot, words, say, target, layers } = cut, t = f - shot.at, dt = f - shot.touch, pressing = step.action === 'press';
    const arrive = ramp(f, shot.at + (prev ? 0 : OVERVIEW), shot.land), leave = ramp(f, proofAt, proofAt + 15);
    // the camera comes from the last step's part where this screen has it too, so a cut keeps its place
    const same = prev?.view === view, anchor = prev && info.regions[prev.step.part];
    const from = same ? prev.lens : anchor ? destination(info, anchor, prev.step.action, prev.entry !== prev.lens) : screen(info);
    // The second move spends the caption's space on the result. The next camera starts at this final pose.
    const held = entry !== lens, captionEnd = held ? shot.land + 45 : shot.end - 2;
    const camera = { ...((held && f >= shot.land) ? travel(entry, lens, ramp(f, captionEnd - 6, captionEnd + 12)) : travel(from, entry, arrive)) };
    const settle = 1 - 0.035 * arrive * (1 - ramp(f, shot.land - 15, held ? shot.land + 10 : shot.touch - 8)), pivot = center(project(box, camera));
    camera.x = mix(pivot.x, camera.x, settle);
    camera.y = mix(pivot.y, camera.y, settle);
    camera.z *= settle;
    const opening = prev ? 1 : ramp(t, -14, 17, seat), enter = !prev || same || anchor ? 1 : ramp(t, 0, 20, seat);
    const exit = next && next.view !== view && !next.info.regions[step.part] ? ramp(f, shot.end - 10, shot.end) : 0;
    camera.y += (1 - opening) * 178 + (1 - enter) * 90 - exit * 65;

    for (const v of views.values()) show(v.host, v === view);
    for (const c of cuts) show(c.words, c === cut);
    view.restore();
    if (amount && view === last.view && f >= proofAt) force(amount.node, 'color', 'transparent');
    place(view.host, camera.x, camera.y, camera.z, (prev ? 1 : ramp(t, -8, 14)) * (1 - 0.88 * exit) * (0.12 + 0.88 * enter));
    layers.forEach((n, i) => {
      const from = layerAt(i, !prev), a = ramp(t, from, from + (prev ? 19 : 24), seat);
      if (a === 1) return;
      force(n, 'opacity', a);
      if (!n.contains(target)) force(n, 'translate', `0 ${px((1 - a) * 44)}`); // the part itself stays where the camera aims
    });
    const down = pressing ? press(dt) : 0, scale = 1 - 0.093 * down;
    if (target && pressing) {
      // a bright button is held darker while it crosses the frame, or it leaves a streak
      const moving = prev ? ramp(f, shot.at, shot.at + 8) * (1 - ramp(f, shot.land - 5, shot.land + 6)) : 0, light = 1 - 0.56 * moving + 0.23 * down;
      if (light !== 1) force(target, 'filter', `brightness(${light})`);
      if (down) { force(target, 'transform-origin', '50% 50%'); force(target, 'scale', scale); }
    }

    const actual = project(box, camera, scale), lit = grow(actual, 14), focus = prev && !view.light ? rectMix(grow(project(prev.box, prev.lens), 14), lit, ramp(t, 0, 30)) : lit, c = center(focus);
    const reach = view.light ? 1.7 : 1;
    shade.style.background = `radial-gradient(ellipse ${px(Math.max(focus.w * 0.69, 410) * reach)} ${px(Math.max(235, focus.h * 0.86) * reach)} at ${px(c.x)} ${px(c.y)},transparent 36%,rgba(4,5,7,.11) 70%,rgba(4,5,7,.88) 132%,#040506fa 185%)`;
    shade.style.opacity = String(prev ? 1 : arrive);
    scrim.style.background = lens.side
      ? `linear-gradient(${lens.side === 1 ? 'to right' : 'to left'},#040506 22%,#040506ed 36%,#040506b8 41%,transparent 46%)`
      : 'linear-gradient(#040506 4%,#040506db 17%,transparent 27%)';
    scrim.style.opacity = String(ramp(f, shot.land - 18, shot.land - 7) * (1 - ramp(f, captionEnd - 1, captionEnd + 12)));
    app.style.opacity = String(1 - leave);
    const above = pressing ? Math.min(350, project(box, lens).y - 145) : 164;
    say(f, shot.land - 13, captionEnd, lens.side ? (lens.side === 1 ? 118 : 1160) : 960, lens.side ? 540 : above);
    const rest = ramp(f, shot.land - 12, shot.land + 3), dim = view.light ? 0.88 * (prev ? 1 : rest) : (step.action === 'inspect' && box.h * lens.z >= 220 ? 0.35 : 0.72) * rest * (1 - ramp(f, shot.end - 10, shot.end));
    // on a white app a lit window that slides shows blank page, so it shuts on one part and opens on the next
    const shut = view.light ? Math.max(next ? ramp(f, shot.end - 7, shot.end) : 0, prev ? 1 - ramp(t, 1, 13) : 0) : 0;
    edge(focus, (prev ? 1 : ramp(f, shot.land - 15, shot.land)) * (f < proofAt || view.light ? 1 : 0), 0.68 + 0.31 * down, step.action === 'reveal', dim, shut);
    show(selection, !!step.highlight);
    if (step.highlight) {
      const detail = grow(project(info.regions[step.highlight], camera), 5);
      const start = held ? captionEnd + 6 : shot.land + 11;
      const alpha = ramp(f, start, start + 9) * (1 - ramp(f, shot.end - 9, shot.end));
      Object.assign(selection.style, { width: px(detail.w), height: px(detail.h) });
      place(selection, detail.x, detail.y, 1, alpha);
    }
    pointer(actual, pressing ? dt : -80, down);
  }
  return { app, seek, amount, from: grow(project(last.box, last.lens), 14), lifts };
}

async function compose(stage, film, brand, check) {
  paint(stage, brand.accent);
  const clock = plan(film), { frames, shots } = clock, [proof, close] = shots.slice(-2), open = shots[1].at;
  const halo = layer(stage, `inset:0;background:radial-gradient(ellipse 52% 56% at 63% 47%,${key('glow', 8)} 0%,transparent 82%)`);
  const ui = await track(stage, film, clock, check);
  const title = layer(stage, 'inset:0'), drawOpening = overture(title, film.proof), opening = phrase(title, film.title, 'opening');
  const chart = layer(stage, 'inset:0'), draw = evidence(chart, film, proof, ui.from, ui.amount);
  const end = layer(stage, 'inset:0'), closing = phrase(end, film.close, 'closing');
  const mark = await logo(end, brand, { w: 420, h: 84, wide: 700, size: 64, color: WHITE });
  Object.assign(mark.style, { left: '0', top: '0', transformOrigin: '0 0' });
  const half = mark.getBoundingClientRect().width / 2, address = text(end, brand.url, 32, 900, { color: FOG, weight: 480 });

  function seek(t) {
    const f = Math.min(frames - 1, Math.max(0, Math.round(t * FPS * 1e6) / 1e6)), app = f >= open - 14 && f < proof.at + 15;
    show(title, f < open);
    show(ui.app, app);
    show(chart, f >= proof.at && f < close.at);
    show(end, f >= close.at);
    halo.style.opacity = String(0.68 + 0.32 * ramp(f, proof.at, proof.at + 40));
    if (f < open) {
      drawOpening(f, open);
      opening(f, -3, open, 960, 540);
    }
    if (app) ui.seek(f);
    if (f >= proof.at && f < close.at) draw(f);
    if (f >= close.at) {
      const up = ramp(f, close.at + 18, close.at + 42), later = ramp(f, close.at + 24, close.at + 48);
      closing(f, close.at, frames + 20, 960, 540 - 80 * up);
      place(mark, 960 - half, 620 + 27 * (1 - up), 1, up);
      place(address, 960 - address.natural / 2, 738 + 27 * (1 - later), 1, later);
    }
  }
  seek(0);
  const eye = { title: film.title.join(' '), proof: `${film.proof.label}: every number has landed`, close: `${film.close.join(' ')}, then ${brand.name}` };
  const beats = shots.map(({ id, step, still }) => ({ name: id, eye: eye[id] ?? `${step.action} ${step.part}: ${step.caption.join(' ')}`, f: still }));
  beats.splice(1, 0, { name: 'screen', eye: 'the whole screen, before the camera moves in', f: open + OVERVIEW - 3 });
  const { chrome, platform } = ui.lifts.report;
  return { duration: frames / FPS, fps: FPS, seek, beats, poster: shots.find(({ id }) => id === 'proof').still, cues: score(film, clock), degraded: ui.lifts.degraded, lift: chrome ? { chrome, platform } : null };
}
