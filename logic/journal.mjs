// Перенос журнала старого приложения (claude.ai) — неприкосновенная зона
// (конституция 4.2, Р-14). Всё переносится как есть: тренировки и пропуски,
// заметки, оценки боли, подходы — и пустые веса и повторы, которых в старом
// журнале нет, без догадок. Записи, удалённые в старом приложении (список
// deleted), не переносятся. id остаются прежними: повторный перенос того же
// журнала через восстановление из копии ничего не удваивает (restore.mjs).
//
// Старый формат: { v: 1, logs: [{ id, ts, date, day, status: 'done' |
// 'skipped', rec: { зона: 0…10 } | null, note, entries: [{ ex, sets: [{ w, r
// }] }] }], deleted: [id] }.

import { emptyStore, validateStore } from './records.mjs';

// Последняя программа старого приложения — 18, с 30.11 (Р-17); всё раньше —
// прежние версии, номера старый журнал не хранит (Р-14). Своё число, не
// текущая версия: новые версии есть только в новом приложении.
export const OLD_APP = Object.freeze({ version: 18, since: '2026-11-30' });

export function fromOldJournal(old) {
  if (!old || !Array.isArray(old.logs)) throw new Error('Это не журнал старого приложения: нет списка записей');
  const deleted = new Set(old.deleted ?? []);
  const workouts = old.logs.filter((l) => !deleted.has(l.id)).map((l) => ({
    id: l.id,
    date: l.date,
    day: l.day,
    program: l.date >= OLD_APP.since ? OLD_APP.version : null,
    status: l.status,
    pain: { ...(l.rec ?? {}) },
    note: l.note ?? '',
    sets: (l.entries ?? []).flatMap((e) => e.sets.map((s) => ({
      exercise: e.ex, kg: s.w ?? null, reps: s.r ?? null, at: null,
    }))),
    finished: true,
  }));
  const store = { ...emptyStore(), workouts };
  const problems = validateStore(store);
  if (problems.length) throw new Error(`Журнал не перенесён — в нём ошибка: ${problems.join('; ')}`);
  return store;
}
