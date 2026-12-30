// render.mjs: a project folder's film -> <project>/out: film.mp4 (1280x720) and poster.png, with --master also
// film-master.mp4 (1920x1080); --draft draft.mp4; --stills one sharp PNG per beat in stills/. cli.mjs runs it.
//
//   node render.mjs --project <dir> [--stills | --draft | [--master] [--music <file>] [--voice <file>]] [--jobs N] [--dpr 1] [--sub 8]
//
// The page film/<style>.html publishes window.__film = { duration, fps, seek(t), beats, poster, cues, lift, degraded } or
// { error }, seek pure in t; poster and each beat's f are frame numbers. lift = { chrome, platform } of the machine that
// lifted the film's parts: rendering on another fails LIFT_PLATFORM_MISMATCH. While it builds, the page may call
// window.__filmFrame(): the frame as it is then, a PNG in base64 (a layer the film draws once).
// The film is cut into parts, runs of frames with the same sample count K, and each worker takes the next one when it is free.
// The parent feeds finished parts, as raw frames, to one encoder per output in frame order. Any failure exits 1 with "product-demo: <CODE>: <detail>".
import { createHash } from 'node:crypto';
import { execFile, execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createReadStream, realpathSync, rmSync } from 'node:fs';
import { access, lstat, open, readFile, readdir, mkdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { availableParallelism, totalmem } from 'node:os';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import { mixFilm, mixFindings } from './audio/mix.mjs';
import { soundOf } from './audio/soundtrack.mjs';
import { startChrome } from './capture/chrome.mjs';
import { readJsonFile } from './capture/json.mjs';
import { ducks, synth, wav } from './film/template/sfx.mjs';
import { printable } from './film/template/plain.mjs';
import { STYLES, isStyle } from './film/template/styles.mjs';

const SELF = fileURLToPath(import.meta.url);
const FILM = join(dirname(SELF), 'film');
const VIEW = { width: 1920, height: 1080 };
const MASTER = { w: 1920, h: 1080, crf: 16 };
const DELIVERY = { w: 1280, h: 720, crf: 20, maxrate: '2.5M', bufsize: '5M' };
// x264's auto-variance AQ biased to dark blocks (mode 3) at 1.3: the default AQ flattens the dark world's grain into bands.
const DELIVERY_AQ = ['-aq-mode', '3', '-aq-strength', '1.3'];
// GPU raster differs from the lifts' own text, by up to 8 levels between identical runs, so text is drawn on the CPU. On a
// Mac the GPU puts the layers together: a quarter faster, and two runs differ by 1 level in a few frames. Elsewhere there may
// be no GPU, and software compositing is identical. The last two drop the 60 Hz frame clock, for speed.
const CHROME_ARGS = ['--disable-gpu-rasterization', ...(process.platform === 'darwin' ? [] : ['--disable-gpu-compositing']), '--disable-lcd-text', '--disable-frame-rate-limit', '--disable-gpu-vsync',
  '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']; // a lift's markup must not reach any other machine, even with a frame the page refuses
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const FFPROBE = process.env.FFPROBE || 'ffprobe';
const WATCHDOG_MS = 90_000; // a busy machine can take a minute to start Chrome
const FILM_BUILD_MS = 60_000; // the longest a film page may take to build its __film
const UNDER_VOICE_DB = -4; // every effect, under a voiceover
// Memory: a worker (node, its Chrome tree, its ffmpeg) peaks near 1.2 GB at DPR 1 and 2 GB at 1.5. Together they may use half
// of RAM, or two thirds on Linux, where a render is often all that runs. A container's own limit counts, not its host's RAM.
const workerMB = (dpr) => 560 + 640 * dpr * dpr;
const MEMORY_SHARE = process.platform === 'linux' ? 2 / 3 : 0.5;
const memoryMB = () => Math.min(totalmem(), process.constrainedMemory() || Infinity) / 2 ** 20;
const KIDS = new Set();

class Fail extends Error {}
const fail = (code, detail) => { throw new Fail(`${code}: ${detail}`); };
const TOOL_MS = 120_000; // the longest one ffmpeg or ffprobe call may take, and an encoder may go without taking a byte
/** What a failure is called: its own code, a file the system would not let us use, or a fault of ours. */
export const explain = (e) => (e instanceof Fail ? e.message : e.code && e.path ? `OUT_WRITE: ${e.message}` : `UNEXPECTED: ${e.stack}`);
const run = (bin, args, options) => promisify(execFile)(bin, args, { timeout: TOOL_MS, killSignal: 'SIGKILL', ...options })
  .catch((e) => { if (e.killed) e.message = `${basename(bin)} gave no answer in ${TOOL_MS / 1000} s`; throw e; });
const pow2 = (x) => 2 ** Math.ceil(Math.log2(Math.max(1, x)));

/** Time of sub-frame s (of sub) of output frame i, stratified inside a shutter window that opens on the frame. */
export const sampleTime = (i, s, { fps, sub, shutter }) => i / fps + ((s + 0.5) / sub) * (shutter / fps);

/** Averages each frame's own `sub` sub-frames (no bleed: tmix is a sliding window, so keep only the window
 *  that ends on the frame's last sub-frame), at 16 bits so the average keeps its fraction and swscale dithers
 *  it into 8-bit yuv (8-bit tmix would round it away). */
export function averageChain(sub, fps) {
  const mix = sub > 1 ? `tmix=frames=${sub},select='eq(mod(n\\,${sub})\\,${sub - 1})',` : '';
  return `format=gbrp16le,${mix}setpts=N/(${fps}*TB),fps=${fps}`;
}

/** Sub-frames for a frame whose transformed boxes moved dCss stage px between its first and last of `sub`
 *  samples: enough that the ghosts sit at most 1 delivery px apart, a power of two, at most sub. */
export function kFor(dCss, sub) {
  const d = ((dCss * sub) / Math.max(1, sub - 1)) * (DELIVERY.w / VIEW.width);
  return Math.min(sub, pow2(d));
}

/** Largest edge shift between two box lists from the same page (document order is stable across seeks). */
export function maxShift(b0, b1) {
  let d = 0;
  for (let j = 0; j < Math.min(b0.length, b1.length); j++) {
    if (!b0[j] || !b1[j]) continue;
    for (let e = 0; e < 4; e++) d = Math.max(d, Math.abs(b1[j][e] - b0[j][e]));
  }
  return d;
}

/** The film in order as parts [lo, hi) of one K, at most `most` captures each. A part's ffmpeg averages exactly K samples, so
 *  none is sent twice. The cuts depend on the film alone: any number of workers draws the same pixels. */
export function partsOf(ks, most = 48) {
  const out = [];
  for (let i = 0; i < ks.length; i++) {
    const last = out.at(-1);
    if (last && last.k === ks[i] && (i + 1 - last.lo) * last.k <= most) last.hi = i + 1;
    else out.push({ lo: i, hi: i + 1, k: ks[i] });
  }
  return out;
}

// The delivery's (and master's) pixels: bt709 limited-range 4:2:0, tagged so.
const yuv = (w, h) => `scale=${w}:${h}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p,`
  + 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv';

// duck: the bed dips under the hit's impact, in over 30 ms, held 250 ms, back over a 350 ms decay.
export const MUSIC = { gainDb: -7, fadeS: 1.4, rate: 48000, duck: { db: -4, inS: 0.03, holdS: 0.25, outS: 0.35 } };

/** The bed under a film: the track at MUSIC.gainDb, a half-cosine fade over MUSIC.fadeS that ends on the film's last frame,
 *  dipped by MUSIC.duck at each frame of `dips`. Per sample (n), so the curve is exact at any frame. */
export function musicChain(frames, fps, dips = []) {
  const spf = MUSIC.rate / fps, d = MUSIC.fadeS * MUSIC.rate, end = Math.round(frames * spf), n0 = end - d;
  const { db, inS, holdS, outS } = MUSIC.duck, depth = 1 - 10 ** (db / 20), [att, hold, rel] = [inS, holdS, outS].map((s) => s * MUSIC.rate);
  const dip = (f) => { const h = Math.round(f * spf); return `*(1-${depth}*if(lt(n,${h - att}),0,if(lt(n,${h}),(n-${h - att})/${att},if(lt(n,${h + hold}),1,exp(-(n-${h + hold})/${rel})))))`; };
  const gain = `${10 ** (MUSIC.gainDb / 20)}*if(lt(n,${n0}),1,0.5*(1+cos(PI*(n-${n0})/${d})))${dips.map(dip).join('')}`;
  return `aresample=${MUSIC.rate},aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=end_sample=${end},aeval='val(ch)*${gain}':c=same`;
}

// A voiced film's mix: the voice at -16 LUFS from leadS, the bed at -26 LUFS and pressed a few dB more while it speaks.
export const VOICE_MIX = { leadS: 0.3, tailS: 1, lufs: -16, bedLufs: -26, maxBoostDb: 20, duck: 'threshold=0.02:ratio=4:attack=20:release=300' };

/** The gain (dB) after musicChain's MUSIC.gainDb that puts the track's first `seconds` at VOICE_MIX.bedLufs. */
async function bedDb(track, seconds) {
  const { stderr } = await ffmpeg(['-nostats', '-stream_loop', '-1', '-i', track, '-t', String(seconds), '-map', '0:a:0', '-af', 'ebur128', '-f', 'null', '-']);
  const i = Number(/Integrated loudness:\s+I:\s+(-?[\d.]+) LUFS/.exec(stderr)?.[1]);
  if (!Number.isFinite(i)) fail('FFMPEG_FAILED', `no loudness for ${track}`);
  return +Math.min(VOICE_MIX.maxBoostDb, VOICE_MIX.bedLufs - i - MUSIC.gainDb).toFixed(2);
}

/** ffmpeg arguments, after the film's frames (input 0), that lay the sound under them: the synthesised effects (input 1),
 *  the music if any (looped to the film's length, dipped at `dips`), the voice if any (the music pressed while it
 *  speaks), and a limiter at -1 dBFS. */
export function audioArgs({ frames, fps, sfx, music = null, voice = null, bedGain = 0, dips = [] }) {
  const inputs = ['-i', sfx], graph = [`[1:a]aformat=sample_fmts=fltp:sample_rates=${MUSIC.rate}:channel_layouts=stereo[s]`], mix = ['[s]'];
  const input = (...args) => { inputs.push(...args); return `[${inputs.filter((x) => x === '-i').length}:a]`; };
  if (voice) {
    graph.push(`${input('-i', voice)}aformat=sample_fmts=fltp:channel_layouts=stereo,loudnorm=I=${VOICE_MIX.lufs}:TP=-1.5:LRA=11,aresample=${MUSIC.rate},`
      + `adelay=${Math.round(VOICE_MIX.leadS * 1000)}:all=1,apad${music ? ',asplit[v][key]' : '[v]'}`);
    mix.push('[v]');
  }
  if (music) {
    graph.push(`${input('-stream_loop', '-1', '-i', music)}${musicChain(frames, fps, dips)}${voice ? `,volume=${bedGain}dB[b]` : '[m]'}`);
    if (voice) graph.push(`[b][key]sidechaincompress=${VOICE_MIX.duck}[m]`);
    mix.push('[m]');
  }
  graph.push(`${mix.join('')}amix=inputs=${mix.length}:normalize=0:duration=first,alimiter=limit=0.891:level=disabled[a]`);
  // one filter thread: a final's sound and picture are the same bytes on every run
  return [...inputs, '-filter_complex_threads', '1', '-filter_complex', graph.join(';'), '-map', '0:v', '-map', '[a]',
    '-c:a', 'aac', '-b:a', voice ? '256k' : '128k', '-ar', String(MUSIC.rate), '-ac', '2'];
}

const ffmpeg = (args) => run(FFMPEG, ['-hide_banner', '-nostdin', ...args], { maxBuffer: 1 << 24 })
  .catch((e) => fail('FFMPEG_FAILED', e.message.trim().split('\n').slice(-3).join(' ')));

export const readJson = (file) => readJsonFile(file, fail);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.gif': 'image/gif', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.xhtml': 'application/xhtml+xml',
};
/** The film's page and the project, on 127.0.0.1 only: /film/ is this package's film folder, /project/ the project's
 *  film.json, brand.json, logo and lifts. Anything else in the project is a 404, since any program on this machine can ask
 *  and a saved login may sit there; so is a path that leaves its folder, by .., by an encoded slash or through a symlink.
 *  The Host check stops a web page that points its own domain at 127.0.0.1 from reading the project. */
