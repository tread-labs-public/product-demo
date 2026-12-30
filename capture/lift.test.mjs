// node --test: lift.mjs on a synthetic page full of things that are hard to copy (no network): rules that exist only
// in the CSSOM, theme vars inline on <html>, a cross-origin font stylesheet, a fixed popover with sub-pixel offsets
// under a scaled ancestor, ancestor/sibling/html/body-dependent selectors, rem + vw, ::before, :hover + :focus while
// the pointer and focus are on the element, a forward-filled fade mid-animation, an infinite spinner, a canvas, an
// <img>, typed, password and hidden inputs, an inline SVG, <p><div> nesting, multi-layer backgrounds and masks with
// one-value lists, and text swapped in for a loading skeleton.
// Smaller pages follow, for what CSS frameworks write, what real apps draw with and what XML cannot hold.
// Then: lift -> checkFidelity -> the same fragment inside a hostile document, and each gate failing when it should.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { liftMount } from '../film/template/mount.mjs';
import { checkFidelity, launchChrome, liftElement } from './lift.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const OUT = await mkdtemp(join(tmpdir(), 'product-demo-lift-'));
after(() => rm(OUT, { recursive: true, force: true }));
const PFP = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAYklEQVR42mP8X87PQEvAxEBjMGrBqAVDwAIWYh3S9QlT8F8ZHxUswGo0shR+a5jINp1INQMaycQ4n3AwjuaDUQtoagExJQFBlQMdRMR4Ar8aFiL107A0JTU+RvPBqAVDzwIAJLUbT9b8EUMAAAAASUVORK5CYII=', 'base64');
const FONTS = {
  '/text-400.woff2': join(HERE, '..', 'examples/tasks/app/inter.woff2'),
  '/text-600.woff2': join(HERE, '..', 'film/template/launch/fonts/IBMPlexMono-Medium.woff2'),
  '/inter.ttf': join(HERE, '..', 'film/template/fonts/Inter-Variable.ttf'),
};

const FONT_CSS = `
@font-face { font-family: 'Lift Test Text'; font-weight: 400; src: url(/text-400.woff2) format('woff2'); unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: 'Lift Test Text'; font-weight: 600; src: url(/text-600.woff2) format('woff2'); unicode-range: U+0000-00FF, U+2000-206F; }
@font-face { font-family: 'Lift Test Text'; font-weight: 400; src: url(/text-cyr.ttf) format('truetype'); unicode-range: U+0400-045F; }
@font-face { font-family: 'Lift Test Sans'; font-weight: 100 900; src: url(/inter.ttf) format('truetype'); }
@font-face { font-family: 'Jost'; src: url(/jost.ttf) format('truetype'); }
`;

