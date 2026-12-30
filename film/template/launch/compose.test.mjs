// node --test: the launch composer. Its clock and curves in Node; then the page itself in Chrome (playwright-core, as
// render.mjs drives it): seek(t) leaves the same DOM state whether t runs forward, in reverse or shuffled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../../render.mjs';
import { aeEase } from '../motion.mjs';
import { ae, bezier, clamp01, ease } from './ease.mjs';
import { tiles } from './backgrounds.mjs';
import { FPS, clampPad, scenesOf, scheduleOf, switched } from './compose.mjs';
import { launchCues } from './sfx.mjs';

const PROJECT = join(import.meta.dirname, '../../../test/fixtures/launch');
const BRAND = JSON.parse(readFileSync(join(PROJECT, 'brand.json'), 'utf8'));
const FIXTURE = JSON.parse(readFileSync(join(PROJECT, 'film.json'), 'utf8'));

test('ae(out, in) is motion.mjs aeEase, and the old bezier form within 1e-9 on a grid', () => {
  for (const [o, i] of [[40, 80], [25, 55], [33.33, 33.33], [0, 42], [80, 80]]) {
    const old = bezier(o / 100, 0, 1 - i / 100, 1), f = ae(o, i);
    for (let k = 0; k <= 200; k += 1) {
      const u = k / 200;
      assert.equal(f(u), aeEase(u, o, i));
      assert.ok(Math.abs(f(u) - old(u)) < 1e-9, `ae(${o},${i}) at ${u}: ${f(u)} vs ${old(u)}`);
    }
  }
  assert.equal(ease('ae(40,80)')(0.5), aeEase(0.5, 40, 80));
  assert.throws(() => ease('bounce(2)'), /EASE_UNKNOWN/);
});

test('scenesOf: title, the shots in film.json order, the end card; each starts overlap before the last one ends; omit leaves a shot out', () => {
  const { shots, starts, durs, T } = scenesOf(FIXTURE);
  assert.equal(FIXTURE.shots.spare.omit, true);
  assert.deepEqual(shots.map((s) => s.id), ['title', 'setup', 'bridge', 'hero', 'resolve', 'end']);
  assert.deepEqual(durs, [3.3, 2.9, 1.9, 3.0, 2.65, 4.6]);
  const want = [0, 2.6, 5.5, 7.4, 10.25, 12.6];
  starts.forEach((a, k) => assert.ok(Math.abs(a - want[k]) < 1e-9, `${shots[k].id} at ${a}`));
  assert.equal(T, 17.2);
  const { overlap, ...title } = FIXTURE.bookends.title;
  assert.equal(scenesOf({ ...FIXTURE, bookends: { ...FIXTURE.bookends, title } }).T, 17.2, 'a title with no overlap opens on the sweep, 0.7 s');
});

test('tiles: lifts of any shape fill the box, each point once', () => {
  const anchor = [30, 12], half = [500, 300], gap = 8;
  for (const sizes of [[[900, 36]], [[110, 1300]], [[852, 192], [240, 500]], [[2400, 1600]], [[40, 40], [41, 700], [900, 20]]]) {
    const lifts = sizes.map(([w, h]) => ({ w, h })), put = tiles(lifts, gap, anchor, half);
    for (let x = anchor[0] - half[0]; x <= anchor[0] + half[0]; x += 7) for (let y = anchor[1] - half[1]; y <= anchor[1] + half[1]; y += 7) {
      // a point in the gap belongs to the tile on its left or above it
      const over = put.filter((p) => x >= p.x - gap && x < p.x + lifts[p.i].w + gap && y >= p.y - gap && y < p.y + lifts[p.i].h + gap);
      assert.ok(over.length >= 1, `${JSON.stringify(sizes)} leaves ${x}, ${y} empty`);
      assert.ok(put.filter((p) => x >= p.x && x < p.x + lifts[p.i].w && y >= p.y && y < p.y + lifts[p.i].h).length <= 1);
    }
  }
});

test('switched: a change with no length still happens, and the state flips once, half way', () => {
  assert.deepEqual([0.9, 1, 1.1].map((t) => switched({ at: 1, dur: 0 }, t)), [0, 1, 1]);
  assert.deepEqual([1, 1.14, 1.15, 2].map((t) => switched({ at: 1, dur: 0.3 }, t)), [0, 0, 1, 1]);
  assert.equal(clamp01(0 / 0), 0);
});

// Open a launch film in Chrome; returns the page, with snap(t): the DOM state after seek(t), every shown element's inline
// style (sorted, so the order a property was first set in does not count) and other attributes, shadow roots included.
// A hidden subtree (display none: a scene off screen, a pointer at rest) counts only as hidden, whatever it last held.
async function openLaunch(film = FIXTURE, { frame, brand = BRAND, prepare } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'product-demo-compose-'));
  cpSync(PROJECT, dir, { recursive: true });
  writeFileSync(join(dir, 'film.json'), JSON.stringify(film));
  writeFileSync(join(dir, 'brand.json'), JSON.stringify(brand));
  prepare?.(dir);
  let server, browser;
  const close = async () => { await browser?.close(); server?.close(); rmSync(dir, { recursive: true, force: true }); };
  try { // a page that never builds must not leave Chrome open behind the failed test
    server = await serve(dir);
    browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), headless: true, chromiumSandbox: process.env.PRODUCT_DEMO_NO_SANDBOX !== '1' });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (frame) await page.exposeFunction('__filmFrame', () => frame(page)); // as render.mjs openFilm gives a page its frame
    await page.goto(`http://127.0.0.1:${server.address().port}/film/launch.html`);
    await page.waitForFunction(() => window.__film?.seek || window.__film?.error, null, { timeout: 60_000 });
    const error = await page.evaluate(() => window.__film.error ?? null);
    await page.evaluate(() => {
      window.__snap = (t) => {
        window.__film.seek(t);
        const out = [];
        const walk = (root) => {
          for (const n of root.children) {
            if (getComputedStyle(n).display === 'none') { out.push('hidden'); continue; }
            const unmasked = !n.style.maskImage || n.style.maskImage === 'none'; // a mask's size and place mean nothing without it
            out.push([...n.style].filter((p) => !(unmasked && /mask-(?!image)/.test(p))).sort().map((p) => `${p}:${n.style.getPropertyValue(p)}`).join(';'));
            for (const a of n.attributes) if (a.name !== 'style') out.push(`${a.name}=${a.value}`);
            if (n.shadowRoot) walk(n.shadowRoot);
            walk(n);
          }
        };
        walk(document.getElementById('stage'));
        return out.join('\n');
      };
      // every shown backdrop-filter that reaches past the box that clips it (overflow hidden): it reads pixels that box
      // never draws, and what it reads there depends on earlier captures
      window.__reach = () => [...document.querySelectorAll('#stage *')].filter((n) => n.offsetParent && getComputedStyle(n).backdropFilter !== 'none')
        .filter((n) => getComputedStyle(n.offsetParent).overflow !== 'visible' && (n.offsetLeft < 0 || n.offsetTop < 0
          || n.offsetLeft + n.offsetWidth > n.offsetParent.clientWidth || n.offsetTop + n.offsetHeight > n.offsetParent.clientHeight))
        .map((n) => `${n.className} ${n.offsetLeft},${n.offsetTop} ${n.offsetWidth}x${n.offsetHeight} in ${n.offsetParent.clientWidth}x${n.offsetParent.clientHeight}`);
    });
    const { shots, starts } = scenesOf(film);
    const at = (id) => starts[shots.findIndex((x) => x.id === id)]; // a scene's start on the film's clock
    return { page, error, errors, close, at, snap: (t) => page.evaluate((x) => window.__snap(x), t), reach: () => page.evaluate(() => window.__reach()),
      film: () => page.evaluate(() => ({ duration: window.__film.duration, fps: window.__film.fps, lift: window.__film.lift ?? null })) };
  } catch (e) { await close(); throw e; }
}