export async function serve(project, edit) {
  const roots = { film: await realpath(FILM), project: await realpath(project) };
  const read = (name) => readJson(join(roots.project, name)).catch(() => null);
  const real = (path) => realpath(join(roots.project, String(path))).catch(() => null);
  const [film, brand] = [edit ?? await read('film.json'), await read('brand.json')];
  const files = await Promise.all(['film.json', 'brand.json', ...(brand?.logo ? [brand.logo] : [])].map(real)), lifts = await real(film?.lifts ?? 'lifts');
  const shared = (file) => files.includes(file) || (lifts?.startsWith(roots.project + sep) && file.startsWith(lifts + sep) && !/[\\/]\./.test(file.slice(lifts.length)));
  const server = createServer(async (req, res) => {
    if (req.headers.host !== `127.0.0.1:${server.address().port}`) { res.writeHead(403).end(); return; }
    let file, body;
    try {
      const [, root, path] = /^\/(film|project)\/(.+)$/s.exec(decodeURIComponent(req.url.split('?')[0]));
      file = await realpath(join(roots[root], path));
      if (!file.startsWith(roots[root] + sep) || (root === 'project' && !shared(file))) throw new Error('not shared');
      body = edit && root === 'project' && path === 'film.json' ? Buffer.from(JSON.stringify(edit)) : await readFile(file);
    } catch { res.writeHead(404).end(); return; }
    // Only this package's scripts run: nothing a project holds (a lift's markup, a logo) can run one or open a frame.
    const policy = `script-src http://${req.headers.host}/film/; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'`;
    res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-store',
      'content-security-policy': policy, 'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff' }).end(body);
  });
  await new Promise((ok, no) => { server.once('error', no).listen(0, '127.0.0.1', ok); });
  return server;
}

