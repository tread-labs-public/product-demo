const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const MAYA = { from: 7, to: 17 };
const THEO = [12, 11, 9, 10, 13]; // the hour he starts, each day; he is still there when Maya leaves
const LONG = MAYA.to - MAYA.from;
const RULES = ['Fill it with calls', 'Meet on Wednesdays only', 'Tell nobody'];

const shared = THEO.map((from) => MAYA.to - from);
const week = shared.reduce((a, b) => a + b, 0);
const best = shared.indexOf(Math.max(...shared));
let step = 0, rule = '';

function el(tag, attrs = {}, ...children) {
  const svg = ['svg', 'path', 'text'].includes(tag), node = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (k === 'onclick') node.addEventListener('click', v); else node.setAttribute(k, v);
  node.append(...children);
  return node;
}

const person = (name, value, note) => el('div', { class: 'person' }, el('label', { for: name }, name), el('input', { id: name, value }), el('p', {}, note));

function radar() {
  const at = (i, hours) => { const a = (i / 5) * 2 * Math.PI - Math.PI / 2, r = (103 * hours) / LONG; return [220 + r * Math.cos(a), 157.5 + r * Math.sin(a)]; };
  const ring = (hours) => `M${DAYS.map((_, i) => at(i, hours[i]).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
  return el('svg', { class: 'radar', viewBox: '0 0 440 315', 'data-testid': 'radar', role: 'img', 'aria-label': 'Shared hours by day' },
    ...[0.5, 1].map((k) => el('path', { class: 'grid', d: ring(DAYS.map(() => LONG * k)) })), el('path', { class: 'area', d: ring(shared) }),
    ...DAYS.flatMap((day, i) => {
      const side = [0, 1, 0, 0, -1][i], [x, y] = side ? [220 + side * 136, at(i, LONG)[1] - 3] : at(i, LONG * 1.37);
      return [el('text', { x, y: y - 5 }, day), el('text', { class: 'hours', x, y: y + 18 }, `${shared[i]} h`)];
    }));
}

const SCREENS = [
  () => [el('section', { class: 'card people' }, el('h2', {}, 'When do you two start?'),
    person('Maya', '7 sharp', `Last week: ${MAYA.from}:00 to ${MAYA.to}:00, every day`),
    person('Theo', '11-ish', `Last week: ${DAYS.map((d, i) => `${d} ${THEO[i]}:00`).join(', ')}`),
    el('button', { class: 'go', onclick: () => go(1) }, 'Find the groove'))],
  () => [
    el('section', { class: 'card groove' }, el('h2', { 'data-testid': 'title' }, 'Early bird, night owl'), el('p', {}, `You share ${week} hours a week. ${FULL[best]} has the most.`),
      el('div', { class: 'talk' }, el('p', { class: 'ask' }, 'When do we click?'),
        el('p', { 'data-testid': 'reply' }, `${FULL[best]}. Theo is early, and Maya still has cake.`)),
      el('div', { class: 'chips' }, ...['Venue', 'People', 'Print', 'Music'].map((t) => el('span', {}, t)))),
    el('section', { class: 'card shared' }, el('h2', {}, 'Hours you share'), radar())],
  () => [
    el('section', { class: 'card rule' }, el('h2', {}, 'Make a rule'), el('p', {}, `${FULL[best]} is your day, with ${shared[best]} shared hours. What should we do with it?`),
      el('div', { class: 'options' }, ...RULES.map((r) => el('button', { type: 'button', onclick: () => { rule = r; render(); } }, r))),
      el('div', { class: 'composer' }, field(), el('button', { class: 'save', 'aria-label': 'Save rule', ...(rule ? {} : { disabled: '' }) }, el('svg', { viewBox: '0 0 24 24' }, el('path', { d: 'M12 19V5M6 11L12 5L18 11' }))))),
    el('section', { class: 'card preview' }, el('h2', {}, 'Your week'), el('ul', {}, ...FULL.map((d, i) => (
      el('li', { class: i === best ? 'best' : '' }, el('span', {}, d), el('span', {}, `${shared[i]} h`))))))],
];
function field() {
  const area = el('textarea', { 'aria-label': 'Your rule', placeholder: 'Or write your own', rows: '1' });
  area.value = rule;
  return area;
}

function go(to) { step = to; render(); }
function render() {
  document.querySelector('[data-testid="steps"]').replaceChildren(...['People', 'Groove', 'Rules'].map((name, i) => (
    el('li', { class: i === step ? 'now' : '', onclick: () => go(i) }, `${i + 1}. ${name}`))));
  document.querySelector('[data-testid="screen"]').replaceChildren(...SCREENS[step]());
}
render();
