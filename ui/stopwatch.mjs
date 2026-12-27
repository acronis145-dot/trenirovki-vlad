// Секундомер на экране подхода (Р-31): «Старт» → пять секунд лечь → время
// вперёд → «Стоп». Телефон лежит на полу перед глазами, поэтому во время
// подхода на экране только цифры, цель и одна большая кнопка.

import { clock } from '../logic/rest.mjs';
import { READY_S, startWatch, stopWatch, watchAt } from '../logic/watch.mjs';
import { phone, refresh } from './state.mjs';
import { h } from './dom.mjs';

// Идущий секундомер хранится отдельно от записей, как и отдых: сбой здесь
// записям не вредит.
const WATCH_KEY = 'vlad-dnevnik.watch';
const load = () => {
  try { return JSON.parse(phone.getItem(WATCH_KEY)); } catch { return null; }
};
let watch = load();
function keep(next) {
  watch = next;
  try { phone.setItem(WATCH_KEY, JSON.stringify(next)); } catch { /* без сохранения идёт, пока приложение открыто */ }
}

export const watchNow = (key) => watchAt(watch, key, Date.now());
export const clearWatch = () => keep(null);
// Время без секундомера: как будто он остановлен сейчас на seconds.
export const manualWatch = (key, seconds) => keep({ key, at: Date.now() - seconds * 1000, end: Date.now() });
// Когда нажали «Стоп»: отдых идёт с этого момента, а не с «Сделано».
export const stoppedAt = (key) => (watch?.key === key ? watch.end : null);

// Усталая рука жмёт дважды, а на месте «Старт» и «Стоп» сразу появляется
// другая кнопка: второе нажатие вдогонку не считается.
export const justPressed = (at) => at !== null && Date.now() - at < 700;

// --- Звук ------------------------------------------------------------------
// Лёжа в планке на экран не посмотреть: начало счёта — один сигнал, цель —
// два. Звук можно включить только нажатием, поэтому он готовится на «Старт».
// Музыку не прерывает; в беззвучном режиме телефона его не слышно.
let audio = null;
function wakeSound() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    audio ??= new AudioContext();
    audio.resume();
  } catch {
    audio = null;
  }
}
function beep(times) {
  if (audio?.state !== 'running') return;
  for (let i = 0; i < times; i++) {
    const t = audio.currentTime + i * 0.28;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.frequency.value = 880;
    volume.gain.setValueAtTime(0.0001, t);
    volume.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    tone.connect(volume).connect(audio.destination);
    tone.start(t);
    tone.stop(t + 0.22);
  }
}

// --- Экран -----------------------------------------------------------------
export function startButton(key, text, kind) {
  return h('button', {
    class: kind, type: 'button',
    onclick: () => { wakeSound(); keep(startWatch(key, Date.now())); refresh(); },
  }, text);
}

// goal — цель этого подхода, most — верхняя граница программы, секунды.
export function watchFace(key, goal, most) {
  const el = h('section', { class: 'watch', 'data-watch': '' },
    h('p', { class: 'watch-label' }),
    h('p', { class: 'watch-clock', role: 'timer' }),
    h('div', { class: 'watch-bar' }, h('i')),
    h('p', { class: 'watch-goal muted' }, `Цель — ${clock(goal)}`));
  Object.assign(el, { watchKey: key, goal, most, before: null });
  show(el);
  return el;
}

export function stopButton(key) {
  return h('button', {
    class: 'primary watch-stop', type: 'button', 'data-watch-stop': '',
    onclick: () => {
      if (justPressed(watch.at - READY_S * 1000)) return;
      keep(stopWatch(watch, Date.now()));
      refresh();
    },
  }, watchNow(key).phase === 'ready' ? 'Отмена' : 'Стоп');
}

function label({ phase, seconds }, { goal, most }) {
  if (phase === 'ready') return 'Встань в планку';
  if (seconds >= most) return 'Верхняя граница — можно заканчивать';
  return seconds >= goal ? 'Цель есть — держи, пока тело ровное' : 'Держи';
}

function show(el) {
  const now = watchNow(el.watchKey);
  const { phase, seconds } = now;
  // Забытый секундомер: экран возвращается к «Старт».
  if (phase === 'idle' || phase === 'stopped') { if (el.isConnected) refresh(); return; }
  const reached = phase === 'run' && seconds >= el.goal;
  el.classList.toggle('ready', phase === 'ready');
  el.classList.toggle('reached', reached);
  el.querySelector('.watch-label').textContent = label(now, el);
  el.querySelector('.watch-clock').textContent = phase === 'ready' ? seconds : clock(seconds);
  el.querySelector('.watch-bar i').style.width = `${phase === 'ready' ? 0 : Math.min(100, (seconds / el.goal) * 100)}%`;
  if (el.before?.phase === 'ready' && phase === 'run') {
    beep(1);
    document.querySelectorAll('[data-watch-stop]').forEach((b) => { b.textContent = 'Стоп'; });
  }
  if (el.before?.phase === 'run' && el.before.seconds < el.goal && reached) beep(2);
  el.before = now;
}

// Чаще, чем раз в секунду, — чтобы цифры не перескакивали; экран не
// перерисовывается, меняются только они.
setInterval(() => document.querySelectorAll('[data-watch]').forEach(show), 200);
