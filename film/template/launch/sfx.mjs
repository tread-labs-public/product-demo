// The film's sound effects, read off its own clock, so a director writes nothing and every sound has a cause on screen:
// air as the title's horizon rises, a chime as its line is lit, a whoosh as the rim sweeps out, a click on each cursor
// click, a whoosh peaking on each dive or whip cut, a pop as a dropped card lands (softer on its bounce), ticks while a
// value rolls, a tick as each part of a shot's swaps lands, a pop as one pops, an impact and two chimes on the hit (the music dips), air as the last card recedes, and
// on the end card an impact and chime as the logo settles, the click and a tick per character of the address. Captions
// are silent. Pure: the page publishes launchCues(K) as window.__film.cues, render.mjs draws them with ../sfx.mjs synth.
import { FPS, directed, scenesOf, shotClock, track } from './compose.mjs';
import { bookendClock } from './bookends.mjs';

// Gains are linear, against the music at -7 dB: a louder or quieter effect is its number here.
export const LAUNCH_SFX = {
  air: 0.1, accent: 0.12, wipe: 0.14, click: 0.3, cut: 0.28, land: 0.15, bounce: 0.07, roll: 0.07, rollLand: 0.12, swap: 0.07,
  pop: 0.15, hit: 0.32, hitChime: 0.16, recede: 0.08, logo: 0.22, logoChime: 0.18, url: 0.09,
  pan: 0.6, // a whip travels right to left (in from the right, out to the left): its whoosh pans with it
};
const NOTE = { D5: 587.33, A5: 880, D6: 1174.66 };
const CUT = 10; // a cut's whoosh, in frames, peaking on the cut

/** The cues of a film K (film.json with its brand): [{ f, sound, gain, pan, ... }] by f (film frames). */
export function launchCues(K) {
  const S = LAUNCH_SFX, out = [];
  const add = (t, sound, gain, rest = {}) => out.push({ f: +(t * FPS).toFixed(3), sound, gain, pan: 0, ...rest });
  const { shots, durs, starts } = scenesOf(K);
  const cut = (t, pan = 0) => add(t - CUT / 2 / FPS, 'whoosh', S.cut, { frames: CUT, pan });
  const ticks = (a, b, n, gain, last) => { for (let i = 1; i <= n; i += 1) add(a + ((b - a) * i) / n, 'tick', i === n && last ? last : gain, { pitch: 1.1 + 0.02 * i, dec: 0.006, air: 0.35 }); };
  const bodies = shots.filter((sh) => !sh.bookend);

  shots.forEach((sh, k) => {
    const a = starts[k], at = (x) => a + x;
    if (sh.bookend) {
      const B = bookendClock(sh.bookend, sh, K.motion, durs[k], track);
      if (sh.bookend === 'title') {
        const { rise, out } = B.tr;
        add(at(rise.at), 'air', S.air, { frames: Math.round(rise.dur * FPS) });
        add(at(B.lit), 'chime', S.accent, { note: NOTE.D6, dec: 0.5 });
        add(at(out.at), 'whoosh', S.wipe, { frames: Math.round(out.dur * FPS) });
      }
      if (sh.bookend === 'end') {
        const { logo, url } = B.tr;
        add(at(logo.at + logo.dur), 'impact', S.logo, { size: 0.6, f0: 73.4 });
        add(at(logo.at + logo.dur), 'chime', S.logoChime, { note: NOTE.D5, dec: 1.4, bright: 0.7 });
        if (!url) return;
        add(at(B.click), 'click', S.click);
        ticks(at(url.at), at(url.at + url.dur), sh.brand.url.length, S.url);
      }
      return;
    }
    const D = directed(K, sh), L = D.layout, { tracks } = shotClock(D);
    if (L.pointer?.click !== undefined) add(at(L.pointer.click), 'click', S.click);
    // the cut out of it: a dive or a whip whooshes, peaking where the next shot takes over
    const exitK = L.exit || L.entrance || 'rise', end = a + durs[k] - (sh.overlap ?? 0);
    if (exitK === 'dive' || exitK === 'whip') cut(end, exitK === 'whip' ? [S.pan, -S.pan] : 0);
    // a whip entrance after a cut that made no whoosh of its own
    const prev = shots[k - 1], prevL = prev && !prev.bookend ? directed(K, prev).layout : null;
    if (L.entrance === 'whip' && !(prevL && ['dive', 'whip'].includes(prevL.exit || prevL.entrance))) cut(a, [S.pan, -S.pan]);
    // a dropped card: a pop on each floor impact of its (reflected) entrance, the bounce softer
    if (L.entrance === 'drop' && !tracks.uiIn.none) {
      const { at: t0, dur } = tracks.uiIn, h = 1 / 240;
      const pin = (t) => { const p = tracks.uiIn.p(t); return L.bounce && p > 1 ? 2 - p : p; };
      const hits = [];
      for (let t = t0 + h; t < t0 + dur; t += h) if (pin(t) >= pin(t - h) && pin(t) >= pin(t + h) && pin(t) > 0.97) hits.push(t);
      hits.slice(0, 2).forEach((t, i) => add(at(t), 'pop', i ? S.bounce : S.land, { pitch: 1.2, dec: 0.07 }));
    }
    // the reveal: a roll ticks every 2 frames and lands; a pop pops
    const R = D.reveal || {};
    if (!tracks.reveal.none && R.type === 'roll') {
      const { at: r0, dur } = tracks.reveal;
      ticks(at(r0), at(r0 + dur), Math.max(1, Math.round((dur * FPS) / 2)), S.roll, S.rollLand);
    }
    // swaps land one by one, and a plain reveal is the first of them; a roll's own ticks cover any that land under it
    if (L.swaps?.length) {
      const plain = !tracks.reveal.none && !['roll', 'pop', 'rack'].includes(R.type), rolls = !tracks.reveal.none && R.type === 'roll';
      const lands = [...(plain ? [tracks.reveal] : []), ...L.swaps].map((x) => +(x.at + x.dur * (x.from ? 1 : 0.5)).toFixed(4))
        .filter((t) => !(rolls && t >= tracks.reveal.at && t <= tracks.reveal.at + tracks.reveal.dur));
      [...new Set(lands)].sort((x, y) => x - y).forEach((t, i) => add(at(t), 'tick', S.swap, { pitch: 1.1 + 0.02 * i, dec: 0.006, air: 0.35 }));
    }
    if (!tracks.reveal.none && R.type === 'pop') add(at(tracks.reveal.at), 'pop', S.pop);
    // the last card recedes into the end card
    if (sh === bodies.at(-1) && exitK === 'depth' && !tracks.uiOut.none) add(at(tracks.uiOut.at), 'air', S.recede, { frames: Math.round(tracks.uiOut.dur * FPS) });
  });

  if (K.hit) {
    const k = shots.findIndex((s) => s.id === K.hit.shot);
    if (k >= 0) {
      const t = starts[k] + K.hit.at;
      add(t, 'impact', S.hit, { size: 0.75, duck: true }); // render.mjs dips the bed under it
      add(t, 'chime', S.hitChime, { note: NOTE.A5, dec: 0.85 });
      add(t + 4 / FPS, 'chime', S.hitChime, { note: NOTE.D6, dec: 1.1 });
    }
  }
  return out.sort((x, y) => x.f - y.f);
}
