// node --test: the Signal page in Chrome. seek(t) is pure in t, whatever proof, symbol and brand the film has.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../../render.mjs';
import { BEATS, FPS, FRAMES } from './spec.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/signal');
const read = (f) => JSON.parse(readFileSync(join(PROJECT, f), 'utf8'));
const FILM = read('film.json'), BRAND = read('brand.json');

async function open(t, film = {}, brand = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'product-demo-signal-'));
  cpSync(PROJECT, dir, { recursive: true });
  writeFileSync(join(dir, 'film.json'), JSON.stringify({ ...FILM, ...film }));
  writeFileSync(join(dir, 'brand.json'), JSON.stringify({ ...BRAND, ...brand }));
  const server = await serve(dir);
  const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true, chromiumSandbox: process.env.PRODUCT_DEMO_NO_SANDBOX !== '1' });
  t.after(async () => { await browser.close(); server.close(); rmSync(dir, { recursive: true, force: true }); });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/film/signal.html`);
  await page.waitForFunction(() => window.__film?.seek || window.__film?.error, null, { timeout: 60_000 });
  // the whole state of each frame; a subtree that is not shown counts only as hidden
  const snap = (frames) => page.evaluate((fs) => {
    const unseen = (cs) => cs.display === 'none' || cs.opacity === '0';
    const state = (n) => (unseen(getComputedStyle(n)) ? 'hidden'
      : [[...n.attributes].filter((a) => a.name !== 'style').map((a) => `${a.name}=${a.value}`), [...n.style].sort().map((p) => `${p}:${n.style.getPropertyValue(p)}`),
        n.children.length ? '' : n.textContent, ...[...n.children, ...(n.shadowRoot?.children ?? [])].map(state)].join('|'));
    return fs.map((f) => { window.__film.seek(f / 30); return state(document.getElementById('stage')); });
  }, frames);
  return { page, errors, snap, error: await page.evaluate(() => window.__film.error ?? null) };
}

const frames = [...Array.from({ length: 60 }, (_, i) => i * 15 + .37), ...BEATS.map((b) => b.f), 213, 588, 694, 728, FRAMES - 1].sort((a, b) => a - b);
const CASES = {
  'radar and fingerprint': [],
  'ratio and stack, no logo': [{ symbol: 'stack', proof: { kind: 'ratio', labels: ['Alone', 'Together'], values: [4, 18], unit: 'h' } }, { accent: '#4f7dff' }],
  'path and network, no chart part': [{ symbol: 'network', proof: { kind: 'path', labels: ['Two people', 'One day'] },
    screens: { ...FILM.screens, profile: { lift: 'answer', part: 'title' }, choice: { lift: 'pick', part: 'option' } } }, { accent: '#ff5a5f' }],
};
for (const [name, args] of Object.entries(CASES)) {
  test(`seek is pure in t: ${name}`, { timeout: 180_000 }, async (t) => {
    const f = await open(t, ...args);
    assert.equal(f.error, null);
    const forward = await f.snap(frames), back = (await f.snap([...frames].reverse())).reverse();
    frames.forEach((x, i) => assert.ok(back[i] === forward[i], `frame ${x} differs on the way back`));
    assert.ok(new Set(forward).size > frames.length * .8, 'the film moves');
    assert.ok(!/NaN|undefined|Infinity/.test(forward.join('')), 'no broken number reaches the page');
    assert.deepEqual(f.errors, []);
  });
}

test('the page publishes its clock, beats and cues, and shows film text as text', { timeout: 60_000 }, async (t) => {
  const { chips, ...profile } = FILM.profile, f = await open(t, { question: '<img src=x> hello?', profile });
  assert.equal(f.error, null);
  const film = await f.page.evaluate(() => ({ ...window.__film, seek: null }));
  assert.deepEqual([film.duration, film.fps, film.beats.length, film.degraded, film.lift], [FRAMES / FPS, FPS, BEATS.length, [], null]);
  assert.ok(film.cues.length && film.beats.some((b) => b.f === film.poster));
  const left = await f.page.evaluate((words) => { window.__film.seek(162 / 30); return [...document.querySelectorAll('#stage div')].filter((n) => !n.children.length && n.textContent === words && n.checkVisibility({ opacityProperty: true })).length; }, FILM.link[0]);
  assert.equal(left, 0, 'the caption is gone before the app is sharp again');
  await f.snap([405]);
  assert.equal(await f.page.locator('#stage img').count(), 0);
});

test('a broken film publishes its error', { timeout: 60_000 }, async (t) => {
  assert.match((await open(t, { symbol: 'crown' })).error, /VOCAB_GAP: symbol/);
});

test('the note over the check mark is centred on it, and never over the sharp field', { timeout: 60_000 }, async (t) => {
  const { page } = await open(t);
  const at = (f) => page.evaluate(([x, status]) => {
    window.__film.seek(x / 30);
    const mid = (n) => { const r = n.getBoundingClientRect(); return r.x + r.width / 2; };
    const note = [...document.querySelectorAll('#stage div')].find((n) => !n.children.length && n.textContent === status);
    return { shown: note.checkVisibility({ opacityProperty: true }), off: mid(note) - mid(document.querySelector('#stage svg path[d="M24 52 42 69 77 33"]').closest('div')) };
  }, [f, FILM.status]);
  assert.equal((await at(730)).shown, false);
  for (const f of [752, 760]) { const { shown, off } = await at(f); assert.ok(shown && Math.abs(off) < 1, `frame ${f}: ${off} px off`); }
});
