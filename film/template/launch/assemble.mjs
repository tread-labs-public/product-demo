import { region } from '../parts.mjs';
import { el } from '../world.mjs';
import { clamp01, ease, lerp } from './ease.mjs';
import { graphicLayer } from './graphic.mjs';
import { textBlock } from './text.mjs';

const land = ease('bezier(0.45,0,0.12,1)');
const settle = ease('bezier(0.14,0.76,0.13,1)');
const style = (n, key, value) => n.style.setProperty(key, value, 'important');

// Keep the measured layout, fonts and styles of the capture, including its shadow root.
// Only the selected components are visible on the title.
async function pieces(parent, lifts, first, names) {
  const host = el('div', 'x-part', parent);
  const { root, meta } = await lifts.part(host, first);
  const nodes = names.map((name) => region(root, name));
  const ancestors = new Set();
  for (const n of nodes) for (let a = n.parentElement; a; a = a.parentElement) ancestors.add(a);
  for (const a of ancestors) {
    style(a, 'visibility', 'hidden');
    style(a, 'overflow', 'visible');
    for (const child of a.children) if (!ancestors.has(child) && !nodes.includes(child)) style(child, 'opacity', '0');
  }
  return nodes.map((n, i) => {
    style(n, 'visibility', 'visible');
    style(n, 'transform-origin', '50% 50%');
    if (getComputedStyle(n).display === 'inline') style(n, 'display', 'inline-block');
    const b = meta.parts[names[i]].box;
    const above = Math.ceil(names.length / 2), top = i < above;
    const j = top ? i : i - above, count = top ? above : names.length - above;
    const lane = j - (count - 1) / 2, side = top ? -1 : 1;
    const x = 960 + lane * 580, y = 540 + side * (322 - Math.abs(lane) * 78);
    const z = Math.min(3.6, 495 / b.w, 165 / b.h);
    return { n, name: names[i], b, x, y, z, angle: side * [6, -4, 7][j] };
  });
}

export async function assemble({ bk, dim, B, C, lifts, first }) {
  const { tr, lit } = C;
  const anchors = [];
  let travel = 0;
  const graphic = B.graphic && graphicLayer(bk, B.graphic, B.D, (name, [x, y, w, h]) => {
    const anchor = { name, w, h };
    anchors.push(anchor);
    return ctx => {
      const cx = x + w / 2, cy = y + h / 2;
      ctx.translate(lerp(cx, anchor.x, travel), lerp(cy, anchor.y, travel));
      const scale = lerp(1, anchor.scale, travel);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);
    };
  });
  const parts = B.parts?.length ? await pieces(bk, lifts, first, B.parts) : [];
  const stage = el('div', 'x-layer', bk);
  const title = textBlock(stage, B.text, {
    size: B.size ?? 152, weight: 590, tracking: B.tracking ?? -0.056, at: [960, B.y ?? 540],
    entrance: 'words', accent: B.accent, from: 1,
  }, { tin: tr.rise, tout: tr.out, stagger: 0.12 });
  title.node.style.color = 'var(--film-headline)';
  const match = (scene) => {
    const origin = bk.getBoundingClientRect();
    for (const a of anchors) {
      const r = region(scene.base, a.name).getBoundingClientRect();
      a.x = r.x + r.width / 2 - origin.x;
      a.y = r.y + r.height / 2 - origin.y;
      a.scale = Math.min(r.width / a.w, r.height / a.h);
    }
    for (const p of parts) {
      const node = region(scene.base, p.name), r = node.getBoundingClientRect();
      p.target = { x: r.x + r.width / 2 - origin.x, y: r.y + r.height / 2 - origin.y, z: r.width / p.b.w };
      p.node = node;
      p.opacity = [node.style.getPropertyValue('opacity'), node.style.getPropertyPriority('opacity')];
    }
  };
  const handoff = (active) => {
    for (const p of parts) p.node.style.setProperty('opacity', ...(active ? ['0', 'important'] : p.opacity));
  };
  const seek = (t) => {
    const q = clamp01((t - tr.out.at) / tr.out.dur);
    travel = land(q);
    graphic?.(t, anchors.length ? 1 - ease('sineInOut')(clamp01((q - 0.76) / 0.24)) : 1 - travel);
    dim.style.opacity = String(lerp(B.dimFrom ?? 0, B.dim ?? 0, tr.rise.p(t)) * (1 - q));
    title.set(t + 0.11 * (1 - clamp01(t / lit)));
    stage.style.transform = `translateY(${-290 * land(q)}px)`;
    stage.style.opacity = String(1 - land(q * 1.75));
    parts.forEach(({ n, x, y, z, b, angle, target }, i) => {
      const lead = settle(clamp01((t + 0.23 - i * 0.055) / Math.max(0.45, lit)));
      const u = land(clamp01((q - i * 0.035) / (1 - i * 0.035)));
      const lift = (1 - lead) * 165 + 13 * Math.sin(1.9 * t + i * 2.2);
      const dx = lerp(x, target.x, u) - (b.x + b.w / 2);
      const dy = lerp(y + lift, target.y, u) - (b.y + b.h / 2) - 55 * Math.sin(Math.PI * u);
      style(n, 'transform', `translate(${dx}px,${dy}px) rotate(${angle * (1 - u)}deg) scale(${lerp(z, target.z, u)})`);
      style(n, 'opacity', String(lead));
    });
  };
  return { match, handoff, seek, z: () => 3, text: C.text.map((x) => ({ ...x, size: title.size })) };
}

// A source row moves over its own screen, then gives way to the destination component.
// The destination and the sound both land on the final frame of the move.
export function transfer(parent, base, over, start, dest, sw, same) {
  const source = region(base, sw.from), target = region(over, sw.region);
  if (same) style(region(base, sw.region), 'opacity', '0');
  const color = getComputedStyle(target).backgroundColor;
  const position = getComputedStyle(source).position;
  const shape = el('div', 'x-layer x-transfer', parent);
  Object.assign(shape.style, { background: color, borderRadius: getComputedStyle(target).borderRadius });
  const css = source.style.cssText;
  const dx = dest.x + dest.w / 2 - (start.x + start.w / 2), dy = dest.y + dest.h / 2 - (start.y + start.h / 2);
  return (t) => {
    const u = t + 1e-6 >= sw.at + sw.dur ? 1 : land(clamp01((t - sw.at) / sw.dur)), hand = clamp01((u - 0.3) / 0.38);
    const x = dx * u, y = dy * u - 52 * Math.sin(Math.PI * u);
    source.style.cssText = css;
    shape.style.display = u > 0 && u < 1 ? 'block' : 'none';
    if (u === 0) return;
    style(source, 'opacity', String(1 - hand));
    if (u === 1) return;
    if (position === 'static') style(source, 'position', 'relative');
    style(source, 'z-index', '10');
    style(source, 'translate', `${x}px ${y}px`);
    style(source, 'scale', String(1 - 0.25 * u));
    const w = lerp(start.w, dest.w, u), h = lerp(start.h, dest.h, u);
    Object.assign(shape.style, { width: `${w}px`, height: `${h}px`, opacity: String(hand),
      transform: `translate(${start.x + x + (start.w - w) / 2}px,${start.y + y + (start.h - h) / 2}px)` });
  };
}
