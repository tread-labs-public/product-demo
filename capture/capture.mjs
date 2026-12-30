// capture.mjs: runs a project's capture.json and writes its lifts.
//
//   await capture(projectDir, { log, timeout, stepLimit }) -> the report, also written to lifts/lift-report.json
//
// Lifts land in lifts.tmp/ and replace lifts/ only when every one passed the fidelity check. A failed run
// keeps the last good lifts/ and leaves lifts.tmp/ to look at. Failures throw a CaptureError with a code.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { promisify } from 'node:util';
import { parseJson } from './json.mjs';
import { checkFidelity, launchChrome, liftElement } from './lift.mjs';

export class CaptureError extends Error {
  constructor(code, detail) { super(`${code}: ${detail}`); this.name = 'CaptureError'; this.code = code; this.detail = detail; }
}
const fail = (code, detail) => { throw new CaptureError(code, detail); };

const NAME = /^[\w-]+$/;
const KINDS = ['role', 'text', 'label', 'testid', 'css'];
const VERBS = { goto: [], click: [], fill: ['value'], hover: [], press: [], wait: [], lift: ['target', 'parts'] };
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// The URL parser drops tabs and line ends, so "/<tab>/other.example" is another host.
const sameOrigin = (path, base) => URL.canParse(path, base) && new URL(path, base).origin === new URL(base).origin;
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

// Every problem at once, as sentences that name the step.
export function validateCapture(c) {
  const errors = [];
  if (!isObject(c)) return ['capture.json must be an object'];
  const keys = (o, allowed, where) => { for (const k of Object.keys(o)) if (!allowed.includes(k)) errors.push(`${where}: unknown key "${k}" (allowed: ${allowed.join(', ')})`); };
  const locator = (L, where, extra = []) => {
    if (!isObject(L)) { errors.push(`${where}: must be a locator such as { "role": "button", "name": "Save" }`); return; }
    keys(L, [...KINDS, 'name', ...extra], where);
    const used = KINDS.filter((k) => k in L);
    if (used.length !== 1) errors.push(`${where}: use exactly one of ${KINDS.join(', ')}`);
    for (const k of [...used, 'name']) if (k in L && !isText(L[k])) errors.push(`${where}: "${k}" must be text`);
    if ('name' in L && !('role' in L)) errors.push(`${where}: "name" only goes with "role"`);
    if ('all' in L && L.all !== true) errors.push(`${where}: "all" must be true, or left out`);
  };

  keys(c, ['url', 'app', 'viewport', 'storageState', 'steps'], 'capture.json');
  if (('url' in c) === ('app' in c)) errors.push('capture.json: give "url" or "app", one of the two');
  if ('url' in c) {
    const u = typeof c.url === 'string' && URL.canParse(c.url) ? new URL(c.url) : null;
    if (!u || !/^https?:$/.test(u.protocol)) errors.push('url: must be an http or https address');
    else if (u.username || u.password) errors.push('url: leave the user name and password out, and use "storageState" to sign in');
  }
  if ('app' in c && (!isText(c.app) || isAbsolute(c.app))) errors.push('app: must be a folder inside the project, such as "app"');
  if ('viewport' in c && !(Array.isArray(c.viewport) && c.viewport.length === 2 && c.viewport.every((n) => Number.isInteger(n) && n >= 100 && n <= 4000))) {
    errors.push('viewport: must be [width, height] in whole pixels, 100 to 4000 each');
  }
  if ('storageState' in c && !isText(c.storageState)) errors.push('storageState: must be the path of a Playwright storage state file');

  if (!Array.isArray(c.steps)) { errors.push('steps: must be a list'); return errors; }
  const lifts = new Set();
  c.steps.forEach((s, i) => {
    const verbs = isObject(s) ? Object.keys(VERBS).filter((v) => v in s) : [];
    if (verbs.length !== 1) { errors.push(`step ${i + 1}: must have exactly one of ${Object.keys(VERBS).join(', ')}`); return; }
    const [verb] = verbs;
    const at = `step ${i + 1} (${verb})`;
    keys(s, [verb, ...VERBS[verb]], at);
    if (verb === 'goto') {
      if (typeof s.goto !== 'string' || !/^\/(?![/\\])/.test(s.goto) || !sameOrigin(s.goto, 'http://app.invalid')) errors.push(`${at}: must be a path that starts with one "/"`);
    } else if (verb === 'press') {
      if (!isText(s.press)) errors.push(`${at}: must be a key, such as "Enter"`);
    } else if (verb === 'lift') {
      if (typeof s.lift !== 'string' || !NAME.test(s.lift)) errors.push(`${at}: the name may hold letters, digits, "_" and "-"`);
      else if (lifts.has(s.lift.toLowerCase())) errors.push(`${at}: the name "${s.lift}" is used twice (capitals do not count)`);
      lifts.add(String(s.lift).toLowerCase()); // two folders that differ in capitals are one on macOS and Windows
      locator(s.target, `${at} target`);
      if ('parts' in s && !isObject(s.parts)) errors.push(`${at} parts: must be an object, { "<part>": locator }`);
      else for (const [p, L] of Object.entries(s.parts ?? {})) {
        if (!NAME.test(p)) errors.push(`${at} part "${p}": the name may hold letters, digits, "_" and "-"`);
        locator(L, `${at} part "${p}"`, ['all']);
      }
    } else {
      locator(s[verb], at);
      if (verb === 'fill' && typeof s.value !== 'string') errors.push(`${at}: "value" must be text`);
    }
  });
  if (!lifts.size) errors.push('steps: add at least one "lift"');
  return errors;
}

