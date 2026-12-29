import { badge } from './badge.mjs';
import { createShell, createSpark } from './material.mjs';
import { PRESS } from './spec.mjs';
import { SILVER, blend, box, center, claim, ease, flame, ink, label, mix, node, pose, progress as t, px, rgbMix, tone, typed } from './motion.mjs';

// A curved link and the lights that run along it.
function wire(parent, color) {
  const art = node(parent, 'width:1920px;height:1080px');
  art.innerHTML = '<svg width="1920" height="1080" fill="none" stroke-width="2" stroke-linecap="round"><path pathLength="1"/></svg>';
  const path = art.querySelector('path');
  Object.assign(path.style, { stroke: color, filter: `drop-shadow(0 0 6px ${color})` });
  const pins = Array.from({ length: 8 }, () => createSpark(art));
  return (a, b, u, alpha, stream) => {
    art.style.opacity = String(alpha);
    if (alpha <= 0) return;
    const dx = (b.x - a.x) * .76;
    path.setAttribute('d', `M${a.x} ${a.y}C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`);
    path.style.strokeDasharray = `${u} 2`;
    path.style.opacity = String(.82 - .42 * stream);
    const length = path.getTotalLength(); // by length, not by the curve's own parameter: the light must sit on the tip
    pins.forEach((pin, i) => {
      const p = i ? (stream * 2.2 + (i - 1) / 7) % 1 : 1, { x, y } = path.getPointAtLength(length * u * p);
      pin({ x, y, opacity: (i ? Math.min(1, stream * 6) * Math.sin(p * Math.PI) : .9) * Math.min(1, 8 * u), size: i ? 4 + 4 * p : 6, color });
    });
  };
}

