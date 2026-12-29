// The beat grid of a film cut to a song (film.json "soundtrack"), counted from the film's big moment, where the song's
// drop lands. The page reads it too (pro-max/spec.mjs plan).
export const BAR = 4; // beats
const OFF = 0.02; // seconds a cut may sit from its beat: half a frame is 0.017

/** The beat (beats = 1) or bar line (beats = BAR) nearest to t, in film seconds. */
export function nearest(t, hit, bpm, beats = 1) {
  const s = (beats * 60) / bpm;
  return hit + Math.round((t - hit) / s) * s;
}

/** What is wrong with a "soundtrack" on its own: a list of details. audio/soundtrack.mjs checks it against the song. */
export function soundtrackProblems(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return ['soundtrack: an object, written by product-demo song'];
  const extra = Object.keys(v).find((k) => !['song', 'bpm', 'drop', 'cut'].includes(k));
  if (extra) return [`soundtrack: unknown key "${extra}" (takes: song, bpm, drop, cut)`];
  const bars = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isSafeInteger) && p[0] >= 0 && p[1] > p[0];
  return [
    [typeof v.song === 'string' && /^[\w-][\w.-]*(\/[\w-][\w.-]*)*$/.test(v.song), 'song: a file inside the project, such as "music/song.mp3"'],
    [Number.isFinite(v.bpm) && v.bpm >= 60 && v.bpm <= 200, 'bpm: 60 to 200'],
    [Number.isSafeInteger(v.drop) && v.drop >= 0, 'drop: the bar of the song that lands on the big moment, 0 or more'],
    [v.cut === undefined || (Array.isArray(v.cut) && v.cut.length > 0 && v.cut.length <= 64 && v.cut.every(bars)), 'cut: a list of [from, to] pairs of the song\'s bars'],
  ].filter(([ok]) => !ok).map(([, what]) => `soundtrack.${what}`);
}

/** The cuts off the grid, as lint errors. cuts: [{ shot, t, bar }], bar true where a bar line is asked. */
export function offBeat(cuts, hit, bpm) {
  return cuts.flatMap(({ shot, t, bar }) => {
    const want = nearest(t, hit, bpm, bar ? BAR : 1), d = t - want;
    return Math.abs(d) <= OFF ? [] : [{ code: 'OFF_BEAT', shot,
      detail: `starts at ${t.toFixed(3)} s, ${Math.abs(d).toFixed(3)} s ${d > 0 ? 'after' : 'before'} its ${bar ? 'bar line' : 'beat'} (${want.toFixed(3)} s): run product-demo song again` }];
  });
}