const launchChrome = () => startChrome({ args: CHROME_ARGS,
  handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false /* onStop ends it */ }).catch((e) => fail('CHROME_LAUNCH', `${e.message.split('\n')[0]} (install Google Chrome, or set CHROME to a Chrome or Chromium binary)`));

/** Runs `clean`, which must not wait for anything, then exits when this process is told to stop. The exit takes this
 *  process's own Chrome along; without a handler, a signal would end the process and leave Chrome running. */
function onStop(clean) {
  for (const [signal, n] of [['SIGINT', 2], ['SIGTERM', 15], ['SIGHUP', 1]]) process.on(signal, () => { clean(signal); process.exit(128 + n); });
}

// A hung Chrome never resolves, so the main process ends itself after WATCHDOG_MS without progress. The parent owns the
// workers' clocks (captureAll): a stalled machine can hold a worker's own timer off for minutes.
function watchdog() {
  let timer;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => { console.error(`product-demo: RENDER_TIMEOUT: no progress for ${WATCHDOG_MS / 1000} s`); process.exit(1); }, WATCHDOG_MS);
    timer.unref(); // a hung Chrome call still holds the loop open; a failed render must not wait 30 s to exit
  };
  alive();
  return { alive, stop: () => clearTimeout(timer) };
}

