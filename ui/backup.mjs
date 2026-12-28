// Копия записей и экран «не могу прочитать записи» (как у Евы, Р-10).
// Восстановлением же в телефон попадает журнал старого приложения.

import { backupFile, lastBackupDate, markBackup } from '../logic/storage.mjs';
import { readBackup, mergeBackup } from '../logic/restore.mjs';
import { todayLocal } from '../logic/week.mjs';
import { readCloud } from '../logic/cloud.mjs';
import { state, keeper, phone, refresh, commit } from './state.mjs';
import { h, topbar, fmtDate } from './dom.mjs';
import { cloudSection } from './cloud.mjs';

// На iPhone — меню «Поделиться» (сохранить в «Файлы», отправить себе в
// мессенджер); где его нет — обычное скачивание. Отказ в меню (отмена) — не
// ошибка. Возвращает true, если файл отдан.
async function giveFile(name, text) {
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e.name === 'AbortError') return false;
      throw e;
    }
  }
  const url = URL.createObjectURL(file);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

// --- Восстановление из файла -------------------------------------------------
// Два шага: выбрать файл → увидеть, что добавится → подтвердить. Копия
// добавляется к записям телефона, ничего из телефона не удаляется
// (logic/restore.mjs).
let restore = null; // { name, incoming } | { error }

function pickFile() {
  const input = h('input', { type: 'file', accept: '.json,application/json,.csv,text/csv', hidden: true });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.remove();
    if (!file) return;
    try {
      restore = { name: file.name, incoming: readBackup(await file.text()) };
    } catch (e) {
      restore = { error: e.message };
    }
    refresh();
    document.querySelector('.restore, .restore-error')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  document.body.append(input);
  input.click();
}

const trainings = (s) => s.workouts.filter((w) => w.status === 'done' && w.sets.length).length;
const sets = (s) => s.workouts.reduce((n, w) => n + w.sets.length, 0);

function restoreBlock() {
  if (!restore) {
    return h('button', { class: 'secondary', type: 'button', onclick: pickFile }, 'Восстановить из файла');
  }
  if (restore.error) {
    return h('div', { class: 'card restore-error' },
      h('p', { class: 'banner error' }, restore.error),
      h('button', { class: 'link-button', type: 'button', onclick: () => { restore = null; refresh(); } }, 'Понятно'));
  }
  let r;
  try {
    r = mergeBackup(state.store, restore.incoming);
  } catch (e) {
    restore = { error: e.message };
    return restoreBlock();
  }
  const nothing = r.added.workouts + r.added.sets === 0;
  const cancel = h('button', { class: 'link-button', type: 'button', onclick: () => { restore = null; refresh(); } }, nothing ? 'Понятно' : 'Отмена');
  return h('div', { class: 'card restore' },
    h('span', { class: 'eyebrow' }, 'Файл копии'),
    h('p', {}, restore.name),
    h('p', { class: 'muted small' }, `В файле: тренировок ${trainings(restore.incoming)}, подходов ${sets(restore.incoming)}.`),
    nothing
      ? h('p', {}, 'Всё из этого файла уже есть в телефоне.')
      : h('p', {}, `Добавится: записей ${r.added.workouts}, подходов ${r.added.sets}. Из телефона ничего не удаляется.`),
    r.conflicts.length ? h('p', { class: 'muted small' }, `Записей, которые в файле и в телефоне различаются: ${r.conflicts.length} — остаются как в телефоне.`) : null,
    nothing ? null : h('button', {
      class: 'primary', type: 'button',
      onclick: () => {
        if (!commit(mergeBackup(state.store, restore.incoming).store)) return;
        restore = null;
        refresh();
      },
    }, 'Добавить в телефон'),
    cancel);
}

// Какая версия приложения работает в телефоне и скачана ли новая — чтобы
// было видно, обновился ли телефон. version.txt пишет сборка
// (инструменты/сайт.mjs) и хранит sw.js вместе с остальными файлами; без
// sw.js (первое открытие, компьютер) строки нет.
function versionLine() {
  const line = h('p', { class: 'muted small' });
  if (!navigator.serviceWorker?.controller) return line;
  (async () => {
    const res = await fetch('./version.txt');
    const version = res.ok ? (await res.text()).trim() : '';
    const reg = await navigator.serviceWorker.getRegistration();
    const next = reg?.waiting ? ' Новая версия скачана — закрой приложение полностью и открой снова.'
      : reg?.installing ? ' Скачивается новая версия…' : '';
    line.textContent = `${version ? `Версия приложения: ${version}.` : ''}${next}`.trim();
  })().catch(() => { /* строка подсказки — без неё ничего не ломается */ });
  return line;
}

export function backupScreen() {
  const { store } = state;
  const last = lastBackupDate(phone);
  const status = h('p', { class: 'muted small', role: 'status' });
  const button = h('button', {
    class: 'primary', type: 'button',
    onclick: async () => {
      const today = todayLocal();
      const { name, text } = backupFile(store, today);
      try {
        if (!(await giveFile(name, text))) return;
      } catch (e) {
        status.textContent = `Копия не сохранилась: ${e.message}`;
        return;
      }
      markBackup(phone, today);
      refresh();
    },
  }, 'Сохранить копию');
  return [
    topbar('Копия записей', '#/'),
    h('p', {}, readCloud(phone)
      ? 'Записи хранятся в этом телефоне и после каждой тренировки сами уходят в твою Google-таблицу. Копия файлом — запасной путь, например для нового телефона.'
      : 'Записи хранятся только в этом телефоне. Раз в неделю сохраняй копию: в «Файлы» или отправь себе в мессенджер — тогда ничего не потеряется, даже если с телефоном что-то случится.'),
    h('ul', { class: 'card pairs' },
      h('li', {}, h('span', {}, 'Тренировок'), h('b', {}, trainings(store))),
      h('li', {}, h('span', {}, 'Подходов'), h('b', {}, sets(store))),
      h('li', {}, h('span', {}, 'Последняя копия'), h('b', {}, last ? fmtDate(last) : 'ещё не было'))),
    status,
    cloudSection(),
    h('span', { class: 'eyebrow' }, 'Новый телефон, пропали записи или перенос журнала'),
    h('p', { class: 'muted small' }, 'Выбери файл копии — из приложения или скачанный из Google-таблицы лист «Копия». Записи из него добавятся к тем, что в телефоне.'),
    h('a', { class: 'link-button', href: '#/help/phone' }, 'Как взять файл из таблицы'),
    restoreBlock(),
    versionLine(),
    // Пока решается восстановление, вторая крупная кнопка только мешает.
    restore ? null : h('div', { class: 'action-bar' }, button),
  ];
}

// Записи не прочитались: приложение ничего не пишет, только отдаёт то, что
// лежит в памяти, — чтобы ничего не пропало.
export function brokenScreen() {
  const status = h('p', { class: 'muted small', role: 'status' });
  return [
    h('h1', {}, 'Не могу прочитать записи'),
    h('p', { class: 'banner error' }, keeper.error),
    h('p', {}, 'Записи в телефоне не стёрты и не изменены. Не удаляй приложение и не чисти данные Safari. Сохрани то, что лежит в памяти, и покажи файл Claude.'),
    status,
    keeper.raw === null ? null : h('div', { class: 'action-bar' }, h('button', {
      class: 'primary', type: 'button',
      onclick: async () => {
        try {
          await giveFile(`dnevnik-ne-prochitano-${todayLocal()}.json`, keeper.raw);
        } catch (e) {
          status.textContent = `Не получилось: ${e.message}`;
        }
      },
    }, 'Сохранить то, что в памяти')),
  ];
}
