// Общие помощники экранов: разметка, числа и даты по-русски, сборка
// словами, переходы. Тексты вставляются через textContent — никакой разметки
// из данных.

import { EXERCISES } from '../data/program.mjs';
import { describeAssembly, kgText } from '../logic/kit.mjs';
import { clock } from '../logic/rest.mjs';

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

export const go = (hash) => { location.hash = hash; };
export const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const LONG = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' });
const LONG_YEAR = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const local = (date) => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d);
};
// Год виден только у дат прошлых и будущих лет: иначе декабрь двух лет в
// истории не различить.
export const fmtDate = (date, thisYear = new Date().getFullYear()) => {
  const d = local(date);
  return cap((d.getFullYear() === thisYear ? LONG : LONG_YEAR).format(d));
};
export const dayNum = (date) => Number(date.slice(8));

export const fmtKg = (kg) => (kg === null ? '—' : `${kgText(kg)} кг`);
// Слово длиннее 13 букв не помещается рядом с весом и выталкивало его за край:
// в нём отмечены места переноса — «Концентри-рованные».
export const breakable = (name) => name.replace(/[а-яё]{14,}/gi, (word) => word.replace(/([аеёиоуыэюя])(?=[бвгджзйклмнпрстфхцчшщ][аеёиоуыэюя])/g, '$1\u00AD'));
// Чем и с каким весом: «одна гантель 25 кг», «две гантели по 15 кг»,
// «штанга 32 кг» — сколько гантелей брать, видно везде, где назван вес.
// «20 → 15 кг» — новый вес сначала на первых подходах, потом прежний (3.10).
const GEAR = { barbell: 'штанга', pair: 'две гантели по', one: 'одна гантель', body: 'вес тела' };
export const gearText = (item) => GEAR[item.uses];
export const kgsText = (kgs) => `${[...new Set(kgs)].map(kgText).join(' → ')} кг`;
export const doseText = (item) => (item.uses === 'body' ? gearText(item) : `${gearText(item)} ${kgsText(item.kgs)}`);
// Что собрать на блок; блок только с весом тела — ничего.
export const assemblyText = (assembly) => (assembly ? cap(describeAssembly(assembly)) : 'На полу, без гантелей');
// Повторы, а у упражнений на время — «1:15».
export const repsText = (exId, reps) => (EXERCISES[exId].timed ? clock(reps) : String(reps));
// Блины под ногами (подъёмы на носки): их надо отложить, а не надеть.
export const underfootText = (u) => `Под ноги — ${u.count} блина по ${kgText(u.kg)} кг, по одному под каждую стопу`;
// «15 кг × 6, 10 × 12, 10 × 12» — как в журнале; пустое — прочерком. С весом
// тела — только повторы или время: «12, 10, 9», «1:15, 1:10».
export const fmtSets = (sets) => sets
  .map((s, i) => (s.kg === 0 ? repsText(s.exercise, s.reps)
    : `${s.kg === null ? '—' : kgText(s.kg)}${i === 0 && s.kg !== null ? ' кг' : ''} × ${s.reps ?? '—'}`))
  .join(', ');

// Повторы на каждую ногу или на каждую сторону (выпады и икры — ноги).
export const perSideWord = (item) => (!item.perSide ? '' : EXERCISES[item.ex].zones.includes('legs') ? ' на ногу' : ' на сторону');
// Разгрузочная неделя (3.14): видно на главном и на экране тренировки.
export const deloadNote = (plan) => (plan?.deload
  ? h('p', { class: 'advice hold' }, 'Разгрузочная неделя: в каждом упражнении на подход меньше, новый вес не пробуется')
  : null);
export const rangeText = (item) => `${item.sets} × ${item.range.map((r) => repsText(item.ex, r)).join('–')}${perSideWord(item)}`;
// «1 подход», «2 подхода», «5 подходов».
export const setsWord = (n) => {
  const d = n % 10;
  const dd = n % 100;
  if (d === 1 && dd !== 11) return 'подход';
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? 'подхода' : 'подходов';
};

