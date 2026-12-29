// The mixer: a film's music, voice and effects as three stems, summed and mastered once. Placement, ducking, the muffle
// and the room are samples in JavaScript; tone, dynamics and the encode are ffmpeg's.
//   music    the song's arrangement (arrange.mjs), closed down before the big moment and open on it, under the voice
//   voice    the recorded lines, each at its own second (voice.mjs)
//   effects  the page's cues, and three the mixer adds: a riser into the big moment, a low hit on it and one on the stop
// Every level is one number in MIX.
import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { biquad, synth, wav } from '../film/template/sfx.mjs';
import { decode, onset } from './beats.mjs';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const RATE = 48000;
export const MIX = {
  lufs: -14, peakDb: -1.8, // the master; an AAC encode adds up to half a dB to the peak
  musicLufs: -17, voiceLufs: -16, effectsDb: -1.5, voicedEffectsDb: -3,
  // deeper than db when the music would sit less than `under` dB below the voice
  duck: { db: -7.5, under: 9.5, most: -14, inS: 0.14, outS: 0.32, gapS: 0.5, earlyS: 0.05 },
  dip: { db: -4, inS: 0.03, holdS: 0.12, outS: 0.2 }, // under a big hit
  muffle: { closed: 520, open: 2000, gain: 1.25, gapDb: -14 },
  joinS: 0.012, fadeInS: 0.03, fadeOutS: 1.4, ringS: 0.32,
  riser: 0.3, boom: 0.5, stopBoom: 0.36, room: 0.14,
};
const db = (x) => 10 ** (x / 20);
const power = (x, a, z) => { let s = 0; for (let i = a; i < z; i += 1) s += x.left[i] ** 2 + x.right[i] ** 2; return s; };
const stereo = (n) => ({ left: new Float32Array(n), right: new Float32Array(n) });
const at = (s) => Math.round(s * RATE);
const scale = (x, g) => { for (const c of [x.left, x.right]) for (let i = 0; i < c.length; i += 1) c[i] *= g; };
const add = (to, x, g = 1) => { for (const c of ['left', 'right']) for (let i = 0; i < to[c].length; i += 1) to[c][i] += x[c][i] * g; };

/** A file's loudness: { lufs, peak } (integrated LUFS, true peak dB). */
export async function loudness(file, af = '') {
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostdin', '-nostats', '-i', file, '-vn', '-af', `${af}${af && ','}loudnorm=print_format=json`, '-f', 'null', '-']);
  const m = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
  return { lufs: Number(m.input_i), peak: Number(m.input_tp) };
}

// Adds n samples of the interleaved source x, from sample `from`, to out at sample `to`, faded over `fade` samples: the
// fade in runs before `to` and the fade out before to + n, so a join is over when the bar starts.
function lay(out, x, to, from, n, fade) {
  const N = out.left.length, S = x.length / 2;
  for (let i = -fade; i < n; i += 1) {
    const o = to + i, s = from + i;
    if (o < 0 || o >= N || s < 0 || s >= S) continue;
    const g = i < 0 ? Math.sin((Math.PI / 2) * ((i + fade) / fade)) : i >= n - fade ? Math.cos((Math.PI / 2) * ((i - (n - fade)) / fade)) : 1;
    out.left[o] += x[2 * s] * g; out.right[o] += x[2 * s + 1] * g;
  }
}

// A gain curve in dB: 0, down to db across each [a, b] (s), eased in before a and out after b.
function curve(n, spans, depth, inS, outS) {
  const g = new Float32Array(n);
  for (const [a, b] of spans) {
    for (let i = Math.max(0, at(a - inS)); i < Math.min(n, at(b + outS)); i += 1) {
      const t = i / RATE, u = t < a ? (t - (a - inS)) / inS : t > b ? 1 - (t - b) / outS : 1;
      g[i] = Math.min(g[i], depth * (0.5 - 0.5 * Math.cos(Math.PI * u)));
    }
  }
  return g;
}
const apply = (x, g) => { for (const c of [x.left, x.right]) for (let i = 0; i < c.length; i += 1) if (g[i]) c[i] *= db(g[i]); };

// Closes the music from `from` to the hit (s) behind a falling lowpass that starts to open, with a breath just before it.
function muffle(x, from, hit) {
  const { closed, open, gain, gapDb } = MIX.muffle, a = at(from), z = Math.min(at(hit), x.left.length), n = z - a, breath = Math.min(n, at(0.3));
  for (const c of [x.left, x.right]) {
    const st = [[0, 0, 0, 0], [0, 0, 0, 0]];
    let k;
    for (let i = 0; i < n; i += 1) {
      const u = i / n, shut = Math.min(1, u / 0.2);
      if (i % 32 === 0) k = biquad('lp', u < 0.2 ? 16000 * (closed / 16000) ** shut : closed * (open / closed) ** ((u - 0.2) / 0.8), 0.707, RATE);
      let v = c[a + i];
      for (const s of st) { const y = k.b0 * v + k.b1 * s[0] + k.b2 * s[1] - k.a1 * s[2] - k.a2 * s[3]; s[1] = s[0]; s[0] = v; s[3] = s[2]; s[2] = y; v = y; }
      const w = Math.max(0, (i - (n - breath)) / breath);
      c[a + i] = v * (1 + (gain - 1) * shut) * db(gapDb * w * w);
    }
  }
}

