// The checks a schema cannot make, on a film it passed (spec.mjs validate) and its lift index. The clock is fixed, so
// timing needs none.
import { darkAccent } from '../brand.mjs';
import { isCut } from '../mount.mjs';
import { scaleOf } from './camera.mjs';
import { figure } from './motion.mjs';

const PHONE = 400 / 1920; // a phone's width over the stage's
export const RULES = { phone: 7 }; // px of a pressed control's text on a phone

const plainText = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

export function lint(film, index) {
  const errors = [], warnings = [];
  const warn = (code, shot, detail) => warnings.push({ code, shot, detail });
  const { screens, proof } = film;
  const dark = film.brand && darkAccent(film.brand.accent);
  if (dark) (dark.fatal ? errors : warnings).push(dark.issue);
  for (const [role, shot] of [['source', 'sources'], ['choice', 'instruction']]) {
    const s = screens[role], L = index.lifts[s.lift], b = L.regions[s.part];
    const px = b.minTextPx * scaleOf(role, L, b) * PHONE;
    if (b.minTextPx && px < RULES.phone) warn('PHONE_LEGIBLE', shot, `the text of "${s.part}" reads ${px.toFixed(1)} px on a phone (at least ${RULES.phone}): name a tighter part, or capture a smaller window`);
  }
  // Words and figures the film repeats from the app. parts.json can hold only the start of a long part, and none of a drawing's.
  const same = (shot, what, said, lift, part) => {
    const shown = part && index.lifts[lift].regions[part].text;
    if (shown && !isCut(shown) && !plainText(shown).includes(plainText(said))) warn('APP_DIFFERS', shot, `${what} says "${said}", but "${part}" in "${lift}" reads "${shown.slice(0, 120)}"`);
  };
  film.inputs.forEach((x, i) => same('sources', `inputs[${i}].value`, x.value, screens.source.lift, x.part));
  same('proof', 'answer', film.answer, screens.profile.lift, screens.profile.reply);
  proof.labels.forEach((l, i) => {
    same('proof', 'proof.labels', l, screens.profile.lift, screens.profile.graph);
    if (proof.values && proof.kind === 'radar') same('proof', 'proof.values', figure(proof.values[i], proof.unit), screens.profile.lift, screens.profile.graph);
  });
  same('instruction', 'instruction', film.instruction, screens.choice.lift, screens.choice.part);
  return { errors, warnings };
}
