// The song's arrangement under a film: which bars of the song play when. Pure.
//
//   title      | first shot after it ...        | the last bar or two | the hit ...            | stop
//   lead-in    | the groove, from the drop      | lead-in again       | the drop, and on       | rings out
//
// The lead-in is the song's own bars before its drop. Every join sits on a bar line counted from the hit.
import { BAR, nearest } from '../film/template/grid.mjs';

export const RING = 1.2; // s of film left after the music stops, for its tail

/** song: its song.json. st: film.json "soundtrack". film: { hit, enter, length } in seconds (enter: the first
 *  shot after the title). Returns { rate, stop, ring, muffle, pieces: [{ at, to, from, bar }] }: `at` and `to` in film
 *  seconds (the first may start before 0), `from` in the song's own seconds. ring: the song's second of the downbeat that
 *  sounds as the music stops. muffle: where it starts to close, before the hit. */
export function arrange(song, { bpm, drop, cut }, film) {
  const { hit, length } = film, bar = (BAR * 60) / bpm, rate = bpm / song.bpm;
  const second = (b) => song.first + (b * BAR * 60) / song.bpm;
  const first = -Math.ceil(hit / bar - 1e-6);
  const enter = Math.max(first, Math.round((nearest(film.enter ?? 0, hit, bpm, BAR) - hit) / bar));
  // The music stops on the last bar line that leaves RING s; under a bar of room, on the last beat that does.
  const room = length - RING - hit, unit = room >= bar ? bar : bar / BAR;
  const bars = Math.max(0, Math.floor(room / unit + 1e-6)) * (unit / bar), stop = hit + bars * bar, last = Math.ceil(bars - 1e-6);

  const calm = song.sections.find(([b, kind]) => b > drop && kind === 'calm')?.[0] ?? song.bars;
  const n = Math.min(calm, song.bars) - drop, loop = n >= 8 ? n - (n % 8) : n >= 4 ? n - (n % 4) : Math.max(1, n);
  const groove = (i) => drop + (i % loop);
  const p = drop >= 4 ? 4 : drop; // the bars a lead-in repeats when the song has too few before its drop
  const leadIn = (i) => (p === 0 ? groove(((i % 4) + 4) % 4) : drop + i >= 0 ? drop + i : (((drop + i) % p) + p) % p); // i < 0, counted from a drop
  const span = -enter, lead = span >= 6 ? 2 : span >= 4 ? 1 : span; // under 4 bars to the hit, the lead-in runs all the way
  let play = (i) => (i >= 0 ? groove(i) : i >= -lead ? leadIn(i) : i >= enter ? groove(i - enter) : leadIn(i - enter));
  if (cut) {
    const seq = cut.flatMap(([a, b]) => Array.from({ length: b - a }, (_, i) => a + i)), j = cutDrop(cut, drop);
    if (j < 0 || j < -first || seq.length - j < last) {
      throw new Error(`cut: needs ${-first} bars, then a pair that starts at the drop (bar ${drop}), then ${last} bars in all from it`);
    }
    play = (i) => seq[j + i];
  }
  const pieces = [];
  for (let i = first; i < last; i += 1) {
    const b = play(i), t = hit + i * bar, to = Math.min(t + bar, stop), prev = pieces.at(-1);
    if (prev && prev.bar + prev.n === b) { prev.n += 1; prev.to = to; } else pieces.push({ bar: b, n: 1, at: t, to });
  }
  // A song that is quiet before its drop needs one muffled bar; a level one makes its drop out of up to four.
  const quiet = song.sections.findLast(([b]) => b < drop)?.[1] === 'calm';
  return { rate, stop, ring: second(drop), muffle: Math.max(0, hit - Math.min(quiet ? 1 : 4, Math.max(1, span)) * bar),
    pieces: pieces.map(({ bar: b, at, to }) => ({ at, to, from: second(b), bar: b })) };
}

// Where the drop sits in a cut's bars: the last pair that starts on it.
function cutDrop(cut, drop) {
  let n = 0, j = -1;
  for (const [a, b] of cut) { if (a === drop) j = n; n += b - a; }
  return j;
}
