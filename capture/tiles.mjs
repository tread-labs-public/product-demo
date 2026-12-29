// tiles.mjs: the largest mean absolute difference (0..255, worst channel) over 16x16 px tiles of two PNGs,
// both flattened over mid grey first (as lift.mjs compare does, so alpha differences count). Whole-image
// SSIM passes a 3 px shift of a small text patch; this scores it far above TILE_PASS.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const TILE_PASS = 16;

async function rgba(file, crop) {
  const head = await readFile(file);
  const w = crop ? crop.w : head.readUInt32BE(16);
  const h = crop ? crop.h : head.readUInt32BE(20);
  const vf = `${crop ? `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},` : ''}format=rgba`;
  const { stdout } = await run(FFMPEG, ['-v', 'error', '-i', file, '-vf', vf, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 28 });
  if (stdout.length !== w * h * 4) throw new Error(`tiles: ${file} decoded ${stdout.length} bytes, want ${w}x${h}x4`);
  return { w, h, d: stdout };
}

export async function tileMax(a, b, { crop, tile = 16 } = {}) {
  const [A, B] = await Promise.all([rgba(a, crop), rgba(b, crop)]);
  if (A.w !== B.w || A.h !== B.h) return Infinity;
  const flat = (d, p, c) => (d[p + c] * d[p + 3] + 128 * (255 - d[p + 3])) / 255;
  let worst = 0;
  for (let ty = 0; ty < A.h; ty += tile) {
    for (let tx = 0; tx < A.w; tx += tile) {
      const sum = [0, 0, 0];
      let n = 0;
      for (let y = ty; y < Math.min(ty + tile, A.h); y++) {
        for (let x = tx; x < Math.min(tx + tile, A.w); x++, n++) {
          const p = (y * A.w + x) * 4;
          for (let c = 0; c < 3; c++) sum[c] += Math.abs(flat(A.d, p, c) - flat(B.d, p, c));
        }
      }
      worst = Math.max(worst, ...sum.map((s) => s / n));
    }
  }
  return worst;
}
