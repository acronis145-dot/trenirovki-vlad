// Отдых между подходами (конституция 3.8): сколько осталось и как показать.
// Конец отдыха — время на часах, а не счётчик: таймер верен и после того,
// как телефон погасил экран.

// Осталось секунд до конца отдыха (не меньше нуля).
export const restLeft = (endsAt, now) => Math.max(0, Math.ceil((endsAt - now) / 1000));

// «1:05»
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
