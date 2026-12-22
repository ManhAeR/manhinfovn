// Sáng/Tối của trang quản trị, giống trang index: cùng khóa lưu, mặc định Tối. Chạy trong <head> để trang không chớp màu khi mở.
(() => {
  const KEY = 'manh_vision_theme', root = document.documentElement;
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* blocked storage: default */ }
  root.setAttribute('data-theme', saved === 'light' ? 'light' : 'dark');
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#themeToggle')) return;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(KEY, next); } catch { /* not kept */ }
  });
})();
