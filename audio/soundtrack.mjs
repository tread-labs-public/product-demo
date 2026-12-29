// A film's song and voice: the song's measurements (song.json), the checks of film.json's "soundtrack" against them, and
// the plan the mixer gets.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, mkdir, realpath, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { BAR, offBeat, soundtrackProblems } from '../film/template/grid.mjs';
import { scenesOf } from '../film/template/launch/compose.mjs';
import * as ember from '../film/template/pixel-ember/timing.mjs';
import * as proMax from '../film/template/pro-max/spec.mjs';
import { synth, wav } from '../film/template/sfx.mjs';
import * as signal from '../film/template/signal/spec.mjs';
import { arrange } from './arrange.mjs';
import { SECONDS, SURE, decode, measure } from './beats.mjs';
import { cutsOf, snap } from './snap.mjs';
import { lineFiles, placeLines, speech } from './voice.mjs';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const STRETCH = 0.03; // a song's tempo may be bent this far: half a semitone
const MIN_BARS = 4;
const fixed = (T, hit, scenes, fps) => ({ T: T / fps, hit: hit / fps, scenes: scenes.map(([id, f]) => ({ id, at: f / fps })) });

/** Seconds of a film that passed its schema: { T, hit, scenes: [{ id, at }] }. */
export function clockOf(film) {
  if (film.style === 'pro-max') {
    const p = proMax.plan(film);
    return fixed(p.frames, p.hit, p.shots.map((s) => [s.id, s.at]), proMax.FPS);
  }
  if (film.style === 'signal') return fixed(signal.FRAMES, signal.HIT, Object.entries(signal.SCENES), signal.FPS);
  if (film.style === 'pixel-ember') return fixed(ember.F.end, ember.F.release, [['hook', 0], ['action', ember.F.checker], ['result', ember.F.release]], ember.FPS);
  const { T, starts, shots } = scenesOf(film);
  return { T, hit: starts[shots.findIndex((s) => s.id === film.hit.shot)] + film.hit.at, scenes: shots.map((s, k) => ({ id: s.id, at: starts[k] })) };
}

const shape = (film) => { const c = clockOf(film); return { hit: c.hit, enter: c.scenes[1].at, length: c.T }; };
const sha256 = async (file) => { const h = createHash('sha256'); for await (const b of createReadStream(file)) h.update(b); return h.digest('hex'); };
const problem = (code, detail) => [{ code, shot: null, detail }];

/** What is wrong with a song.json, or null. */
function songProblem(s) {
  const int = (v) => Number.isSafeInteger(v) && v >= 0;
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'not an object';
  if (!(Number.isFinite(s.bpm) && s.bpm >= 60 && s.bpm <= 200)) return 'bpm: 60 to 200';
  if (!(Number.isFinite(s.first) && s.first >= 0 && s.first < 600)) return 'first: the second a bar starts, 0 or more';
  if (!(int(s.bars) && s.bars >= MIN_BARS && s.bars < 1000)) return `bars: ${MIN_BARS} or more`;
  if (!(Array.isArray(s.drops) && s.drops.every((b) => int(b) && b < s.bars))) return 'drops: a list of bars';
  if (!(Array.isArray(s.sections) && s.sections.length && s.sections.every((x, i) => Array.isArray(x) && int(x[0]) && x[0] < s.bars && (i ? x[0] > s.sections[i - 1][0] : x[0] === 0) && ['calm', 'full'].includes(x[1])))) {
    return 'sections: [bar, "calm" or "full"] pairs in order, from bar 0';
  }
  return null;
}

/** The song file of a project, inside it even through links, or null. */
async function songFile(dir, name) {
  const file = await realpath(join(dir, name)).catch(() => null);
  return file && file.startsWith((await realpath(dir)) + sep) && (await stat(file)).isFile() ? file : null;
}

/** A film's "soundtrack" against its song: lint errors, [] when it can play. read: reads a JSON file, or null. */
export async function soundtrackFindings(dir, film, read) {
  const st = film.soundtrack, again = 'run product-demo song with --music <file>';
  const song = await read(join(dir, 'song.json'));
  if (!song || song.file !== st.song) return problem('SONG_MISSING', `song.json does not hold "${st.song}": ${again}`);
  const bad = songProblem(song);
  if (bad) return problem('SONG_MISSING', `song.json: ${bad}`);
  const file = await songFile(dir, st.song);
  if (!file) return problem('SONG_MISSING', `no file "${st.song}" in the project: ${again}`);
  if (await sha256(file) !== song.sha256) return problem('SONG_MISSING', `"${st.song}" is not the file that was measured: ${again}`);
  const range = rangeProblem(song, film);
  if (range) return problem('SONG_RANGE', range);
  // pro-max plans its own cuts onto the beat; signal and pixel-ember have a fixed clock, and only their big moment takes the drop
  return film.style === 'launch' ? offBeat(cutsOf(film), clockOf(film).hit, st.bpm) : [];
}

