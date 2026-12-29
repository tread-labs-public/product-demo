// The film's colours, all from the brand's accent. Pure, so tests can read them.
import { rgb, tint } from '../tint.mjs';
import { luminance } from '../brand.mjs';
import { mix } from './camera.mjs';

export const INK = '#1A1A1A';
const EMBER = '#FF770F';
const STOPS = [[0, '#F7431A'], [0.2, '#FF4D1A'], [0.52, EMBER], [0.84, '#F8C03B'], [1, '#FAC94E']];
// The same stops with their hues turned the other way round the reference orange.
const MIRROR = ['#F79D1A', '#FF9A1A', '#FF620F', '#F8493B', '#FA594E'];
const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const blend = (a, b, t) => hex(rgb(a).map((v, i) => mix(v, rgb(b)[i], t)));

/** The colour, its hue kept, as light as asked: from black up to its brightest, and from there toward white. */
function lit(colour, want) {
  const c = rgb(colour), top = Math.max(...c), full = top ? hex(c.map((v) => (v * 255) / top)) : '#ffffff';
  const [from, to] = luminance(full) >= want ? ['#000000', full] : [full, '#ffffff'];
  let lo = 0, hi = 1;
  for (let i = 0; i < 12; i += 1) { const t = (lo + hi) / 2; if (luminance(blend(from, to, t)) < want) lo = t; else hi = t; }
  return blend(from, to, hi);
}

export function palette(accent) {
  const shade = tint(accent);
  // Orange has its depth because it runs from red, a dark hue, to yellow, a light one. A green must turn the other way to
  // do that. Then each stop gets the light its orange has beside EMBER. The clamp keeps a black or white accent readable.
  const light = (c) => luminance(shade(c)), turned = light(MIRROR[4]) - light(MIRROR[0]) > light(STOPS[4][1]) - light(STOPS[0][1]);
  const own = Math.max(0.16, luminance(accent)), base = Math.min(0.42, own);
  const stop = (k) => lit(shade(turned ? MIRROR[k] : STOPS[k][1]), (base * luminance(STOPS[k][1])) / luminance(EMBER));
  const least = (c, l) => lit(shade(c), Math.max(l, light(c)));
  return {
    stops: STOPS.map(([at], k) => [at, stop(k)]), ember: lit(accent, own), deep: stop(1),
    apricot: least('#FFA266', 0.3), peach: least('#FFC199', 0.45), cream: least('#FFF4EA', 0.8),
    black: [shade('#150C07'), shade('#0C0704'), shade('#080403')],
  };
}
