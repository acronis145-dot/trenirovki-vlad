// Собрано инструменты/сайт.mjs — вручную не править.
const CACHE = 'dnevnik-ba8a180333bc';
const FILES = [
  "./",
  "version.txt",
  "data/pictures.mjs",
  "data/program.mjs",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "images/bb_curl-1.svg",
  "images/bb_curl-2.svg",
  "images/calf_floor-1.svg",
  "images/calf_floor-2.svg",
  "images/calf_pair-1.svg",
  "images/calf_pair-2.svg",
  "images/conc_curl-1.svg",
  "images/conc_curl-2.svg",
  "images/couch_press-1.webp",
  "images/couch_press-2.webp",
  "images/db_bent_row-1.svg",
  "images/db_bent_row-2.svg",
  "images/db_curl-1.png",
  "images/db_curl-2.png",
  "images/db_squat-1.svg",
  "images/db_squat-2.svg",
  "images/lat_raise-1.svg",
  "images/lat_raise-2.svg",
  "images/lunge-1.png",
  "images/lunge-2.png",
  "images/oh_ext-1.png",
  "images/oh_ext-2.png",
  "images/plank-1.svg",
  "images/plank-2.svg",
  "images/pushup-1.svg",
  "images/pushup-2.svg",
  "images/rdl-1.svg",
  "images/rdl-2.svg",
  "images/rear_fly-1.svg",
  "images/rear_fly-2.svg",
  "index.html",
  "logic/cloud.mjs",
  "logic/journal.mjs",
  "logic/kit.mjs",
  "logic/plan.mjs",
  "logic/plates.mjs",
  "logic/records.mjs",
  "logic/rest.mjs",
  "logic/restore.mjs",
  "logic/storage.mjs",
  "logic/watch.mjs",
  "logic/week.mjs",
  "manifest.webmanifest",
  "styles.css",
  "ui/backup.mjs",
  "ui/card.mjs",
  "ui/cloud.mjs",
  "ui/dom.mjs",
  "ui/help.mjs",
  "ui/history.mjs",
  "ui/kit.mjs",
  "ui/main.mjs",
  "ui/start.mjs",
  "ui/state.mjs",
  "ui/stopwatch.mjs",
  "ui/workout.mjs"
];

// Метка версии в адресе и cache: 'reload' — каждый файл прямо с сайта, а не
// из кэша браузера или GitHub, где он мог остаться от прошлой версии.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(`${f}?v=ba8a180333bc`, { cache: 'reload' })))));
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