const APP = `<!doctype html>
<html lang="en" data-theme="night" style="--primary-main:#5b8cff; --text-primary:#e6e6e6; --card:#1b1e25; color-scheme: dark">
<head><meta charset="utf-8">
<style>@import url('http://fonts.test/text.css');
:root { --app-bg: #08090c; }
body { margin: 0; background: var(--app-bg); color: var(--text-primary); font-family: 'Lift Test Text', monospace; }
html { scrollbar-width: none; }
</style>
<style id="runtime"></style>
</head><body>
<div id="root"><div class="shell" style="padding: 24px">App chrome <button class="btn invite">Invite</button></div>
<div class="bad"><span class="sys">Arial</span> <span class="nan">NaN%</span> <img class="gone" src="/missing.png" width="16" height="16" alt="">
<span class="nobg" style="background-image: url(/missing-bg.png)">bg</span>
<span class="sysin"><input value="Ann" size="3" style="font-family: Arial"></span> <span class="sysgen"></span></div>
<div class="phbox"><input class="ph" placeholder="Name"></div>
<div style="display: flex"><span class="fi" style="width: 90px">Flex item</span></div>
<div style="background: url('/pfp.png') fixed"><span class="inbg">Under a background</span></div>
<div class="flashbox"><span class="row">Flashes mid-lift</span></div>
<div class="swapbox"><span class="amt" style="display: block"><span style="display: block; width: 60px; height: 20px"></span></span></div></div>
<div class="popover" style="position: fixed; inset: 0; z-index: 1300">
  <div class="backdrop"></div>
  <div class="popper" style="position: absolute; inset: 0; transform: scale(0.9) translate(3px, 2px)">
    <div class="paper" style="position: absolute; top: 100.3px; left: 200.6px; transform-origin: 380px 0px; max-width: calc(100% - 32px)">
      <div class="grid">
        <div class="item row fade">Draft is ready to go <span class="chip">Review</span></div>
        <div class="item row">Poster has printed <span class="vw">Riverside market (main stage) long text</span></div>
      </div>
      <button class="btn">Send<span class="MuiTouchRipple-root"><span class="MuiTouchRipple-ripple"></span></span></button>
      <canvas width="240" height="80" style="width: 120px; height: 40px"></canvas>
      <img src="/pfp.png" width="32" height="32" alt="">
      <input class="inp" value=""><input class="pass" type="password"><input type="hidden" value="csrf-1234567890">
      <div class="spinner"></div>
      <div class="masked"></div><div class="inl"></div>
      <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v11H4z M8 18h8v2H8z"/></svg>
    </div>
  </div>
</div>
<script>
  // Rules that exist only in the CSSOM: the <style> text stays empty.
  const sheet = document.querySelector('#runtime').sheet;
  [
    '.paper { background: var(--card); border: 1px solid rgba(255,255,255,.12); padding: 12px; width: 380px; font-size: 14px; line-height: 1.5; }',
    '.popover .paper { box-shadow: 0 8px 24px rgba(0,0,0,.6); }',
    '.backdrop + .paper { border-color: var(--primary-main); }',
    '.grid > .item { padding: 6px 10px; }',
    // Corner brackets: more image layers than repeat/size values.
    '@media (min-width: 0px) { .grid { background: linear-gradient(to right, #5b8cff 5px, transparent 5px) 0 0, linear-gradient(to bottom, #5b8cff 5px, transparent 5px) 0 0, linear-gradient(to left, #5b8cff 5px, transparent 5px) 100% 0, #1b1b1b; background-size: 5px 1px, 1px 5px; background-repeat: no-repeat; } }',
    '.item ~ .item { border-top: 1px solid #333; }',
    '.row:first-child { color: var(--primary-main); }',
    '.title { font-size: 1.125rem; font-weight: 600; margin: 0 0 8px; }',
    'body .title { letter-spacing: -0.01em; }',
    '.tag { display: inline-block; background: var(--primary-main); color: #000; padding: 0 4px; font-size: 10px; }',
    '[data-theme="night"] .chip { background: rgba(232,178,58,.15); color: #e8b23a; padding: 2px 6px; }',
    '.vw { display: inline-block; max-width: 8vw; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; vertical-align: bottom; }',
    '.btn { all: unset; display: inline-flex; position: relative; overflow: hidden; padding: 8px 16px; margin-top: 8px; background: #e8b23a; color: #000; font: 600 14px "Lift Test Sans", sans-serif; }',
    '.btn::before { content: "> "; opacity: .6; }',
    '.btn:hover { background: #ff0000; }',
    '.MuiTouchRipple-ripple { position: absolute; inset: 0; background: rgba(255,255,255,.5); }',
    '@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }',
    '.fade { opacity: 0; animation: fadeIn 60s forwards; }',
    '@keyframes spin { to { transform: rotate(360deg); } }',
    '.spinner { display: inline-block; width: 16px; height: 16px; border: 2px solid #fff; border-top-color: transparent; border-radius: 50%; animation: spin 1s linear infinite; }',
    '.inp { width: 120px; background: #222; color: #fff; border: 1px solid #444; font: 13px "Lift Test Text"; }',
    '.inp:focus { outline: 2px solid var(--primary-main); }',
    '.icon { width: 20px; height: 20px; fill: currentColor; }',
    'canvas, img { display: inline-block; vertical-align: middle; }',
    // A multi-layer mask with one-value lists: the same cssText loss as the background brackets.
    '.masked { width: 120px; height: 24px; background: #5b8cff; mask: linear-gradient(#000 5px, transparent 5px) 0 0, linear-gradient(to right, #000 5px, transparent 5px) 0 0, linear-gradient(#000, #000) 100% 0; mask-size: 40px 12px, 12px 40px; mask-repeat: no-repeat; }',
    '.inl { width: 60px; height: 12px; }',
    // A live row's flash that starts after prepare() and before snapshot(): its end state must be baked too.
    '@keyframes flashIn { to { background: #e8b23a; } }',
    '.flashbox .row.on { animation: flashIn 0.8s forwards; }',
    '.bad { font-size: 14px; }',
    '.sys { font-family: Arial; }',
    '.sysgen::before { content: "x"; font-family: Arial; }',
    // :placeholder-shown is a pseudo-class the tree-shake must keep whole, unlike the ::placeholder pseudo-element.
    '.ph { width: 80px; background: #222; color: #fff; border: 1px solid #444; font: 13px "Lift Test Text"; }',
    '.ph::placeholder { color: #888; }',
    '.ph:placeholder-shown { border-color: var(--primary-main); }',
  ].forEach((r) => sheet.insertRule(r, sheet.cssRules.length));
  // Scripts can build trees the HTML parser would rewrite: <p> containing a <div>.
  const p = document.createElement('p');
  p.className = 'title';
  p.append('Notifications ');
  const tag = document.createElement('div');
  tag.className = 'tag';
  tag.textContent = 'NEW';
  p.append(tag);
  document.querySelector('.paper').prepend(p);
  const cv = document.querySelector('canvas').getContext('2d');
  const g = cv.createLinearGradient(0, 0, 240, 0);
  g.addColorStop(0, '#5b8cff');
  g.addColorStop(1, '#e8b23a');
  cv.fillStyle = g;
  cv.fillRect(0, 0, 240, 80);
  cv.fillStyle = '#000';
  cv.font = '600 28px sans-serif';
  cv.fillText('12,480', 20, 52);
  document.querySelector('.inp').value = 'Table 14';
  document.querySelector('.pass').value = 'hunter2';
  const fb = document.querySelector('.flashbox');
  new MutationObserver(() => { if (fb.hasAttribute('data-lift-target')) setTimeout(() => fb.querySelector('.row').classList.add('on')); }).observe(fb, { attributes: true });
  // A loading skeleton (a block) makes way for the loaded text: deletions first, then the new text node.
  // The span's children stay block level after the block is gone, so Blink wraps the text in an anonymous block.
  const amt = document.querySelector('.swapbox .amt');
  amt.getBoundingClientRect(); // laid out with the skeleton in
  amt.firstChild.remove();
  amt.append('18.25');
  // Inline styles written through the CSSOM: the attribute string then drops the later layers' lists.
  Object.assign(document.querySelector('.inl').style, { background: 'linear-gradient(#e8b23a, #e8b23a) 0 0, linear-gradient(#e8b23a, #e8b23a) 100% 0, #222', backgroundSize: '6px 6px', backgroundRepeat: 'no-repeat' });
</script>
</body></html>`;

