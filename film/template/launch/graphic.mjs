import { HIDDEN } from '../plain.mjs';

// Expressions are arithmetic on a shot clock and copy index. Never run project text as JavaScript.
const clamp = x => Math.min(1, Math.max(0, x));
const functions = new Map(Object.entries({
  sin: Math.sin, cos: Math.cos, abs: Math.abs, floor: Math.floor,
  sqrt: a => Math.sqrt(Math.max(0, a)), min: (a, b) => Math.min(a, b), max: (a, b) => Math.max(a, b),
  mix: (a, b, p) => a + (b - a) * p,
  ease: (a, b, x) => {
    const p = a === b ? Number(x >= a) : clamp((x - a) / (b - a));
    return p * p * (3 - 2 * p);
  },
}));
const ops = new Map(Object.entries({
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => b ? a / b : 0,
}));
function check(ok, message) {
  if (!ok) throw new Error(message);
}

function expression(value, names) {
  if (Number.isFinite(value)) return () => value;
  check(typeof value === 'string' && value.length <= 240, 'expected a number or a formula up to 240 characters');
  const tokens = value.match(/(?:\d*\.)?\d+|[A-Za-z][A-Za-z0-9]*|\S/g) ?? [];
  let pos = 0;
  function expect(token) {
    check(tokens[pos++] === token, 'expected ' + token + ' in ' + value);
  }
  function atom() {
    const term = tokens[pos++];
    if (term === '-') {
      const a = atom();
      return env => -a(env);
    }
    if (term === '(') {
      const a = parse();
      expect(')');
      return a;
    }
    if (Number.isFinite(Number(term))) return () => Number(term);
    if (names.has(term)) return env => env[term];
    const fn = functions.get(term);
    check(fn, 'unknown term ' + term + ' in ' + value);
    expect('(');
    const args = [];
    for (let i = 0; i < fn.length; i++) {
      if (i) expect(',');
      args.push(parse());
    }
    expect(')');
    return env => fn(...args.map(a => a(env)));
  }
  function parse(level = 0) {
    if (level === 2) return atom();
    let left = parse(level + 1);
    while ((level ? ['*', '/'] : ['+', '-']).includes(tokens[pos])) {
      const op = ops.get(tokens[pos++]), a = left, b = parse(level + 1);
      left = env => op(a(env), b(env));
    }
    return left;
  }
  const read = parse();
  check(pos === tokens.length, 'unexpected term in ' + value);
  return env => {
    const n = read(env);
    return Number.isFinite(n) ? n : 0;
  };
}

const hex = c => typeof c === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c);
function paint(value, number) {
  if (hex(value)) return () => value;
  check(Array.isArray(value) && ['linear', 'radial'].includes(value[0]), 'use #rrggbb, #rrggbbaa or a gradient');
  const linear = value[0] === 'linear', count = linear ? 4 : 3;
  const args = value.slice(1, count + 1).map(number), colors = value.slice(count + 1);
  check(colors.length >= 2 && colors.length <= 8 && colors.every(hex), 'gradient needs 2–8 hex colors');
  return (ctx, env) => {
    const [x, y, a, b] = args.map(f => f(env));
    const g = linear ? ctx.createLinearGradient(x, y, a, b) : ctx.createRadialGradient(x, y, 0, x, y, Math.max(0.1, a));
    colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
    return g;
  };
}

const segments = new Map([['M', 'moveTo'], ['L', 'lineTo'], ['Q', 'quadraticCurveTo'], ['C', 'bezierCurveTo'], ['Z', 'closePath']]);
function outline(kind, args, number) {
  if (kind === 'ellipse' || kind === 'rect') {
    check(args.length === 4, kind + ' needs four coordinates');
    const coords = args.map(number);
    return (ctx, env) => {
      const [x, y, w, h] = coords.map(f => f(env));
      if (kind === 'rect') ctx.rect(x, y, w, h);
      else ctx.ellipse(x, y, Math.abs(w), Math.abs(h), 0, 0, Math.PI * 2);
    };
  }
  check(kind === 'path' && args[0] === 'M', 'use ellipse, rect or path starting with M');
  const path = [];
  for (let i = 0; i < args.length;) {
    const key = args[i++], cmd = segments.get(key);
    check(cmd, 'path needs M, L, Q, C or Z before each segment');
    const count = key === 'Z' ? 0 : key === 'C' ? 6 : key === 'Q' ? 4 : 2;
    const coords = args.slice(i, i + count).map(number);
    check(coords.length === count, 'missing coordinates for ' + key);
    path.push((ctx, env) => ctx[cmd](...coords.map(f => f(env))));
    i += count;
  }
  return (ctx, env) => { for (const draw of path) draw(ctx, env); };
}