async function openFilm(browser, url, origin, dpr, alive = () => {}) {
  const context = await browser.newContext({ viewport: null });
  const problems = [];
  let wake;
  const woke = new Promise((ok) => { wake = ok; });
  const problem = (reason, detail) => { problems.push([reason, detail]); wake(); };
  // The film must be self-contained: nothing may leave 127.0.0.1.
  await context.route((u) => u.origin !== origin, (route) => { problem('NETWORK_ESCAPE', route.request().url()); return route.abort(); });
  const page = await context.newPage();
  alive();
  page.on('pageerror', (e) => problem('FILM_JS_ERROR', e.message));
  page.on('response', (r) => { if (r.status() >= 400) problem('FILM_ASSET_MISSING', `${r.status()} ${r.url()}`); });
  page.on('requestfailed', (r) => { if (r.url().startsWith(origin)) problem('FILM_ASSET_MISSING', `${r.failure()?.errorText} ${r.url()}`); });
  const check = () => { if (problems.length) fail(...problems[0]); };
  // The session that captures must own the emulation: an override set by another session is invisible to it.
  const cdp = await context.newCDPSession(page);
  // scale: dpr. Page.captureScreenshot on an emulated page re-emulates it at its physical size for each capture
  // (scale = dpr on headless's DSF-1 screen) and puts these params back after. Without the same scale here, a page
  // frame that beats that switch rasters the new sample in the other configuration, and the capture differs by a
  // few levels on curves, blurs and shadow edges under load.
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEW.width, height: VIEW.height, deviceScaleFactor: dpr, mobile: false, scale: dpr });
  // A layer drawn once (backgrounds.mjs: its blurred world): while it builds, the page lays that layer out alone and
  // asks for the frame, a capture like any other, as PNG bytes in base64.
  await page.exposeFunction('__filmFrame', async () => (await capture(cdp, dpr)).toString('base64'));
  await page.goto(url, { waitUntil: 'load', timeout: WATCHDOG_MS }).catch((e) => { check(); fail('FILM_LOAD', e.message); });
  alive();
  // Fail fast: a build error (__film.error) or the first page error ends the wait, not its timeout.
  await Promise.race([
    page.waitForFunction(() => typeof window.__film?.seek === 'function' || window.__film?.error, null, { timeout: FILM_BUILD_MS }).catch(() => {}),
    woke,
  ]);
  check();
  const head = await page.evaluate(() => ({ error: window.__film?.error ? String(window.__film.error) : null, seek: typeof window.__film?.seek === 'function' }));
  if (head.error) fail('FILM_JS_ERROR', head.error);
  if (!head.seek) fail('FILM_CONTRACT', 'window.__film.seek is not a function after load');
  alive();
  const film = await page.evaluate(async () => {
    const bad = [];
    await document.fonts.ready;
    for (const f of document.fonts) { // every declared face, used yet or not
      await f.load().catch(() => {});
      if (f.status !== 'loaded') bad.push(['FONT_NOT_LOADED', `"${f.family}" ${f.weight} ${f.style}`]);
    }
    // Every lifted part lives in an open shadow root: scan the document and each root, recursively.
    const roots = [document];
    for (let k = 0; k < roots.length; k++) for (const el of roots[k].querySelectorAll('*')) if (el.shadowRoot) roots.push(el.shadowRoot);
    const urls = new Set();
    const imgs = [];
    for (const root of roots) {
      for (const el of root.querySelectorAll('*')) {
        const cs = getComputedStyle(el);
        for (const v of [cs.backgroundImage, cs.maskImage, cs.borderImageSource, cs.listStyleImage]) {
          for (const m of v.matchAll(/url\("([^"]+)"\)/g)) urls.add(m[1]);
        }
      }
      for (const i of root.querySelectorAll('image')) urls.add(new URL(i.href.baseVal, location.href).href);
      imgs.push(...root.querySelectorAll('img:not([data-lift-inert])')); // inert sibling clones carry no src (lift.mjs)
    }
    const decode = (img, src) => img.decode().catch(() => bad.push(['IMAGE_DECODE_FAILED', String(src).slice(0, 160)]));
    await Promise.all([
      ...imgs.map((img) => decode(img, img.currentSrc || img.src || '(no src)')),
      ...[...urls].map((u) => { const img = new Image(); img.src = u; return decode(img, u); }),
    ]);
    const { duration, fps, beats, poster, lift, cues, degraded } = window.__film;
    return { duration, fps, beats, poster, degraded, bad, lift: lift ?? null, cues };
  });
  check();
  alive();
  if (film.bad.length) fail(film.bad[0][0], film.bad.map(([, d]) => d).join(' | '));
  if (!(film.duration > 0 && Number.isFinite(film.duration))) fail('FILM_CONTRACT', `duration=${film.duration}`);
  if (!(film.fps > 0)) fail('FILM_CONTRACT', `fps=${film.fps}`);
  const n = Math.round(film.duration * film.fps);
  const frameOk = (f) => Number.isInteger(f) && f >= 0 && f < n;
  if (!film.beats.every((b) => frameOk(b.f))) fail('FILM_CONTRACT', `beats ${JSON.stringify(film.beats.map((b) => b.f))} (integer frames in 0..${n - 1})`);
  if (!frameOk(film.poster)) fail('FILM_CONTRACT', `poster ${film.poster} (an integer frame in 0..${n - 1})`);
  // Raster reset before a seek: Chrome keeps raster tiles of non-promoted content across seeks, and a small transform
  // change can skip the re-raster, so a capture could show the previous sample's pixels. Drawing one blank 1x1 frame at
  // another scale drops those tiles. Neither half alone is enough.
  // The body comes back in the same task as the seek: a page frame between the two would raster the previous sample.
  const fresh = async (t) => {
    await page.evaluate(() => { document.documentElement.dataset.rasterReset = document.body.style.display; document.body.style.display = 'none'; });
    await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: { x: 0, y: 0, width: 1, height: 1, scale: 1 } })
      .catch((e) => fail('CAPTURE_FAILED', `raster reset: ${e.message}`));
    await page.evaluate(async (t) => {
      document.body.style.display = document.documentElement.dataset.rasterReset;
      delete document.documentElement.dataset.rasterReset;
      await window.__film.seek(t);
    }, t)
      .catch((e) => fail('SEEK_THREW', `t=${t.toFixed(6)}: ${e.message.split('\n')[0]}`));
    check();
  };
  // Moves on without a reset, for a sample that follows its neighbour: Chrome then keeps a tile only while its content sits
  // within a tenth of a pixel of where it was drawn. That is half the work of a capture, and no difference anyone can see.
  const seek = async (t) => {
    await page.evaluate(async (t) => { await window.__film.seek(t); }, t).catch((e) => fail('SEEK_THREW', `t=${t.toFixed(6)}: ${e.message.split('\n')[0]}`));
    check();
  };
  // Viewport boxes of every element with a transform (or translate, scale, rotate) set, document and open shadow
  // roots, in document order. A batch of frames is one round trip: [[t0, t1], ...] -> [[boxes at t0, boxes at t1], ...].
  const motion = (batch) => page.evaluate(async (batch) => {
    const boxes = () => {
      const out = [];
      const walk = (root) => {
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) walk(el.shadowRoot);
          if (!(el.style?.transform || el.style?.translate || el.style?.scale || el.style?.rotate || el.getAttribute('transform'))) continue;
          const r = el.getBoundingClientRect();
          out.push(r.width * r.height > 0 ? [r.left, r.top, r.right, r.bottom] : null);
        }
      };
      walk(document);
      return out;
    };
    const res = [];
    for (const ts of batch) {
      const at = [];
      for (const t of ts) { await window.__film.seek(t); at.push(boxes()); }
      res.push(at);
    }
    return res;
  }, batch).then((x) => { check(); return x; }, (e) => fail('SEEK_THREW', `t=${batch[0][0].toFixed(3)}..: ${e.message.split('\n')[0]}`));
  return { cdp, film, fresh, seek, motion };
}

// png + optimizeForSpeed (fast zlib): lossless, 3.5x faster than the default png. A sample that is averaged with others can
// be a JPEG at quality 100: it costs Chrome a quarter less, and the average hides its rounding.
async function capture(cdp, dpr, format = 'png') {
  const { data } = await cdp.send('Page.captureScreenshot', { format, optimizeForSpeed: true, ...(format === 'jpeg' ? { quality: 100 } : {}) })
    .catch((e) => fail('CAPTURE_FAILED', e.message));
  const buf = Buffer.from(data, 'base64');
  // Every capture: a lost DPR override must fail, never pass at another size.
  const w = Math.round(VIEW.width * dpr), h = Math.round(VIEW.height * dpr);
  const dims = format === 'jpeg' ? jpegSize(buf) : pngSize(buf);
  if (!dims || dims[0] !== w || dims[1] !== h) fail('CAPTURE_SIZE', `got ${dims}, want ${w}x${h}`);
  return buf;
}

// Chrome occasionally returns an RGBA PNG between opaque frames. A pixel format change
// resets FFmpeg's temporal filters, dropping samples. Normalize only the affected captures.
export function opaquePng(buf) {
  if (buf[25] !== 6) return buf;
  return execFileSync(FFMPEG, ['-nostdin', '-v', 'error', '-f', 'image2pipe', '-c:v', 'png', '-i', '-',
    '-frames:v', '1', '-pix_fmt', 'rgb24', '-c:v', 'png', '-compression_level', '1', '-f', 'image2pipe', '-'],
    { input: buf, maxBuffer: 128 * 1024 * 1024 });
}

function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

