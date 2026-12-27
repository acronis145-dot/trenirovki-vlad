// Формат записей Владислава — неприкосновенная зона (конституция 4.2,
// РЕШЕНИЯ.md, Р-14).
//
// Хранилище версии 1:
// {
//   schemaVersion: 1,
//   workouts: [{
//     id: строка,                  // уникальна
//     date: 'ГГГГ-ММ-ДД',          // день тренировки
//     day: 'sat' … 'wed',          // день программы
//     program: число | null,       // версия программы; null — до версии 15
//     status: 'done' | 'skipped',  // сделана или пропущена
//     pain: { зона: 0…10 },        // боль перед тренировкой (3.13)
//     note: строка,
//     sets: [{ exercise: ключ упражнения, kg: число | null,
//              reps: целое | null, at: время записи ISO | null }],
//     finished: да/нет,
//   }],
// }
//
// kg — по правилу 2.5: вес одной гантели или всей штанги; с весом тела — 0.
// reps — повторы, а у упражнений на время (timed) — секунды. Пустые kg, reps и
// at бывают только в записях, перенесённых из старого приложения: там их не
// записали. Разминочный подход не записывается — он не рабочий.
//
// Все функции чистые: возвращают новое хранилище и никогда не удаляют и не
// меняют уже записанное — только добавляют. Единственное исключение: пока
// тренировка идёт, последний подход можно отменить — это исправление
// ошибочного нажатия, а не история. В законченную тренировку ничего не
// записать, пока её не открыли снова (reopenWorkout, Р-30).
//
// date — день программы, к которому относится тренировка, а не день на
// часах: тренировка может закончиться после полуночи или через несколько
// дней. Сама она не закрывается никогда (Р-30).

import { DAYS, EXERCISES, ZONES } from '../data/program.mjs';

export const SCHEMA_VERSION = 1;

export const emptyStore = () => ({ schemaVersion: SCHEMA_VERSION, workouts: [] });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
const trainingDay = (day) => Boolean(DAYS[day]) && !DAYS[day].rest;

function painProblems(pain, at) {
  if (!pain || typeof pain !== 'object' || Array.isArray(pain)) return [`${at}: нет оценки боли`];
  return Object.entries(pain).flatMap(([zone, v]) => {
    if (!ZONES[zone]) return [`${at}: неизвестная зона ${zone}`];
    return Number.isInteger(v) && v >= 0 && v <= 10 ? [] : [`${at}: боль ${zone} = ${v}`];
  });
}

// Список проблем; пустой — хранилище в порядке.
export function validateStore(s) {
  const p = [];
  if (!s || typeof s !== 'object') return ['хранилище — не объект'];
  if (s.schemaVersion !== SCHEMA_VERSION) p.push(`версия ${s.schemaVersion}, ожидалась ${SCHEMA_VERSION}`);
  if (!Array.isArray(s.workouts)) p.push('нет списка тренировок');
  if (p.length) return p;
  const ids = new Set();
  s.workouts.forEach((w, i) => {
    const at = `тренировка ${i + 1}`;
    if (typeof w.id !== 'string' || !w.id) p.push(`${at}: нет id`);
    else if (ids.has(w.id)) p.push(`${at}: повтор id ${w.id}`);
    ids.add(w.id);
    if (!DATE.test(w.date ?? '')) p.push(`${at}: дата ${w.date}`);
    if (!trainingDay(w.day)) p.push(`${at}: день ${w.day} — не тренировочный`);
    if (w.program !== null && !Number.isInteger(w.program)) p.push(`${at}: программа ${w.program}`);
    if (w.status !== 'done' && w.status !== 'skipped') p.push(`${at}: отметка ${w.status}`);
    p.push(...painProblems(w.pain, at));
    if (typeof w.note !== 'string') p.push(`${at}: нет заметки`);
    if (typeof w.finished !== 'boolean') p.push(`${at}: нет отметки «закончена»`);
    if (!Array.isArray(w.sets)) { p.push(`${at}: нет подходов`); return; }
    if (w.status === 'skipped' && (w.sets.length > 0 || !w.finished)) p.push(`${at}: пропуск с подходами или незакончен`);
    w.sets.forEach((x, j) => {
      const sat = `${at}, подход ${j + 1}`;
      if (!EXERCISES[x.exercise]) p.push(`${sat}: неизвестное упражнение ${x.exercise}`);
      if (x.kg !== null && !(isNum(x.kg) && x.kg >= 0)) p.push(`${sat}: вес ${x.kg}`);
      if (x.reps !== null && !(Number.isInteger(x.reps) && x.reps >= 0)) p.push(`${sat}: повторы ${x.reps}`);
      if (x.at !== null && typeof x.at !== 'string') p.push(`${sat}: время записи ${x.at}`);
    });
  });
  return p;
}

