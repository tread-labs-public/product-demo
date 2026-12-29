// The sound effects' synthesizer: every sound is drawn from numbers (no samples), seeded so a film sounds the same on
// every render. render.mjs mixes the track over the music. launch/sfx.mjs says which sound plays when.
// A seeded generator (mulberry32) and its normal deviates (Box-Muller): the same film, the same noise.
function random(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let a = h >>> 0;
  const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(Math.max(u(), 1e-12))) * Math.cos(2 * Math.PI * u());
}
// RBJ biquads: lowpass, highpass, bandpass (0 dB peak). Two in a row make a 4th-order one.
export function biquad(type, f, q, rate) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.45)) / rate, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
  const b = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : type === 'hp' ? [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2] : [al, 0, -al];
  const a0 = 1 + al;
  return { b0: b[0] / a0, b1: b[1] / a0, b2: b[2] / a0, a1: (-2 * cs) / a0, a2: (1 - al) / a0 };
}
function run(x, c, times = 2) {
  for (let k = 0; k < times; k += 1) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i += 1) {
      const y = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y;
    }
  }
  return x;
}
const band = (lo, hi, rate) => biquad('bp', Math.sqrt(lo * hi), Math.sqrt(lo * hi) / (hi - lo), rate);

// The sound library: each returns a mono Float64Array at `rate`.
function voice(cue, rate, fps, noise) {
  const sec = (s) => Math.round(s * rate);
  const env = (t, att, dec) => (t < att ? 0.5 - 0.5 * Math.cos((Math.PI * t) / att) : 1) * Math.exp(-Math.max(t - att, 0) / dec);
  const white = (n) => { const x = new Float64Array(n); for (let i = 0; i < n; i += 1) x[i] = noise(); return x; };
  const p = cue.pitch ?? 1;
  if (cue.sound === 'click') {
    const n = sec(0.14), tr = run(white(n), biquad('hp', 3800, 0.707, rate)), y = new Float64Array(n);
    for (let i = 0, ph = 0; i < n; i += 1) {
      const t = i / rate; ph += (2 * Math.PI * (300 * p + (160 * p - 300 * p) * (i / n))) / rate;
      y[i] = Math.tanh((tr[i] * env(t, 0.0004, 0.0035) * 0.8 + Math.sin(2 * Math.PI * 2350 * p * t) * env(t, 0.0006, 0.016) * 0.45 + Math.sin(ph) * env(t, 0.001, 0.032) * 0.6) * 1.3);
    }
    return y;
  }
  if (cue.sound === 'tick') {
    const n = sec(0.06), tr = run(white(n), biquad('hp', 5200, 0.707, rate)), y = new Float64Array(n);
    for (let i = 0; i < n; i += 1) { const t = i / rate; y[i] = tr[i] * env(t, 0.0003, 0.0025) * (cue.air ?? 0.6) + Math.sin(2 * Math.PI * 3100 * p * t) * env(t, 0.0004, cue.dec ?? 0.01) * 0.5; }
    return y;
  }
  if (cue.sound === 'pop') {
    const n = sec(0.4), a = run(white(n), band(700, 4200, rate)), y = new Float64Array(n);
    for (let i = 0, ph = 0; i < n; i += 1) {
      const t = i / rate; ph += (2 * Math.PI * (170 * p * Math.exp(-t / 0.045) + 92 * p)) / rate;
      y[i] = Math.tanh((Math.sin(ph) * env(t, 0.0015, cue.dec ?? 0.1) * 0.95 + a[i] * env(t, 0.0008, 0.025) * 0.22) * 1.35);
    }
    return y;
  }
  if (cue.sound === 'whoosh' || cue.sound === 'air') {
    // Noise through a band that sweeps up to its peak and back three quarters down, under a sin² rise and cos² fall.
    const [lo, hi, peak] = cue.sound === 'air' ? [500, 3200, 0.55] : [280, 2600, 0.5];
    const n = sec((cue.frames ?? 10) / fps + 0.12), x = white(n), y = new Float64Array(n);
    let c = band(lo, hi, rate), x1 = 0, x2 = 0, y1 = 0, y2 = 0, top = 1e-12;
    for (let i = 0; i < n; i += 1) {
      const u = i / n;
      if (i % 32 === 0) {
        const fc = u < peak ? lo * (hi / lo) ** (u / peak) : hi * (lo / hi) ** (((u - peak) / (1 - peak)) * 0.75);
        c = biquad('bp', fc, 1.2, rate);
      }
      const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v;
      y[i] = v * (u < peak ? Math.sin((Math.PI / 2) * (u / peak)) ** 2 : Math.cos((Math.PI / 2) * ((u - peak) / (1 - peak))) ** 2);
      top = Math.max(top, Math.abs(y[i]));
    }
    for (let i = 0; i < n; i += 1) y[i] /= top;
    return y;
  }
  if (cue.sound === 'impact') {
    const dec = 0.25, n = sec(dec * 4 + 0.2), f0 = cue.f0 ?? 56;
    const cr = run(white(n), biquad('lp', 6500, 0.707, rate)), bd = run(white(n), band(90, 900, rate)), y = new Float64Array(n);
    for (let i = 0, ph = 0; i < n; i += 1) {
      const t = i / rate; ph += (2 * Math.PI * f0 * (1 + 1.6 * Math.exp(-t / 0.028))) / rate;
      y[i] = Math.tanh((Math.sin(ph) * env(t, 0.0015, dec) * 1.1 + cr[i] * env(t, 0.0004, 0.016) * 0.55 + bd[i] * env(t, 0.002, 0.07) * 0.5) * 1.15 * (cue.size ?? 1));
    }
    return y;
  }
  if (cue.sound === 'chime') {
    const dec = cue.dec ?? 0.9, b = cue.bright ?? 1, f = cue.note, n = sec(dec * 4.6), y = new Float64Array(n);
    const partials = [[1, 1, 1], [2, 0.3 * b, 0.55], [3.01, 0.14 * b, 0.34], [4.07, 0.06 * b, 0.22], [1.003, 0.25, 0.8]];
    for (let i = 0; i < n; i += 1) {
      const t = i / rate;
      let s = 0;
      for (const [m, a, k] of partials) s += Math.sin(2 * Math.PI * f * m * t) * env(t, 0.0012, dec * k) * a;
      y[i] = s * 0.55;
    }
    return y;
  }
  // The mixer's own two (audio/mix.mjs): noise and a tone that climb into the big moment, and the low hit that lands on it.
  if (cue.sound === 'riser') {
    const n = sec(cue.frames / fps), x = white(n), y = new Float64Array(n);
    let c, x1 = 0, x2 = 0, y1 = 0, y2 = 0, ph = 0;
    for (let i = 0; i < n; i += 1) {
      const u = i / n;
      if (i % 32 === 0) c = biquad('bp', 320 * 22 ** u, 1.4, rate);
      const v = c.b0 * x[i] + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
      x2 = x1; x1 = x[i]; y2 = y1; y1 = v; ph += (2 * Math.PI * 220 * 4 ** u) / rate;
      y[i] = (v * 0.5 + Math.sin(ph) * 0.1) * u ** 2.4;
    }
    return y;
  }
  if (cue.sound === 'boom') {
    const n = sec(1.2), f0 = cue.f0 ?? 92, y = new Float64Array(n);
    for (let i = 0; i < n; i += 1) { const t = i / rate; y[i] = Math.sin(2 * Math.PI * (38 * t + (f0 - 38) * 0.07 * (1 - Math.exp(-t / 0.07)))) * Math.exp(-t / 0.26) * Math.min(1, t / 0.004); }
    return y;
  }
  throw new Error(`sfx: unknown sound "${cue.sound}"`);
}