/** The size in a JPEG's frame header (SOF0 to SOF2), found by stepping over the segments before it. */
export function jpegSize(buf) {
  if (buf.length < 4 || buf.readUInt16BE(0) !== 0xffd8) return null;
  for (let at = 2; at + 9 <= buf.length && buf[at] === 0xff; at += 2 + buf.readUInt16BE(at + 2)) {
    if (buf[at + 1] >= 0xc0 && buf[at + 1] <= 0xc2) return [buf.readUInt16BE(at + 7), buf.readUInt16BE(at + 5)];
  }
  return null;
}

const ffprobe = (file, args) => run(FFPROBE, ['-v', 'error', ...args, '-of', 'json', file]).then((r) => JSON.parse(r.stdout));

/** A finished film is what it should be: every frame, its size and its sound, end to end. */
async function checkFilm(file, { w, h, fps, frames }) {
  const { streams } = await ffprobe(file, ['-count_frames', '-show_entries', 'stream=codec_type,codec_name,width,height,pix_fmt,r_frame_rate,nb_read_frames,duration'])
    .catch((e) => fail('OUTPUT_BAD', `${basename(file)}: ${e.message.split('\n')[0]}`));
  const v = streams.find((x) => x.codec_type === 'video') ?? {}, a = streams.find((x) => x.codec_type === 'audio') ?? {};
  const ok = v.codec_name === 'h264' && v.width === w && v.height === h && v.pix_fmt === 'yuv420p' && v.r_frame_rate === `${fps}/1` && Number(v.nb_read_frames) === frames
    && a.codec_name === 'aac' && Math.abs(Number(a.duration) - frames / fps) <= 1 / fps;
  if (!ok) fail('OUTPUT_BAD', `${basename(file)}: ${JSON.stringify(streams)}`);
}

// The frames between a worker's ffmpeg and the encoder: raw, so neither end spends time packing them or starts a decoder.
const raw = (w, h, fps) => ['-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-video_size', `${w}x${h}`, '-framerate', String(fps),
  '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv'];

// Worker mode (spawned by captureAll): says "next", gets a part on stdin, says "part <lo>" once its raw frames are on disk.
async function worker(job) {
  onStop(() => {});
  const beat = () => process.stdout.write('\n'); // progress for the parent's watchdog (captureAll)
  let browser;
  try {
    const orders = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
    browser = await launchChrome();
    beat();
    const f = await openFilm(browser, job.url, job.origin, job.dpr, beat);
    const { fps } = job;
    const graph = (k) => (job.master
      ? `[0:v]${averageChain(k, fps)},split=2[a][b];[a]${yuv(DELIVERY.w, DELIVERY.h)}[d];[b]${yuv(MASTER.w, MASTER.h)}[m]`
      : `[0:v]${averageChain(k, fps)},${yuv(DELIVERY.w, DELIVERY.h)}[d]`);
    let before = null; // the last part while its ffmpeg ends: the next part's captures need not wait for it
    for (;;) {
      process.stdout.write('next\n');
      const { value, done } = await orders.next();
      if (done) break;
      const part = JSON.parse(value), format = part.k > 1 ? 'jpeg' : 'png';
      // -threads 1 on the decoder: less memory, and one core instead of all of them next to Chrome
      const ff = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps * part.k), '-c:v', format === 'jpeg' ? 'mjpeg' : 'png', '-threads', '1', '-i', '-',
        '-filter_complex', graph(part.k), '-map', '[d]', '-f', 'rawvideo', part.seg, ...(part.master ? ['-map', '[m]', '-f', 'rawvideo', part.master] : [])],
      { stdio: ['pipe', 'ignore', 'pipe'] });
      let ffErr = '';
      ff.stderr.on('data', (d) => { ffErr = (ffErr + d).slice(-4000); });
      ff.stdin.on('error', () => {}); // EPIPE surfaces through the exit code below
      const ffDone = new Promise((ok) => { ff.on('close', (code, sig) => ok(code ?? sig)); ff.on('error', (e) => { ffErr += e.message; ok(-1); }); });
      for (let i = part.lo; i < part.hi; i += 1) {
        for (let n = 0; n < part.k; n += 1) {
          // A reset opens each part, so a part's pixels never depend on what this Chrome drew before it.
          await f[i === part.lo && n === 0 ? 'fresh' : 'seek'](sampleTime(i, n, { fps, sub: part.k, shutter: job.shutter }));
          const buf = await capture(f.cdp, job.dpr, format);
          beat();
          if (!ff.stdin.write(format === 'png' ? opaquePng(buf) : buf)) await Promise.race([once(ff.stdin, 'drain').catch(() => {}), ffDone]);
          if (ff.exitCode !== null) fail('FFMPEG_FAILED', `exited early: ${ffErr.trim()}`);
        }
      }
      ff.stdin.end();
      await before;
      before = ffDone.then((code) => {
        if (code !== 0) fail('FFMPEG_FAILED', `exit ${code}: ${ffErr.trim()}`);
        process.stdout.write(`part ${part.lo}\n`);
      });
      before.catch(() => {}); // thrown where it is awaited
    }
    await before;
    process.exit(0); // takes its Chrome along (playwright kills it on exit): a graceful close costs 4 to 5 s
  } catch (e) {
    console.error(printable(`product-demo: ${explain(e)}`));
    // Close Chrome (bounded: a hung one never answers) so it is not orphaned once this process is gone.
    await Promise.race([browser?.close(), sleep(5000)]).catch(() => {});
    process.exit(1); // an open Chrome or ffmpeg would otherwise keep a failed worker alive
  }
}

/** SIGKILLs pid and every process below it (Chrome puts itself in its own process group, so a group kill
 *  would miss it). Read the tree first: once a parent dies its children get another one. Windows has no ps: there only
 *  pid itself ends, and its Chrome can stay behind. */