// Приводит прочитанное с телефона к текущей версии. Неизвестная (более новая)
// версия — ошибка, а не молчаливая потеря: такие данные не трогаем.
export function migrate(raw) {
  if (raw === null || raw === undefined) return emptyStore();
  if (raw.schemaVersion > SCHEMA_VERSION) {
    throw new Error(`Данные новее приложения (версия ${raw.schemaVersion}) — нужно обновить приложение, данные не тронуты`);
  }
  const problems = validateStore(raw);
  if (problems.length) throw new Error(`Данные повреждены, не тронуты: ${problems.join('; ')}`);
  return raw;
}

function add(store, w) {
  if (!trainingDay(w.day)) throw new Error(`${w.day} — день отдыха, тренировку не записать`);
  if (store.workouts.some((x) => x.id === w.id)) throw new Error(`Тренировка ${w.id} уже есть`);
  return { ...store, workouts: [...store.workouts, w] };
}

export const startWorkout = (store, { id, date, day, program, pain }) => add(store, {
  id, date, day, program, status: 'done', pain: { ...pain }, note: '', sets: [], finished: false,
});

// Пропуск дня. Нельзя, если в этот день уже записаны подходы: пропуск после
// неудачного сохранения стёр бы сделанное (урок старого приложения, 4.6).
export function skipDay(store, { id, date, day, program, note }) {
  if (store.workouts.some((w) => w.date === date && w.sets.length > 0)) {
    throw new Error('Пропуск не записан: в этот день уже есть подходы');
  }
  return add(store, { id, date, day, program, status: 'skipped', pain: {}, note, sets: [], finished: true });
}

const updateOpen = (store, id, fn) => {
  const w = store.workouts.find((x) => x.id === id);
  if (!w) throw new Error(`Нет тренировки ${id}`);
  if (w.finished) throw new Error(`Тренировка ${id} закончена — её записи не меняются`);
  return { ...store, workouts: store.workouts.map((x) => (x.id === id ? fn(x) : x)) };
};

// Подход записывается сразу, как сделан (4.2).
export function recordSet(store, id, { exercise, kg, reps, at }) {
  if (!EXERCISES[exercise]) throw new Error(`Неизвестное упражнение ${exercise}`);
  return updateOpen(store, id, (w) => ({ ...w, sets: [...w.sets, { exercise, kg, reps, at }] }));
}

// Отмена ошибочного «Сделано»: только самый последний подход и только пока
// тренировка идёт.
export const undoLastSet = (store, id) => updateOpen(store, id, (w) => {
  if (w.sets.length === 0) throw new Error(`В тренировке ${id} нечего отменять`);
  return { ...w, sets: w.sets.slice(0, -1) };
});

export const finishWorkout = (store, id, note = '') => updateOpen(store, id, (w) => ({ ...w, note, finished: true }));

// Продолжить законченную: подходы и заметка те же, дальше можно записывать.
// Пропуск не продолжить — в нём нет тренировки.
export function reopenWorkout(store, id) {
  const w = store.workouts.find((x) => x.id === id);
  if (!w) throw new Error(`Нет тренировки ${id}`);
  if (w.status !== 'done') throw new Error('Это пропуск — продолжать нечего');
  return { ...store, workouts: store.workouts.map((x) => (x.id === id ? { ...x, finished: false } : x)) };
}

export const workoutById = (store, id) => store.workouts.find((w) => w.id === id) ?? null;

// Незаконченные тренировки любых дней, новые сверху.
export const openWorkouts = (store) => store.workouts.filter((w) => !w.finished)
  .sort((a, b) => b.date.localeCompare(a.date));

// Незаконченная тренировка этого дня: последняя. Нет — null.
export const activeWorkout = (store, date) => store.workouts.findLast((w) => !w.finished && w.date === date) ?? null;

// Все записи этого дня, по порядку записи.
export const workoutsOn = (store, date) => store.workouts.filter((w) => w.date === date);
