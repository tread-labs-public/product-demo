// The film's surfaces: a dark card with light running along its rim, the pointer and the spark. Units are stage pixels.
import { channels, clamp, px, tone } from './motion.mjs';

const inset = { inset: '0', borderRadius: 'inherit' };

function layer(parent, style) {
  const node = document.createElement('div');
  Object.assign(node.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' }, style);
  parent.append(node);
  return node;
}

// The point at `phase` of a rounded box's edge, at an even speed round it.
function boundary(w, h, r, phase) {
  const a = w - 2 * r, b = h - 2 * r, arc = r * Math.PI / 2;
  const half = a + b + arc * 2;
  const d = (phase - Math.floor(phase)) * 2 * half;
  const u = d >= half ? d - half : d;
  let x, y;
  if (u < a) {
    x = r + u;
    y = 0;
  } else if (u < a + arc) {
    const angle = (u - a) / r;
    x = w - r + r * Math.sin(angle);
    y = r - r * Math.cos(angle);
  } else if (u < a + arc + b || !r) {
    x = w;
    y = r + u - a - arc;
  } else {
    const angle = (u - a - arc - b) / r;
    x = w - r + r * Math.cos(angle);
    y = h - r + r * Math.sin(angle);
  }
  return d >= half ? [w - x, h - y] : [x, y];
}

// A faint seeded grain, so the dark face shows no bands.
let grain;
function texture() {
  if (grain) return grain;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 64;
  const context = tile.getContext('2d');
  const image = context.createImageData(64, 64);
  let state = 417;
  for (let i = 0; i < image.data.length; i += 4) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = state >>> 24;
    image.data[i + 3] = 3;
  }
  context.putImageData(image, 0, 0);
  grain = 'url(' + tile.toDataURL() + ')';
  return grain;
}

const materials = () => ({
  accent: { core: tone('#ffb16f'), fire: channels(tone('#ff8037')), haze: channels(tone('#fb5d1f')), face: '#0f1113' },
  mint: { core: '#a6ffd9', fire: '61,243,158', haze: '17,186,104', face: '#091614' },
  neutral: { core: '#e0e5e6', fire: '170,185,194', haze: '108,130,148', face: '#121416' },
});

