import { logo } from '../logo.mjs';
import { badge, disc } from './badge.mjs';
import { createShell, createSpark } from './material.mjs';
import { createSymbol } from './symbol.mjs';
import { MINT, blend, box, center, claim, ease, flame, label, mix, node, pose, progress as t, typed } from './motion.mjs';

export async function closing(parent, film) {
  // the pressed option becomes the editor, then the filled field, then the check
  const shell = createShell(parent);
  const done = node(shell.content, 'inset:0;background:radial-gradient(ellipse 85% 240% at 100% 50%,#10563794,#0c392938 68%,transparent 97%)');
  const prompt = label(shell.content, film.instructionLabel, 36, 500, '#dbdcdc', 770);
  const text = typed(parent, film.instruction, 1083, 82);
  const keep = claim(parent, film.edit, 500, 106);
  const check = node(parent, `width:100px;height:100px;border-radius:50%;background:radial-gradient(ellipse at 18% 8%,#144339,#072720);box-shadow:inset 0 0 0 2.5px ${MINT},0 0 55px #26efa834`);
  check.innerHTML = '<svg viewBox="0 0 100 100" fill="none"><path d="M24 52 42 69 77 33" stroke="#62f0b4" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>';
  const tick = check.querySelector('path');
  const note = label(parent, film.status, 42, 485, '#76ecbc', 415);
  // the closing line opens for what the film was made of: both badges and the symbol
  const left = label(parent, film.close[0], 142, 553, '#fdfdfa', 584), right = label(parent, film.close[1], 142, 553, flame, 702);
  const seal = () => {
    const e = disc(parent, false), art = node(e, 'width:560px;height:560px');
    createSymbol(art, film.symbol)(1);
    pose(art, 50, 50, .125);
    return e;
  };
  const stack = [badge(parent, film.inputs[0], false), badge(parent, film.inputs[1], true), seal()];
  const shine = createSpark(parent);
  const { brand } = film, mark = await logo(parent, brand, { w: 500, h: 128, wide: 1100, size: 120, color: '#fafbf9' });
  Object.assign(mark.style, { left: '0', top: '0' });
  const cta = label(parent, brand.button, 53, 455, '#e9e8e6', 560), url = label(parent, brand.url, 53, 525, flame, 1100);
  const fine = brand.fine ? label(parent, brand.fine, 28, 450, '#8f9496', 1600) : null;
  const GAP = 24, line = (1920 - cta.natural - GAP - url.natural) / 2;

  return (f, view) => {
    const enter = t(f, 634, 657, ease.seat), part = t(f, 647, 666, ease.branch), home = t(f, 704, 726, ease.branch);
    const release = t(f, 728, 746, ease.rise), lift = t(f, 740, 763, ease.branch), stamp = t(f, 707, 720, ease.seat);
    let b = blend(view.target, box(960, 540, 1338, 334), enter);
    b = blend(blend(b, box(709, 535, 1195, 335), part), view.target, home);
    shell.set({ ...b, opacity: Math.min(1, enter * 3) * (1 - t(f, 724, 728)), r: mix(48, 26, enter), phase: mix(.24 + .33 * enter - .23 * part, .46, stamp),
      heat: .86 * Math.abs(1 - 2 * stamp), look: stamp < .5 ? 'accent' : 'mint' });
    done.style.opacity = String(stamp);
    const on = t(f, 637, 649, ease.seat), { field } = view;
    pose(prompt, 56, 81, 1, on * (1 - home), 0, 0);
    text(b.x + mix(55, field ? field.x : 13, home), b.y + mix(207, field ? field.y : b.h / 2, home), t(f, RULED[0], RULED[1], ease.linear), f < 728 ? on : 0,
      mix(1, field ? field.size / text.size : Math.min(.55, view.target.h / 221), home), f < 698);
    keep(f, 657, b.x + b.w + 55, 534 + 37 * home, 1 - t(f, 699, 710));

    const dock = { x: view.target.x + view.target.w - 63, y: center(view.target).y };
    const point = blend(dock, { x: 960, y: 357 }, lift);
    point.y -= 124 * Math.sin(lift * Math.PI);
    const at = blend({ x: b.x + b.w - 69, y: center(b).y }, point, release);
    tick.style.strokeDasharray = `${t(f, 709, 721)} 2`;
    const fold = t(f, 766, 782, ease.branch);
    pose(check, mix(at.x, 960 + (left.natural - right.natural) / 2, fold), mix(at.y, 538, fold), stamp * (.61 + .11 * lift + .25 * fold), (1 - t(f, 777, 785)) * stamp);
    const named = t(f, 742, 752); // once the check is on its way out of the field, over an app gone soft
    pose(note, at.x, at.y - 94, .85, named * (1 - t(f, 767, 777)), 4 * (1 - named));

    const words = t(f, 751, 768, ease.seat), opens = t(f, 766, 785, ease.branch), exits = t(f, 807, 825, ease.push);
    const gap = mix(44, 182 + (stack.length - 1) * 86, opens), start = (1920 - left.natural - right.natural - gap) / 2 + left.natural;
    const baseline = 555 - 23 * opens + (1 - words) * 82, shrink = 1 - .6 * exits, visible = 1 - t(f, 816, 823);
    const x = (cx) => 960 + (cx - 960) * shrink, c = t(f, 756, 771, ease.seat) * visible;
    pose(left, x(start - left.natural / 2), baseline, shrink, words * visible, 9 * (1 - words) + 15 * exits);
    pose(right, x(start + gap + right.natural / 2), baseline + 21 * (1 - c), shrink, c, 7 * (1 - c) + 12 * exits);
    stack.forEach((e, i) => {
      const k = t(f, 774 + i * 2, 788 + i * 2, ease.seat), fall = 1 - t(f, 804 + i * 2, 817 + i * 2, ease.rise);
      pose(e, x(start + gap / 2 + (i - (stack.length - 1) / 2) * 86 * opens * k), baseline + 6 - (1 - k) * (39 - i * 6) + 21 * (1 - fall),
        k * 1.106 * shrink * (.67 + .33 * fall), k * visible * fall, 6 * (1 - k));
    });
    shine({ x: x(start + gap / 2), y: baseline, size: 8, opacity: Math.sin(opens * Math.PI) * .75 });

    const lock = t(f, 821, 839, ease.land), rise = t(f, 844, 865, ease.rise), hot = t(f, 844, 865, ease.seat);
    pose(mark, 960, 535 - rise * 68, mix(1.53, .79, lock), t(f, 821, 825), 9 * (1 - lock));
    pose(cta, line, 654 - hot * 22, 1, hot, 12 * (1 - hot), 0);
    pose(url, line + cta.natural + GAP, 654 - hot * 22, 1, hot, 12 * (1 - hot), 0);
    if (fine) pose(fine, 960, 1000, 1, hot);
  };
}
/** The frames the instruction is typed in. */
export const RULED = [644, 682];
