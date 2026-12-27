// Секундомер упражнений на время (планка, Р-31). Как и отдых (rest.mjs),
// считает по часам, а не тиканьем: время верно и после того, как приложение
// свернули или перезагрузили. Секундомер — { key — какой подход идёт, at —
// когда пошло время, end — когда остановлен или null }.

// Столько секунд между «Старт» и началом счёта: лечь и встать в планку.
export const READY_S = 5;
// Идёт дольше — про него забыли: такого подхода не бывает.
const FORGOTTEN_S = 600;

export const startWatch = (key, now) => ({ key, at: now + READY_S * 1000, end: null });

// Остановить: не прошло и секунды — секундомера нет, подхода не было.
export const stopWatch = (watch, now) => (now < watch.at + 1000 ? null : { ...watch, end: now });

// Что показывать для подхода key: { phase, seconds }. phase: idle — не
// запущен (или запущен для другого подхода); ready — seconds до начала счёта;
// run — seconds идут; stopped — seconds получилось.
export function watchAt(watch, key, now) {
  const idle = { phase: 'idle', seconds: 0 };
  if (watch?.key !== key) return idle;
  if (watch.end !== null) return { phase: 'stopped', seconds: Math.floor((watch.end - watch.at) / 1000) };
  if (now < watch.at) return { phase: 'ready', seconds: Math.ceil((watch.at - now) / 1000) };
  const seconds = Math.floor((now - watch.at) / 1000);
  return seconds > FORGOTTEN_S ? idle : { phase: 'run', seconds };
}
