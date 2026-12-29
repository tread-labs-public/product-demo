import { evidence } from './evidence.mjs';
import { createPointer, createShell } from './material.mjs';
import { RADAR_R, createProof } from './proof.mjs';
import { PRESS } from './spec.mjs';
import { createSymbol } from './symbol.mjs';
import { blend, box, center, claim, dark, ease, label, mix, node, paragraph, pose, progress as t, pulse, px, rgbMix, tone, typed } from './motion.mjs';

// One card carries the symbol through the profile, the question, the sent message and the reply. It reflows; its type
// never stretches.
export function result(parent, film) {
  const shell = createShell(parent), inside = shell.content, card = film.profile, tags = card.chips ?? [], tall = tags.length ? 519 : 440;
  const mark = node(parent, 'width:560px;height:560px'), drawMark = createSymbol(mark, film.symbol);
  const owner = label(inside, film.identity, 30, 460, '#abaeaf', 243);
  const header = label(inside, card.label, 35, 510, '#e5e6e4', 692 - owner.natural);
  const rule = node(inside, 'width:100%;height:1.5px;background:linear-gradient(90deg,transparent,#ffffff21 9%,#ffffff18 90%,transparent)');
  const title = label(inside, card.title, 76, 560, '#fffefa', 811);
  const desc = paragraph(inside, card.description, 796, 119, 46);
  const shades = ['#ffb573', '#ff863a', '#ff6330', '#d9541e'];
  const slot = Math.min(230, 831 / tags.length - 14);
  const chips = tags.map((value, i) => {
    const root = node(inside, 'height:70px;border-radius:35px;background:#ffffff08;box-shadow:inset 0 0 0 1.25px #ffffff21');
    const text = label(root, value, 29, 535, '#f0f0ed', slot - 80), w = text.natural + 79;
    root.style.width = px(w);
    pose(node(root, `width:13px;height:13px;border-radius:50%;background:${tone(shades[i])}`), 32, 35);
    pose(text, 50, 35, 1, 1, 0, 0);
    return { root, w };
  });
  const tagline = claim(parent, card.claim, 723, 116);
  const bubble = node(inside, 'height:81px;border-radius:23px 23px 5px 23px;background:linear-gradient(120deg,#37383b,#25262a);box-shadow:inset 0 0 0 1px #ffffff15');
  const ask = typed(inside, film.question, 1338, 77), small = Math.min(.515, 800 / ask.width);
  const send = node(inside, `width:103px;height:103px;border-radius:25px;background:linear-gradient(135deg,${tone('#ff9349')},${tone('#ff6723')});box-shadow:inset 0 2px 0 #ffffff57,0 0 57px ${tone('#ff6e24')}3b`);
  send.innerHTML = `<svg viewBox="0 0 100 100" fill="none" stroke="${dark}" stroke-width="5.4" stroke-linecap="round" stroke-linejoin="round"><path d="M50 76V24M27 47L50 24L73 47"/></svg>`;
  const reply = paragraph(inside, film.answer, 843, 142, 49, '#f8f8f7');
  const insight = claim(parent, film.insight, 1010, 82);
  const cursor = createPointer(parent);
  const chart = node(parent, 'width:560px;height:560px'), draw = createProof(chart, film.proof);
  const compare = evidence(parent, inside, film.proof);
  const { reply: replyPart, graph: graphPart } = film.screens.profile;

  return (f, view) => {
    const build = t(f, 286, 310, ease.seat), fan = t(f, 298, 322, ease.branch), chat = t(f, 349, 369, ease.branch);
    const sent = t(f, 407, 424, ease.branch), answer = t(f, 420, 438, ease.seat), split = t(f, 451, 473, ease.split);
    const home = t(f, 521, 544, ease.branch);
    let b = blend(box(960, 540, 188, 188), box(960, 540, 927, tall), build);
    for (const [to, u] of [[box(609, 540, 927, tall), fan], [box(960, 540, 1536, 496), chat], [box(960, 403, 1166, 563), sent],
      [box(610, 540, 968, 563), split], [view.at(replyPart), home]]) b = blend(b, to, u);
    const press = pulse(f, PRESS.send);
    shell.set({ ...b, r: mix(92, 38, build) * (1 - .8 * home), opacity: build * (1 - t(f, 532, 546)),
      phase: .75 - .39 * build + .22 * fan - .28 * chat + .16 * sent - .1 * split, heat: .74 + .22 * press, blur: home * 2 });

    const headerY = mix(73, 171, sent), travel = t(f, 283, 307, ease.branch), retreat = 1 - home;
    const symbol = blend({ x: 960, y: 540 }, { x: b.x + 85 * retreat, y: b.y + headerY * retreat }, travel);
    drawMark(t(f, 226, 280, ease.linear));
    pose(mark, symbol.x, symbol.y - 86 * Math.sin(travel * Math.PI), mix(1.28, .171, travel) * retreat,
      t(f, 228, 236) * (1 - t(f, 527, 537)), 1.6 * Math.sin(travel * Math.PI));

    const profile = 1 - t(f, 345, 358), handoff = t(f, 405, 414), top = t(f, 302, 314, ease.seat) * (1 - t(f, 523, 535));
    pose(header, 144, headerY, 1, top * (1 - handoff), 0, 0);
    const authorIn = t(f, 418, 427, ease.seat); // after the header has cleared the line
    pose(owner, mix(b.w - 55 - owner.natural, 144, t(f, 410, 418)), headerY, 1 + .22 * authorIn, top * (1 - handoff + authorIn), 0, 0);
    owner.style.color = rgbMix('#b2b2b0', tone('#ffad69'), authorIn);
    pose(rule, 0, 137, 1, top * (1 - handoff), 0, 0);
    const line1 = t(f, 299, 313, ease.seat), line2 = t(f, 303, 318, ease.seat);
    pose(title, 55, 207 + 31 * (1 - line1) - 65 * (1 - profile), 1, profile * line1, 5 * (1 - line1), 0);
    pose(desc, 56, 322 + 32 * (1 - line2) - 56 * (1 - profile), 1, profile * line2, 0, 0);
    let x = 0;
    chips.forEach(({ root, w }, i) => {
      const on = t(f, 309 + i * 2, 322 + i * 2, ease.seat), shift = t(f, 349 + 1.5 * i, 373 + i * 1.5, ease.branch);
      pose(root, 56 + x * (1 - .1 * shift), 437 + 19 * (1 - on) - 47 * shift, (.8 + .2 * on) * (1 - .1 * shift), on * (1 - handoff), 4 * (1 - on), 0);
      x += w + 14;
    });
    tagline(f, 313, 1154 + 42 * (1 - fan), 541 - 22 * chat, 1 - t(f, 345, 357));

    // the question keeps its left edge as it shrinks up into the bubble
    const compose = t(f, 356, 370, ease.seat), askScale = mix(1, small, sent);
    const a = mix(61, b.w - ask.width * small - 79, sent), y = mix(242, 80, sent);
    bubble.style.width = px(ask.width * askScale + 64);
    pose(bubble, a - 32, y, 1, sent * top, 0, 0);
    ask(a, y, t(f, ASKED[0], ASKED[1], ease.linear), compose * top, askScale, f <= 405);
    const button = { x: b.w - 120, y: b.h - 108 }, aim = t(f, 390, 407, ease.seat);
    pose(send, button.x, button.y, (1 - press * .22) * (1 - sent * .45), compose * (1 - sent));
    cursor({ x: b.x + button.x + 22 + 196 * (1 - aim), y: b.y + button.y + 21 + 188 * (1 - aim),
      opacity: t(f, 390, 398) * (1 - t(f, 407, 414)), press, scale: .96 });
    const online = answer * (1 - t(f, 523, 534));
    pose(reply, 56, 296 + 27 * (1 - answer), 1, online, 5 * (1 - answer), 0);
    insight(f, 424, 960, 842 - split * 40, 1 - t(f, 452, 465), 50);

    const arrive = t(f, 451, 474, ease.branch), dock = graphPart ? t(f, 527, 544, ease.branch) : 0, graph = view.at(graphPart);
    const landed = film.proof.kind === 'radar' ? Math.min(graph.w, graph.h) * .327 / RADAR_R : Math.min(graph.w, graph.h) / 560;
    const pt = blend({ x: 1494, y: 550 }, center(graph), dock), z = mix(1.185, landed, dock);
    compare(f, b, { ...pt, z }, online);
    draw(t(f, 461, 507, ease.linear), 1 - t(f, 525, 535));
    pose(chart, pt.x, pt.y + z * 2, z * (.83 + .17 * arrive), arrive * (1 - (graphPart ? t(f, 540, 547) : t(f, 523, 535))));
  };
}
/** The frames the question is typed in. */
export const ASKED = [366, 404];
