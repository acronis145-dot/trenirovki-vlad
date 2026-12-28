// «Мои блины» (конституция 2.2): новые блины, которые Владислав вписал сам, и
// самый тяжёлый вес, на котором у него закрылись гайки. Неприкосновенная зона:
// от этого зависит, какие веса предложит программа.
//
// Хранится отдельно от записей, под своим ключом: { extra: [{ kg, count, mm }],
// max: { dumbbell, barbell } — оба по желанию }. Свой набор (OWN_PLATES) здесь
// не меняется, новые блины только добавляются к нему. Не читается или
// испорчено — считаем, что новых блинов нет: веса тогда легче, а не тяжелее.

import { OWN_PLATES, lighterKg, weightsFor } from './kit.mjs';
import { STORAGE_KEY } from './storage.mjs';

export const KIT_KEY = `${STORAGE_KEY}.kit`;
const EMPTY = Object.freeze({ extra: Object.freeze([]), max: Object.freeze({}) });

// Толщина блина, если он из той же серии, что свои (страница магазина, О-9);
// у остальных её надо измерить.
export const TYPICAL_MM = Object.freeze({ 10: 50, 15: 65 });

// Такие же, как свои: толщина известна.
export const isOwnKind = (kg) => OWN_PLATES.some((p) => p.kg === kg);

export const PLATE_LIMITS = Object.freeze({
  kg: Object.freeze({ min: 2.5, max: 20, step: 2.5 }),
  count: Object.freeze({ min: 2, max: 20, step: 2 }),
  mm: Object.freeze({ min: 10, max: 110, step: 1 }),
});
const inside = (x, { min, max, step }) => typeof x === 'number' && x >= min && x <= max && Number.isInteger(x / step);

// Что не так с новыми блинами; всё в порядке — null.
export function plateProblem({ kg, count, mm }) {
  if (!inside(kg, PLATE_LIMITS.kg)) return 'Вес одного блина — от 2,5 до 20 кг, шагом 2,5';
  if (!inside(count, PLATE_LIMITS.count)) return 'Блинов — чётное число, до 20: они надеваются поровну с двух сторон';
  if (!isOwnKind(kg) && !inside(mm, PLATE_LIMITS.mm)) return 'Толщина одного блина — в миллиметрах, от 10 до 110: приложи линейку к ребру';
  return null;
}

const KINDS = { dumbbell: 'one', barbell: 'barbell' };
const goodMax = (max) => Boolean(max) && typeof max === 'object'
  && Object.entries(max).every(([k, v]) => KINDS[k] && typeof v === 'number' && v > 0);
const good = (v) => Array.isArray(v?.extra) && v.extra.every((p) => p && plateProblem(p) === null)
  && new Set(v.extra.map((p) => p.kg)).size === v.extra.length && goodMax(v.max);

export function readKit(backend) {
  try {
    const v = JSON.parse(backend.getItem(KIT_KEY));
    return good(v) ? v : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function writeKit(backend, value) {
  if (!good(value)) throw new Error('Блины не сохранены: в них ошибка');
  const text = JSON.stringify(value);
  backend.setItem(KIT_KEY, text);
  if (backend.getItem(KIT_KEY) !== text) throw new Error('Блины не сохранены: телефон не подтвердил запись');
}

// Добавить блины; такие уже вписаны — их становится больше.
export function addPlates(value, { kg, count, mm }) {
  const before = value.extra.find((p) => p.kg === kg);
  const next = { kg, count: count + (before?.count ?? 0), mm: isOwnKind(kg) ? OWN_PLATES.find((p) => p.kg === kg).mm : mm };
  const problem = plateProblem({ kg, count, mm }) ?? plateProblem(next);
  if (problem) throw new Error(problem);
  return { ...value, extra: [...value.extra.filter((p) => p.kg !== kg), next].sort((a, b) => b.kg - a.kg) };
}

export const removePlates = (value, kg) => ({ ...value, extra: value.extra.filter((p) => p.kg !== kg) });

// Самое тяжёлое, что соберётся сейчас: одна гантель, две одинаковые, штанга.
export const heaviest = () => ({ one: weightsFor('one').at(-1), pair: weightsFor('pair').at(-1), barbell: weightsFor('barbell').at(-1) });

// Гайки на самом тяжёлом не закрылись: предел — ближайший вес легче. kind —
// dumbbell или barbell. Легче некуда — без изменений.
export function lowerMax(value, kind) {
  const uses = KINDS[kind];
  const kg = lighterKg(uses, weightsFor(uses).at(-1));
  return kg ? { ...value, max: { ...value.max, [kind]: kg } } : value;
}
export function clearMax(value, kind) {
  const { [kind]: _, ...max } = value.max;
  return { ...value, max };
}
