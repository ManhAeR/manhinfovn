// Service worker bộ tiện ích dữ liệu hành chính: mở được khi mất mạng và cài lên màn hình chính (PWA).
// Luôn lấy bản mới từ mạng trước; chỉ khi mất mạng mới dùng bản đã lưu. Dữ liệu người dùng không đi qua mạng nên không có gì để lưu.
const CACHE = 'vbhc-v1';
self.addEventListener('install', (e) => { // lưu sẵn Web Worker: trang chỉ gọi nó khi bảng lớn, có thể lần đầu dùng là lúc mất mạng
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.add('vbhc-worker.js')).catch(() => {}));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('vbhc-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// lần mở đầu tiên trang tải xong trước khi có service worker: trang gửi địa chỉ những tệp nó đã dùng để lưu
self.addEventListener('message', (e) => e.waitUntil(caches.open(CACHE).then(c => Promise.all(e.data.map(u => c.add(u).catch(() => {}))))));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  // chỉ những gì trang cần để tự vẽ (cả vbhc-worker.js); liên hệ, mã QR cà phê luôn đi mạng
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
