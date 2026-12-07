// План дня: что собрать, какой вес и сколько повторов предложить в каждом
// упражнении. Неприкосновенная зона: веса — безопасность Владислава
// (конституция 3.10–3.13). Только расчёт: записи не меняет.

import { DAYS, DELOAD_EVERY, EXERCISES, FIRST_WEEK, SINCE } from '../data/program.mjs';
import { assemble, canHold, describeAssembly, kgText, lightestKg, warmupFor } from './kit.mjs';
import { daysBetween, weekStart } from './week.mjs';

const workSets = (w, ex) => w.sets.filter((s) => s.exercise === ex && s.kg !== null && s.reps !== null);

// Разгрузочная неделя (3.14): каждая DELOAD_EVERY-я, считая с FIRST_WEEK.
export function isDeload(date) {
  const n = daysBetween(weekStart(FIRST_WEEK), weekStart(date)) / 7;
  return n >= 0 && (n + 1) % DELOAD_EVERY === 0;
}

// Подходы упражнения в последний раз по этой версии программы (4.4: после
// смены программы веса берутся из новой). except — идущая сегодня
// тренировка: она не «прошлый раз». Разгрузочная неделя тоже не «прошлый
// раз»: подходов в ней меньше нарочно, вес после неё считается от недели до
// неё. Не делалось — null.
export function lastTime(store, ex, except = null) {
  let found = null;
  for (const w of store.workouts) {
    if (w.id === except || w.status !== 'done' || w.date < SINCE || isDeload(w.date)) continue;
    const sets = workSets(w, ex);
    if (sets.length && (!found || w.date >= found.date)) found = { date: w.date, sets };
  }
  return found;
}

const fill = (n, v) => Array.from({ length: n }, () => v);

// Двойная прогрессия (3.10). → { kg, reps: [повторы на каждый подход],
// advice: { kind, text } }. kind: start — первый раз; up — +5 кг; back — на
// шаг назад; reps — добавлять повторы; hold — вес у этого упражнения не
// растёт (махи и разведения — только 5 кг); ceiling — тяжелее не собрать
// (3.11).
export function progression(item, last) {
  const [lo, hi] = item.reps;
  if (!last) {
    return { kg: item.kg, reps: fill(item.sets, lo), advice: { kind: 'start', text: `Первый раз по программе — ${kgText(item.kg)} кг` } };
  }
  const kg0 = last.sets[0].kg;
  const atKg = last.sets.filter((s) => s.kg === kg0);
  if (atKg.length >= item.sets && atKg.every((s) => s.reps >= hi)) {
    if (EXERCISES[item.ex].noWeightUp) {
      return { kg: kg0, reps: fill(item.sets, hi), advice: { kind: 'hold', text: `Вес не растёт: держи по ${hi}, двигайся медленнее и чище` } };
    }
    const up = kg0 + 5;
    if (canHold(item.uses, up)) {
      return { kg: up, reps: fill(item.sets, lo), advice: { kind: 'up', text: `+5 кг: в прошлый раз все подходы по ${hi}. С новым весом — снова от ${lo}` } };
    }
    return { kg: kg0, reps: fill(item.sets, hi), advice: { kind: 'ceiling', text: `${kgText(kg0)} кг на верхней границе, а тяжелее не собрать — пора менять упражнение` } };
  }
  if (atKg.some((s) => s.reps < lo) && kg0 - 5 >= lightestKg(item.uses)) {
    return { kg: kg0 - 5, reps: fill(item.sets, lo), advice: { kind: 'back', text: `Вес на шаг назад: в прошлый раз не вышло ${lo} повторов` } };
  }
  const reps = fill(item.sets, 0).map((_, i) => Math.min(hi, (atKg[i] ?? atKg.at(-1)).reps + 1));
  return { kg: kg0, reps, advice: { kind: 'reps', text: `Добавляй по повтору: цель — ${hi} во всех подходах` } };
}

