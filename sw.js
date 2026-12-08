/* ============================================================
   Service Worker：離線快取
   - 安裝時預先快取網站檔案與 Three.js（CDN）
   - 頁面（HTML）：網路優先，離線時改用快取
   - 其他資源：快取優先，背景更新
   修改網站檔案後，請把 VERSION 加 1，使用者才會收到新版本。
   ============================================================ */
const VERSION = 'mb3d-v2';
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.160.0/';
const PRECACHE = [
  './',
  './index.html',
  './css/style.css',
  './js/main.js',
  './js/voice.js',
  './js/pwa.js',
  './manifest.webmanifest',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  THREE_CDN + 'build/three.module.js',
  THREE_CDN + 'examples/jsm/controls/OrbitControls.js',
  THREE_CDN + 'examples/jsm/environments/RoomEnvironment.js',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION).then(cache => Promise.all(
      PRECACHE.map(url => cache.add(new Request(url, { mode: url.startsWith('http') ? 'cors' : 'same-origin' }))
        .catch(err => console.warn('[SW] 無法快取', url, err)))
    ))
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 頁面要求立即更新時
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !req.url.startsWith(THREE_CDN)) return;   // 其他外部資源不處理

  // HTML 頁面：網路優先
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  // 其他資源：快取優先，同時在背景更新
  event.respondWith(
    caches.match(req, { ignoreSearch: sameOrigin }).then(cached => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
