// Launch films cut to a song: every cut moved to its beat, counted from the hit, where the song's drop lands. The first
// shot after the title and the end card start on a bar line, every other shot on a beat, each on the frame nearest it.
// Time is added or taken only where a shot rests: after its entrance and before its exit. The shot with the hit keeps
// every moment against its hit, and the title keeps its length.
import { FPS, scenesOf } from '../film/template/launch/compose.mjs';
import { BAR, nearest, offBeat } from '../film/template/grid.mjs';

const r3 = (x) => Math.round(x * 1000) / 1000;
// A frame's time in film.json's milliseconds, a hair early: a start a hair late would show one frame late.
const second = (f) => (f ? Math.floor((f * 1000) / FPS - 0.3) / 1000 : 0);

// Times in the film's shared layout belong to every shot, so moving one shot's times would move them all.
const shared = (L = {}) => ['moves', 'swaps', 'pointer', 'draw', 'covers'].filter((k) => L[k] !== undefined)
  .concat(L.lights?.level || L.lights?.holes ? ['lights'] : [], L.burst?.at !== undefined ? ['burst.at'] : []);

const exitAt = (sh) => Math.min(sh.pacing?.ui?.out?.[0] ?? Infinity, sh.D - (sh.overlap ?? 0));

// Every timed slot of a shot, [holder, key, the seconds it lasts].
function clocks(sh) {
  const P = sh.pacing ?? {}, L = sh.layout ?? {}, out = [];
  const at = (o, key, dur = 0) => { if (o?.[key] !== undefined) out.push([o, key, dur]); }, span = (v) => at(v, 0, v?.[1]);
  [P.ui?.in, P.ui?.out, P.reveal, P.focus, P.unfocus, P.marks?.in, P.marks?.out].forEach(span);
  (P.beats ?? []).forEach((b) => at(b, 'at'));
  [...(L.moves ?? []), ...(L.swaps ?? [])].forEach((m) => at(m, 'at', m.dur));
  (L.lights?.level ?? []).forEach(span);
  (L.lights?.holes ?? []).forEach((x) => { span(x.on); span(x.off); });
  if (L.pointer) { [L.pointer.glide, L.pointer.leave, L.pointer.fadeOut].forEach(span); at(L.pointer, 'click'); }
  at(L.draw, 'at', L.draw?.dur); at(L.burst, 'at', L.burst?.dur);
  (L.covers ?? []).forEach((c) => at(c, 'until', c.fade));
  return out;
}

// The seconds a shot has nothing start in or run through, up to H (before) and from it on (after).
function rest(film, id, H) {
  const sh = film.shots[id], times = [...clocks(sh), ...(film.hit.shot === id ? [[film.hit, 'at', 0]] : [])].map(([o, key, dur]) => [o[key], o[key] + (dur ?? 0)]);
  return { before: H - Math.max(0, ...times.filter(([a]) => a < H - 1e-6).map(([, z]) => Math.min(z, H))),
    after: Math.min(exitAt(sh), ...times.filter(([a]) => a >= H - 1e-6).map(([a]) => a)) - H };
}

// Adds s seconds of rest to a shot at H, on its own clock: every time from H on moves by s, the captions with it.
function hold(film, id, s, H) {
  const { shots, starts } = scenesOf(film), k = shots.findIndex((x) => x.id === id);
  const move = (o, key, h) => { if (Number.isFinite(o[key]) && o[key] >= h - 1e-6) o[key] = r3(o[key] + s); };
  for (const [o, key] of clocks(film.shots[id])) move(o, key, H);
  if (film.hit.shot === id) move(film.hit, 'at', H);
  (film.captions ?? []).forEach((c) => [c.in, c.out].forEach((v) => move(v, 0, starts[k] + H - starts[1])));
  film.shots[id].D = r3(film.shots[id].D + s);
}

/** A film's cuts, for grid.mjs offBeat. */
export function cutsOf(film) {
  const { shots, starts } = scenesOf(film), last = shots.length - 1;
  return shots.slice(1).map((s, i) => ({ shot: s.id, t: Math.round(starts[i + 1] * FPS) / FPS, bar: i === 0 || i + 1 === last }));
}

