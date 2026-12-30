// A folder of recorded lines, one file for each scene of the film: where each line starts, and when it speaks.
import { readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { decode } from './beats.mjs';

const SCENE = { lead: 0.25, gap: 0.2, late: 1.2, tail: 0.6 }; // seconds
const QUIET = -35; // dB under the loudest 10 ms: a pause
const SOUND = new Set(['.mp3', '.m4a', '.wav', '.aac', '.ogg', '.opus', '.flac', '.aif', '.aiff', '.webm', '.mp4']);
const r3 = (x) => Math.round(x * 1000) / 1000;

/** The seconds a recording speaks, [[from, to]], pauses under `gap` seconds closed. x: mono samples at `rate`. */
export function speech(x, rate, gap = 0.2) {
  const w = Math.round(rate / 100), level = [];
  for (let i = 0; i < x.length; i += w) { let s = 0; for (let j = i; j < Math.min(x.length, i + w); j += 1) s += x[j] ** 2; level.push(10 * Math.log10(1e-10 + s / w)); }
  const top = level.reduce((a, b) => Math.max(a, b), -100), out = [];
  if (top < -60) return [];
  level.forEach((v, i) => {
    if (v < top + QUIET) return;
    const [a, b] = [i / 100, (i + 1) / 100], p = out.at(-1);
    if (p && a - p[1] < gap) p[1] = b; else out.push([a, b]);
  });
  return out;
}

/** The sound files of a folder, in the order of their names (2 before 10). */
export async function lineFiles(dir) {
  const names = (await readdir(dir)).filter((f) => !f.startsWith('.') && SOUND.has(extname(f).toLowerCase()));
  return names.sort(new Intl.Collator('en', { numeric: true }).compare).map((f) => join(dir, f));
}

/** One line per scene: { starts, problems }. Each starts with its scene, or as soon as the line before it ends.
 *  scenes: [{ id, at }] in film seconds. lengths: each line's seconds. T: the film's length. */
export function overScenes(scenes, lengths, T) {
  if (lengths.length !== scenes.length) {
    return { starts: [], problems: [`the folder has ${lengths.length} recording${lengths.length === 1 ? '' : 's'} and the film ${scenes.length} scenes (${scenes.map((s) => s.id).join(', ')}): one file for each scene, in order`] };
  }
  const starts = [], problems = [];
  scenes.forEach((s, i) => {
    const at = r3(Math.max(s.at + SCENE.lead, i ? starts[i - 1] + lengths[i - 1] + SCENE.gap : 0)), late = at - s.at - SCENE.lead - SCENE.late;
    if (late > 0) problems.push(`line ${i} ("${scenes[i - 1].id}") runs ${late.toFixed(1)} s too far into "${s.id}": shorten the line, or make the scene longer`);
    starts.push(at);
  });
  const over = starts.at(-1) + lengths.at(-1) - (T - SCENE.tail);
  if (over > 0) problems.push(`the last line ends ${over.toFixed(1)} s too late: it must end ${SCENE.tail} s before the film does (${T.toFixed(2)} s)`);
  return { starts, problems };
}

/** The mixer's pieces include padding. The spoken line times exclude it. */
export async function placeLines(files, scenes, T) {
  const rate = 12000, spans = [];
  for (const file of files) {
    const x = await decode(file, { rate, channels: 1 }).catch(() => null);
    if (!x) return { problems: [`${file} holds no sound ffmpeg can read`] };
    spans.push(speech(x, rate));
  }
  const mute = spans.findIndex((s) => !s.length);
  if (mute >= 0) return { problems: [`${files[mute]} is silent`] };
  const { starts, problems } = overScenes(scenes, spans.map((s) => s.at(-1)[1] - s[0][0]), T);
  if (problems.length) return { problems };
  return { problems, speech: spans.flatMap((s, i) => s.map(([a, b]) => [a - s[0][0] + starts[i], b - s[0][0] + starts[i]])),
    lines: spans.map((s, i) => ({ at: starts[i], until: starts[i] + s.at(-1)[1] - s[0][0] })),
    pieces: files.map((file, i) => { const from = Math.max(0, spans[i][0][0] - 0.03); return { file, from, to: spans[i].at(-1)[1] + 0.15, at: starts[i] - (spans[i][0][0] - from) }; }) };
}
