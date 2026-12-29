// brand.json: the name, logo, colour and words of the end card. A closed list of keys, every value plain text.
import { HIDDEN } from './plain.mjs';
const line = (max, more = () => true) => (v) => typeof v === 'string' && v.trim() === v && v.length > 0 && [...v].length <= max && !HIDDEN.test(v) && more(v);
const KEYS = {
  name: ['one line of text, 1 to 40 characters', line(40)],
  logo: ['a path to an .svg or .png file inside the project, or null', (v) => v === null || line(300, (s) => /\.(svg|png)$/i.test(s) && !/^[/\\]|^[a-z]+:|[?#%\\]|(^|\/)\.\.(\/|$)/i.test(s))(v)],
  accent: ['a colour written as "#rrggbb"', (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)],
  url: ['an address without spaces, 1 to 50 characters', line(50, (s) => !/\s/.test(s))],
  button: ['one line of text, 1 to 24 characters', line(24)],
  fine: ['one line of text, 1 to 100 characters, or false', (v) => v === false || line(100)(v)],
};
const DEFAULTS = { logo: null, fine: false };

/** Every error in a brand.json, [{ code, shot, detail }] as the film's own schema lists them. */
export function validateBrand(b) {
  const err = (detail) => ({ code: 'BRAND_SCHEMA', shot: null, detail: `brand.json ${detail}` });
  if (!b || typeof b !== 'object' || Array.isArray(b)) return [err('is not an object')];
  return [
    ...Object.keys(b).filter((k) => !Object.hasOwn(KEYS, k)).map((k) => err(`${k}: unknown key (takes: ${Object.keys(KEYS).join(', ')})`)),
    ...Object.entries(KEYS).filter(([k]) => Object.hasOwn(b, k) || !Object.hasOwn(DEFAULTS, k))
      .flatMap(([k, [what, ok]]) => (!Object.hasOwn(b, k) ? [err(`${k}: missing (${what})`)] : ok(b[k]) ? [] : [err(`${k}: ${JSON.stringify(b[k])}, not ${what}`)])),
  ];
}
export const withDefaults = (b) => ({ ...DEFAULTS, ...b });

/** Relative luminance of "#rrggbb" (WCAG), and the contrast of two luminances. */
export const luminance = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** What is wrong with an accent on the film's black: null, a warning, or (fatal) an error, since its words cannot be seen. */
export function darkAccent(accent) {
  const c = contrast(luminance(accent), 0);
  if (c >= 3) return null;
  const detail = `the accent ${accent} has a contrast of ${c.toFixed(1)} on the film's black (at least 3)`;
  return { fatal: c < 1.5, issue: { code: 'ACCENT_DARK', shot: null, detail: c < 1.5 ? `${detail}: the words in it cannot be seen, pick a lighter one` : `${detail}: pick a lighter one` } };
}
/** The colour that reads on the accent: the film's near black or its cream. */
export const onAccent = (accent) => (contrast(luminance(accent), 0) >= contrast(luminance(accent), luminance('#FFF4EA')) ? 'rgb(1, 1, 1)' : '#FFF4EA');
