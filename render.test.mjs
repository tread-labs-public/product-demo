// node --test: the sample plan, the ffmpeg chains, the page's server, and one real film rendered twice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MUSIC, audioArgs, averageChain, captureAll, clearDead, clearStills, encodeLive, explain, kFor, maxShift, musicChain, opaquePng, readJson, runsOfK, sampleTime, serve, shares, splitByK } from './render.mjs';
import { synth, wav } from './film/template/sfx.mjs';

const FFMPEG = process.env.FFMPEG || 'ffmpeg', FFPROBE = process.env.FFPROBE || 'ffprobe';
const PROJECT = join(import.meta.dirname, 'test/fixtures/launch');
const temp = () => realpathSync(mkdtempSync(join(tmpdir(), 'product-demo-')));

test('sub-frame times: inside the open shutter, increasing, their mean at its middle', () => {
  for (let i = 0; i < 120; i++) {
    const ts = Array.from({ length: 8 }, (_, s) => sampleTime(i, s, { fps: 30, sub: 8, shutter: 0.5 }));
    for (const t of ts) assert.ok(t >= i / 30 && t <= i / 30 + 0.5 / 30);
    for (let s = 1; s < 8; s++) assert.ok(ts[s] > ts[s - 1]);
    assert.ok(Math.abs(ts.reduce((x, y) => x + y, 0) / 8 - (i / 30 + 0.25 / 30)) < 1e-12);
  }
});

test('averageChain: frame i = mean of its own 8 sub-frames, none from neighbours', () => {
  // 24 sub-frames with gray 10*j -> mean(0..70)=35, mean(80..150)=115, mean(160..230)=195.
  // The naive tmix=frames=8,framestep=8 gives [0, 45, 125]: it bleeds.
  const src = execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i',
    "color=black:s=32x18:r=240,format=rgb24,geq=r='10*N':g='10*N':b='10*N'", '-frames:v', '24', '-f', 'image2pipe', '-c:v', 'png', '-']);
  const out = execFileSync(FFMPEG, ['-v', 'error', '-f', 'image2pipe', '-framerate', '240', '-c:v', 'png', '-i', '-',
    '-vf', `${averageChain(8, 30)},format=rgb24`, '-f', 'rawvideo', '-'], { input: src });
  const px = 32 * 18 * 3;
  assert.deepEqual(Array.from({ length: out.length / px }, (_, k) => out[k * px]), [35, 115, 195]);
});

test('K plan: the next power of two of the ghost spacing in delivery px, clamped to sub', () => {
  // dCss: shift between the first and last of `sub` samples (7/8 of the window at sub 8), in 1920 stage px.
  const stage = (deliveryPx) => ((deliveryPx * 7) / 8) * (1920 / 1280);
  assert.equal(kFor(0, 8), 1);
  assert.equal(kFor(stage(0.9), 8), 1);
  assert.equal(kFor(stage(1.1), 8), 2);
  assert.equal(kFor(stage(3), 8), 4);
  assert.equal(kFor(stage(5), 8), 8);
  assert.equal(kFor(stage(100), 8), 8);
  assert.equal(kFor(stage(100), 2), 2);
  assert.equal(kFor(stage(100), 1), 1);
});

test('maxShift: the furthest any edge moved, and a box that is not there at both times is left out', () => {
  assert.equal(maxShift([[0, 0, 10, 10], [5, 5, 9, 9]], [[1, 0, 10, 10], [5, 5, 9, 2]]), 7);
  assert.equal(maxShift([null, [0, 0, 1, 1]], [[90, 0, 1, 1], null]), 0);
  assert.equal(maxShift([[0, 0, 1, 1]], [[0, 0, 1, 1], [50, 0, 1, 1]]), 0);
  assert.equal(maxShift([], []), 0);
});

