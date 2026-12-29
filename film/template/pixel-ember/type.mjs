// The two lines, the logo and the address. Each is born as pixels and settles into clean type.
import { F, wordFrames } from './timing.mjs';
import { element, fx, lit, sample, text, warm, word } from './px.mjs';
import { INK } from './palette.mjs';
import { logo } from '../logo.mjs';
import { onAccent } from '../brand.mjs';
import { phase, U, W } from './camera.mjs';

const pixels = ({ cells }, dy = 0) => cells.forEach(([x, y]) => lit(x, y + dy, U, U));
const blocks = (w) => w.blocks.forEach(([x, y]) => lit(x, y, 30, 30));

function settle(w, age, exit, { apricot, peach, cream }) {
  const s = w.node.style;
  s.visibility = 'hidden';
  s.transform = 'none';
  s.color = exit === 0 || age === 2 ? apricot : age === 3 ? peach : cream;
  if (age < 0 || exit >= 5) return;
  if (exit >= 3) blocks(w);
  else if (exit >= 1) pixels(w);
  else if (age < 2) pixels(w, w.jump);
  else {
    s.visibility = 'visible';
    if (age < 6) s.transform = `translateY(${w.jump * [0.54, 0.23, 0.075, 0.015][age - 2]}px)`;
  }
}

// A line that is too wide breaks once, where its halves are most even, then shrinks to fit.
function headline(line, start, exit, cy, max, palette) {
  const words = line.split(' '), starts = wordFrames(line, start), block = element('div', 'ember-line', text), wide = 1690;
  block.style.fontSize = `${max}px`;
  const probe = element('span', '', block);
  const width = (part) => { probe.textContent = part.join(' '); return probe.getBoundingClientRect().width; };
  const longest = (rows) => Math.max(...rows.map(width));
  let rows = [words];
  if (width(words) > wide && words.length > 1) {
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1), words.slice(i + 1)]), widths = splits.map(longest);
    rows = splits[widths.indexOf(Math.min(...widths))];
  }
  const size = Math.floor(Math.min(max, (wide * max) / longest(rows)));
  probe.remove();
  block.style.fontSize = `${size}px`;
  const spans = rows.flatMap((row) => {
    const n = element('div', '', block);
    return row.map((w, i) => { if (i) n.append(' '); return element('span', '', n, w); });
  });
  block.style.top = `${Math.round(cy - block.offsetHeight / 2)}px`;
  const drawn = spans.map((n) => word(n, size < 100 ? 0.22 : 0.38));
  return (f) => drawn.forEach((w, i) => settle(w, f - starts[i], f - exit, palette));
}

async function endLogo(brand, cream) {
  const w = 728, h = 200, node = await logo(text, brand, { w, h, wide: w, size: 150, color: cream });
  const x = Math.round((W - node.offsetWidth) / 2), y = Math.round(320 - node.offsetHeight / 2);
  Object.assign(node.style, { left: `${x}px`, top: `${y}px` });
  if (!brand.logo) return word(node, 0.3);
  const k = Math.min(w / node.naturalWidth, h / node.naturalHeight), iw = node.naturalWidth * k, ih = node.naturalHeight * k;
  try { return { node, ...sample(960 - iw / 2, y + (h - ih) / 2, iw, ih, 0.34, (g) => g.drawImage(node, 960 - iw / 2, y + (h - ih) / 2, iw, ih)) }; } catch { throw new Error(`BRAND_LOGO: Chrome will not read the pixels of "${brand.logo}": save it as a PNG, or remove its <foreignObject>`); }
}

export async function typography(film, brand, palette) {
  const mono = '500 46px "Ember Plex Mono"';
  await Promise.all(['600 150px "Film Inter"', mono].map((font) => document.fonts.load(font, brand.url)));
  const hook = headline(film.hook, F.hook, F.resolve, 724, 159, palette);
  const payoff = headline(film.payoff, F.payoff, Infinity, 624, 131, palette);
  const mark = await endLogo(brand, palette.cream);
  const fine = element('div', 'ember-fine', text, brand.fine || '');
  fine.style.color = palette.cream;
  const range = document.createRange();
  range.selectNodeContents(fine);
  fine.style.fontSize = `${28 * Math.min(1, 1720 / range.getBoundingClientRect().width)}px`;
  fx.font = mono;
  const w = Math.max(450, Math.ceil(fx.measureText(brand.url).width) + 96), h = 88, x = (W - w) / 2, y = 826;
  const words = onAccent(palette.ember) === palette.cream ? palette.cream : INK;
  return (f) => {
    hook(f);
    payoff(f);
    const n = f - F.payoff, age = f - F.latch;
    mark.node.style.visibility = n >= 4 ? 'visible' : 'hidden';
    fine.style.opacity = 0.62 * phase(age, 0, 8);
    if (n < 0) return;
    warm(0.42 * phase(n, 0, 20));
    if (n < 2) blocks(mark); else if (n < 4) pixels(mark);
    if (age >= -2 && age < 0) lit(x, y, U, h);
    if (age < 0) return;
    // drawn on the canvas: a DOM box with round ends rasters differently when frames are asked for in another order
    fx.save();
    fx.translate(x, y);
    fx.fillStyle = palette.ember;
    fx.beginPath();
    fx.roundRect(0, 0, h + (w - h) * (1 - (1 - phase(age, 0, 4)) ** 3), h, h / 2);
    fx.fill();
    if (age >= 3) {
      fx.font = mono;
      fx.textAlign = 'center';
      fx.fillStyle = words;
      fx.fillText(brand.url, w / 2, 59);
    }
    fx.restore();
  };
}
