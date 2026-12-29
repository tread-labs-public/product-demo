// The sounds, on the same clock as the picture. Quiet and few: each has a cause on screen, and the two reading holds are
// silent. Gains are linear, for ../sfx.mjs synth.
import { F } from './timing.mjs';

const BUILD = { grid: [6, 10, 14, 18, 28], clock: [10, 16, 22, 26, 30, 34], fold: [10, 16, 22, 26, 30], chart: [4, 8, 12, 16, 20] };

const LEVEL = 1.1; // about -29 LUFS, as loud as the other styles

export function emberCues({ symbol }) {
  const cues = [], add = (f, sound, gain, rest) => cues.push({ f, sound, gain: gain * LEVEL, pan: 0, ...rest });
  // the symbol builds: a pixel at a time, or in one sweep
  const steps = typeof symbol === 'string' && Object.hasOwn(BUILD, symbol) ? BUILD[symbol] : null;
  if (steps) steps.forEach((f, i) => add(f, 'pop', 0.07, { pitch: 1.3 + i * 0.08, dec: 0.05, pan: -0.25 + i * 0.1 }));
  else add(2, 'air', 0.07, { frames: 26, pan: [-0.25, 0.25] });
  add(38, 'pop', 0.13, { pitch: 1.1 }); // its burst
  add(F.checker, 'whoosh', 0.16, { frames: 14 });
  add(F.reveal, 'air', 0.07, { frames: 14 });
  add(F.cut - 7, 'whoosh', 0.2, { frames: 10 });
  add(F.actionLock, 'tick', 0.12, { pitch: 0.9 });
  add(F.press, 'click', 0.32);
  add(F.release, 'pop', 0.16, { pitch: 1.2, dec: 0.08 });
  add(F.lock, 'chime', 0.12, { note: 880, dec: 0.6 });
  add(F.exit, 'whoosh', 0.18, { frames: 14 });
  add(F.plate + 8, 'pop', 0.12, { pitch: 0.95 });
  add(F.clear, 'air', 0.08, { frames: 14 });
  add(F.payoff, 'impact', 0.24, { size: 0.6, f0: 73.4, duck: true });
  add(F.payoff, 'chime', 0.14, { note: 587.33, dec: 1.1, bright: 0.7 });
  add(F.latch, 'click', 0.14, { pitch: 1.1 });
  return cues.sort((a, b) => a.f - b.f);
}