test('a hard page lifts, renders the same elsewhere, and every gate fails when it should', { timeout: 180_000 }, async (t) => {
const browser = await launchChrome();
t.after(() => browser.close());
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: 'dark', reducedMotion: 'no-preference' });
const asked = [];
await ctx.route('**/*', async (route) => {
  const u = new URL(route.request().url());
  asked.push(u.href);
  const cors = { 'access-control-allow-origin': '*' };
  if (u.host === 'app.test' && u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: APP });
  if (u.host === 'app.test' && u.pathname === '/pfp.png') return route.fulfill({ contentType: 'image/png', body: PFP });
  if (u.host === 'fonts.test') {
    if (u.pathname === '/text.css') return route.fulfill({ contentType: 'text/css', headers: cors, body: FONT_CSS });
    if (FONTS[u.pathname]) return route.fulfill({ contentType: u.pathname.endsWith('.ttf') ? 'font/ttf' : 'font/woff2', headers: cors, body: await readFile(FONTS[u.pathname]) });
  }
  return route.fulfill({ status: 404, headers: cors, body: '' });
});
const page = await ctx.newPage();
await page.goto('http://app.test/');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);
// Leave hover + focus on the element: the lift must park and blur them.
await page.hover('.paper .btn');
await page.focus('.inp');

const meta = await liftElement(page, '.paper', {
  name: 'notif',
  outDir: OUT,
  parts: { title: '.title', button: '.btn', chip: '.chip', canvas: 'canvas', icon: 'svg', card: ':scope', field: '.inp', pass: '.pass' },
});
// The control for the tree-shake: the same lift with every live rule kept.
const full = await liftElement(page, '.paper', { name: 'notif-full', outDir: OUT, parts: { title: '.title' }, shake: false });
// Every match counts: { sel, all: true } records each as <name>.1 to <name>.n; a
// plain selector that matches more than one takes the first with a warning, and strict (every capture) stops.
const rows = await liftElement(page, '.paper', { name: 'notif-rows', outDir: OUT, parts: { item: { sel: '.item', all: true }, row: '.item' }, shake: false });
assert.deepEqual(Object.keys(rows.parts), ['item.1', 'item.2', 'row'], 'every match, then the first');
assert.ok(rows.parts['item.1'].box.y + rows.parts['item.1'].box.h <= rows.parts['item.2'].box.y + 0.5, 'each its own box, top down');
assert.deepEqual(rows.parts['item.1'].box, rows.parts.row.box);
assert.deepEqual([rows.parts['item.1'].text.slice(0, 20), rows.parts['item.2'].text.slice(0, 18)], ['Draft is ready to go', 'Poster has printed']);
assert.ok((await readFile(join(rows.dir, 'markup.xhtml'), 'utf8')).includes('data-lift-part="item.1 row"'), 'both names on the first item');
assert.ok(rows.warnings.includes('part "row" matched 2 elements; using the first'), rows.warnings.join(' | '));
await assert.rejects(liftElement(page, '.paper', { name: 'notif-strict', outDir: OUT, parts: { row: '.item' }, strict: true }),
  /^Error: lift notif-strict: PART_AMBIGUOUS: part "row" matched 2 elements: name one, or record each as row\.1 to row\.2 \(all: true\)/, 'strict');
