// node --test: the 16x16 tile metric catches a local defect that whole-image SSIM averages away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tileMax } from './tiles.mjs';

const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const dir = mkdtempSync(join(tmpdir(), 'product-demo-tiles-'));
const png = (name, draw = '') => {
  const f = join(dir, name);
  execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', `color=0x404040:s=64x48,format=rgba${draw}`, '-frames:v', '1', '-y', f]);
  return f;
};
const near = (got, want) => assert.ok(Math.abs(got - want) < 0.01, `got ${got}, want ${want}`);

test('identical images score 0; a 16x16 patch 40 levels brighter scores 40', async () => {
  const a = png('a.png');
  near(await tileMax(a, a), 0);
  near(await tileMax(a, png('b.png', ',drawbox=x=16:y=16:w=16:h=16:color=0x686868:t=fill')), 40);
});

test('a patch straddling four tiles scores 10 (64 of 256 px each); a crop limits the region', async () => {
  const a = png('a.png');
  const c = png('c.png', ',drawbox=x=8:y=8:w=16:h=16:color=0x686868:t=fill');
  near(await tileMax(a, c), 10);
  near(await tileMax(a, c, { crop: { x: 32, y: 0, w: 32, h: 48 } }), 0);
});

test('different sizes score Infinity', async () => {
  const a = png('a.png');
  const f = join(dir, 'small.png');
  execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'color=0x404040:s=32x48,format=rgba', '-frames:v', '1', '-y', f]);
  assert.equal(await tileMax(a, f), Infinity);
});
