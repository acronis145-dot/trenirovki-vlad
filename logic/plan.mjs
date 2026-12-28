// План дня: что собрать, какой вес и сколько повторов предложить в каждом
// подходе. Неприкосновенная зона: веса — безопасность Владислава
// (конституция 3.7, 3.10–3.14). Только расчёт: записи не меняет.

import { DAYS, DELOAD_EVERY, EXERCISES, FIRST_WEEK, WEIGHTS_SINCE } from '../data/program.mjs';
import { assemble, canHold, changeTo, describeAssembly, heavierKg, kgText, lighterKg, warmupFor, weightsFor, without } from './kit.mjs';
import { clock } from './rest.mjs';
import { daysBetween, weekStart } from './week.mjs';

// Из каких блинов собирается вес упражнения: те, что под ногами, в гантели не
// идут — с ними и предел набора ниже.
const platesFor = (ex) => without(EXERCISES[ex].underfoot);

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

// Первая полная тренировка после перерыва (3.13, Р-35): лёгкая уже была, а
// «прошлый раз» (lastDate) — ещё до перерыва.
const returning = (dates, lastDate, date) => dates.some((d) => d > lastDate && d < date && afterBreak(dates, d));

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

// Ноги без наклона — присед, выпады, подъёмы на носки: своё тело тяжелее
// гантели, и +5 кг — небольшая прибавка, поэтому вес растёт сразу во всех
// подходах (3.10). В наклоне — по подходу: бережём поясницу.
const WHOLE_STEP = new Set(['quadGlute', 'calves']);

// Предел набора (3.11, Р-25, Р-33, Р-35): тяжелее kg это упражнение не
// собрать; вес тела — всегда предел. Там сначала растут повторы (rangeAt), а
// взяты они во всех подходах — то же упражнение труднее (harder), повторы
// снова от нижней границы. Ступень нигде не хранится: она видна по записям —
// в одну из прошлых тренировок предел уже был взят (tookLimit). У упражнения
// без harder такой ступени нет.
const atCeiling = (item, kg) => heavierKg(item.uses, kg, platesFor(item.ex)) === null;
const tookLimit = (item, sets) => Boolean(EXERCISES[item.ex].harder) && sets.length >= item.sets && sets.every((s) => atCeiling(item, s.kg) && s.reps >= rangeAt(item, s.kg)[1]);
// Была ли ступень уже в прошлый раз: после взятого предела прошла тренировка,
// где она началась. Первая полная после перерыва не в счёт — она повторяет ту,
// что была до него. times — тренировки из countedTimes, seen — из seenDates.
const wasHarder = (item, times, seen) => times.some((t, i) => i > 0
  && !returning(seen, times[i - 1].date, t.date) && times.slice(0, i).some((x) => tookLimit(item, x.sets)));

// → [нижняя, верхняя] граница повторов с весом kg. item — строка программы.
// Следующего веса нет или до него больше обычного шага (бывает с новыми
// блинами) — верхняя граница на CEILING_REPS больше. В наклоне (3.5) — не
// больше HINGE_REPS: длинный подход в наклоне утомляет поясницу.
const WEIGHT_STEP = 5;
const CEILING_REPS = 5;
const HINGE_REPS = 15;
function rangeAt(item, kg) {
  const [lo, hi] = item.reps;
  const next = heavierKg(item.uses, kg, platesFor(item.ex));
  if (item.uses === 'body' || (next !== null && next - kg <= WEIGHT_STEP)) return [lo, hi];
  return [lo, EXERCISES[item.ex].hinge ? Math.max(hi, HINGE_REPS) : hi + CEILING_REPS];
}

