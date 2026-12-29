// The symbol, the tiles, the corner marks and the pointer. Pixel art moves on every second frame; only the app's camera
// moves on every frame.
import { F } from './timing.mjs';
import { center, corners, H, mix, phase, smooth, snap, tip, U, unit, W } from './camera.mjs';
import { bitmap, glow, hash, ink, lit, litRim } from './px.mjs';
import { INK } from './palette.mjs';

const twos = (n) => Math.floor(n / 2) * 2;
const POINTER = bitmap([
  'X..........', 'XX.........', 'XOX........', 'XOOX.......', 'XOOOX......', 'XOOOOX.....', 'XOOOOOX....', 'XOOOOOOX...',
  'XOOOOOOOX..', 'XOOOOOOOOX.', 'XOOOOOXXXXX', 'XOOXOOX....', 'XOX.XOOX...', 'XX..XOOX...', 'X....XOOX..', '.....XXXX..',
]);

export function pointer(f, box, labelEnd, cream) {
  if (f < F.cursor || f >= F.release + 4) return;
  const [cx, cy] = center(box);
  // once the picture has cut to another place, the button is gone and so is its pointer
  if (f >= F.release && (cx < 0 || cy < 0 || cx > W || cy > H)) return;
  const [tx, ty] = tip(box, labelEnd);
  const u = 1 - (1 - phase(twos(f - F.cursor) + 2, 0, 14)) ** 2.6;
  const x = snap(mix(tx > 1190 ? 960 : 1815, tx, u));
  const y = snap(mix(1185, ty, 1 - (1 - u) ** 1.7)) + (f >= F.press && f < F.release && box.h >= 4 * U ? U : 0);
  for (const [i, j, ch] of POINTER.cells) {
    if (f >= F.release && hash(i * 3.1 + j * 7.7) <= (f < F.release + 2 ? 0.4 : 0.78)) continue;
    ink(x + i * U, y + j * U, U, U, ch === 'X' ? INK : cream);
  }
  if (f >= F.press && f < F.press + 2) for (const [i, j] of [[-2, 1], [-1, 3], [2, 0], [3, 1]]) litRim(x + i * U, y + j * U, U);
}

export function lock(box, age) {
  const { x0, y0, x1, y1, arm } = corners(box, age);
  for (const [x, y, dx, dy] of [[x0, y0, U, U], [x1, y0, -U, U], [x0, y1, U, -U], [x1, y1, -U, -U]]) {
    for (let i = 0; i < arm; i += 1) { litRim(x + dx * i, y, U); if (i) litRim(x, y + dy * i, U); }
  }
}

// Two sets of 120 px tiles that grow or shrink around a point.
function checker(age, [ox, oy], entering) {
  const p = entering ? [0.245, 0.52, 0.71, 0.84, 0.93, 0.98, 1][Math.min(6, Math.floor(age / 2))] : smooth(unit(twos(age) / 16));
  const far = Math.hypot(Math.max(ox, W - ox), Math.max(oy, H - oy));
  for (let j = 0; j < 9; j += 1) {
    for (let i = 0; i < 16; i += 1) {
      const x = i * 120 + 60, y = j * 120 + 60, r = Math.hypot(x - ox, y - oy) / far;
      const q = unit((p - (0.46 * (entering ? r : 1 - r) + 0.3 * ((i + j) % 2))) / 0.24);
      const size = snap(120 * (entering ? q : 1 - q));
      if (size) lit(x - size / 2, y - size / 2, size, size);
    }
  }
}

const GLYPHS = {
  check: ['..........XX', '.........XXX', '........XXX.', '.......XXX..', '......XXX...', 'XX...XXX....', 'XXX.XXX.....', '.XXXXX......', '..XXX.......', '...X........'],
  plus: ['....XXX....', '....XXX....', '....XXX....', '....XXX....', 'XXXXXXXXXXX', 'XXXXXXXXXXX', 'XXXXXXXXXXX', '....XXX....', '....XXX....', '....XXX....', '....XXX....'],
  bolt: ['.....XXXX.', '....XXXX..', '...XXXX...', '..XXXX....', '.XXXX.....', 'XXXXXXXXXX', 'XXXXXXXXX.', '....XXXX..', '...XXXX...', '..XXXX....', '.XXXX.....', '.XX.......', 'X.........'],
  link: ['.........XXXX..', '........XXXXXX.', '.......XX...XXX', '......XX.....XX', '.....XX......XX', '.....XX..XX.XX.', '..XXXX..XX.XX..', '.XX....XX.XX...', 'XX....XX..X....', 'XX......XX.....', 'XXX....XX......', '.XXXXXXX.......', '..XXXXX........'],
};
const TICKED = ['.......XX', '......XX.', '.....XX..', 'XX..XX...', '.XXXX....', '..XX.....'];
export const TICKS = [10, 16, 22, 26, 30, 34, 36, 38];
export const GRID = [0, 6, 10, 14, 16, 18, 20];
const HAND = [[0, -3], [2, -2], [3, 0], [2, 2], [0, 3], [-2, 2], [-3, 0], [-2, -2]];

