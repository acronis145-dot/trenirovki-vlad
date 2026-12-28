// Главный экран: неделя с субботы по пятницу и выбранный день — что в нём,
// начать или продолжить тренировку, отметить пропуск.

import { DAYS, EXERCISES, VERSION } from '../data/program.mjs';
import { planDay } from '../logic/plan.mjs';
import { activeWorkout, openWorkouts, skipDay, workoutsOn } from '../logic/records.mjs';
import { lastBackupDate } from '../logic/storage.mjs';
import { addDays, dayOf, todayLocal, weekDates } from '../logic/week.mjs';
import { state, apply, phone, refresh } from './state.mjs';
import { reopenButton } from './workout.mjs';
import { h, assemblyText, fmtDate, dayNum, doseText, rangeText, underfootText, deloadNote } from './dom.mjs';

// Состояние дня по записям: идёт, сделан, пропущен или ничего.
function statusOf(date) {
  const ws = workoutsOn(state.store, date);
  if (ws.some((w) => !w.finished)) return 'active';
  if (ws.some((w) => w.status === 'done' && w.sets.length)) return 'done';
  if (ws.some((w) => w.status === 'skipped')) return 'skipped';
  return null;
}
const MARK = { active: '•', done: '✓', skipped: '–' };
const STATUS_TEXT = { active: 'не закончена', done: 'сделано', skipped: 'пропущено' };

function weekStrip(selected, today) {
  return h('nav', { class: 'days', 'aria-label': 'Неделя' }, weekDates(selected).map((d) => {
    const day = DAYS[dayOf(d)];
    const st = statusOf(d);
    return h('a', {
      class: `daybtn${day.rest ? ' rest' : ''}${d === today ? ' today' : ''}`,
      href: `#/d/${d}`, 'aria-current': d === selected ? 'true' : null,
      'aria-label': `${fmtDate(d)}${st ? `, ${STATUS_TEXT[st]}` : ''}`,
    }, h('span', {}, day.short), h('b', {}, dayNum(d)), h('span', { class: `mark ${st ?? ''}` }, MARK[st] ?? ''));
  }));
}

// Пропуск — в два нажатия, с причиной по желанию (уроки старого приложения).
let skipArmed = null;
let skipNote = '';
function skipBlock(date) {
  if (skipArmed !== date) {
    return h('button', { class: 'link-button', type: 'button', onclick: () => { skipArmed = date; skipNote = ''; refresh(); } }, 'Отметить пропуск');
  }
  return h('div', { class: 'card' },
    h('label', { class: 'eyebrow', for: 'skip-note' }, 'Почему пропуск (по желанию)'),
    h('textarea', { id: 'skip-note', oninput: (ev) => { skipNote = ev.target.value; } }, skipNote),
    h('button', {
      class: 'secondary', type: 'button',
      onclick: () => {
        const id = `${date}-skip-${Date.now().toString(36)}`;
        if (apply((s) => skipDay(s, { id, date, day: dayOf(date), program: VERSION, note: skipNote.trim() }))) skipArmed = null;
        refresh();
      },
    }, 'Записать пропуск'),
    h('button', { class: 'link-button', type: 'button', onclick: () => { skipArmed = null; refresh(); } }, 'Отмена'));
}

function plannedBlocks(key, date) {
  const plan = planDay(state.store, key, { date });
  return [deloadNote(plan), plan.blocks.map((b) => h('div', { class: 'card kit' },
    b.problem ? h('p', { class: 'banner' }, b.problem) : h('b', {}, assemblyText(b.assembly)),
    b.underfoot ? h('p', { class: 'muted small' }, underfootText(b.underfoot)) : null,
    h('ul', { class: 'plain-list' }, b.items.map((it) => h('li', {}, `${EXERCISES[it.ex].name} — ${rangeText(it)} · ${doseText(it)}`)))))];
}

function dayActions(date, today, st) {
  if (st === 'active') return h('a', { class: 'primary', href: `#/w/${activeWorkout(state.store, date).id}` }, 'Продолжить тренировку');
  if (st === 'done') {
    const w = workoutsOn(state.store, date).findLast((x) => x.status === 'done' && x.sets.length);
    return reopenButton(w);
  }
  if (st === 'skipped') return h('p', { class: 'muted' }, 'Отмечен пропуск');
  if (date > today) return h('p', { class: 'muted' }, 'Этот день ещё впереди');
  return [h('a', { class: 'primary', href: `#/pain/${date}` }, 'Начать тренировку'), skipBlock(date)];
}

// Незаконченные тренировки других дней — на виду: сами они не закрываются.
const unfinished = (sel) => openWorkouts(state.store).filter((w) => w.date !== sel)
  .map((w) => h('a', { class: 'banner', href: `#/w/${w.id}` }, `Не закончена тренировка: ${fmtDate(w.date).toLowerCase()} — продолжить`));

function backupReminder(today) {
  const done = state.store.workouts.some((w) => w.status === 'done' && w.sets.length);
  const last = lastBackupDate(phone);
  if (!done || (last && last > addDays(today, -7))) return null;
  return h('a', { class: 'banner', href: '#/backup' }, `Сохрани копию записей — ${last ? `последняя: ${fmtDate(last).toLowerCase()}` : 'копии ещё не было'}`);
}

export function startScreen(date) {
  const today = todayLocal();
  const sel = date ?? today;
  const key = dayOf(sel);
  const d = DAYS[key];
  const st = statusOf(sel);
  return [
    h('header', { class: 'topbar' }, h('h2', {}, 'Дневник'), h('span', { class: 'topbar-extra' }, fmtDate(today))),
    unfinished(sel),
    backupReminder(today),
    h('div', { class: 'links weeknav' },
      h('a', { href: `#/d/${addDays(sel, -7)}` }, '‹ Неделя назад'),
      sel !== today ? h('a', { href: '#/' }, 'Сегодня') : null,
      h('a', { href: `#/d/${addDays(sel, 7)}` }, 'Вперёд ›')),
    weekStrip(sel, today),
    h('h1', {}, d.rest ? `${fmtDate(sel)} — отдых` : `${fmtDate(sel)}: ${d.title.toLowerCase()}`),
    d.rest ? h('p', { class: 'muted' }, d.note) : plannedBlocks(key, sel),
    d.rest ? null : h('div', { class: 'action-bar' }, dayActions(sel, today, st)),
    h('div', { class: 'links' }, h('a', { href: '#/history' }, 'История'), h('a', { href: '#/backup' }, 'Копия записей'), h('a', { href: '#/kit' }, 'Мои блины'), h('a', { href: '#/help' }, 'Если что-то случилось')),
  ];
}
