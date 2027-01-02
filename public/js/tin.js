// Trang tin (tin/index.html): đếm lượt đọc, nút Nghe bài, link báo bài sai. Trang danh sách không có các nút này nên không làm gì.
(() => {
  'use strict';
  const article = document.querySelector('.tin-article');
  if (!article) return;
  const store = (k, v) => { try { sessionStorage.setItem(k, v); } catch { /* bị chặn: trang kia mở ra với ô trống */ } };

  // một lượt đọc: trang hiện trên màn hình đủ 10 giây, mỗi thẻ trình duyệt đếm mỗi bài một lần. Bản xem trước trong /admin không đếm
  const slug = /^\/tin\/([a-z0-9-]+)$/.exec(location.pathname)?.[1];
  let seen = false, left = 10;
  try { seen = sessionStorage.getItem('tin-' + slug) === '1'; } catch { /* bị chặn */ }
  if (slug && !seen) {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible' || --left > 0) return;
      clearInterval(timer);
      store('tin-' + slug, '1');
      // chỉ gửi tên miền của trang vừa rời (không gửi địa chỉ đầy đủ); máy chủ gộp thành nhóm rồi cộng vào con số của bài
      let ref = '';
      try { ref = /[?&]fbclid=/.test(location.search) ? 'facebook.com' : document.referrer && new URL(document.referrer).hostname; } catch { /* địa chỉ lạ: coi như mở thẳng */ }
      fetch('/api/tin/xem', { method: 'POST', body: JSON.stringify({ slug, ref }), keepalive: true }).catch(() => {});
    }, 1000);
  }

  // Nghe bài: tools/doc-van-ban/ (js/doc-van-ban.js) lấy chữ này khi mở. Đoạn mã và chú thích ảnh không đọc
  article.querySelector('[data-listen]')?.addEventListener('click', () => {
    const body = article.querySelector('.tin-body').cloneNode(true);
    body.querySelectorAll('pre, figure').forEach((el) => el.remove());
    const blocks = [article.querySelector('h1'), article.querySelector('.tin-lead'), ...body.querySelectorAll('h2, h3, p, li')];
    store('doc-van-ban-bai', blocks.map((el) => el.textContent.trim()).filter(Boolean).map((t) => (/[.!?…:;]$/.test(t) ? t : t + '.')).join('\n'));
  });

  // Báo bài sai: form ở mục Liên hệ điền sẵn tên bài (js/home.js, contact-prefill)
  article.querySelector('[data-report]')?.addEventListener('click', (e) => store('contact-prefill', JSON.stringify({
    topic: 'Góp ý, báo lỗi của các công cụ khác',
    message: `Bài viết: ${e.currentTarget.dataset.report}\nĐịa chỉ: ${location.href.split('#')[0]}\nChỗ sai: `,
  })));
})();
