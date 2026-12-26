/* Web Worker của bộ tiện ích dữ liệu hành chính: chạy các việc nặng (bảng từ 3.000 dòng) ngoài luồng giao diện.
   Dùng chung lõi js/vbhc-core.js; chỉ nhận các việc có trong danh sách dưới đây. */
// nằm trong thư mục công cụ để service worker (sw.js, phạm vi thư mục này) phục vụ được khi mất mạng
importScripts('../../js/van-ban-chung.js', '../../js/vbhc-core.js');
const OPS = ['validateTable', 'fuzzyGroups', 'runPipeline'];
self.onmessage = (e) => {
  const { id, op, args } = e.data || {};
  if (!OPS.includes(op)) return self.postMessage({ id, error: 'Việc không hỗ trợ: ' + op });
  try { self.postMessage({ id, result: self.VBHC[op](...args) }); }
  catch (err) { self.postMessage({ id, error: err.message || String(err) }); }
};
