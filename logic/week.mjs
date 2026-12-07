// Даты и недели. Дата — строка «ГГГГ-ММ-ДД» по местному календарю телефона:
// так запись не уезжает на соседний день из-за часового пояса. Неделя — с
// субботы по пятницу (конституция 3.1).

import { WEEK } from '../data/program.mjs';

const DAY_MS = 86_400_000;

function toUtc(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new Error(`Дата должна быть в виде ГГГГ-ММ-ДД, получено: ${date}`);
  const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
  if (new Date(t).getUTCDate() !== +m[3]) throw new Error(`Такой даты нет: ${date}`);
  return t;
}

const fromUtc = (t) => new Date(t).toISOString().slice(0, 10);

export const addDays = (date, n) => fromUtc(toUtc(date) + n * DAY_MS);

export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

// День программы ('sat' … 'fri') для даты.
export const dayOf = (date) => WEEK[(new Date(toUtc(date)).getUTCDay() + 1) % 7];

// Суббота недели, в которую входит дата.
export const weekStart = (date) => addDays(date, -WEEK.indexOf(dayOf(date)));

// Семь дат недели — с субботы по пятницу.
export const weekDates = (date) => WEEK.map((_, i) => addDays(weekStart(date), i));

// Сегодняшняя дата по часам телефона.
export function todayLocal(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}
