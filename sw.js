// Keeps a copy of the game on the phone, so it opens without signal, and swaps
// in the new copy after an update. VERSION is stamped by tools/stamp-sw.mjs
// from the contents of FILES, so any change to a file brings a new version.

const VERSION = 'wordcatcher-85c1655b49dd';
const FILES = [
  './',
  'index.html',
  'styles.css',
  'app.js',
  'game.js',
  'birds.js',
  'flock.js',
  'seasons.js',
  'copy.js',
  'words.js',
  'clues.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('wordcatcher-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then((cache) => cache.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req))),
  );
});
