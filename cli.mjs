#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { chmod, cp, lstat, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { buildIndex } from './film/template/spec.mjs';
import { readJsonFile } from './capture/json.mjs';
import { validateBrand, withDefaults } from './film/template/brand.mjs';
import { printable } from './film/template/plain.mjs';
import { DEFAULT_STYLE, STYLES, isStyle, rulesOf } from './film/template/styles.mjs';

const ROOT = dirname(realpathSync(fileURLToPath(import.meta.url)));
const HELP = `product-demo: turn a web app's real screens into a short launch film

  product-demo init <dir>       start a project from the example
      --style <name>        launch (if you name none), pro-max, signal or pixel-ember
  product-demo capture <dir>    run capture.json and save the lifts
  product-demo direct <dir>     Astra 6.3 studies the references and captures, then writes film.json
      --brief <text>        what to demonstrate
      --revise              use the last review of film.mp4 (--draft for draft.mp4)
  product-demo qc <dir>         review out/film.mp4 with Astra 6.3 (--draft or --master for other cuts)
  product-demo song <dir>       cut the film to a song, its drop on the big moment
      --music <file>        the song; leave it out after you change film.json or song.json
      --bpm <number>        its tempo, if the measured one is wrong
  product-demo voice <dir>      record voice.json with ElevenLabs, on your own account; asks for your key
      --built-in            with this computer's voice: no key, but the result may not be as good
  product-demo lint <dir>       check film.json and brand.json
  product-demo stills <dir>     one picture per beat, in out/stills/
  product-demo draft <dir>      a quick preview, out/draft.mp4 (also takes --music and --voice)
  product-demo render <dir>     the finished film, out/film.mp4 and out/poster.png; asks for a voiceover
      --music <file>        your own music, in place of the song that comes with Product Demo
      --voice <file>        your own voiceover, or a folder with one recording per scene;
                            leave it out after product-demo voice
      --no-voice            a film with no voiceover, on purpose
      --master              also out/film-master.mp4, 1920x1080

  Draft and render options
      --polish              review and correct this edit up to twice, even on a manual project
      --brief <text>        supply the story for --polish
      --share-script        include timed lines from the project's voice.json with --polish
      --qc                  request one review without edits
      --offline             skip review for this export

  direct sends the brief, edit, brand details and capture images to OpenAI.
  It enables automatic review and up to two revisions of that edit after a failure.
  Reviews send 48 frames per video. Revisions resend direction inputs and reviewed frames.
  Set OPENAI_API_KEY or sign in with Codex. Use fictional data.

  product-demo --help | --version

Needs Google Chrome and ffmpeg. CHROME, FFMPEG and FFPROBE each name another program to use.`;

class Fail extends Error {
  constructor(code, detail) { super(detail); this.code = code; this.detail = detail; }
}
const fail = (code, detail) => { throw new Fail(code, detail); };

const readJson = (file) => readJsonFile(file, fail);
const readOr = (file) => readJson(file).catch((e) => (e.code === 'FILE_MISSING' ? null : Promise.reject(e)));

/** A path to paste after a command. */
const quoted = (path) => (/^[\w./~:\\-]+$/.test(path) ? path : process.platform === 'win32' ? `"${path}"` : `'${path.replaceAll("'", "'\\''")}'`);

/** The lift index of a film, or null and an error when there are no lifts to read. */
async function readLifts(dir, film) {
  const lifts = join(dir, typeof film?.lifts === 'string' ? film.lifts : 'lifts');
  const report = await readOr(join(lifts, 'lift-report.json'));
  if (!report) return null;
  const names = Object.keys(report.lifts ?? {}), broken = (why) => fail('LIFTS_BROKEN', `${why} in ${lifts}: run product-demo capture again`);
  if (!names.every((n) => /^[\w-]+$/.test(n))) broken('a lift has a wrong name');
  const parts = Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readJson(join(lifts, name, 'parts.json'))])));
  try { return buildIndex(report, parts); } catch { return broken('a parts.json is not one capture wrote'); }
}

async function logoError(dir, { logo }) {
  if (!logo) return null;
  const file = await realpath(join(dir, logo)).catch(() => null);
  if (!file || !(await stat(file)).isFile()) return `brand.json logo: no file "${logo}" in the project`;
  return file.startsWith((await realpath(dir)) + sep) ? null : `brand.json logo: "${logo}" points outside the project`;
}