test('split by summed K: contiguous ranges cover every frame once, each within one max K of the mean', () => {
  const ks = [8, 8, 8, 8, 1, 1, 1, 1, 2, 2, 4, 8, 8, 1, 1, 1];
  const total = ks.reduce((x, y) => x + y, 0);
  for (const jobs of [1, 2, 3, 6, 16, 40]) {
    const r = splitByK(ks, jobs);
    assert.ok(r.length >= 1 && r.length <= Math.min(jobs, ks.length), `${jobs} jobs: ${r.length} ranges`);
    assert.equal(r[0][0], 0);
    assert.equal(r.at(-1)[1], ks.length);
    r.forEach(([lo, hi], j) => { assert.ok(hi > lo); if (j) assert.equal(lo, r[j - 1][1]); });
    for (const [lo, hi] of r) assert.ok(ks.slice(lo, hi).reduce((x, y) => x + y, 0) <= total / jobs + 8, `${jobs} jobs: [${lo}, ${hi})`);
  }
});

test('shares: every frame once, 8 ranges a job dealt in turn, so a slow stretch of the film is every worker\'s', () => {
  const ks = Array.from({ length: 480 }, (_, i) => [8, 8, 8, 1, 2, 4][i % 6]);
  const total = ks.reduce((x, y) => x + y, 0);
  for (const jobs of [1, 2, 6, 7]) {
    const s = shares(ks, jobs);
    assert.equal(s.length, jobs);
    const all = s.flat().sort((a, b) => a[0] - b[0]);
    assert.equal(all.length, jobs * 8);
    assert.equal(all[0][0], 0);
    assert.equal(all.at(-1)[1], ks.length);
    all.forEach(([lo, hi], j) => { assert.ok(hi > lo); if (j) assert.equal(lo, all[j - 1][1]); });
    s.forEach((share, w) => share.forEach((r, c) => assert.deepEqual(r, all[c * jobs + w], `job ${w} has every ${jobs}th range`)));
    for (const share of s) {
      const sum = share.reduce((x, [lo, hi]) => x + ks.slice(lo, hi).reduce((y, k) => y + k, 0), 0);
      assert.ok(Math.abs(sum - total / jobs) <= 8 * 8, `${jobs} jobs: a share of ${sum} sub-frames, the even one is ${total / jobs}`);
    }
  }
  // frames 120..239 as a slow shot
  const slow = shares(ks, 6).map((share) => share.reduce((x, [lo, hi]) => x + Math.max(0, Math.min(hi, 240) - Math.max(lo, 120)), 0));
  assert.equal(slow.reduce((x, y) => x + y, 0), 120);
  for (const n of slow) assert.ok(n >= 10 && n <= 30, `slow frames per worker ${slow}`);
  assert.deepEqual(shares([4, 4, 4], 6), [[[0, 1]], [[1, 2]], [[2, 3]]], 'fewer frames than jobs: a worker a frame');
});

test('sample runs split on changes inside the assigned range only', () => {
  const ks = [4, 4, 2, 2, 1, 4, 4];
  assert.deepEqual(runsOfK(ks, 1, 6), [[1, 2], [2, 4], [4, 5], [5, 6]]);
  assert.deepEqual(runsOfK(ks, 2, 2), []);
});

test('averaging each sample once matches the original eight-sample encode', () => {
  const samples = [[40], [80, 120], [160, 170, 180, 190, 200, 210, 220, 230]];
  const average = (grays, k) => execFileSync(FFMPEG, ['-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
    '-video_size', '32x18', '-framerate', String(30 * k), '-i', '-', '-vf', `${averageChain(k, 30)},format=rgb24`,
    '-f', 'rawvideo', '-'], { input: Buffer.concat(grays.map((g) => Buffer.alloc(32 * 18 * 3, g))) });
  const original = average(samples.flatMap((gs) => gs.flatMap((g) => Array(8 / gs.length).fill(g))), 8);
  const current = Buffer.concat(samples.map((gs) => average(gs, gs.length)));
  assert.deepEqual(current, original);
  assert.deepEqual(samples.map((_, i) => current[i * 32 * 18 * 3]), [40, 100, 195]);
});