export function createShell(parent) {
  const looks = materials();
  const node = layer(parent, { transformOrigin: '50% 50%', overflow: 'visible', opacity: '0' });
  const face = layer(node, {
    ...inset,
    backgroundImage: texture() + ', radial-gradient(ellipse 78% 115% at 1% 1%, #ffffff09, transparent 90%), linear-gradient(147deg, #ffffff04, transparent 85%)',
    boxShadow: '0 5px 11px #00000055, 0 22px 54px #00000088, 0 5px 120px #00000033',
  });
  const spill = layer(node, {});
  const glow = layer(spill, {});
  const content = layer(node, { ...inset, overflow: 'hidden' });
  layer(node, {
    ...inset, boxShadow: 'inset 0 0 0 1px #d7dce528, inset 0 1px 0 #ffffff0d',
    maskImage: 'linear-gradient(145deg, #000 5%, #00000044 52%, #00000099 100%)',
  });
  const silver = layer(node, {
    ...inset, maskImage: 'radial-gradient(ellipse 29% 88% at 0% 9%, #000 0%, #00000066 40%, transparent 92%)',
  });
  const core = layer(node, inset);
  const reflection = layer(node, inset);
  const set = ({ x = 0, y = 0, w = 0, h = 0, r = Math.min(w, h) * .095, phase = 0, heat = .7,
    opacity = 1, scale = 1, blur = 0, look = 'accent' }) => {
    node.style.display = w > 0 && h > 0 && opacity > 0 && scale > 0 ? 'block' : 'none';
    if (node.style.display === 'none') return;
    const radius = Math.min(Math.max(0, r), w / 2, h / 2);
    Object.assign(node.style, {
      width: px(w), height: px(h), borderRadius: px(radius),
      transform: 'translate(' + px(x) + ',' + px(y) + ') scale(' + scale + ')',
      filter: blur > .01 ? 'blur(' + px(blur) + ')' : 'none', opacity: String(clamp(opacity)),
    });
    const m = looks[look];
    const power = clamp(heat);
    const k = Math.min(1.2, Math.max(.45, Math.sqrt(w * h / 1050000)));
    const line = Math.max(1, 1.7 * k);
    face.style.backgroundColor = m.face;
    silver.style.boxShadow = 'inset 0 0 0 ' + px(Math.max(1, 1.45 * k)) + ' #f3f8ffac';
    const [sx, sy] = boundary(w, h, radius, phase);
    const [rx, ry] = boundary(w, h, radius, phase + .265);
    const spreadX = Math.max(52 * k, w * .35), spreadY = Math.max(52 * k, h * .81);
    const mask = (cx, cy, a, b) => 'radial-gradient(ellipse ' + px(a) + ' ' + px(b) + ' at ' + px(cx) + ' ' + px(cy)
      + ', black 0%, #000e 20%, #00000077 56%, transparent 100%)';
    const pad = Math.ceil(255 * k);
    Object.assign(spill.style, {
      inset: px(-pad), opacity: String(power),
      maskImage: mask(sx + pad, sy + pad, spreadX * 1.16, spreadY * 1.05),
    });
    const shadow = (width, color, alpha) => '0 0 ' + px(width * k) + ' rgba(' + color + ',' + alpha + ')';
    const lobes = [shadow(7, m.fire, .98), shadow(32, m.haze, .71), shadow(110, m.haze, .5), shadow(290, m.fire, .28)];
    Object.assign(glow.style, {
      inset: px(pad), borderRadius: px(radius),
      boxShadow: [...lobes, ...lobes.map((lobe) => 'inset ' + lobe)].join(','),
    });
    Object.assign(core.style, {
      opacity: String(power), maskImage: mask(sx, sy, spreadX, spreadY),
      boxShadow: 'inset 0 0 0 ' + px(line) + ' ' + m.core + ', 0 0 ' + px(3 * k) + ' ' + px(.8 * k) + ' ' + m.core,
    });
    Object.assign(reflection.style, {
      opacity: String(power * .8), maskImage: mask(rx, ry, spreadX * .66, spreadY * .54),
      boxShadow: 'inset 0 0 0 ' + px(Math.max(.85, k)) + ' ' + m.core,
    });
  };
  return { node, content, set };
}

export function createPointer(parent) {
  const arrow = layer(parent, {
    width: '84px', height: '104px', transformOrigin: '6px 6px', left: '-6px', top: '-6px',
    filter: 'drop-shadow(0 5px 6px #000a)', opacity: '0',
  });
  arrow.innerHTML = '<svg viewBox="0 0 84 104" width="84" height="104" fill="#070809" stroke="#f7f7f6" stroke-width="3.1" stroke-linejoin="round"><path d="M6 9 Q6 3 11 7 L76 69 Q80 74 73 74 L39 71 L11 95 Q4 100 4 91 Z"/></svg>';
  return ({ x = 0, y = 0, opacity = 1, press = 0, scale = 1 }) => {
    arrow.style.transform = 'translate(' + px(x) + ',' + px(y) + ') scale(' + scale * (1 - clamp(press) * .19) + ')';
    arrow.style.opacity = String(clamp(opacity));
  };
}

export function createSpark(parent) {
  const pin = layer(parent, { width: '1px', height: '1px', background: '#fff', borderRadius: '50%', opacity: '0' });
  return ({ x = 0, y = 0, opacity = 1, size = 6, color = tone('#ff914d') }) => {
    const d = Math.max(0, size);
    Object.assign(pin.style, {
      transform: 'translate(' + px(x - d / 2) + ',' + px(y - d / 2) + ')',
      width: px(d), height: px(d), opacity: String(clamp(opacity)),
      boxShadow: '0 0 ' + px(d * .65) + ' ' + px(d * .17) + ' #fff, 0 0 ' + px(d * 2.2) + ' ' + px(d * .45)
        + ' ' + color + ', 0 0 ' + px(d * 6) + ' ' + px(d * 1.2) + ' color-mix(in srgb,' + color + ' 58%, transparent)',
    });
  };
}
