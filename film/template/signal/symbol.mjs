// The film's symbol, drawn by the two inputs: each stream of light ends where a stroke of it starts.
import { SILVER, clamp, mix, tone } from './motion.mjs';

const NS = 'http://www.w3.org/2000/svg';
const phase = (x, a, b) => clamp((x - a) / (b - a));
const soft = (x) => x * x * (3 - 2 * x);
const point = (a, b, u) => [mix(a[0], b[0], u), mix(a[1], b[1], u)];
const polar = (a, r) => [280 + r * Math.cos(a), 280 + r * Math.sin(a)];
const xy = (p) => p[0].toFixed(2) + ',' + p[1].toFixed(2);
const stroke = (path, w = 10) => ({ path, w });
const segment = (a, b, c, d, t) => {
  const left = point(a, b, t), middle = point(b, c, t), right = point(c, d, t);
  return point(point(left, middle, t), point(middle, right, t), t);
};

function fingerprint() {
  const paths = [];
  for (let i = 0; i < 8; ++i) {
    const r = 24 + i * 23.5, y = 232 - i;
    const left = [158 - 13.5 * i, 466 - i * 18 - .9 * i * i];
    const right = [407 + 13 * i, 460 - i * 13.5 - 1.22 * i * i];
    const arch = [
      left, [244 - 24 * i, 410 - 17 * i], [253 - 23 * i, 294 - 4.1 * i], [280 - r, y],
      [282 - r, y - .54 * r], [278 - .55 * r, y - r], [280, y - r],
      [279 + .59 * r, y - r], [280 + r, y - .59 * r], [280 + r, y],
      [278 + r, 335 - 8 * i], [292 + r, 408 - 17 * i], right,
    ];
    if (i % 2) arch.reverse();
    const arc = arch.map((p, k) => (k === 0 ? 'M' : k % 3 === 1 ? 'C' : ' ') + xy(p)).join('');
    paths.push(stroke(arc, 11.8 - .38 * i));
  }
  paths.push(
    stroke('M280,236 C281,331 265,427 188,486', 12),
    stroke('M374,482 C328,448 289,398 294,339', 11.5),
    stroke('M217,500 C253,467 272,428 278,394', 11.5),
    stroke('M338,498 Q303,460 292,424', 11),
    stroke('M246,510 Q275,476 278,451', 10.8),
    stroke('M304,509 Q287,490 288,475', 10.3),
  );
  return { paths, ports: [], transform: 'rotate(10 280 280)' };
}

function stack() {
  const paths = [], ports = [];
  for (let i = 0; i < 5; ++i) {
    const y = 128 + i * 76;
    const start = [86, y], end = [258 + i * 53, y];
    paths.push(stroke('M' + xy(start) + 'H' + end[0], 18));
    paths.push(stroke('M' + xy([end[0] - 47, y + 24]) + 'H86', 4));
    ports.push({ p: end, radius: 17 });
  }
  return { paths, ports };
}

function network() {
  const paths = [], ports = [{ p: [280, 280], radius: 35 }];
  const points = Array.from({ length: 6 }, (_, i) => polar(-Math.PI / 2 + i * Math.PI / 3, 201));
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    const via = point(point(p, q, .5), [280, 280], .26);
    paths.push(stroke('M280,280L' + xy(p), 9));
    paths.push(stroke('M' + xy(p) + 'Q' + xy(via) + ' ' + xy(q), 6.5));
    ports.push({ p, radius: 18 });
  });
  return { paths, ports };
}

function node(parent, tag, attrs = {}) {
  const el = document.createElementNS(NS, tag);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  parent.append(el);
  return el;
}
function local(path, d) {
  const { x, y } = path.getPointAtLength(d);
  return [x, y];
}
function pin(parent, radius, halo) {
  const g = node(parent, 'g');
  node(g, 'circle', { r: radius * 5.8, fill: halo });
  node(g, 'circle', { r: radius, fill: tone('#ff9e50') });
  node(g, 'circle', { r: radius * .54, fill: tone('#fff8e4') });
  return (at, opacity) => {
    g.setAttribute('transform', 'translate(' + xy(at) + ')');
    g.setAttribute('opacity', opacity);
  };
}

