// node --test: the beat grid, the song's measurements and arrangement, the cuts, the lines of a voice, and the mixer.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { BAR, nearest, offBeat, soundtrackProblems } from '../film/template/grid.mjs';
import * as launch from '../film/template/launch/spec.mjs';
import * as proMax from '../film/template/pro-max/spec.mjs';
import { wav } from '../film/template/sfx.mjs';
import { STYLES, rulesOf } from '../film/template/styles.mjs';
import { NEEDED, askKey, chooseVoice, completeScript } from './ask.mjs';
import { arrange } from './arrange.mjs';
import { measure } from './beats.mjs';
import { mixFilm, mixFindings } from './mix.mjs';
import { record } from './record.mjs';
import { cutsOf, snap } from './snap.mjs';
import { clockOf, soundOf, tidy } from './soundtrack.mjs';
import { overScenes, speech } from './voice.mjs';

const ROOT = join(import.meta.dirname, '..');
const read = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const temp = (t) => { const d = realpathSync(mkdtempSync(join(tmpdir(), 'product-demo-audio-'))); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const RATE = 48000;

// Drums at bpm from `first`: the kick on its sixteenths, the snare on 2 and 4, hats between, quiet before the drop bar.
function drums(file, { bpm, first, bars, drop, kick = [0, 10], bass = false }) {
  const n = Math.round((first + (bars * 240) / bpm + 0.2) * RATE), x = { left: new Float32Array(n), right: new Float32Array(n) };
  const hit = (t, len, g, f) => { const o = Math.round(t * RATE); for (let i = 0; i < len * RATE && o + i < n; i += 1) { const v = g * f(i / RATE); x.left[o + i] += v; x.right[o + i] += v; } };
  let seed = 7; const noise = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  for (let b = 0; b < bars; b += 1) {
    const g = b < drop ? 0.12 : 0.6;
    for (let s = 0; s < 16; s += 1) {
      const t = first + ((b * 16 + s) * 15) / bpm;
      if (kick.includes(s)) hit(t, 0.12, g, (u) => Math.sin(2 * Math.PI * 55 * u) * Math.exp(-u * 30));
      if (s === 4 || s === 12) hit(t, 0.1, g * 0.7, (u) => (noise() * 0.6 + Math.sin(2 * Math.PI * 2200 * u) * 0.4) * Math.exp(-u * 45));
      hit(t, 15 / bpm, g * 0.2, (u) => Math.sin(2 * Math.PI * 220 * (t + u)) + 0.5 * Math.sin(2 * Math.PI * 331 * (t + u)));
      if (bass && s % 4 === 2) hit(t, 20 / bpm, g * 0.35, (u) => Math.sin(2 * Math.PI * [55, 65, 49, 73][b % 4] * u) * Math.exp(-u * 4));
      if (s % 2 === 0) hit(t, 0.03, g * 0.15, (u) => noise() * Math.exp(-u * 160));
    }
  }
  writeFileSync(file, wav(x, RATE));
}
// A "voice": a buzz in syllables from `from` to `to`, in a file of `length` seconds.
function talk(file, from, to, length) {
  const n = Math.round(length * RATE), x = new Float32Array(n);
  for (let i = Math.round(from * RATE); i < to * RATE; i += 1) { const u = i / RATE; x[i] = 0.3 * (0.35 + 0.65 * Math.sin(Math.PI * ((u * 5) % 1))) * (Math.sin(2 * Math.PI * 140 * u) + 0.5 * Math.sin(2 * Math.PI * 900 * u)); }
  writeFileSync(file, wav({ left: x, right: x }, RATE));
}

test('grid: a beat and a bar line count from the hit; offBeat names a cut over 20 ms away', () => {
  near(nearest(4.9, 10, 120), 5); near(nearest(4.9, 10, 120, BAR), 4);
  assert.deepEqual(offBeat([{ shot: 'a', t: 5.02, bar: false }], 10, 120), []);
  assert.deepEqual(offBeat([{ shot: 'a', t: 5.03, bar: false }], 10, 120).map((e) => [e.code, e.shot]), [['OFF_BEAT', 'a']]);
});

test('soundtrack: its shape is closed, in every style', async () => {
  const ok = { song: 'music/song.mp3', bpm: 174, drop: 4 };
  assert.deepEqual(soundtrackProblems({ ...ok, cut: [[0, 4], [4, 12]] }), []);
  const wrong = [null, [], 'x', {}, { ...ok, volume: 2 }, { ...ok, song: '../x.mp3' }, { ...ok, song: '/etc/x' }, { ...ok, song: 'https://x.example/a.mp3' }, { ...ok, bpm: 20 }, { ...ok, bpm: '174' },
    { ...ok, drop: 1.5 }, { ...ok, cut: [] }, { ...ok, cut: [[4, 4]] }, { ...ok, cut: [null] }];
  for (const v of wrong) assert.ok(soundtrackProblems(v).length, JSON.stringify(v));
  for (const style of Object.keys(STYLES)) {
    const film = read(style === 'launch' ? 'examples/tasks/film.json' : `examples/tasks/styles/${style}/film.json`), { validate } = await rulesOf(style);
    assert.deepEqual(validate({ ...film, soundtrack: { ...ok } }).filter((e) => e.code !== 'SPEC_SCHEMA' || !/frames/.test(e.detail)), [], style);
    for (const v of wrong) assert.ok(validate({ ...film, soundtrack: v }).some((e) => e.code === 'SPEC_SCHEMA' && /soundtrack/.test(e.detail)), `${style} ${JSON.stringify(v)}`);
  }
});

test('snap: a launch film lands every cut on its beat at any tempo, keeps its hit, and stays put when snapped again', () => {
  for (const name of ['examples/tasks/film.json', 'test/fixtures/launch/film.json']) {
    for (const bpm of [60, 72, 100, 120, 125, 128, 140, 170, 178]) {
      const { film, error } = snap({ ...read(name), soundtrack: { song: 'x', bpm, drop: 8 } });
      assert.equal(error, undefined, `${name} ${bpm}: ${error}`);
      const cuts = cutsOf(film);
      assert.deepEqual([cuts[0].bar, cuts.at(-1).bar], [true, true]);
      assert.deepEqual(offBeat(cuts, clockOf(film).hit, bpm), [], `${name} ${bpm}`);
      assert.deepEqual(launch.validate(film), [], `${name} ${bpm}`);
      assert.deepEqual(snap(film), { film, moved: [] }, `${name} ${bpm}`);
    }
  }
  const film = { ...read('examples/tasks/film.json'), soundtrack: { song: 'x', bpm: 120, drop: 8 } };
  assert.match(snap({ ...film, layout: { ...film.layout, moves: [] } }).error, /every shot \(moves\)/);
  assert.match(snap({ ...film, hit: { shot: 'end', at: 1 } }).error, /between them/);
});

test('pro-max: every goal and number of steps plans its cuts on the beat, with no gap', () => {
  const base = read('examples/tasks/styles/pro-max/film.json');
  for (const goal of Object.keys(proMax.TIMING)) {
    for (let n = 1; n <= 5; n += 1) {
      for (const bpm of [60, 90, 120, 174, 200]) {
        const { shots, hit } = proMax.plan({ ...base, goal, steps: Array.from({ length: n }, (_, i) => base.steps[i % 4]), soundtrack: { song: 'x', bpm, drop: 8 } });
        assert.deepEqual(offBeat(shots.slice(1).map((s) => ({ shot: s.id, t: s.at / 30, bar: s.id === 'step-1' || s.id === 'close' })), hit / 30, bpm), [], `${goal} ${n} ${bpm}`);
        shots.forEach((s, i) => assert.ok((!i || s.at === shots[i - 1].end) && s.end > s.at && s.still < s.end && (!s.step || s.touch > s.land), `${goal} ${n} ${bpm} ${s.id}`));
      }
    }
  }
});

const SONG = { bpm: 120, first: 0.5, bars: 40, drops: [8], sections: [[0, 'calm'], [8, 'full'], [24, 'calm']] };
const FILM = { hit: 12.5, enter: 3, length: 26 };
test('arrange: the drop lands on the hit, with no gap, and every join is on a bar line', () => {
  for (const [what, s, st, f] of [
    ['a song as it is', SONG, { bpm: 120, drop: 8 }, FILM],
    ['too short an opening', { ...SONG, sections: [[0, 'calm'], [2, 'full']] }, { bpm: 120, drop: 2 }, FILM],
    ['a drop on bar 0', { ...SONG, drops: [], sections: [[0, 'full']] }, { bpm: 120, drop: 0 }, FILM],
    ['a film longer than the song', { ...SONG, bars: 12, sections: [[0, 'calm'], [8, 'full']] }, { bpm: 120, drop: 8 }, { hit: 30, enter: 3, length: 60 }],
    ['a hit near the end', SONG, { bpm: 120, drop: 8 }, { hit: 12.5, enter: 3, length: 13 }],
    ['a bent tempo', SONG, { bpm: 123, drop: 8 }, FILM],
  ]) {
    const a = arrange(s, st, f), bar = 240 / st.bpm;
    assert.ok(a.pieces[0].at <= 0 && a.muffle < f.hit && a.stop <= f.length, what);
    a.pieces.slice(1).forEach((p, i) => { near(p.at, a.pieces[i].to); near((p.at - f.hit) / bar, Math.round((p.at - f.hit) / bar)); });
    for (const p of a.pieces) assert.ok(p.from >= s.first - 1e-6 && p.bar < s.bars, what);
    const drop = a.pieces.findLast((p) => p.at <= f.hit + 1e-6);
    if (a.stop > f.hit) near(drop.from + ((f.hit - drop.at) * st.bpm) / s.bpm, s.first + (st.drop * 240) / s.bpm);
  }
  assert.deepEqual(arrange(SONG, { bpm: 120, drop: 8, cut: [[0, 7], [8, 20]] }, FILM).pieces.map((p) => p.bar), [0, 8]);
  assert.throws(() => arrange(SONG, { bpm: 120, drop: 8, cut: [[6, 8], [8, 20]] }, FILM), /cut: needs 7 bars, then a pair that starts at the drop \(bar 8\)/);
});

test('measure: a made-up song gives back its tempo, its first bar line and its drop', async (t) => {
  const dir = temp(t);
  for (const [bpm, first, kick, bass] of [[174, 0.31], [128, 0.05], [100, 0.3, [0, 4, 8, 12], true], [128, 0.3, [0, 4, 8, 12], true], [100, 0.3, [0, 8, 10], true], [120, 0.3, [0, 8, 10], true]]) {
    const f = join(dir, 'song.wav');
    drums(f, { bpm, first, bars: 24, drop: 8, kick, bass });
    const m = await measure(f);
    near(m.bpm, bpm, 0.05); near(m.first, first, 0.012);
    assert.deepEqual(m.drops, [8]);
  }
});

test('voice: one line for each scene, late only as far as the line before it runs', () => {
  const scenes = [0, 3, 6].map((at, i) => ({ id: `s${i}`, at }));
  assert.deepEqual(overScenes(scenes, [2, 3.2, 2], 10), { starts: [0.25, 3.25, 6.65], problems: [] });
  assert.match(overScenes(scenes, [1], 10).problems[0], /1 recording and the film 3 scenes \(s0, s1, s2\)/);
  assert.match(overScenes(scenes, [2, 6, 2], 14).problems[0], /line 2 \("s1"\) runs 2\.0 s too far into "s2"/);
  assert.match(overScenes(scenes, [2, 2, 4], 10).problems[0], /the last line ends 0\.8\d* s too late|the last line ends 0\.9 s too late/);
  const x = new Float32Array(12000 * 3).map((_, i) => ((i > 6000 && i < 12000) || i > 24000 ? 0.3 * Math.sin(i / 3) : 1e-5));
  speech(x, 12000).flat().forEach((v, i) => near(v, [0.5, 1, 2, 3][i], 0.011));
  assert.deepEqual(speech(new Float32Array(12000), 12000), []);
});

test('the mixer: a song, a folder of lines and the effects meet the level, the voice and the drop', async (t) => {
  const dir = temp(t), lines = join(dir, 'lines'), film = { ...read('examples/tasks/styles/pixel-ember/film.json'), soundtrack: { song: 'song.wav', bpm: 174, drop: 8 } };
  mkdirSync(lines);
  const song = { bpm: 174, first: 0.2, bars: 24, drops: [8], sections: [[0, 'calm'], [8, 'full']] };
  drums(join(dir, 'song.wav'), { ...song, drop: 8 });
  talk(join(lines, '10.wav'), 0.4, 2, 2.5); talk(join(lines, '2.wav'), 0.1, 1.6, 2); talk(join(lines, '1.wav'), 0.2, 1.5, 2);
  writeFileSync(join(lines, 'notes.txt'), 'x');
  const fail = (code, detail) => { throw new Error(`${code}: ${detail}`); }, o = { song, voice: { folder: lines }, lead: 0.3, fail };
  const cues = [{ f: 170, sound: 'impact', gain: 0.32, pan: 0, size: 0.75, duck: true }, { f: 120, sound: 'click', gain: 0.3, pan: 0.2 }];
  const mix = async (name, sound) => { const work = join(dir, name); mkdirSync(work); return mixFilm(sound, cues, { frames: 347, fps: 30, seed: 'x', work }); };
  const both = await soundOf(dir, film, o);
  assert.deepEqual(both.voice.pieces.map((p) => p.file.split(/[\\/]/).at(-1)), ['1.wav', '2.wav', '10.wav']);
  near(both.voice.speech[0][0], 0.25, 0.02);
  const [a, b, dry, bed, alone] = await Promise.all([mix('a', both), mix('b', both), mix('dry', await soundOf(dir, film, { ...o, voice: null })),
    mix('bed', await soundOf(dir, { ...film, soundtrack: undefined }, { ...o, music: { file: join(dir, 'song.wav') } })), mix('alone', await soundOf(dir, { ...film, soundtrack: undefined }, o))]);
  for (const x of [a, dry, bed, alone]) {
    assert.deepEqual(mixFindings(x.log), [], JSON.stringify(x.log));
    near(Number(execFileSync(process.env.FFPROBE || 'ffprobe', ['-v', 'error', '-show_entries', 'stream=duration', '-of', 'csv=p=0', x.file], { encoding: 'utf8' })), 347 / 30, 0.03);
  }
  assert.deepEqual(readFileSync(a.file), readFileSync(b.file), 'the same sound twice');
  assert.equal(dry.log.voice_db, null);
  assert.equal(await soundOf(dir, { ...film, soundtrack: undefined }, { ...o, voice: { file: 'v.wav', seconds: 2 } }), null, 'the renderer mixes a plain voice itself');
  writeFileSync(join(lines, '10.wav'), 'x');
  await assert.rejects(soundOf(dir, film, o), /VOICE_LINES: .*10\.wav holds no sound ffmpeg can read/);
  rmSync(join(lines, '10.wav'));
  await assert.rejects(soundOf(dir, film, o), /VOICE_LINES: the folder has 2 recordings and the film 3 scenes \(hook, action, result\)/);
});

test('mixFindings: a level, a voice and a drop that are off each get their code', () => {
  const codes = (o) => mixFindings({ lufs: -14.1, target_lufs: -14, peak: -1.3, voice_db: 9.5, drop_ms: 5, ...o }).map((x) => x.code);
  assert.deepEqual(codes({}), []);
  assert.deepEqual(codes({ lufs: NaN }), ['MIX_LEVEL']);
  assert.deepEqual(codes({ peak: -0.4 }), ['MIX_LEVEL']);
  assert.deepEqual(codes({ voice_db: 5 }), ['MIX_VOICE']);
  assert.deepEqual(codes({ drop_ms: -60 }), ['MIX_DROP']);
});

test('product-demo song: measures, moves the cuts, writes the project, and lint holds it to that song', (t) => {
  const dir = temp(t), project = join(dir, 'film'), file = join(dir, 'My "Song".wav');
  cpSync(join(ROOT, 'test/fixtures/launch'), project, { recursive: true });
  drums(file, { bpm: 174, first: 0.2, bars: 16, drop: 4 });
  const cli = (...args) => spawnSync(process.execPath, [join(ROOT, 'cli.mjs'), ...args], { encoding: 'utf8' });
  const fails = (re, ...args) => { const r = cli(...args); assert.equal(r.status, 1, r.stdout); assert.match(r.stdout + r.stderr, re); };
  const json = (f) => JSON.parse(readFileSync(join(project, f), 'utf8')), edit = (f, change) => { const x = json(f); change(x); writeFileSync(join(project, f), JSON.stringify(x)); };
  fails(/USAGE: the film has no song yet/, 'song', project);
  fails(/MUSIC_MISSING: no file at/, 'song', project, '--music', join(dir, 'none.mp3'));
  fails(/USAGE: --bpm fast/, 'song', project, '--music', file, '--bpm', 'fast');
  const before = json('film.json'), files = () => readdirSync(project, { recursive: true }).sort(), was = files();
  writeFileSync(join(dir, 'broken.wav'), 'x'); writeFileSync(join(dir, 'silent.wav'), wav({ left: new Float32Array(RATE * 9), right: new Float32Array(RATE * 9) }, RATE));
  fails(/SONG_UNREADABLE: music\/broken\.wav cannot be read/, 'song', project, '--music', join(dir, 'broken.wav'));
  fails(/SONG_UNREADABLE: music\/silent\.wav cannot be read: it is silent/, 'song', project, '--music', join(dir, 'silent.wav'));
  mkdirSync(join(dir, 'elsewhere')); symlinkSync(join(dir, 'elsewhere'), join(project, 'out'), 'junction');
  fails(/OUT_LINK: /, 'song', project, '--music', file);
  unlinkSync(join(project, 'out'));
  assert.deepEqual([files(), json('film.json')], [was, before], 'a song that fails leaves the project as it was');
  symlinkSync(file, join(dir, 'My-Song.wav'));
  const r = cli('song', project, '--music', join(dir, 'My-Song.wav'));
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /174 beats a minute, 16 bars, drops at bar 4/);
  assert.deepEqual(json('film.json').soundtrack, { song: 'music/My-Song.wav', bpm: 174, drop: 4 });
  assert.deepEqual(Object.keys(json('film.json').shots), Object.keys(before.shots));
  assert.deepEqual(json('film.before-song.json'), before);
  assert.equal(cli('lint', project).status, 0, cli('lint', project).stdout);
  fails(/ARGS: film\.json has a song of its own/, 'draft', project, '--music', file);
  edit('film.json', (f) => { f.shots.hero.D += 0.1; delete f.frames; });
  fails(/error OFF_BEAT in "end": .*run product-demo song again/, 'lint', project);
  assert.equal(cli('song', project).status, 0);
  assert.equal(cli('lint', project).status, 0);
  edit('film.json', (f) => { f.soundtrack.drop = 99; });
  fails(/error SONG_RANGE: bar 99: the song has 16 bars/, 'lint', project);
  fails(/SONG_RANGE: bar 99/, 'song', project);
  edit('film.json', (f) => { f.soundtrack.drop = 4; });
  edit('song.json', (s) => { s.sections = [[1, 'loud']]; });
  fails(/error SONG_MISSING: song\.json: sections/, 'lint', project);
  fails(/SONG_MISSING: song\.json: sections/, 'song', project); // a slip in a hand edit is not measured away
  writeFileSync(join(project, 'music/My-Song.wav'), 'x');
  fails(/SONG_EXISTS: the project has another music\/My-Song\.wav/, 'song', project, '--music', file);
  rmSync(join(project, 'song.json'));
  fails(/error SONG_MISSING: song\.json does not hold/, 'lint', project);
});