// A small room (four combs and two allpasses a side), its lows cut: the tail of an effect, and of the song as it stops.
function room(x) {
  const out = stereo(x.left.length);
  for (const [c, shift] of [['left', 0], ['right', 23]]) {
    const src = x[c], y = out[c], hp = biquad('hp', 260, 0.707, RATE), h = [0, 0, 0, 0];
    const combs = [1557, 1617, 1491, 1422].map((d) => ({ b: new Float32Array(d + shift), i: 0, lp: 0 }));
    const pass = [556, 341].map((d) => ({ b: new Float32Array(d + shift), i: 0 }));
    for (let i = 0; i < src.length; i += 1) {
      const v = hp.b0 * src[i] + hp.b1 * h[0] + hp.b2 * h[1] - hp.a1 * h[2] - hp.a2 * h[3];
      h[1] = h[0]; h[0] = src[i]; h[3] = h[2]; h[2] = v;
      let s = 0;
      for (const q of combs) { const o = q.b[q.i]; q.lp = o * 0.7 + q.lp * 0.3; q.b[q.i] = v + q.lp * 0.8; q.i = (q.i + 1) % q.b.length; s += o; }
      for (const q of pass) { const o = q.b[q.i], w = s + o * 0.5; q.b[q.i] = w; q.i = (q.i + 1) % q.b.length; s = o - w * 0.5; }
      y[i] = s * 0.25;
    }
  }
  return out;
}

const merge = (spans, gap) => spans.reduce((out, [a, b]) => { const p = out.at(-1); if (p && a - p[1] < gap) p[1] = Math.max(p[1], b); else out.push([a, b]); return out; }, []);

/** What a mix's log says is wrong with it: [{ code, detail }]. */
export function mixFindings(log) {
  const out = [], bad = (code, detail) => out.push({ code, detail });
  if (!(Math.abs(log.lufs - log.target_lufs) <= 0.5) || !(log.peak <= -1)) bad('MIX_LEVEL', `${log.lufs} LUFS, peak ${log.peak} dB (${log.target_lufs} LUFS within 0.5, at most -1 dB)`);
  if (log.voice_db !== null && !(log.voice_db >= 8)) bad('MIX_VOICE', `the voice is ${log.voice_db} dB over the music (at least 8)`);
  if (log.drop_ms !== null && !(Math.abs(log.drop_ms) <= 40)) bad('MIX_DROP', `the song's drop is ${log.drop_ms} ms from the hit (at most 40): give another "drop" in film.json, or measure the song again`);
  return out;
}

/** Mixes a film. sound: { song, voice }. song: null, { file, name } for music that only plays under the film (it repeats and
 *  fades out), or that with { hit, rate, stop, ring, muffle, pieces } (arrange.mjs). voice: null or { pieces: [{ file, at, from,
 *  to }], speech: [[a, b]] }. cues: the page's. Writes work/mix.m4a. Returns { file, log }; mixFindings judges the log. */
