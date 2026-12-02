// Собрано инструменты/сайт.mjs — вручную не править.
const CACHE = 'dnevnik-bcd617da49ae';
const FILES = [
  "./",
  "data/program.mjs",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "logic/journal.mjs",
  "logic/kit.mjs",
  "logic/plan.mjs",
  "logic/records.mjs",
  "logic/rest.mjs",
  "logic/restore.mjs",
  "logic/storage.mjs",
  "logic/week.mjs",
  "manifest.webmanifest",
  "styles.css",
  "ui/backup.mjs",
  "ui/card.mjs",
  "ui/dom.mjs",
  "ui/history.mjs",
  "ui/main.mjs",
  "ui/start.mjs",
  "ui/state.mjs",
  "ui/workout.mjs"
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dnevnik-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Свои файлы — из памяти этой версии; чужие адреса — как обычно.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(e.request, { ignoreSearch: true }))
    .then((hit) => hit ?? fetch(e.request)));
});