// Ввод числа с телефона: запятая или точка; пусто или мусор — null.
export function parseNum(text) {
  const t = String(text).trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

// Число крупно с кнопками «−» и «+»; ввод с клавиатуры тоже работает.
export function stepper(label, unit, value, { step, min, max = Infinity, decimal, onchange }) {
  const input = h('input', {
    class: 'big-value', type: 'text', inputmode: decimal ? 'decimal' : 'numeric',
    value: value === null ? '' : String(value).replace('.', ','), 'aria-label': label, autocomplete: 'off', placeholder: '—',
    oninput: (ev) => onchange(parseNum(ev.target.value), false),
  });
  const shift = (d) => onchange(Math.min(max, Math.max(min, (value ?? min) + d)), true);
  return h('div', { class: decimal ? 'stepper' : 'stepper reps' },
    h('button', { class: 'step-button', type: 'button', 'aria-label': `${label}: меньше`, onclick: () => shift(-step) }, '−'),
    h('label', { class: 'stepper-mid' }, input, h('span', { class: 'unit' }, unit)),
    h('button', { class: 'step-button', type: 'button', 'aria-label': `${label}: больше`, onclick: () => shift(step) }, '+'));
}

// back — адрес экрана или функция («туда, откуда пришёл»).
export function topbar(title, back, extra = null) {
  const onclick = typeof back === 'function' ? back : () => go(back);
  return h('header', { class: 'topbar' },
    back ? h('button', { class: 'back-button', type: 'button', onclick, 'aria-label': 'Назад' }, '‹ Назад') : null,
    title ? h('h2', {}, title) : null,
    extra ? h('span', { class: 'topbar-extra' }, extra) : null);
}

// Сборка словами: «5 × 2 + 2,5» — что надеть на одну сторону.
const sideText = (perSide) => perSide.map((p) => (p.count > 1 ? `${kgText(p.kg)} × ${p.count}` : kgText(p.kg))).join(' + ');
const sameSides = (layout) => layout.every((l) => sideText(l.perSide) === sideText(layout[0].perSide));

// Что надеть: раскладка из kit.mjs.
export function layoutText(layout) {
  if (layout.every((l) => !l.perSide.length)) return 'без блинов';
  if (layout.length === 1) return `на каждую сторону ${sideText(layout[0].perSide)}`;
  if (layout.length === 2 && sameSides(layout)) return `на каждую сторону каждой гантели ${sideText(layout[0].perSide)}`;
  return layout.map((l) => `гантель ${kgText(l.kg)} кг: на каждую сторону ${sideText(l.perSide) || 'ничего'}`).join('; ');
}

// Смена блинов — после разминки (kit.warmupFor) или перед упражнением
// (kit.changeTo): «гантель 20 → 15 кг — с каждой стороны сними 5 и надень 2,5».
const moveText = (c) => [c.remove.length ? `сними ${sideText(c.remove)}` : null, c.add.length ? `надень ${sideText(c.add)}` : null]
  .filter(Boolean).join(' и ');
export function changeText(change) {
  const cs = change.changes;
  const one = (c, what) => (c.from === null
    ? `${what} ${kgText(c.kg)} кг — на каждую сторону ${sideText(c.add)}`
    : `${what} ${kgText(c.from)} → ${kgText(c.kg)} кг — с каждой стороны ${moveText(c)}`);
  if (cs[0].kind === 'barbell') return one(cs[0], 'штанга');
  if (cs.length === 2 && cs[0].from === cs[1].from && cs[0].kg === cs[1].kg && moveText(cs[0]) === moveText(cs[1])) return one(cs[0], 'обе гантели');
  return cs.map((c) => one(c, c.from === null ? 'вторая гантель' : 'гантель')).join('; ');
}