// A state that did not load fails the lift, with its code.
for (const [sel, code] of [['.gone', 'IMAGE_MISSING'], ['.nobg', 'NOT_INLINED']]) {
  await assert.rejects(liftElement(page, sel, { name: `bad-${sel.slice(1)}`, outDir: OUT }), new RegExp(`^Error: lift bad-[\\w-]+: ${code}: `), `${sel} ${code}`);
}
// A font from this machine is a warning, found in a text node, in an input's value and in generated content. So is
// text that looks like a value that did not load.
for (const [sel, want] of [['.sys', / from this machine/], ['.sysin', / from this machine/], ['.sysgen', / from this machine/], ['.nan', /shows "NaN"/]]) {
  const { warnings } = await liftElement(page, sel, { name: `warn-${sel.slice(1)}`, outDir: OUT });
  assert.ok(warnings.some((w) => want.test(w)), `${sel}: ${warnings.join(' | ')}`);
}
// Deeper lifts: inner chip (ancestor + :first-child + html-attribute rules), the
// <div> inside the script-built <p>, an <svg> root, a <span> flex item (blockified by its parent, which
// the fragment drops), the swapped-in text under its parent's parent, and a hovered button kept hovered.
const extra = [];
for (const [name, sel, opts] of [['chip', '.chip', {}], ['tag', '.tag', {}], ['icon', 'svg.icon', {}], ['flex-item', '.fi', {}], ['placeholder', '.phbox', {}], ['anc-bg', '.inbg', {}], ['flash', '.flashbox', {}], ['swapped', '.swapbox', {}]]) {
  extra.push(await liftElement(page, sel, { name, outDir: OUT, ...opts }));
}
// keepHover: a button whose ancestors are untransformed keeps its hover in ref and fragment.
await page.evaluate(() => { document.querySelector('.popover').style.pointerEvents = 'none'; });
await page.hover('.invite');
extra.push(await liftElement(page, '.invite', { name: 'btn-hover', outDir: OUT, keepHover: true }));
await ctx.close();

const css = await readFile(join(meta.dir, 'styles.css'), 'utf8');
const fonts = await readFile(join(meta.dir, 'fonts.css'), 'utf8');
const html = await readFile(join(meta.dir, 'fragment.html'), 'utf8');
assert.equal(meta.htmlRoundTrip, false, '<p><div> should be flagged as not outerHTML-safe');
const fullCss = await readFile(join(full.dir, 'styles.css'), 'utf8');
assert.ok(fullCss.includes('lift-body .title') && fullCss.includes('[data-root]') && fullCss.includes('[data-lift-state~="hover"]'), 'selector rewrite');
assert.ok(css.includes('lift-body .title') && css.includes('[data-root]') && !css.includes('[data-lift-state~="hover"]'), 'tree-shake: the unhovered state rule is gone');
assert.ok(!/@import/.test(css) && !/@font-face/.test(css), 'imports inlined, faces moved to fonts.css');
assert.equal((fonts.match(/@font-face/g) || []).length, 3, 'only used faces: Lift Test Text 400 + 600 latin, Lift Test Sans; no cyrillic, no Jost');
assert.ok(!asked.some((u) => /jost|text-cyr/.test(u)), 'unused faces never fetched');
const markup = await readFile(join(meta.dir, 'markup.xhtml'), 'utf8');
const scripts = markup.match(/<script[^>]*>/g) || [];
assert.ok(scripts.every((s) => s.includes('text/x-lift-inert')), 'only inert sibling placeholders, no runnable script');
assert.ok(!/ on\w+=|MuiTouchRipple-ripple/.test(markup), 'no handlers, ripple removed');
assert.ok(!/hunter2|csrf-1234567890/.test(markup) && markup.includes('value="xxxxxxx"'), 'no password or hidden value is written');
assert.ok(markup.includes('value="Table 14"') && markup.includes('data-lift-part="card"'), 'input value + parts kept');
assert.deepEqual([meta.parts.field.text, meta.parts.pass.text], ['Table 14', ''], 'a part reads what is typed into it, never a password');
assert.match(meta.parts.card.text, /Send Table 14/, 'so does a part around the field, in reading order');
assert.doesNotMatch(await readFile(join(meta.dir, 'parts.json'), 'utf8'), /hunter2|csrf|xxxxxxx/);
assert.ok(meta.parts.button.box.w > 0 && meta.parts.card.box.x === 0, 'parts measured');
assert.equal(meta.root.transformOrigin, '380px 0px');
// CDP reports the font file's internal name: the 400 face and Lift Test Sans are Inter, the 600 face is IBM Plex Mono.
assert.ok(meta.fonts['IBM Plex Mono Medm'] > 0 && meta.fonts.Inter > 0, `web fonts drew the glyphs: ${JSON.stringify(meta.fonts)}`);
assert.deepEqual(extra.find((m) => m.name === 'swapped').fonts, { Inter: 5 }, 'each glyph of "18.25" counts once');
assert.ok(/\.masked \{[^}]* mask: [^}]*; mask-repeat: no-repeat;/.test(css), 'the mask list is re-declared after the shorthand');
assert.ok(/class="inl" style="background: [^"]*background-repeat: no-repeat;/.test(markup), 'the CSSOM-built inline background keeps its list');
assert.ok(css.length < fullCss.length, 'shaken CSS is smaller');
assert.equal(meta.parts.chip.minTextPx, 14, 'chip: inherits the paper\'s 14 px');
assert.equal(meta.parts.title.minTextPx, 10, 'title (1.125rem) holds the 10 px NEW tag: the smallest text wins');
assert.equal(meta.minTextPx, 10, 'the whole paper');
assert.ok(meta.raster && meta.parts.canvas.raster && !meta.parts.title.raster, 'raster flags: the canvas and the img, not the title');