test('musicChain: -7 dB from the start, then a half-cosine that ends on the film\'s last frame', () => {
  // A constant 0.5 through the chain, as doubles: sample n must be 0.5 x G x w(n).
  const frames = 60, end = frames * (MUSIC.rate / 30), d = MUSIC.fadeS * MUSIC.rate, n0 = end - d, G = 10 ** (MUSIC.gainDb / 20);
  const out = execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc=0.5|0.5:s=${MUSIC.rate}:d=5`, '-af', musicChain(frames, 30),
    '-f', 'f64le', '-c:a', 'pcm_f64le', '-'], { maxBuffer: 1 << 26 });
  const s = new Float64Array(out.buffer, out.byteOffset, out.length / 8);
  assert.equal(s.length, end * 2, 'stereo, cut at the last frame');
  const w = (n) => (n < n0 ? 1 : 0.5 * (1 + Math.cos(Math.PI * (n - n0) / d)));
  for (let n = 0; n < end; n += 1) for (const ch of [0, 1]) assert.ok(Math.abs(s[2 * n + ch] - 0.5 * G * w(n)) < 1e-7, `n ${n} ch ${ch}: ${s[2 * n + ch]}`);
});

test('musicChain: a dip of MUSIC.duck.db under each frame it is given, back to the bed after it', () => {
  const h = 15 * (MUSIC.rate / 30), { db, holdS, outS } = MUSIC.duck;
  const out = execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', `aevalsrc=1|1:s=${MUSIC.rate}:d=7`, '-af', musicChain(210, 30, [15]),
    '-f', 'f64le', '-c:a', 'pcm_f64le', '-'], { maxBuffer: 1 << 26 });
  const s = new Float64Array(out.buffer, out.byteOffset, out.length / 8), G = 10 ** (MUSIC.gainDb / 20), at = (n) => s[2 * n] / G;
  assert.ok(Math.abs(at(h - 2000) - 1) < 1e-6, 'the bed before the dip');
  assert.ok(Math.abs(at(h + 100) - 10 ** (db / 20)) < 1e-6, `${db} dB under the hit: ${at(h + 100)}`);
  assert.ok(Math.abs(at(Math.round(h + (holdS + 5 * outS) * MUSIC.rate)) - 1) < 0.01, 'back to the bed');
});

test('audioArgs: effects alone, with music (a short mono file, looped), with a voice, with both: AAC stereo for the whole film', () => {
  const dir = temp();
  try {
    const f = (n) => join(dir, n), frames = 90, fps = 30;
    writeFileSync(f('sfx.wav'), wav(synth([{ f: 3, sound: 'click', gain: 0.3, pan: 0 }, { f: 40, sound: 'impact', gain: 0.32, pan: 0, duck: true }], { seconds: frames / fps, fps, rate: MUSIC.rate, seed: 'x' }), MUSIC.rate));
    execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=220:r=44100:d=1', '-ac', '1', f('music.wav')]);
    execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=500:r=22050:d=1.5', '-ac', '1', f('voice.wav')]);
    const level = (file, from) => { // the mean volume of half a second
      const { stderr } = spawnSync(FFMPEG, ['-nostats', '-ss', String(from), '-t', '0.5', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
      return Number(/mean_volume: (-?[\d.]+) dB/.exec(stderr)[1]);
    };
    const mix = (name, o) => {
      execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', `color=black:s=64x36:r=${fps}:d=${frames / fps}`, ...audioArgs({ frames, fps, sfx: f('sfx.wav'), dips: [40], ...o }), '-c:v', 'libx264', '-preset', 'ultrafast', f(name)]);
      const a = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=codec_name,sample_rate,channels,duration', '-of', 'json', f(name)])).streams;
      assert.equal(a.length, 1);
      assert.deepEqual([a[0].codec_name, a[0].sample_rate, a[0].channels], ['aac', '48000', 2], name);
      assert.ok(Math.abs(a[0].duration - frames / fps) < 0.002, `${name}: ${a[0].duration} s`);
      return f(name);
    };
    const music = f('music.wav'), voice = f('voice.wav');
    const alone = mix('a.mp4', {}), bed = mix('b.mp4', { music }), spoken = mix('c.mp4', { voice }), both = mix('d.mp4', { music, voice, bedGain: 0 });
    assert.ok(level(alone, 0.6) < -60, 'no sound between the effects');
    assert.ok(level(bed, 0.6) > -35, 'the music plays');
    assert.ok(level(bed, 1.7) > -45, 'past its own end: it loops');
    assert.ok(level(spoken, 0.6) > -25 && level(spoken, 2.2) < -45, 'the voice plays, then ends');
    assert.ok(level(both, 2.2) > -40, 'the music plays on after the voice');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('mixed RGB and RGBA subframes keep the full frame count', () => {
  const ff = (args, input) => execFileSync(FFMPEG, ['-v', 'error', ...args], { input });
  const png = (fmt) => ff(['-f', 'lavfi', '-i', 'color=red@0.95:s=16x16,format=' + fmt,
    '-frames:v', '1', '-c:v', 'png', '-f', 'image2pipe', '-']);
  const rgb = png('rgb24'), rgba = png('rgba');
  assert.equal(rgba[25], 6);
  assert.equal(opaquePng(rgb), rgb);
  const frames = [rgb, rgba, rgb, rgb, rgba, rgb].map(opaquePng);
  assert.ok(frames.every(frame => frame[25] === 2));
  const decoded = ff(['-f', 'image2pipe', '-framerate', '60', '-c:v', 'png', '-i', '-',
    '-vf', averageChain(2, 30), '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], Buffer.concat(frames));
  assert.equal(decoded.length, 3 * 16 * 16 * 3);
});

// http.request sends the path as it is written; fetch would fold the dots away first.
const get = (port, path, host = `127.0.0.1:${port}`) => new Promise((ok, no) => {
  request({ host: '127.0.0.1', port, path, headers: { host } }, (res) => { let body = ''; res.on('data', (d) => { body += d; }).on('end', () => ok({ status: res.statusCode, body, headers: res.headers })); }).on('error', no).end();
});

test('serve: the film folder and the project files a film uses, nothing else, on 127.0.0.1 alone', async () => {
  const dir = temp(), project = join(dir, 'project');
  mkdirSync(join(project, 'lifts'), { recursive: true });
  mkdirSync(join(dir, 'project-two'));
  writeFileSync(join(dir, 'secret.txt'), 'SECRET');
  writeFileSync(join(dir, 'project-two', 'secret.txt'), 'SECRET');
  writeFileSync(join(project, 'lifts', 'a b.json'), '{}');
  writeFileSync(join(project, 'film.json'), '{}');
  writeFileSync(join(project, 'brand.json'), '{"logo":"art/logo.svg"}');
  mkdirSync(join(project, 'art'));
  for (const f of ['auth.json', 'capture.json', '.env', 'art/logo.svg', 'art/other.svg', 'lifts/.env']) writeFileSync(join(project, f), 'SECRET');
  symlinkSync(join(project, 'auth.json'), join(project, 'lifts', 'login.json'));
  symlinkSync(join(dir, 'secret.txt'), join(project, 'link.txt'));
  symlinkSync(dir, join(project, 'lifts', 'up'));
  symlinkSync(join(project, 'lifts', 'a b.json'), join(project, 'lifts', 'inside.json'));
  const server = await serve(project), { port, address } = server.address();
  try {
    assert.equal(address, '127.0.0.1');
    const page = await get(port, '/film/launch.html?x=1');
    assert.equal(page.status, 200);
    assert.equal(page.headers['cross-origin-resource-policy'], 'same-origin');
    assert.equal(page.headers['content-security-policy'], `script-src http://127.0.0.1:${port}/film/; connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'`);
    assert.equal((await get(port, '/project/lifts/a%20b.json')).body, '{}');
    for (const path of ['film.json', 'brand.json', 'art/logo.svg']) assert.equal((await get(port, `/project/${path}`)).status, 200, path);
    assert.equal((await get(port, '/project/lifts/inside.json')).status, 200, 'a link that stays inside is fine');
    for (const path of ['/project/auth.json', '/project/capture.json', '/project/.env', '/project/lifts/.env', '/project/lifts/login.json', '/project/art/other.svg', '/', '/project', '/project/', '/project/lifts', '/package.json', '/render.mjs', '/other/x', '/project/../secret.txt', '/project/%2e%2e/secret.txt', '/project/..%2fsecret.txt',
      '/project/%2e%2e%2fproject-two%2fsecret.txt', '/project/lifts/../../secret.txt', '/project/link.txt', '/project/lifts/up/secret.txt', '/film/../package.json', '/film/..%2fpackage.json', '/film/%2e%2e/render.mjs',
      `/project/${encodeURIComponent(join(dir, 'secret.txt'))}/../../../secret.txt`, '/project/a%00b', '/project/%E0%A4%A', '/project//etc/hosts', '//etc/hosts']) {
      const r = await get(port, path);
      assert.equal(r.status, 404, path);
      assert.equal(r.body, '', path);
    }
    assert.equal((await get(port, '/project/film.json', 'evil.example')).status, 403, 'another host name');
    writeFileSync(join(project, 'film.json'), '{"lifts":"."}');
    const wide = await serve(project);
    try { assert.equal((await get(wide.address().port, '/project/auth.json')).status, 404, 'a film cannot name the whole project as its lifts'); } finally { wide.close(); }
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});