export async function mixFilm(sound, cues, { frames, fps, seed, work }) {
  const n = Math.round((frames / fps) * RATE), end = n / RATE, { song, voice } = sound, arranged = Boolean(song?.pieces);
  const tmp = async (name, x) => { const f = join(work, `${name}.wav`); await writeFile(f, wav(x, RATE)); return f; };
  const level = async (name, x, lufs) => { const { lufs: is } = await loudness(await tmp(name, x)); if (Number.isFinite(is)) scale(x, db(lufs - is)); };

  // Music
  const music = stereo(n), join12 = at(MIX.joinS);
  let src, from, dropMs = null;
  if (song) {
    const bent = arranged && song.rate !== 1 ? `asetrate=${Math.round(RATE * song.rate)},aresample=${RATE},` : '';
    src = await decode(song.file, { rate: RATE, af: `aresample=${RATE},${bent}highpass=f=32`, ...(!arranged && { loop: true, seconds: end }) });
    from = (s) => at(s / (song.rate ?? 1));
    for (const p of song.pieces ?? [{ at: 0, to: end, from: 0 }]) lay(music, src, at(p.at), from(p.from), at(p.to) - at(p.at), join12);
    await level('music', music, MIX.musicLufs);
  }
  if (arranged) {
    dropMs = (onset(music.left.map((v, i) => (v + music.right[i]) / 2), RATE, song.hit) - song.hit) * 1000;
    muffle(music, song.muffle, song.hit);
    const tail = stereo(n), g = from(song.ring), peak = Math.max(1e-6, ...[0, 1, 2, 3].map((k) => rms(music, song.stop - (k + 1) * 0.1, 0.1)));
    lay(tail, src, at(song.stop), g, n - at(song.stop), join12);
    for (const c of [tail.left, tail.right]) for (let i = at(song.stop); i < n; i += 1) c[i] *= Math.exp(-(i / RATE - song.stop) / MIX.ringS);
    scale(tail, peak / Math.max(1e-6, rms(tail, song.stop, 0.1)));
    add(music, tail); add(music, room(tail), 0.5);
  }
  const fadeOut = arranged ? n : n - at(MIX.fadeOutS); // an arranged song rings out by itself
  for (const c of [music.left, music.right]) {
    for (let i = 0; i < Math.min(n, at(MIX.fadeInS)); i += 1) c[i] *= i / at(MIX.fadeInS);
    for (let i = Math.max(0, fadeOut); i < n; i += 1) c[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - fadeOut)) / (n - fadeOut));
  }

  // Voice
  const said = stereo(n), spans = voice ? merge(voice.speech, MIX.duck.gapS).map(([a, b]) => [a - MIX.duck.earlyS, b]) : [];
  let voiceDb = null, depth = 0;
  if (voice) {
    for (const p of voice.pieces) {
      const take = await decode(p.file, { rate: RATE, af: 'highpass=f=75,deesser=i=0.35,acompressor=threshold=-22dB:ratio=3:attack=6:release=120' });
      lay(said, take, at(p.at), at(p.from), at(p.to) - at(p.from), at(0.008));
    }
    await level('voice', said, MIX.voiceLufs);
    const over = () => { let v = 0, m = 0; for (const [a, b] of voice.speech) { v += power(said, at(a), Math.min(n, at(b))); m += power(music, at(a), Math.min(n, at(b))); } return 10 * Math.log10(v / Math.max(m, 1e-12)); };
    if (song) depth = Math.max(MIX.duck.most, Math.min(MIX.duck.db, over() - MIX.duck.under));
    apply(music, curve(n, spans, depth, MIX.duck.inS, MIX.duck.outS));
    if (song) voiceDb = over();
  }

  // Effects
  const f = (s) => s * fps, own = arranged ? [
    { f: f(Math.max(0, song.muffle, song.hit - 1.4)), sound: 'riser', gain: MIX.riser, pan: 0, frames: (song.hit - Math.max(0, song.muffle, song.hit - 1.4)) * fps },
    { f: f(song.hit), sound: 'boom', gain: MIX.boom, pan: 0, f0: 120, duck: true }, { f: f(song.stop), sound: 'boom', gain: MIX.stopBoom, pan: 0 }] : [];
  const all = [...cues, ...own], hits = stereo(n), { db: dip, inS, holdS, outS } = MIX.dip;
  add(hits, synth(all, { seconds: end, fps, rate: RATE, seed }));
  add(hits, room(hits), MIX.room);
  scale(hits, db(voice ? MIX.voicedEffectsDb : MIX.effectsDb));
  apply(music, curve(n, all.filter((c) => c.duck).map((c) => [c.f / fps, c.f / fps + holdS]), dip, inS, outS));

  // Sum and master: gentle compression, then a gain into a limiter at four times the rate, measured on the AAC and corrected.
  const sum = stereo(n);
  for (const x of [music, said, hits]) add(sum, x);
  const raw = await tmp('sum', sum), file = join(work, 'mix.m4a'), want = MIX.lufs, press = 'acompressor=threshold=-15dB:ratio=2:attack=12:release=160';
  let top = MIX.peakDb, gain = want - (await loudness(raw, press)).lufs, made;
  const master = () => `${press},volume=${gain.toFixed(3)}dB,aresample=${RATE * 4},alimiter=limit=${db(top).toFixed(5)}:attack=2:release=60:level=disabled,aresample=${RATE}`;
  for (let k = 0; k < 4; k += 1) {
    // timestamps rebuilt from the sample count, so the AAC edit list ends on the film's last frame
    await run(FFMPEG, ['-v', 'error', '-nostdin', '-y', '-i', raw, '-af', `${master()},apad,atrim=end_sample=${n},asettb=1/${RATE},asetpts=N`, '-c:a', 'aac', '-b:a', '256k', '-ar', String(RATE), '-ac', '2', '-movflags', '+faststart', file]);
    made = await loudness(file);
    if (Math.abs(want - made.lufs) < 0.1 && made.peak <= -1.1) break;
    gain += want - made.lufs;
    if (made.peak > -1.1) top -= made.peak + 1.3;
  }
  const r1 = (x) => (x === null ? null : +x.toFixed(1));
  return { file, log: { target_lufs: want, ...made, voice_db: r1(voiceDb), drop_ms: r1(dropMs) } };
}
function rms(x, a, s) { const i = Math.max(0, at(a)), z = Math.min(x.left.length, at(a + s)); return Math.sqrt(power(x, i, z) / Math.max(1, 2 * (z - i))); }
