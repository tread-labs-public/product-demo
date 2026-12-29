// The film's sound effects on its fixed clock. Every sound has a cause on screen: a landing, a press, a word typed, a fast
// move, the check. The reading holds are silent.
import { ASKED } from './result.mjs';
import { RULED } from './closing.mjs';
import { TYPED } from './sources.mjs';
import { FPS, PRESS } from './spec.mjs';

const LEVEL = 1.2; // about -29 LUFS, as loud as the other styles

/** The cues of a film: [{ f, sound, gain, pan, ... }] by f (film frames). */
export function signalCues(film) {
  const cues = [];
  const add = (f, sound, gain, pan = 0, shape = {}) => cues.push({ f: +f.toFixed(3), sound, gain: gain * LEVEL, pan, ...shape });
  const seat = (f, gain, pitch, pan) => add(f, 'pop', gain, pan, { pitch, dec: .056 });
  const tap = (f, gain, pitch, pan) => add(f, 'tick', gain, pan, { pitch, dec: .0055, air: .48 });
  const weight = (f, gain, f0, duck = false) => add(f, 'impact', gain, 0, { size: .7, f0, duck });
  // peaks on frame `at` (../sfx.mjs adds 0.12 s to a sweep and crests at this share of it)
  const pass = (at, frames, gain, pan, sound = 'air') => add(at - (sound === 'air' ? .55 : .5) * (frames + .12 * FPS), sound, gain, pan, { frames });
  // one tick as each word of a typed line starts
  const type = (text, [from, to], pan) => {
    const glyphs = Array.from(text);
    glyphs.forEach((c, i) => { if (c.trim() && !glyphs[i - 1]?.trim()) tap(from + (to - from) * (i + .5) / glyphs.length, .07, .78 + .05 * (i % 4), pan); });
  };

  weight(3, .2, 62); // the first word lands
  seat(46, .15, 1.14); // the badge drops into its gap
  pass(78, 14, .18, 0, 'whoosh'); // the app opens
  seat(108, .12, 1.03, -.28); // the two inputs lift off it
  seat(116, .11, 1.22, .28);
  film.inputs.forEach((x, i) => type(x.value, TYPED[i], i ? .22 : -.22));
  pass(184, 10, .14, 0, 'whoosh'); // the push to the control
  add(PRESS.source, 'click', .28, .24, { pitch: .91 });
  [224, 236, 246].forEach((f, i) => tap(f, .06, .7 + i * .12, i % 2 ? .3 : -.3)); // the lights leave the inputs
  pass(263, 23, .13); // the symbol draws itself
  weight(273, .32, 55, true);
  add(273, 'chime', .09, 0, { note: 587.33, dec: .34, bright: .25 });
  pass(300, 11, .11); // it becomes the card
  type(film.question, ASKED, -.08);
  add(PRESS.send, 'click', .2, .2, { pitch: 1.05 });
  seat(430, .12, .91, -.22); // the reply
  pass(462, 10, .18, [.32, -.39], 'whoosh'); // the card makes room for the chart
  seat(505, .1, 1.3, .34); // the chart closes
  pass(558, 16, .14, 0, 'whoosh'); // back out to the app
  seat(588, .12, .81); // the next screen
  add(PRESS.choice, 'click', .27, -.12, { pitch: .94 });
  type(film.instruction, RULED, -.12);
  seat(714, .13, .97); // the line lands in the app
  add(720, 'chime', .07, .18, { note: 880, dec: .18, bright: .23 }); // the check
  weight(759, .13, 65); // the closing line
  [778, 780, 782].forEach((f, i) => tap(f, .07, .74 + i * .16, (i - 1) * .1)); // both badges and the symbol
  pass(823, 12, .12);
  weight(824, .22, 56); // the logo
  return cues.sort((a, b) => a.f - b.f);
}
