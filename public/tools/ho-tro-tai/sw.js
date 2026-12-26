// Service worker trang tải video: mở được khi mất mạng và đủ điều kiện cài lên màn hình chính (PWA).
// Luôn lấy bản mới từ mạng trước; chỉ khi mất mạng mới dùng bản đã lưu.
const CACHE = 'ho-tro-tai-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('ho-tro-tai-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  // only what the page needs to draw itself; previews, GitHub and the contact form always go to the network
  if (req.method !== 'GET' || !['document', 'script', 'style', 'font'].includes(req.destination)) return;
  if (new URL(req.url).origin !== location.origin) return; // fonts of Google…: the CSP (connect-src) stops the worker from fetching them, the browser itself may
  const key = req.mode === 'navigate' ? new URL(req.url).pathname : req; // ?url=… from the share sheet: one cached copy of the page
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
      return res;
    }).catch(() => caches.match(key).then(r => r || Response.error()))
  );
});
