const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const LIMIT = 6; // hours in a day
const HOUR = 62; // px a stone is tall for each hour

const booked = [
  { title: 'Walk the site', hours: 4, area: 'venue', day: 0 },
  { title: 'Sponsor calls', hours: 2.5, area: 'people', day: 2 },
  { title: 'Stall holder meeting', hours: 4, area: 'people', day: 3 },
];
const inbox = [
  { title: 'Paint the entrance sign', hours: 4.5, area: 'print', due: 4 },
  { title: 'Confirm food permits', hours: 3, area: 'venue', due: 1 },
  { title: 'Email the volunteers', hours: 1.5, area: 'people', due: 2 },
  { title: 'Print the stall map', hours: 2, area: 'print', due: 2 },
  { title: 'Book the string band', hours: 1.5, area: 'music', due: 0 },
  { title: 'Hire extra tables', hours: 1, area: 'venue', due: 1 },
];
let planned = false;

const total = (tasks) => tasks.reduce((sum, t) => sum + t.hours, 0);
const onDay = (tasks, day) => tasks.filter((t) => t.day === day);

// The soonest deadline goes first, into the first day that still has room.
function plan() {
  const week = [...booked];
  for (const task of [...inbox].sort((a, b) => a.due - b.due)) {
    const day = DAYS.findIndex((_, d) => total(onDay(week, d)) + task.hours <= LIMIT);
    if (day >= 0) week.push({ ...task, day, fresh: true });
  }
  return week;
}

const el = (tag, className, ...children) => {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
};

function stone(task) {
  const node = el('article', `stone ${task.area}${task.fresh ? ' fresh' : ''}${task.hours < 1.5 ? ' small' : ''}`,
    el('b', '', task.title), el('span', '', `${task.hours} h`));
  node.style.height = `${task.hours * HOUR - 6}px`;
  return node;
}

function render() {
  const week = planned ? plan() : booked;
  const $ = (id) => document.querySelector(`[data-testid="${id}"]`);

  $('count').textContent = planned ? '' : inbox.length;
  $('tasks').replaceChildren(...(planned ? [el('li', 'empty', 'Nothing left to plan.')] : inbox.map((t) => (
    el('li', '', el('i', `dot ${t.area}`), el('b', '', t.title), el('span', 'due', `Due ${DAYS[t.due]}`), el('span', 'time', `${t.hours} h`))))));
  document.querySelector('.plan span').textContent = planned ? 'Undo' : 'Plan my week';

  $('value').textContent = total(week).toFixed(1);
  $('note').textContent = planned ? `No day goes over ${LIMIT} h.` : `${inbox.length} tasks have no day yet.`;
  $('bars').replaceChildren(...DAYS.map((name, d) => {
    const fill = el('i', '');
    fill.style.height = `${(total(onDay(week, d)) / LIMIT) * 100}%`;
    return el('div', 'bar', el('div', 'track', fill), el('span', '', name));
  }));

  $('week').replaceChildren(...DAYS.map((name, d) => {
    const tasks = onDay(week, d);
    const day = el('div', 'day', el('h3', '', name, el('span', '', tasks.length ? `${total(tasks)} h` : 'Free')), el('div', 'pile', ...tasks.map(stone)));
    day.dataset.testid = 'day';
    return day;
  }));
}

document.querySelector('.plan').addEventListener('click', () => { planned = !planned; render(); });
render();