function killTree(pid) {
  if (!pid) return; // it never started; process.kill(0) would end this whole process group
  const kids = new Map();
  let ps;
  try { ps = execFileSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' }); } catch { ps = ''; } // then the worker alone
  for (const l of ps.split('\n').filter((l) => l.trim())) {
    const [c, p] = l.trim().split(/\s+/).map(Number);
    kids.set(p, [...(kids.get(p) ?? []), c]);
  }
  const all = [pid];
  for (let k = 0; k < all.length; k++) all.push(...(kids.get(all[k]) ?? []));
  for (const p of all) { try { process.kill(p, 'SIGKILL'); } catch {} }
}

// One x264 encode fed while the film is captured: `args` after the raw frames (input 0), and each segment's frames
// piped in as soon as it and all before it exist, then handed to `fed`. `at(f)` is a promise of the part that starts at frame f.
// While it has frames to take, an encoder that takes none for `limit` ms has stalled.
export async function encodeLive({ w, h, fps, frames, key, at, args, fed = () => {}, limit = TOOL_MS }) {
  const enc = spawn(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...raw(w, h, fps), '-i', '-', ...args], { stdio: ['pipe', 'ignore', 'pipe'] });
  KIDS.add(enc);
  let err = '';
  enc.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
  enc.stdin.on('error', () => {}); // EPIPE surfaces through the exit code
  const done = new Promise((ok) => { enc.on('close', (code, sig) => { KIDS.delete(enc); ok(code ?? sig); }); enc.on('error', (e) => { err += e.message; ok(-1); }); });
  const ended = done.then((code) => fail('FFMPEG_FAILED', `encoder exited early (${code}): ${err.trim()}`));
  ended.catch(() => {});
  let timer, stall;
  const stalled = new Promise((_, no) => { stall = no; });
  stalled.catch(() => {});
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => { enc.kill('SIGKILL'); stall(new Fail(`FFMPEG_FAILED: the encoder took nothing for ${limit / 1000} s`)); }, limit); };
  for (let f = 0; f < frames;) {
    const part = await Promise.race([at(f), ended]);
    const src = createReadStream(part[key], { highWaterMark: 1 << 20 });
    const out = new Promise((ok, no) => { src.on('error', no).on('end', ok); });
    alive();
    src.on('data', alive).pipe(enc.stdin, { end: false });
    await Promise.race([out, ended, stalled]);
    await fed(part);
    clearTimeout(timer);
    f = part.hi;
  }
  alive();
  enc.stdin.end();
  const code = await Promise.race([done, stalled]);
  clearTimeout(timer);
  if (code !== 0) fail('FFMPEG_FAILED', err.trim().split('\n').slice(0, 3).join(' ') || `encoder exit ${code}`);
}

/** Removes the work folders of renders that were killed outright. One whose process still runs is another render's. */
export async function clearDead(out) {
  for (const name of await readdir(out).catch(() => [])) {
    const pid = Number(/^\.work-(\d+)$/.exec(name)?.[1]);
    if (!pid) continue;
    let dead = pid === process.pid;
    try { process.kill(pid, 0); } catch (e) { dead = e.code === 'ESRCH'; }
    if (dead) await rm(join(out, name), { recursive: true, force: true });
  }
}

// The captures: `jobs` workers, their launches 300 ms apart (Chromes started together can hang), each given the next part when
// it asks. The parent times each worker: no progress line on its stdout for WATCHDOG_MS kills the worker with its Chrome and
// ffmpeg, and a fresh one takes over what it had in hand, at most twice; any other failure ends the render with its reason.
export async function captureAll(jobs, parts, job, work, onPart, { program = SELF, limit = WATCHDOG_MS } = {}) {
  const todo = parts.map((p) => ({ ...p, seg: join(work, `${p.lo}.yuv`), master: job.master ? join(work, `${p.lo}-master.yuv`) : null }));
  const starting = new Set(); // workers that have not asked for a part yet
  let left = parts.length;
  await Promise.all(Array.from({ length: Math.min(jobs, parts.length) }, async (_, w) => {
    await sleep(300 * w);
    for (let attempt = 1; todo.length; attempt++) {
      const mine = [];
      const { code, err } = await new Promise((ok) => {
        const p = spawn(process.execPath, [program, '--worker', JSON.stringify(job)], { stdio: ['pipe', 'pipe', 'pipe'] });
        KIDS.add(p);
        starting.add(p);
        p.stdin.on('error', () => {}); // a worker that is gone shows in its exit code
        let err = '', timer, hung = false;
        const alive = () => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            hung = true;
            err += `product-demo: WORKER_TIMEOUT: no progress for ${limit / 1000} s\n`;
            killTree(p.pid);
          }, limit);
        };
        alive();
        let said = '';
        p.stdout.on('data', (d) => {
          alive();
          const lines = (said + d).split('\n');
          said = lines.pop();
          for (const line of lines) {
            if (line === 'next') {
              starting.delete(p);
              if (!todo.length) { p.stdin.end(); continue; }
              mine.push(todo.shift());
              p.stdin.write(`${JSON.stringify(mine.at(-1))}\n`);
            } else if (line.startsWith('part ')) {
              onPart(...mine.splice(mine.findIndex((x) => x.lo === Number(line.slice(5))), 1));
              if (!--left) for (const late of starting) killTree(late.pid); // the film needs nothing more from them
            }
          }
        });
        p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
        p.on('error', (e) => { clearTimeout(timer); KIDS.delete(p); ok({ code: -1, err: `cannot start a worker: ${e.message}` }); });
        p.on('close', (code) => { clearTimeout(timer); KIDS.delete(p); starting.delete(p); ok({ code: hung ? 3 : code, err }); });
      });
      if (!left || (code === 0 && !mine.length)) return;
      if (code === 3 && attempt < 3) {
        todo.unshift(...mine);
        console.warn(`product-demo: worker ${w} stopped answering, often because the computer is busy; capturing its frames again. Render one film at a time`);
        continue;
      }
      const m = /^product-demo: (\w+): (.*)/m.exec(err);
      if (m) fail(m[1], m[2]);
      fail('WORKER_FAILED', `exit ${code}: ${err.trim().split('\n').pop() ?? ''}`);
    }
  }));
}

/** The song a film gets when it names none: the same one each time for a project, so its draft and its film match. */
export async function bundledSong(project) {
  const dir = join(import.meta.dirname, 'music'), songs = (await readdir(dir)).filter((f) => f.endsWith('.m4a')).sort();
  return join(dir, songs[createHash('sha256').update(project).digest().readUInt32BE(0) % songs.length]);
}