test('record: one file for each scene, only what changed is sent, and the key goes nowhere else', async (t) => {
  const dir = temp(t), film = read('examples/tasks/styles/pixel-ember/film.json'), sent = [], KEY = 'sk_made_up', said = [];
  talk(join(dir, 'take.wav'), 0.1, 1.5, 1.8);
  const script = (o) => writeFileSync(join(dir, 'voice.json'), JSON.stringify({ voice: 'madeUpVoice01', lines: ['One.', 'Two.', 'Three.'], ...o }));
  const get = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  const go = (o) => record(dir, film, { key: KEY, read: async (f) => get(f), fail: (code, detail) => { throw new Error(`${code}: ${detail}`); }, log: (l) => said.push(l),
    send: async (url, req) => { sent.push({ url, req }); return new Response(readFileSync(join(dir, 'take.wav'))); }, ...o });
  await assert.rejects(go(), /VOICE_SCRIPT: no voice\.json .*\(hook, action, result\)/);
  for (const [bad, why] of [[{ voice: '../x' }, /voice: the ID/], [{ lines: ['One.'] }, /lines: 1, and the film has 3 scenes/], [{ lines: ['a', ' ', 'c'] }, /lines: a list/], [{ speed: 2 }, /unknown key "speed"/]]) { script(bad); await assert.rejects(go(), why); }
  script();
  await assert.rejects(go({ key: undefined }), /VOICE_NO_KEY/);
  assert.equal(sent.length, 0);
  await go();
  assert.deepEqual(readdirSync(join(dir, 'voice')).sort(), ['01-hook.mp3', '02-action.mp3', '03-result.mp3', 'takes.json']);
  assert.ok(sent.every(({ url, req }) => new URL(url).origin === 'https://api.elevenlabs.io' && !url.includes(KEY) && !req.body.includes(KEY) && req.redirect === 'error'));
  await go(); assert.equal(sent.length, 3);
  script({ lines: ['One.', 'Two, again.', 'Three.'] });
  await go(); assert.deepEqual([sent.length, JSON.parse(sent[3].req.body)], [4, { text: 'Two, again.', model_id: 'eleven_v4' }]);
  script({ lines: ['One.', 'Two.', 'Four.'] });
  const refuse = async () => new Response(JSON.stringify({ detail: { message: `no credit for ${KEY}` } }), { status: 401 });
  await assert.rejects(go({ send: refuse }), (e) => /VOICE_API: ElevenLabs answered 401: no credit for \[key\]/.test(e.message) && !e.message.includes(KEY));
  assert.ok(!said.join().includes(KEY) && !readFileSync(join(dir, 'voice/takes.json'), 'utf8').includes(KEY));
  writeFileSync(join(dir, 'voice/takes.json'), '{}');
  await assert.rejects(go(), /01-hook\.mp3 was not recorded by this command/);
});