test('readJson: a byte order mark is fine; missing, unreadable and malformed are told apart', async () => {
  const dir = temp(), file = (name, text) => { writeFileSync(join(dir, name), text); return join(dir, name); };
  try {
    assert.deepEqual(await readJson(file('bom.json', '\uFEFF{"a":1}')), { a: 1 });
    await assert.rejects(readJson(join(dir, 'none.json')), /^Error: FILE_MISSING: no file at /);
    await assert.rejects(readJson(dir), /^Error: FILE_UNREADABLE: .*it is a folder/);
    await assert.rejects(readJson(file('bad.json', '{"a":')), /^Error: BAD_JSON: .*bad\.json: /);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('clearStills: only the pictures stills made go', async () => {
  const dir = temp();
  try {
    for (const name of ['02.480-title-in.png', '14.000-día.png', 'mine.png', '02.480-notes.txt', '2.4-old.png']) writeFileSync(join(dir, name), '');
    mkdirSync(join(dir, '03.000-kept.png'));
    await clearStills(dir);
    assert.deepEqual(readdirSync(dir).sort(), ['02.480-notes.txt', '03.000-kept.png', '2.4-old.png', 'mine.png']);
    await clearStills(join(dir, 'none'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a file the system refuses is OUT_WRITE, not a fault in the program', () => {
  assert.match(explain(Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC', path: '/x' })), /^OUT_WRITE: ENOSPC/);
  assert.match(explain(new Error('x')), /^UNEXPECTED: /);
});

test('a worker that hangs is replaced, and its finished parts are neither made nor handed on again', { timeout: 60_000 }, async () => {
  const dir = temp(), program = join(dir, 'worker.mjs'), log = join(dir, 'log'), handed = [];
  writeFileSync(program, `import { appendFileSync, readFileSync } from 'node:fs';
    const { parts } = JSON.parse(readFileSync(process.argv[3], 'utf8'));
    appendFileSync(${JSON.stringify(log)}, parts.map((p) => p.lo).join() + '\\n');
    console.log('part ' + parts[0].lo);
    if (parts.length > 1) setInterval(() => {}, 1000);`);
  try {
    await captureAll([[[0, 4], [4, 8]]], Array(8).fill(1), {}, dir, (part) => handed.push(part.lo), { program, limit: 1500 });
    assert.deepEqual([handed, readFileSync(log, 'utf8')], [[0, 4], '0,4\n4\n']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an encoder that stops taking frames ends the render with a reason', { timeout: 60_000 }, async () => {
  const dir = temp(), seg = join(dir, 'seg.mkv'), pipe = join(dir, 'never');
  try {
    execFileSync(FFMPEG, ['-v', 'error', '-f', 'lavfi', '-i', 'color=black:s=640x360:r=30', '-frames:v', '30', '-pix_fmt', 'yuv420p', '-c:v', 'ffv1', seg]);
    execFileSync('mkfifo', [pipe]); // an input nobody ever writes to
    const film = { w: 640, h: 360, fps: 30, frames: 30, key: 'seg', at: async () => ({ seg, lo: 0, hi: 30 }) };
    await assert.rejects(encodeLive({ ...film, args: ['-f', 's16le', '-i', pipe, join(dir, 'x.mp4')], limit: 1000 }), /FFMPEG_FAILED: the encoder took nothing for 1 s/);
    await encodeLive({ ...film, args: ['-c:v', 'libx264', join(dir, 'ok.mp4')] });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a new render clears the work of a dead one, never of one that still runs', async () => {
  const dir = temp(), dead = spawnSync(process.execPath, ['-e', '']).pid;
  try {
    for (const name of [`.work-${dead}`, `.work-${process.ppid}`, 'mine']) mkdirSync(join(dir, name));
    await clearDead(dir);
    assert.deepEqual(readdirSync(dir).sort(), [`.work-${process.ppid}`, 'mine']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a project whose out folder is a link is refused, and nothing behind the link is touched', () => {
  const dir = temp(), other = temp();
  try {
    cpSync(PROJECT, dir, { recursive: true });
    mkdirSync(join(other, 'stills'));
    mkdirSync(join(other, '.work'));
    symlinkSync(other, join(dir, 'out'));
    for (const mode of ['--stills', '--draft']) {
      const r = spawnSync(process.execPath, [join(import.meta.dirname, 'render.mjs'), '--project', dir, mode], { encoding: 'utf8', timeout: 120_000 });
      assert.match(r.stderr, /^product-demo: OUT_LINK: /);
    }
    assert.deepEqual(readdirSync(other).sort(), ['.work', 'stills']);
  } finally { for (const d of [dir, other]) rmSync(d, { recursive: true, force: true }); }
});

// The title, the hero and the end card, at one capture scale and two samples a frame, so it stays quick.
test('a real film: its length, size and sound, no blank frame, and the same frames from a second render', { timeout: 900_000 }, () => {
  const dir = temp();
  try {
    cpSync(PROJECT, dir, { recursive: true });
    const film = JSON.parse(readFileSync(join(PROJECT, 'film.json'), 'utf8'));
    film.shots = { hero: film.shots.hero };
    film.captions = [{ text: 'It fills and finishes.', accent: 'finishes', in: [0.2, 0.3], out: [2.4, 0.2] }];
    film.type.headline.entrance = 'mask';
    writeFileSync(join(dir, 'film.json'), JSON.stringify(film));
    const render = (...more) => {
      const r = spawnSync(process.execPath, [join(import.meta.dirname, 'render.mjs'), '--project', dir, '--jobs', '1', '--dpr', '1', '--sub', '2', ...more], { encoding: 'utf8', cwd: tmpdir(), timeout: 420_000 });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      return execFileSync(FFMPEG, ['-v', 'error', '-i', join(dir, 'out/film.mp4'), '-map', '0:v', '-f', 'framemd5', '-'], { encoding: 'utf8' });
    };
    const first = render('--master');
    assert.deepEqual(readdirSync(join(dir, 'out')).sort(), ['film-master.mp4', 'film.mp4', 'poster.png'], 'the work folder is gone');
    const probe = (f) => JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_name,width,height,nb_read_frames,duration', '-of', 'json', join(dir, 'out', f)])).streams;
    for (const [file, w, h] of [['film.mp4', 1280, 720], ['film-master.mp4', 1920, 1080]]) {
      const [v, a] = probe(file);
      assert.deepEqual([v.codec_name, v.width, v.height, Number(v.nb_read_frames), a.codec_name], ['h264', w, h, 302, 'aac'], file); // 3.3 + 3 + 4.6 - 0.7 - 0.15 s
      assert.ok(Math.abs(a.duration - 10.05) < 0.05, `${file}: ${a.duration} s of sound`);
    }
    const gray = execFileSync(FFMPEG, ['-v', 'error', '-i', join(dir, 'out/film.mp4'), '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 });
    for (let k = 0; k < 302; k += 1) {
      const px = gray.subarray(k * 2304, (k + 1) * 2304);
      assert.ok(Math.max(...px) - Math.min(...px) > 12, `frame ${k} is blank`);
    }
    const md5 = (text) => text.split('\n').filter((l) => /^0,/.test(l));
    assert.equal(md5(first).length, 302);
    assert.ok(new Set(md5(first).map((l) => l.split(',').at(-1))).size > 200, 'the film moves');
    assert.deepEqual(md5(render()), md5(first));
    assert.ok(!readdirSync(join(dir, 'out')).some((f) => f.startsWith('.work')));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