/** Where a film's "soundtrack" asks for more than its song has, or null. */
function rangeProblem(song, film) {
  const st = film.soundtrack;
  if (Math.abs(st.bpm / song.bpm - 1) > STRETCH) return `bpm ${st.bpm}: the song is ${song.bpm}, and a film may bend it by ${STRETCH * 100} %`;
  const over = [st.drop, ...(st.cut ?? []).map(([, to]) => to - 1)].find((b) => b >= song.bars);
  if (over !== undefined) return `bar ${over}: the song has ${song.bars} bars, 0 to ${song.bars - 1}`;
  try { arrange(song, st, shape(film)); } catch (e) { return e.message; }
  return null;
}

/** The song with a click on every beat, a higher one on every bar line and a chime on every drop. */
async function preview(file, song, out) {
  const rate = 48000, x = await decode(file, { rate, seconds: SECONDS }), n = x.length / 2, end = n / rate, cues = [];
  for (let b = 0; ; b += 1) {
    const t = song.first + (b * 60) / song.bpm, bar = b % BAR === 0;
    if (t > end) break;
    cues.push({ f: t * 30, sound: 'tick', gain: bar ? 0.9 : 0.35, pan: 0, pitch: bar ? 0.8 : 0.45, dec: bar ? 0.03 : 0.015, air: 0.2 });
    if (bar && song.drops.includes(b / BAR)) cues.push({ f: t * 30, sound: 'chime', gain: 0.5, pan: 0, note: 1174.66, dec: 0.6 });
  }
  const mix = synth(cues, { seconds: end, fps: 30, rate, seed: 'preview' });
  for (let i = 0; i < n; i += 1) { mix.left[i] += x[2 * i] * 0.45; mix.right[i] += x[2 * i + 1] * 0.45; }
  await mkdir(dirname(out), { recursive: true });
  const done = run(FFMPEG, ['-v', 'error', '-nostdin', '-y', '-i', '-', '-af', 'alimiter=limit=0.9:level=disabled', '-c:a', 'aac', '-b:a', '160k', out]);
  done.child.stdin.on('error', () => {}); // an ffmpeg that stopped early says why itself
  done.child.stdin.end(wav(mix, rate));
  await done;
}

/** JSON with every list and object that fits on a line kept on one. */
export function tidy(v, pad = '') {
  const flat = (x) => (Array.isArray(x) ? `[${x.map(flat).join(', ')}]` : x && typeof x === 'object' && Object.keys(x).length ? `{ ${Object.entries(x).map(([k, y]) => `${JSON.stringify(k)}: ${flat(y)}`).join(', ')} }` : JSON.stringify(x));
  if (!v || typeof v !== 'object' || !Object.keys(v).length || (pad && flat(v).length + pad.length <= 170)) return flat(v);
  const more = `${pad}  `, list = Array.isArray(v);
  return `${list ? '[' : '{'}\n${Object.entries(v).map(([k, x]) => `${more}${list ? '' : `${JSON.stringify(k)}: `}${tidy(x, more)}`).join(',\n')}\n${pad}${list ? ']' : '}'}`;
}

/** Cuts a film to a song. file: a new song, measured and copied into the project's music/ folder, or null to use the one
 *  the film has. bpm: the tempo to measure at. Writes song.json, film.json and out/song-preview.m4a, and keeps a film that
 *  had no song as film.before-song.json. Nothing in the project changes until every check has passed.
 *  read: reads a JSON file, or null. fail(code, detail) throws. */
