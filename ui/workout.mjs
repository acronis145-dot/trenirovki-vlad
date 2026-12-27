// Экраны тренировки: оценка боли перед началом (3.13), сборка и разминка
// (3.9), подход (вес, повторы, «Сделано»), таймер отдыха, отмена последнего
// подхода, окончание с заметкой, итог, продолжение законченной. Экраны знают
// тренировку по id: она может идти после полуночи или быть прошлой (Р-30).

import { DAYS, EXERCISES, MUSCLES, ZONES, VERSION } from '../data/program.mjs';
import { planDay, stopRule } from '../logic/plan.mjs';
import { startWorkout, recordSet, undoLastSet, finishWorkout, reopenWorkout, activeWorkout, workoutById } from '../logic/records.mjs';
import { canHold, describeAssembly, lightestKg } from '../logic/kit.mjs';
import { dayOf, todayLocal } from '../logic/week.mjs';
import { restLeft, clock, activeMinutes } from '../logic/rest.mjs';
import { state, apply, phone, refresh } from './state.mjs';
import { exercisePicture } from './card.mjs';
import { clearWatch, justPressed, manualWatch, startButton, stopButton, stoppedAt, watchFace, watchNow } from './stopwatch.mjs';
import { PICTURES } from '../data/pictures.mjs';
import { h, go, topbar, assemblyText, breakable, repsText, deloadNote, gearText, kgsText, fmtKg, fmtSets, fmtDate, parseNum, layoutText, addText, changeText, rangeText, underfootText, perSideWord, setsWord } from './dom.mjs';

const setsOf = (w, ex) => (w ? w.sets.filter((s) => s.exercise === ex) : []);

// --- Отдых -----------------------------------------------------------------
// Конец отдыха хранится отдельно от записей: это подсказка, сбой здесь
// ничего не ломает.
const REST_KEY = 'vlad-dnevnik.rest';
const loadRest = () => {
  try { return Number(phone.getItem(REST_KEY)) || 0; } catch { return 0; }
};
let restEndsAt = loadRest();
const setRest = (endsAt) => {
  restEndsAt = endsAt;
  try { phone.setItem(REST_KEY, String(endsAt)); } catch { /* подсказка не сохранилась */ }
};

function showRest(el) {
  const left = restLeft(restEndsAt, Date.now());
  el.classList.toggle('over', left === 0);
  el.querySelector('.rest-clock').textContent = left === 0 ? 'Можно' : clock(left);
  el.querySelector('.rest-label').textContent = left === 0 ? 'Отдых окончен' : 'Отдых';
}

function restStrip() {
  if (!restEndsAt) return null;
  const el = h('div', { class: 'rest', 'data-rest': '' },
    h('span', { class: 'rest-label' }),
    h('span', { class: 'rest-clock', role: 'timer' }),
    h('button', { class: 'chip', type: 'button', onclick: () => { setRest(Math.max(restEndsAt, Date.now()) + 15_000); tick(); } }, '+15 с'),
    h('button', { class: 'chip', type: 'button', onclick: () => { setRest(0); refresh(); } }, 'Скрыть'));
  showRest(el);
  return el;
}

// Раз в полсекунды обновляем только цифры таймера, не перерисовывая экран
// (иначе сбивался бы ввод с клавиатуры).
const tick = () => document.querySelectorAll('[data-rest]').forEach(showRest);
setInterval(tick, 500);

