// Measures a song: its tempo, its first bar line, its bars, its drops and where its energy changes. Code hears a tempo well,
// but which beat starts the bar only when the drums say so: a person checks it on the click preview (soundtrack.mjs).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { BAR } from '../film/template/grid.mjs';

const run = promisify(execFile);
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const R = 12000, HOP = 12; // the envelopes: one value a millisecond
export const SECONDS = 300; // of a file read: more than any film needs
export const SURE = 1.2; // under this, which beat starts the bar is a toss-up
const SLOW = 95, FAST = 190; // the tempos the search tries, in beats a minute

/** A file's samples, interleaved Float32Array, through the ffmpeg audio filter af. */
export async function decode(file, { rate = 48000, channels = 2, af = 'anull', loop = false, seconds = SECONDS } = {}) {
  const { stdout: b } = await run(FFMPEG, ['-v', 'error', '-nostdin', ...(loop ? ['-stream_loop', '-1'] : []), '-i', file, '-map', '0:a:0', '-t', String(seconds), '-af', af, '-ac', String(channels), '-ar', String(rate), '-f', 'f32le', '-'],
    { encoding: 'buffer', maxBuffer: 1 << 28 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)));
}

// The level (dB) every millisecond, and how fast it rises over the next 5 ms: highest as a sound starts.
function level(x) {
  const n = Math.floor(x.length / HOP), e = new Float64Array(n);
  for (let i = 0; i < n; i += 1) { let s = 0; for (let j = 0; j < HOP; j += 1) s += x[i * HOP + j] ** 2; e[i] = 10 * Math.log10(1e-6 + s / HOP); }
  return e;
}
function rises(e) {
  const o = new Float64Array(e.length);
  for (let i = 0; i + 5 < e.length; i += 1) o[i] = Math.max(0, e[i + 5] - e[i]);
  const m = o.reduce((a, b) => a + b, 0) / o.length;
  return o.map((v) => v - m);
}
// The best tempo and phase of a comb of beats laid on o, over tempos lo to hi.
function comb(o, lo, hi, step, stride) {
  let best = { score: -Infinity };
  for (let bpm = lo; bpm <= hi + 1e-9; bpm += step) {
    const p = 60000 / bpm;
    for (let ph = 0; ph < p; ph += stride) {
      let s = 0, n = 0;
      for (let t = ph; t < o.length - 2; t += p) { const i = Math.round(t); s += Math.max(o[i], o[i + 1], i ? o[i - 1] : 0); n += 1; }
      if (s / n > best.score) best = { score: s / n, bpm, ph };
    }
  }
  return best;
}

/** { bpm, first, bars, drops, sections, sure } of a song. bpm: the tempo to measure at, when the search picks a wrong one.
 *  sure: how far the bar's first beat beats the next best guess (under SURE is a toss-up). Throws on a silent file. */