// ---------------------------------------------------------------- the static app
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.mp4': 'video/mp4', '.webm': 'video/webm' };

// In the folder, and not a hidden file such as .env or .git.
const inside = (root, p) => p === root || (p.startsWith(root + sep) && !relative(root, p).split(sep).some((s) => s.startsWith('.')));

// Serves one folder on 127.0.0.1, on a free port. A hidden file, or a path that leaves the folder, a symlink's target
// included, is a 404.
export async function serveApp(dir) {
  const root = await realpath(dir);
  const find = async (url) => {
    const p = resolve(root, `.${decodeURIComponent(url.split(/[?#]/)[0])}`);
    if (!inside(root, p)) return null;
    let real = await realpath(p);
    if (inside(root, real) && (await stat(real)).isDirectory()) real = await realpath(join(real, 'index.html'));
    return inside(root, real) && (await stat(real)).isFile() ? real : null;
  };
  const server = createServer(async (req, res) => {
    // stops a web page that points its own domain at 127.0.0.1 from reading the folder
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) { res.writeHead(403).end(); return; }
    const file = await find(req.url).catch(() => null); // no such file, or a malformed path
    const body = file && await readFile(file).catch(() => null);
    if (!body) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  });
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections(); }) };
}

async function appFolder(project, app) {
  const root = await realpath(project);
  const dir = await realpath(resolve(root, app)).catch(() => fail('APP_MISSING', `no folder "${app}" in the project`));
  if (!dir.startsWith(root + sep)) fail('CAPTURE_SCHEMA', 'app: must be a folder inside the project');
  if (!(await stat(dir)).isDirectory()) fail('APP_MISSING', `"${app}" is not a folder`);
  return dir;
}