// Экран не гаснет, пока идёт тренировка (если телефон это умеет).
let wakeLock = null;
export async function keepAwake(on) {
  try {
    if (on && !wakeLock && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock?.request('screen');
      wakeLock?.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null;
  }
}

const setTimes = (w) => w.sets.map((s) => Date.parse(s.at)).filter(Number.isFinite);
function elapsedText(w) {
  const t = setTimes(w);
  return t.length ? `${activeMinutes([...t, Date.now()])} мин` : null;
}

// Число крупно с кнопками «−» и «+»; ввод с клавиатуры тоже работает.
function stepper(label, unit, value, { step, min, max = Infinity, decimal, onchange }) {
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

// --- Оценка боли перед тренировкой (3.13) -----------------------------------
const PAIN_WORDS = ['не болит', 'чуть-чуть', 'чуть-чуть', 'слегка', 'слегка', 'заметно', 'заметно', 'сильно', 'сильно', 'очень сильно', 'очень сильно'];
const dayZones = (key) => Object.keys(ZONES)
  .filter((z) => DAYS[key].blocks.some((b) => b.items.some((i) => EXERCISES[i.ex].zones.includes(z))));
let painDraft = null;

// day — день программы, который начинают: сегодняшний или прошлый.
export function painScreen(day) {
  const date = day ?? todayLocal();
  const key = dayOf(date);
  const d = DAYS[key];
  if (d.rest) return [topbar(null, '#/'), h('h1', {}, `${d.name} — отдых`), h('p', { class: 'muted' }, d.note)];
  const open = activeWorkout(state.store, date);
  if (open) return workoutScreen(open.id);
  const zones = dayZones(key);
  if (painDraft?.date !== date) painDraft = { date, values: Object.fromEntries(zones.map((z) => [z, 0])) };
  const set = (z) => (v, rerender) => {
    if (v === null || !Number.isInteger(v) || v < 0 || v > 10) return;
    painDraft.values[z] = v;
    if (rerender) refresh();
  };
  return [
    topbar(null, `#/d/${date}`),
    h('h1', {}, `${d.name}: ${d.title.toLowerCase()}`),
    h('p', {}, 'Как болят мышцы после прошлых тренировок?'),
    h('p', { class: 'banner' }, 'Это шкала боли, а не готовности: 0 — не болит, 10 — болит очень сильно.'),
    zones.map((z) => h('div', { class: 'card pain-row' },
      h('span', { class: 'eyebrow' }, ZONES[z]),
      stepper(ZONES[z], PAIN_WORDS[painDraft.values[z]], painDraft.values[z], { step: 1, min: 0, max: 10, decimal: false, onchange: set(z) }))),
    h('div', { class: 'action-bar' }, h('button', {
      class: 'primary', type: 'button',
      onclick: () => {
        const id = `${date}-${Date.now().toString(36)}`;
        const pain = { ...painDraft.values };
        if (apply((s) => startWorkout(s, { id, date, day: key, program: VERSION, pain }))) {
          painDraft = null;
          setRest(0);
          go(`#/w/${id}`);
        }
      },
    }, 'Начать тренировку')),
  ];
}

// --- Экран: тренировка -----------------------------------------------------
const notStarted = () => [topbar(null, '#/'), h('h1', {}, 'Тренировка не начата'), h('a', { class: 'primary', href: '#/' }, 'На главную')];

function exerciseRow(it, w) {
  const today = setsOf(w, it.ex);
  const done = today.length;
  const complete = done >= it.sets;
  const note = done ? `${complete ? '✓ ' : ''}сделано ${done} из ${it.sets}` : (it.pain ?? it.advice).text;
  const pic = PICTURES[it.ex];
  return h('a', { class: `exercise${complete ? ' complete' : done ? ' started' : ''}`, href: `#/w/${w.id}/${it.ex}` },
    pic ? h('img', { class: 'thumb', src: pic.files[1], alt: '', loading: 'lazy', decoding: 'async' }) : null,
    h('span', { class: 'name' }, breakable(EXERCISES[it.ex].name)),
    h('span', { class: 'dose' }, h('span', {}, gearText(it)), it.uses === 'body'
      ? [h('b', {}, it.range.map((r) => repsText(it.ex, r)).join('–')), h('span', {}, `${it.sets} ${setsWord(it.sets)}`)]
      : [h('b', {}, kgsText(done ? [today.at(-1).kg] : it.kgs)), h('span', {}, rangeText(it))]),
    h('span', { class: 'status' }, note));
}

// Блок: что собрать (и разминка в первом, пока первое упражнение не начато),
// потом упражнения этого блока; перед упражнением с другим весом — какие
// блины сменить (пока оно не начато), а если новый вес только на первых
// подходах — какие сменить после них (3.10). Пересборка — только переход
// между штангой и гантелями; между гантелями — смена блинов (3.2).
const JOINTS = 'Разминка: 5 минут — суставы и лёгкие движения.';
// prev — последний блок с весом перед этим.
function blockCard(b, i, w, prev) {
  const first = b.items[0];
  const warm = i === 0 && setsOf(w, first.ex).length === 0;
  let kit;
  if (b.problem) kit = h('p', { class: 'banner' }, b.problem);
  else if (!b.assembly) kit = h('b', {}, assemblyText(null));
  else if (warm && b.warmup) {
    kit = [
      h('b', {}, `Сначала ${describeAssembly(b.warmup.assembly)}`),
      h('p', { class: 'muted small' }, layoutText(b.warmup.from)),
      h('p', { class: 'warm' }, `${JOINTS} Потом 10 лёгких повторов: «${EXERCISES[first.ex].name}». Потом ${addText(b.warmup.add)} — получится ${describeAssembly(b.assembly)}.`),
    ];
  } else {
    kit = [h('b', {}, assemblyText(b.assembly)), h('p', { class: 'muted small' }, b.ready ? 'уже собрано' : layoutText(b.warmup?.to ?? b.layout)),
      b.underfoot ? h('p', { class: 'warm' }, `Вторую гантель разбери. ${underfootText(b.underfoot)}.`) : null,
      warm ? h('p', { class: 'warm' }, JOINTS) : null];
  }
  const kindOf = (blk) => (blk.assembly && 'barbell' in blk.assembly ? 'barbell' : 'dumbbells');
  const label = !b.assembly ? 'Без веса' : !prev ? 'Собери' : kindOf(b) !== kindOf(prev) ? 'Пересборка' : b.ready && !b.underfoot ? 'Возьми' : 'Смени блины';
  return h('section', { class: 'card kit' },
    h('span', { class: 'eyebrow' }, label),
    kit,
    h('ul', { class: 'exercise-list' }, b.items.map((it) => {
      const n = setsOf(w, it.ex).length;
      const swap = n === 0 ? it.change : n === it.split?.after ? it.split.change : null;
      return h('li', {}, swap ? h('p', { class: 'swap' }, `Смени блины: ${changeText(swap)}`) : null, exerciseRow(it, w));
    })));
}

// --- Продолжить законченную ------------------------------------------------
// Подходы, записанные до «Закончить», уже ушли в таблицу, а она ничего не
// убирает: отменить можно только записанные после продолжения. Сколько их
// было — хранится отдельно от записей: { id тренировки: число подходов }.
const REOPENED_KEY = 'vlad-dnevnik.reopened';
function keptSets() {
  try { return JSON.parse(phone.getItem(REOPENED_KEY)) ?? {}; } catch { return {}; }
}
export function reopenButton(w) {
  return h('button', {
    class: 'secondary', type: 'button',
    onclick: () => {
      try { phone.setItem(REOPENED_KEY, JSON.stringify({ ...keptSets(), [w.id]: w.sets.length })); } catch { /* сохранится ли сама запись, скажет apply */ }
      if (apply((s) => reopenWorkout(s, w.id))) { setRest(0); go(`#/w/${w.id}`); }
    },
  }, 'Продолжить тренировку');
}

// Последний записанный подход идущей тренировки и его отмена.
function undoLine(w) {
  const last = w.sets.at(-1);
  if (!last || w.sets.length <= (keptSets()[w.id] ?? 0)) return null;
  return h('div', { class: 'undo' },
    h('span', {}, h('span', { class: 'muted' }, 'Записано: '), `${EXERCISES[last.exercise].name}, ${fmtSets([last])}`),
    h('button', {
      class: 'link-button', type: 'button',
      onclick: () => { if (apply((s) => undoLastSet(s, w.id))) { setRest(0); refresh(); } },
    }, 'Отменить'));
}

// Закончить — в два нажатия. Пустую тоже можно: сама она не закроется, а день
// с пустой законченной можно начать заново.
let noteDraft = { id: null, text: '' };
function finishSection(w) {
  if (noteDraft.id !== w.id) noteDraft = { id: w.id, text: w.note };
  let armed = false;
  const btn = h('button', {
    class: 'secondary', type: 'button',
    onclick: () => {
      if (!armed) { armed = true; btn.textContent = 'Точно? Нажми ещё раз'; return; }
      if (apply((s) => finishWorkout(s, w.id, noteDraft.text.trim()))) { setRest(0); go(`#/done/${w.id}`); }
    },
  }, 'Закончить тренировку');
  return h('section', { class: 'card' },
    undoLine(w),
    h('label', { class: 'eyebrow', for: 'note' }, 'Заметка — что тяжело, что болит'),
    h('textarea', { id: 'note', oninput: (ev) => { noteDraft.text = ev.target.value; } }, noteDraft.text),
    btn);
}

export function workoutScreen(id) {
  const w = workoutById(state.store, id);
  if (!w) return notStarted();
  if (w.finished) return summaryScreen(id);
  const plan = planDay(state.store, w.day, { date: w.date, pain: w.pain, except: w.id });
  return [
    topbar(null, '#/', elapsedText(w)),
    h('h1', {}, plan.title),
    w.date !== todayLocal() ? h('p', { class: 'muted' }, `День программы: ${fmtDate(w.date).toLowerCase()}`) : null,
    deloadNote(plan),
    restStrip(),
    plan.blocks.map((b, i) => blockCard(b, i, w, plan.blocks.slice(0, i).findLast((x) => x.assembly))),
    finishSection(w),
  ];
}

// --- Экран: подход ---------------------------------------------------------
// Черновик значений: живёт, пока не нажато «Сделано» или не открыт другой
// подход.
let draft = null;
const UNIT = { barbell: 'кг — вся штанга', pair: 'кг — каждая из двух гантелей', one: 'кг — нужна одна гантель' };

// Подход на время идёт: только секундомер, правило остановки и «Стоп».
const holdScreen = (w, it, n, key, goal) => [
  topbar(null, `#/w/${w.id}`, elapsedText(w)),
  h('h1', {}, EXERCISES[it.ex].name),
  h('p', { class: 'muted' }, `Подход ${n + 1}${n < it.sets ? ` из ${it.sets}` : ''}`),
  watchFace(key, goal, it.range[1]),
  h('p', { class: 'small' }, stopRule(it.ex, n === it.sets - 1)),
  h('div', { class: 'action-bar' }, stopButton(key)),
];
const validSet = (it, d) => d.kg !== null && canHold(it.uses, d.kg) && Number.isInteger(d.reps) && d.reps >= 1;

export function setScreen(id, exId) {
  const w = workoutById(state.store, id);
  if (!w) return notStarted();
  if (w.finished) return summaryScreen(id);
  const list = `#/w/${id}`;
  const it = planDay(state.store, w.day, { date: w.date, pain: w.pain, except: w.id }).blocks.flatMap((b) => b.items).find((x) => x.ex === exId);
  if (!it) return null;
  const done = setsOf(w, exId);
  const n = done.length;
  const key = `${w.id}:${exId}:${n}`;
  const complete = n >= it.sets;
  // Упражнение на время: пока секундомер не остановлен, записывать нечего.
  const { timed } = EXERCISES[exId];
  const goal = it.reps[n] ?? it.reps.at(-1);
  const watch = timed ? watchNow(key) : null;
  if (watch?.phase === 'ready' || watch?.phase === 'run') return holdScreen(w, it, n, key, goal);
  const waiting = watch?.phase === 'idle';
  const measured = watch?.phase === 'stopped';
  // Как прошлый подход сегодня; в первом и там, где по плану меняется вес
  // (новый вес — только на первых подходах, 3.10), — вес и повторы из плана.
  const prev = done.at(-1);
  const fresh = !prev || (n < it.sets && it.kgs[n] !== it.kgs[n - 1]);
  const draftKey = measured ? `${key}:${stoppedAt(key)}` : key;
  if (draft?.key !== draftKey) {
    draft = { key: draftKey, ...(fresh ? { kg: it.kgs[n], reps: it.reps[n] } : { kg: prev.kg, reps: prev.reps }), ...(measured ? { reps: watch.seconds } : {}) };
  }
  const splitNow = it.split && n === it.split.after;
  const warning = h('p', { class: 'banner', hidden: draft.kg === null || canHold(it.uses, draft.kg) }, 'Такой вес из набора не собрать');

  const doneButton = h('button', {
    class: complete ? 'secondary' : 'primary', type: 'button', disabled: !validSet(it, draft),
    onclick: () => {
      if (timed && justPressed(stoppedAt(key))) return;
      const set = { exercise: exId, kg: draft.kg, reps: draft.reps, at: new Date().toISOString() };
      if (!apply((s) => recordSet(s, w.id, set))) return;
      // После секундомера отдых идёт со «Стоп», а не с записи.
      setRest((stoppedAt(key) ?? Date.now()) + it.rest * 1000);
      if (timed) clearWatch();
      if (n + 1 >= it.sets) go(list);
      else refresh();
    },
  }, complete ? 'Записать ещё подход' : 'Сделано');

  const update = (field) => (value, rerender) => {
    draft[field] = value;
    if (rerender) refresh();
    else {
      doneButton.disabled = !validSet(it, draft);
      warning.hidden = field !== 'kg' || value === null || canHold(it.uses, value);
    }
  };

  return [
    topbar(null, list, elapsedText(w)),
    h('h1', {}, EXERCISES[exId].name),
    exercisePicture(exId, { compact: true, href: `#/x/${exId}` }),
    h('p', { class: 'muted' }, complete
      ? (it.sets === 1 ? 'Подход по программе сделан' : `Все ${it.sets} ${setsWord(it.sets)} по программе сделаны`)
      : `${measured ? `Получилось ${repsText(exId, watch.seconds)}` : `Подход ${n + 1} из ${it.sets}`} · цель ${timed ? repsText(exId, goal) : `${it.ranges[n][0]}–${it.ranges[n][1]} повторов${perSideWord(it)}`}`),
    it.change && n === 0 ? h('p', { class: 'advice swap' }, `Сначала смени блины: ${changeText(it.change)}`) : null,
    // Где по плану меняется вес, совет заменён тем, что сделать сейчас: так
    // вес и повторы остаются на экране без прокрутки.
    splitNow ? h('p', { class: 'advice swap' }, it.split.change
      ? `Теперь смени блины: ${changeText(it.split.change)}`
      : `Дальше — гантель ${fmtKg(it.split.kg)}: она уже собрана`) : null,
    it.pain ? h('p', { class: `advice ${it.pain.kind}` }, it.pain.text) : null,
    it.tempo ? h('p', { class: 'tempo' }, it.tempo) : null,
    splitNow ? null : h('p', { class: `advice ${it.advice.kind}` }, it.advice.text),
    waiting ? null : h('div', { class: 'card steppers' },
      it.uses === 'body' ? null : stepper('Вес', UNIT[it.uses], draft.kg,
        { step: 5, min: lightestKg(it.uses), decimal: true, onchange: update('kg') }),
      timed
        ? stepper('Время', 'секунд — можно поправить', draft.reps, { step: 5, min: 1, decimal: false, onchange: update('reps') })
        : stepper('Повторы', `повторов${perSideWord(it)}`, draft.reps, { step: 1, min: 1, decimal: false, onchange: update('reps') }),
      warning),
    complete || measured ? null : h('p', { class: 'small' }, stopRule(exId, n === it.sets - 1)),
    h('p', { class: 'muted small' }, it.last ? `Прошлый раз, ${fmtDate(it.last.date).toLowerCase()}: ${fmtSets(it.last.sets)}` : 'В этой программе ещё не делал'),
    n ? h('p', { class: 'small' }, `Сегодня: ${fmtSets(done)}`) : null,
    h('a', { class: 'link-button', href: `#/x/${exId}` }, 'Как делать'),
    waiting ? h('button', { class: 'link-button', type: 'button', onclick: () => { manualWatch(key, goal); refresh(); } }, 'Ввести время без секундомера') : null,
    // Не в нижней панели: там второе нажатие на «Стоп» стёрло бы время.
    measured ? startButton(key, 'Заново', 'link-button') : null,
    // Таймер — в нижней панели: в середине экрана он уходил под неё, за край.
    h('div', { class: 'action-bar' },
      restStrip(),
      undoLine(w),
      complete ? h('a', { class: 'primary', href: list }, 'К списку упражнений') : null,
      waiting ? null : doneButton,
      waiting ? startButton(key, complete ? 'Ещё подход' : 'Старт', complete ? 'secondary' : 'primary') : null),
  ];
}

// --- Итог ------------------------------------------------------------------
export function summaryScreen(id) {
  const w = workoutById(state.store, id);
  if (!w) return null;
  const order = [...new Set(w.sets.map((s) => s.exercise))];
  return [
    topbar(null, '#/'),
    h('h1', {}, 'Тренировка записана'),
    h('p', { class: 'muted' }, fmtDate(w.date)),
    h('div', { class: 'stats' },
      h('div', { class: 'stat' }, h('b', {}, w.sets.length), h('span', { class: 'muted small' }, setsWord(w.sets.length))),
      h('div', { class: 'stat' }, h('b', {}, order.length), h('span', { class: 'muted small' }, 'упражнений')),
      h('div', { class: 'stat' }, h('b', {}, activeMinutes(setTimes(w))), h('span', { class: 'muted small' }, 'минут'))),
    h('ul', { class: 'card sets-list' }, order.map((ex) => h('li', {},
      h('span', {}, EXERCISES[ex].name), h('span', {}, fmtSets(w.sets.filter((s) => s.exercise === ex)))))),
    w.note ? h('p', { class: 'muted' }, `«${w.note}»`) : null,
    h('p', { class: 'muted small' }, `Главное сегодня: ${[...new Set(order.map((ex) => MUSCLES[EXERCISES[ex].main].toLowerCase()))].join(', ')}.`),
    h('div', { class: 'action-bar' }, reopenButton(w), h('a', { class: 'primary', href: '#/' }, 'На главную')),
  ];
}