// Цель повторов каждого подхода по весам kgs. Вес был в прошлый раз — на
// повтор больше, чем тогда в подходе с тем же номером среди подходов этим
// весом (или в последнем из них), не выше верхней границы этого веса. Вес
// тяжелее всех прошлых — нижняя граница. Легче всех прошлых — верхняя: вес
// вырос, потому что на нём уже была верхняя граница. На ступени «труднее» и
// он — от нижней: верхняя на нём была в обычном варианте, не в трудном.
function repsFor(kgs, last, item, harder) {
  const heaviest = Math.max(...last.sets.map((s) => s.kg));
  return kgs.map((kg, p) => {
    const [lo, hi] = rangeAt(item, kg);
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
// text } }. Подходы тяжёлым весом — первыми, остальные на шаг легче.
// Подход «удался» — нижняя граница или больше; несделанный подход — как
// неудавшийся (5.12: второй подход сгибаний не поднялся). Тяжёлым весом
// делается столько подходов, сколько им удалось в прошлый раз, но не меньше
// одного; удались все — на один больше. kind: start — первый раз; reps —
// добавлять повторы; step — новый вес на части подходов; up — вес вырос во
// всех подходах; back — часть подходов или все легче; harder — предел набора
// взят, началась ступень «труднее» (3.11); ceiling — и на ней, и если труднее
// не сделать, повторы дошли до верхней границы: держать. ranges —
// границы повторов каждого подхода, range — общие для упражнения: самого
// лёгкого веса, у него граница не шире. harder — упражнение на ступени
// «труднее»: на входе — была ли она уже в прошлый раз, в ответе — сегодня.
export function progression(item, last, harder = false) {
  if (item.uses === 'body') return bodyProgression(item, last, harder);
  const n = item.sets;
  const fill = (k, a, b) => Array.from({ length: n }, (_, i) => (i < k ? a : b));
  const ranged = (p, on = harder) => ({ ...p, harder: on, range: rangeAt(item, Math.min(...p.kgs)), ranges: p.kgs.map((kg) => rangeAt(item, kg)) });
  if (!last) {
    return ranged({ kgs: fill(n, item.kg), reps: fill(n, item.reps[0]), advice: { kind: 'start', text: `Первый раз по программе — ${kgText(item.kg)} кг` } });
  }
  const plan = (kgs, kind, text) => ranged({ kgs, reps: repsFor(kgs, last, item, harder), advice: { kind, text } });
  const top = Math.max(...last.sets.map((s) => s.kg));
  const [lo, hi] = rangeAt(item, top);
  const plates = platesFor(item.ex);
  const up = heavierKg(item.uses, top, plates);
  const light = lighterKg(item.uses, top, plates);
  // Новые блины отданы или ещё не вписаны на новом телефоне.
  if (!canHold(item.uses, top, plates)) return plan(fill(n, light), 'back', `${kgText(top)} кг сейчас не собрать: все подходы — ${kgText(light)} кг`);
  const wide = hi > item.reps[1];
  const repsText = () => {
    if (up === null && (harder || wide)) return `Тяжелее ${kgText(top)} кг не собрать: ${harder ? 'в трудном варианте ' : ''}добавляй по повтору до ${hi}`;
    if (wide) return `Следующий вес — сразу ${kgText(up)} кг: сначала добавляй по повтору до ${hi}`;
    return `Добавляй по повтору: цель — ${hi} во всех подходах`;
  };
  const reps = () => plan(fill(n, top), 'reps', repsText());
  const heavy = last.sets.filter((s) => s.kg === top);
  const single = heavy.length === last.sets.length;
  const ok = heavy.filter((s) => s.reps >= lo).length;

  if (single && ok >= n) {
    if (!heavy.every((s) => s.reps >= hi)) return reps();
    if (!harder && tookLimit(item, last.sets)) {
      return ranged({ kgs: fill(n, top), reps: fill(n, lo), advice: { kind: 'harder', text: `${kgText(top)} кг по ${hi} взяты, тяжелее не собрать. Теперь тем же весом, но труднее: повторы снова от ${lo}` } }, true);
    }
    if (up === null) return plan(fill(n, top), 'ceiling', `${kgText(top)} кг по ${hi} — это предел набора. Держи вес и повторы: так сила сохраняется`);
    if (WHOLE_STEP.has(EXERCISES[item.ex].main)) return plan(fill(n, up), 'up', `+${kgText(up - top)} кг во всех подходах: в прошлый раз все по ${hi}. С новым весом — снова от ${lo}`);
    return plan(fill(1, up, top), 'step', `Новый вес — на первый подход: ${kgText(up)} кг, дальше ${kgText(top)} кг`);
  }
  if (light === null) return reps();
  const split = (k) => `${kgText(top)} кг — ${firstSets(k)}, дальше ${kgText(light)} кг`;
  if (!single && ok === heavy.length) {
    const k = heavy.length + 1;
    if (k >= n) return plan(fill(n, top), 'up', `Новый вес освоен: все подходы — ${kgText(top)} кг`);
    return plan(fill(k, top, light), 'step', `Новый вес: ${split(k)}`);
  }
  const k = Math.max(1, ok);
  if (k >= n) return reps();
  // Тяжёлых подходов меньше, чем в прошлый раз, — шаг назад; неудачная
  // первая проба нового веса — проба ещё раз.
  if (single || k < heavy.length) return plan(fill(k, top, light), 'back', `В прошлый раз не все подходы дошли до ${lo} повторов: ${split(k)}`);
  return plan(fill(k, top, light), 'step', `Новый вес пока: ${split(k)}`);
}

// Ступень «труднее» не начинается в разгрузку (3.14), с болью и сразу после
// перерыва (3.13): сегодня — как в прошлый раз, а начнётся она позже.
const notYetHarder = (p) => (p.advice.kind !== 'harder' ? p : {
  ...p, harder: false, reps: p.ranges.map((r) => r[1]),
  advice: { kind: 'hold', text: 'Сегодня — как в прошлый раз, труднее — в другой раз' },
});

// Первая полная тренировка после перерыва: вес и повторы — как в последнюю до
// него, без прибавки (3.13, Р-35).
function samePlan(item, regular, last) {
  const p = notYetHarder(regular);
  const at = (i) => last.sets[i] ?? last.sets.at(-1);
  const kgs = p.kgs.map((_, i) => at(i).kg);
  return {
    ...p, kgs, reps: kgs.map((_, i) => at(i).reps),
    range: rangeAt(item, Math.min(...kgs)), ranges: kgs.map((kg) => rangeAt(item, kg)),
    advice: { kind: 'hold', text: 'После перерыва — как до него, без прибавки. Тяжело — сделай меньше' },
  };
}

// План без нового: разгрузочная неделя (3.14) и боль от PAIN_LIGHTER (3.13).
// Новый вес не пробуется — все подходы самым лёгким весом обычного плана, не
// тяжелее прошлого раза; от него и считается «на 30% легче» при боли. sets —
// сколько подходов, why — причина для подсказки.
function steadyPlan(item, regular, last, sets, why) {
  const p = notYetHarder(regular);
  if (item.uses === 'body') return { ...p, kgs: p.kgs.slice(0, sets), reps: p.reps.slice(0, sets), ranges: p.ranges.slice(0, sets) };
  const kg = Math.min(...p.kgs, last ? Math.max(...last.sets.map((s) => s.kg)) : Infinity);
  const kgs = Array.from({ length: sets }, () => kg);
  const even = p.kgs.every((x) => x === kg);
  return {
    kgs,
    harder: p.harder,
    reps: even ? p.reps.slice(0, sets) : repsFor(kgs, last, item, p.harder),
    range: rangeAt(item, kg),
    ranges: kgs.map(() => rangeAt(item, kg)),
    advice: even && p.advice.kind !== 'up' ? p.advice : { kind: 'hold', text: `${why}: все подходы — ${kgText(kg)} кг` },
  };
}

// Первая тренировка после перерыва (3.13, Р-25): подходов столько же, сколько
// в плане p (в разгрузку — уже на один меньше), все — на 30% легче самого
// лёгкого веса плана, повторы от нижней границы. Легче не собрать — тем же
// весом. С весом тела на 30% меньше повторов или времени. Темп — обычный.
function breakPlan(item, regular) {
  const p = notYetHarder(regular);
  if (item.uses === 'body') {
    const step = EXERCISES[item.ex].timed ? TIME_STEP : 1;
    const reps = p.reps.map((r) => Math.round((r * 0.7) / step) * step);
    return { ...p, harder: false, reps, advice: { kind: 'back', text: 'Перерыв 3 недели или больше: сегодня на треть меньше. В следующий раз — снова от того, что вышло до перерыва' } };
  }
  const base = Math.min(...p.kgs);
  const kg = lighter(item.uses, base, platesFor(item.ex)) ?? base;
  const range = rangeAt(item, kg);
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
export function lighter(uses, kg, plates) {
  const all = weightsFor(uses, plates);
  const w = all.filter((x) => x <= kg * 0.7).at(-1) ?? all[0];
  return w < kg ? w : null;
}

// Совет по боли перед тренировкой (3.13): худшая из зон упражнения.
// 5–6 — вес меньше на 30% или на подход меньше; 7+ — пропустить. Иначе null.
export function painAdvice(exerciseId, uses, kg, pain = {}) {
  const worst = worstPain(exerciseId, pain);
  if (worst >= PAIN_SKIP) return { kind: 'skip', worst, text: `Боль ${worst}: сегодня пропусти` };
  if (worst < PAIN_LIGHTER) return null;
  const kg2 = lighter(uses, kg, platesFor(exerciseId));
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
    const seen = date === null ? [] : seenDates(store, it.ex, except);
    // Делал, но только с болью, в разгрузку или после перерыва: начинать с
    // веса программы, но это не «первый раз».
    const onlyLight = !last && seen.some((d) => d < date);
    const first = progression(it, last, wasHarder(it, times, seen));
    const regular = onlyLight ? { ...first, advice: { kind: 'start', text: 'Прошлый раз не в счёт — начни с этого' } } : first;
    const back = last && returning(seen, last.date, date) && last.sets.every((s) => canHold(it.uses, s.kg, platesFor(it.ex)));
    const usual = back ? samePlan(it, regular, last) : regular;
    let planned = usual;
    if (deload) planned = steadyPlan(it, usual, last, Math.max(1, it.sets - 1), 'Разгрузка');
    else if (worstPain(it.ex, pain) >= PAIN_LIGHTER) planned = steadyPlan(it, usual, last, it.sets, 'Болит — без нового веса');
    const p = afterBreak(seen, date) ? breakPlan(it, planned) : planned;
    return {
      ...it, sets: p.kgs.length, kgs: p.kgs, kg: p.kgs[0], reps: p.reps, range: p.range, ranges: p.ranges,
      advice: p.advice, tempo: tempoText(it.ex, p.harder), last, onlyLight, pain: painAdvice(it.ex, it.uses, p.kgs[0], pain),
    };
  }), bi === 0));
  return {
    title: d.title, name: d.name, deload,
    blocks: blocks.map((b, i) => ({ ...b, ready: alreadyBuilt(blocks.slice(0, i).filter((x) => x.assembly).at(-1)?.end, b.assembly) })),
  };
}

// Когда заканчивать подход (3.7, 3.12): 2–3 повтора в запасе — на повторе,
// который пошёл заметно медленнее; в наклоне — и как только спина начинает
// круглиться; на время — когда тело перестало быть ровным. Последний подход
// там, где у упражнения есть lastSet, — почти до отказа или до отказа.
export function stopRule(exerciseId, isLast) {
  const e = EXERCISES[exerciseId];
  if (e.timed) return 'Закончи, как только таз провис или поднялся: дальше вес держит поясница';
  if (isLast && e.lastSet === 'failure') return 'Последний подход можно до отказа — без рывков и раскачки';
  if (isLast && e.lastSet === 'near') return 'Последний подход — почти до отказа: 0–1 в запасе, без рывков и раскачки';
  return `Закончи подход на повторе, который пошёл заметно медленнее${e.hinge ? ', или как только спина начинает круглиться' : ''}: 2–3 в запасе`;
}