/** { film, moved: [{ shot, by }] } on a copy of a film that passed its schema, or { error }. */
export function snap(film) {
  const { shots, starts, T: T0 } = scenesOf(film), hk = shots.findIndex((s) => s.id === film.hit.shot), { bpm } = film.soundtrack;
  if (shots[0].bookend !== 'title' || shots.at(-1).bookend !== 'end' || shots[hk]?.bookend !== undefined || hk < 0) return { error: 'a film cut to a song needs a title, an end card, and its hit in a shot between them' };
  const all = shared(film.layout);
  if (all.length) return { error: `the film's own "layout" sets times for every shot (${all.join(', ')}): write them on their shots` };
  const hit = starts[hk] + film.hit.at, beat = 60 / bpm, end = shots.length - 1;
  if (!offBeat(cutsOf(film), hit, bpm).length) return { film: { ...film, ...(film.frames !== undefined && { frames: Math.round(T0 * FPS) }) }, moved: [] };

  // Where a shot can give time: H1 after its entrance (before the hit, in the shot that has it), H2 before its exit.
  const at = shots.map((sh) => {
    if (sh.bookend) return null;
    const landed = sh.pacing?.ui?.in ? sh.pacing.ui.in[0] + sh.pacing.ui.in[1] : 0, H2 = exitAt(sh);
    const H1 = landed < H2 && !(sh.id === film.hit.shot && film.hit.at < landed - 1e-6) ? landed : 0;
    return { H1, H2, in: rest(film, sh.id, H1).after, out: rest(film, sh.id, H2).before };
  });
  // What shot k does when its own cut moves by m and the next one by next: pre, added after its entrance, post, added
  // before its exit, and short, the seconds of rest it lacks for that.
  const share = (k, m, next) => {
    if (!at[k]) return { pre: 0, post: next - m, short: 0 };
    const a = at[k], d = next - m, one = a.H1 + a.in >= a.H2 - 1e-6; // one: nothing between them, a single rest
    const pre = k === hk ? -m : d >= 0 ? d : -Math.min(a.in, -d);
    return { pre, post: d - pre, short: Math.max(0, -a.in - pre, -a.out - (d - pre), one ? -a.in - d : 0) };
  };
  // Each cut's beats to choose from, nearest first, and the cheapest way through them that every shot can give.
  let ways = [{ cost: 0, m: [0] }];
  for (let k = 1; k <= end; k += 1) {
    const step = k === 1 || k === end ? BAR : 1, near = nearest(starts[k], hit, bpm, step);
    const moves = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((d) => near + d * step * beat - starts[k]);
    const next = moves.flatMap((m) => {
      // a shot that would outlast the one with the hit costs four times what it runs over (lint HERO_SHORT)
      const long = (w) => (k === 1 || k - 1 === hk ? 0 : 4 * Math.max(0, shots[k - 1].D + m - w.m.at(-1) - shots[hk].D));
      const best = ways.filter((w) => share(k - 1, w.m.at(-1), m).short <= 1e-6).map((w) => ({ cost: w.cost + long(w), m: w.m })).reduce((a, w) => (!a || w.cost < a.cost ? w : a), null);
      return best ? [{ cost: best.cost + Math.abs(m), m: [...best.m, m] }] : [];
    });
    if (!next.length) {
      const short = Math.min(...ways.flatMap((w) => moves.map((m) => share(k - 1, w.m.at(-1), m).short)));
      return { error: `"${shots[k - 1].id}" rests too little to reach a beat. Finish what moves in it ${Math.ceil(short * 100 + 1) / 100} s sooner${k - 1 === hk ? ', before its hit or before its exit' : ''}, then run product-demo song again` };
    }
    ways = next;
  }
  const way = ways.reduce((a, w) => (w.cost < a.cost ? w : a));

  // The frames the cuts land on; the title keeps its length, and the film moves as one.
  const frames = way.m.map((m, k) => (k ? Math.round((starts[k] + m) * FPS) : 0)), c = Math.round(starts[1] * FPS) - frames[1];
  const out = structuredClone(film), ids = shots.map((s) => s.id), T = frames.map((f, k) => (k ? second(f + c) : 0));
  // What each cut moves by in the film, on its frame and not on its beat: a film snapped twice must not creep.
  const by = T.map((t, k) => (k ? t - c / FPS - starts[k] : 0));
  for (let k = end - 1; k >= 1; k -= 1) {
    const { pre, post } = share(k, by[k], by[k + 1]);
    if (Math.abs(post) > 1e-6) hold(out, ids[k], post, at[k].H2);
    if (Math.abs(pre) > 1e-6) hold(out, ids[k], pre, at[k].H1);
  }
  ids.slice(0, end).forEach((id, k) => { const s = k ? out.shots[id] : out.bookends.title; s.D = r3(T[k + 1] - T[k] + (shots[k].overlap ?? 0)); });
  // a caption that was out as the end card rose still is
  for (const { out: v } of out.captions ?? []) v[0] = r3(Math.min(v[0], T[end] - T[1] - v[1] - 0.001));
  out.hit.at = r3(hit + c / FPS - T[hk]);
  if (out.frames !== undefined) out.frames = Math.round(scenesOf(out).T * FPS);
  return { film: out, moved: ids.flatMap((shot, k) => (k && Math.abs(by[k] - by[1]) > 0.02 ? [{ shot, by: r3(by[k] - by[1]) }] : [])) };
}
