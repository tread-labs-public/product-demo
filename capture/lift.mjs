// lift.mjs: copy one element out of a running page into a frozen, self-contained fragment that renders
// the same in another document and exposes named inner parts.
//
//   liftElement(page, selector, { name, outDir, parts, keepHover, shake, strict, redact })
//     writes outDir/<name>/{fragment.html, markup.xhtml, styles.css, fonts.css, parts.json, ref@2x.png}
//     fails (the Error message starts "lift <name>: <CODE>:") on NOT_INLINED, IMAGE_MISSING and LIFT_TOO_BIG
//     parts: { <name>: selector } names the first match (a warning if there are more; strict: PART_AMBIGUOUS);
//     { <name>: { sel, all: true } } records every match as <name>.1 to <name>.n
//     redact(text) runs on every text file before it is written
//   checkFidelity(fragmentDir, { browser }) -> { pass, ssim, psnr, tile, fontsMatch, styleDiff, ... }
// The film mounts markup.xhtml + styles.css + fonts.css with film/template/mount.mjs, the same
// liftMount() that fragment.html runs, so checkFidelity tests the code the film uses.
//
// Fragment layout (inside an open shadow root, so film CSS and fragment CSS never meet):
//   div[data-lift-shell]   all:initial, box size, <html>'s computed inherited props
//     lift-html[data-root] <html>'s class, id, data-* and inline style (theme vars often live there)
//       lift-body          <body>'s
//         ...ancestors     shallow clones, display:contents, siblings kept as inert
//                          display:none clones so :nth-child / ~ / + still match
//           [data-lift-root]  the element; parts carry data-lift-part="<name>"
// Markup is XHTML, not outerHTML: scripts can build trees the HTML parser rewrites
// (<p><div>, nested <a>/<button>); XML round-trips the exact tree.
// The page's environment is baked in: rem/vw/vh -> px, @media resolved at lift time.
//
// Chrome only. checkFidelity needs ffmpeg. Take every ref and check in a browser from launchChrome():
// the renderer rasterizes on the CPU, and GPU raster differs from it on many text pixels.

import { lookup } from 'node:dns/promises';
import { statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { execFile } from 'node:child_process';
import { BlockList } from 'node:net';
import { promisify } from 'node:util';
import { TEXT_LIMIT, TYPED, liftMount } from '../film/template/mount.mjs';
import { startChrome } from './chrome.mjs';
import { TILE_PASS, tileMax } from './tiles.mjs';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const ORIGIN = 'http://lift.localhost'; // resolves without DNS: Chrome asks for the page again when CSS.enable runs
// No visible difference at 100%. Whole-image SSIM averages a local defect away (a 3 px shift of a 25 px
// text patch scores 0.9987), so every 16x16 tile must also stay within TILE_PASS.
const PASS = { ssim: 0.995, psnr: 40, tile: TILE_PASS };
const FILE_LIMIT = 50 * 2 ** 20; // one picture, font or stylesheet, in bytes
// Text that usually means a value did not load: a warning.
const PLACEHOLDER = /\b(NaN|undefined)\b|Invalid Date/;
// Chrome's cssText writes a multi-layer background or mask with its shorter list longhands on the first
// layers only, so later layers re-parse as repeat/auto and tile over the whole box. decl() re-declares these lists after the shorthand.
const LISTS = {
  'background-image': ['background-repeat', 'background-size', 'background-position-x', 'background-position-y', 'background-origin', 'background-clip', 'background-attachment'],
  'mask-image': ['mask-repeat', 'mask-size', 'mask-position', 'mask-origin', 'mask-clip', 'mask-mode', 'mask-composite'],
};

// Inherited props forced onto the parent stand-in (computed = absolute, so forcing
// equals natural inheritance). line-height is left to the cascade: a unitless
// factor would turn into the parent's px and break children with another size.
const INHERIT = ['font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant',
  'font-feature-settings', 'font-variation-settings', 'font-optical-sizing', 'font-kerning', 'color',
  'letter-spacing', 'word-spacing', 'text-transform', 'text-align', 'text-indent', 'text-shadow',
  'text-rendering', '-webkit-font-smoothing', 'white-space', 'word-break', 'overflow-wrap', 'direction',
  'writing-mode', 'visibility', 'color-scheme'];
// The shell carries <html>'s computed context so the html stand-in starts like a root.
const SHELL = ['font-family', 'font-size', 'font-weight', 'color', 'line-height', 'letter-spacing',
  '-webkit-font-smoothing', 'direction'];

// Live page, only while measuring + taking ref@2x.png: transparent, everything else hidden. It also
// neutralizes what the fragment drops: ancestor transforms/opacity/filters (they become display:contents boxes) and the
// element's own transform (recorded in parts.json; the film owns transforms). A hidden clip path would clip everything away.
const CAPTURE_CSS = `
html, body { background: transparent !important; }
body *:not([data-lift-target]):not([data-lift-target] *):not(:is(clipPath, mask, pattern, marker), :is(clipPath, mask, pattern, marker) *) { visibility: hidden !important; }
clipPath, mask, pattern, marker { visibility: visible !important; }
[data-lift-target] { visibility: visible !important; }
[data-lift-chain] { background: transparent !important; box-shadow: none !important; backdrop-filter: none !important;
  opacity: 1 !important; filter: none !important; mix-blend-mode: normal !important; clip-path: none !important; mask: none !important; }
[data-lift-chain], [data-lift-target] { transform: none !important; translate: none !important; rotate: none !important; scale: none !important; }
*, *::before, *::after { caret-color: transparent !important; scrollbar-width: none !important; }
.MuiTouchRipple-ripple { display: none !important; }
[data-lift-chain]::backdrop, [data-lift-target]::backdrop { display: none !important; }
`;

// Opens styles.css. Motion belongs to the film's seek(t), never to CSS. In the first layer: a framework's own layered
// !important (Tailwind 4) beats one outside a layer, and only an earlier layer beats that.
const FREEZE_CSS = `/* lift: frozen */
@layer lift-frozen {
[data-lift-shell], [data-lift-shell] *, [data-lift-shell] *::before, [data-lift-shell] *::after {
  animation: none !important; transition: none !important; caret-color: transparent !important; scrollbar-width: none !important; scroll-behavior: auto !important;
}
lift-html, lift-body, [data-lift-anc] { display: contents !important; }
[data-lift-inert] { display: none !important; }
}`;

// The film's mount function, embedded in every fragment.html.
const MOUNT = liftMount.toString();

// shake: false keeps every live rule (the test's control: shaken and unshaken must render the same).
export async function liftElement(page, selector, { name, outDir, parts = {}, keepHover = false, shake = true, strict = false, redact = (text) => text } = {}) {
  if (!/^[\w-]+$/.test(name || '') || !outDir) throw new Error('lift: name ([A-Za-z0-9_-]) and outDir are required');
  const fail = (why) => { throw new Error(`lift ${name}: ${why}`); };
  const dpr = await page.evaluate(() => devicePixelRatio);
  if (dpr !== 2) fail(`page DPR is ${dpr}; create the context with deviceScaleFactor: 2`);
  const viewport = page.viewportSize();
  if (!viewport) fail('context has no fixed viewport');
  const target = page.locator(selector).first();
  if (!(await target.count())) fail(`target missing: ${selector}`);
  await target.scrollIntoViewIfNeeded();
  // Spellcheck squiggles are not part of the page's design.
  await page.evaluate(() => document.querySelectorAll('textarea, input').forEach((el) => { el.spellcheck = false; }));
  if (!keepHover) {
    // Park the mouse and blur: no hover or focus state leaks into the lift.
    // keepHover keeps a hover-opened portal open; states then become data-lift-state.
    await page.mouse.move(viewport.width - 2, viewport.height - 2);
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.waitForTimeout(250);
  }

  const dir = join(outDir, name);
  await mkdir(dir, { recursive: true });
  const ref = join(dir, 'ref@2x.png');
  const args = { name, parts, strict, captureCss: CAPTURE_CSS, inherit: INHERIT, shellProps: SHELL, placeholder: PLACEHOLDER.source, typed: TYPED.source };
  try {
    let snap;
    for (let attempt = 1; ; attempt += 1) {
      const prep = await target.evaluate(prepare, args);
      if (prep.error) fail(prep.error);
      // The capture style can move things under a still pointer; Chrome re-resolves
      // :hover on a later frame. Record states (and clone) only after that.
      await page.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50))); }));
      snap = await target.evaluate(snapshot, args);
      if (snap.error) fail(snap.error);
      await target.screenshot({ path: ref, omitBackground: true, animations: 'disabled', caret: 'hide', scale: 'device' });
      if ((await target.evaluate((el) => window.__liftFp(el))) === snap.fingerprint) break;
      if (attempt === 3) fail(`element kept changing during capture (a live feed or a script animation): ${await target.evaluate(moving)}. Lift a still state`);
    }
    const fonts = await platformFonts(page, 'data-lift-target').catch((e) => {
      if (/Could not find node/.test(e.message)) fail('element kept changing during capture (a live feed or a script animation): lift a still state');
      throw e;
    });
    const local = Object.keys(fonts).filter((k) => k.endsWith(' (local)')).map((k) => k.slice(0, -8));
    if (local.length) snap.warn.push(`uses ${local.join(', ')} from this machine: render the film here too, or load the font as a web font`);
    const buildArgs = { freezeCss: FREEZE_CSS, lists: LISTS, shake, limit: FILE_LIMIT };
    // A file the page may show but not read (another origin without CORS): fetch it from Node and build again. A
    // stylesheet can name more such files, so go on while there are new ones. The last round fails on what is missing.
    const given = {}, asked = new Set();
    let built;
    for (let round = 1; ; round += 1) {
      built = await page.evaluate(build, { ...buildArgs, given, last: round > 5 });
      if (!built.missing) break;
      const fresh = built.missing.filter((u) => !asked.has(u));
      if (!fresh.length) round = 5;
      fresh.forEach((u) => asked.add(u));
      Object.assign(given, await fetchOutside(fresh, page.url()).catch((e) => fail(e.message)));
    }
    if (built.error) fail(built.error);

    for (const p of Object.values(snap.parts)) p.text = redact(p.text).slice(0, TEXT_LIMIT); // cut first, a secret's start would stay

    const { rect } = snap;
    // Same rounding as Playwright's element screenshot (enclosingIntRect); the
    // fragment re-creates the sub-pixel offset so text rasterizes at the same phase.
    const x0 = Math.floor(rect.x + 1e-3);
    const y0 = Math.floor(rect.y + 1e-3);
    const clip = { x: x0, y: y0, w: Math.ceil(rect.x + rect.w - 1e-3) - x0, h: Math.ceil(rect.y + rect.h - 1e-3) - y0 };
    const offset = { x: rect.x - x0, y: rect.y - y0 };
    const meta = {
      name, selector, url: snap.env.url, liftedAt: new Date().toISOString(),
      size: { w: rect.w, h: rect.h }, rect, offset, clip, refPx: [clip.w * dpr, clip.h * dpr], minTextPx: snap.text.minTextPx, raster: snap.text.raster,
      viewport, dpr, ...snap.env.media,
      root: { ...snap.before.root, overrides: snap.overrides },
      parts: snap.parts,
      inherited: snap.before.inherited,
      rootStyle: snap.before.rootStyle,
      fonts,
      faces: built.faces,
      css: built.stats,
      htmlRoundTrip: built.htmlRoundTrip,
      warnings: [...snap.warn, ...built.warn],
    };
    const write = (file, text) => writeFile(join(dir, file), redact(text));
    await write('markup.xhtml', built.markup);
    await write('styles.css', built.css);
    await write('fonts.css', built.fonts);
    await write('fragment.html', fragmentHtml({ name, markup: built.markup, faces: built.faces, offset }));
    await write('parts.json', `${JSON.stringify(meta, null, 1)}\n`);
    return { dir, ...meta };
  } finally {
    await page.evaluate(() => {
      document.getElementById('lift-capture')?.remove();
      document.querySelectorAll('[data-lift-target],[data-lift-chain]').forEach((e) => {
        e.removeAttribute('data-lift-target');
        e.removeAttribute('data-lift-chain');
      });
      delete window.__lift;
    }).catch(() => {});
  }
}