let serial = 0;
export function createSymbol(parent, kind) {
  const { paths, ports, transform } = { fingerprint, stack, network }[kind]();
  const root = node(parent, 'svg', { width: 560, height: 560, viewBox: '0 0 560 560', 'aria-hidden': 'true' });
  root.style.cssText = 'position:absolute;left:0;top:0;display:block;overflow:visible;pointer-events:none';
  const defs = node(root, 'defs');
  const id = 'signal-ridges-' + ++serial;
  const grad = node(defs, 'linearGradient', { id, x1: 66, y1: 120, x2: 460, y2: 418, gradientUnits: 'userSpaceOnUse' });
  for (const [offset, color] of [[0, '#ff5622'], [.26, '#ffaf63'], [.52, '#ff701d'], [.8, '#ff9336'], [1, '#ff5a23']]) {
    node(grad, 'stop', { offset, 'stop-color': tone(color) });
  }
  const halo = node(defs, 'radialGradient', { id: id + '-halo' });
  for (const [offset, alpha] of [[0, .9], [.24, .32], [.57, .08], [1, 0]]) {
    node(halo, 'stop', { offset, 'stop-color': tone('#ff872d'), 'stop-opacity': alpha });
  }
  const glow = 'url(#' + id + '-halo)';
  const world = node(root, 'g', { transform: transform || 'none' });
  const mist = node(world, 'g', { fill: 'none', stroke: tone('#ff5b10'), 'stroke-linecap': 'round' });
  mist.style.filter = 'blur(15px)';
  const ridges = node(world, 'g', { fill: 'none', stroke: 'url(#' + id + ')', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  const sparks = node(world, 'g');
  const strands = paths.map(({ path, w }, i) => {
    const hot = node(ridges, 'path', { d: path, 'stroke-width': w });
    const bloom = node(mist, 'path', { d: path, 'stroke-width': w * 1.6 });
    const length = hot.getTotalLength();
    const glint = pin(sparks, Math.min(7, w * .61), glow);
    const split = kind === 'fingerprint' ? [0, .33, 0, .79, .46, 0, .68, .21, .65][i] : 0;
    const junction = split ? split * length : Infinity, gap = w * 2.8;
    const joint = split && i % 2 ? pin(sparks, w * .38, glow) : null;
    const start = .265 + .174 * ((i * .618) % 1) + (i < 3 ? 0 : .03);
    const end = .59 + .21 * i / (paths.length - 1);
    const from = local(hot, 0), next = local(hot, 3);
    const side = from[0] < 280 ? -1 : 1;
    const entry = [280 + side * 358, 265 + Math.sin(i * 2.12) * 61 - side * 52];
    const control = [280 + side * 98, 242 + Math.sin(i * 2.12) * 55 + side * 20];
    const dock = point(from, next, -18);
    const stream = (p) => segment(entry, control, dock, from, p);
    const payload = Array.from({ length: 5 }, (_, j) => {
      const line = node(sparks, 'path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-width': (j ? 2.3 : 4.5) + i % 3 * .8,
        stroke: side < 0 ? tone('#ff944d') : SILVER });
      return (t) => {
        const p = phase(t, start - .255 + j * .016, start + j * .016);
        const q = Math.min(1, p + (j === 0 ? .085 : .044));
        line.setAttribute('opacity', soft(phase(p, 0, .16)) * (1 - soft(phase(p, .82, 1))) * (1 - j * .12));
        line.setAttribute('d', 'M' + xy(stream(p)) + 'L' + xy(stream(q)));
      };
    });
    return (t) => {
      payload.forEach((draw) => draw(t));
      const p = phase(t, start, end);
      const dist = length * soft(p);
      const dash = dist <= junction + gap
        ? Math.min(dist, junction) + ' ' + (length + 1)
        : [junction, gap, dist - junction - gap, length + 1].join(' ');
      if (joint) joint(local(hot, junction), .88 * soft(phase(dist, junction - w, junction + w)));
      for (const layer of [hot, bloom]) {
        layer.setAttribute('stroke-dasharray', dash);
        layer.setAttribute('opacity', clamp(p * 13));
      }
      glint(local(hot, dist), soft(phase(p, 0, .13)) * (1 - soft(phase(p, .71, 1))));
    };
  });
  const terminals = ports.map(({ p, radius }, i) => {
    const g = node(sparks, 'g');
    node(g, 'circle', { r: radius, fill: '#111314', stroke: tone('#ff8e37'), 'stroke-width': radius * .38 });
    node(g, 'circle', { r: radius * .42, fill: tone('#ffd7a1') });
    return (t) => {
      const u = soft(phase(t, .48 + .19 * i / ports.length, .68 + .15 * i / ports.length));
      g.setAttribute('transform', 'translate(' + xy(p) + ') scale(' + u + ')');
    };
  });
  // The finished mark travels through several scenes: do not redraw its paths while only its place changes.
  let previous;
  const set = (p) => {
    const t = Math.min(.84, clamp(p));
    if (previous === t) return;
    previous = t;
    root.style.opacity = String(soft(phase(t, 0, .135)));
    mist.setAttribute('opacity', .23 + .37 * Math.sin(Math.PI * phase(t, .27, .84)));
    strands.forEach((draw) => draw(t));
    terminals.forEach((draw) => draw(t));
  };
  set(0);
  return set;
}
