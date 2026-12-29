// A style is drawn in shades of one reference colour. tint(accent) turns any shade of it into the same shade of the
// brand's accent: the shade's distance from the reference in hue, saturation and lightness, applied to the accent.
export const REFERENCE = '#ff8537';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function hsl(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function hex([h, s, l]) {
  const a = s * Math.min(l, 1 - l), at = (n) => { const k = (n + h / 30) % 12; return l - a * clamp(Math.min(k - 3, 9 - k), -1, 1); };
  return `#${[0, 8, 4].map((n) => Math.round(255 * at(n)).toString(16).padStart(2, '0')).join('')}`;
}

/** tint('#86cf4c')('#ffb573') -> the light green that stands to the green as the light orange does to the reference. */
export function tint(accent) {
  const [H, S, L] = hsl(accent), [h0, s0, l0] = hsl(REFERENCE);
  return (shade) => {
    const [h, s, l] = hsl(shade), turn = ((h - h0 + 540) % 360) - 180;
    // darker shades scale and lighter ones close the same share of the way to white, so none runs out of range
    const light = l <= l0 ? L * (l / l0) : 1 - (1 - L) * ((1 - l) / (1 - l0));
    return hex([(H + turn + 360) % 360, clamp((s / s0) * S, 0, 1), clamp(light, 0, 1)]);
  };
}
