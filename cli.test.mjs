import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { STYLES, rulesOf } from './film/template/styles.mjs';

const FIXTURE = join(import.meta.dirname, 'test/fixtures/launch');
const cli = (args, env = {}) => spawnSync(process.execPath, [join(import.meta.dirname, 'cli.mjs'), ...args], { encoding: 'utf8', cwd: tmpdir(), timeout: 420_000 /* a draft on a machine with no graphics card */, env: { ...process.env, ...env } });
const fails = (args, line, env) => {
  const r = cli(args, env);
  assert.equal(r.status, 1, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
  assert.match(r.stderr, line);
  assert.equal(r.stderr.trim().split('\n').length, 1, `one line, no stack: ${r.stderr}`);
  return r;
};
const project = (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'product-demo-cli-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(FIXTURE, dir, { recursive: true });
  const edit = (file, change) => { const p = join(dir, file), x = JSON.parse(readFileSync(p, 'utf8')); change(x); writeFileSync(p, JSON.stringify(x)); };
  return { dir, edit };
};

test('help and version', () => {
  assert.match(cli(['--help']).stdout, /product-demo render <dir>/);
  assert.equal(cli([]).stdout, cli(['--help']).stdout);
  assert.equal(cli(['--version']).stdout.trim(), JSON.parse(readFileSync(join(import.meta.dirname, 'package.json'), 'utf8')).version);
});

test('a wrong command line is one USAGE line', () => {
  fails(['--master'], /^product-demo: USAGE: name a command first/);
  fails(['make', 'x'], /^product-demo: USAGE: no command "make" \(commands: init, capture/);
  fails(['constructor', 'x'], /^product-demo: USAGE: no command/);
  fails(['lint'], /^product-demo: USAGE: product-demo lint takes one folder/);
  fails(['lint', 'a', 'b'], /^product-demo: USAGE: product-demo lint takes one folder/);
  fails(['draft', 'a', '--master'], /^product-demo: USAGE: product-demo draft has no --master/);
  fails(['render', 'a', '--loud'], /^product-demo: USAGE: Unknown option '--loud'/);
});

test('review, revision and offline modes stay distinct and narration needs explicit consent', () => {
  for (const modes of [['--offline', '--polish'], ['--qc', '--offline'], ['--polish', '--qc']]) {
    fails(['draft', FIXTURE, ...modes], /USAGE: Choose one/);
  }
  fails(['render', FIXTURE, '--brief', 'test'], /USAGE: Use --brief with --polish/);
  fails(['draft', FIXTURE, '--share-script'], /USAGE: Use --share-script with --polish/);
  fails(['render', FIXTURE, '--polish', '--share-script', '--no-voice'], /USAGE: Use --share-script with --polish/);
});

test('init copies the example, and never writes into a folder that holds files', (t) => {
  const { dir } = project(t), fresh = join(dir, 'new', 'film');
  assert.equal(cli(['init', fresh]).status, 0);
  for (const f of ['film.json', 'brand.json', 'capture.json', 'app', '.gitignore']) assert.ok(existsSync(join(fresh, f)), f);
  fails(['init', fresh], /^product-demo: NOT_EMPTY: /);
  fails(['init', join(fresh, 'film.json')], /^product-demo: INIT_FAILED: .* is a file/);
  symlinkSync(join(dir, 'nowhere'), join(dir, 'broken'));
  fails(['init', join(dir, 'broken')], /^product-demo: INIT_FAILED: /);
  const odd = join(dir, "it's $HOME");
  mkdirSync(odd);
  writeFileSync(join(odd, '.DS_Store'), '');
  const { status, stdout } = cli(['init', odd]);
  assert.equal(status, 0);
  if (process.platform !== 'win32') assert.equal(execFileSync('sh', ['-c', `printf %s ${/^next: npx product-demo capture (.+)$/m.exec(stdout)[1]}`], { encoding: 'utf8' }), odd, 'the path works as typed');
});

test('every style has a page, rules, and an example that init copies whole', async (t) => {
  const { dir } = project(t);
  for (const style of Object.keys(STYLES)) {
    const { validate, lint } = await rulesOf(style), at = join(dir, `new-${style}`);
    assert.ok(typeof validate === 'function' && typeof lint === 'function' && existsSync(join(import.meta.dirname, `film/${style}.html`)), style);
    const r = cli(['init', at, '--style', style]);
    assert.equal(r.status, 0, r.stderr);
    const film = JSON.parse(readFileSync(join(at, 'film.json'), 'utf8'));
    assert.equal(film.style, style);
    assert.deepEqual(validate(film), [], style);
    assert.ok(existsSync(join(at, 'app/index.html')) && !existsSync(join(at, 'styles')), style);
  }
  fails(['init', join(dir, 'x'), '--style', 'loud'], /^product-demo: USAGE: no style "loud" \(styles: launch, pro-max, signal, pixel-ember\)/);
  fails(['lint', dir, '--style', 'signal'], /^product-demo: USAGE: product-demo lint has no --style/);
});

test('init from a read-only package makes files you can edit', (t) => {
  const { dir } = project(t), pkg = join(dir, 'pkg');
  for (const f of ['cli.mjs', 'package.json', 'capture', 'film', 'examples/tasks']) cpSync(join(import.meta.dirname, f), join(pkg, f), { recursive: true });
  const all = readdirSync(join(pkg, 'examples'), { recursive: true }).map((f) => join(pkg, 'examples', f)).reverse();
  for (const f of all) chmodSync(f, statSync(f).mode & ~0o222);
  try {
    const r = spawnSync(process.execPath, [join(pkg, 'cli.mjs'), 'init', join(dir, 'mine')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    for (const f of ['.', ...readdirSync(join(dir, 'mine'), { recursive: true })]) assert.ok(statSync(join(dir, 'mine', f)).mode & 0o200, f);
  } finally { for (const f of all.reverse()) chmodSync(f, 0o755); }
});

test('lint: a good project passes; each broken one says what is wrong and exits 1', (t) => {
  const { dir, edit } = project(t);
  assert.equal(cli(['lint', dir]).stdout, 'lint: 0 errors, 0 warnings\n');
  fails(['lint', join(dir, 'nowhere')], /^product-demo: PROJECT_MISSING: no folder at /);
  const says = (re) => assert.match(fails(['lint', dir], /^product-demo: LINT: \d+ errors?, \d+ warnings?$/m).stdout, re);
  edit('brand.json', (b) => { b.accent = 'orange'; b.url = 'two words'; });
  says(/error BRAND_SCHEMA: brand\.json accent: "orange", not a colour[^]*error BRAND_SCHEMA: brand\.json url/);
  edit('brand.json', (b) => { b.accent = '#4fc3f7'; b.url = 'a.example'; b.logo = 'gone.svg'; });
  says(/error BRAND_LOGO: brand\.json logo: no file "gone\.svg"/);
  symlinkSync(join(FIXTURE, 'logo.svg'), join(dir, 'link.svg'));
  edit('brand.json', (b) => { b.logo = 'link.svg'; });
  says(/error BRAND_LOGO: .*points outside the project/);
  edit('brand.json', (b) => { b.logo = null; });
  edit('film.json', (f) => { f.shots.hero.layout.entrance = 'scan'; });
  says(/error VOCAB_GAP in "hero": layout\.entrance: "scan"/);
  edit('film.json', (f) => { f.shots.hero.layout.entrance = 'whip'; f.type.headline.size = 40; });
  says(/error PHONE_LEGIBLE/);
  edit('film.json', (f) => { f.type.headline.size = 80; });
  rmSync(join(dir, 'lifts'), { recursive: true });
  says(/error LIFTS_MISSING: .*run product-demo capture/);
  mkdirSync(join(dir, 'lifts'));
  writeFileSync(join(dir, 'lifts/lift-report.json'), '{"lifts":{"../../x":{"mode":"lift"}}}');
  fails(['lint', dir], /^product-demo: LIFTS_BROKEN: a lift has a wrong name/);
  mkdirSync(join(dir, 'lifts/a'));
  writeFileSync(join(dir, 'lifts/a/parts.json'), '{}');
  writeFileSync(join(dir, 'lifts/lift-report.json'), '{"lifts":{"a":{"mode":"lift"}}}');
  fails(['lint', dir], /^product-demo: LIFTS_BROKEN: a parts\.json/);
  rmSync(join(dir, 'lifts'), { recursive: true });
  edit('film.json', (f) => { f.style = 'loud'; });
  says(/error STYLE_UNKNOWN: film\.json style: "loud", not one of launch, pro-max, signal, pixel-ember/);
  edit('film.json', (f) => { f.style = 'launch'; f['\u001b[31mred'] = 1; });
  assert.ok(!cli(['lint', dir]).stdout.includes('\u001b'), 'no terminal code from a project file');
  writeFileSync(join(dir, 'film.json'), '{\n "id": hunter2 }');
  assert.doesNotMatch(fails(['lint', dir], /^product-demo: BAD_JSON: .*film\.json: not valid JSON at line 2/).stderr, /hunter2/);
  rmSync(join(dir, 'film.json'));
  fails(['lint', dir], /^product-demo: FILE_MISSING: .*film\.json/);
});

test('render: a missing program, sound file or lift match is one clear line, and leaves no work behind', { timeout: 120_000 }, (t) => {
  const { dir, edit } = project(t);
  fails(['render', dir, '--no-voice'], /^product-demo: FFMPEG_MISSING: cannot run \/nowhere\/ffmpeg \(install ffmpeg/, { FFMPEG: '/nowhere/ffmpeg' });
  fails(['stills', dir], /^product-demo: CHROME_LAUNCH: .*install Google Chrome, or set CHROME/, { CHROME: '/nowhere/chrome' });
  fails(['render', dir, '--no-voice', '--music', 'none.mp3'], /^product-demo: MUSIC_MISSING: no file at .*none\.mp3/);
  fails(['render', dir, '--voice', join(dir, 'film.json')], /^product-demo: VOICE_MISSING: .*holds no sound/);
  writeFileSync(join(dir, 'logo.svg'), 'not an image');
  fails(['stills', dir], /^product-demo: FILM_JS_ERROR: BRAND_LOGO: "logo\.svg" is not an image/);
  cpSync(join(FIXTURE, 'logo.svg'), join(dir, 'logo.svg'));
  edit('lifts/lift-report.json', (r) => { r.chrome = '1.2.3.4'; r.platform = 'plan9-mips'; });
  fails(['stills', dir], /^product-demo: LIFT_PLATFORM_MISMATCH: captured on Chrome 1\.2\.3\.4 plan9-mips.*run product-demo capture again/);
  assert.ok(!existsSync(join(dir, 'out')) || !readdirSync(join(dir, 'out')).some((f) => f.startsWith('.work')));
});

test('render needs a voiceover, or --no-voice', (t) => {
  const { dir } = project(t);
  fails(['render', dir], /^product-demo: VOICE_NEEDED: .*Ask the user.*ElevenLabs.*may not be as good.*--built-in.*--voice <file>.*--no-voice/);
  fails(['render', dir, '--voice', 'a.mp3', '--no-voice'], /^product-demo: USAGE: use --voice or --no-voice/);
  mkdirSync(join(dir, 'voice'));
  writeFileSync(join(dir, 'voice/takes.json'), '{}');
  fails(['render', dir], /^product-demo: VOICE_LINES: the folder has 0 recordings/); // what product-demo voice recorded is used unasked
});

test('a film with no song of its own gets one that comes with the package, the same each time', async () => {
  const { bundledSong } = await import('./render.mjs'), song = await bundledSong('/a/film');
  assert.ok(existsSync(song));
  assert.equal(await bundledSong('/a/film'), song);
  assert.ok(new Set(await Promise.all(Array.from({ length: 40 }, (_, i) => bundledSong(`/a/film-${i}`)))).size > 5);
});

test('a film page checks brand.json itself, and a frame in a lift reaches no server', { timeout: 120_000 }, async (t) => {
  const { dir, edit } = project(t);
  const stills = () => new Promise((ok) => { execFile(process.execPath, [join(import.meta.dirname, 'render.mjs'), '--project', dir, '--stills'], (e, out, err) => ok({ status: e ? 1 : 0, err })); });
  let calls = 0;
  const server = createServer((s) => { calls += 1; s.destroy(); }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const { shots } = JSON.parse(readFileSync(join(dir, 'film.json'), 'utf8')), file = join(dir, 'lifts', Object.values(shots)[0].start, 'markup.xhtml');
  const markup = readFileSync(file, 'utf8'), end = markup.lastIndexOf('</');
  writeFileSync(file, `${markup.slice(0, end)}<iframe src="http://127.0.0.1:${server.address().port}/" style="display:none"/>${markup.slice(end)}`);
  const r = await stills();
  assert.equal(r.status, 0, r.err);
  assert.equal(calls, 0);
  edit('brand.json', (b) => { b.accent = null; });
  assert.match((await stills()).err, /^product-demo: FILM_JS_ERROR: BRAND_SCHEMA: brand\.json accent/);
});

test('stills and draft: one picture per beat and a preview, in the project only', { timeout: 900_000 }, (t) => {
  const { dir } = project(t);
  mkdirSync(join(dir, 'out/stills'), { recursive: true });
  for (const f of ['00.500-old.png', 'mine.png']) writeFileSync(join(dir, 'out/stills', f), '');
  const words = readFileSync(join(dir, 'brand.json'), 'utf8');
  writeFileSync(join(dir, 'brand.json'), '{}');
  fails(['stills', dir], /^product-demo: LINT: /);
  assert.deepEqual(readdirSync(join(dir, 'out/stills')), ['mine.png'], 'no old picture is left to be taken for a new one, and a file of yours stays');
  rmSync(join(dir, 'out/stills/mine.png'));
  const other = mkdtempSync(join(tmpdir(), 'product-demo-'));
  t.after(() => rmSync(other, { recursive: true, force: true }));
  mkdirSync(join(other, 'out/stills'), { recursive: true });
  writeFileSync(join(other, 'out/stills/mine.png'), '');
  assert.equal(cli(['stills', other]).status, 1);
  assert.ok(existsSync(join(other, 'out/stills/mine.png')), 'a folder that is no project keeps its files');
  writeFileSync(join(dir, 'brand.json'), words);
  const stills = cli(['stills', dir]);
  assert.equal(stills.status, 0, stills.stderr);
  const names = readdirSync(join(dir, 'out/stills'));
  assert.equal(names.length, 21);
  assert.ok(names.includes('00.933-title-title.png'), names.join(' '));
  writeFileSync(join(dir, 'out/draft.qc.json'), '{"pass":true}');
  const draft = cli(['draft', dir, '--offline']);
  assert.equal(draft.status, 0, draft.stderr);
  assert.match(draft.stdout, /^music: music-\d+\.m4a/m);
  assert.match(draft.stderr, /VOICE_NEEDED: the film has no voiceover\. Ask the user/);
  assert.deepEqual(readdirSync(join(dir, 'out')).sort(), ['draft.mp4', 'stills']);
});

test('a kill of product-demo alone stops the render, its workers and their Chromes, and removes the work folder', { timeout: 150_000, skip: process.platform === 'win32' }, async (t) => {
  const { dir } = project(t), busy = () => existsSync(join(dir, 'out')) && readdirSync(join(dir, 'out')).some((f) => f.startsWith('.work'));
  const child = spawn(process.execPath, [join(import.meta.dirname, 'cli.mjs'), 'draft', dir], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  let err = '', started;
  child.stderr.on('data', (d) => { err += d; });
  const working = new Promise((ok) => { started = ok; }), closed = once(child, 'close');
  child.stdout.on('data', (d) => { if (/captures on/.test(d)) started(); });
  await Promise.race([working, closed]);
  // every process below product-demo, once a worker has its Chrome
  const below = () => {
    const rows = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' }).split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(.*)/.exec(l)).filter(Boolean);
    const all = [{ pid: String(child.pid), command: '' }];
    for (let k = 0; k < all.length; k += 1) all.push(...rows.filter((r) => r[2] === all[k].pid).map((r) => ({ pid: r[1], command: r[3] })));
    return all.slice(1);
  };
  let tree = [];
  for (let k = 0; k < 100 && !(tree.some((p) => p.command.includes('--worker')) && tree.some((p) => p.command.includes('--headless'))); k += 1) { await sleep(100); tree = below(); }
  assert.ok(tree.some((p) => p.command.includes('--headless')) && busy(), 'the render is under way');
  child.kill('SIGTERM');
  assert.equal((await closed)[0], 143);
  assert.match(err, /^product-demo: STOPPED: ended by SIGTERM/m);
  assert.ok(!busy());
  const alive = () => tree.filter(({ pid }) => { try { process.kill(Number(pid), 0); return true; } catch { return false; } });
  for (let k = 0; k < 50 && alive().length; k += 1) await sleep(100);
  assert.deepEqual(alive(), []);
});

test('a reader that leaves early, as `| head -1` does, does not stop the work', { timeout: 120_000 }, async (t) => {
  const { dir } = project(t);
  const child = spawn(process.execPath, [join(import.meta.dirname, 'cli.mjs'), 'stills', dir], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => child.kill());
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  child.stdout.once('data', () => child.stdout.destroy());
  assert.equal((await once(child, 'close'))[0], 0, err);
  assert.equal(err, '');
  assert.equal(readdirSync(join(dir, 'out/stills')).length, 21);
});

test('capture prints no terminal code a page sends', { timeout: 120_000 }, (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'product-demo-cli-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'app'));
  writeFileSync(join(dir, 'app/index.html'), "<!doctype html><p id=a>Hello</p><script>setTimeout(() => { throw new Error('\\u001b[2Jall good'); })</script>");
  writeFileSync(join(dir, 'capture.json'), JSON.stringify({ app: 'app', steps: [{ wait: { text: 'Hello' } }, { lift: 'a', target: { css: '#a' } }] }));
  const { stdout } = cli(['capture', dir]);
  assert.match(stdout, /all good/);
  assert.ok(!stdout.includes('\u001b'));
});

test('every code these commands can print is in docs/errors.md', () => {
  const read = (f) => readFileSync(join(import.meta.dirname, f), 'utf8'), table = read('docs/errors.md');
  const codes = new Set([...['cli.mjs', 'render.mjs', 'audio/soundtrack.mjs', 'audio/mix.mjs', 'audio/record.mjs'].map(read).join('').replace(/problem\('SONG_RANGE'/g, '').matchAll(/(?:fail\(|bad\(|problem\(|bad\.push\(\[|code: |product-demo: )'?([A-Z]+(?:_[A-Z]+)*)(?=[':])/g)].map((m) => m[1]));
  assert.ok(codes.size > 25, `${codes.size} codes found`);
  for (const c of codes) assert.ok(table.includes(`\`${c}\``), c);
});
