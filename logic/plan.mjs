// План дня: что собрать, какой вес и сколько повторов предложить в каждом
// подходе. Неприкосновенная зона: веса — безопасность Владислава
// (конституция 3.7, 3.10–3.14). Только расчёт: записи не меняет.

import { DAYS, DELOAD_EVERY, EXERCISES, FIRST_WEEK, WEIGHTS_SINCE } from '../data/program.mjs';
import { assemble, canHold, changeTo, describeAssembly, kgText, lightestKg, warmupFor, without } from './kit.mjs';
import { clock } from './rest.mjs';
import { daysBetween, weekStart } from './week.mjs';

const workSets = (w, ex) => w.sets.filter((s) => s.exercise === ex && s.kg !== null && s.reps !== null);

// Разгрузочная неделя (3.14): каждая DELOAD_EVERY-я, считая с FIRST_WEEK.
export function isDeload(date) {
  const n = daysBetween(weekStart(FIRST_WEEK), weekStart(date)) / 7;
  return n >= 0 && (n + 1) % DELOAD_EVERY === 0;
}

// Боль перед тренировкой (3.13): от PAIN_LIGHTER — вес меньше или на подход
// меньше, от PAIN_SKIP — упражнение сегодня пропускается.
const PAIN_LIGHTER = 5;
const PAIN_SKIP = 7;
const worstPain = (exerciseId, pain = {}) => Math.max(0, ...EXERCISES[exerciseId].zones.map((z) => pain[z] ?? 0));

// Перерыв (3.13, Р-25): упражнение не делалось BREAK_DAYS дней и больше —
// первая тренировка после него легче.
const BREAK_DAYS = 21;

// С какого дня записи упражнения идут в расчёт (4.4): со смены программы
// целиком, а у вернувшегося из архива — с его возвращения.
const countsFrom = (ex) => EXERCISES[ex].since ?? WEIGHTS_SINCE;

// Даты всех тренировок, где упражнение делалось, — и в разгрузку, и с болью:
// перерыв они тоже прерывают. except — идущая сегодня тренировка.
const seenDates = (store, ex, except) => store.workouts
  .filter((w) => w.id !== except && w.status === 'done' && w.date >= (EXERCISES[ex].since ?? '') && workSets(w, ex).length)
  .map((w) => w.date);

// Был ли перед date перерыв. Самый первый раз — не перерыв: у нового
// упражнения прошлого нет.
function afterBreak(dates, date) {
  const before = dates.filter((d) => d < date);
  return before.length > 0 && daysBetween(before.reduce((a, b) => (b > a ? b : a)), date) >= BREAK_DAYS;
}