async function check(dir) {
  const [film, given] = await Promise.all([readJson(join(dir, 'film.json')), readJson(join(dir, 'brand.json'))]);
  const errors = validateBrand(given), brand = withDefaults(given);
  const wrongLogo = errors.length ? null : await logoError(dir, brand);
  if (wrongLogo) errors.push({ code: 'BRAND_LOGO', shot: null, detail: wrongLogo });
  const rules = isStyle(film?.style) ? await rulesOf(film.style) : null;
  if (rules) errors.push(...rules.validate(film));
  else errors.push({ code: 'STYLE_UNKNOWN', shot: null, detail: `film.json style: ${JSON.stringify(film?.style)}, not one of ${Object.keys(STYLES).join(', ')}` });
  let warnings = [];
  if (!errors.length) {
    const index = await readLifts(dir, film);
    if (!index) errors.push({ code: 'LIFTS_MISSING', shot: null, detail: `no lifts in the project: run product-demo capture ${quoted(dir)}` });
    else {
      errors.push(...rules.validate(film, index));
      if (!errors.length) {
        if (film.soundtrack) errors.push(...await (await import('./audio/soundtrack.mjs')).soundtrackFindings(dir, film, readOr));
        const found = rules.lint({ ...film, brand }, index);
        errors.push(...found.errors);
        warnings = found.warnings;
      }
    }
  }
  const show = (kind) => ({ code, shot, detail }) => console.log(printable(`${kind} ${code}${shot ? ` in "${shot}"` : ''}: ${detail}`));
  errors.forEach(show('error'));
  warnings.forEach(show('warning'));
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  if (errors.length) fail('LINT', `${count(errors.length, 'error')}, ${count(warnings.length, 'warning')}`);
  console.log(`lint: 0 errors, ${count(warnings.length, 'warning')}`);
}

/** render.mjs in its own process, its output passed through; it prints its own "product-demo: <CODE>" line. */
async function renderOnce(dir, args) {
  const child = spawn(process.execPath, [join(ROOT, 'render.mjs'), '--project', dir, ...args], { stdio: 'inherit' });
  // A kill of this process alone must reach the render, which stops its own workers and Chromes.
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const stop = signal => child.kill(signal);
  for (const s of signals) process.on(s, stop);
  const [code, signal] = await new Promise((ok, no) => { child.on('error', no).on('close', (...how) => ok(how)); })
    .finally(() => { for (const s of signals) process.off(s, stop); });
  if (signal) fail('RENDER_KILLED', `the render was ended from outside (${signal})`);
  return code;
}

async function render(dir, args, options) {
  await check(dir);
  if (!options) { process.exitCode = await renderOnce(dir, args); return; }
  const { settings, hash, qc } = await import('./direction.mjs');
  const names = options.master ? ['film', 'film-master'] : [args.includes('--draft') ? 'draft' : 'film'];
  const saved = options.offline || options.qc ? {} : await settings(dir);
  if (options.polish || saved.edit && saved.edit === hash(await readFile(join(dir, 'film.json')))) {
    const { polish } = await import('./polish.mjs');
    const result = await polish(dir, { names, saved, readLifts, brief: options.brief, explicit: options.polish,
      voice: args.includes('--voice'), shareScript: options['share-script'],
      render: async cut => {
        if (await renderOnce(dir, [...args, '--cut', cut])) fail('RENDER_FAILED', 'The cut did not render. See the error above.');
      } });
    if (result) { process.exitCode = result.pass ? 0 : 1; return; }
  }
  process.exitCode = await renderOnce(dir, args);
  if (process.exitCode) return;
  for (const name of names) await rm(join(dir, 'out', name + '.qc.json'), { force: true });
  if (options.qc || saved.review) {
    for (const name of names) if (!await qc(dir, name)) process.exitCode = 1;
  } else {
    console.log('Local export. No Astra review. To send frames to OpenAI, run product-demo qc ' + quoted(dir) + (names[0] === 'draft' ? ' --draft' : ''));
  }
}

/** A film.json that passed its schema. whole: with its soundtrack. */
async function filmOf(dir, whole) {
  const film = await readJson(join(dir, 'film.json')), rules = isStyle(film?.style) ? await rulesOf(film.style) : null;
  const { soundtrack, ...rest } = film ?? {}, bad = rules ? rules.validate(whole ? film : rest) : [{ code: 'STYLE_UNKNOWN', detail: 'film.json style' }];
  if (bad.length) fail('LINT', `film.json has problems (${bad[0].code}: ${bad[0].detail}): run product-demo lint first`);
  return film;
}
const toWriteError = (e) => { throw e.path && !e.detail ? new Fail('OUT_WRITE', e.message) : e; };

/** The film cut to a song. Its schema is checked first, less the soundtrack this command writes. */
async function song(dir, { music, bpm }) {
  const film = await filmOf(dir, !music);
  if (bpm !== undefined && !(Number(bpm) >= 60 && Number(bpm) <= 200)) fail('USAGE', `--bpm ${bpm}: a number from 60 to 200`);
  const file = music === undefined ? null : resolve(music);
  if (file && !(await stat(file).catch(() => null))?.isFile()) fail('MUSIC_MISSING', `no file at ${file}`);
  await (await import('./audio/soundtrack.mjs')).setSong(dir, film, { file, bpm: bpm && Number(bpm), read: readOr, fail, log: (line) => console.log(printable(line)) }).catch(toWriteError);
}

