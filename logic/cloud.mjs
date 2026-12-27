// Копия записей в Google-таблицу Владислава (РЕШЕНИЯ.md, Р-22) —
// неприкосновенная зона (конституция 4.2). Телефон остаётся главным
// хранилищем: отсюда записи только отправляются, ничего в телефоне не
// меняется. Приёмник — скрипт таблицы (инструменты/таблица.gs): он
// объединяет присланное со своей копией и ничего из неё не убирает.
//
// Отправляются только устоявшиеся тренировки — законченные и те незаконченные,
// где ни вчера, ни сегодня ничего не записано: в идущей последний подход ещё
// можно отменить, а таблица присланное не убирает. Вчерашняя может идти и
// после полуночи.
//
// Адрес скрипта хранится только в телефоне (CLOUD_KEY), в опубликованное
// приложение не попадает: кто знает адрес, тот может дописать в таблицу.

import { DAYS, EXERCISES, ZONES } from '../data/program.mjs';
import { STORAGE_KEY } from './storage.mjs';
import { addDays, todayLocal } from './week.mjs';

export const CLOUD_KEY = `${STORAGE_KEY}.cloud`;

// Адрес опубликованного скрипта Google: https://script.google.com/macros/s/…/exec.
const ADDRESS = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export const validAddress = (url) => ADDRESS.test(String(url).trim());

// День последней записи в тренировке; подходов нет — её дата.
const lastDay = (w) => w.sets.reduce((d, s) => {
  const day = s.at ? todayLocal(new Date(s.at)) : d;
  return day > d ? day : d;
}, w.date);
export const settled = (store, today) => ({
  ...store,
  workouts: store.workouts.filter((w) => w.finished || addDays(lastDay(w), 1) < today),
});

// finished — чтобы ушла и отметка «закончена» у тренировки, которую закончили
// позже без новых подходов.
export const counts = (store) => ({
  workouts: store.workouts.length,
  sets: store.workouts.reduce((n, w) => n + w.sets.length, 0),
  finished: store.workouts.filter((w) => w.finished).length,
});

const pick = (obj, field) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, field ? v[field] : v]));

// Столбец «Повторы» в таблице один, а у упражнений на время там секунды —
// видно по названию.
const exerciseNames = Object.fromEntries(Object.entries(EXERCISES).map(([k, ex]) => [k, ex.timed ? `${ex.name}, секунды` : ex.name]));

// Что уходит в таблицу: записи в формате файла копии и русские названия
// для листов «Тренировки» и «Подходы».
export const payload = (store, today) => JSON.stringify({
  kind: 'dnevnik',
  store: settled(store, today),
  labels: { exercises: exerciseNames, days: pick(DAYS, 'name'), zones: pick(ZONES) },
});

// Что отправлено в последний раз: { url, sent: { workouts, sets }, at } или
// null — таблица не подключена. Это настройка, не записи: сбой чтения —
// просто «не подключена».
export function readCloud(backend) {
  try {
    const v = JSON.parse(backend.getItem(CLOUD_KEY));
    return v && validAddress(v.url) ? v : null;
  } catch {
    return null;
  }
}

export function writeCloud(backend, value) {
  backend.setItem(CLOUD_KEY, JSON.stringify(value));
}

// Есть ли устоявшиеся записи, которых таблица ещё не получала.
export function needsSend(cloud, store, today) {
  if (!cloud) return false;
  const now = counts(settled(store, today));
  return cloud.sent?.workouts !== now.workouts || cloud.sent?.sets !== now.sets || cloud.sent?.finished !== now.finished;
}

// Отправить записи в таблицу. → ответ таблицы { ok, workouts, sets, added }
// и sent — что отправлено; не вышло — ошибка с понятным текстом. Тело —
// простой текст: такой запрос браузер отправляет в Google без лишних
// согласований.
export async function sendCopy(url, store, today, fetchFn) {
  const body = payload(store, today);
  let res;
  try {
    res = await fetchFn(url, { method: 'POST', body });
  } catch {
    throw new Error('Нет связи с таблицей — записи уйдут, когда появится интернет.');
  }
  let data = null;
  try {
    data = await res.json();
  } catch {
    // ниже — общий ответ про неверный адрес
  }
  if (!res.ok || data?.ok !== true) {
    throw new Error(data?.problem
      ? `Таблица не приняла записи: ${data.problem}`
      : 'Таблица ответила не так, как ждали. Проверь адрес скрипта.');
  }
  return { ...data, sent: counts(settled(store, today)) };
}