const OPTIONS = {
  cut: { type: 'string' },
  project: { type: 'string' }, stills: { type: 'boolean' }, draft: { type: 'boolean' }, master: { type: 'boolean' }, music: { type: 'string' }, voice: { type: 'string' },
  jobs: { type: 'string' }, dpr: { type: 'string' }, sub: { type: 'string' }, worker: { type: 'string' },
};
async function options() {
  let a;
  try { a = parseArgs({ options: OPTIONS }).values; } catch (e) { fail('ARGS', e.message); }
  if (a.worker) return a;
  if (!a.project) fail('ARGS', '--project <dir> is missing');
  const project = resolve(a.project);
  a.out = join(project, 'out');
  let edit = project;
  if (a.cut !== undefined) {
    if (!/^polish-[\w-]+\/[1-3]$/.test(a.cut) || a.stills) fail('ARGS', 'invalid review folder');
    edit = join(a.out, a.cut);
    if (await realpath(edit) !== join(await realpath(project), 'out', a.cut) || !(await lstat(join(edit, 'film.json'))).isFile()) {
      fail('OUT_LINK', 'Review files must stay inside the project');
    }
    a.out = join(edit, 'out');
  }
  const [film] = await Promise.all([readJson(join(edit, 'film.json')), readJson(join(project, 'brand.json'))]), style = film?.style;
  if (!isStyle(style)) fail('STYLE_UNKNOWN', `film.json style: ${JSON.stringify(style)}, not one of ${Object.keys(STYLES).join(', ')}`);
  // One density for a whole film: the edges of still text differ between two, so a change part way would show as a twitch.
  const dpr = a.draft ? 2 / 3 : a.stills ? 1 : Number(a.dpr ?? (a.master ? 1.5 : 1)), sub = a.draft ? 1 : Number(a.sub ?? STYLES[style].sub);
  if (!a.draft && !(dpr >= 1 && dpr <= 4)) fail('ARGS', `--dpr ${a.dpr} (1 to 4)`);
  if (!(Number.isInteger(sub) && sub >= 1 && sub <= 64 && (sub & (sub - 1)) === 0)) fail('ARGS', `--sub ${a.sub} (a power of two, 1 to 64)`);
  const asked = a.jobs !== undefined ? Number(a.jobs) : Math.min(16, Math.floor(availableParallelism() / 2) + 1);
  if (!(Number.isInteger(asked) && asked >= 1 && asked <= 16)) fail('ARGS', `--jobs ${a.jobs} (1 to 16)`);
  const jobs = Math.min(asked, Math.max(1, Math.floor(memoryMB() * MEMORY_SHARE / workerMB(dpr))));
  if (a.music !== undefined && film.soundtrack) fail('ARGS', 'film.json has a song of its own: leave out --music, or take "soundtrack" out of film.json');
  if (a.music === undefined && !film.soundtrack && !a.stills) {
    a.music = await bundledSong(resolve(a.project));
    console.log(`music: ${basename(a.music)}, which comes with Product Demo (--music <file> plays your own)`);
  }
  const sound = async (key) => {
    if (a[key] === undefined) return null;
    const file = resolve(a[key]);
    if (key === 'voice' && (await stat(file).catch(() => null))?.isDirectory()) return { folder: file };
    await access(file).catch(() => fail(`${key.toUpperCase()}_MISSING`, `no file at ${file}`));
    const { streams, format } = await ffprobe(file, ['-show_entries', 'stream=codec_type:format=duration']).catch(() => ({ streams: [], format: {} }));
    if (!streams.some((x) => x.codec_type === 'audio') || !(Number(format.duration) > 0)) fail(`${key.toUpperCase()}_MISSING`, `${file} holds no sound ffmpeg can read`);
    return { file, seconds: Number(format.duration) };
  };
  if (!a.stills) for (const bin of [FFMPEG, FFPROBE]) await run(bin, ['-version']).catch(() => fail('FFMPEG_MISSING', `cannot run ${bin} (install ffmpeg, or set FFMPEG and FFPROBE to its two programs)`));
  return { ...a, film, style, shutter: STYLES[style].shutter, dpr, sub, jobs, music: await sound('music'), voice: await sound('voice') };
}

const slug = (s) => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Deletes the pictures an earlier `stills` left in a folder, known by their names, and nothing else in it. */
export async function clearStills(dir) {
  if ((await lstat(dir).catch(() => null))?.isSymbolicLink()) return;
  const made = /^\d{2}\.\d{3}-[\p{L}\p{N}-]*\.png$/u;
  for (const f of await readdir(dir, { withFileTypes: true }).catch(() => [])) if (f.isFile() && made.test(f.name)) await rm(join(dir, f.name));
}

