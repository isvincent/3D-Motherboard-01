/* ============================================================
   Service Worker：離線快取
   - 安裝時預先快取網站檔案與 Three.js（CDN）
   - 網站自己的檔案（HTML／CSS／JS／圖示）：網路優先，離線時改用快取
   - Three.js（固定版本的 CDN 檔案）：快取優先
   修改網站檔案後，建議把 VERSION 加 1，讓舊快取被清除。
   ============================================================ */
const VERSION = 'mb3d-v3';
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

  // 網站自己的檔案：網路優先（修改後立即生效），離線時改用快取
  if (sameOrigin) {
    event.respondWith(
      fetch(req)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // Three.js（固定版本的 CDN 檔案）：快取優先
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
