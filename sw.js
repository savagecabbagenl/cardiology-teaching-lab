// Offline support: every page is cached on first visit, pages refresh from the network when online.
const VERSION = 'ctl-v70';
const PRECACHE = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "ctl-notice.js",
  "ctl-profile.js",
  "fonts/fonts.css",
  "about/",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/apple-touch-icon.png",
  "ecg-basics/",
  "ecg-basics/ecg-engine.js",
  "ecg-basics/heart-art.js",
  "ecg-basics/exam-bank.js",
  "ecg-basics/img/cor-front.webp",
  "ecg-basics/img/cor-back.webp"
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // fonts are self-hosted; nothing third-party is cached

  {
    // Network first so updates appear straight away; cache when offline.
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match('./'))));
    return;
  }
});
