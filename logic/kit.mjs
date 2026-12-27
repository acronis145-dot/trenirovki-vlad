// Набор Владислава и что из него собирается (конституция 2.1–2.5, 3.9, 4.3).
// Неприкосновенная зона: от этого расчёта зависит, выполнима ли программа.
//
// Вес — по правилу 2.5: гантель — вес блинов на ней (ручка не считается),
// штанга — блины плюс BARBELL_BASE_KG. На каждой ручке блины поровну с двух
// сторон, иначе снаряд перекашивает.
//
// Сборка — всё, что собрано одновременно: { barbell: кг } или
// { dumbbells: [кг] | [кг, кг] }. Ручек две, штанга забирает обе, поэтому
// штанга и гантели вместе не бывают (2.1).

export const PLATES = Object.freeze([
  Object.freeze({ kg: 5, count: 8 }),
  Object.freeze({ kg: 2.5, count: 4 }),
]);
// Что остаётся в наборе, если часть блинов отложена — например, под ноги.
// aside — { kg, count } или null.
export const without = (aside, plates = PLATES) => (aside
  ? plates.map((p) => (p.kg === aside.kg ? { ...p, count: p.count - aside.count } : p))
  : plates);
export const BARBELL_BASE_KG = 2;
export const BARBELL_MAX_KG = 32; // 2.4: больше блинов на ручки не помещается
export const DUMBBELL_MAX_KG = 25; // 2.3
// 2.3: на одну сторону ручки — не больше трёх блинов. Три по 5 кг на
// гантели уже не закрепить: гайка не закручивается (Владислав, 07.12).
export const SIDE_MAX_PLATES = 3;
const HANDLES = 2;

// Вес по-русски: 2.5 → «2,5».
export const kgText = (kg) => String(kg).replace('.', ',');

const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
// Расчёт в граммах: в целых числах 2,5 кг не теряются при сложении.
const grams = (kg) => Math.round(kg * 1000);

export function describeAssembly(a) {
  if (a && 'barbell' in a) return `штанга ${kgText(a.barbell)} кг`;
  const d = a?.dumbbells ?? [];
  if (d.length === 1) return `гантель ${kgText(d[0])} кг`;
  return d[0] === d[1] ? `гантели по ${kgText(d[0])} кг` : `гантели ${d.map(kgText).join(' и ')} кг`;
}

// Что надо нагрузить блинами, или текст, почему такой сборки не бывает.
function loadsOf(a) {
  const hasBar = Boolean(a) && 'barbell' in a;
  const hasDb = Boolean(a) && 'dumbbells' in a;
  if (hasBar === hasDb) return 'сборка — либо штанга, либо гантели';
  if (hasBar) {
    const kg = a.barbell;
    if (!isNum(kg) || kg < BARBELL_BASE_KG || kg > BARBELL_MAX_KG) {
      return `штанга бывает от ${BARBELL_BASE_KG} до ${BARBELL_MAX_KG} кг, а не ${kg}`;
    }
    return [{ kind: 'barbell', kg, platesKg: kg - BARBELL_BASE_KG }];
  }
  const d = a.dumbbells;
  if (!Array.isArray(d) || d.length < 1 || d.length > HANDLES) return 'гантелей — одна или две';
  const bad = d.find((kg) => !isNum(kg) || kg <= 0 || kg > DUMBBELL_MAX_KG);
  if (bad !== undefined) return `гантель бывает до ${DUMBBELL_MAX_KG} кг, а не ${bad}`;
  return d.map((kg) => ({ kind: 'dumbbell', kg, platesKg: kg }));
}

// Виды блинов от тяжёлого к лёгкому и их запас на обе стороны.
const kindsOf = (plates) => plates.map((p, idx) => ({ g: grams(p.kg), idx })).sort((a, b) => b.g - a.g);