export async function setSong(dir, film, { file, bpm, read, fail, log }) {
  await run(FFMPEG, ['-version']).catch(() => fail('FFMPEG_MISSING', `cannot run ${FFMPEG} (install ffmpeg, or set FFMPEG to it)`));
  const KEPT = 'film.before-song.json', PREVIEW = join('out', 'song-preview.m4a');
  for (const f of ['film.json', 'song.json', KEPT, 'music', 'out', PREVIEW]) {
    if ((await lstat(join(dir, f)).catch(() => null))?.isSymbolicLink()) fail('OUT_LINK', `${join(dir, f)} is a link: remove it, so the song is set inside the project`);
  }
  let name = film.soundtrack?.song, at, copyTo = null;
  if (file) {
    at = await realpath(file);
    const inside = relative(await realpath(dir), at).split(sep).join('/');
    const usable = !soundtrackProblems({ song: inside, bpm: 120, drop: 0 }).length;
    name = usable ? inside : `music/${basename(file, extname(file)).replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'song'}${extname(file)}`;
    if (!usable) {
      const to = join(dir, name);
      if (!await lstat(to).catch(() => null)) copyTo = to;
      else if (await sha256(to).catch(() => null) !== await sha256(at)) fail('SONG_EXISTS', `the project has another ${name}: rename your file`);
    }
  } else {
    if (!name) fail('USAGE', 'the film has no song yet: product-demo song <dir> --music <file>');
    at = await songFile(dir, name) ?? fail('SONG_MISSING', `no file "${name}" in the project: run product-demo song with --music <file>`);
  }

  const sum = await sha256(at);
  let song = await read(join(dir, 'song.json')), { soundtrack } = film, sure = SURE;
  if (file || bpm || song?.file !== name || song.sha256 !== sum) {
    const m = await measure(at, { bpm }).catch((e) => fail('SONG_UNREADABLE', `${name} cannot be read: ${e.message.trim().split('\n').at(-1)}`));
    ({ sure } = m);
    song = { file: name, sha256: sum, bpm: m.bpm, first: m.first, bars: m.bars, drops: m.drops, sections: m.sections };
    const bad = m.bars < MIN_BARS ? `it has ${m.bars} bars, and a film needs ${MIN_BARS} or more` : songProblem(song);
    if (bad) fail('SONG_UNREADABLE', `${name} cannot be measured: ${bad}`);
    soundtrack = null;
  } else {
    const bad = songProblem(song);
    if (bad) fail('SONG_MISSING', `song.json: ${bad}`);
  }
  // its first drop; a level song starts a phrase in, with bars to lead there
  soundtrack ??= { song: name, bpm: song.bpm, drop: song.drops.find((b) => b >= 2) ?? Math.min(8, song.bars - 1) };
  let next = { ...film, soundtrack }, moved = [];
  const range = rangeProblem(song, next);
  if (range) fail('SONG_RANGE', range);
  if (film.style === 'launch') {
    const r = snap(next);
    if (r.error) fail('OFF_BEAT', r.error);
    ({ film: next, moved } = r);
  }

  const out = join(dir, PREVIEW), keep = film.style === 'launch' && !film.soundtrack;
  await preview(at, song, out);
  if (copyTo) { await mkdir(dirname(copyTo), { recursive: true }); await copyFile(at, copyTo); }
  if (keep) await copyFile(join(dir, 'film.json'), join(dir, KEPT));
  await writeFile(join(dir, 'song.json'), `${tidy(song)}\n`);
  await writeFile(join(dir, 'film.json'), `${tidy(next)}\n`);
  log(`${name}: ${song.bpm} beats a minute, ${song.bars} bars, ${song.drops.length ? `drops at bar ${song.drops.join(', ')}` : 'no drop found'}`);
  if (!(sure >= SURE)) log('warning: not sure of the tempo, or which beat starts the bar: listen closely');
  log(`bar ${soundtrack.drop} plays on the big moment, ${clockOf(next).hit.toFixed(1)} s into the film`);
  if (moved.length) log(`moved to the beat: ${moved.map((m) => `${m.shot} ${m.by > 0 ? '+' : ''}${m.by} s`).join(', ')}`);
  if (keep) log(`the film as it was is in ${KEPT}`);
  log(`listen to ${out}: the high click must fall on the first beat of each bar`);
}

/** The mixer's plan, or null for a film the renderer mixes itself: no song of its own, and no folder of lines.
 *  music: { file } to play under a film with no song. voice: { file, seconds } or { folder }. lead: where a single file starts. */
export async function soundOf(dir, film, { song, music, voice, lead, fail }) {
  const st = film.soundtrack, clock = clockOf(film);
  if (!st && !voice?.folder) return null;
  const out = { song: music ? { file: music.file } : null, voice: null };
  if (st) out.song = { file: join(dir, st.song), hit: clock.hit, ...arrange(song, st, shape(film)) };
  if (voice?.folder) {
    out.voice = await placeLines(await lineFiles(voice.folder), clock.scenes, clock.T);
    if (out.voice.problems.length) fail('VOICE_LINES', out.voice.problems.join('; '));
  } else if (voice) {
    const spans = speech(await decode(voice.file, { rate: 12000, channels: 1 }), 12000);
    if (!spans.length) fail('VOICE_MISSING', `${voice.file} is silent`);
    out.voice = { pieces: [{ file: voice.file, at: lead, from: 0, to: voice.seconds }], speech: spans.map(([a, b]) => [a + lead, b + lead]) };
  }
  return out;
}