async function main() {
  const t0 = performance.now();
  const a = await options();
  if (a.worker) return worker(JSON.parse(a.worker));
  const { film, style, shutter, dpr, sub, jobs, music, voice } = a;
  const project = resolve(a.project), out = a.out, work = join(out, `.work-${process.pid}`);
  // through a link, files outside the project would be replaced and deleted
  for (const dir of [out, join(out, 'stills')]) if ((await lstat(dir).catch(() => null))?.isSymbolicLink()) fail('OUT_LINK', `${dir} is a link: remove it, so the film is written inside the project`);
  onStop((signal) => {
    for (const p of KIDS) killTree(p.pid);
    if (!a.stills) rmSync(work, { recursive: true, force: true, maxRetries: 3 });
    console.error(`product-demo: STOPPED: ended by ${signal} before the film was done`);
  });
  // The song and the lines are checked before any picture is made.
  const plan = a.stills ? null : await soundOf(project, film, { song: film.soundtrack ? await readJson(join(project, 'song.json')) : null, music, voice, lead: VOICE_MIX.leadS, fail });
  const server = await serve(project, film).catch((e) => fail('PROJECT_MISSING', e.message));
  const origin = `http://127.0.0.1:${server.address().port}`, url = `${origin}/film/${style}.html`;
  let browser;
  try {
    browser = await launchChrome();
    const wd = watchdog();
    const page = await openFilm(browser, url, origin, dpr, wd.alive);
    const { duration, fps, beats, poster, cues, degraded, lift } = page.film;
    if (voice?.file && VOICE_MIX.leadS + voice.seconds + VOICE_MIX.tailS > duration) {
      fail('VOICE_LONG', `the voice runs ${voice.seconds.toFixed(2)} s: from ${VOICE_MIX.leadS} s it needs to end ${VOICE_MIX.tailS} s before the film does (${duration.toFixed(2)} s); lengthen the shots or cut the script`);
    }
    for (const d of degraded) console.warn(printable(`product-demo: DEGRADED: ${d} is shown as a flat image`));
    // Text rasterizes differently across Chrome versions and platforms: render where the parts were lifted.
    const here = { chrome: browser.version(), platform: `${process.platform}-${process.arch}` };
    if (lift && (lift.chrome !== here.chrome || lift.platform !== here.platform)) {
      fail('LIFT_PLATFORM_MISMATCH', `captured on Chrome ${lift.chrome} ${lift.platform}, rendering on Chrome ${here.chrome} ${here.platform}: run product-demo capture again here`);
    }

    if (a.stills) {
      const dir = join(out, 'stills');
      await clearStills(dir);
      await mkdir(dir, { recursive: true });
      for (const { name, eye, f } of beats) {
        await page.fresh(f / fps);
        const file = `${(f / fps).toFixed(3).padStart(6, '0')}-${slug(name)}.png`;
        await writeFile(join(dir, file), await capture(page.cdp, dpr));
        console.log(printable(`${file}\n    ${eye}`));
        wd.alive();
      }
      console.log(`${beats.length} stills in ${dir}`);
      return;
    }

    // Sub-frames per frame, from how far its boxes move while the shutter is open.
    const frames = Math.round(duration * fps), ks = sub === 1 ? Array(frames).fill(1) : [];
    while (ks.length < frames) {
      wd.alive();
      const batch = Array.from({ length: Math.min(30, frames - ks.length) }, (_, j) => [0, sub - 1].map((s) => sampleTime(ks.length + j, s, { fps, sub, shutter })));
      for (const [b0, b1] of await page.motion(batch)) ks.push(kFor(maxShift(b0, b1), sub));
    }
    wd.stop();
    browser.close().catch(() => {}); // not waited for, as in a worker
    browser = null;
    const captures = ks.reduce((x, y) => x + y, 0);
    console.log(`${frames} frames (${duration.toFixed(1)} s), ${captures} captures on ${jobs} worker${jobs > 1 ? 's' : ''}`);

    await clearDead(out);
    await mkdir(work, { recursive: true });
    let sound;
    if (plan) {
      const { file, log } = await mixFilm(plan, cues, { frames, fps, seed: 'product-demo', work }).catch((e) => fail('FFMPEG_FAILED', e.message.trim().split('\n').slice(-3).join(' ')));
      for (const { code, detail } of mixFindings(log)) console.warn(printable(`product-demo: ${code}: ${detail}`));
      console.log(`sound mixed: ${log.lufs.toFixed(1)} LUFS, peak ${log.peak.toFixed(1)} dB`);
      sound = ['-i', file, '-map', '0:v', '-map', '1:a', '-c:a', 'copy'];
    } else {
      // Every effect is a little quieter under a voice.
      const trim = voice ? 10 ** (UNDER_VOICE_DB / 20) : 1, sfx = join(work, 'sfx.wav');
      await writeFile(sfx, wav(synth(cues.map((c) => ({ ...c, gain: c.gain * trim })), { seconds: frames / fps, fps, rate: MUSIC.rate, seed: 'product-demo' }), MUSIC.rate));
      sound = audioArgs({ frames, fps, sfx, music: music?.file, voice: voice?.file, dips: ducks(cues), bedGain: music && voice ? await bedDb(music.file, frames / fps) : 0 });
    }
    // x264 on more than one thread is not repeatable under load. A draft takes the speed instead. On a launch film "faster"
    // is as close to the frames as "slow" (SSIM 0.994) in a third of the time, for a fifth more bytes.
    const x264 = (crf) => ['-c:v', 'libx264', '-profile:v', 'high', '-preset', a.draft ? 'veryfast' : 'faster', '-crf', String(crf), ...(a.draft ? [] : ['-threads', '1']),
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-movflags', '+faststart'];

    // The encodes run beside the captures: a part's segment goes to them once every part before it has.
    const slots = new Map();
    const slot = (f) => {
      if (!slots.has(f)) { let ok; const promise = new Promise((r) => { ok = r; }); slots.set(f, { promise, resolve: ok }); }
      return slots.get(f);
    };
    const films = [{ ...DELIVERY, key: 'seg', file: a.draft ? 'draft.mp4' : 'film.mp4', rate: [...DELIVERY_AQ, '-maxrate', DELIVERY.maxrate, '-bufsize', DELIVERY.bufsize] },
      ...(a.master ? [{ ...MASTER, key: 'master', file: 'film-master.mp4', rate: [] }] : [])];
    const holds = (part) => poster >= part.lo && poster < part.hi;
    let cover;
    const encodes = Promise.all(films.map(({ w, h, crf, key, file, rate }) => encodeLive({ w, h, fps, frames, key, at: (f) => slot(f).promise,
      fed: (part) => (holds(part) ? null : rm(part[key])), args: [...sound, ...x264(crf), ...rate, join(work, file)] })));
    let done = 0, told = 0;
    const onPart = (part) => {
      if (holds(part)) cover = part;
      slot(part.lo).resolve(part);
      done += part.hi - part.lo;
      if (done / frames >= told + 0.1) { told = done / frames; console.log(`${Math.round(100 * told)} %`); }
    };
    await Promise.race([encodes.then(() => new Promise(() => {})),
      captureAll(jobs, partsOf(ks), { url, origin, dpr, fps, shutter, master: Boolean(a.master) }, work, onPart)]);
    await encodes;
    const files = films.map((x) => x.file);
    for (const x of films) await checkFilm(join(work, x.file), { ...x, fps, frames });
    if (!a.draft) {
      await ffmpeg(['-y', ...raw(DELIVERY.w, DELIVERY.h, fps), '-i', cover.seg, '-vf', `select='eq(n\\,${poster - cover.lo})',format=rgb24`, '-frames:v', '1', '-update', '1', join(work, 'poster.png')]);
      files.push('poster.png');
    }
    for (const file of files) { await rename(join(work, file), join(out, file)); console.log(join(out, file)); }
    console.log(`rendered in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  } finally {
    for (const p of KIDS) killTree(p.pid);
    browser?.close().catch(() => {});
    server.close();
    if (!a.stills) await rm(work, { recursive: true, force: true });
  }
}

// realpath: macOS /tmp and similar symlinks would otherwise make the CLI silently do nothing
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (!process.argv.includes('--worker')) for (const out of [process.stdout, process.stderr]) out.on('error', () => {}); // as in cli.mjs; a worker must end with its parent
  main().catch((e) => {
    console.error(printable(`product-demo: ${explain(e)}`));
    process.exitCode = 1;
  }).finally(() => process.exit()); // an exit takes a Chrome that is still closing with it
}