// ---------------------------------------------------------------- the login state
// Never quote the file: JSON.parse's own message holds a piece of it.
async function loginState(project, file) {
  const text = await readFile(resolve(project, file), 'utf8').catch(() => fail('STORAGE_STATE', `cannot read the storageState file "${file}"`));
  let state = null;
  try { state = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { /* reported below */ }
  if (!isObject(state)) fail('STORAGE_STATE', `"${file}" is not a Playwright storage state file`);
  return state;
}

// Hides the login state's secrets in any text the run writes or logs: each run of 16 or more token characters
// with a digit in it, from every cookie, local storage and IndexedDB value, as stored, URL-decoded and URL-encoded.
export function redactor(state) {
  const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
  const decoded = (v) => { try { return [v, decodeURIComponent(v)]; } catch { return [v]; } };
  const encoded = (s) => { const e = encodeURIComponent(s); return [s, e, e.replace(/%../g, (x) => x.toLowerCase())]; };
  const values = [...(state?.cookies ?? []).map((c) => c?.value), ...(state?.origins ?? []).flatMap((o) => [(o?.localStorage ?? []).map((x) => x?.value), o?.indexedDB])]
    .flatMap(strings).flatMap(decoded);
  const secrets = [...new Set(values.flatMap((v) => v.match(/[\w.~+/=%-]{16,}/g) ?? []).filter((s) => /\d/.test(s)).flatMap(encoded))].sort((a, b) => b.length - a.length);
  return (text) => secrets.reduce((t, s) => t.replaceAll(s, 'redacted'), String(text));
}

// ---------------------------------------------------------------- the run
const locate = (scope, L) => {
  if (L.role) return scope.getByRole(L.role, L.name ? { name: L.name } : {});
  if (L.text) return scope.getByText(L.text);
  if (L.label) return scope.getByLabel(L.label);
  if (L.testid) return scope.getByTestId(L.testid);
  return scope.locator(L.css);
};
const show = (L) => JSON.stringify(L);
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
// A query or a hash can hold a token. Whole addresses, and paths with a "?name=", wherever they are in a message.
export const cutUrls = (text) => text.replace(/\b((?:https?|wss?):\/\/[^\s"'`<>()?#]*)[?#][^\s"'`<>)]*?(?=[.,:;]?(?:[\s"'`<>)]|$))/g, '$1')
  .replace(/(\/[^\s"'`<>()?#]*)[?#][\w.[\]%-]+=[^\s"'`<>)]*?(?=[.,:;]?(?:[\s"'`<>)]|$))/g, '$1');

async function readConfig(project) {
  const text = await readFile(join(project, 'capture.json'), 'utf8')
    .catch((e) => fail('CAPTURE_MISSING', e.code === 'ENOENT' ? `no capture.json in ${project}` : `cannot read capture.json in ${project} (${e.code})`));
  let config;
  try { config = parseJson(text); } catch (e) { fail('CAPTURE_SCHEMA', `capture.json: ${e.message}`); }
  const errors = validateCapture(config);
  if (errors.length) fail('CAPTURE_SCHEMA', errors.join('\n'));
  return config;
}

export async function capture(projectDir, { log = () => {}, timeout = 15_000, stepLimit = 120_000 } = {}) {
  const project = resolve(projectDir);
  const config = await readConfig(project);
  const [width, height] = config.viewport ?? [1280, 800];
  const appDir = config.app === undefined ? null : await appFolder(project, config.app);
  const state = config.storageState === undefined ? undefined : await loginState(project, config.storageState);
  const redact = redactor(state);
  const tidy = (text) => cutUrls(redact(text)); // for messages; a lift's own files go through redact alone
  const say = (line) => log(tidy(line));
  const writing = (work) => work.catch((e) => fail('WRITE_FAILED', `cannot write in ${project}: ${firstLine(e)}`));
  const ffmpeg = process.env.FFMPEG || 'ffmpeg';
  await promisify(execFile)(ffmpeg, ['-version']).catch(() => fail('FFMPEG_MISSING', `cannot run "${ffmpeg}". Install ffmpeg, or set FFMPEG to its path`));

  const [out, tmp, old] = ['lifts', 'lifts.tmp', 'lifts.old'].map((d) => join(project, d));
  if (!existsSync(out) && existsSync(old)) await writing(rename(old, out)); // a run was stopped between the two renames below
  await writing(rm(tmp, { recursive: true, force: true }));
  await writing(mkdir(tmp));

  const browser = await launchChrome().catch((e) => (/executable doesn't exist|is not found at/i.test(e.message)
    ? fail('CHROME_MISSING', 'cannot find Chrome. Install Google Chrome, or set CHROME to the path of a Chrome or Chromium program')
    : fail('CHROME_LAUNCH', `Chrome did not start: ${firstLine(e)}. In a container where its sandbox cannot start, set PRODUCT_DEMO_NO_SANDBOX=1`)));
  const report = { chrome: browser.version(), platform: `${process.platform}-${process.arch}`, lifts: {}, failures: [] };
  let server = null;
  try {
    server = appDir ? await serveApp(appDir) : null;
    const base = server?.url ?? config.url;
    // bypassCSP: the lift adds a style to the page and reads its files, which a strict policy would refuse.
    const opened = browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, bypassCSP: true, ...(state ? { storageState: state } : {}) })
      .catch((e) => (state ? fail('STORAGE_STATE', `"${config.storageState}" is not a Playwright storage state file`) : Promise.reject(e)));
    // Chrome can lock up as it starts, on macOS with many copies starting at once, and Playwright sets no limit here.
    const stuck = new Promise((_, no) => { setTimeout(no, 30_000, new CaptureError('CHROME_STUCK', 'Chrome started but does not answer. Close other Chrome runs and try again')).unref(); });
    const context = await Promise.race([opened, stuck]);
    context.setDefaultTimeout(timeout);
    const page = await context.newPage();
    page.on('pageerror', (e) => say(`warning: the page threw an error: ${firstLine(e)}`));

    const open = async (path, at) => {
      const res = await page.goto(new URL(path, base).href).catch((e) => fail('PAGE_FAILED', `${at}: cannot open ${path}: ${firstLine(e)}${/CONNECTION_REFUSED/.test(e.message) ? '. Is your app running?' : ''}`));
      if (res && res.status() >= 400) fail('PAGE_FAILED', `${at}: ${path} answered HTTP ${res.status()}`);
    };
    // One visible element, or an error that says what is wrong with the locator.
    const one = async (scope, L, at) => {
      const found = locate(scope, L);
      try { await found.waitFor(); } catch (e) {
        const n = await found.count().catch(() => null);
        if (n > 1) fail('LOCATOR_AMBIGUOUS', `${at}: ${show(L)} matches ${n} elements. Name one, for example with "testid" or a closer "css"`);
        if (n === 0) fail('LOCATOR_MISSING', `${at}: ${show(L)} matches nothing after ${timeout / 1000} s`);
        fail('STEP_FAILED', `${at}: ${show(L)}: ${n === 1 ? `there, but not visible after ${timeout / 1000} s` : firstLine(e)}`);
      }
      return found;
    };

    let lastLift;
    const lift = async (s, at, keepHover) => {
      const target = await one(page, s.target, `${at} target`);
      const shown = await target.evaluate((el) => [el.innerText ?? '', ...[el, ...el.querySelectorAll('input, textarea, select')].map((x) => (typeof x.value === 'string' ? x.value : ''))].join('\n'));
      if (redact(shown) !== shown) fail('SECRET_SHOWN', `${at}: the element shows a value from the storageState file. Lift a smaller element, or use an account that does not show it`);
      try {
        await target.evaluate((el) => el.setAttribute('data-lift-pick', ''));
        const parts = {};
        for (const [name, { all, ...L }] of Object.entries(s.parts ?? {})) {
          const where = `${at} part "${name}"`;
          const found = locate(target, L);
          if (all) {
            await found.first().waitFor({ state: 'attached' }).catch((e) => fail(e.name === 'TimeoutError' ? 'LOCATOR_MISSING' : 'STEP_FAILED', `${where}: ${show(L)} matches nothing inside the target`));
          } else await one(target, L, where);
          await found.evaluateAll((els, n) => els.forEach((el) => el.setAttribute('data-lift-pick-part', `${el.getAttribute('data-lift-pick-part') ?? ''} ${n}`.trim())), name);
          parts[name] = { sel: `[data-lift-pick-part~="${name}"]`, ...(all ? { all: true } : {}) };
        }
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        const meta = await liftElement(page, '[data-lift-pick]', { name: s.lift, outDir: tmp, parts, keepHover, strict: true, redact });
        const f = await checkFidelity(meta.dir, { browser });
        if (!f.pass) {
          const why = [`ssim ${f.ssim}`, `psnr ${f.psnr}`, `worst tile ${f.tile.toFixed(1)}`, ...f.fontsDiff, ...f.styleDiff, ...f.blocked.map((u) => `asked for ${u}`), ...f.errors];
          fail('FIDELITY_FAIL', `${at}: the copy does not look like the page (${why.join('; ')}). Compare ref@2x.png and check@2x.png in ${meta.dir}${meta.warnings.map((w) => `\n  warning: ${w}`).join('')}`);
        }
        lastLift = { name: s.lift, rect: meta.rect };
        return {
          mode: 'lift', size: meta.size, minTextPx: meta.minTextPx, raster: meta.raster, warnings: meta.warnings, fidelity: { pass: true, ssim: f.ssim, tile: f.tile },
        };
      } finally {
        await page.evaluate(() => ['data-lift-pick', 'data-lift-pick-part'].forEach((a) => document.querySelectorAll(`[${a}]`).forEach((el) => el.removeAttribute(a)))).catch(() => {});
      }
    };
    // A page stuck in a loop never answers, and Playwright waits for it without a limit.
    const limited = (at, work) => {
      let timer;
      const late = new Promise((_, no) => { timer = setTimeout(() => no(new CaptureError('STEP_TIMEOUT', `${at}: not done after ${stepLimit / 1000} s. The page may be stuck`)), stepLimit); });
      return Promise.race([work(), late]).finally(() => clearTimeout(timer));
    };

    if (config.steps[0].goto === undefined) await limited('start', () => open(server ? '/' : base, 'start')).catch((e) => { throw new CaptureError(e.code ?? 'STEP_FAILED', tidy(e.detail ?? firstLine(e))); });
    for (const [i, s] of config.steps.entries()) {
      const verb = Object.keys(VERBS).find((v) => v in s);
      const at = `step ${i + 1} (${verb}${verb === 'lift' ? ` "${s.lift}"` : ''})`;
      try {
        await limited(at, async () => {
          if (verb !== 'wait' && verb !== 'click') lastLift = undefined;
          if (verb === 'goto') await open(s.goto, at);
          else if (verb === 'press') await page.keyboard.press(s.press);
          else if (verb === 'wait') await one(page, s.wait, at);
          else if (verb === 'click') {
            const button = await one(page, s.click, at);
            if (lastLift) {
              // A tile can contain separate buttons. Keep a point that actually hits the chosen control.
              const target = await button.evaluate((el, lift) => {
                const b = el.getBoundingClientRect();
                for (const v of [0.5, 0.8, 0.2]) for (const u of [0.5, 0.2, 0.8]) {
                  const x = b.left + b.width * u, y = b.top + b.height * v;
                  const hit = document.elementFromPoint(x, y);
                  if (!el.contains(hit) || x < lift.x || y < lift.y || x > lift.x + lift.w || y > lift.y + lift.h) continue;
                  const child = hit.closest('button, a, input, select, textarea, [role="button"]');
                  if (child && child !== el && el.contains(child)) continue;
                  return { x: x - lift.x, y: y - lift.y, box: [b.left - lift.x, b.top - lift.y, b.width, b.height] };
                }
              }, lastLift.rect);
              if (target) report.lifts[lastLift.name].click = target;
              lastLift = undefined;
            }
            await button.click();
          }
          else if (verb === 'hover') await (await one(page, s.hover, at)).hover();
          else if (verb === 'fill') await (await one(page, s.fill, at)).fill(s.value);
          else {
            const keepHover = i > 0 && config.steps[i - 1].hover !== undefined; // a hover right before a lift stays on
            const until = Date.now() + timeout;
            let entry, retried = false;
            while (!entry) {
              entry = await lift(s, at, keepHover).catch(async (e) => {
                // An animation can end: wait for that, as for any element. A late frame can spoil one copy: try once more.
                const again = /element kept changing/.test(e.message) ? Date.now() < until : e.code === 'FIDELITY_FAIL' && !retried;
                if (!again) throw e;
                retried ||= e.code === 'FIDELITY_FAIL';
                await page.waitForTimeout(500);
              });
            }
            report.lifts[s.lift] = { ...entry, step: i + 1 };
            say(`lifted ${s.lift}  ${Math.round(entry.size.w)} x ${Math.round(entry.size.h)}`);
            for (const w of entry.warnings) say(`  warning: ${w}`);
          }
        });
      } catch (e) {
        const known = e instanceof CaptureError ? e : null;
        const code = known?.code ?? /^lift [\w-]+: ([A-Z_]+): /.exec(e.message)?.[1] ?? 'STEP_FAILED';
        const failure = known ?? new CaptureError(code, `${at}: ${firstLine(e).replace(/^lift [\w-]+: ([A-Z_]+: )?/, '')}`);
        // A failed lift leaves the page as it was, so go on and report every bad lift at once. Any other step, or a stuck page, stops the run.
        report.failures.push(tidy(failure.message));
        if (verb !== 'lift' || code === 'STEP_TIMEOUT') break;
      }
    }
  } finally {
    await browser.close().catch(() => {});
    await server?.close();
  }

  await writing(writeFile(join(tmp, 'lift-report.json'), `${JSON.stringify(report, (_, v) => (typeof v === 'string' ? tidy(v) : v), 1)}\n`));
  if (report.failures.length) {
    say(`this attempt is in ${tmp}${existsSync(out) ? '; lifts/ still holds the last good capture' : ''}`);
    const [code, ...rest] = report.failures[0].split(': ');
    fail(code, [rest.join(': '), ...report.failures.slice(1)].join('\n'));
  }
  await writing(rm(old, { recursive: true, force: true }));
  if (existsSync(out)) await writing(rename(out, old));
  await writing(rename(tmp, out));
  await writing(rm(old, { recursive: true, force: true }));
  return report;
}
