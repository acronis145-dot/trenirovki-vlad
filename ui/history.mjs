// История: все записи, новые сверху, в том же виде, что журнал — дата,
// отметка, боль до тренировки, подходы по упражнениям, заметка.

import { EXERCISES, SINCE, VERSION, ZONES } from '../data/program.mjs';
import { h, topbar, fmtDate, fmtSets } from './dom.mjs';
import { state } from './state.mjs';

function entry(w) {
  const order = [...new Set(w.sets.map((s) => s.exercise))];
  const pain = Object.keys(ZONES).filter((z) => z in w.pain).map((z) => `${ZONES[z].toLowerCase()} ${w.pain[z]}`);
  const mark = w.status === 'skipped' ? 'пропуск' : w.finished ? 'сделана' : 'не закончена';
  return h('article', { class: 'card' },
    // Записи до начала текущей программы подсказка веса не учитывает (plan.lastTime).
    h('span', { class: 'eyebrow' }, `${fmtDate(w.date)} · ${mark}${w.date < SINCE ? ` · до программы ${VERSION}` : ''}`),
    pain.length ? h('p', { class: 'muted small' }, `Боль до тренировки: ${pain.join(', ')}`) : null,
    order.length ? h('ul', { class: 'sets-list' }, order.map((ex) => h('li', {},
      h('span', {}, EXERCISES[ex].name), h('span', {}, fmtSets(w.sets.filter((s) => s.exercise === ex)))))) : null,
    w.note ? h('p', { class: 'muted' }, `«${w.note}»`) : null,
    w.status === 'done' ? h('a', { class: 'link-button', href: `#/${w.finished ? 'done' : 'w'}/${w.id}` }, w.finished ? 'Открыть' : 'Продолжить') : null);
}

export function historyScreen() {
  const all = state.store.workouts.map((w, i) => ({ w, i }))
    .sort((a, b) => b.w.date.localeCompare(a.w.date) || b.i - a.i)
    .map(({ w }) => w);
  return [
    topbar('История', '#/'),
    all.length ? all.map(entry) : h('p', { class: 'muted' }, 'Записей пока нет.'),
  ];
}
