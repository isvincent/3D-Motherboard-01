/* ============================================================
   PWA：註冊 Service Worker、安裝按鈕、新版本提示
   ============================================================ */
const toastEl = document.getElementById('toast');
function note(msg, ms = 4000) {
  toastEl.textContent = msg; toastEl.classList.add('show');
  clearTimeout(note.h); note.h = setTimeout(() => toastEl.classList.remove('show'), ms);
}

// Service Worker 只能在 https 或 localhost 執行
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      // 偵測到新版本
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw && nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            note('有新版本！3 秒後自動重新整理。', 3000);
            setTimeout(() => nw.postMessage('skipWaiting'), 3000);
          } else if (nw.state === 'activated' && !navigator.serviceWorker.controller) {
            note('已可離線使用：之後沒有網路也能開啟本教材。');
          }
        });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; location.reload(); } });
    } catch (e) { console.warn('Service Worker 註冊失敗', e); }
  });
}

// 安裝按鈕（Chrome／Edge／Android）
let deferred = null;
const btn = document.getElementById('btnInstall');
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; btn.hidden = false; });
btn.addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  if (outcome === 'accepted') note('安裝完成！可以從桌面或主畫面開啟。');
  deferred = null; btn.hidden = true;
});
window.addEventListener('appinstalled', () => { btn.hidden = true; });

// iPhone／iPad Safari 沒有安裝提示，第一次造訪時說明加入主畫面的方式
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
try {
  if (isIOS && !standalone && !localStorage.getItem('mb3d.iosTip')) {
    localStorage.setItem('mb3d.iosTip', '1');
    setTimeout(() => note('想離線使用？點 Safari 的「分享」→「加入主畫面」即可安裝。', 7000), 6000);
  }
} catch { /* 忽略 */ }
