// Builders for the film's own layers. Each appends its elements once and returns a setter, a pure function of its
// arguments: nothing keeps state between calls, reads the clock or animates in CSS.
const SVG = 'http://www.w3.org/2000/svg';

export function el(tag, className, parent, svg = false) {
  const node = svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
  if (className) node.setAttribute('class', className);
  parent.append(node);
  return node;
}

// The spark: a screen-blended halo layer under the spark layer (inner glow, two crossing lens
// rays, white core). Top of the stage.
export function spark(stage) {
  const halo = el('div', 'film-layer film-mover film-spark-halo', stage);
  const root = el('div', 'film-layer film-mover film-spark', stage);
  const glow = el('div', 'film-spark-glow', root);
  const svg = el('svg', '', root, true);
  svg.setAttribute('viewBox', '-200 -200 400 400');
  const defs = el('defs', '', svg, true);
  const grad = el('linearGradient', '', defs, true);
  grad.id = 'film-ray';
  grad.setAttribute('gradientUnits', 'objectBoundingBox');
  for (const [offset, color] of [['0', 'var(--film-spark-tip)'], ['0.2', 'var(--film-spark-ray)'], ['0.8', 'var(--film-spark-ray)'], ['1', 'var(--film-spark-tip)']]) {
    const s = el('stop', '', grad, true);
    s.setAttribute('offset', offset);
    s.style.stopColor = color; // var() only works in style, not in presentation attributes
  }
  const rays = el('g', '', svg, true);
  // One lens per axis: width 7.2 * sqrt(1 - (r / L)^2) for half-length L (the rx set below).
  const arms = [0, 90].map((deg) => {
    const lens = el('ellipse', '', rays, true);
    lens.setAttribute('ry', '3.6');
    lens.setAttribute('fill', 'url(#film-ray)');
    lens.setAttribute('transform', `rotate(${deg})`);
    return lens;
  });
  const core = el('div', 'film-spark-core', root);
  return ({ x, y, theta, core: kc, glow: kg, halo: kh, rays: kr, armA, armB }) => {
    halo.style.transform = `translate(${x}px, ${y}px) scale(${kh})`;
    root.style.transform = `translate(${x}px, ${y}px)`;
    glow.style.transform = `scale(${kg})`;
    core.style.transform = `scale(${kc})`;
    rays.setAttribute('transform', `rotate(${theta}) scale(${kr})`); // a flare scales the whole ray, width too
    arms[0].setAttribute('rx', String(armA));
    arms[1].setAttribute('rx', String(armB));
  };
}

// The cursor: a desktop arrow whose tip sits on (x, y), height px tall, and the soft ring a click spreads where it
// landed (ring.x, ring.y), which stays there while the arrow moves on.
const ARROW = { d: 'M0 0 L0 17 L4.2 13.2 L7.1 19.6 L9.6 18.5 L6.8 12.3 L12.4 12.3 Z', w: 12.4, h: 19.6, pad: 1.5 };
export function pointer(stage, height) {
  const u = height / ARROW.h; // master px per path unit
  const [x0, w, h] = [-ARROW.pad, ARROW.w + 2 * ARROW.pad, ARROW.h + 2 * ARROW.pad];
  const ring = el('div', 'film-layer film-mover film-ring', stage);
  const svg = el('svg', 'film-layer film-mover film-pointer', stage, true);
  svg.setAttribute('viewBox', `${x0} ${x0} ${w} ${h}`);
  Object.assign(svg.style, { width: `${w * u}px`, height: `${h * u}px` });
  el('path', '', svg, true).setAttribute('d', ARROW.d);
  const set = ({ x, y, alpha, dip, ring: r }) => {
    svg.style.display = alpha > 0 ? 'block' : 'none';
    svg.style.opacity = String(alpha);
    // the tip (path 0,0) to the svg's origin, the dip about the tip, the tip to (x, y)
    svg.style.transform = `translate(${x}px, ${y}px) scale(${dip}) translate(${x0 * u}px, ${x0 * u}px)`;
    ring.style.display = alpha > 0 && r ? 'block' : 'none';
    // Both on every call, hidden too: no click leaves its ring's state behind.
    const c = r ?? { x, y, r: 0, a: 0 };
    ring.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.r / 100})`;
    ring.style.opacity = String(alpha * c.a);
  };
  return { set };
}
