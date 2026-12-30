// node --test: the Pro Max page in Chrome. seek(t) draws the same picture whatever was drawn before it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../../render.mjs';
import { score } from './score.mjs';
import { FPS, plan } from './spec.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/pro-max');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json'), BRAND = read('brand.json');

async function open(film, use, { brand = BRAND, prepare } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'product-demo-pro-max-'));
  cpSync(PROJECT, dir, { recursive: true });
  writeFileSync(join(dir, 'film.json'), JSON.stringify(film));
  writeFileSync(join(dir, 'brand.json'), JSON.stringify(brand));
  prepare?.(dir);
  const server = await serve(dir);
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true, chromiumSandbox: process.env.PRODUCT_DEMO_NO_SANDBOX !== '1' });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) errors.push(`${m.text()} ${m.location().url}`); });
    await page.goto(`http://127.0.0.1:${server.address().port}/film/pro-max.html`);
    await page.waitForFunction(() => window.__film?.seek || window.__film?.error, null, { timeout: 60_000 });
    await page.evaluate(() => {
      // every shown element's inline style, lifted parts included; a hidden subtree counts only as hidden
      window.__snap = (t) => {
        window.__film.seek(t);
        const out = [];
        const walk = (root) => {
          for (const n of root.children) {
            if (getComputedStyle(n).display === 'none') { out.push('hidden'); continue; }
            out.push([...n.style].sort().map((p) => `${p}:${n.style.getPropertyValue(p)}`).join(';'));
            if (n.shadowRoot) walk(n.shadowRoot);
            walk(n);
          }
        };
        walk(document.getElementById('stage'));
        return out.join('\n');
      };
    });
    await use(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the page: no error, the clock and cues Node reads, and the same state forward and in reverse', { timeout: 120_000 }, () => open(FILM, async (page) => {
  const film = await page.evaluate(() => { const { seek, ...rest } = window.__film; return rest; });
  const clock = plan(FILM);
  assert.equal(film.error, undefined);
  assert.deepEqual([film.fps, film.duration, film.poster, film.lift, film.degraded], [FPS, clock.frames / FPS, clock.shots.at(-2).still, null, []]);
  assert.deepEqual(film.cues, score(FILM, clock));
  assert.deepEqual(film.beats.map((b) => b.name), ['title', 'screen', 'step-1', 'step-2', 'step-3', 'proof', 'close']);
  assert.ok(film.beats.every((b) => b.f >= 0 && b.f < clock.frames && b.eye));

  const ts = [];
  for (let f = 0; f < clock.frames; f += 4) ts.push(f / FPS, (f + 0.37) / FPS);
  const [forward, back] = await page.evaluate((all) => [all.map(window.__snap), [...all].reverse().map(window.__snap).reverse()], ts);
  ts.forEach((t, i) => assert.equal(back[i], forward[i], `state at t = ${t.toFixed(4)} differs in reverse`));
  assert.ok(new Set(forward).size > ts.length * 0.7, 'the film moves, and rests only on the title, the proof and the close');

  const longest = await page.evaluate((t) => { window.__film.seek(t); return Math.max(...[...document.querySelectorAll('#stage *')].filter((n) => /scaleX/.test(n.style.transform)).map((n) => n.offsetWidth)); }, clock.hit / FPS);
  assert.equal(longest, 737, 'the biggest share fills its row');

  // the last screen shows the proof's total, so the card takes it over: hidden there, one copy in the card
  const at = await page.evaluate((t) => {
    window.__film.seek(t);
    const root = [...document.querySelectorAll('#stage *')].find((n) => n.shadowRoot).shadowRoot;
    const total = getComputedStyle(root.querySelector('[data-lift-part="total"] span')).color;
    return { total, copies: [...document.querySelectorAll('#stage *')].filter((n) => !n.children.length && n.textContent === '7 h' && n.checkVisibility()).length };
  }, (clock.shots.at(-2).at + 4) / FPS);
  assert.deepEqual(at, { total: 'rgba(0, 0, 0, 0)', copies: 1 });
}));

