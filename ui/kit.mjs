// Экран «Мои блины» (2.2): что в наборе, самое тяжёлое, что из него соберётся,
// и новые блины. Записи тренировок здесь не меняются.

import { OWN_PLATES, kgText, useKit } from '../logic/kit.mjs';
import { PLATE_LIMITS, TYPICAL_MM, addPlates, clearMax, heaviest, isOwnKind, lowerMax, plateProblem, readKit, removePlates, writeKit } from '../logic/plates.mjs';
import { phone, refresh } from './state.mjs';
import { h, topbar, fmtKg, stepper } from './dom.mjs';

// Расчёт весов — из блинов, вписанных в этом телефоне.
export function loadKit() {
  const { extra, max } = readKit(phone);
  useKit(extra, max);
}

let problem = null; // текст последнего сбоя — виден, пока следующее нажатие не удастся
function change(fn) {
  try {
    writeKit(phone, fn(readKit(phone)));
    problem = null;
  } catch (e) {
    problem = e.message;
  }
  loadKit();
  refresh();
  return problem === null;
}

const newDraft = () => ({ kg: 15, count: 2, mm: TYPICAL_MM[15] });
let draft = newDraft();
let removing = null; // вес блинов, которые просят убрать: второе нажатие — подтверждение

const plateRow = (p) => h('li', {},
  h('span', {}, `${fmtKg(p.kg)}${isOwnKind(p.kg) ? ', ещё' : ''}`),
  h('b', {}, `${p.count} шт.${isOwnKind(p.kg) ? '' : ` по ${p.mm} мм`}`),
  h('button', {
    class: 'link-button', type: 'button',
    onclick: () => {
      if (removing !== p.kg) { removing = p.kg; refresh(); return; }
      removing = null;
      change((v) => removePlates(v, p.kg));
    },
  }, removing === p.kg ? 'Точно убрать? Нажми ещё раз' : 'Убрать'));

function heaviestCard(max) {
  const top = heaviest();
  const row = (name, text, kind) => [
    h('ul', { class: 'pairs' }, h('li', {}, h('span', {}, name), h('b', {}, text))),
    h('div', { class: 'links' },
      h('button', { class: 'link-button', type: 'button', onclick: () => change((v) => lowerMax(v, kind)) }, 'Гайка не закрывается'),
      max[kind] ? h('button', { class: 'link-button', type: 'button', onclick: () => change((v) => clearMax(v, kind)) }, 'Снова считать по толщине') : null),
  ];
  return h('section', { class: 'card' },
    h('span', { class: 'eyebrow' }, 'Самое тяжёлое, что соберётся'),
    row('Гантель', top.one === top.pair ? `${fmtKg(top.one)}, две — тоже` : `${fmtKg(top.one)}, две — по ${kgText(top.pair)}`, 'dumbbell'),
    row('Штанга', fmtKg(top.barbell), 'barbell'),
    h('p', { class: 'muted small' }, 'Это расчёт по толщине блинов. Собрал самое тяжёлое, а гайка не закручивается до конца — не поднимай, нажми «Гайка не закрывается»: такой вес больше не предложу.'));
}

function addCard() {
  const button = h('button', {
    class: 'primary', type: 'button', disabled: plateProblem(draft) !== null,
    onclick: () => { if (change((v) => addPlates(v, draft))) { draft = newDraft(); refresh(); } },
  }, 'Добавить блины');
  const hint = h('p', { class: 'banner', hidden: plateProblem(draft) === null }, plateProblem(draft) ?? '');
  const update = (field) => (value, rerender) => {
    draft[field] = value;
    // У другого веса — своя толщина: неизвестную надо измерить.
    if (field === 'kg') draft.mm = TYPICAL_MM[value] ?? null;
    if (rerender) { refresh(); return; }
    // Вес набирают с клавиатуры — перерисовка сбила бы ввод.
    if (field === 'kg') {
      thickness.hidden = isOwnKind(value);
      thickness.querySelector('input').value = draft.mm ?? '';
    }
    button.disabled = plateProblem(draft) !== null;
    hint.hidden = plateProblem(draft) === null;
    hint.textContent = plateProblem(draft) ?? '';
  };
  const field = (name, unit, key, decimal) => stepper(name, unit, draft[key], { ...PLATE_LIMITS[key], decimal, onchange: update(key) });
  const thickness = h('div', { class: 'steppers', hidden: isOwnKind(draft.kg) },
    field('Толщина', 'мм — один блин', 'mm', false),
    h('p', { class: 'muted small' }, 'Толщину проверь линейкой, по самому толстому месту: от неё зависит, закроется ли гайка.'));
  return h('section', { class: 'card steppers' },
    h('span', { class: 'eyebrow' }, 'Появились новые'),
    field('Вес', 'кг — один блин', 'kg', true),
    field('Сколько', 'штук', 'count', false),
    thickness,
    hint,
    button);
}

export function kitScreen() {
  const { extra, max } = readKit(phone);
  return [
    topbar('Мои блины', '#/'),
    problem ? h('p', { class: 'banner error', role: 'alert' }, problem) : null,
    h('section', { class: 'card' },
      h('span', { class: 'eyebrow' }, 'В наборе'),
      h('ul', { class: 'pairs' },
        OWN_PLATES.map((p) => h('li', {}, h('span', {}, fmtKg(p.kg)), h('b', {}, `${p.count} шт.`))),
        extra.map(plateRow))),
    heaviestCard(max),
    addCard(),
    h('p', { class: 'muted small' }, 'Больше делать ничего не нужно: новый вес приложение предложит само, когда в упражнении дойдёшь до верхней границы повторов. На новом телефоне блины надо вписать заново — в копию записей они не входят.'),
  ];
}