const browser2 = await launchChrome();
t.after(() => browser2.close());
const fid = await checkFidelity(meta.dir, { browser: browser2 });
assert.ok(fid.size.match, 'same pixel size');
assert.ok(fid.ssim >= 0.995 && fid.psnr >= 40, `fidelity ${fid.ssim} / ${fid.psnr}`);
assert.ok(fid.tile <= 16 && fid.pass, `tile ${fid.tile}, pass ${fid.pass}`);
assert.ok(fid.fontsMatch, 'same font files');
assert.deepEqual(fid.blocked, [], 'self-contained');
assert.deepEqual(fid.styleDiff, [], 'inherited context reproduced');

// An ancestor's inline url() is inlined too: left relative, the check served a missing file and crashed.
assert.ok(!(await readFile(join(extra.find((m) => m.name === 'anc-bg').dir, 'markup.xhtml'), 'utf8')).includes('/pfp.png'), 'ancestor url() inlined');
for (const m of extra) {
  const f = await checkFidelity(m.dir, { browser: browser2 });
  assert.ok(f.pass, `extra lift ${m.name}: ${JSON.stringify({ ssim: f.ssim, tile: f.tile, styleDiff: f.styleDiff })}`);
}

// Tree-shaken and unshaken fragments render the same pixels.
const fidFull = await checkFidelity(full.dir, { browser: browser2 });
const sha = async (f) => createHash('sha1').update(await readFile(f)).digest('hex');
assert.ok(fidFull.pass, 'unshaken lift passes');
assert.equal(await sha(fid.check), await sha(fidFull.check), 'shaken and unshaken check@2x.png are identical');

// A 3 px shift of a 25x25 text patch: whole-image SSIM passes it, the 16x16 tile gate does not.
const shifted = join(OUT, 'notif-shift');
await cp(meta.dir, shifted, { recursive: true });
const [px, py] = [Math.round((meta.parts.title.box.x + 4 + meta.offset.x) * 2), Math.round((meta.parts.title.box.y + 4 + meta.offset.y) * 2)];
execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', join(meta.dir, 'ref@2x.png'), '-filter_complex',
  `[0]split[a][b];[b]crop=25:25:${px}:${py}[p];[a][p]overlay=${px + 3}:${py}:format=auto,format=rgba`, '-frames:v', '1', join(shifted, 'ref@2x.png')]);
const fidShift = await checkFidelity(shifted, { browser: browser2 });
assert.ok(fidShift.ssim >= 0.995 && fidShift.tile > 16 && !fidShift.pass, 'the tile gate fails a local shift whole-image SSIM passes');

// An inherited style the fragment did not reproduce fails fidelity (styleDiff gates now).
const styled = join(OUT, 'notif-style');
await cp(meta.dir, styled, { recursive: true });
const pj = JSON.parse(await readFile(join(styled, 'parts.json'), 'utf8'));
pj.rootStyle.color = 'rgb(1, 2, 3)';
await writeFile(join(styled, 'parts.json'), JSON.stringify(pj));
const fidStyle = await checkFidelity(styled, { browser: browser2 });
assert.ok(fidStyle.styleDiff.length && !fidStyle.pass, 'styleDiff fails fidelity');
// A lift that fell back to another face fails on its fonts: without the 600 face the title draws in the 400 face.
const fellBack = join(OUT, 'notif-fallback');
await cp(meta.dir, fellBack, { recursive: true });
await writeFile(join(fellBack, 'fonts.css'), fonts.replace(/@font-face \{[^}]*font-weight: 600;[^}]*\}/, ''));
const fidFont = await checkFidelity(fellBack, { browser: browser2 });
assert.ok(!fidFont.fontsMatch && !fidFont.pass && fidFont.fontsDiff.some((d) => /^IBM Plex Mono Medm: \d+ glyphs in the app, 0 in the lift$/.test(d)), `a fallen-back face fails fidelity: ${fidFont.fontsDiff}`);
const hoverHtml = await readFile(join(OUT, 'btn-hover', 'fragment.html'), 'utf8');
assert.ok(hoverHtml.includes('data-lift-state=\\"hover\\"'), 'hover state kept as an attribute');
assert.ok((await readFile(join(OUT, 'btn-hover', 'styles.css'), 'utf8')).includes('[data-lift-state~="hover"]'), 'a kept hover keeps its rule');
const phCss = await readFile(join(OUT, 'placeholder', 'styles.css'), 'utf8');
assert.ok(phCss.includes('.ph:placeholder-shown') && phCss.includes('.ph::placeholder'), 'tree-shake keeps :placeholder-shown and ::placeholder');

