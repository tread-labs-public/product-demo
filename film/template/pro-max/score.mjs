// The film's sound effects, read off its clock: every sound has a cause on the same frame of the picture.
import { layerAt } from './geometry.mjs';

const LEVEL = 1.35; // about -29 LUFS, as loud as the other styles

export function score(film, { shots, hit }) {
  const cues = [];
  const add = (f, sound, gain, more = {}) => { cues.push({ f, sound, gain: gain * LEVEL, pan: 0, ...more }); };
  const move = (f, frames = 18) => add(f, 'air', 0.13, { frames, pan: [-0.18, 0.18] });
  const settle = (f, pitch = 1) => add(f, 'pop', 0.109, { pitch, dec: 0.057 });
  add(3, 'impact', 0.21, { size: 0.6, f0: 61 });
  settle(13, 1.14);
  move(shots[1].at - 14, 20);
  shots.filter((s) => s.step).forEach(({ step, at, land, touch }, n) => {
    move(land - 31, 22);
    (step.layers ?? []).forEach((_, i) => add(at + layerAt(i, !n) + 6, 'tick', 0.044, { pitch: 0.83 + i * 0.066, dec: 0.006, air: 0.42 }));
    if (step.action === 'press') add(touch, 'click', 0.26, { pitch: 0.96 });
    else if (step.action === 'reveal') add(land, 'chime', 0.087, { note: 523.25, dec: 0.26, bright: 0.25 });
    else settle(land, 0.895);
  });
  const [proof, close] = shots.slice(-2);
  move(proof.at - 6);
  settle(proof.at + 17, 0.84);
  film.proof.items.forEach((_, i) => add(proof.at + 30 + i * 5, 'tick', 0.066, { pitch: 0.74 + i * 0.153, air: 0.58, dec: 0.009 }));
  add(hit, 'chime', 0.093, { note: 659.25, dec: 0.35, bright: 0.19 });
  move(close.at - 14);
  add(close.at + 7, 'impact', 0.22, { size: 0.61, f0: 59, duck: true }); // render.mjs dips the music under it
  settle(close.at + 32, 1.22);
  return cues.sort((a, b) => a.f - b.f);
}