export async function measure(file, { bpm: known } = {}) {
  const [lo, mid, hi, all] = await Promise.all(['lowpass=100', 'highpass=1500,lowpass=5000', 'highpass=2000', 'anull'].map((af) => decode(file, { rate: R, channels: 1, af })));
  if (!all.some((v) => Math.abs(v) > 1e-3)) throw new Error('it is silent');
  const loudness = level(all), peak = loudness.reduce((a, b) => Math.max(a, b), -Infinity), start = loudness.findIndex((v) => v > peak - 30) / 1000;
  const top = rises(level(hi)), o = rises(level(lo)).map((v, i) => v + top[i]);

  // One tempo's fit: its beats to a hundredth of a beat a minute, then the bar's first beat, where the drums say so: the
  // kick on 1 (and, in drum and bass, on the "and" of 3), the snare on 2 and 4.
  const fit = (about) => {
    const { bpm, ph, score } = comb(o, about - 0.3, about + 0.3, 0.01, 1), beat = 60 / bpm, t0 = ph / 1000;
    // how hard a drum starts on each sixteenth of a bar: the 40 ms after it against the 25 ms before, in dB
    const grid = (x) => Array.from({ length: 16 }, (_, j) => {
      const db = (from, to) => { let s = 0; for (let i = Math.round(from * R); i < to * R; i += 1) s += (x[i] ?? 0) ** 2; return 10 * Math.log10(1e-7 + s / ((to - from) * R)); };
      let s = 0, n = 0;
      for (let t = t0 + (j * beat) / 4; t < x.length / R - 0.1; t += BAR * beat) { s += Math.max(0, db(t, t + 0.04) - db(t - 0.03, t - 0.004)); n += 1; }
      return s / n;
    });
    const K = grid(lo), S = grid(mid), of = (G, k, ...at) => at.reduce((x, j) => x + G[(4 * k + j) % 16], 0) / (G.reduce((x, v) => x + v, 0) || 1);
    const vote = [0, 1, 2, 3].map((k) => 2 * of(K, k, 0) + of(K, k, 10) + 2 * of(S, k, 4, 12)), best = Math.max(...vote);
    // On a toss-up (a kick on every beat), the beat the song starts on.
    const off = (k) => { const d = (((t0 + k * beat - start) / (BAR * beat)) % 1 + 1) % 1; return Math.min(d, 1 - d); };
    const k = [0, 1, 2, 3].filter((j) => vote[j] * SURE >= best).reduce((a, j) => (off(j) < off(a) ? j : a), vote.indexOf(best));
    return { bpm, first: t0 + k * beat, score, sure: vote[k] / Math.max(...vote.filter((_, i) => i !== k)) || 0 };
  };
  // A syncopated kick can fit two thirds or three quarters of the tempo nearly as well. The song's own tempo fits the beats
  // best, and there the drums mark one beat of the bar above the others.
  const wide = known ?? comb(smooth(o, 8), SLOW, FAST, 0.1, 8).bpm;
  const { bpm, first, sure } = (known ? [1] : [1, 3 / 2, 4 / 3, 3 / 4, 2 / 3]).map((r) => wide * r).filter((b) => known || (b >= SLOW && b <= FAST))
    .map(fit).reduce((a, b) => (b.score * b.sure > a.score * a.sure ? b : a));

  const bar = (BAR * 60) / bpm, L = [];
  for (let b = 0; first + (b + 1) * bar <= all.length / R + 0.02; b += 1) {
    let s = 0; const a = Math.round((first + b * bar) * R), z = Math.round((first + (b + 1) * bar) * R);
    for (let i = a; i < Math.min(z, all.length); i += 1) s += all[i] ** 2;
    L.push(10 * Math.log10(1e-9 + s / (z - a)));
  }
  // Full: within 4 dB of the song's loud quarter. A bar or two of calm between full ones is a fill, not a section.
  const loud = [...L].sort((a, b) => b - a)[Math.floor(L.length / 4)];
  const runs = (kinds) => kinds.flatMap((kind, b) => (kind !== kinds[b - 1] ? [[b, kind]] : []));
  const kinds = L.map((v) => (v > loud - 4 ? 'full' : 'calm'));
  for (const short of ['calm', 'full']) {
    runs(kinds).forEach(([b, kind], i, all) => { const end = all[i + 1]?.[0] ?? kinds.length; if (i && kind === short && end - b <= 2) kinds.fill(kinds[b - 1], b, end); });
  }
  const sections = runs(kinds);
  return { bpm: +bpm.toFixed(2), first: +first.toFixed(3), bars: L.length, drops: sections.filter(([b, kind]) => b && kind === 'full').map(([b]) => b), sections, sure: +sure.toFixed(2) };
}
function smooth(o, w) {
  const out = new Float64Array(o.length);
  for (let i = 0; i < o.length; i += 1) { let m = -Infinity; for (let j = Math.max(0, i - w); j <= Math.min(o.length - 1, i + w); j += 1) m = Math.max(m, o[j]); out[i] = m; }
  return out;
}

/** Where, within `within` s of t, a mono signal gets louder fastest (s): a downbeat's own second, measured. */
export function onset(x, rate, t, within = 0.06) {
  const hop = Math.round(rate / 1000), from = Math.round((t - within) * 1000), n = Math.round(within * 2000);
  const e = Array.from({ length: n + 41 }, (_, i) => { let s = 0; for (let j = 0; j < hop; j += 1) s += (x[(from - 20 + i) * hop + j] ?? 0) ** 2; return s; });
  const sum = (a) => e.slice(a, a + 20).reduce((s, v) => s + v, 0);
  let best = [-Infinity, 0];
  for (let i = 0; i <= n; i += 1) { const v = sum(i + 20) - sum(i); if (v > best[0]) best = [v, i]; }
  return (from + best[1]) / 1000;
}