// The check serves only a regular file inside the fragment's folder: an escaped ../ to a file beside it, the folder
// itself and a missing file are blocked.
const escaped = join(OUT, 'notif-escape');
await cp(meta.dir, escaped, { recursive: true });
await writeFile(join(OUT, 'escape.css'), '');
const away = ['/..%2fescape.css', '/', '/nope.css'];
await writeFile(join(escaped, 'fragment.html'), html.replace('</head>', `${away.map((h) => `<link rel="stylesheet" href="${h}">`).join('')}</head>`));
const fidEscape = await checkFidelity(escaped, { browser: browser2 });
assert.deepEqual([...fidEscape.blocked].sort(), away.map((h) => `http://lift.localhost${h}`).sort(), 'only files inside the folder are served');

// "Another document": global CSS that would wreck an un-isolated fragment.
const hostile = join(OUT, 'notif-hostile');
await cp(meta.dir, hostile, { recursive: true });
await writeFile(join(hostile, 'fragment.html'), html.replace('</head>', `<style>
* { margin: 7px !important; font: 30px serif; color: red; line-height: 3; letter-spacing: 3px; box-sizing: content-box; }
div { padding: 5px; } p { font-size: 40px; } body { font-size: 22px; } button { background: blue; }
@media (min-width: 0) { html { font-size: 30px !important; } }
</style></head>`));
const fid2 = await checkFidelity(hostile, { browser: browser2 });
assert.ok(fid2.ssim >= 0.995 && fid2.fontsMatch, 'renders the same in a hostile document');
});

test('forms keep their inline CSS when a control is named style', { timeout: 60_000 }, async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><style>:root { --line: blue }</style>
    <div><form style="border: 5px solid var(--line); border-top: none">
      <input type="radio" name="style" checked><input type="radio" name="style">
    </form></div>
    <form id="single" style="background: lime"><input id="style" type="checkbox" checked></form>`);
  for (const [selector, name] of [['div', 'radio-group'], ['#single', 'single-control']]) {
    const meta = await liftElement(page, selector, { name, outDir: OUT });
    const f = await checkFidelity(meta.dir, { browser });
    assert.ok(f.pass, `${name}: ssim ${f.ssim}, tile ${f.tile}`);
  }
});

test('framework CSS: @property defaults reach the lift, and nested rules are resolved like the rest', { timeout: 60_000 }, async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><style>
@property --b { syntax: "*"; inherits: false; initial-value: solid }
@layer base { @property --s { syntax: "*"; inherits: false; initial-value: 0 6px 12px gray } }
.card { padding: 20px; background: #fff; border: 4px var(--b) red; box-shadow: var(--s); font: 16px Arial;
  .g { display: grid; grid-template-columns: 1fr 1fr; @media (width >= 1600px) { grid-template-columns: 1fr } @media (width >= 100px) { gap: 1vw } }
  .v { width: 20vw; background: #ccc; &:hover { color: red } height: 2rem }
  & .none { color: red } }
</style><div class="card"><div class="g"><i>One</i><i>Two</i></div><p class="v">Three</p></div>`);
  const meta = await liftElement(page, '.card', { name: 'framework', outDir: OUT });
  const css = await readFile(join(meta.dir, 'styles.css'), 'utf8');
  assert.ok(!/1600px|\dvw|\drem/.test(css), css);
  assert.match(css, /width: 256px;[^}]*\}?[^]*height: 32px/);
  assert.match(css, /gap: 12\.8px/);
  const f = await checkFidelity(meta.dir, { browser });
  assert.ok(f.pass, `ssim ${f.ssim}, tile ${f.tile}`);
});