// In the page: the first element of `root` that changes within half a second, as its opening tag.
async function moving(root) {
  const tag = (el) => `<${[el.localName, ...[...el.attributes].map((a) => `${a.name}="${a.value}"`)].join(' ')}`;
  const drawn = (el) => { try { return el.toDataURL?.(); } catch (e) { return ''; } }; // a canvas with another site's picture in it
  const own = (el) => [tag(el), el.isConnected, el.value, drawn(el), ...[...el.childNodes].map((n) => n.nodeValue ?? n.nodeName)].join();
  const all = [root, ...root.querySelectorAll('*')], was = all.map(own);
  await new Promise((r) => { setTimeout(r, 500); });
  const el = all.find((e, i) => own(e) !== was[i]);
  return el ? `${tag(el).slice(0, 120)}> moves` : 'something in it moves now and then';
}

// Linux Chrome draws text with coloured edges on some layers and grey ones on others, so a true copy could fail its check.
export const launchChrome = () => startChrome({ args: ['--disable-gpu-rasterization', '--disable-lcd-text'] });

// What comes back is handed to the page, which may be hostile: no login cookies go out, and only pictures, fonts and
// styles come in. A page on the internet gets nothing from this machine or its network. A page that is itself on them
// can still read a picture, font or style there that the browser would keep from it.
const PICTURE_FONT_STYLE = /^(image\/|font\/|application\/(x-)?font|application\/vnd\.ms-fontobject|text\/css)/i;
const PRIVATE = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16]]) PRIVATE.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [['::', 127], ['fc00::', 7], ['fe80::', 10]]) PRIVATE.addSubnet(net, bits, 'ipv6');
async function isPrivate(url) {
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  if (/(^|\.)localhost\.?$/.test(host)) return true;
  const found = await lookup(host, { all: true }).catch(() => []);
  return found.some(({ address, family }) => PRIVATE.check(address, `ipv${family}`));
}
export async function fetchOutside(urls, pageUrl, limit = FILE_LIMIT) {
  const given = {}, local = await isPrivate(pageUrl);
  // Each redirect is checked too. ponytail: the name is looked up again to connect, so a DNS server that changes its
  // answer in between gets past this; connect to the checked address if that matters.
  const get = async (u, hops = 5) => {
    if (!URL.canParse(u) || (!local && await isPrivate(u))) return null;
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(15_000) }).catch(() => null);
    const to = res && res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!to) return res;
    await res.body?.cancel();
    return hops && URL.canParse(to, u) ? get(new URL(to, u).href, hops - 1) : null;
  };
  await Promise.all(urls.map(async (u) => {
    const res = await get(u), type = res?.headers.get('content-type') ?? '';
    if (!res?.ok || !PICTURE_FONT_STYLE.test(type)) { await res?.body?.cancel(); return; }
    const pieces = [];
    let size = 0;
    try {
      for await (const piece of res.body ?? []) {
        size += piece.length;
        if (size > limit) break; // leaving the loop closes the connection
        pieces.push(piece);
      }
    } catch { return; } // cut off or too slow: the same as no answer
    if (size > limit) throw new Error(`NOT_INLINED: ${u.split(/[?#]/)[0]}: larger than ${limit / 2 ** 20} MB`);
    given[u] = `data:${type};base64,${Buffer.concat(pieces).toString('base64')}`;
  }));
  return given;
}

export async function checkFidelity(fragmentDir, { browser } = {}) {
  const meta = JSON.parse(await readFile(join(fragmentDir, 'parts.json'), 'utf8'));
  const b = browser || (await launchChrome());
  // Same viewport as the app, not the element: viewport units and breakpoints
  // resolve against it. Same DPR / color scheme / motion preference as the lift.
  const ctx = await b.newContext({ viewport: meta.viewport, deviceScaleFactor: meta.dpr, colorScheme: meta.colorScheme, reducedMotion: meta.reducedMotion });
  const blocked = [];
  // Serve the folder on a fake origin (no file:// quirks) and block everything else:
  // a fragment that still needs the network is not self-contained.
  // Only a regular file inside the folder: a missing file, a directory or ../ is blocked.
  const root = resolve(fragmentDir);
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    let p = '';
    try { p = resolve(root, `.${decodeURIComponent(u.pathname)}`); } catch { /* a malformed %-escape: blocked */ }
    if (u.origin === ORIGIN && p.startsWith(root + sep) && statSync(p, { throwIfNoEntry: false })?.isFile()) return route.fulfill({ path: p });
    blocked.push(u.href);
    return route.abort();
  });
  try {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`${ORIGIN}/fragment.html`);
    await page.evaluate(() => window.__liftReady);
    const check = join(fragmentDir, 'check@2x.png');
    const diff = join(fragmentDir, 'diff@2x.png');
    const root = page.locator('[data-lift-root]');
    await root.screenshot({ path: check, omitBackground: true, animations: 'disabled', caret: 'hide', scale: 'device' });
    const fonts = await platformFonts(page, 'data-lift-root');
    const style = await root.evaluate((el, props) => {
      const cs = getComputedStyle(el);
      return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
    }, Object.keys(meta.rootStyle));
    const styleDiff = Object.keys(style).filter((p) => style[p] !== meta.rootStyle[p] && !meta.root.overrides.includes(p))
      .map((p) => `${p}: ${meta.rootStyle[p]} -> ${style[p]}`);
    const m = await compare(join(fragmentDir, 'ref@2x.png'), check, diff);
    const tile = await tileMax(join(fragmentDir, 'ref@2x.png'), check);
    const fontsMatch = JSON.stringify(sortKeys(fonts)) === JSON.stringify(sortKeys(meta.fonts));
    const pass = m.size.match && m.ssim >= PASS.ssim && m.psnr >= PASS.psnr && tile <= PASS.tile && fontsMatch
      && !styleDiff.length && !blocked.length && !errors.length;
    return { pass, ...m, tile, fontsMatch, fontsDiff: fontsDiff(meta.fonts, fonts), fonts, styleDiff, blocked, errors, check, diff };
  } finally {
    await ctx.close();
    if (!browser) await b.close();
  }
}

