// Вход в приложение: выбор экрана по адресу (#/…), запуск.
// Экраны: start.mjs (неделя и день), workout.mjs (боль, тренировка, подход,
// итог), card.mjs (как делать), history.mjs (история), backup.mjs (копия
// записей). Записи — state.mjs.

import { keeper, state, setRerender } from './state.mjs';
import { h, topbar } from './dom.mjs';
import { startScreen } from './start.mjs';
import { painScreen, workoutScreen, setScreen, summaryScreen, keepAwake } from './workout.mjs';
import { cardScreen } from './card.mjs';
import { historyScreen } from './history.mjs';
import { backupScreen, brokenScreen } from './backup.mjs';

const app = document.getElementById('app');

// Просим браузер не стирать данные при нехватке места; ответ ни на что не
// влияет — на iPhone главная защита в установке на экран «Домой».
navigator.storage?.persist?.().catch(() => {});

// Работа без интернета: sw.js собирается при публикации (инструменты/сайт.mjs).
// Не зарегистрировался — приложение работает как обычно, только с сетью;
// записи от этого не зависят.
navigator.serviceWorker?.register('./sw.js').catch(() => {});

const notFound = () => [topbar(null, '#/'), h('h1', {}, 'Такого экрана нет'), h('a', { class: 'primary', href: '#/' }, 'На главную')];

// Не сохранилось — видно на любом экране, пока следующая запись не удастся
// (урок старого приложения: ошибка не исчезает сама).
const saveErrorBanner = () => (state.saveError ? h('p', { class: 'banner error', role: 'alert' }, state.saveError) : null);

// scroll — к началу экрана при переходе; при нажатиях внутри экрана (±,
// отмена) страница остаётся на месте.
function render(scroll = true) {
  const [, screen, arg] = (location.hash || '#/').split('/');
  const views = {
    '': () => startScreen(null),
    d: () => startScreen(/^\d{4}-\d{2}-\d{2}$/.test(arg ?? '') ? arg : null),
    pain: painScreen,
    w: () => (arg ? setScreen(arg) : workoutScreen()),
    x: () => cardScreen(arg),
    done: () => summaryScreen(arg),
    history: historyScreen,
    backup: backupScreen,
  };
  const view = keeper.ok ? (views[screen] ?? notFound) : brokenScreen;
  app.replaceChildren(...[saveErrorBanner(), view() ?? notFound()].flat(3).filter(Boolean));
  if (scroll) window.scrollTo(0, 0);
  keepAwake(keeper.ok && (screen === 'w' || screen === 'pain'));
}

setRerender(() => render(false));
addEventListener('hashchange', () => render());
// Вернулся в приложение: после полуночи — уже новый день (урок старого
// приложения); Safari мог снять запрет гаснуть экрану.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') render(false);
  else keepAwake(false);
});
render();
