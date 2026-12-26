// Service worker trang Đọc văn bản: mở được khi mất mạng. Luôn lấy bản mới từ mạng trước; chỉ khi mất mạng mới dùng bản đã lưu.
// Giọng đọc (mỗi bộ 63–77 MB) không nằm ở đây: giong-doc.worker.js tự lưu vào kho 'giong-doc'.
const CACHE = 'doc-van-ban-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('doc-van-ban-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// lần mở đầu tiên trang tải xong trước khi có service worker: trang gửi địa chỉ những tệp nó đã dùng để lưu
self.addEventListener('message', (e) => e.waitUntil(caches.open(CACHE).then(c => Promise.all(e.data.map(u => c.add(u).catch(() => {}))))));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  // chỉ những gì trang cần để chạy; mã QR cà phê luôn đi mạng
  if (req.method !== 'GET' || !['document', 'script', 'style', 'font', 'worker'].includes(req.destination)) return;
  if (new URL(req.url).origin !== location.origin) return; // fonts of Google…: the CSP (connect-src) stops the worker from fetching them, the browser itself may
  const key = req.mode === 'navigate' ? new URL(req.url).pathname : req;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
      return res;
    }).catch(() => caches.match(key).then(r => r || Response.error()))
  );
});
