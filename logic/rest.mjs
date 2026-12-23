// Отдых между подходами (конституция 3.8): сколько осталось и как показать.
// Конец отдыха — время на часах, а не счётчик: таймер верен и после того,
// как телефон погасил экран.

// Осталось секунд до конца отдыха (не меньше нуля).
export const restLeft = (endsAt, now) => Math.max(0, Math.ceil((endsAt - now) / 1000));

// Сколько минут шла тренировка по временам записи подходов (мс). Перерыв
// длиннее часа не в счёт: тренировку могли продолжить на другой день.
const PAUSE_MS = 3_600_000;
export function activeMinutes(times) {
  const t = [...times].sort((a, b) => a - b);
  const ms = t.reduce((sum, x, i) => (i > 0 && x - t[i - 1] <= PAUSE_MS ? sum + x - t[i - 1] : sum), 0);
  return Math.round(ms / 60_000);
}

// «1:05»
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