// Подходы упражнения по тренировкам, которые идут в расчёт, от старых к
// новым; последняя — «прошлый раз». Не раньше countsFrom. except — идущая сегодня
// тренировка: она не «прошлый раз». Не «прошлый раз» и тренировки, где
// подходов или веса меньше нарочно: разгрузочная неделя (3.14), боль в зоне
// упражнения от PAIN_LIGHTER и первая тренировка после перерыва (3.13) —
// иначе несделанный по правилу подход посчитался бы неудачным (3.10). Вес
// тогда считается от тренировки до них. date — день тренировки, для которой
// план: более поздние — не «прошлый раз» (прошлую тренировку можно
// продолжить, Р-30).
function countedTimes(store, ex, except, date) {
  const seen = seenDates(store, ex, except);
  return store.workouts
    .filter((w) => w.id !== except && w.status === 'done' && w.date >= countsFrom(ex) && !isDeload(w.date)
      && (date === null || w.date <= date) && worstPain(ex, w.pain) < PAIN_LIGHTER && !afterBreak(seen, w.date))
    .map((w) => ({ date: w.date, sets: workSets(w, ex) }))
    .filter((t) => t.sets.length)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Прошлый раз: { date, sets }. Не делалось — null.
export const lastTime = (store, ex, except = null, date = null) => countedTimes(store, ex, except, date).at(-1) ?? null;

// Подходы в виде, который не надо склонять: «первый подход», «подходы 1–2».
const firstSets = (k) => (k === 1 ? 'первый подход' : `подходы 1–${k}`);

// Ноги без наклона — присед, выпады, подъёмы на носок: своё тело тяжелее
// гантели, и +5 кг — небольшая прибавка, поэтому вес растёт сразу во всех
// подходах (3.10). В наклоне — по подходу: бережём поясницу.
const WHOLE_STEP = new Set(['quadGlute', 'calves']);

// Предел набора (3.11, Р-25, Р-33): тяжелее kg это упражнение не собрать;
// вес тела — всегда предел. Дошёл там до верхней границы во всех подходах —
// дальше то же упражнение труднее (harder), повторы снова от нижней границы.
// Ступень нигде не хранится: она видна по записям — в одну из прошлых
// тренировок предел уже был взят (tookLimit). У упражнения без harder, уже
// медленного, такой ступени нет.
const atCeiling = (item, kg) => !canHold(item.uses, kg + 5);
const tookLimit = (item, sets) => Boolean(EXERCISES[item.ex].harder) && sets.length >= item.sets && sets.every((s) => atCeiling(item, s.kg) && s.reps >= item.reps[1]);

// → [нижняя, верхняя] граница повторов с весом kg. item — строка программы,
// harder — упражнение уже на ступени «труднее». Когда труднее уже некуда,
// верхняя граница на CEILING_REPS больше; в наклоне (3.5) — прежняя: длинный
// подход в наклоне утомляет поясницу.
const CEILING_REPS = 5;
function rangeAt(item, kg, harder) {
  const [lo, hi] = item.reps;
  const e = EXERCISES[item.ex];
  return atCeiling(item, kg) && !e.hinge && (harder || !e.harder) ? [lo, hi + CEILING_REPS] : [lo, hi];
}

// Цель повторов каждого подхода по весам kgs. Вес был в прошлый раз — на
// повтор больше, чем тогда в подходе с тем же номером среди подходов этим
// весом (или в последнем из них), не выше верхней границы этого веса. Вес
// тяжелее всех прошлых — нижняя граница. Легче всех прошлых — верхняя: вес
// вырос, потому что на нём уже была верхняя граница. На ступени «труднее» и
// он — от нижней: верхняя на нём была в обычном темпе, не в медленном.
function repsFor(kgs, last, item, harder) {
  const heaviest = Math.max(...last.sets.map((s) => s.kg));
  return kgs.map((kg, p) => {
    const [lo, hi] = rangeAt(item, kg, harder);
    const same = last.sets.filter((s) => s.kg === kg);
    if (same.length) return Math.min(hi, (same[p - kgs.indexOf(kg)] ?? same.at(-1)).reps + 1);
    return kg > heaviest || harder ? lo : hi;
  });
}

// Упражнение с весом тела (3.11): блинов не добавить, поэтому растут повторы
// или время — в каждом подходе от своего прошлого раза. Дошёл до верхней
// границы во всех подходах — ступень «труднее», а на ней граница та же: не
// дольше, а труднее (3.10). Доводы и вид ответа — как у progression.
const TIME_STEP = 5;
function bodyProgression(item, last, harder) {
  const { timed } = EXERCISES[item.ex];
  const [lo, hi] = item.reps;
  const step = timed ? TIME_STEP : 1;
  const show = (reps) => (timed ? clock(reps) : reps);
  const each = (f) => Array.from({ length: item.sets }, (_, i) => f(i));
  const before = (i) => (last.sets[i] ?? last.sets.at(-1)).reps;
  const out = (reps, kind, text, onHarder = harder) => ({ kgs: each(() => 0), reps, harder: onHarder, advice: { kind, text }, range: item.reps, ranges: each(() => item.reps) });
  if (!last) {
    return out(each(() => lo), 'start', timed
      ? `Первый раз: цель — ${show(lo)}. Тело ровное — держи и дольше`
      : 'Первый раз: сделай, сколько выходит чисто, 2–3 повтора оставь в запасе');
  }
  if (tookLimit(item, last.sets)) {
    return harder
      ? out(each(() => hi), 'ceiling', `И в трудном варианте все подходы по ${show(hi)}. Держи: так выносливость сохраняется`)
      : out(each(() => lo), 'harder', timed
        ? `Все подходы по ${show(hi)} — теперь труднее. Держи, пока тело ровное: цель — ${show(lo)}, меньше — тоже хорошо`
        : `Все подходы по ${show(hi)} — теперь труднее, снова от ${show(lo)}`, true);
  }
  return out(each((i) => Math.min(hi, (Math.floor(before(i) / step) + 1) * step)), 'reps', timed
    ? `Добавляй по ${step} секунд: цель — ${show(hi)} в каждом подходе`
    : `Добавляй по повтору: цель — ${hi} во всех подходах`);
}

// Двойная прогрессия, новый вес — по подходу (3.10, Р-23). → { kgs: [вес
// каждого подхода], reps: [цель повторов каждого подхода], advice: { kind,
// text } }. Подходы тяжёлым весом — первыми, остальные на 5 кг легче.
// Подход «удался» — нижняя граница или больше; несделанный подход — как
// неудавшийся (5.12: второй подход сгибаний не поднялся). Тяжёлым весом
// делается столько подходов, сколько им удалось в прошлый раз, но не меньше
// одного; удались все — на один больше. kind: start — первый раз; reps —
// добавлять повторы; step — новый вес на части подходов; up — вес вырос во
// всех подходах; back — часть подходов на 5 кг легче; harder — предел набора
// взят, началась ступень «труднее» (3.11); ceiling — и на ней, и если труднее
// не сделать, повторы дошли до верхней границы: держать. ranges —
// границы повторов каждого подхода, range — общие для упражнения: самого
// лёгкого веса, у него граница не шире. harder — упражнение на ступени
// «труднее»: на входе — была ли она уже в прошлый раз, в ответе — сегодня.
export function progression(item, last, harder = false) {
  if (item.uses === 'body') return bodyProgression(item, last, harder);
  const n = item.sets;
  const fill = (k, a, b) => Array.from({ length: n }, (_, i) => (i < k ? a : b));
  const ranged = (p, on = harder) => ({ ...p, harder: on, range: rangeAt(item, Math.min(...p.kgs), on), ranges: p.kgs.map((kg) => rangeAt(item, kg, on)) });
  if (!last) {
    return ranged({ kgs: fill(n, item.kg), reps: fill(n, item.reps[0]), advice: { kind: 'start', text: `Первый раз по программе — ${kgText(item.kg)} кг` } });
  }
  const plan = (kgs, kind, text) => ranged({ kgs, reps: repsFor(kgs, last, item, harder), advice: { kind, text } });
  const top = Math.max(...last.sets.map((s) => s.kg));
  const [lo, hi] = rangeAt(item, top, harder);
  const capped = atCeiling(item, top);
  const reps = (kg) => plan(fill(n, kg), 'reps', capped && (harder || hi > item.reps[1])
    ? `Тяжелее ${kgText(kg)} кг не собрать: ${harder ? 'медленно, ' : ''}добавляй по повтору до ${hi}`
    : `Добавляй по повтору: цель — ${hi} во всех подходах`);
  const heavy = last.sets.filter((s) => s.kg === top);
  const single = heavy.length === last.sets.length;
  const ok = heavy.filter((s) => s.reps >= lo).length;

  if (single && ok >= n) {
    if (!heavy.every((s) => s.reps >= hi)) return reps(top);
    if (!harder && tookLimit(item, last.sets)) {
      return ranged({ kgs: fill(n, top), reps: fill(n, lo), advice: { kind: 'harder', text: `${kgText(top)} кг по ${hi} взяты, тяжелее не собрать. Теперь тем же весом, но медленно: повторы снова от ${lo}` } }, true);
    }
    if (capped) return plan(fill(n, top), 'ceiling', `${kgText(top)} кг по ${hi} — это предел набора. Держи вес и повторы: так сила сохраняется`);
    const up = top + 5;
    if (WHOLE_STEP.has(EXERCISES[item.ex].main)) return plan(fill(n, up), 'up', `+5 кг во всех подходах: в прошлый раз все по ${hi}. С новым весом — снова от ${lo}`);
    return plan(fill(1, up, top), 'step', `Новый вес — на первый подход: ${kgText(up)} кг, дальше ${kgText(top)} кг`);
  }
  const light = top - 5;
  if (light < lightestKg(item.uses) || !canHold(item.uses, light)) return reps(top);
  const split = (k) => `${kgText(top)} кг — ${firstSets(k)}, дальше ${kgText(light)} кг`;
  if (!single && ok === heavy.length) {
    const k = heavy.length + 1;
    if (k >= n) return plan(fill(n, top), 'up', `Новый вес освоен: все подходы — ${kgText(top)} кг`);
    return plan(fill(k, top, light), 'step', `Новый вес: ${split(k)}`);
  }
  const k = Math.max(1, ok);
  if (k >= n) return reps(top);
  // Тяжёлых подходов меньше, чем в прошлый раз, — шаг назад; неудачная
  // первая проба нового веса — проба ещё раз.
  if (single || k < heavy.length) return plan(fill(k, top, light), 'back', `В прошлый раз не все подходы дошли до ${lo} повторов: ${split(k)}`);
  return plan(fill(k, top, light), 'step', `Новый вес пока: ${split(k)}`);
}

// Ступень «труднее» не начинается в разгрузку (3.14), с болью и сразу после
// перерыва (3.13): сегодня — как в прошлый раз, а начнётся она позже.
const notYetHarder = (item, p) => (p.advice.kind !== 'harder' ? p : {
  ...p, harder: false, reps: p.reps.map(() => item.reps[1]), range: item.reps, ranges: p.ranges.map(() => item.reps),
  advice: { kind: 'hold', text: 'Сегодня — как в прошлый раз, труднее — в другой раз' },
});

// План без нового: разгрузочная неделя (3.14) и боль от PAIN_LIGHTER (3.13).
// Новый вес не пробуется — все подходы самым лёгким весом обычного плана, не
// тяжелее прошлого раза; от него и считается «на 30% легче» при боли. sets —
// сколько подходов, why — причина для подсказки.
function steadyPlan(item, regular, last, sets, why) {
  const p = notYetHarder(item, regular);
  if (item.uses === 'body') return { ...p, kgs: p.kgs.slice(0, sets), reps: p.reps.slice(0, sets), ranges: p.ranges.slice(0, sets) };
  const kg = Math.min(...p.kgs, last ? Math.max(...last.sets.map((s) => s.kg)) : Infinity);
  const kgs = Array.from({ length: sets }, () => kg);
  const usual = p.kgs.every((x) => x === kg) && p.advice.kind !== 'up';
  return {
    kgs,
    harder: p.harder,
    reps: last ? repsFor(kgs, last, item, p.harder) : p.reps.slice(0, sets),
    range: rangeAt(item, kg, p.harder),
    ranges: kgs.map(() => rangeAt(item, kg, p.harder)),
    advice: usual ? p.advice : { kind: 'hold', text: `${why}: все подходы — ${kgText(kg)} кг` },
  };
}

// Первая тренировка после перерыва (3.13, Р-25): подходов столько же, сколько
// в плане p (в разгрузку — уже на один меньше), все — на 30% легче самого
// лёгкого веса плана, повторы от нижней границы. Легче не собрать — тем же
// весом. С весом тела на 30% меньше повторов или времени. Темп — обычный.
function breakPlan(item, regular) {
  const p = notYetHarder(item, regular);
  if (item.uses === 'body') {
    const step = EXERCISES[item.ex].timed ? TIME_STEP : 1;
    const reps = p.reps.map((r) => Math.round((r * 0.7) / step) * step);
    return { ...p, harder: false, reps, advice: { kind: 'back', text: 'Перерыв 3 недели или больше: сегодня на треть меньше. В следующий раз — снова от того, что вышло до перерыва' } };
  }
  const base = Math.min(...p.kgs);
  const kg = lighter(item.uses, base) ?? base;
  const range = rangeAt(item, kg, false);
  return {
    kgs: p.kgs.map(() => kg),
    harder: false,
    reps: p.kgs.map(() => range[0]),
    range,
    ranges: p.kgs.map(() => range),
    advice: { kind: 'back', text: `Перерыв 3 недели или больше: сегодня все подходы — ${kgText(kg)} кг, повторы от ${range[0]}. В следующий раз вес вернётся к прежнему` },
  };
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
  const worst = worstPain(exerciseId, pain);
  if (worst >= PAIN_SKIP) return { kind: 'skip', worst, text: `Боль ${worst}: сегодня пропусти` };
  if (worst < PAIN_LIGHTER) return null;
  const kg2 = lighter(uses, kg);
  return { kind: 'lighter', worst, kg: kg2, text: kg2 ? `Боль ${worst}: вес до ${kgText(kg2)} кг или на подход меньше` : `Боль ${worst}: на подход меньше` };
}

// Одна сборка на все эти упражнения под сегодняшние веса; если одной не
// хватает (например, жим вырос, а разгибание осталось), — problem. plates —
// из каких блинов.
export function blockAssembly(items, plates) {
  const bar = items.filter((i) => i.uses === 'barbell');
  if (bar.length) {
    const kgs = [...new Set(bar.map((i) => i.kg))];
    if (bar.length !== items.length || kgs.length > 1) return { problem: `Одной сборкой не собрать: ${items.map((i) => `${EXERCISES[i.ex].name} ${kgText(i.kg)} кг`).join(', ')}` };
    return check({ barbell: kgs[0] }, plates);
  }
  const pairs = [...new Set(items.filter((i) => i.uses === 'pair').map((i) => i.kg))];
  const singles = [...new Set(items.filter((i) => i.uses === 'one').map((i) => i.kg))];
  let dumbbells;
  if (pairs.length === 1 && singles.every((kg) => kg === pairs[0])) dumbbells = [pairs[0], pairs[0]];
  else if (pairs.length === 0 && singles.length <= 2) dumbbells = singles;
  else return { problem: `Одной сборкой не собрать: ${items.map((i) => `${EXERCISES[i.ex].name} ${kgText(i.kg)} кг`).join(', ')}` };
  return check({ dumbbells }, plates);
}

function check(assembly, plates) {
  const r = assemble(assembly, plates);
  return r.ok ? { assembly, layout: r.layout } : { problem: `${describeAssembly(assembly)}: ${r.problem}` };
}

// Начало блока — сборка, которой хватает на как можно больше упражнений
// подряд с первого.
function blockStart(items, plates) {
  let found = blockAssembly(items.slice(0, 1), plates);
  for (let k = 2; k <= items.length && !found.problem; k++) {
    const a = blockAssembly(items.slice(0, k), plates);
    if (a.problem) break;
    found = a;
  }
  return found;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const moves = (changes) => changes.reduce((n, c) => n + [...c.remove, ...c.add].reduce((t, p) => t + p.count, 0), 0);

// Что собрать для упражнения с весом kg, если сейчас собрано state
// (раскладка layout): штанга или пара — нужного веса; одна гантель — из уже
// собранных, а если такой нет — меняется гантель, которая не нужна следующим
// упражнениям блока (later), из равных — та, где меньше менять; вторая ручка
// свободна — можно собрать её.
function nextAssembly(state, layout, item, kg, later, plates) {
  if (item.uses === 'barbell') return { barbell: kg };
  if (item.uses === 'pair') return { dumbbells: [kg, kg] };
  const d = state.dumbbells ?? [];
  if (d.includes(kg)) return state;
  const neededLater = (w) => later.some((it) => it.uses !== 'barbell' && it.kgs.includes(w));
  const options = d.map((w, i) => ({ dumbbells: d.map((x, k) => (k === i ? kg : x)), lost: w }));
  if (d.length < 2) options.push({ dumbbells: [...d, kg], lost: null });
  const score = (o) => {
    const r = changeTo(layout, { dumbbells: o.dumbbells }, plates);
    return r.ok ? (o.lost !== null && neededLater(o.lost) ? 1000 : 0) + moves(r.changes) : Infinity;
  };
  const best = options.reduce((a, b) => (score(b) < score(a) ? b : a));
  return { dumbbells: best.dumbbells };
}

// Сборка блока по порядку упражнений (3.2): начало (blockStart), а перед
// упражнением, которому нужен другой вес, — смена блинов (change: что снять и
// надеть). Если в упражнении новый вес только на первых подходах (3.10), то
// после них — split: { after — сколько подходов тяжёлым весом, kg — вес
// остальных, change — что снять и надеть или null, если такая гантель уже
// собрана }. warmup — разминка первого блока дня (3.9): после неё на ручках
// раскладка warmup.to, от неё и считается смена. underfoot — блины под
// ногами: на гантели блока они не идут. end — что собрано к концу блока. Не
// собрать — problem. Блок с весом тела — без сборки: assembly — null.
function blockPlan(items, first) {
  const bare = items.map((it) => ({ ...it, change: null, split: null }));
  if (items.every((it) => it.uses === 'body')) return { assembly: null, layout: null, underfoot: null, warmup: null, end: null, items: bare };
  const underfoot = items.map((it) => EXERCISES[it.ex].underfoot).find(Boolean) ?? null;
  const plates = without(underfoot);
  const start = { ...blockStart(items, plates), underfoot };
  if (start.problem) return { ...start, warmup: null, end: null, items: bare };
  const warmup = first ? warmupFor(start.assembly, items[0].uses, items[0].kg, plates) : null;
  let state = start.assembly;
  let layout = warmup?.to ?? start.layout;
  // Перейти к весу kg: { change } (null — менять нечего) или { problem }.
  const move = (it, kg, later) => {
    const next = nextAssembly(state, layout, it, kg, later, plates);
    if (same(next, state)) return { change: null };
    const r = changeTo(layout, next, plates);
    if (!r.ok) return { problem: `${EXERCISES[it.ex].name}: ${r.problem}` };
    state = next;
    layout = r.layout;
    return { change: { assembly: next, changes: r.changes } };
  };
  const out = [];
  for (const [i, it] of items.entries()) {
    const later = items.slice(i + 1);
    const enter = move(it, it.kg, later);
    const after = it.kgs.findIndex((kg) => kg !== it.kg);
    const rest = after > 0 && !enter.problem ? move(it, it.kgs[after], later) : { change: null };
    const problem = enter.problem ?? rest.problem;
    if (problem) {
      const left = items.slice(i).map((x) => ({ ...x, change: null, split: null }));
      return { ...start, warmup, problem, end: null, items: [...out, ...left] };
    }
    out.push({ ...it, change: enter.change, split: after > 0 ? { after, kg: it.kgs[after], change: rest.change } : null });
  }
  return { ...start, warmup, end: state, items: out };
}

// Собрано ли уже всё для сборки to: гантели нужных весов остались от
// прошлого блока со сборкой (end), менять нечего.
function alreadyBuilt(end, to) {
  if (!end?.dumbbells || !to?.dumbbells) return false;
  const left = [...end.dumbbells];
  return to.dumbbells.every((kg) => {
    const i = left.indexOf(kg);
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  });
}

// Как двигаться в каждом повторе: ступень «труднее» или обычный темп.
function tempoText(ex, harder) {
  const e = EXERCISES[ex];
  if (harder) return `Труднее: ${e.harder}`;
  return e.tempo ? `Темп: ${e.tempo}` : null;
}

// План дня. date — день тренировки (для разгрузочной недели и перерыва);
// pain — оценка боли перед тренировкой; except — идущая тренировка. →
// { title, deload, blocks: [{ assembly, layout, problem, warmup, underfoot,
// ready — гантели уже собраны в прошлом блоке, items:
// [{ ...строка программы, sets, kgs — вес каждого подхода, kg — первого,
// reps, ranges — границы повторов каждого подхода, range — общие, advice,
// tempo — как двигаться в каждом повторе или null, pain, last, change,
// split }] }] }.
export function planDay(store, day, { date = null, pain = {}, except = null } = {}) {
  const d = DAYS[day];
  if (!d || d.rest) return null;
  const deload = date !== null && isDeload(date);
  const blocks = d.blocks.map((b, bi) => blockPlan(b.items.map((it) => {
    const times = countedTimes(store, it.ex, except, date);
    const last = times.at(-1) ?? null;
    const regular = progression(it, last, times.slice(0, -1).some((t) => tookLimit(it, t.sets)));
    let planned = regular;
    if (deload) planned = steadyPlan(it, regular, last, Math.max(1, it.sets - 1), 'Разгрузка');
    else if (worstPain(it.ex, pain) >= PAIN_LIGHTER) planned = steadyPlan(it, regular, last, it.sets, 'Болит — без нового веса');
    const p = date !== null && afterBreak(seenDates(store, it.ex, except), date) ? breakPlan(it, planned) : planned;
    return {
      ...it, sets: p.kgs.length, kgs: p.kgs, kg: p.kgs[0], reps: p.reps, range: p.range, ranges: p.ranges,
      advice: p.advice, tempo: tempoText(it.ex, p.harder), last, pain: painAdvice(it.ex, it.uses, p.kgs[0], pain),
    };
  }), bi === 0));
  return {
    title: d.title, name: d.name, deload,
    blocks: blocks.map((b, i) => ({ ...b, ready: alreadyBuilt(blocks.slice(0, i).filter((x) => x.assembly).at(-1)?.end, b.assembly) })),
  };
}

// Когда заканчивать подход (3.7, 3.12): 2–3 повтора в запасе — на повторе,
// который пошёл заметно медленнее; в наклоне — и как только спина начинает
// круглиться; на время — когда тело перестало быть ровным. Последний подход там, где у упражнения есть lastSet, — почти
// до отказа или до отказа.
export function stopRule(exerciseId, isLast) {
  const e = EXERCISES[exerciseId];
  if (e.timed) return 'Закончи, как только таз провис или поднялся: дальше вес держит поясница';
  if (isLast && e.lastSet === 'failure') return 'Последний подход можно до отказа — без рывков и раскачки';
  if (isLast && e.lastSet === 'near') return 'Последний подход — почти до отказа: 0–1 в запасе, без рывков и раскачки';
  return `Закончи подход на повторе, который пошёл заметно медленнее${e.hinge ? ', или как только спина начинает круглиться' : ''}: 2–3 в запасе`;
}
