/* Trang mục src/*.html mở riêng (không nằm trong khung trang chủ): chuyển về trang chủ (/) ở đúng mục.
   <script src="../js/to-home.js" data-home="du-an"> → ../#du-an, giữ phần sau dấu # (#du-an/studio).
   data-home="" (trang Giới thiệu): giữ nguyên # của địa chỉ. File riêng để CSP không phải cho phép script viết trong HTML. */
(function () {
  if (window.top !== window) return;
  const key = document.currentScript.dataset.home, sub = location.hash.slice(1);
  location.replace('../' + (key ? '#' + key + (sub ? '/' + sub : '') : location.hash));
})();
