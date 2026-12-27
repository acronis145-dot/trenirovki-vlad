// Карточка упражнения (конституция 4.5): картинка — начало и конец
// движения, как делать, частые ошибки, совет; работает без интернета.

import { EXERCISES, MUSCLES } from '../data/program.mjs';
import { PICTURES, CREDITS } from '../data/pictures.mjs';
import { cap, h, topbar } from './dom.mjs';

// Что на картинках: у движения — начало и конец, у планки движения нет — там
// верное положение и ошибка.
const shows = (ex) => (ex.timed ? ['верно', 'ошибка'] : ['начало', 'конец']);

// Две картинки рядом на светлой подложке (рисунки чёрные на белом — сами
// картинки не меняем). compact — маленькая, на экране подхода:
// нажатие открывает карточку.
export function exercisePicture(id, { compact = false, href = null } = {}) {
  const p = PICTURES[id];
  if (!p) return null;
  const { name } = EXERCISES[id];
  const [first, second] = shows(EXERCISES[id]);
  const imgs = h('div', { class: 'pic-pair' }, p.files.map((src, i) => h('img', {
    src, alt: `${name}: ${i === 0 ? first : second}`, loading: 'lazy', decoding: 'async',
  })));
  if (compact) return h('a', { class: 'pic compact', href, 'aria-label': `${name} — как делать` }, imgs);
  const credit = CREDITS[p.credit];
  return h('figure', { class: 'pic' }, imgs,
    h('figcaption', {}, h('span', {}, `${cap(first)} → ${second}`),
      credit.url ? h('a', { href: credit.url, target: '_blank', rel: 'noopener' }, credit.text) : h('span', {}, credit.text)));
}

export function cardScreen(id) {
  const ex = EXERCISES[id];
  if (!ex || ex.archived) return null;
  return [
    topbar(null, () => history.back()),
    h('h1', {}, ex.name),
    h('p', { class: 'muted' }, `Главное: ${MUSCLES[ex.main].toLowerCase()}`),
    exercisePicture(id),
    ex.photo ? h('p', { class: 'muted small' }, ex.photo) : null,
    h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Как делать'), h('ol', { class: 'plain-list' }, ex.how.map((t) => h('li', {}, t)))),
    h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Частые ошибки'), h('ul', { class: 'plain-list' }, ex.mistakes.map((t) => h('li', {}, t)))),
    ex.tip ? h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Совет'), h('p', {}, ex.tip)) : null,
    ex.harder ? h('section', { class: 'card' }, h('span', { class: 'eyebrow' }, 'Когда «Дневник» напишет «Труднее»'), h('p', {}, `${cap(ex.harder)}. До этого — как описано выше.`)) : null,
    h('p', { class: 'banner' }, 'Резкая боль в суставе или спине — сразу остановись. Портится техника — сними вес.'),
  ];
}
