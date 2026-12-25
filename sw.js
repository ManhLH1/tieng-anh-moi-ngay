/* Service worker — cho app chạy được khi mất mạng và cài được như ứng dụng.
   Chiến lược: nạp sẵn vỏ app, ưu tiên bản trong bộ nhớ đệm, nền thì làm mới.
   KHÔNG đụng tới các lời gọi Google Apps Script — những lời gọi đó phải đi thẳng ra mạng. */

// Tăng số này mỗi khi danh sách tệp bên dưới đổi, để bản cũ bị dọn đi
var CACHE = 'hocanh-v3';

var SHELL = [
  './',
  './index.html',
  './css/style.css',
  './icon.svg',
  './manifest.webmanifest',
  './js/srs.js',
  './js/audio.js',
  './js/store.js',
  './js/sheets.js',
  './js/app.js',
  './js/data/deck-daily.js',
  './js/data/deck-work.js',
  './js/data/deck-phrasal.js',
  './js/data/deck-toeic.js',
  './js/data/deck-travel.js',
  './js/data/deck-tech.js',
  './js/data/tips.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;                       // POST lên Apps Script
  if (new URL(req.url).origin !== self.location.origin) return;  // tài nguyên ngoài

  e.respondWith(
    caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