const stopped = () => fail('VOICE_NEEDED', 'no voiceover was chosen, so no film was made');

async function recordLines(dir, builtIn) {
  const film = await filmOf(dir, true), log = (line) => console.log(printable(line)), asks = await import('./audio/ask.mjs');
  let key = process.env.ELEVENLABS_API_KEY?.trim();
  if (asks.canAsk()) {
    const file = join(dir, 'voice.json'), had = await readOr(file) ?? {}, { clockOf, tidy } = await import('./audio/soundtrack.mjs');
    if (!had.lines || (!builtIn && !had.voice)) {
      if ((await lstat(file).catch(() => null))?.isSymbolicLink()) fail('OUT_LINK', `${file} is a link: remove it, so your lines are saved inside the project`);
      await writeFile(file, `${tidy(await asks.completeScript(had, clockOf(film).scenes, { builtIn }, stopped))}\n`).catch(toWriteError);
    }
    key ||= () => asks.askKey(stopped);
  }
  return (await import('./audio/record.mjs')).record(dir, film, { key, builtIn, read: readOr, fail, log }).catch(toWriteError);
}

async function voice(dir, o) {
  const folder = await recordLines(dir, Boolean(o['built-in']));
  console.log(printable(`recorded in ${folder}\nnext: npx product-demo draft ${quoted(dir)}`));
}

/** Pictures of an older film.json must not outlive a failed check. */
async function stills(dir) {
  if (existsSync(join(dir, 'film.json')) && !(await lstat(join(dir, 'out')).catch(() => null))?.isSymbolicLink()) await (await import('./render.mjs')).clearStills(join(dir, 'out', 'stills'));
  await render(dir, ['--stills']);
}

async function init(dir, { style = DEFAULT_STYLE }) {
  if (!isStyle(style)) fail('USAGE', `no style "${style}" (styles: ${Object.keys(STYLES).join(', ')})`);
  const there = await readdir(dir).catch((e) => (e.code === 'ENOENT' ? [] : Promise.reject(e)));
  if (there.some((f) => f !== '.DS_Store')) fail('NOT_EMPTY', `${dir} already holds files; name a new folder`); // Finder leaves .DS_Store in empty folders
  await mkdir(dir, { recursive: true });
  const from = join(ROOT, 'examples', 'tasks'), made = ['out', 'lifts', 'lifts.tmp', 'styles'];
  await cp(from, dir, { recursive: true, filter: (src) => !(dirname(src) === from && made.includes(basename(src))) });
  if (style !== DEFAULT_STYLE) await cp(join(from, 'styles', style), dir, { recursive: true }); // its own files, over the first film's
  // the copy keeps the package's modes, and an installed package may be read-only
  for (const name of ['', ...await readdir(dir, { recursive: true })]) await chmod(join(dir, name), (await stat(join(dir, name))).mode | 0o200);
  // npm leaves .gitignore files out of packages, so it is written here
  await writeFile(join(dir, '.gitignore'), 'auth.json\nlifts/\nlifts.tmp/\nlifts.old/\nout/\n');
  console.log(`made ${dir}\nnext: npx product-demo capture ${quoted(dir)}`);
}

/** The sound options for render.mjs. A film without a voice must be asked for, so nobody ships a silent one by mistake:
 *  a person at a terminal gets the choices, and an agent an error that says what to ask. */