// Способы набрать side граммов на одну сторону: сколько блинов каждого вида
// (порядок — как в kinds). Первым идёт способ с наибольшим числом тяжёлых
// блинов — меньше всего блинов на ручке. stock — сколько блинов каждого вида
// осталось на обе стороны; room — сколько блинов ещё поместится на сторону.
function sideWays(side, kinds, stock, room = SIDE_MAX_PLATES) {
  if (kinds.length === 0) return side === 0 ? [[]] : [];
  const [k, ...lighter] = kinds;
  const most = Math.min(Math.floor(side / k.g), Math.floor(stock[k.idx] / 2), room);
  const out = [];
  for (let n = most; n >= 0; n--) {
    for (const rest of sideWays(side - n * k.g, lighter, stock, room - n)) out.push([n, ...rest]);
  }
  return out;
}

// Все раскладки блинов по ручкам, начиная с той, где блинов меньше всего.
// Раскладка — для каждой ручки способ из sideWays.
function* layouts(loads, kinds, stock, i = 0, chosen = []) {
  if (i === loads.length) {
    yield chosen.slice();
    return;
  }
  const total = grams(loads[i].platesKg);
  if (total % 2 !== 0) return;
  for (const way of sideWays(total / 2, kinds, stock)) {
    way.forEach((n, j) => { stock[kinds[j].idx] -= 2 * n; });
    chosen.push(way);
    yield* layouts(loads, kinds, stock, i + 1, chosen);
    chosen.pop();
    way.forEach((n, j) => { stock[kinds[j].idx] += 2 * n; });
  }
}

// Раскладка в виде для людей: что надеть на одну сторону каждой ручки.
const view = (loads, layout, kinds, plates) => loads.map((l, i) => ({
  kind: l.kind,
  kg: l.kg,
  perSide: layout[i]
    .map((count, j) => ({ kg: plates[kinds[j].idx].kg, count }))
    .filter((p) => p.count > 0),
}));

// { ok: true, layout: [{ kind, kg, perSide: [{ kg, count }] }] } — что надеть
// на одну сторону каждой ручки; или { ok: false, problem }.
export function assemble(assembly, plates = PLATES) {
  const loads = loadsOf(assembly);
  if (typeof loads === 'string') return { ok: false, problem: loads };
  const kinds = kindsOf(plates);
  const first = layouts(loads, kinds, plates.map((p) => p.count)).next();
  if (first.done) {
    return { ok: false, problem: `${describeAssembly(assembly)} не собирается из блинов набора` };
  }
  return { ok: true, layout: view(loads, first.value, kinds, plates) };
}

// Чем делается упражнение (uses: barbell — штанга, pair — обе гантели, one —
// одна гантель, body — вес тела, блинов нет) и собирается ли для него такой
// вес.
export const canHold = (uses, kg) => (uses === 'body' ? kg === 0 : assemble(
  uses === 'barbell' ? { barbell: kg } : { dumbbells: uses === 'pair' ? [kg, kg] : [kg] },
).ok);

// Самый лёгкий вес: пустая штанга, гантель с парой блинов по 2,5 кг или вес
// тела без добавки.
const LIGHTEST = { barbell: BARBELL_BASE_KG, pair: 5, one: 5, body: 0 };
export const lightestKg = (uses) => LIGHTEST[uses];

// Можно ли перейти от сборки from к сборке to, только добавляя блины (ничего
// не снимая): тогда это продолжение той же сборки, а не пересборка (3.9).
// { ok: true, from, to, add } — раскладки и что добавить на одну сторону
// каждой ручки; или { ok: false }.
export function growInto(from, to, plates = PLATES) {
  const a = loadsOf(from);
  const b = loadsOf(to);
  if (typeof a === 'string' || typeof b === 'string' || a.length !== b.length
    || a.some((l, i) => l.kind !== b[i].kind)) return { ok: false };
  const kinds = kindsOf(plates);
  for (const small of layouts(a, kinds, plates.map((p) => p.count))) {
    for (const big of layouts(b, kinds, plates.map((p) => p.count))) {
      if (!big.every((way, i) => way.every((n, j) => n >= small[i][j]))) continue;
      const diff = big.map((way, i) => way.map((n, j) => n - small[i][j]));
      return {
        ok: true,
        from: view(a, small, kinds, plates),
        to: view(b, big, kinds, plates),
        add: view(b, diff, kinds, plates),
      };
    }
  }
  return { ok: false };
}

// Сколько блинов каждого вида (порядок — как в kinds) надето на одну сторону
// ручки по раскладке в виде для людей; ручки нет — пусто.
const countsOf = (handle, kinds) => kinds.map((k) => handle?.perSide.find((p) => grams(p.kg) === k.g)?.count ?? 0);

