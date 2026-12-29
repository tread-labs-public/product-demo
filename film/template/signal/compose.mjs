import { loadProject } from '../project.mjs';
import { camera } from './camera.mjs';
import { closing } from './closing.mjs';
import { createPointer } from './material.mjs';
import { ease, node, progress as t, setAccent, tone } from './motion.mjs';
import { result } from './result.mjs';
import { signalCues } from './sfx.mjs';
import { sources } from './sources.mjs';
import { BEATS, FPS, FRAMES, PRESS, validate } from './spec.mjs';

// Soft only while the subject travels fastest: fine lines and app text would strobe.
function rack(f) {
  const at = (a, b, c, d) => t(f, a, b) * (1 - t(f, c, d));
  return 8.5 * Math.max(at(281, 289, 300, 309), at(451, 457, 466, 473), at(545, 550, 561, 571), at(606, 612, 622, 628));
}

function exposure(stage) {
  const lens = node(stage, 'inset:0;background:radial-gradient(ellipse 73% 78% at 50% 50%,transparent 44%,#0102039c)');
  const grid = node(stage, 'inset:0;background:radial-gradient(#aaa4a361 1px,transparent 1.4px) 0 0/9px 9px;mask-image:radial-gradient(ellipse 60% 71% at 54% 49%,#000 16%,transparent 89%)');
  const ambient = node(stage, `inset:0;background:radial-gradient(ellipse 48% 64% at 55% 50%,${tone('#ff5e11')}12,transparent),radial-gradient(ellipse 45% 90% at 9% 55%,#bdcbe108,transparent)`);
  return (f, view) => {
    const end = 1 - t(f, 799, 830);
    lens.style.opacity = String(view.app * (.36 * (1 - .8 * view.glare) + .54 * view.depth));
    grid.style.opacity = String((.31 - view.app * .29 + view.depth * .20) * end);
    ambient.style.opacity = String((1 - .93 * view.app + .84 * view.hero + .18 * view.depth) * end);
  };
}

export async function boot(stage) {
  const { film: given, brand } = await loadProject();
  const issues = validate(given);
  if (issues.length) throw new Error(issues.map((e) => `${e.code}: ${e.detail}`).join('\n'));
  const film = { ...given, brand };
  setAccent(brand.accent);
  await document.fonts.load('550 96px "Film Inter"');
  const app = await camera(stage, given, `/project/${film.lifts ?? 'lifts'}`), light = exposure(stage), tracks = [];
  for (const [start, end, make] of [[0, 261, sources], [225, 553, result], [633, FRAMES, closing]]) {
    const group = node(stage, 'inset:0'), draw = await make(group, film);
    tracks.push((f, view) => {
      const active = f >= start && f < end;
      group.style.display = active ? 'block' : 'none';
      if (active) draw(f, view);
    });
  }
  const pointer = createPointer(stage);
  const seek = (seconds) => {
    const f = Math.max(0, Math.min(FRAMES - 1e-6, Math.round(seconds * FPS * 1e6) / 1e6));
    const blur = rack(f), view = app.seek(f);
    stage.style.filter = blur > .05 ? `blur(${blur}px)` : 'none';
    light(f, view);
    for (const run of tracks) run(f, view);
    const click = f < 400 ? PRESS.source : PRESS.choice, aim = t(f, click - 21, click, ease.seat), v = view.target;
    pointer({ x: v.x + v.w * .64 + 376 * (1 - aim), y: v.y + v.h * .59 + 264 * (1 - aim) ** 2, scale: .98, press: view.down,
      opacity: t(f, click - 19, click - 9) * (1 - t(f, click + 3, click + 10)) });
  };
  seek(0);
  const { chrome, platform } = app.report;
  return { duration: FRAMES / FPS, fps: FPS, seek, beats: BEATS, poster: 337, cues: signalCues(film), degraded: [], lift: chrome ? { chrome, platform } : null };
}
