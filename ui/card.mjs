// Карточка упражнения (конституция 4.5): как делать, частые ошибки, совет —
// текстом, работает без интернета. Картинки — следующим шагом.

import { EXERCISES, MUSCLES } from '../data/program.mjs';
import { h, topbar } from './dom.mjs';

export function cardScreen(id) {
  const ex = EXERCISES[id];
  if (!ex || ex.archived) return null;
  return [
    topbar(null, () => history.back()),
    h('h1', {}, ex.name),
    h('p', { class: 'muted' }, `Главное: ${MUSCLES[ex.main].toLowerCase()}`),
    h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Как делать'), h('ol', { class: 'plain-list' }, ex.how.map((t) => h('li', {}, t)))),
    h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Частые ошибки'), h('ul', { class: 'plain-list' }, ex.mistakes.map((t) => h('li', {}, t)))),
    ex.tip ? h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Совет'), h('p', {}, ex.tip)) : null,
    h('p', { class: 'banner' }, 'Резкая боль в суставе или спине — сразу остановись. Портится техника — сними вес.'),
  ];
}
