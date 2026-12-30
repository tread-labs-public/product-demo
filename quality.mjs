import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { clockOf } from './audio/soundtrack.mjs';
import { lineFiles, placeLines } from './audio/voice.mjs';
import { directed, pointerBox, scenesOf } from './film/template/launch/compose.mjs';
import { camera } from './film/template/launch/lint.mjs';

const round = x => +x.toFixed(3);
const contains = (b, x, y) => x >= b.x && y >= b.y && x <= b.x + b.w && y <= b.y + b.h;
const stage = { x: 0, y: 0, w: 1920, h: 1080 };

export function clickOf(entry) {
  const click = entry?.click;
  if (!click || !Number.isFinite(click.x) || !Number.isFinite(click.y) ||
      !Array.isArray(click.box) || click.box.length !== 4 || !click.box.every(Number.isFinite)) return;
  const { x, y, box } = click;
  return { x, y, box };
}

export function timeline(film, index, manifest) {
  const { scenes, T, hit } = clockOf(film);
  const cuts = scenes.map(({ id, at }, i) => ({ id, at: round(at), until: round(scenes[i + 1]?.at ?? T) }));
  const result = { scenes: cuts, proofAt: round(hit), issues: [] };
  if (film.style !== 'launch') return result;
  const issue = (time, problem, fix) => result.issues.push({ time: round(time), problem, fix });
  const { story } = scenesOf(film);
  for (const [i, shot] of story.entries()) {
    const cue = cuts[i + 1], K = directed(film, shot);
    const { pointer, crop } = K.layout;
    const first = index.lifts[shot.start].regions, last = index.lifts[shot.end];
    const cam = camera(K, last);
    const visible = (b, t, tx = 0.5, ty = 0.5) => {
      const x = b.x + b.w * tx, y = b.y + b.h * ty;
      const p = cam.screen(cam.at(t), { x, y, w: 0, h: 0 });
      return contains(stage, p.x, p.y) && (!crop || contains(cam.box(crop), x, y));
    };
    if (K.pacing.reveal) cue.revealAt = round(cue.at + K.pacing.reveal[0]);
    if (K.layout.typing) cue.typedAt = round(cue.at + K.layout.typing.at + K.layout.typing.dur);
    const proof = film.bookends.end.proof?.from;
    if (proof && i === story.length - 1) {
      const time = cue.until - cue.at - 1 / 30;
      if (!visible(last.regions[proof], time)) issue(cue.until - 1 / 30,
        'The closing result leaves from an offscreen part.', 'Keep ' + proof + ' in frame through the final hold or remove proof.from.');
    }
    if (pointer?.click != null) {
      const { to, click, tx = 0.5, ty = 0.5 } = pointer;
      const at = round(cue.at + click);
      const part = typeof to === 'string' ? to : to.part;
      const b = pointerBox(K, first[part], cam.box(to));
      cue.click = { at, part };
      if (pointer.glide[0] + pointer.glide[1] > click + 1 / 30 || pointer.leave?.[0] < click ||
          pointer.fadeOut && pointer.fadeOut[0] + pointer.fadeOut[1] <= click) {
        issue(at, 'The pointer has not settled on ' + part + ' at the press.', 'Finish the glide before the click. Leave and fade afterwards.');
      }
      if (typeof to !== 'string') continue;
      const x = b.x + b.w * tx, y = b.y + b.h * ty;
      const target = clickOf(manifest.lifts[shot.start]);
      const [left, top, w, h] = target?.box ?? [];
      const source = first[part];
      if (!visible(b, click, tx, ty) || tx < 0 || tx > 1 || ty < 0 || ty > 1) {
        issue(at, 'The press falls outside the frame or ' + part + '.', 'Frame the complete control and press inside it.');
      }
      if (target && source && shot.start !== shot.end && !K.reveal?.preshow) {
        const control = { x: left, y: top, w, h };
        const nested = Object.values(first).some(r => r.w < w && r.h < h && contains(r, x, y) &&
          contains(control, r.x, r.y) && !contains(r, target.x, target.y));
        if (!contains(control, x, y) || nested) {
          const match = Object.entries(first).filter(([name, r]) => r.w && r.h && last.regions[name] && contains(r, target.x, target.y))
            .sort(([, a], [, b]) => a.w * a.h - b.w * b.h)[0];
          const hint = match
            ? 'Target ' + match[0] + ' with tx ' + round((target.x - match[1].x) / match[1].w) +
              ' and ty ' + round((target.y - match[1].y) / match[1].h) + '. Press the same part.'
            : 'Capture and name the control at ' + round(target.x) + ', ' + round(target.y) + '.';
          issue(at, 'The pointer on ' + part + ' misses the control used in the capture.', hint);
        }
      }
    }
  }
  return result;
}

// Keep the whole film represented while reserving actual frames either side of short interactions.
export function reviewFrames(count, duration, cues) {
  const fps = count / duration;
  const frames = new Set();
  const evenly = Array.from({ length: 48 }, (_, i) => Math.floor((i + 0.5) * count / 48));
  if (count <= 48 || !cues) return evenly;
  const add = (t, offset = 0) => frames.add(Math.min(count - 1, Math.max(0, Math.round(t * fps) + offset)));
  {
    add(0);
    add(duration, -1);
    add(cues.proofAt);
    for (const scene of cues.scenes) {
      if (frames.size >= 30) break;
      if (scene.click) {
        add(scene.click.at, -2);
        add(scene.click.at);
        add(scene.click.at, 4);
      }
      if (scene.typedAt != null) add(scene.typedAt, 1);
      if (scene.revealAt != null) add(scene.revealAt, 8);
      if (scene.id === 'title') { add(scene.until, -3); add(scene.until, 5); }
    }
  }
  const remaining = evenly.filter(f => !frames.has(f));
  while (remaining.length + frames.size > 48) {
    const distance = f => Math.min(...[...frames].map(anchor => Math.abs(anchor - f)));
    const nearest = remaining.reduce((a, b) => distance(a) <= distance(b) ? a : b);
    remaining.splice(remaining.indexOf(nearest), 1);
  }
  return [...frames, ...remaining].sort((a, b) => a - b);
}

export async function scriptFor(dir, film, regular) {
  const read = async name => JSON.parse(await readFile(await regular(dir, name), 'utf8'));
  const { voice, model = 'eleven_v4', lines } = await read('voice.json');
  const takes = await read('voice/takes.json');
  const { scenes, T } = clockOf(film);
  const files = await lineFiles(join(dir, 'voice'));
  if (!takes || !Array.isArray(lines) || lines.length !== scenes.length || files.length !== scenes.length) return;
  const sum = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
  for (const [i, file] of files.entries()) {
    const name = basename(file);
    if (name !== String(i + 1).padStart(2, '0') + '-' + scenes[i].id + '.mp3' ||
        typeof lines[i] !== 'string' || lines[i].length > 1000 || !lines[i].trim()) return;
    await regular(dir, 'voice/' + name);
    if (![sum([voice, model, lines[i].trim()]), sum(['built-in', lines[i].trim()])].includes(takes[name])) return;
  }
  const { problems, lines: times } = await placeLines(files, scenes, T);
  if (problems.length) return;
  return times.map(({ at, until }, i) => ({ scene: scenes[i].id, at: round(at), until: round(until), text: lines[i].trim() }));
}