async function sounds(dir, o, { draft = false } = {}) {
  if (o.voice !== undefined && o['no-voice']) fail('USAGE', 'use --voice or --no-voice, not both');
  const recorded = join(dir, 'voice');
  let voice = o['no-voice'] ? undefined : o.voice ?? (existsSync(join(recorded, 'takes.json')) ? recorded : undefined);
  if (voice === undefined && !o['no-voice']) {
    const { NEEDED, canAsk, chooseVoice } = await import('./audio/ask.mjs');
    const needed = `${NEEDED}. Then run product-demo voice ${quoted(dir)} for 1, add --built-in for 2, or render with --voice <file> for 3 or --no-voice for 4`;
    if (draft) console.warn(`product-demo: VOICE_NEEDED: ${needed}`);
    else if (!canAsk()) fail('VOICE_NEEDED', needed);
    else {
      const choice = await chooseVoice(stopped);
      if (choice !== 'none') voice = choice.file ?? await recordLines(dir, choice === 'built-in');
    }
  }
  return Object.entries({ music: o.music, voice }).flatMap(([k, v]) => (v === undefined ? [] : [`--${k}`, resolve(v)]));
}
const quality = ['offline', 'qc', 'polish', 'brief', 'share-script'];
const COMMANDS = {
  init: { anywhere: true, run: (dir, o) => init(dir, o).catch((e) => {
    if (e instanceof Fail) throw e;
    fail('INIT_FAILED', e.code === 'ENOTDIR' ? `${dir}: a part of this path is a file` : e.message);
  }),
    options: ['style'] },
  capture: { run: async (dir) => {
    await (await import('./capture/capture.mjs')).capture(dir, { log: (line) => console.log(printable(line)) });
    console.log(printable(`Check the captured screens for private data. For Astra 6.3 direction and review, run npx product-demo direct ${quoted(dir)} to send them to OpenAI.`));
  } },
  direct: { options: ['brief', 'revise', 'draft'], run: async (dir, options) => {
    const { directProject } = await import('./direction.mjs');
    await directProject(dir, { ...options, readLifts });
  } },
  qc: { options: ['draft', 'master'], run: async (dir, o) => {
    if (o.draft && o.master) fail('USAGE', 'Choose --draft or --master.');
    const { qc } = await import('./direction.mjs');
    if (!await qc(dir, o.draft ? 'draft' : o.master ? 'film-master' : 'film')) process.exitCode = 1;
  } },
  song: { run: song, options: ['music', 'bpm'] },
  voice: { run: voice, options: ['built-in'] },
  lint: { run: check },
  stills: { run: stills },
  draft: { options: ['music', 'voice', 'no-voice', ...quality], run: async (dir, o) => render(dir, ['--draft', ...await sounds(dir, o, { draft: true })], o) },
  render: { options: ['music', 'voice', 'no-voice', 'master', ...quality], run: async (dir, o) => render(dir, [...await sounds(dir, o), ...(o.master ? ['--master'] : [])], o) },
};

async function main() {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 14)) fail('NODE_VERSION', `Node ${process.versions.node}: product-demo needs Node 20.14 or newer`);
  let values, positionals;
  try {
    ({ values, positionals } = parseArgs({ allowPositionals: true, options: { help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
      brief: { type: 'string' }, draft: { type: 'boolean' }, revise: { type: 'boolean' }, qc: { type: 'boolean' }, offline: { type: 'boolean' },
      polish: { type: 'boolean' }, 'share-script': { type: 'boolean' },
      music: { type: 'string' }, voice: { type: 'string' }, 'no-voice': { type: 'boolean' }, 'built-in': { type: 'boolean' }, master: { type: 'boolean' }, style: { type: 'string' }, bpm: { type: 'string' } } }));
  } catch (e) { fail('USAGE', e.message); }
  if (values.version) { console.log(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version); return; }
  if (values.help || (!positionals.length && !Object.keys(values).length)) { console.log(HELP); return; }
  if (!positionals.length) fail('USAGE', `name a command first: product-demo <command> <dir> (commands: ${Object.keys(COMMANDS).join(', ')})`);
  const [name, dir, ...more] = positionals;
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : fail('USAGE', `no command "${name}" (commands: ${Object.keys(COMMANDS).join(', ')})`);
  if (!dir || more.length) fail('USAGE', `product-demo ${name} takes one folder: product-demo ${name} <dir>`);
  for (const k of Object.keys(values)) if (!(command.options ?? []).includes(k)) fail('USAGE', `product-demo ${name} has no --${k}`);
  const project = resolve(dir);
  if (name === 'draft' || name === 'render') {
    if ([values.offline, values.qc, values.polish].filter(Boolean).length > 1) fail('USAGE', 'Choose one of --qc, --polish or --offline.');
    if (values.brief !== undefined && (!values.polish || values.brief.length > 2000)) fail('USAGE', 'Use --brief with --polish and at most 2000 characters.');
    if (values['share-script'] && (!values.polish || values.voice !== undefined || values['no-voice'] || !existsSync(join(project, 'voice/takes.json')))) {
      fail('USAGE', 'Use --share-script with --polish and recordings made by product-demo voice.');
    }
  }
  if (!command.anywhere && !(await stat(project).catch(() => null))?.isDirectory()) fail('PROJECT_MISSING', `no folder at ${project}`);
  await command.run(project, values);
}

for (const out of [process.stdout, process.stderr]) out.on('error', () => {}); // a reader that left, as in `| head -1`, does not stop the work
main().catch((e) => {
  if (e.code?.startsWith?.('ASTRA_')) e.detail = e.message;
  console.error(printable(`product-demo: ${e.code && e.detail ? `${e.code}: ${e.detail}` : `UNEXPECTED: ${e.stack}`}`));
  process.exitCode = 1;
});