export function sources(parent, film) {
  const headline = node(parent);
  const first = label(headline, film.hook[0], 139, 565, '#fff', 685), second = label(headline, film.hook[1], 139, 565, '#fff', 685);
  const third = label(headline, film.hook[2], 169, 566, flame, 1640);
  const words = claim(parent, film.link, 716, 102);
  const lead = wire(parent, tone('#ff8138'));
  const branches = [wire(parent, tone('#ff893f')), wire(parent, SILVER)];
  const contact = node(parent, `background:linear-gradient(100deg,${tone('#ff8321')},${tone('#ffac48')} 52%,${tone('#ff8321')});box-shadow:0 0 50px ${tone('#ff771e')}59`);
  const inputs = film.inputs.map((item, i) => {
    const plate = createShell(parent);
    return { plate, caption: label(plate.content, item.label, 31, 470, '#c7c6c5', 458), write: typed(plate.content, item.value, 508, 65), icon: badge(parent, item, i === 1) };
  });
  const action = { x: 1010, y: 548 };
  const layouts = [box(575, 370, 694, 216), box(1345, 710, 694, 216)];

  return (f, view) => {
    const open = t(f, 34, 53, ease.branch), drop = t(f, 66, 87, ease.branch);
    const pull = t(f, 0, 16, ease.land), read = t(f, 9, 25, ease.seat), lower = t(f, 18, 34, ease.seat);
    const gutter = mix(35, 179, open), left = (1920 - first.natural - second.natural - gutter) / 2;
    const baseline = 540 - lower * 99;
    // the second word rides the first one's moving right edge, or the two would collide
    const firstScale = 1 + 3.1 * (1 - pull), x1 = mix(960, left + first.natural / 2, read);
    const x2 = x1 + first.natural * firstScale / 2 + gutter + second.natural / 2;
    const intro = (.68 + .32 * t(f, 0, 5, ease.seat)) * (1 - drop);
    ink(first, rgbMix(tone('#ff9331'), '#fffaf8', read));
    pose(first, x1, baseline - 210 * drop, firstScale * (1 - .18 * drop), intro, 13 * (1 - pull) + 13 * drop);
    pose(second, x2, baseline + 45 * (1 - read) - 210 * drop, .91 + .09 * read - .18 * drop, read * (1 - drop), 10 * (1 - read + drop));
    pose(third, 960, 614 + 64 * (1 - lower) - 210 * drop, .9 + .1 * lower - .18 * drop, lower * (1 - drop), 11 * (1 - lower + drop));

    const second2 = view.at(film.inputs[1].part), seat = t(f, 42, 53, ease.seat);
    const arc = blend({ x: left + first.natural + gutter / 2, y: baseline + 5 }, { x: second2.x - 34, y: center(second2).y }, drop);
    arc.y -= 42 * (1 - seat) + 76 * Math.sin(drop * Math.PI);
    // the pressed control closes into a disc, which splits into the two inputs
    const inFlow = f >= 213, fire = t(f, 206, 211, ease.rise), shrink = t(f, 212, 219, ease.seat), scale = 1 - .285 * view.down;
    Object.assign(contact.style, { width: px(mix(view.actionBox.w * scale, 102, shrink)), height: px(mix(view.actionBox.h * scale, 102, shrink)), borderRadius: px(mix(view.actionBox.h * .27, 51, shrink)) });
    pose(contact, action.x, action.y, 1, fire * (1 - t(f, 213, 219)));
    const leave = t(f, 159, 179, ease.branch), end = t(f, 239, 259);
    const current = inputs.map(({ plate, caption, write, icon }, i) => {
      const a = 99 + 8 * i, appear = t(f, a, a + 20, ease.seat) * (1 - leave);
      const own = view.at(film.inputs[i].part), seed = box(own.x + 114, center(own).y, 191, 52);
      const u = t(f, 213, 230 + 3 * i, ease.seat), v = t(f, 232 + i * 3, 257 + i * 3, ease.branch);
      const point = blend(blend(action, { x: i ? 1578 : 342, y: i ? 698 : 382 }, u), { x: i ? 1070 : 850, y: 540 }, v);
      const b = inFlow ? box(point.x, point.y, 499, 143) : blend(seed, layouts[i], appear);
      const z = inFlow ? (.38 + .62 * u) * (1 - .89 * v) : 1, fade = 1 - t(f, 245 + i * 3, 257 + i * 3);
      const vis = inFlow ? t(f, 214 + i, 221 + i, ease.seat) * fade : Math.min(1, appear * 3);
      const contents = inFlow ? t(f, 223 + i, 231 + i, ease.seat) : t(f, a + 5, a + 19, ease.seat) * (1 - leave);
      const ratio = inFlow ? .69 : 1;
      plate.set({ ...b, r: Math.min(b.h / 3, 35), scale: z, opacity: vis, phase: .40 + i * .45 + .17 * (inFlow ? u : appear), heat: .8, look: i ? 'neutral' : 'accent' });
      pose(caption, 158 * ratio, 69 * ratio, ratio, contents, 6 * (1 - contents), 0);
      const [start, done] = TYPED[i];
      write(158 * ratio, 134 * ratio, t(f, start, done, ease.linear), contents, ratio, !inFlow && f < done + 2);
      const c = center(b), x = c.x + (83 * ratio - b.w / 2) * z * (inFlow ? u : 1);
      if (inFlow) pose(icon, x, c.y, mix(i ? 1.03 : .3, ratio * z, u), (i ? 1 : t(f, 213, 218)) * fade);
      else if (i && f < 159) { // one badge from the headline's gap to the app's field to its card
        const at = blend(arc, { x: layouts[i].x + 83, y: center(layouts[i]).y }, appear);
        pose(icon, at.x, at.y, mix(mix(1.24, .46, drop) * seat, 1, appear), seat);
      } else if (i && f >= PRESS.source + 2) pose(icon, action.x, action.y, 1.03 * fire, fire);
      else pose(icon, x, c.y, ratio * z * (.6 + .4 * contents), contents * vis);
      return { ...c, edge: b.w * z / 2, vis };
    });
    const [a, b] = current, shape = t(f, 115, 137, ease.branch) * (1 - leave);
    lead({ x: a.x + a.edge, y: a.y }, { x: b.x - b.edge, y: b.y }, shape, shape, 0);
    words(f, 117, 228, 705, 1 - t(f, 152, 162)); // gone before the app behind is sharp again
    current.forEach((pt, i) => branches[i]({ x: pt.x + (i ? -1 : 1) * pt.edge, y: pt.y }, { x: i ? 1044 : 876, y: 540 },
      t(f, 220 + i * 2, 235 + i * 2), inFlow ? pt.vis * (1 - end) : 0, t(f, 219 + 2 * i, 260, ease.linear)));
  };
}
/** The frames each input's value is typed in. */
export const TYPED = [[118, 135], [129, 141]];
