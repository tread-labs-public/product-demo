import { dark, flame, label, node, pose, tone } from './motion.mjs';

const ICON = {
  calendar: '<rect x="26" y="30" width="48" height="45" rx="7"/><path d="M26 45H74M39 24V35M61 24V35"/>',
  chat: '<path d="M26 35q0-7 7-7h34q7 0 7 7v22q0 7-7 7H48L35 75V64h-2q-7 0-7-7Z"/>',
  clock: '<circle cx="50" cy="50" r="25"/><path d="M50 35V50L61 57"/>',
  file: '<path d="M32 24H55L70 39V76H32ZM55 24V39H70"/>',
  link: '<path d="M43 57 57 43M41 45l-9 9a10 10 0 0 0 14 14l9-9M59 55l9-9a10 10 0 0 0-14-14l-9 9"/>',
  moon: '<path d="M73 57A25 25 0 1 1 43 27A20 20 0 0 0 73 57Z"/>',
  person: '<circle cx="50" cy="38" r="11"/><path d="M28 74q3-19 22-19t22 19"/>',
  sun: '<circle cx="50" cy="50" r="11"/><path d="M50 25V31M50 69V75M25 50H31M69 50H75M32.3 32.3 36.6 36.6M63.4 63.4 67.7 67.7M32.3 67.7 36.6 63.4M63.4 36.6 67.7 32.3"/>',
};

export function disc(parent, lit) {
  return node(parent, `width:100px;height:100px;border-radius:50%;${lit
    ? `background:radial-gradient(110% 100% at 27% 0%,${tone('#ffa242')},${tone('#f47424')} 48%,${tone('#9a330d')});box-shadow:inset 0 1px 2px #ffffff80,0 0 0 2px ${tone('#25150c')},0 0 44px ${tone('#ff7326')}35`
    : `background:linear-gradient(135deg,${tone('#33251d')},${tone('#1e1913')});box-shadow:inset 0 0 0 1.5px ${tone('#f89a56')}5e`}`);
}
/** An input's badge: its icon, or the first letter of its label. lit: a face of the accent, else a dark one. */
export function badge(parent, { label: name, icon }, lit) {
  const e = disc(parent, lit), color = lit ? dark : tone('#ff9d51');
  if (icon) e.innerHTML = `<svg viewBox="0 0 100 100" fill="none" stroke="${color}" stroke-width="${lit ? 5 : 4.4}" stroke-linecap="round" stroke-linejoin="round">${ICON[icon]}</svg>`;
  else pose(label(e, Array.from(name)[0].toUpperCase(), 65, 610, lit ? dark : flame, 75), 49, 49);
  return e;
}