// `age` frames into its build, or, when done, into its finish. Each is drawn in its own cells around [x, y].
function symbol(kind, age, done, x, y, cell, colour) {
  const tile = (i, j, w = 1, h = 1) => (colour ? ink : lit)(x + i * cell, y + j * cell, w * cell, h * cell, colour);
  const path = (rows, amount) => {
    const b = bitmap(rows);
    for (const [i, j] of b.cells) {
      const n = amount * (b.w + b.h + 4) - i - (b.h - j - 1);
      if (n >= 0) tile(i - b.w / 2, j - b.h / 2 + (n < 2 ? 1 : 0));
    }
  };
  if (kind === 'grid') {
    for (let k = 0; k < 7; k += 1) {
      const n = age - GRID[k];
      if (!done && n < 0) continue;
      const i = -11.5 + (k % 4) * 6, j = -4 + Math.floor(k / 4) * 5 + (!done && n < 2 ? 1 : 0);
      if (done && age >= [0, 4, 6, 8, 10, 12, 14][k]) tile(i, j, 5, 3);
      else { tile(i, j, 5, 0.5); tile(i, j + 2.5, 5, 0.5); tile(i, j + 0.5, 0.5, 2); tile(i + 4.5, j + 0.5, 0.5, 2); }
    }
    if (done || age >= 28) { tile(7.5, 2, 3); tile(8.5, 1, 1, 3); }
  } else if (kind === 'clock') {
    for (let i = -6; i <= 6; i += 1) {
      for (let j = -6; j <= 6; j += 1) {
        const r = Math.hypot(i, j), angle = (Math.atan2(i, -j) / (2 * Math.PI) + 1) % 1;
        if (r >= 5.5 && r < 6.5 && (done || angle < (age + 2) / 8)) tile(i - 0.5, j - 0.5);
      }
    }
    if (done) path(TICKED, unit((age + 2) / 12));
    else if (age >= 8) {
      const n = TICKS.filter((t) => t <= age).length, [a, b] = HAND[n % 8];
      for (let k = 0; k <= 3; k += 1) tile(Math.round((a * k) / 3) - 0.5, Math.round((b * k) / 3) - 0.5);
      for (let k = 1; k <= n; k += 1) { const [i, j] = HAND[k % 8]; tile(Math.round(i * 1.5) - 0.5, Math.round(j * 1.5) - 0.5); }
    }
  } else if (kind === 'fold') {
    const rows = done ? Math.max(0, 5 - Math.floor(age / 2)) : TICKS.slice(0, 5).filter((t) => t <= age).length, top = -rows - 1;
    tile(-8, top, 10, 2);
    for (let k = -2; k <= 2; k += 1) { if (rows) tile(k + 5, top + 1 - Math.abs(k)); else tile(6 - Math.abs(k), top + k + 0.5); }
    for (let i = 0; i < rows; i += 1) { tile(-7, top + 3 + i * 2); tile(-5, top + 3 + i * 2, [7, 11, 5, 9, 8][i]); }
  } else if (kind === 'chart') {
    [4, 7, 5, 9, 12].forEach((h, k) => {
      const length = Math.round(mix(done ? 2 : 0, h, done ? phase(age, k * 2, k * 2 + 4) : phase(age, k * 4, k * 4 + 12)));
      if (length) tile(k * 3 - 7, 6 - length, 2, length);
    });
  } else path(Array.isArray(kind) ? kind : GLYPHS[kind], done ? 1 : 1 - (1 - unit((age + 2) / 30)) ** 2);
}

function burst(f, [x, y], radius, dark) {
  if (f < 0 || f >= 12) return;
  const size = f < 6 ? 2 * U : U;
  for (let k = 0; k < 12; k += 1) {
    const r = radius + twos(f) * (k % 2 ? 6 : 12), a = (k * Math.PI) / 6;
    const i = snap(x + r * Math.sin(a)), j = snap(y + r * Math.cos(a));
    if (j < U || j + size > (dark ? H - U : 541)) continue; // clear of the line of type below
    (dark ? ink : lit)(i, j, size, size, INK);
  }
}

export function opening(f, kind, box, cream) {
  if (f >= F.wide) return;
  const t = twos(f), origin = [960, 309], cell = 30;
  if (f < F.checker) {
    glow(...origin, 690, 0.26);
    symbol(kind, t, false, ...origin, cell);
    burst(t - 38, origin, kind === 'grid' ? 386 : 247, false);
    for (let k = 0; k < 24; k += 1) { // sparks rise from the floor
      const age = (t + Math.floor(hash(k * 2.1) * 60)) % 60;
      if (age % 6 !== 5) lit(Math.floor(hash(k * 3.4) * 384) * 5, 1085 - age * (5 + 5 * (k % 3)), k % 3 ? 5 : 10, 5);
    }
    return;
  }
  if (f < F.reveal) {
    checker(t - F.checker, origin, true);
    symbol(kind, t, false, ...origin, cell, INK);
    return;
  }
  // the symbol shrinks towards the control it stands for, and is gone before it would cover the label
  const dest = center(box), n = t - F.reveal, p = smooth(unit(n / 14));
  checker(n, dest, false);
  if (n < 12) symbol(kind, t, false, mix(origin[0], dest[0], p), mix(origin[1], dest[1], p), n < 4 ? cell : n < 8 ? 15 : 10, n < 10 ? INK : cream);
}

export function closing(f, kind, box) {
  if (f < F.exit || f >= F.payoff) return;
  if (f < F.plate) { checker(f - F.exit, center(box), true); return; }
  const age = twos(f - F.plate), p = smooth(phase(age, 14, 30)), big = Array.isArray(kind) && kind.length > 14 ? 30 : 60;
  if (f < F.clear) lit(0, 0, W, H); else checker(f - F.clear, [960, 320], false);
  // dark on the plate, then lit once the plate has cleared, at the size of the logo that takes its place
  symbol(kind, age, true, 960, mix(540, 320, p), age < 16 ? big : age < 22 ? 30 : kind === 'grid' ? 10 : 15, age < 28 ? INK : null);
  burst(age - 8, [960, 540], kind === 'grid' ? 735 : Math.min(450, big * 7.5), true);
}