test('the built-in voice needs no key and no voice ID, sends nothing, and says it may not sound as good', async (t) => {
  const dir = temp(t), film = read('examples/tasks/styles/pixel-ember/film.json'), said = [];
  talk(join(dir, 'take.wav'), 0.1, 1.5, 1.8);
  const script = { lines: ['One.', 'Two.', 'Three.'] }, get = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return f.endsWith('voice.json') ? script : null; } };
  const go = (o) => record(dir, film, { builtIn: true, read: async (f) => get(f), fail: (code, detail) => { throw new Error(`${code}: ${detail}`); }, log: (l) => said.push(l),
    send: () => assert.fail('nothing is sent'), here: async (text, out) => { said.push(text); cpSync(join(dir, 'take.wav'), out); }, ...o });
  await go();
  assert.deepEqual(readdirSync(join(dir, 'voice')).sort(), ['01-hook.mp3', '02-action.mp3', '03-result.mp3', 'takes.json']);
  assert.match(said[0], /may not be as good as ElevenLabs/);
  await go();
  assert.equal(said.filter((l) => l === 'One.').length, 1, 'a line is recorded once');
  await assert.rejects(go({ builtIn: false }), /voice: the ID/);
});

test('the questions: a wrong answer is asked again, leaving stops, and the key is typed hidden', async () => {
  const typed = (...answers) => async (q, o) => { asked.push([q, o]); return answers.shift(); }, stop = () => { throw new Error('left'); };
  let asked = [];
  assert.match(NEEDED, /Ask the user.*may not be as good/);
  assert.equal(await chooseVoice(stop, typed('9', '', '2')), 'built-in');
  assert.equal(asked.length, 3);
  assert.deepEqual(await chooseVoice(stop, typed('3', 'me.wav')), { file: 'me.wav' });
  await assert.rejects(chooseVoice(stop, typed(null)), /left/);
  const scenes = [{ id: 'a', at: 0 }, { id: 'b', at: 2 }];
  assert.deepEqual(await completeScript({}, scenes, { builtIn: true }, stop, typed('One.', '', 'Two.')), { lines: ['One.', 'Two.'] });
  assert.deepEqual(await completeScript({ lines: ['x', 'y'] }, scenes, { builtIn: false }, stop, typed('../no', 'madeUpVoice01')), { lines: ['x', 'y'], voice: 'madeUpVoice01' });
  asked = [];
  assert.equal(await askKey(stop, typed('', 'k')), 'k');
  assert.ok(asked.every(([, o]) => o.hidden));
});

test('tidy: the same JSON, short lists on one line', () => {
  const film = { ...read('examples/tasks/film.json'), hit: { shot: 'hours', at: 2.4 }, brief: 'a [ b ] { c }' };
  assert.deepEqual(JSON.parse(tidy(film)), film);
  assert.match(tidy(film), /\n {2}"hit": \{ "shot": "hours", "at": 2\.4 \},\n/);
});