test('film and brand text is text, a flat image lift plays, and every other proof draws', { timeout: 120_000 }, async () => {
  const b = '<b>x</b>', dot = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
  const items = { comparison: [{ label: b, value: 1 }, { label: 'b', value: 0 }], trend: [{ label: b, value: -1 }, { label: 'b', value: 2 }], sequence: [{ label: b, detail: b }, { label: 'b', detail: 'c' }] };
  for (const [kind, list] of Object.entries(items)) {
    const film = { ...FILM, title: [b, b], steps: [{ lift: 'board', part: 'total', action: 'inspect', caption: [b, b] }], proof: { kind, label: b, items: list, caption: [b, b] }, close: [b, b] };
    await open(film, async (page) => {
      const seen = await page.evaluate(() => {
        const { error, seek, duration, degraded } = window.__film;
        for (let t = 0; t < duration; t += 0.2) seek(t);
        return { error, degraded, bold: document.querySelectorAll('#stage b, #stage script').length, text: document.getElementById('stage').textContent };
      });
      assert.deepEqual([seen.error, seen.degraded, seen.bold], [undefined, ['board'], 0]);
      assert.ok(seen.text.includes('<i>Name</i>') && seen.text.includes(b));
    }, {
      brand: { ...BRAND, name: '<i>Name</i>' },
      prepare(dir) {
        writeFileSync(join(dir, 'lifts/lift-report.json'), JSON.stringify({ lifts: { board: { mode: 'image' } }, failures: [] }));
        writeFileSync(join(dir, 'lifts/board/ref@2x.png'), Buffer.from(dot, 'base64'));
      },
    });
  }
});

test('a film that cannot play publishes why', { timeout: 60_000 }, async () => {
  for (const [film, code] of [[{ ...FILM, goal: 'x' }, /^SPEC_SCHEMA: /], [{ ...FILM, steps: [{ ...FILM.steps[0], part: 'gone' }] }, /^SPEC_REGION_MISSING: step-1: /]]) {
    await open(film, async (page) => assert.match(await page.evaluate(() => window.__film.error), code));
  }
});

test('a held wide reveal clears its caption, enlarges the result, and hands that pose to the next step', { timeout: 90_000 }, async () => {
  const film = structuredClone(FILM);
  film.steps[1].hold = 45;
  film.steps[1].highlight = 'job.1';
  await open(film, async (page) => {
    const { land, end } = plan(film).shots[2];
    const frames = await page.evaluate((times) => {
      const root = [...document.querySelectorAll('#stage *')].find((n) => n.shadowRoot).shadowRoot;
      const caption = [...document.querySelectorAll('.pm-key')].find((n) => n.textContent === 'fit.');
      return times.map((t) => {
        window.__film.seek(t);
        const { x, y, width, height } = root.querySelector('.jobs').getBoundingClientRect();
        const mark = [...document.querySelectorAll('#stage div')].find(n => n.style.borderWidth === '3px' && n.style.borderRadius === '14px');
        return { x, y, width, height, opacity: +getComputedStyle(caption).opacity, selected: mark?.style.display !== 'none' && +mark?.style.opacity > 0.9 };
      });
    }, [land + 16, land + 62, end, land + 16].map((f) => f / FPS));
    const [initial, held, next, rewind] = frames;
    assert.equal(initial.opacity, 1);
    assert.equal(held.opacity, 0);
    assert.equal(initial.selected, false);
    assert.equal(held.selected, true);
    assert.equal(next.selected, false);
    assert.ok(held.width > initial.width && held.width <= 1761 && held.height <= 921);
    for (const k of ['x', 'y', 'width', 'height']) assert.equal(held[k], next[k], k);
    assert.deepEqual(rewind, initial);
  });
});
