// node --test: the page in Chrome, opened as render.mjs opens it. Any order of seeks gives the same picture.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../../render.mjs';
import { beatsOf } from './spec.mjs';
import { emberCues } from './sfx.mjs';
import { F, FPS } from './timing.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/pixel-ember');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));

async function open(t, film = {}, brand = {}, files = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'product-demo-ember-'));
  cpSync(PROJECT, dir, { recursive: true });
  for (const [f, patch] of [['film.json', film], ['brand.json', brand]]) writeFileSync(join(dir, f), JSON.stringify({ ...read(f), ...patch }));
  for (const [f, text] of Object.entries(files)) writeFileSync(join(dir, f), text);
  const server = await serve(dir);
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true, chromiumSandbox: process.env.PRODUCT_DEMO_NO_SANDBOX !== '1' });
  t.after(async () => { await browser.close(); server.close(); rmSync(dir, { recursive: true, force: true }); });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/film/pixel-ember.html`);
  await page.waitForFunction(() => window.__film, null, { timeout: 60_000 });
  return { page, errors, error: await page.evaluate(() => window.__film.error ?? null) };
}

test('the page: the same picture forward, backward and out of order', { timeout: 180_000 }, async (t) => {
  const { page, errors, error } = await open(t);
  assert.equal(error, null);
  const film = await page.evaluate(() => { const { seek, ...rest } = window.__film; return rest; });
  assert.deepEqual(film, { duration: F.end / FPS, fps: FPS, beats: beatsOf(read('film.json')), poster: F.hookStill, cues: emberCues(read('film.json')), degraded: [] });
  const frames = [...new Set([0, ...Object.values(F), ...Object.values(F).map((f) => f + 1), 38, 60, 62, 70, 86, 108, 120, 148, 152, 165, 240, 268, 280, 304])].filter((f) => f < F.end).sort((a, b) => a - b);
  const looks = await page.evaluate(async ({ frames, fps }) => {
    const layers = [...document.querySelectorAll('#stage canvas')];
    const look = async (f) => {
      window.__film.seek(f / fps);
      let s = [...document.querySelectorAll('#stage *')].map((n) => n.style.cssText).join('\n');
      for (const root of document.querySelectorAll('.ember-app')) s += root.shadowRoot.querySelector('[data-lift-part]').style.cssText;
      for (const c of layers) {
        const sum = new Uint8Array(await crypto.subtle.digest('SHA-1', c.getContext('2d').getImageData(0, 0, c.width, c.height).data));
        s += `\n${sum.join()}`;
      }
      return s;
    };
    const run = async (list) => { const out = {}; for (const f of list) out[f] = await look(f); return out; };
    return [await run(frames), await run([...frames].reverse()), await run([...frames].sort((a, b) => ((a * 37) % 101) - ((b * 37) % 101)))];
  }, { frames, fps: FPS });
  for (const other of looks.slice(1)) for (const f of frames) assert.equal(other[f], looks[0][f], `frame ${f}`);
  assert.ok(new Set(Object.values(looks[0])).size > frames.length * 0.8, 'the film moves');
  const shown = (f) => page.evaluate((s) => { window.__film.seek(s); return [...document.querySelectorAll('.ember-app')].map((n) => n.style.display); }, f / FPS);
  assert.deepEqual([await shown(F.reveal - 1), await shown(F.release - 1), await shown(F.release), await shown(F.plate)],
    [['none', 'none'], ['block', 'none'], ['none', 'block'], ['none', 'none']]);
  assert.deepEqual(errors, []);
});

test('words are only words, and the longest ones, a picture and a logo stay inside the frame', { timeout: 120_000 }, async (t) => {
  const hook = 'WWWWWWWWWWWWWWWWWWWWWWWW <img/src=x/oner>', payoff = '<b>Bold</b> &amp; <i>quite</i> long words.';
  const { page, errors, error } = await open(t, { hook, payoff, symbol: Array(17).fill('X'.repeat(17)) },
    { logo: 'logo.svg', url: `${'w'.repeat(42)}.example`, fine: 'w'.repeat(100) }, { 'logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 90"><rect width="40" height="90" fill="#fff"/></svg>' });
  assert.equal(error, null);
  await page.evaluate((s) => window.__film.seek(s), F.finalStill / FPS);
  const [lines, boxes] = await page.evaluate(() => [[...document.querySelectorAll('.ember-line')].map((n) => [...n.children].map((r) => r.textContent).join(' ')),
    [...document.querySelectorAll('.ember-line span, #stage img')].map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.right]; })]);
  assert.deepEqual(lines, [hook, payoff]);
  assert.ok(boxes.every(([l, r]) => l >= 60 && r <= 1860), JSON.stringify(boxes));
  assert.deepEqual(errors, []);
});

test('the corners go round the words of a plain wide block, and round the whole of a card', { timeout: 120_000 }, async (t) => {
  const css = readFileSync(join(PROJECT, 'lifts/done/styles.css'), 'utf8'), zoom = [];
  for (const paint of ['none', '#123456']) {
    const { page, error } = await open(t, {}, {}, { 'lifts/done/styles.css': `${css}\n.row { background: ${paint} !important; border: 0 !important; box-shadow: none !important; }` });
    assert.equal(error, null);
    zoom.push(await page.evaluate((s) => { window.__film.seek(s); return +document.querySelectorAll('.ember-app')[1].style.transform.match(/scale\((.+)\)/)[1]; }, F.proof / FPS));
  }
  assert.ok(zoom[0] > zoom[1] * 1.2, zoom.join());
});

test('a film the page cannot build says why', { timeout: 60_000 }, async (t) => {
  assert.match((await open(t, { action: 'nowhere' })).error, /SPEC_REGION_MISSING/);
  assert.match((await open(t, {}, { logo: 'logo.png' }, { 'logo.png': 'not a picture' })).error, /BRAND_LOGO/);
});