/** The effects track: { left, right } Float32Arrays of `seconds` at `rate`, each cue placed at its frame (fps) with its
 *  gain and an equal-power pan (from, to across the sound), its last 30 ms faded so nothing clicks off. */
export function synth(cues, { seconds, fps, rate, seed }) {
  const N = Math.round(seconds * rate), left = new Float32Array(N), right = new Float32Array(N), noise = random(seed);
  for (const cue of cues) {
    const y = voice(cue, rate, fps, noise), i0 = Math.round((cue.f / fps) * rate), fade = Math.min(Math.round(0.03 * rate), y.length >> 2);
    const [p0, p1] = Array.isArray(cue.pan) ? cue.pan : [cue.pan ?? 0, cue.pan ?? 0];
    for (let i = 0; i < y.length && i0 + i < N; i += 1) {
      if (i0 + i < 0) continue;
      const tail = i >= y.length - fade ? Math.cos((Math.PI / 2) * ((i - (y.length - fade)) / fade)) ** 2 : 1;
      const ang = ((Math.max(-1, Math.min(1, p0 + (p1 - p0) * (i / y.length))) + 1) * Math.PI) / 4;
      const v = y[i] * cue.gain * tail;
      left[i0 + i] += v * Math.cos(ang);
      right[i0 + i] += v * Math.sin(ang);
    }
  }
  return { left, right };
}

/** A stereo 32-bit float WAV of synth's track, for ffmpeg. */
export function wav({ left, right }, rate) {
  const n = left.length, bytes = n * 8, v = new DataView(new ArrayBuffer(44 + bytes));
  const tag = (o, s) => { for (let i = 0; i < 4; i += 1) v.setUint8(o + i, s.charCodeAt(i)); };
  tag(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); tag(8, 'WAVE'); tag(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 3, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 8, true); v.setUint16(32, 8, true); v.setUint16(34, 32, true); tag(36, 'data'); v.setUint32(40, bytes, true);
  for (let i = 0; i < n; i += 1) { v.setFloat32(44 + i * 8, left[i], true); v.setFloat32(48 + i * 8, right[i], true); }
  return new Uint8Array(v.buffer);
}

/** The frames of the cues the music dips under (the hit). */
export const ducks = (cues) => cues.filter((c) => c.duck).map((c) => c.f);