// ffmpeg ssim + psnr. Both PNGs carry alpha, so each is flattened over the same
// mid grey first (an alpha difference then shows up as a colour difference).
async function compare(ref, shot, diff) {
  const [a, c] = await Promise.all([ref, shot].map(pngSize));
  const w = Math.max(a.w, c.w);
  const h = Math.max(a.h, c.h);
  const amp = "lutrgb=r='min(val*4,255)':g='min(val*4,255)':b='min(val*4,255)'";
  const fc = [
    `color=c=0x808080:s=${w}x${h},split=2[g0][g1]`,
    '[g0][0:v]overlay=shortest=1:format=auto,format=rgb24,split=3[a0][a1][a2]',
    '[g1][1:v]overlay=shortest=1:format=auto,format=rgb24,split=3[b0][b1][b2]',
    '[b0][a0]ssim[s]',
    '[b1][a1]psnr[p]',
    `[b2][a2]blend=all_mode=difference,format=rgb24,${amp}[d]`,
  ].join(';');
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', ref, '-i', shot, '-filter_complex', fc,
    '-map', '[s]', '-map', '[p]', '-f', 'null', '-', '-map', '[d]', '-frames:v', '1', '-update', '1', '-y', diff]);
  const ssim = /SSIM .*All:(-?[\d.]+)/.exec(stderr);
  const psnr = /PSNR .*average:(inf|-?[\d.]+)/.exec(stderr);
  if (!ssim || !psnr) throw new Error(`checkFidelity: could not parse ffmpeg output:\n${stderr.slice(-800)}`);
  return {
    ssim: Number(ssim[1]),
    psnr: psnr[1] === 'inf' ? Infinity : Number(psnr[1]),
    size: { ref: a, check: c, match: a.w === c.w && a.h === c.h },
  };
}

async function pngSize(file) {
  const buf = await readFile(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
// What fontsMatch false means, by name: each font that drew another number of glyphs in the lift than in the app (a
// font the lift fell back to has none in the app), as "Inter: 42 glyphs in the app, 0 in the lift".
export const fontsDiff = (app = {}, lift = {}) => [...new Set([...Object.keys(app), ...Object.keys(lift)])].sort()
  .filter((k) => (app[k] ?? 0) !== (lift[k] ?? 0)).map((k) => `${k}: ${app[k] ?? 0} glyphs in the app, ${lift[k] ?? 0} in the lift`);

// Which font files actually drew the subtree's glyphs (CDP). document.fonts.check()
// cannot tell: it returns true for a family that is not installed at all.
// Each text is asked about as itself, so each glyph counts once: a text node (a form control keeps its text in a
// user-agent shadow root), or the pseudo-element that generates it (::before, ::marker). Asked about an element,
// Chrome answers for its layout box and the boxes one level down, and skips a text an anonymous box wraps down
// there. Whether one does depends on the page's past, not on what is drawn: text swapped in for a block (a loading
// skeleton) stays inside an anonymous block, which a freshly parsed lift never has.
// ::first-letter has no node to ask, so its letters count on neither side; the pixel gates still see them.
async function platformFonts(page, attr) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable', { includeWhitespace: 'all' }); // the space between two inline elements is a glyph too
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const ids = [];
    (function visit(n, inside) {
      const at = n.attributes || [];
      const hit = inside || (n.nodeType === 1 && at.some((v, i) => i % 2 === 0 && v === attr));
      if (hit && (n.nodeType === 3 || n.pseudoType)) ids.push(n.nodeId);
      for (const k of [...(n.children || []), ...(n.shadowRoots || []), ...(n.pseudoElements || [])]) visit(k, hit);
    }(root, false));
    const out = {};
    for (const nodeId of ids) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      for (const f of fonts) {
        const k = f.isCustomFont ? f.familyName : `${f.familyName} (local)`;
        out[k] = (out[k] || 0) + f.glyphCount;
      }
    }
    return out;
  } finally {
    await cdp.detach().catch(() => {});
  }
}

function fragmentHtml({ name, markup, faces, offset }) {
  const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c'); // no "</script" or "<!--" can survive
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>lift ${name}</title>
<link rel="stylesheet" href="fonts.css">
<style>html, body { margin: 0; background: transparent; }</style>
</head><body>
<div data-lift-host="${name}" style="position: absolute; left: ${offset.x}px; top: ${offset.y}px"></div>
<script>
${MOUNT}
window.__liftReady = liftMount(document.querySelector('[data-lift-host]'), ${js({ markup, faces })}, 'styles.css');
</script>
</body></html>
`;
}

// ---------------------------------------------------------------- in-page (serialized by Playwright)

// Capture state on: read the element's real context first, then hide everything
// else, neutralize the chain and finish animations (Playwright does the same for the ref).
function prepare(root, o) {
  // A retry must not read the previous attempt's capture state (hidden ancestors).
  document.getElementById('lift-capture')?.remove();
  document.querySelectorAll('[data-lift-target],[data-lift-chain]').forEach((e) => { e.removeAttribute('data-lift-target'); e.removeAttribute('data-lift-chain'); });
  if (root === document.documentElement || root === document.body) return { error: 'lift a descendant of <body>' };
  if (root instanceof SVGElement && root.localName !== 'svg') return { error: 'target is inside an <svg>; lift the <svg> or an HTML element' };
  const warn = [];
  const pick = (el, props) => {
    const cs = getComputedStyle(el);
    return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
  };
  // Control characters XML cannot hold draw as boxes. They go from the page too, so that both pictures match.
  const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const clean = texts.currentNode.data.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '');
    if (clean === texts.currentNode.data) continue;
    texts.currentNode.data = clean;
    warn.push(`left out control characters in "${clean.trim().slice(0, 30)}"`);
  }
  const cs0 = getComputedStyle(root);
  window.__liftBefore = {
    root: { tag: root.localName, display: cs0.display, position: cs0.position, transform: cs0.transform, transformOrigin: cs0.transformOrigin },
    inherited: { html: pick(document.documentElement, o.shellProps), parent: pick(root.parentElement, o.inherit), parentLineHeight: getComputedStyle(root.parentElement).lineHeight },
    rootStyle: pick(root, [...o.inherit, 'line-height']),
  };
  root.setAttribute('data-lift-target', '');
  for (let a = root.parentElement; a; a = a.parentElement) a.setAttribute('data-lift-chain', '');
  const capture = document.createElement('style');
  capture.id = 'lift-capture';
  capture.textContent = o.captureCss;
  document.documentElement.append(capture);

  // Forward-filled end states are baked inline: the fragment kills every
  // animation and would otherwise show the base style (opacity:0 under a fade-in).
  const kebab = (p) => (p.startsWith('--') ? p : p.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`));
  const baked = new Map();
  const bakedPseudo = []; // [element, ::before or ::after, { property: value }]
  const seen = new WeakSet();
  window.__liftBaked = baked;
  window.__liftBakedPseudo = bakedPseudo;
  window.__liftWarn = warn;
  // snapshot() runs it again: a live page can start one (a new row's flash) in between.
  window.__liftBake = (el) => {
    for (const an of el.getAnimations({ subtree: true })) {
      if (seen.has(an)) continue;
      seen.add(an);
      const fx = an.effect;
      try {
        if (!fx || fx.getComputedTiming().iterations === Infinity) continue; // frozen at base style, same as Playwright's cancel
        an.finish();
      } catch (e) { continue; }
      if (!/forwards|both/.test(fx.getTiming().fill)) continue;
      const props = new Set(fx.getKeyframes().flatMap(Object.keys).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)));
      const cs = getComputedStyle(fx.target, fx.pseudoElement);
      const end = Object.fromEntries([...props].map((p) => [kebab(p), cs.getPropertyValue(kebab(p))]));
      if (/^::(before|after)$/.test(fx.pseudoElement)) bakedPseudo.push([fx.target, fx.pseudoElement, end]);
      else if (fx.pseudoElement) warn.push(`forward-filled animation on ${fx.pseudoElement} of <${fx.target.localName}> is not baked`);
      else baked.set(fx.target, { ...baked.get(fx.target), ...end });
    }
  };
  window.__liftBake(root);
  return {};
}