export function compileGraphic(data, landing) {
  let budget = 24000, shapes = 0;
  function group(list, names, copies, root = false) {
    check(Array.isArray(list) && list.length && list.length <= 96, 'expected 1–96 graphic commands');
    const number = value => expression(value, names);
    const steps = list.map(row => {
      check(Array.isArray(row) && row.length >= 3, 'each command must be an array');
      budget -= row.length * copies;
      check(budget >= 0, 'reduce repetitions or path length');
      const [kind, a, b, ...rest] = row;
      if (kind === 'land') {
        check(root && landing && typeof a === 'string' && a.length && Array.isArray(b) && b.length === 4 &&
          b.every(Number.isFinite) && b[2] > 0 && b[3] > 0 && rest.length === 1,
        'land needs a first-screen part, [left, top, width, height] and a command list on the title');
        const position = landing(a, b);
        const draw = group(rest[0], new Set(names), copies);
        return (ctx, env) => {
          ctx.save();
          position(ctx);
          draw(ctx, { ...env });
          ctx.restore();
        };
      }
      if (kind === 'let') {
        check(!rest.length && typeof a === 'string' && /^[a-zA-Z][a-zA-Z0-9]{0,23}$/.test(a) &&
          !names.has(a) && !functions.has(a) && !['n', 'i'].includes(a), 'choose a new variable name for ' + a);
        const read = number(b);
        names.add(a);
        return (_, env) => { env[a] = read(env); };
      }
      if (kind === 'repeat') {
        check(!rest.length && !names.has('i') && Number.isInteger(a) && a >= 2 && a <= 256, 'repeat 2–256 times without nesting');
        const draw = group(b, new Set([...names, 'i', 'n']), a);
        return (ctx, env) => {
          const local = { ...env };
          for (let n = 0; n < a; n++) {
            local.n = n;
            local.i = n / (a - 1);
            draw(ctx, local);
          }
        };
      }
      shapes += copies;
      check(shapes <= 1200, 'too many shapes');
      const style = paint(a, number), alpha = number(b);
      if (kind === 'text') {
        const [text, face, align, ...coords] = rest;
        check(typeof text === 'string' && text.trim() && text.length <= 80 && !HIDDEN.test(text),
          'text needs one visible line of up to 80 characters');
        check(['regular', 'bold', 'mono'].includes(face) && ['left', 'center', 'right'].includes(align) && coords.length === 4,
          'text needs regular, bold or mono, left, center or right, then x, centerY, size, maxWidth');
        budget -= text.length * copies;
        check(budget >= 0, 'reduce repeated text');
        const values = coords.map(number);
        return (ctx, env) => {
          const [x, y, size, width] = values.map(f => f(env));
          const opacity = clamp(alpha(env));
          if (!opacity || size <= 0 || width <= 0) return;
          const font = px => face === 'mono' ? `500 ${px}px "Launch Plex Mono"` : `${face === 'bold' ? 700 : 500} ${px}px "Film Inter"`;
          const px = Math.min(512, size);
          ctx.font = font(px);
          const measured = ctx.measureText(text).width;
          if (measured > width) ctx.font = font(px * width / measured);
          ctx.textBaseline = 'middle';
          ctx.textAlign = align;
          ctx.globalAlpha = opacity;
          ctx.fillStyle = style(ctx, env);
          ctx.fillText(text, x, y);
        };
      }
      const width = number(rest.shift());
      const draw = outline(kind, rest, number);
      return (ctx, env) => {
        const opacity = clamp(alpha(env));
        if (!opacity) return;
        ctx.globalAlpha = opacity;
        ctx.beginPath();
        draw(ctx, env);
        const w = width(env);
        if (w > 0) {
          ctx.lineWidth = Math.min(256, w);
          ctx.strokeStyle = style(ctx, env);
          ctx.stroke();
        } else {
          ctx.fillStyle = style(ctx, env);
          ctx.fill();
        }
      };
    });
    return (ctx, env) => { for (const step of steps) step(ctx, env); };
  }
  const run = group(data, new Set(['t', 'u', 'pi']), 1, true);
  check(shapes, 'draw at least one shape');
  return (ctx, t, duration) => run(ctx, { t, u: clamp(t / duration), pi: Math.PI });
}

export function graphicLayer(stage, data, duration, landing) {
  const draw = compileGraphic(data, landing);
  const canvas = document.createElement('canvas');
  canvas.width = 1920;
  canvas.height = 1080;
  canvas.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none';
  stage.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.lineJoin = ctx.lineCap = 'round';
  return (t, opacity = 1) => {
    canvas.style.opacity = String(clamp(opacity));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (opacity > 0) draw(ctx, t, duration);
  };
}