test('a layered !important cannot bring a neighbour back: the copy starts at the top of its box', { timeout: 60_000 }, async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><style>@layer base, utilities; @layer utilities { .flex\\! { display: flex !important } } aside { position: sticky; height: 300px; width: 200px } main { width: 400px }</style>
<div style="display: flex"><aside class="flex!">Menu</aside><main>Article</main></div>`);
  const meta = await liftElement(page, 'main', { name: 'layered', outDir: OUT });
  await page.goto('file://' + join(meta.dir, 'fragment.html'));
  await page.evaluate(() => window.__liftReady.then(() => {}));
  assert.equal(await page.locator('[data-lift-root]').evaluate((m) => m.getBoundingClientRect().y - m.closest('[data-lift-shell]').getBoundingClientRect().y), 0);
});

// One page, one card: each piece is drawn in strong colours, so that the tile check sees it if it is lost.
const REAL = `<!doctype html><html class="dark"><head><link rel="stylesheet" href="http://cdn.test/a.css">
<style>@import url(/base.css) layer(base); @layer base, util; @layer util { .lay { color: green; background: #ccc } }
:root { --a: #f00; --b: #00f; --line: #111 }
@font-face { font-family: T; src: url(/inter.woff2) format("woff2"), url(/gone.ttf) format("truetype") }
@font-face { font-family: T; font-weight: 900; src: url(/gone-900.woff2) }
body { font: 16px T; margin: 0; background: #fff } .card { width: 600px; padding: 10px } .card > * { margin: 4px 0 }
.bg-\\[linear-gradient\\(to_right\\,var\\(--a\\)\\,var\\(--b\\)\\)\\] { background: linear-gradient(to right, var(--a), var(--b)) }
.line { border: 6px solid var(--line); border-bottom: none; & b { padding: var(--pad, 12px); padding-left: 0; background: #fc0; font-weight: 400 } }
.line::before { content: "1rem"; border: 5px solid var(--b); border-top: none }
.clip { width: 60px; height: 40px; background: #00f; clip-path: url(#cp) }
.scroll { height: 40px; overflow: auto; scroll-behavior: smooth } .scroll p { margin: 0 }
.kids > :first-child { font-size: 40px } canvas { padding: 12px; background: #fc0 }
.bar { position: relative; height: 12px } .bar::after { content: ""; position: absolute; inset: 0; background: #00f; transform: scaleX(0); animation: grow .1s forwards } @keyframes grow { to { transform: none } }
[hx-headers] .lay { text-decoration: underline } a[href*="?tab=2"] { background: #f00 } a[href$="#top"] { background: #0f0 } [data-tip]::after { content: attr(title) }
.dark .dark\\:hover\\:bg-x:hover { background: #00f } .dark\\:hover\\:bg-x { padding: 20px; background: #fff }
dialog { border: 0; border-radius: 30px; padding: 30px; font-weight: 400 } dialog h2 { font-weight: 400 } dialog::backdrop { background: #000c } .zoom { zoom: 1.25 } .zoom p { width: 200px; background: #ccc }
</style></head><body hx-headers='{"X-CSRF-Token":"secret-1"}'>
<svg width="0" height="0"><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></svg>
<svg style="display:none"><linearGradient id="off"><stop stop-color="red"/></linearGradient><symbol id="home" viewBox="0 0 20 20"><path fill="url(#g)" d="M0 0h20v20z"/></symbol></svg>
<svg width="0" height="0"><clipPath id="cp"><circle cx="20" cy="20" r="20"/></clipPath></svg>
<div x-data="{ token: 'secret-2' }"><div class="card" data-hx-vals="secret-3" x-init="secret-4">
<p class="bg-[linear-gradient(to_right,var(--a),var(--b))]">Comma</p><p class="line"><b>Nested</b></p><p style="border: 6px solid var(--line); border-top: none">Inline</p>
<svg width="40" height="40"><use href="#home"/></svg><svg width="40" height="40"><path fill="url(#off)" d="M0 0h40v40z"/></svg><svg width="40" height="40" color="#00f"><use href="/icons.svg?v=2#star"/></svg><div class="clip"></div>
<img class="two" src="/one.png" srcset="/one.png 2x" alt=""><img src="/broken.png" style="display: none" alt=""><img alt=""><img id="blob" alt="">
<div class="lay">Layer</div><div class="far">Far</div><div class="scroll">${'<p>row</p>'.repeat(9)}<p>last</p></div>
<div class="kids"><style>.x { color: red }</style><p>One</p><p>Two</p></div><canvas width="40" height="20"></canvas><div class="bar"></div>
<a href="/p?tab=2&token=secret-5">two</a> <a href="/p#top">top</a> <a href="#here">here</a> <abbr data-tip title="Tip">ab</abbr><form action="/f?t=secret-6"></form></div></div>
<button class="dark:hover:bg-x">Hover</button><div class="zoom"><p>Zoomed</p></div><div class="tall" style="height: 9000px">Tall</div><div class="big">Big</div><dialog><h2>Sure?</h2></dialog>
<script>document.querySelector('.scroll').scrollTo({ top: 60, behavior: 'instant' }); document.querySelector('canvas').getContext('2d').fillRect(0, 0, 40, 20);
fetch('/one.png').then((r) => r.blob()).then((b) => { const u = URL.createObjectURL(b); blob.onload = () => { URL.revokeObjectURL(u); document.body.dataset.ready = ''; }; blob.src = u; });</script></body></html>`;

test('what real apps draw with is copied, and what their frameworks hide in attributes is not', { timeout: 90_000 }, async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 2 });
  const files = { '/': ['text/html', REAL], '/one.png': ['image/png', PFP], '/inter.woff2': ['font/woff2', await readFile(FONTS['/text-400.woff2'])],
    '/base.css': ['text/css', '.lay { color: red; background: #ff0 }'], '/a.css': ['text/css', '@import "sub/b.css";'], '/sub/b.css': ['text/css', '.far { background: #0f0 }'],
    '/icons.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"><stop stop-color="lime"/></linearGradient></defs><symbol id="star" viewBox="0 0 20 20"><path fill="currentColor" d="M0 0h10v20H0z"/><path fill="url(#g)" d="M10 0h10v20H10z"/></symbol></svg>'],
    '/big.png': ['image/png', Buffer.concat([PFP, Buffer.alloc(50 * 2 ** 20)])] };
  await ctx.route('**/*', (route) => {
    const [contentType, body] = files[new URL(route.request().url()).pathname] ?? [];
    return body ? route.fulfill({ contentType, body, headers: { 'access-control-allow-origin': '*' } }) : route.fulfill({ status: 404, body: '' });
  });
  const page = await ctx.newPage();
  await page.goto('http://app.test/');
  await page.waitForSelector('[data-ready]');
  const same = async (sel, name, opts) => {
    const meta = await liftElement(page, sel, { name, outDir: OUT, ...opts });
    const f = await checkFidelity(meta.dir, { browser });
    assert.ok(f.pass, `${name}: ssim ${f.ssim}, psnr ${f.psnr}, tile ${f.tile}, ${f.fontsDiff}, ${f.styleDiff}, ${f.blocked} in ${meta.dir}`);
    return meta;
  };
  const meta = await same('.card', 'real');
  const markup = await readFile(join(meta.dir, 'markup.xhtml'), 'utf8'), css = await readFile(join(meta.dir, 'styles.css'), 'utf8');
  assert.doesNotMatch(markup + css, /secret-\d/);
  assert.ok(markup.includes('href="#here"') && markup.includes('href="/p"') && markup.includes('action="/f"'), 'an address keeps its path, a plain #id stays');
  assert.match(css, /content: "1rem"/);
  assert.ok(meta.warnings.some((w) => /left out a font file .*gone\.ttf \(HTTP 404\)/.test(w)), meta.warnings.join(' | '));
  await same('.zoom p', 'zoom');
  await page.hover('button');
  await same('button', 'dark-hover', { keepHover: true });
  await page.evaluate(() => document.querySelector('dialog').showModal());
  await same('dialog', 'dialog');
  await assert.rejects(liftElement(page, '.tall', { name: 'tall', outDir: OUT }), /^Error: lift tall: LIFT_TOO_BIG: the element is 800 x 9000 px/);
  await page.evaluate(() => { document.querySelector('.big').style.background = 'url(/big.png)'; });
  await assert.rejects(liftElement(page, '.big', { name: 'big', outDir: OUT }), /^Error: lift big: NOT_INLINED: http:\/\/app\.test\/big\.png: larger than 50 MB/);
});

test('what XML cannot hold is left out, and what nobody sees is not saved', { timeout: 60_000 }, async (t) => {
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="en" :dir="d"><body @keydown.escape="x"><p :id="s"></p>
<div class="card" style="font: 16px Arial" x-data="{}" x-on:click.prevent="y" @click="z" :class="c" 1a="b">A&#11;B &#1;C
<a class="bad" href="java&#9;script:alert(1)">link</a> <a href="/ok">fine</a>
<svg width="20" height="20" xmlns:xlink="http://www.w3.org/1999/xlink"><defs><circle id="dot" cx="10" cy="10" r="8"/></defs><use xlink:href="#dot"/></svg>
<template><input type="hidden" value="csrf-in-template"><input type="password" value="hunter2"><!-- note --></template></div></body></html>`);
  const meta = await liftElement(page, '.card', { name: 'xml', outDir: OUT });
  assert.ok(meta.warnings.some((w) => /left out control characters in "AB C/.test(w)), meta.warnings.join(' | '));
  const markup = await readFile(join(meta.dir, 'markup.xhtml'), 'utf8');
  assert.doesNotMatch(markup, /@click|@keydown|x-on:|x-data|:class|:id|:dir|1a=|script:|[\u0001\u000b]|csrf-in-template|hunter2|note/);
  assert.ok( markup.includes('xlink:href="#dot"') && markup.includes('href="/ok"'), markup);
  const f = await checkFidelity(meta.dir, { browser });
  assert.ok(f.pass, `ssim ${f.ssim}, tile ${f.tile}, ${f.fontsDiff}`);
});

test('a mounted lift asks no other server for anything, a prerender link included', { timeout: 60_000 }, async (t) => {
  const asked = [];
  const serve = async (handler) => {
    const s = createServer(handler);
    await new Promise((ok) => { s.listen(0, '127.0.0.1', ok); });
    t.after(() => { s.close(); s.closeAllConnections(); });
    return `http://127.0.0.1:${s.address().port}`;
  };
  const other = await serve((req, res) => { asked.push(req.url); res.end('x'); });
  const film = await serve((req, res) => res.writeHead(200, { 'content-type': req.url === '/a.css' ? 'text/css' : 'text/html' }).end(req.url === '/a.css' ? '' : '<!doctype html><div id="host"></div>'));
  const browser = await launchChrome();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(film);
  const markup = `<div xmlns="http://www.w3.org/1999/xhtml" data-lift-shell="x"><link rel="prerender" href="${other}/link"/><iframe src="${other}/frame"></iframe></div>`;
  await page.evaluate(`(${liftMount})(document.querySelector('#host'), ${JSON.stringify({ markup, faces: [] })}, 'a.css')`);
  await page.waitForTimeout(1500);
  assert.deepEqual(asked, []);
});