test('the launch page: seek(t) gives the same state forward and in reverse (pure in t)', { timeout: 180_000 }, async () => {
  const f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const film = await f.film();
    assert.equal(film.fps, FPS);
    assert.equal(film.duration, scenesOf(FIXTURE).T);
    assert.equal(film.lift, null); // the fixture's lifts name no browser: nothing to pin
    // every 7th frame and a sub-frame t near it, and every 1/60 s from the setup's veil coming on (its blur from 0)
    // through the brackets' spring and the roll; then the same list
    // backwards, then shuffled. At every t, no backdrop-filter reaches past its card.
    const ts = [];
    for (let i = 0; i < Math.round(film.duration * FPS); i += 7) ts.push(i / FPS, (i + 0.37) / FPS);
    const setup = f.at('setup');
    for (let i = 0; i <= 30; i += 1) ts.push(setup + 0.7 + i / 60);
    const look = async (t) => { const s = await f.snap(t); assert.deepEqual(await f.reach(), [], `t = ${t.toFixed(4)}: a backdrop-filter reaches past its card`); return s; };
    const fwd = [];
    for (const t of ts) fwd.push(await look(t));
    const rev = [];
    for (const t of [...ts].reverse()) rev.push(await look(t));
    rev.reverse();
    ts.forEach((t, i) => assert.equal(rev[i], fwd[i], `state at t = ${t.toFixed(4)} differs in reverse`));
    const order = ts.map((_, i) => [(Math.sin(i * 12.9898) * 43758.5453) % 1, i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); // a fixed shuffle
    for (const i of order) assert.equal(await look(ts[i]), fwd[i], `state at t = ${ts[i].toFixed(4)} differs out of order`);
    assert.ok(new Set(fwd).size > ts.length * 0.8, 'the film moves');
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

// Under render.mjs the blurred world is drawn once (backgrounds.mjs): the page asks for one frame while it builds, and
// that picture fills the wrap in place of the parts and the filter. The wrap moves as it does blurred live, and the
// world alone (scenes and captions off) is the same picture. The test's world is the fixture's at blur 8 and full
// brightness, no vignette or grain, so a picture out of place or at the wrong size shows.
test('the blurred world, drawn once from the renderer\'s frame, moves and looks as it does blurred live', { timeout: 180_000 }, async () => {
  const film = (blur) => ({ ...FIXTURE, background: { ...FIXTURE.background, blur, brightness: 1, saturate: 1, vignette: 0, grain: undefined } });
  const open = (blur, frame) => openLaunch(film(blur), { frame });
  let asked = 0;
  let promotionAtCapture;
  const shot = async (page) => {
    asked += 1;
    promotionAtCapture = await page.locator('.x-blowup').evaluate((n) => getComputedStyle(n).willChange);
    return (await page.screenshot()).toString('base64');
  };
  const live = await open(8), once = await open(8, shot), sharp = await open(4, shot);
  const dir = mkdtempSync(join(tmpdir(), 'world-'));
  try {
    assert.deepEqual([live.error, once.error, sharp.error], [null, null, null]);
    assert.equal(asked, 1, 'one frame, while the page builds; none for a blur under 8 px of the picture');
    assert.equal(promotionAtCapture, 'auto', 'the one-off blur is captured before layer promotion');
    assert.equal(await once.page.locator('.x-blowup').evaluate((n) => getComputedStyle(n).willChange), 'transform');
    const opacity = await live.page.evaluate(async () => {
      const { background } = await import('./template/launch/backgrounds.mjs');
      const stage = document.body.appendChild(document.createElement('div'));
      const states = [];
      try {
        await background(stage, { type: 'blowup', lifts: ['one', 'two'], blur: 4 }, { T: 2, lifts: {
          async part(host) {
            states.push(getComputedStyle(host.parentElement).opacity);
            Object.assign(host.style, { width: '40px', height: '40px' });
          },
        } });
        return [...states, getComputedStyle(stage.querySelector('.x-blowup')).opacity];
      } finally { stage.remove(); }
    });
    assert.deepEqual([[...new Set(opacity.slice(0, -1))], opacity.at(-1)], [['0'], '1'], 'do not paint a partially assembled blur source');
    const world = (f, t) => f.page.evaluate((x) => {
      window.__film.seek(x);
      const w = document.querySelector('.x-blowup');
      return { kids: [...new Set([...w.children].map((n) => n.tagName))].join(' '), filter: w.style.filter, transform: w.style.transform };
    }, t);
    const rgb = async (f) => {
      await f.page.screenshot({ path: join(dir, 'world.png') });
      return execFileSync(process.env.FFMPEG || 'ffmpeg', ['-v', 'error', '-i', join(dir, 'world.png'), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 });
    };
    for (const f of [live, once]) await f.page.addStyleTag({ content: '#stage > .x-scene, #stage > .x-captions { display: none !important; }' });
    // the setup's push in (the camera's parallax scales and shifts the world), the hero at rest, the end card
    for (const t of [(live.at('setup')) + 0.9, (live.at('hero')) + 1.5, (live.at('end')) + 2]) {
      const a = await world(live, t), b = await world(once, t);
      assert.deepEqual([a.kids, b.kids], ['DIV', 'IMG'], 'the parts live, one picture under the renderer');
      assert.deepEqual([a.filter.split(' ')[0], b.filter], ['blur(8px)', 'none']);
      assert.equal(b.transform, a.transform, `t = ${t}: the wrap moves the same`);
      const x = await rgb(live), y = await rgb(once);
      assert.equal(x.length, 1920 * 1080 * 3);
      let max = 0, lit = 0;
      for (let i = 0; i < x.length; i += 1) { max = Math.max(max, Math.abs(x[i] - y[i])); lit = Math.max(lit, x[i]); }
      assert.ok(lit > 60, `t = ${t}: the world is on screen (brightest level ${lit})`);
      // 3 to 4 levels measured (the picture is drawn at the frame's size and scaled up); 2 px out of place is 10, 3% too large 33
      assert.ok(max <= 6, `t = ${t}: the two worlds differ by ${max} levels somewhere (at most 6)`);
    }
    const kept = await world(sharp, 3);
    assert.deepEqual([kept.kids, kept.filter.split(' ')[0]], ['DIV', 'blur(4px)'], 'a blur of 4 px: the parts stay, blurred live');
    assert.deepEqual([live.errors, once.errors, sharp.errors], [[], [], []]);
  } finally { rmSync(dir, { recursive: true, force: true }); await live.close(); await once.close(); await sharp.close(); }
});

test('the page publishes the cues and beats Node reads off the film', { timeout: 60_000 }, async () => {
  const f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const K = { ...FIXTURE, brand: BRAND }, page = await f.page.evaluate(() => ({ beats: window.__film.beats, cues: window.__film.cues, poster: window.__film.poster }));
    assert.deepEqual(page.cues, launchCues(K));
    assert.deepEqual(page.beats, scheduleOf(K).beats);
    assert.equal(page.poster, Math.round((f.at('hero') + FIXTURE.hit.at) * FPS));
  } finally { await f.close(); }
});

// The devices, each at the beat it works on (scene clock + the scene's start). Lifted parts live in shadow roots.
const PART = `(name, sceneIdx) => {
  const scene = document.querySelectorAll('#stage > .x-scene')[sceneIdx];
  const hosts = [...scene.querySelectorAll('.x-part')];
  const n = hosts.map((h) => h.shadowRoot?.querySelector('[data-lift-part~="' + name + '"]') || h.querySelector('[data-lift-part~="' + name + '"]')).find(Boolean);
  const r = n.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}`;

test('devices: moves, lights, swaps, burst.at, the wipe window and the end card, on the fixture', { timeout: 180_000 }, async () => {
  const f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const { page } = f;
    const scene = (t) => page.evaluate((x) => { window.__film.seek(x); }, t);
    const ids = scenesOf(FIXTURE).shots.map((s) => s.id);
    assert.equal(await page.locator('#stage > .x-scene').count(), ids.length);
    const k = (id) => ids.indexOf(id);

    // moves: on arrival the target's centre sits on its key box centre at the key's scale; the hold creeps closer about
    // it; the next key takes the creep back and lands its own target the same way
    const R = f.at('resolve');
    const part = (name, t) => page.evaluate(([n, i, x]) => { window.__film.seek(x); return window.__part(n, i); }, [name, k('resolve'), t]);
    await page.evaluate(`window.__part = ${PART}`);
    let b = await part('title', R + 1.0);
    assert.ok(Math.abs(b.x + b.w / 2 - 960) < 0.5 && Math.abs(b.y + b.h / 2 - 660) < 0.5, `title centre ${JSON.stringify(b)}`);
    assert.ok(Math.abs(b.w - 1840) < 0.5, `title fits the key box width: ${b.w}`);
    const held = await part('title', R + 1.25);
    assert.ok(held.w > b.w * 1.005 && Math.abs(held.x + held.w / 2 - 960) < 0.5, `the hold creeps closer about the target: ${held.w}`);
    b = await part('chip', R + 1.8);
    const S = Math.min(600 / 64, 300 / 20);
    assert.ok(Math.abs(b.x + b.w / 2 - 960) < 0.5 && Math.abs(b.y + b.h / 2 - 530) < 0.5 && Math.abs(b.w - 64 * S) < 0.5, `chip on its key ${JSON.stringify(b)}`);

    // lights: the card dims to its level, the named part's hole is lit on its beat and handed to the next
    const lights = (t) => page.evaluate(([i, x]) => {
      window.__film.seek(x);
      const sc = document.querySelectorAll('#stage > .x-scene')[i];
      const top = sc.querySelector('.x-card > .x-lights'), layers = [...top.querySelectorAll('.x-lights')];
      const holes = [top, ...layers].slice(1, -1).map((n) => 1 - +n.style.getPropertyValue('--off')); // a hole's layer, then the dim
      return { shown: getComputedStyle(top).display !== 'none', dim: +layers.at(-1).style.opacity, holes };
    }, [k('resolve'), t]);
    assert.deepEqual(await lights(R + 0.3), { shown: false, dim: 0, holes: [0, 0] });
    let l = await lights(R + 1.0);
    assert.ok(Math.abs(l.dim - 0.7) < 1e-9 && l.holes[0] === 1 && l.holes[1] === 0, JSON.stringify(l));
    l = await lights(R + 1.8);
    assert.ok(l.holes[0] === 0 && l.holes[1] === 1, JSON.stringify(l));

    // swaps: a second change lands on its own beat, one more mask layer on the end state
    const B = f.at('bridge');
    const layers = (t) => page.evaluate(([i, x]) => {
      window.__film.seek(x);
      const over = document.querySelectorAll('#stage > .x-scene')[i].querySelectorAll('.x-card-inner > .x-part')[1];
      return (over.style.maskImage.match(/linear-gradient/g) || []).length;
    }, [k('bridge'), t]);
    assert.equal(await layers(B + 1.15), 1);
    assert.equal(await layers(B + 1.5), 2);

    // burst.at: the ticks fly on their own beat, not the reveal's
    const ticks = (t) => page.evaluate(([i, x]) => {
      window.__film.seek(x);
      const n = [...document.querySelectorAll('#stage > .x-scene')[i].querySelectorAll('.x-marks')].find((m) => m.querySelector('.x-tick'));
      return getComputedStyle(n).display !== 'none';
    }, [k('bridge'), t]);
    assert.equal(await ticks(B + 1.1), false);
    assert.equal(await ticks(B + 1.3), true);
    assert.equal(await ticks(B + 1.6), false);

    // the wipe: no window before the horizon leaves, then every other layer shows only under its rim
    const masks = (t) => page.evaluate((x) => { window.__film.seek(x); return [...document.querySelectorAll('#stage > .x-scene, #stage > .x-captions')].filter((n) => !n.querySelector('.x-bk')).map((n) => n.style.maskImage); }, t);
    assert.ok((await masks(0.5)).every((m) => m === 'none'), 'before the wipe');
    assert.ok((await masks(2.95)).every((m) => m.startsWith('radial-gradient')), 'through the wipe');

    // the end card, all of it brand.json's: the logo settles before the button, 54 px on y 520; the address, 52 px on
    // y 668, types on behind a caret in the accent colour, then holds
    const E = f.at('end');
    const end = (t) => page.evaluate(([i, x, label0]) => {
      window.__film.seek(x);
      const bk = document.querySelectorAll('#stage > .x-scene')[i];
      const btn = [...bk.querySelectorAll('.x-layer')].find((n) => n.textContent === label0 && !n.children.length);
      const url = bk.querySelector('.x-text');
      const chars = [...url.querySelectorAll('.x-char')];
      const caret = url.querySelector('.x-caret');
      const cursor = bk.querySelector('.film-pointer');
      const label = document.createRange();
      label.selectNodeContents(btn);
      const tip = new DOMPoint(0, 0).matrixTransform(cursor.getScreenCTM());
      const r = (n) => { const q = n.getBoundingClientRect(); return { cy: q.y + q.height / 2 }; };
      return { button: btn.textContent, buttonPx: getComputedStyle(btn).fontSize, buttonY: btn.offsetTop + btn.offsetHeight / 2,
        pointer: cursor.style.display, inPadding: tip.x > label.getBoundingClientRect().right && tip.x < btn.getBoundingClientRect().right,
        url: chars.map((c) => c.textContent).join(''), urlPx: getComputedStyle(url).fontSize, urlY: r(url).cy,
        typed: chars.filter((c) => c.style.opacity === '1').length, caret: caret.style.opacity, caretColour: getComputedStyle(caret).backgroundColor };
    }, [k('end'), t, BRAND.button]);
    let e = await end(E + 3.0);
    assert.equal(e.button, BRAND.button);
    assert.ok((await end(E + 2.12)).inPadding, 'the cursor clears the label at maximum press');
    assert.equal(e.pointer, 'none', 'the cursor has left for the URL hold');
    assert.equal(e.buttonPx, '54px');
    assert.ok(Math.abs(e.buttonY - 520) < 1, `button y ${e.buttonY}`);
    assert.equal(e.url, BRAND.url);
    assert.equal(e.urlPx, '52px');
    assert.ok(Math.abs(e.urlY - 668) < 1, `url y ${e.urlY}`);
    assert.ok(e.typed > 0 && e.typed < e.url.length && e.caret === '1', `typing at 3.0 s: ${JSON.stringify(e)}`);
    assert.equal(e.caretColour, 'rgb(79, 195, 247)');
    e = await end(E + 3.9);
    assert.ok(e.typed === e.url.length && e.caret === '0', `typed at 3.9 s: ${JSON.stringify(e)}`);
    assert.equal((await end(E + 4.4)).caret, '1'); // then it blinks (twice, text.mjs type blinks 2)
    assert.equal((await end(E + 2.2)).typed, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

// Brand text is text, whatever it looks like, in both logo cases.
test('the end card draws the logo as an image, or the name in type, and never reads brand text as markup', { timeout: 120_000 }, async () => {
  const end = (f) => f.page.evaluate((t) => {
    window.__film.seek(t);
    const bk = [...document.querySelectorAll('.x-bk')].at(-1), img = bk.querySelector('img');
    return { text: bk.textContent, src: img?.getAttribute('src') ?? null, drawn: img ? img.naturalWidth > 0 : null, bold: bk.querySelectorAll('b, script').length,
      accent: getComputedStyle(document.documentElement).getPropertyValue('--film-accent') };
  }, f.at('end') + 4);
  let f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const e = await end(f);
    assert.match(e.src, /\/project\/logo\.svg$/);
    assert.ok(e.drawn && !e.text.includes(BRAND.name) && e.text.includes(BRAND.fine));
  } finally { await f.close(); }
  f = await openLaunch(FIXTURE, { brand: { name: '<b>Bold</b> & Co', logo: null, accent: '#ffffff', url: 'a.example/<b>x</b>', button: '<script>1</script>' } });
  try {
    assert.equal(f.error, null);
    const e = await end(f);
    assert.deepEqual([e.src, e.bold, e.accent], [null, 0, '#ffffff']);
    for (const x of ['<b>Bold</b> & Co', 'a.example/<b>x</b>', '<script>1</script>']) assert.ok(e.text.includes(x), x);
  } finally { await f.close(); }
  f = await openLaunch(FIXTURE, { brand: { ...BRAND, logo: 'missing.png' } });
  try { assert.match(f.error ?? '', /^BRAND_LOGO: "missing\.png"/); } finally { await f.close(); }
});

// Highlights land on target by construction on a hand-made lift: three chips 1 px apart
// (chip.1 to chip.3, as the capture names every match of one selector) and a line of running text.
test('clampPad: a hole stops half way to every box beside it, keeps its pad where nothing is near, and ignores its container', () => {
  const chips = [16, 81, 146].map((x) => ({ x, y: 10, w: 64, h: 20 }));
  const all = [...chips, { x: 0, y: 0, w: 420, h: 72 }, { x: 16, y: 40, w: 388, h: 20 }];
  assert.deepEqual(clampPad(chips[0], 6, all), { l: 6, t: 6, r: 0.5, d: 5 });
  assert.deepEqual(clampPad(chips[1], 6, all), { l: 0.5, t: 6, r: 0.5, d: 5 });
  assert.deepEqual(clampPad(chips[1], 0.2, all), { l: 0.2, t: 0.2, r: 0.2, d: 0.2 });
  assert.deepEqual(clampPad(chips[1], 6, [{ x: 145, y: 10, w: 10, h: 20 }]), { l: 6, t: 6, r: 0, d: 6 }, 'touching: no pad that side');
});

const hlFilm = (holes, to = { part: 'line', text: 'two' }) => ({
  ...FIXTURE, background: { ...FIXTURE.background, lifts: ['chips'] }, hit: { shot: 'chips', at: 1.0 },
  shots: { chips: { start: 'chips', end: 'chips', D: 3, overlap: 0.3, reveal: { type: 'dissolve' },
    layout: { entrance: 'rise', exit: 'rise', establish: { region: null, box: [60, 200, 1800, 680], fit: 'width' }, moves: [],
      lights: { dim: 0.7, pad: 8, level: [[0.2, 0.3, 1]], holes }, // 8 px: wider than the line's spaces
      pointer: { from: [1900, 1180], to, glide: [1.6, 0.4], click: 2.0 } },
    pacing: { ui: { in: [0, 0.4], out: [2.6, 0.3] }, focus: null, unfocus: null, reveal: null, beats: [{ name: 'lit', at: 1.6, eye: 'every hole on' }] } } },
});
const HOLES = [{ region: 'chip.1', on: [0.5, 0.2] }, { region: 'chip.2', on: [0.8, 0.2] }, { region: 'chip.3', on: [1.1, 0.2] },
  { region: { part: 'line', text: 'Thursday' }, on: [1.4, 0.2] }];

test('revealing text inside a colored control preserves the tint behind it', async () => {
  const film = hlFilm(HOLES);
  film.shots.chips.layout.draw = { region: { x: 99, y: 13, w: 26, h: 14 }, at: 1, dur: 0.3 };
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const rgb = await f.page.evaluate(() => getComputedStyle(document.querySelector('.x-cover')).backgroundColor.match(/\d+/g).map(Number));
    for (const [i, c] of [232, 178, 58].entries()) assert.ok(Math.abs(rgb[i] - (0.15 * c + 0.85 * 11)) < 1, String(rgb));
  } finally { await f.close(); }
});

test('typing belongs to the original field and gives way to one stationary result, including on rewind', async () => {
  const film = hlFilm(HOLES), shot = film.shots.chips;
  shot.layout.typing = { part: 'chip.1', text: ' @a', at: 0.4, dur: 0.6 };
  shot.pacing.reveal = [1.4, 0.2];
  shot.layout.tint = { region: 'chip.1', at: 1.6 };
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const states = await f.page.evaluate(start => {
      const root = document.querySelector('.x-scene .x-card-inner > .x-part').shadowRoot;
      return [0.3, 1.2, 1.7, 2, 1.2, 0.3].map(s => {
        window.__film.seek(start + s);
        return [root.querySelector('.chip').textContent, +document.querySelector('.x-tint').style.opacity];
      });
    }, f.at('chips'));
    assert.deepEqual(states.map(s => s[0]), ['Mon', 'Mon @a', 'Mon', 'Mon', 'Mon @a', 'Mon']);
    assert.ok(states[2][1] > 0 && states[2][1] < 1);
    assert.deepEqual(states[3], ['Mon', 1]);
    assert.deepEqual(states[1], states[4]);
    assert.deepEqual(states[0], states[5]);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('highlights: each chip 1 px apart gets its own exact hole, a word in running text is boxed alone, and no padded hole touches a neighbour', { timeout: 120_000 }, async () => {
  const f = await openLaunch(hlFilm([...HOLES, { region: { part: 'line', text: 'until' }, on: [1.5, 0.2] }])); // a word inside one text node
  try {
    assert.equal(f.error, null);
    const { hl, dom } = await f.page.evaluate((at0) => {
      window.__film.seek(at0); // the scene on screen (the world's blow-up of the same lift is not it); k undoes the camera's scale
      const root = document.querySelector('.x-scene .x-card-inner > .x-part').shadowRoot;
      const o = root.querySelector('[data-lift-root]').getBoundingClientRect(), k = o.width / 420;
      const inLift = (r) => ({ x: (r.left - o.left) / k, y: (r.top - o.top) / k, w: r.width / k, h: r.height / k });
      const t = root.querySelector('.line').firstChild, range = document.createRange(); // "Meet on ": the word before
      range.setStart(t, 5); range.setEnd(t, 7);
      const after = root.querySelector('.day').nextSibling, r2 = document.createRange(); // " in two": the word after
      r2.setStart(after, 1); r2.setEnd(after, 3);
      const sub = (a, z) => { const r = document.createRange(); r.setStart(after, a); r.setEnd(after, z); return inLift(r.getBoundingClientRect()); };
      return { hl: window.__film.highlights, dom: { day: inLift(root.querySelector('.day').getBoundingClientRect()), on: inLift(range.getBoundingClientRect()),
        in: inLift(r2.getBoundingClientRect()), two: sub(4, 7), six: sub(16, 19), late: sub(26, 34) } };
    }, (f.at('chips')) + 1.0);
    const holes = hl.filter((h) => h.kind === 'hole');
    assert.deepEqual(holes.map((h) => h.region), ['chip.1', 'chip.2', 'chip.3', { part: 'line', text: 'Thursday' }, { part: 'line', text: 'until' }]);
    // the chips: their exact parts.json boxes, and holes that stop half way to the next chip (0.5 px of a 1 px gap)
    assert.deepEqual(holes.slice(0, 3).map((h) => h.box), [16, 81, 146].map((x) => ({ x, y: 10, w: 64, h: 20 })));
    assert.deepEqual(holes.slice(0, 3).map((h) => [h.hole.x, h.hole.x + h.hole.w]), [[8, 80.5], [80.5, 145.5], [145.5, 218]]);
    // the word: the span's own box, not the line's
    const v = holes[3].box;
    for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(v[k] - dom.day[k]) < 0.05, `Thursday ${k}: ${v[k]} vs ${dom.day[k]}`);
    assert.ok(v.w < 100, `the word alone: ${v.w}`);
    // no padded hole touches a neighbour: not another chip, not the letters of "on" before the word or "in" after it
    const meets = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    holes.slice(0, 3).forEach((h, i) => holes.slice(0, 3).forEach((g, j) => { if (i !== j) assert.ok(!meets(h.hole, g.box), `${h.region} hole meets ${g.region}`); }));
    for (const w of ['on', 'in']) assert.ok(!meets(holes[3].hole, dom[w]), `the Thursday hole meets "${w}": ${JSON.stringify([holes[3].hole, dom[w]])}`);
    assert.ok(holes[3].hole.x < v.x && holes[3].hole.x + holes[3].hole.w > v.x + v.w, 'it still has a pad');
    for (const w of ['six', 'late']) assert.ok(!meets(holes[4].hole, dom[w]), `the until hole meets "${w}": ${JSON.stringify([holes[4].hole, dom[w]])}`);
    assert.ok(holes[4].box.w < 40 && holes[4].hole.w > holes[4].box.w, `until alone, padded: ${JSON.stringify(holes[4])}`);
    // the cursor aims at the words it names; each highlight at its on-frame on the film's clock
    const cur = hl.find((h) => h.kind === 'cursor');
    for (const k of ['x', 'y', 'w', 'h']) assert.ok(Math.abs(cur.box[k] - dom.two[k]) < 0.05, `"two" ${k}: ${cur.box[k]} vs ${dom.two[k]}`);
    const at = f.at('chips');
    assert.deepEqual(hl.map((h) => +(h.at - at).toFixed(3)), [0.7, 1.0, 1.3, 1.6, 1.7, 2.0]);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('highlights: words typed into a field give the field', { timeout: 120_000 }, async () => {
  const f = await openLaunch(hlFilm([{ region: { part: 'line', text: 'Table 14' }, on: [0.5, 0.2] }], { part: 'line', text: 'Table 14' }), { prepare: (dir) => {
    const file = join(dir, 'lifts/chips/markup.xhtml'), was = readFileSync(file, 'utf8');
    const now = was.replace('</div></div></div>', '<input value="Table 14" style="position: absolute; left: 300px; top: 0; width: 80px; height: 20px; box-sizing: border-box"/><input type="password" value="Table 14"/></div></div></div>');
    assert.notEqual(now, was);
    writeFileSync(file, now);
  } });
  try {
    assert.equal(f.error, null);
    const [hole, cursor] = await f.page.evaluate(() => window.__film.highlights.map((h) => h.box));
    for (const [k, v] of Object.entries({ x: 316, y: 40, w: 80, h: 20 })) for (const b of [hole, cursor]) assert.ok(Math.abs(b[k] - v) < 0.05, `${k}: ${b[k]}, not ${v}`);
  } finally { await f.close(); }
});

test('highlights: words a part holds more than once, or not at all, fail the page', { timeout: 120_000 }, async () => {
  for (const [text, code] of [['i', /REGION_TEXT_AMBIGUOUS: "i" matches 3 places in part "line"/], ['Friday', /REGION_TEXT_MISSING: "Friday" matches 0 places in part "line"/]]) {
    const f = await openLaunch(hlFilm([{ region: { part: 'line', text }, on: [0.5, 0.2] }]));
    try { assert.match(f.error ?? '', code); } finally { await f.close(); }
  }
});

test('a tilted card keeps the cursor and the dive on the same point, and short captions finish on cue', { timeout: 120_000 }, async () => {
  const film = hlFilm(HOLES, 'chip.1');
  Object.assign(film.shots.chips.layout, { tilt: [4, 12, -1], origin: 'bottom', exit: 'dive', diveTo: 'chip.1', diveZoom: 10 });
  film.captions = [{ text: 'Pick your day.', accent: 'day', in: [0.25, 0.16], out: [2.1, 0.13], style: { entrance: 'words' } }];
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const { click, dive, enter, exit, scrim } = await f.page.evaluate((start) => {
      const scene = document.querySelector('.x-card').closest('.x-scene');
      const chip = scene.querySelector('.x-card-inner > .x-part').shadowRoot.querySelector('.chip');
      const mark = document.createElement('span');
      Object.assign(mark.style, { position: 'absolute', left: '50%', top: '50%', width: '0', height: '0' });
      chip.append(mark);
      const sample = (t) => {
        window.__film.seek(start + t);
        const r = mark.getBoundingClientRect();
        const tip = new DOMPoint(0, 0).matrixTransform(scene.querySelector('.film-pointer').getScreenCTM());
        return { x: r.x, y: r.y, distance: Math.hypot(tip.x - r.x, tip.y - r.y),
          exposure: +scene.querySelector('.x-card').style.opacity };
      };
      const opacity = (t) => {
        window.__film.seek(start + t);
        return [...document.querySelectorAll('.x-captions .x-word')].map((n) => +n.style.opacity);
      };
      const enter = opacity(0.41), scrim = +scene.querySelector('.x-scrim').style.opacity;
      return { click: sample(2.05), dive: sample(2.86), enter, exit: opacity(2.226), scrim };
    }, f.at('chips'));
    assert.ok(click.distance < 0.1 && dive.distance < 0.1, JSON.stringify({ click, dive }));
    assert.ok(Math.hypot(click.x - dive.x, click.y - dive.y) < 0.1, 'no pivot drift during the dive');
    assert.equal(click.exposure, 1);
    assert.ok(dive.exposure < 0.9, 'the zoomed control fades before it fills the screen');
    assert.deepEqual(enter, [1, 1, 1]);
    assert.ok(exit.every((a) => a < 0.01), 'all words fade before the caption disappears');
    assert.ok(scrim > 0.8, 'caption contrast holds even before the first light comes on');
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('UI values change once per shutter, without stacking digits or scanning lines', { timeout: 120_000 }, async () => {
  const f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const { shots, starts } = scenesOf(FIXTURE);
    const change = await f.page.evaluate((clock) => {
      const scenes = [...document.querySelectorAll('#stage > .x-scene')];
      const counts = {};
      for (const id of ['bridge', 'hero']) {
        const i = clock.findIndex((s) => s.id === id);
        const [base, over] = scenes[i].querySelectorAll('.x-card-inner > .x-part');
        const masks = (t) => {
          window.__film.seek(t);
          if (over.style.display === 'none') return 0;
          // An opaque black mask serializes to rgb(), a blend to rgba().
          if ([base, over].some((n) => n.style.maskImage.includes('rgba('))) throw Error('blended UI at ' + t);
          return (over.style.maskImage.match(/linear-gradient/g) || []).length;
        };
        const a = clock[i].at, seen = new Set();
        for (let k = Math.ceil(a * 30); k < (a + clock[i].D - 0.1) * 30; k += 1) {
          const first = masks(k / 30);
          if (first !== masks((k + 0.99) / 30)) throw Error('shutter mixed UI states at frame ' + k);
          seen.add(first);
        }
        counts[id] = [...seen];
      }
      return counts;
    }, shots.map((x, i) => ({ id: x.id, at: starts[i], D: x.D })));
    assert.deepEqual(change, { bridge: [0, 1, 2], hero: [0, 1] });
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('pop grows an SVG part about its own box, not the whole picture', { timeout: 120_000 }, async () => {
  const film = hlFilm(HOLES);
  Object.assign(film.shots.chips, { regions: { row: 'dot', value: 'dot' }, reveal: { type: 'pop' } });
  film.shots.chips.pacing.reveal = [0.8, 0.6];
  const f = await openLaunch(film, { prepare: (dir) => {
    const at = join(dir, 'lifts/chips/markup.xhtml'), meta = join(dir, 'lifts/chips/parts.json');
    writeFileSync(at, readFileSync(at, 'utf8').replace(/<\/div><\/div>\s*$/, '<svg xmlns="http://www.w3.org/2000/svg" width="420" height="72" style="position: absolute; left: 0; top: 0"><rect data-lift-part="dot" x="20" y="64" width="8" height="8"/></svg></div></div>'));
    const json = JSON.parse(readFileSync(meta, 'utf8'));
    json.parts.dot = { box: { x: 20, y: 64, w: 8, h: 8 }, text: '', minTextPx: null, raster: false };
    writeFileSync(meta, JSON.stringify(json));
  } });
  try {
    assert.equal(f.error, null);
    const off = await f.page.evaluate((t) => {
      window.__film.seek(t);
      return [...document.querySelectorAll('.x-scene .x-part')].map((p) => {
        const dot = p.shadowRoot.querySelector('[data-lift-part="dot"]'), o = p.shadowRoot.querySelector('[data-lift-root]').getBoundingClientRect();
        return { scale: dot.style.transform, x: ((dot.getBoundingClientRect().right - o.left) / o.width) * 420 };
      }).filter((d) => /scale/.test(d.scale));
    }, f.at('chips') + 0.85);
    assert.ok(off.length, 'the part is growing');
    for (const d of off) assert.ok(Math.abs(d.x - 28) < 1, `its right edge stays put: ${JSON.stringify(d)}`);
  } finally { await f.close(); }
});

// The chips lift with another line of text in place of its own, for the end state (chips-after) and the start (chips).
const lineFilm = (from, to, css, shot) => {
  const film = hlFilm(HOLES, 'chip.1');
  Object.assign(film.shots.chips, { end: 'chips-after', regions: { row: 'day', value: 'day' }, ...shot });
  film.shots.chips.pacing.reveal = [0.8, 0.6];
  const prepare = (dir) => {
    const lifts = join(dir, 'lifts'), report = JSON.parse(readFileSync(join(lifts, 'lift-report.json'), 'utf8'));
    cpSync(join(lifts, 'chips'), join(lifts, 'chips-after'), { recursive: true });
    report.lifts['chips-after'] = report.lifts.chips;
    writeFileSync(join(lifts, 'lift-report.json'), JSON.stringify(report));
    for (const [n, text, w] of [['chips', from, 200], ['chips-after', to, 90]]) {
      const at = join(lifts, n, 'markup.xhtml'), meta = join(lifts, n, 'parts.json');
      writeFileSync(at, readFileSync(at, 'utf8').replace(/<\/div><\/div>\s*$/, `<div data-lift-part="day" style="position: absolute; left: 16px; top: 40px; white-space: nowrap; ${css}">${text}</div></div></div>`));
      const json = JSON.parse(readFileSync(meta, 'utf8'));
      json.parts.day = { box: { x: 16, y: 40, w, h: 24 }, text, minTextPx: 16, raster: false };
      writeFileSync(meta, JSON.stringify(json));
    }
  };
  return [film, { prepare }];
};

test('a roll keeps its text in place in a font with kerning, unequal digits and a normal line height', { timeout: 120_000 }, async () => {
  const roll = { roll: { from: '3 of 1', to: '5 of 7' }, reveal: { type: 'roll', preshow: true, spins: 0 } };
  const f = await openLaunch(...lineFilm('3 of 1', '5 of 7', 'font: 20px/normal Georgia, serif', roll));
  try {
    assert.equal(f.error, null);
    const r = await f.page.evaluate((t) => {
      window.__film.seek(t);
      const root = [...document.querySelectorAll('.x-scene .x-part')].at(-1).shadowRoot, n = root.querySelector('[data-lift-part="day"]');
      const k = root.querySelector('[data-lift-root]').getBoundingClientRect().width / 420;
      const cols = [...n.children].map((c) => c.getBoundingClientRect());
      const plain = n.cloneNode(false);
      plain.textContent = '5\u00a0of\u00a07';
      n.after(plain);
      const range = document.createRange();
      range.selectNodeContents(plain);
      const want = range.getBoundingClientRect();
      return { left: (cols[0].left - want.left) / k, right: (cols.at(-1).right - want.right) / k, lh: parseFloat(n.style.lineHeight) };
    }, f.at('chips') + 2);
    assert.ok(Math.abs(r.left) < 0.5 && Math.abs(r.right) < 0.5 && r.lh > 18, JSON.stringify(r));
  } finally { await f.close(); }
  const part = await openLaunch(...lineFilm('3 of 1', '5 of 7', 'font: 20px/22.3px Georgia, serif', roll));
  try { // a digit that lands between two pixels is drawn off its line
    const y = await part.page.evaluate((t) => {
      window.__film.seek(t);
      const n = [...document.querySelectorAll('.x-scene .x-part')].at(-1).shadowRoot.querySelector('[data-lift-part="day"]');
      return [...n.querySelectorAll('span > span')].filter((d) => d.style.transform).map((d) => new DOMMatrix(d.style.transform).m42);
    }, part.at('chips') + 2);
    assert.ok(y.length === 2 && y.every((v) => v < 0 && Number.isInteger(v)), y.join());
  } finally { await part.close(); }
  const mixed = await openLaunch(...lineFilm('3 of 1', '5 <b style="font-size: 30px">of 7</b>', 'font: 20px/24px Georgia, serif', roll));
  try { assert.match(mixed.error ?? '', /^ROLL_SPLIT: .*Name a part that holds only the number, or use a pop or rack reveal$/); } finally { await mixed.close(); }
});

test('a text that gets shorter leaves none of its old letters behind, in a swap and in a reveal', { timeout: 120_000 }, async () => {
  for (const shot of [{ reveal: { type: 'dissolve' } }, { regions: {}, reveal: { type: 'dissolve' }, swap: true }]) {
    const { swap, ...rest } = shot, [film, opts] = lineFilm('Nearly there, one more.', 'Done.', 'font: 20px/24px Georgia, serif', rest);
    if (swap) { film.shots.chips.layout.swaps = [{ region: 'day', at: 1, dur: 0.1 }]; film.shots.chips.regions = { row: 'chip.1' }; }
    const f = await openLaunch(film, opts);
    try {
      assert.equal(f.error, null);
      const hidden = await f.page.evaluate((t) => {
        window.__film.seek(t);
        const { maskSize, maskPosition } = document.querySelector('.x-scene .x-part').style; // the start lift: what is cut out of it
        const px = (s) => s.split(', ').map((x) => x.split(' ').map(parseFloat));
        return px(maskPosition).map(([x, y], i) => [x, y, ...px(maskSize)[i]]).slice(1);
      }, f.at('chips') + 2);
      assert.ok(hidden.some(([x, y, w, h]) => x <= 16 && y <= 40 && x + w >= 216 && y + h >= 64), JSON.stringify(hidden));
    } finally { await f.close(); }
  }
});

test('a caption a little too wide is made smaller; one that would be unreadable says so', { timeout: 120_000 }, async () => {
  const film = (text, size = 80) => ({ ...FIXTURE, type: { headline: { ...FIXTURE.type.headline, size } }, captions: [{ text, accent: 'day', in: [0.3, 0.3], out: [2.4, 0.2] }] });
  const f = await openLaunch(film('Every single task you have now finds a day.', 100));
  try {
    assert.equal(f.error, null);
    const b = await f.page.evaluate((t) => { window.__film.seek(t); const r = document.querySelector('.x-captions .x-text').getBoundingClientRect(); return [r.left, r.right]; }, f.at('setup') + 1);
    assert.ok(b[0] >= 59 && b[1] <= 1861, JSON.stringify(b));
    assert.ok(b[1] - b[0] > 1700, `it was made to fit, not left small: ${JSON.stringify(b)}`);
  } finally { await f.close(); }
  const long = await openLaunch(film('One press ticks off every single habit you have left today, all done in one day'));
  try { assert.match(long.error ?? '', /^CAPTION_WIDE: caption 1 "One press.*fewer words/); } finally { await long.close(); }
});

test('the end card\'s horizon rises from under the frame, and the world does not jump when the last shot goes', { timeout: 120_000 }, async () => {
  const f = await openLaunch();
  try {
    assert.equal(f.error, null);
    const xs = await f.page.evaluate(([e, n]) => {
      const m = (el) => new DOMMatrix(getComputedStyle(el).transform);
      return Array.from({ length: n }, (_, i) => {
        window.__film.seek(e + i / 30 + 1e-4);
        const w = m(document.querySelector('.x-blowup')), disc = [...document.querySelectorAll('.x-bk')].at(-1).children[2];
        return { x: w.e, s: w.a, rim: m(disc).f };
      });
    }, [f.at('end'), 14]);
    assert.ok(xs[0].rim > 1080, `the rim starts under the frame: ${xs[0].rim}`);
    const steps = xs.slice(1).map((q, i) => Math.abs(q.x - xs[i].x));
    assert.ok(Math.max(...steps) < 60, `the world glides: ${steps.map((v) => v.toFixed(1))}`);
  } finally { await f.close(); }
});

test('focus.cut leaves the lights of a shot alone', { timeout: 120_000 }, async () => {
  const plain = await openLaunch(), cut = await openLaunch({ ...FIXTURE, focus: { ...FIXTURE.focus, cut: 0.6 } });
  try {
    assert.deepEqual([plain.error, cut.error], [null, null]);
    for (const t of [1, 1.6, 2]) assert.equal(await cut.snap(cut.at('resolve') + t), await plain.snap(plain.at('resolve') + t), `resolve at ${t}`);
  } finally { await plain.close(); await cut.close(); }
});

test('assemble hands a part to its own screen, then the transfer lands once and rewinds', { timeout: 60_000 }, async () => {
  const stage = { region: null, box: [120, 100, 1680, 880] };
  const film = { ...FIXTURE, background: { type: 'ink', base: '#070809' },
    bookends: { title: { style: 'assemble', D: 3.4, text: 'One new job.', accent: 'job', parts: ['title'] }, end: { style: 'signature', D: 2.4 } },
    layout: { establish: stage, focus: stage, entrance: 'cut', exit: 'cut' }, hit: { shot: 'move', at: 3 }, captions: [],
    shots: { move: { start: 'note', end: 'note', D: 5.6, layout: { swaps: [{ from: 'title', region: 'chip', at: 1, dur: 0.6 }] } } } };
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const t = f.at('move');
    const state = await f.page.evaluate((start) => {
      const { seek, cues } = window.__film;
      const title = document.querySelector('.x-bk .x-part').shadowRoot.querySelector('.title');
      const [base, over] = document.querySelectorAll('.x-card-inner > .x-part');
      const source = base.shadowRoot.querySelector('.title'), flight = document.querySelector('.x-transfer');
      const read = (dt) => {
        seek(start + dt);
        return [getComputedStyle(source).opacity, getComputedStyle(flight).display, getComputedStyle(over).display];
      };
      const before = read(0.69999), a = title.getBoundingClientRect(), b = source.getBoundingClientRect();
      return { before, distance: Math.max(...['x', 'y', 'width', 'height'].map((k) => Math.abs(a[k] - b[k]))),
        ready: read(0.75), flying: read(1.24), done: read(1.6), ticks: cues.filter((c) => c.sound === 'tick').map((c) => c.f),
        clicks: cues.filter((c) => c.sound === 'click').length, blur: Boolean(document.querySelector('.x-blowup')) };
    }, t);
    assert.ok(state.distance < 0.1, JSON.stringify(state));
    assert.deepEqual(state.before, ['0', 'none', 'none']);
    assert.deepEqual(state.ready, ['1', 'none', 'none']);
    assert.deepEqual(state.flying.slice(1), ['block', 'none']);
    assert.deepEqual(state.done, ['0', 'none', 'block']);
    assert.deepEqual([state.ticks, state.clicks, state.blur], [[Math.round((t + 1.6) * FPS)], 0, false]);
    const times = [0.9, t + 0.6, t + 0.9, t + 1.24, t + 2, f.at('end') + 1];
    const forward = [];
    for (const at of times) forward.push(await f.snap(at));
    for (const at of times.reverse()) assert.equal(await f.snap(at), forward.pop());
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('illustrations animate on local clocks and clear the previous frame on rewind', { timeout: 60_000 }, async () => {
  const film = structuredClone(FIXTURE);
  const graphic = [['ellipse', ['radial', '100+t*200', 200, 40, '#ff9900', '#ff990000'], 1, 0, '100+t*200', 200, 40, 40]];
  Object.assign(film.bookends.title, { style: 'assemble', graphic });
  film.shots.hero.graphic = graphic;
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const pixels = await f.page.evaluate(start => {
      const read = (selector, time) => {
        window.__film.seek(time);
        const ctx = document.querySelector(selector).getContext('2d');
        return [200, 400].map(x => ctx.getImageData(x, 200, 1, 1).data[3]);
      };
      const sample = (selector, offset) => [0.5, 1.5, 0.5].map(t => read(selector, offset + t));
      return [sample('.x-bk > canvas', 0), sample('.x-scene > canvas', start)];
    }, f.at('hero'));
    assert.deepEqual(pixels[0], pixels[1]);
    assert.deepEqual(pixels[0][0], pixels[0][2]);
    assert.ok(pixels[0][0][0] > 240 && pixels[0][0][1] === 0);
    assert.ok(pixels[0][1][1] > 240 && pixels[0][1][0] === 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('a press lands on a moving control before reveal and the closing result leaves from its new location', { timeout: 60_000 }, async () => {
  const film = structuredClone(FIXTURE), stage = { region: null, box: [210, 436, 1500, 208] };
  film.layout = { establish: stage, focus: stage, entrance: 'cut', exit: 'cut' };
  film.shots = { move: { start: 'row-off', end: 'row-on', D: 5.5,
    layout: { pointer: { from: [200, 800], to: 'toggle', glide: [0.2, 0.4], click: 1.2, press: 'toggle' } },
    pacing: { reveal: [1.35, 0.2] } } };
  film.captions = [];
  film.hit = { shot: 'move', at: 3 };
  film.bookends.end = { style: 'signature', D: 2.6, proof: { from: 'toggle', text: 'Ready to go', accent: 'Ready' } };
  const f = await openLaunch(film, { prepare(dir) {
    const file = join(dir, 'lifts/row-off/markup.xhtml'), meta = join(dir, 'lifts/row-off/parts.json');
    writeFileSync(file, readFileSync(file, 'utf8').replace('left: 328px', 'left: 175px'));
    const parts = JSON.parse(readFileSync(meta));
    parts.parts.toggle.box.x = 175;
    writeFileSync(meta, JSON.stringify(parts));
  } });
  try {
    assert.equal(f.error, null);
    const result = await f.page.evaluate(([move, end]) => {
      const { seek } = window.__film;
      seek(move + 1.2);
      const tip = new DOMPoint(0, 0).matrixTransform(document.querySelector('.x-world').parentNode.querySelector('.film-pointer').getScreenCTM());
      const toggle = document.querySelector('.x-card-inner > .x-part').shadowRoot.querySelector('.toggle').getBoundingClientRect();
      const read = t => {
        seek(end + t);
        const line = [...document.querySelectorAll('.x-bk .x-text')].at(-1);
        const r = line.getBoundingClientRect();
        return [r.left + r.width / 2, line.textContent];
      };
      return { error: Math.hypot(tip.x - toggle.x - toggle.width / 2, tip.y - toggle.y - toggle.height / 2),
        start: read(0), end: read(1.5), back: read(0) };
    }, [f.at('move'), f.at('end')]);
    assert.ok(result.error < 0.1, JSON.stringify(result));
    assert.ok(Math.abs(result.start[0] - (210 + 339 * 4)) < 0.1, JSON.stringify(result));
    assert.deepEqual(result.end, [960, 'Ready to go']);
    assert.deepEqual(result.start, result.back);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('an illustrated label lands on the measured first-screen control and rewinds cleanly', { timeout: 60_000 }, async () => {
  const film = structuredClone(FIXTURE);
  const stage = { region: null, box: [210, 436, 1500, 208] };
  film.layout = { establish: stage, focus: stage, entrance: 'cut', exit: 'cut' };
  film.shots = { move: { start: 'row-off', end: 'row-on', D: 6, pacing: { reveal: [2, 0.3] } } };
  film.captions = [];
  film.hit = { shot: 'move', at: 3 };
  film.bookends.title = { style: 'assemble', D: 3.5, overlap: 0.7, text: 'One press', accent: 'press',
    graphic: [['land', 'toggle', [300, 200, 400, 200], [
      ['rect', '#0033aa', 1, 0, 300, 200, 400, 200],
      ['text', '#ffffff', 1, 'Go', 'bold', 'center', 500, 300, 90, 280],
    ]]] };
  const f = await openLaunch(film);
  try {
    assert.equal(f.error, null);
    const state = await f.page.evaluate(() => {
      const ctx = document.querySelector('.x-bk > canvas').getContext('2d');
      const read = (t, x, y) => {
        window.__film.seek(t);
        return [...ctx.getImageData(x, y, 1, 1).data];
      };
      const start = read(1, 310, 210);
      const type = ctx.getImageData(350, 240, 300, 120).data.some((v, i) => i % 4 === 0 && v > 200);
      window.__film.seek(3.49);
      const part = document.querySelector('.x-scene .x-part').shadowRoot.querySelector('[data-lift-part="toggle"]');
      const box = part.getBoundingClientRect();
      const landed = read(3.49, box.left + box.width / 2, box.top + box.height / 2);
      return { start, type, landed, away: read(3.49, 310, 210), rewound: read(1, 310, 210) };
    });
    assert.deepEqual(state.start, [0, 51, 170, 255]);
    assert.ok(state.type);
    assert.equal(state.landed[3], 255);
    assert.equal(state.away[3], 0);
    assert.deepEqual(state.start, state.rewound);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});
