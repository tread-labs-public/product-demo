// The planned week of app.js, with the weather over it.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WET = 4;
const HOUR = 44; // px a stone is tall for each hour
const week = [
  [['Walk the site', 4, 'venue'], ['Book the string band', 1.5, 'music']],
  [['Confirm food permits', 3, 'venue'], ['Hire extra tables', 1, 'venue'], ['Email the volunteers', 1.5, 'people']],
  [['Sponsor calls', 2.5, 'people'], ['Print the stall map', 2, 'print']],
  [['Stall holder meeting', 4, 'people']],
  [['Paint the entrance sign', 4.5, 'print']],
];
let dodged = false;

const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

function stone([title, hours, area]) {
  const outdoors = title === 'Paint the entrance sign';
  const node = el('article', `stone ${area}${hours < 1.5 ? ' small' : ''}`, el('b', '', title), el('span', '', `${hours} h${outdoors ? ', outdoors' : ''}`));
  node.style.height = `${hours * HOUR - 6}px`;
  return node;
}

function render() {
  const days = dodged ? [...week.slice(0, 3), week[4], week[3]] : week;
  document.querySelector('.forecast h2').textContent = dodged ? 'The rain can have Friday' : 'Rain on Friday';
  document.querySelector('.forecast p').textContent = dodged ? 'The sign dries on Thursday.' : 'One job is outdoors: Paint the entrance sign.';
  document.querySelector('.plan span').textContent = dodged ? 'Dodged' : 'Dodge the rain';
  document.querySelector('.week').replaceChildren(...days.map((tasks, d) => {
    const wet = d === WET, total = tasks.reduce((sum, [, hours]) => sum + hours, 0);
    const day = el('div', `day${wet ? ' wet' : ''}`,
      el('h3', '', DAYS[d], el('span', '', `${total} h`)), el('p', 'sky', el('i', ''), wet ? 'Rain' : 'Dry'), el('div', 'pile', ...tasks.map(stone)));
    day.dataset.testid = DAYS[d];
    return day;
  }));
}

document.querySelector('.plan').addEventListener('click', () => { dodged = !dodged; render(); });
render();