// Вес на 30% меньше, вниз до того, что собирается (3.13); не легче — null.
export function lighter(uses, kg) {
  const base = lightestKg(uses);
  const step = Math.floor((kg * 0.7 - base) / 5);
  const w = base + Math.max(0, step) * 5;
  return w < kg && canHold(uses, w) ? w : null;
}

// Совет по боли перед тренировкой (3.13): худшая из зон упражнения.
// 5–6 — вес меньше на 30% или на подход меньше; 7+ — пропустить. Иначе null.
export function painAdvice(exerciseId, uses, kg, pain = {}) {
  const worst = Math.max(0, ...EXERCISES[exerciseId].zones.map((z) => pain[z] ?? 0));
  if (worst >= 7) return { kind: 'skip', worst, text: `Боль ${worst}: сегодня пропусти` };
  if (worst < 5) return null;
  const kg2 = lighter(uses, kg);
  return { kind: 'lighter', worst, kg: kg2, text: kg2 ? `Боль ${worst}: вес до ${kgText(kg2)} кг или на подход меньше` : `Боль ${worst}: на подход меньше` };
}

// Сборка блока под сегодняшние веса. Если веса блока одной сборкой не
// собрать (например, жим вырос, а разгибание осталось), — problem: Владислав
// видит это, а не неверную подсказку.
export function blockAssembly(items) {
  const bar = items.filter((i) => i.uses === 'barbell');
  if (bar.length) {
    const kgs = [...new Set(bar.map((i) => i.kg))];
    if (bar.length !== items.length || kgs.length > 1) return { problem: `Одной сборкой не собрать: ${items.map((i) => `${EXERCISES[i.ex].name} ${kgText(i.kg)} кг`).join(', ')}` };
    return check({ barbell: kgs[0] });
  }
  const pairs = [...new Set(items.filter((i) => i.uses === 'pair').map((i) => i.kg))];
  const singles = [...new Set(items.filter((i) => i.uses === 'one').map((i) => i.kg))];
  let dumbbells;
  if (pairs.length === 1 && singles.every((kg) => kg === pairs[0])) dumbbells = [pairs[0], pairs[0]];
  else if (pairs.length === 0 && singles.length <= 2) dumbbells = singles;
  else return { problem: `Одной сборкой не собрать: ${items.map((i) => `${EXERCISES[i.ex].name} ${kgText(i.kg)} кг`).join(', ')}` };
  return check({ dumbbells });
}

function check(assembly) {
  const r = assemble(assembly);
  return r.ok ? { assembly, layout: r.layout } : { problem: `${describeAssembly(assembly)}: ${r.problem}` };
}

// План дня. date — день тренировки (для разгрузочной недели); pain — оценка
// боли перед тренировкой; except — идущая тренировка. → { title, deload,
// blocks: [{ assembly, layout, problem, warmup, items: [{ ...строка
// программы, kg, reps, advice, pain, last }] }] }.
export function planDay(store, day, { date = null, pain = {}, except = null } = {}) {
  const d = DAYS[day];
  if (!d || d.rest) return null;
  const deload = date !== null && isDeload(date);
  const blocks = d.blocks.map((b, bi) => {
    const items = b.items.map((it) => {
      const last = lastTime(store, it.ex, except);
      const p = progression(it, last);
      const sets = deload ? Math.max(1, it.sets - 1) : it.sets;
      return { ...it, sets, kg: p.kg, reps: p.reps.slice(0, sets), range: it.reps, advice: p.advice, last, pain: painAdvice(it.ex, it.uses, p.kg, pain) };
    });
    const a = blockAssembly(items);
    const first = items[0];
    const warmup = bi === 0 && a.assembly ? warmupFor(a.assembly, first.uses, first.kg) : null;
    return { ...a, warmup, items };
  });
  return { title: d.title, name: d.name, deload, blocks };
}