// Смена блинов между упражнениями (не пересборка, 3.2): от того, что надето
// сейчас (раскладка в виде для людей), к сборке to — меняя как можно меньше
// блинов. Ручка остаётся на своём месте: i-я гантель сборки to — это i-я
// гантель раскладки; лишняя ручка в to собирается с нуля. Гантели одного веса
// собираются одинаково, даже если так на блин-другой дольше: одна фраза «обе
// гантели…» понятнее двух разных. { ok: true, layout, changes: [{ index,
// kind, from, kg, remove, add }] } — новая раскладка и что снять и надеть на
// одну сторону каждой изменившейся ручки (from — прежний вес, null — ручка
// новая); или { ok: false, problem }.
export function changeTo(current, to, plates = PLATES) {
  const loads = loadsOf(to);
  if (typeof loads === 'string') return { ok: false, problem: loads };
  const kinds = kindsOf(plates);
  const before = loads.map((l, i) => (current[i]?.kind === l.kind ? countsOf(current[i], kinds) : kinds.map(() => 0)));
  const uneven = (layout) => layout.some((way, i) => layout.some((other, k) => loads[k].kg === loads[i].kg && other.join() !== way.join()));
  let best = null;
  for (const layout of layouts(loads, kinds, plates.map((p) => p.count))) {
    const moves = layout.reduce((s, way, i) => s + way.reduce((t, n, j) => t + Math.abs(n - before[i][j]), 0), 0);
    const cost = (uneven(layout) ? 1000 : 0) + moves;
    if (!best || cost < best.cost) best = { layout, cost };
  }
  if (!best) return { ok: false, problem: `${describeAssembly(to)} не собирается из блинов набора` };
  const diff = (sign) => best.layout.map((way, i) => way.map((n, j) => Math.max(0, sign * (n - before[i][j]))));
  const remove = view(loads, diff(-1), kinds, plates);
  const add = view(loads, diff(1), kinds, plates);
  const changes = loads
    .map((l, i) => ({
      index: i, kind: l.kind, from: current[i]?.kind === l.kind ? current[i].kg : null, kg: l.kg,
      remove: remove[i].perSide, add: add[i].perSide,
    }))
    .filter((c) => c.remove.length || c.add.length);
  return { ok: true, layout: view(loads, best.layout, kinds, plates), changes };
}

// Веса, которые бывают у ручки такого вида, легче limit, по возрастанию.
function lighterWeights(kind, limit) {
  const base = kind === 'barbell' ? BARBELL_BASE_KG : 5;
  const out = [];
  for (let kg = base; kg < limit; kg += 5) out.push(kg);
  return out;
}

// Разминочный подход первого упражнения (3.9, Р-13, Р-17): вес, ближайший к
// половине рабочего (при равенстве — тяжёлый: перед 15 кг — 10, как
// Владислав и разминается), такой, что после разминки
// блины только добавляются. assembly — рабочая сборка блока; uses и kg —
// чем и с каким весом делается упражнение. Ручки, которые упражнение не
// берёт, не меняются. { kg, assembly, from, add, to } — разминочная
// сборка, её раскладка, что добавить и что получится; или null, если легче
// собрать нечего.
export function warmupFor(assembly, uses, kg, plates = PLATES) {
  const loads = loadsOf(assembly);
  if (typeof loads === 'string') return null;
  const used = uses === 'one' ? [assembly.dumbbells.indexOf(kg)] : loads.map((_, i) => i);
  if (used.some((i) => i < 0)) return null;
  const half = kg / 2;
  const candidates = lighterWeights(loads[used[0]].kind, kg)
    .sort((x, y) => Math.abs(x - half) - Math.abs(y - half) || y - x);
  for (const w of candidates) {
    const warm = 'barbell' in assembly
      ? { barbell: w }
      : { dumbbells: assembly.dumbbells.map((d, i) => (used.includes(i) ? w : d)) };
    const g = growInto(warm, assembly, plates);
    if (g.ok) return { kg: w, assembly: warm, from: g.from, add: g.add, to: g.to };
  }
  return null;
}