// Sync: measure and clone. Nothing awaits, so the clone, the measurements and
// the fingerprint describe one DOM moment, the one the screenshot then shows.
function snapshot(root, o) {
  window.__liftBake(root);
  const before = window.__liftBefore;
  const baked = window.__liftBaked;
  const warn = [...window.__liftWarn];
  const pick = (el, props, pseudo) => {
    const cs = getComputedStyle(el, pseudo);
    return Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
  };
  const cs0 = getComputedStyle(root);
  const chain = []; // [html, body, ...ancestors]
  for (let a = root.parentElement; a; a = a.parentElement) chain.unshift(a);
  const r = root.getBoundingClientRect();
  if (r.width < 0.5 || r.height < 0.5) return { error: `zero-size target (${r.width} x ${r.height})` };
  // Past 16384 device px Chrome's screenshot starts again from the top; past 2^26 in all, the pictures no longer fit in one buffer.
  if (Math.max(r.width, r.height) > 8190 || r.width * r.height > 2 ** 24) {
    return { error: `LIFT_TOO_BIG: the element is ${Math.round(r.width)} x ${Math.round(r.height)} px. A side may be 8190 at most, and the whole about 16 million square px. Lift a smaller part` };
  }
  const r3 = (n) => Math.round(n * 1000) / 1000;
  const L = [root, ...root.querySelectorAll('*')];

  // Smallest rendered text size (CSS px, null if no text) and whether a bitmap draws inside: legibility
  // is minTextPx x the film's zoom, and a bitmap softens when a film zooms past its lifted density.
  const textOf = (top) => {
    let minTextPx = null;
    let raster = false;
    for (const e of [top, ...top.querySelectorAll('*')]) {
      const cs = getComputedStyle(e);
      if (/^(img|canvas|video)$/.test(e.localName) || (e.localName === 'image' && e instanceof SVGElement) || /url\(/.test(cs.backgroundImage)) raster = true;
      const text = [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) || (/^(input|textarea)$/.test(e.localName) && e.value);
      if (text && e.getClientRects().length) minTextPx = Math.min(minTextPx ?? Infinity, parseFloat(cs.fontSize));
    }
    return { minTextPx, raster };
  };
  // textContent, with what each field holds in its place.
  const typed = new RegExp(o.typed);
  const says = (n) => {
    if (n.nodeType === 3) return n.data;
    if (/^(input|textarea)$/.test(n.localName)) return typed.test(n.type) ? ` ${n.value} ` : '';
    return [...n.childNodes].map(says).join('');
  };
  const parts = {};
  const partAt = new Map();
  for (const [pname, want] of Object.entries(o.parts)) {
    const { sel, all: every = false } = typeof want === 'string' ? { sel: want } : want;
    const found = sel === ':scope' ? [root] : [...root.querySelectorAll(sel)];
    if (!found.length) return { error: `part "${pname}" matched nothing: ${sel}` };
    if (found.length > 1 && !every) {
      const why = `part "${pname}" matched ${found.length} elements`;
      if (o.strict) return { error: `PART_AMBIGUOUS: ${why}: name one, or record each as ${pname}.1 to ${pname}.${found.length} (all: true)` };
      warn.push(`${why}; using the first`);
    }
    for (const [nm, el] of every ? found.map((e, k) => [`${pname}.${k + 1}`, e]) : [[pname, found[0]]]) {
      const b = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      parts[nm] = {
        selector: sel,
        tag: el.localName,
        box: { x: r3(b.left - r.left), y: r3(b.top - r.top), w: r3(b.width), h: r3(b.height) },
        transformOrigin: cs.transformOrigin,
        transformBox: cs.transformBox,
        transform: cs.transform,
        text: says(el).trim().replace(/\s+/g, ' '),
        font: pick(el, ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'color', 'font-variant-numeric']),
        ...textOf(el),
      };
      const i = L.indexOf(el);
      partAt.set(i, [...(partAt.get(i) || []), nm]);
    }
  }

  for (const a of chain.slice(2)) {
    const cs = getComputedStyle(a);
    const label = `<${a.localName}${a.id ? `#${a.id}` : ''} class="${(a.getAttribute('class') || '').slice(0, 60)}">`;
    if (cs.containerType !== 'normal') warn.push(`ancestor ${label} is a size container; @container rules lose it in the fragment`);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') {
      const b = a.getBoundingClientRect();
      const x0 = b.left + a.clientLeft;
      const y0 = b.top + a.clientTop;
      if (r.left < x0 - 0.5 || r.top < y0 - 0.5 || r.right > x0 + a.clientWidth + 0.5 || r.bottom > y0 + a.clientHeight + 0.5) {
        warn.push(`clipped by ancestor ${label}: the ref misses what the fragment shows`);
      }
    }
  }
  if (L.some((e) => e.shadowRoot)) warn.push('subtree has shadow roots; their content is not lifted');
  if (root.querySelector('iframe')) warn.push('subtree has iframes; their content is not lifted');
  if (L.slice(1).some((e) => getComputedStyle(e).position === 'fixed')) warn.push('position:fixed inside the element; it re-anchors to any transformed film ancestor');
  // What the film would show (innerText: rendered text only, so a hidden node does not count).
  const shown = root.innerText ?? root.textContent;
  const ph = new RegExp(o.placeholder).exec(shown);
  if (ph) warn.push(`shows "${ph[0]}" in "${shown.slice(Math.max(0, ph.index - 30), ph.index + 30).replace(/\s+/g, ' ')}": did a value not load?`);

  // ---- clone
  // Handlers, script links (a browser skips tabs and line ends in "java\tscript:"), product-demo's own marks, and names XML
  // cannot hold, such as "@click" and ":class".
  const HTML = 'http://www.w3.org/1999/xhtml';
  const XLINK = 'http://www.w3.org/1999/xlink';
  const unsafe = (at) => /^on/i.test(at.name) || /^[\0- ]*javascript:/i.test(at.value.replace(/[\t\n\r]/g, '')) || at.name.startsWith('data-lift-')
    || !(at.namespaceURI ? /^[a-z_][\w.:-]*$/i : /^(xml:)?[a-z_][\w.-]*$/i).test(at.name);
  // What a copy keeps. Frameworks put tokens and code in attributes (hx-headers, x-data), so an HTML element keeps only
  // what Chrome draws from, and the elements around the lift less still. CSS that selects on any other attribute
  // still matches: build() turns [name=...] into a mark, read from the live element's own attributes.
  const AROUND = /^(class|id|dir|lang|xml:lang|data-(?!(hx|sse|ws)-).+|type|open|checked|selected|disabled|readonly|required|multiple|contenteditable)$/;
  const DRAWN = /^(style|href|src|alt|title|role|aria-.+|hidden|popover|value|placeholder|label|wrap|rows|cols|size|width|height|min|max|step|low|high|optimum|spellcheck|poster|controls|start|reversed|colspan|rowspan|span|align|valign|bgcolor|background|border|bordercolor|cellpadding|cellspacing|frame|rules|nowrap|hspace|vspace|color|face|noshade|compact|clear|action|formaction|ping|cite)$/;
  const PAYLOAD = /^(_|nonce|(hx|sse|ws|x|v|ng|phx|up|wire|js|data-(hx|sse|ws))[-:].*)$/;
  const cut = (url) => (/^#[\w:.-]*$/.test(url) ? url : url.replace(/[?#][^]*$/, '')); // a query or a hash can hold a token
  const clean = (c, around) => {
    const html = c.namespaceURI === HTML;
    for (const at of [...c.attributes]) {
      const name = at.name.toLowerCase();
      const keep = around ? AROUND.test(name) || (around === 'above' && (name === 'style' || (name === 'href' && c.localName === 'a')))
        : html ? AROUND.test(name) || DRAWN.test(name) : !PAYLOAD.test(name);
      if (name === 'href' && keep && unsafe(at)) c.setAttribute('href', 'about:invalid'); // still drawn as a link
      else if (!keep || unsafe(at)) c.removeAttributeNode(at);
      else if (/^(xlink:)?href$|^(action|formaction|ping|cite)$/.test(name) && (html || c.localName === 'a')) at.value = cut(at.value);
    }
  };
  // A control named "style" hides its form's native style getter, including on a detached clone.
  const inlineStyle = (el) => el instanceof HTMLFormElement ? Reflect.get(HTMLElement.prototype, 'style', el) : el.style;
  const clone = root.cloneNode(true);
  const raw = root.cloneNode(true); // keeps every attribute, for the CSS to be matched against; never written
  clone.querySelectorAll('template').forEach((t) => t.content.replaceChildren()); // never drawn, and the masking below does not reach inside
  const C = [clone, ...clone.querySelectorAll('*')];
  const R = [raw, ...raw.querySelectorAll('*')];
  const urls = [];
  const sprites = []; // <use> of a symbol in another file
  const refs = []; // ids the drawing takes from elsewhere in the page
  const families = new Set();
  const styles = new Set(['normal']);
  const chars = new Set();
  const faces = new Set();
  const noteText = (el, text, pseudo) => {
    if (!text || !text.trim()) return;
    const cs = getComputedStyle(el, pseudo);
    const stack = cs.fontFamily.split(',').map((f) => f.trim());
    stack.forEach((f) => families.add(f.replace(/^["']|["']$/g, '').toLowerCase()));
    const fs = cs.fontStyle.split(' ')[0];
    styles.add(fs);
    faces.add(`${fs} ${cs.fontWeight} 16px ${stack[0]}`);
    for (const ch of text) chars.add(ch.codePointAt(0));
  };
  // The ids an element draws with: <use href="#a">, fill="url(#b)", and clip-path: url(#c) in any stylesheet.
  const PAINT = ['clip-path', 'filter', 'mask-image', 'fill', 'stroke', 'marker-start', 'marker-mid', 'marker-end'];
  const refsOf = (el) => {
    const cs = getComputedStyle(el);
    const own = el instanceof SVGElement && el.localName !== 'a' ? el.getAttribute('href') ?? el.getAttributeNS(XLINK, 'href') : null;
    return [...(own?.startsWith('#') ? [own.slice(1)] : []),
      ...PAINT.flatMap((p) => [...cs.getPropertyValue(p).matchAll(/url\("#([^"]+)"\)/g)].map((m) => m[1]))];
  };
  const stateOf = (el) => ['hover', 'active', 'focus-visible', 'focus-within', 'focus', 'user-invalid', 'user-valid'].filter((x) => el.matches(`:${x}`)).join(' ');
  for (let i = 0; i < L.length; i += 1) {
    const l = L[i];
    const c = C[i];
    clean(c);
    refs.push(...refsOf(l));
    const st = stateOf(l); // CSS :hover & co are rewritten to match this attribute
    if (st) c.setAttribute('data-lift-state', st);
    if (partAt.has(i)) c.setAttribute('data-lift-part', partAt.get(i).join(' '));
    if (baked.has(l)) Object.entries(baked.get(l)).forEach(([p, v]) => inlineStyle(c).setProperty(p, v));
    if (l.scrollTop || l.scrollLeft) c.setAttribute('data-lift-scroll', `${l.scrollLeft},${l.scrollTop}`);
    noteText(l, [...l.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(''));
    for (const p of ['::before', '::after']) {
      const ct = getComputedStyle(l, p).content;
      if (ct && ct !== 'none' && ct !== 'normal') noteText(l, ct.replace(/^["']|["']$/g, ''), p);
    }
    const tag = l.localName;
    if (tag === 'input') {
      if (/^(checkbox|radio)$/.test(l.type)) c.toggleAttribute('checked', l.checked);
      else if (l.type === 'hidden') c.removeAttribute('value'); // often a CSRF token
      else if (l.type !== 'file') c.setAttribute('value', l.type === 'password' ? 'x'.repeat(l.value.length) : l.value);
      noteText(l, l.value || l.placeholder);
    } else if (tag === 'textarea') {
      c.textContent = l.value;
      noteText(l, l.value || l.placeholder);
    } else if (tag === 'select') {
      [...c.options].forEach((op, k) => op.toggleAttribute('selected', Boolean(l.options[k]?.selected)));
    } else if (tag === 'canvas') {
      try {
        const url = l.toDataURL('image/png');
        const blank = Object.assign(document.createElement('canvas'), { width: l.width, height: l.height }).toDataURL('image/png');
        if (url === blank) warn.push(`canvas #${i} is blank (WebGL without preserveDrawingBuffer, or not drawn yet)`);
        // Keep the <canvas> (type selectors still match); its bitmap becomes its background.
        c.style.setProperty('background', `url("${url}") 0 0 / 100% 100% no-repeat content-box border-box ${getComputedStyle(l).backgroundColor}`, 'important');
      } catch (e) { warn.push(`canvas #${i} not readable (${e.name})`); }
    } else if (tag === 'video') {
      try {
        const cv = Object.assign(document.createElement('canvas'), { width: l.videoWidth, height: l.videoHeight });
        cv.getContext('2d').drawImage(l, 0, 0);
        c.setAttribute('poster', cv.toDataURL('image/png'));
      } catch (e) { warn.push(`video #${i} frame not readable (${e.name})`); }
      ['src', 'autoplay'].forEach((a) => c.removeAttribute(a));
      c.querySelectorAll('source').forEach((s) => s.remove());
    } else if (tag === 'img') {
      const u = l.currentSrc || l.src;
      // An image nobody sees, such as an avatar hidden because it failed to load, is neither copied nor missed.
      const gone = !l.getClientRects().length, empty = !u && !l.alt;
      if (!gone && !empty && l.complete && !l.naturalWidth) return { error: `IMAGE_MISSING: ${u ? `${u.split(/[?#]/)[0]} did not load` : `an <img> has no src${l.alt ? ` (alt "${l.alt.slice(0, 40)}")` : ''}`}` };
      if (gone) {
        c.removeAttribute('src');
        c.setAttribute('data-lift-inert', '');
      } else if (empty) { // the film wants every <img> to decode, so a clear dot stands in, at the size the page gave it
        c.setAttribute('src', 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
        for (const p of ['width', 'height']) c.style.setProperty(p, getComputedStyle(l).getPropertyValue(p));
      } else urls.push({ el: c, attr: 'src', url: u, img: l });
      if (c.parentElement?.localName === 'picture') c.parentElement.querySelectorAll('source').forEach((s) => s.remove());
    } else if (tag === 'image' && l instanceof SVGElement) {
      const u = l.href?.baseVal;
      if (u && !u.startsWith('data:')) urls.push({ el: c, attr: 'href', url: new URL(u, document.baseURI).href });
      c.removeAttribute('xlink:href');
    } else if (tag === 'iframe') {
      c.removeAttribute('src');
    } else if (tag === 'use' && l instanceof SVGElement) {
      const u = URL.canParse(l.href.baseVal, document.baseURI) ? new URL(l.href.baseVal, document.baseURI) : null;
      if (u?.hash && u.href.split('#')[0] !== document.baseURI.split('#')[0]) sprites.push({ el: c, url: u.href.split('#')[0], id: u.hash.slice(1) });
    }
  }
  // Ripples and comments go. Scripts and styles (their rules are already in styles.css, in document order) leave an
  // empty element behind: :first-child and :nth-child count it.
  const blank = (n) => {
    const c = n.cloneNode(false);
    clean(c, 'beside');
    if (c.localName === 'script') c.setAttribute('type', 'text/x-lift-inert');
    c.setAttribute('data-lift-inert', '');
    return c;
  };
  clone.querySelectorAll('.MuiTouchRipple-ripple').forEach((n) => n.remove());
  clone.querySelectorAll('script, noscript, style, link').forEach((n) => n.replaceWith(blank(n)));
  const tw = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
  const comments = [];
  while (tw.nextNode()) comments.push(tw.currentNode);
  comments.forEach((n) => n.remove());

  // The root sits at (0,0) of the shell with its measured border box.
  const zoom = root.currentCSSZoom ?? 1;
  const imp = (p, v) => inlineStyle(clone).setProperty(p, v, 'important');
  [['margin', '0'], ['transform', 'none'], ['translate', 'none'], ['rotate', 'none'], ['scale', 'none'], ['float', 'none'],
    ['top', 'auto'], ['right', 'auto'], ['bottom', 'auto'], ['left', 'auto'], ['box-sizing', 'border-box'],
    ['width', `${r.width / zoom}px`], ['height', `${r.height / zoom}px`], ['min-width', '0'], ['min-height', '0'],
    ['max-width', 'none'], ['max-height', 'none']].forEach(([p, v]) => imp(p, v));
  // A fixed size can make %-height children of an auto-height root grow; the fidelity check shows it.
  if (/^(absolute|fixed|sticky)$/.test(before.root.position)) imp('position', 'relative');
  // Always the root's own display, blockified: a flex or grid item is blockified by its parent, which
  // becomes display:contents in the fragment, so a lifted <span> flex item would fall back to inline.
  imp('display', { inline: 'block', 'inline-block': 'block', 'inline-flex': 'flex', 'inline-grid': 'grid', 'inline-table': 'table' }[before.root.display] ?? before.root.display);
  const overrides = [];
  if (before.root.display === 'inline') {
    overrides.push('line-height', 'white-space');
    // An inline box's border box is its content area (ascent + descent) plus padding; as a
    // block, a line box of exactly that height puts the glyphs where the inline box had them.
    if (root.getClientRects().length > 1) warn.push('inline root wraps across lines; lift its block parent');
    const n = (p) => parseFloat(cs0.getPropertyValue(p)) || 0;
    imp('line-height', `${r.height / zoom - n('padding-top') - n('padding-bottom') - n('border-top-width') - n('border-bottom-width')}px`);
    imp('white-space', 'nowrap');
  }
  clone.setAttribute('data-lift-root', '');

  // ---- shell + ancestor chain. Each copy goes with an untouched one, for build() to match selectors against.
  const around = [], beside = [];
  const standIn = (tag, from) => {
    const c = document.createElement(tag);
    for (const at of from.attributes) if (!unsafe(at)) c.setAttribute(at.name, at.value);
    clean(c, 'above');
    around.push([from.cloneNode(false), c, from]);
    return c;
  };
  const stand = (el) => {
    const c = el.cloneNode(false);
    clean(c, 'above');
    around.push([el.cloneNode(false), c, el]);
    c.setAttribute('data-lift-anc', '');
    if (stateOf(el)) c.setAttribute('data-lift-state', stateOf(el)); // .card:hover .btn
    return c;
  };
  const inert = (el) => {
    const c = blank(el);
    if (el.localName === 'input') c.toggleAttribute('checked', el.checked); // :checked + .panel
    beside.push([el.cloneNode(false), c]);
    return c;
  };
  const shell = document.createElement('div');
  shell.setAttribute('data-lift-shell', o.name);
  shell.setAttribute('style', [
    'all: initial', 'display: block', 'position: relative', 'isolation: isolate', `width: ${r.width}px`, `height: ${r.height}px`,
    ...Object.entries(before.inherited.html).map(([p, v]) => `${p}: ${v}`),
  ].join('; '));
  const htmlSt = standIn('lift-html', document.documentElement);
  htmlSt.setAttribute('data-root', '');
  const bodySt = standIn('lift-body', document.body);
  shell.append(htmlSt);
  htmlSt.append(bodySt);
  let parent = bodySt;
  for (const node of [...chain.slice(2), root]) {
    const self = node === root ? clone : stand(node);
    for (const sib of node.parentElement.children) {
      if (sib === node) parent.append(self);
      else if (sib.id !== 'lift-capture') parent.append(inert(sib));
    }
    parent = self;
  }
  for (const [p, v] of Object.entries(before.inherited.parent)) inlineStyle(clone.parentElement).setProperty(p, v);

  // Symbols, gradients and clip paths the element uses from elsewhere in the page come along, unseen.
  const holder = (style) => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('style', style);
    return svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'defs'));
  };
  const defs = holder('position: absolute !important; width: 0 !important; height: 0 !important; overflow: hidden !important');
  const hidden = holder('display: none !important'); // Chrome draws a symbol out of display: none, but no gradient or clip path
  const isHidden = (el) => el && (getComputedStyle(el).display === 'none' || isHidden(el.parentElement));
  const taken = new Set();
  for (let k = 0; k < refs.length; k += 1) { // it grows: a symbol can use a gradient
    const from = document.getElementById(refs[k]);
    if (taken.has(refs[k]) || !(from instanceof SVGElement) || root.contains(from) || from.contains(root)) continue;
    taken.add(refs[k]);
    const c = from.cloneNode(true);
    c.querySelectorAll('script, style, foreignObject').forEach((n) => n.remove());
    for (const n of [c, ...c.querySelectorAll('*')]) clean(n);
    for (const n of [from, ...from.querySelectorAll('*')]) refs.push(...refsOf(n));
    (isHidden(from.parentElement) ? hidden : defs).append(c);
  }
  // First, so that its ids win over those of the empty siblings.
  shell.prepend(...[defs, hidden].filter((d) => d.childElementCount || (d === defs && sprites.length)).map((d) => d.parentElement));

  // Playwright's screenshot leaves style="" on inputs it touched; that is not a change.
  window.__liftFp = (el) => el.outerHTML.replace(/ style=""/g, '')
    + [...el.querySelectorAll('canvas')].map((cv) => { try { return cv.toDataURL(); } catch (e) { return ''; } }).join('')
    + [...el.querySelectorAll('input, textarea, select')].map((e) => e.value).join('|');
  for (let cp = 32; cp < 127; cp += 1) chars.add(cp); // digits/latin the film may roll or retype
  const pseudo = window.__liftBakedPseudo.map(([el, name, end]) => [C[L.indexOf(el)], name, end]).filter(([c]) => c);
  ['__liftBefore', '__liftBaked', '__liftBakedPseudo', '__liftWarn', '__liftBake'].forEach((k) => { delete window[k]; });
  window.__lift = { inlineStyle, shell, defs, urls, sprites, pseudo, own: L.map((l, i) => [R[i], C[i], l]), around, beside, families: [...families], styles: [...styles], chars: [...chars], faces: [...faces] };
  return {
    fingerprint: window.__liftFp(root),
    overrides,
    text: textOf(root),
    rect: { x: r3(r.x), y: r3(r.y), w: r3(r.width), h: r3(r.height) },
    parts,
    before,
    warn,
    env: {
      url: location.origin + location.pathname, // never the query or hash: they can hold a token
      media: {
        colorScheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'no-preference',
        rootFontSize: getComputedStyle(document.documentElement).fontSize,
      },
    },
  };
}

// Async: inline images, collect + rewrite CSS, pick fonts, serialize. Runs again with more in `given`
// ({ url: data URL }) while the page cannot read some files; what is still missing on the `last` run fails.
async function build(o) {
  const S = window.__lift;
  const { inlineStyle } = S;
  const warn = [];
  const missing = []; // files that could not be inlined: NOT_INLINED
  const lostFonts = []; // fonts that could not: the ones the page draws with fail the fidelity check, by name
  const sheets = []; // stylesheets the page could not read
  // Lists Chrome's cssText would drop (LISTS in Node): re-declared after the shorthand.
  const decl = (st) => st.cssText + Object.entries(o.lists).filter(([img]) => st.getPropertyValue(img).includes(','))
    .flatMap(([, ps]) => ps).filter((p) => st.getPropertyValue(p))
    .map((p) => ` ${p}: ${st.getPropertyValue(p)}${st.getPropertyPriority(p) ? ' !important' : ''};`).join('');
  const URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)/g;
  const cache = new Map();
  const read = async (u) => {
    const res = await fetch(o.given[u] ?? u);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reader = res.body?.getReader(), pieces = [];
    for (let size = 0, got; reader && !(got = await reader.read()).done;) {
      size += got.value.length;
      if (size > o.limit) { await reader.cancel(); throw Object.assign(new Error(`larger than ${o.limit / 2 ** 20} MB`), { final: true }); }
      pieces.push(got.value);
    }
    return new Blob(pieces, { type: res.headers.get('content-type') ?? '' });
  };
  const toData = (u, lost = missing) => {
    if (!cache.has(u)) {
      cache.set(u, read(u)
        .then((blob) => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); }))
        .catch((e) => { lost.push({ url: u, why: e.message, final: e.final }); return u; }));
    }
    return cache.get(u);
  };
  const abs = (text, base) => text.replace(URL_RE, (m, a, b, c) => {
    const u = a ?? b ?? c;
    if (!u || /^(data:|#)/.test(u)) return m;
    try { return `url("${new URL(u, base).href}")`; } catch (e) { return m; }
  });
  const inline = async (text) => {
    const found = [...new Set([...text.matchAll(URL_RE)].map(([, a, b, c]) => a ?? b ?? c).filter((u) => /^(https?|blob):/.test(u || '')))];
    const map = new Map(await Promise.all(found.map(async (u) => [u, await toData(u)])));
    return text.replace(URL_RE, (m, a, b, c) => (map.has(a ?? b ?? c) ? `url("${map.get(a ?? b ?? c)}")` : m));
  };

  // Bake the app's environment: rem and viewport units become px and @media is
  // resolved now, so the fragment ignores the host page's root font-size and viewport.
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const k = { rem: rootPx, vw: innerWidth / 100, vh: innerHeight / 100, vmin: Math.min(innerWidth, innerHeight) / 100, vmax: Math.max(innerWidth, innerHeight) / 100 };
  const UNIT_RE = /url\((?:"(?:[^"\\]|\\.)*"|[^)]*)\)|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(^|[^\w.-])(-?(?:\d+\.?\d*|\.\d+))(rem|vmin|vmax|[sld]?v[wh])\b/g;
  const px = (t) => t.replace(UNIT_RE, (m, pre, n, u) => (n === undefined ? m : `${pre}${+(n * k[u.replace(/^[sld](?=v)/, '')]).toFixed(3)}px`));
  const live = (media) => !media || matchMedia(media).matches;

  const PSEUDO = /(?<!\\)::?(before|after|first-line|first-letter|marker|placeholder|selection|backdrop|file-selector-button|-webkit-[\w-]+|-moz-[\w-]+)(?![\w-])(\([^)]*\))?/gi;
  const plain = (sel) => sel.replace(PSEUDO, '').split(/(?<!\\),/).map((x) => x.trim().replace(/^$|[>+~]$/, '$& *')).join(', ');

  // "border: 1px solid var(--line); border-bottom: none" comes out of Chrome's CSSOM as "border-top-width: ;": the
  // shorthand is gone. The elements such a rule matches get the values Chrome computed. More elements than the rule
  // really matches do no harm, since each gets its own computed value.
  const lost = (st) => [...st.cssText.matchAll(/(?:^|;\s)((?!--)[\w-]+): (?=;)/g)].map((m) => m[1]);
  const extra = []; // rules for ::before and ::after, which have no style attribute
  const pseudoRule = (c, name, end) => {
    if (!c.hasAttribute('data-lift-bake')) c.setAttribute('data-lift-bake', extra.length);
    extra.push(`[data-lift-bake="${c.getAttribute('data-lift-bake')}"]${name} { ${Object.entries(end).map(([p, v]) => `${p}: ${v} !important;`).join(' ')} }`);
  };
  const bake = (sel, props) => {
    const s = plain(sel);
    for (const [, c, l] of [...S.around, ...S.own]) {
      let hit = true;
      try { hit = l.matches(s); } catch (e) { /* a selector matches() cannot read */ }
      if (!hit) continue;
      const cs = getComputedStyle(l);
      for (const p of props) inlineStyle(c).setProperty(p, cs.getPropertyValue(p));
      for (const name of ['before', 'after'].filter((x) => sel.includes(`:${x}`))) {
        const ps = getComputedStyle(l, `::${name}`);
        if (!/^(none|normal)$/.test(ps.content)) pseudoRule(c, `::${name}`, Object.fromEntries(props.map((p) => [p, ps.getPropertyValue(p)])));
      }
    }
  };
  for (const [, c] of S.own) c.removeAttribute('data-lift-bake');
  for (const [c, name, end] of S.pseudo) pseudoRule(c, name, end);
  for (const [, c, l] of [...S.around, ...S.own]) for (const p of lost(inlineStyle(l))) inlineStyle(c).setProperty(p, getComputedStyle(l).getPropertyValue(p));

  // Declarations that follow a nested rule. Chrome before 130 has no such object and moves them up.
  const isLoose = (r) => typeof CSSNestedDeclarations === 'function' && r instanceof CSSNestedDeclarations;
  const properties = []; // @property rules
  const text = (r, parent = '') => {
    const inner = (at) => [...r.cssRules].map((x) => text(x, at)).join('\n');
    if (r instanceof CSSStyleRule || isLoose(r)) {
      const own = r.selectorText ?? '&';
      const sel = !parent ? own : own.includes('&') ? own.replaceAll('&', `:is(${parent})`) : `:is(${parent}) ${own}`;
      const empty = lost(r.style);
      if (empty.length) bake(sel, empty);
      return isLoose(r) ? decl(r.style) : `${r.selectorText} { ${decl(r.style)}\n${inner(sel)} }`;
    }
    if (r instanceof CSSPropertyRule) { properties.push(r.cssText); return ''; }
    if (r instanceof CSSMediaRule && !live(r.media.mediaText)) return '';
    if (r instanceof CSSGroupingRule) return `${r.cssText.slice(0, r.cssText.indexOf('{'))}{\n${inner(parent)}\n}`;
    return r.cssText;
  };

  const drawn = (img) => {
    const cv = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
    cv.getContext('2d').drawImage(img, 0, 0);
    return cv.toDataURL('image/png');
  };
  // <use href="/icons.svg#home">: the symbol, and what it uses in its file, join the lift's own defs under new ids.
  const files = new Map();
  async function takeSprite(el, url, id) {
    const data = await toData(url);
    if (!data.startsWith('data:')) return;
    if (!files.has(url)) files.set(url, new DOMParser().parseFromString(await (await fetch(data)).text(), 'image/svg+xml'));
    const file = files.get(url), pre = `lift-file${[...files.keys()].indexOf(url)}-`;
    for (const want = [id]; want.length;) {
      const name = want.pop(), from = file.getElementById(name);
      if (!from) { if (name === id) missing.push({ url, why: `no element "${id}" in it` }); continue; }
      if ([...S.defs.children].some((n) => n.id === pre + name)) continue;
      const c = document.importNode(from, true);
      c.querySelectorAll('script, style, foreignObject').forEach((n) => n.remove());
      for (const n of [c, ...c.querySelectorAll('*')]) {
        for (const at of [...n.attributes]) {
          if (/^on/i.test(at.name)) n.removeAttributeNode(at);
          else if (at.name === 'id') at.value = pre + at.value;
          else at.value = at.value.replace(/^#(.+)$|url\(["']?#([^"')]+)["']?\)/g, (m, a, b) => { want.push(a ?? b); return a ? `#${pre}${a}` : `url(#${pre}${b})`; });
        }
      }
      S.defs.append(c);
    }
    el.removeAttribute('xlink:href');
    el.setAttribute('href', `#${pre}${id}`);
  }

  // CSS in cascade order. @import is inlined in place (a concatenated @import
  // after other rules is invalid). Cross-origin sheets (Google Fonts) throw on
  // cssRules; fetch them again.
  const out = [];
  const fontRules = [];
  const refetch = async (href, from) => {
    if (from.includes(href)) return; // sheets that import each other
    try {
      // A <style> in a document that is not shown: it loads nothing, and keeps the @import rules a constructed sheet drops.
      const away = document.implementation.createHTMLDocument('');
      const style = away.head.appendChild(away.createElement('style'));
      style.textContent = await (await read(href)).text();
      await walk(style.sheet.cssRules, href, [...from, href]);
    } catch (e) {
      if (e.final) missing.push({ url: href, why: e.message, final: true });
      sheets.push(href);
      warn.push(`skipped a stylesheet that could not be read: ${href.split(/[?#]/)[0]}`);
    }
  };
  async function walk(rules, base, from = []) {
    for (const r of rules) {
      if (r instanceof CSSImportRule) {
        if (!live(r.media.mediaText) || (r.supportsText && !CSS.supports(r.supportsText))) continue;
        let sub = null;
        try { sub = !from.length && r.styleSheet && r.styleSheet.cssRules; } catch (e) { sub = null; }
        if (r.layerName !== null) out.push(`@layer ${r.layerName} {`);
        if (sub) await walk(sub, r.styleSheet.href || base);
        else await refetch(new URL(r.href, base).href, from);
        if (r.layerName !== null) out.push('}');
      } else if (r instanceof CSSFontFaceRule) fontRules.push({ r, base });
      else out.push(abs(text(r), base));
    }
  }
  for (const s of [...document.styleSheets, ...document.adoptedStyleSheets]) {
    if (s.disabled || s.ownerNode?.id === 'lift-capture' || !live(s.media.mediaText)) continue;
    let rules = null;
    try { rules = s.cssRules; } catch (e) { rules = null; }
    if (rules) await walk(rules, s.href || document.baseURI);
    else await refetch(s.href, []);
  }

  for (const { el, attr, url, img } of S.urls) {
    let data = url;
    if (url.startsWith('blob:')) data = await read(url).then(() => toData(url), () => drawn(img)); // the page may have let go of it
    else if (!url.startsWith('data:')) data = await toData(url);
    el.setAttribute(attr, data);
    // srcset="logo@2x.png 2x" draws at half the file's size: keep that, or the copy comes out twice as big.
    const file = img?.naturalWidth && Object.assign(new Image(), { src: data });
    if (!file || !(await file.decode().then(() => true, () => false)) || !file.naturalWidth || file.naturalWidth === img.naturalWidth) continue;
    el.setAttribute('srcset', `${data} ${file.naturalWidth / img.naturalWidth}x`);
    el.removeAttribute('src');
  }
  for (const { el, url, id } of S.sprites) await takeSprite(el, url, id);
  // Inline styles first through decl(), from the clone's CSSOM (intact: only the attribute string drops
  // the lists), before any string rewrite re-parses them.
  for (const el of S.shell.querySelectorAll('[style]')) {
    const st = inlineStyle(el);
    if (Object.keys(o.lists).some((img) => st.getPropertyValue(img).includes(','))) el.setAttribute('style', decl(st));
  }
  for (const el of S.shell.querySelectorAll('[style*="url("]')) el.setAttribute('style', await inline(abs(el.getAttribute('style'), document.baseURI)));
  for (const el of [S.shell, ...S.shell.querySelectorAll('[style]')]) el.setAttribute('style', px(el.getAttribute('style')));

  // html/body/:root selectors -> stand-ins (same specificity); :hover & co -> data-lift-state.
  // An attribute selector becomes a mark on the elements it matches in the page, so that the attribute itself can be
  // cut, changed or left out of the copy.
  const pairs = [...S.around, ...S.beside, ...S.own], marks = new Map();
  for (const [, c] of pairs) c.removeAttribute('data-lift-attr');
  const mark = (whole, name) => {
    if (/^(class|id|dir|lang|data-(?!(hx|sse|ws)-).+)$/i.test(name)) return whole;
    if (!marks.has(whole)) {
      marks.set(whole, marks.size);
      for (const [was, c] of pairs) {
        try { if (was.matches(whole)) c.setAttribute('data-lift-attr', `${c.getAttribute('data-lift-attr') ?? ''} ${marks.get(whole)}`.trim()); } catch (e) { break; }
      }
    }
    return `[data-lift-attr~="${marks.get(whole)}"]`;
  };
  const fix = (sel) => sel
    .replace(/(?<!\\)\[((?:[\w-]|\\.|[^\0-\x7f])+)(?:[^\]"']|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')*\]/g, mark)
    .replace(/(^|[\s,>+~(])html(?=$|[\s.#[:>+~,)])/g, '$1lift-html')
    .replace(/(^|[\s,>+~(])body(?=$|[\s.#[:>+~,)])/g, '$1lift-body')
    .replace(/(?<!\\):root(?![\w-])/g, '[data-root]')
    .replace(/(?<!\\):(hover|active|focus-visible|focus-within|focus|user-invalid|user-valid)(?![\w-])/g, '[data-lift-state~="$1"]');
  const walkFix = (rules) => {
    for (const r of rules) {
      if (r instanceof CSSStyleRule) {
        const s = fix(r.selectorText);
        if (s !== r.selectorText) r.selectorText = s;
      }
      if (r.cssRules) walkFix(r.cssRules);
    }
  };
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(out.join('\n'));
  walkFix(sheet.cssRules);
  // Tree-shake: keep a style rule only when its selector, pseudo-elements stripped, matches inside the
  // shell. A state the film shows is lifted on its own, never toggled by class. An unparsable selector is kept.
  const used = (sel) => {
    const s = plain(sel);
    try { return S.shell.matches(s) || Boolean(S.shell.querySelector(s)); } catch (e) { return true; }
  };
  // A nested selector is read from its parent rule, so it is kept whenever the parent is.
  const ser = (rules, nested = false) => [...rules].map((r) => {
    if (r instanceof CSSMediaRule) return live(r.media.mediaText) ? ser(r.cssRules, nested) : '';
    if (r instanceof CSSStyleRule) {
      if (o.shake && !nested && !used(r.selectorText)) return '';
      const inner = ser(r.cssRules, true);
      return `${r.selectorText} { ${px(decl(r.style))}${inner && `\n${inner}\n`} }`;
    }
    if (isLoose(r)) return px(decl(r.style));
    if (r instanceof CSSGroupingRule) { // @supports/@layer/@container: kept while anything inside is
      const inner = ser(r.cssRules, nested);
      return inner ? `${r.cssText.slice(0, r.cssText.indexOf('{'))}{\n${inner}\n}` : '';
    }
    return r.cssText;
  }).filter(Boolean).join('\n');
  const shaken = ser(sheet.cssRules);
  // content: attr(title) draws the attribute's own text.
  for (const [, name] of shaken.matchAll(/(?<![\w-])attr\(\s*([\w-]+)/g)) {
    for (const [was, c, l] of S.own) {
      const value = was.getAttribute(name);
      if (!value || /^on/i.test(name) || /script:/i.test(value)) continue;
      if (['::before', '::after'].some((p) => getComputedStyle(l, p).content.includes(value.replace(/["\\]/g, '\\$&')))) c.setAttribute(name, value);
    }
  }
  const css = `${o.freezeCss}\n${await inline([shaken, ...extra].join('\n'))}`;

  // Fonts: only faces of families the subtree uses, in its styles, whose
  // unicode-range covers its text (plus ASCII). They go document-level, with the
  // @property rules: both are ignored inside a shadow root.
  const unq = (v) => v.trim().replace(/^["']|["']$/g, '').toLowerCase();
  const hits = (range) => !range || range.split(',').some((tok) => {
    let [a, b] = tok.trim().replace(/^u\+/i, '').split('-');
    if (a.includes('?')) { b = a.replace(/\?/g, 'f'); a = a.replace(/\?/g, '0'); }
    const lo = parseInt(a, 16);
    const hi = parseInt(b ?? a, 16);
    return S.chars.some((cp) => cp >= lo && cp <= hi);
  });
  const keep = fontRules.filter(({ r }) => {
    const style = (r.style.getPropertyValue('font-style') || 'normal').split(/\s/)[0];
    return S.families.includes(unq(r.style.getPropertyValue('font-family'))) && S.styles.includes(style) && hits(r.style.getPropertyValue('unicode-range'));
  });
  const kept = new Set(keep.map(({ r }) => unq(r.style.getPropertyValue('font-family'))));
  // A face lists more files than the page loads (.ttf after .woff2, a weight nobody uses), so one that is gone is left out.
  const face = async ({ r, base }) => {
    const src = r.style.getPropertyValue('src'), files = [];
    for (const [one] of abs(src, base).matchAll(/(?:url\("[^"]*"\)|local\([^)]*\))(?:\s*(?:format|tech)\([^)]*\))*/g)) {
      const [, url] = /^url\("((?!data:)[^"]*)"\)/.exec(one) ?? [];
      const data = url && await toData(url, lostFonts);
      if (!url || data.startsWith('data:')) files.push(url ? one.replace(url, () => data) : one);
    }
    return files.length ? r.cssText.replace(src, () => files.join(', ')) : '';
  };
  const fonts = [...properties, ...await Promise.all(keep.map(face))].filter(Boolean).join('\n');
  const faces = S.faces.filter((f) => kept.has(unq(f.split(' 16px ')[1])));

  const tooBig = missing.some((m) => m.final);
  if (!o.last && !tooBig && missing.length + lostFonts.length + sheets.length) return { missing: [...[...missing, ...lostFonts].map((m) => m.url), ...sheets] };
  for (const m of lostFonts) warn.push(`left out a font file that could not be read: ${m.url.split(/[?#]/)[0]} (${m.why})`);
  if (missing.length) return { error: `NOT_INLINED: ${missing.map((m) => `${m.url.split(/[?#]/)[0]}: ${m.why}`).join(' | ')}` };
  const markup = new XMLSerializer().serializeToString(S.shell).replace(/[^\t\n\r -\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, ''); // characters XML cannot hold
  const back = new DOMParser().parseFromString(markup, 'application/xhtml+xml');
  const err = back.querySelector('parsererror');
  if (err) return { error: `markup is not well-formed XML: ${err.textContent.slice(0, 200)}` };
  const n = S.shell.querySelectorAll('*').length;
  if (back.documentElement.querySelectorAll('*').length !== n) return { error: 'XHTML round trip changed the element count' };
  const asHtml = new DOMParser().parseFromString(`<!doctype html><body>${S.shell.outerHTML}`, 'text/html');
  return {
    markup,
    css,
    fonts,
    faces,
    warn,
    htmlRoundTrip: asHtml.body.firstElementChild.querySelectorAll('*').length === n, // false = outerHTML would have restructured the tree
    stats: { rules: sheet.cssRules.length, cssBytes: css.length, fontFaces: keep.length, fontBytes: fonts.length, elements: n, baked: { rootPx, viewport: [innerWidth, innerHeight] } },
  };
}
