/* JS dùng chung cho mọi trang: theme sáng/tối, chuyển mục của khung trang chủ.
   Nạp trong <head> (không defer): theme phải được đặt trước khi trang được vẽ (không nháy màu).
   Phần riêng của từng trang nằm ở js/home.js, pdf-pro.js, ho-tro-tai.js, studio.js, guide.js (nạp sau, defer). */
(function () {
  const page = document.documentElement.dataset.page;

  /* ======================================================================
     GIAO DIỆN SÁNG / TỐI DÙNG CHUNG CHO CẢ 3 TRANG — chạy ngay trong <head>
     Trang chủ đọc class "dark" (Tailwind), Studio & Hướng dẫn đọc data-theme:
     cả hai được đặt cùng lúc từ một khóa lưu duy nhất.
     ====================================================================== */
  const THEME_KEY = 'site-theme';
  const LEGACY_THEME_KEYS = ['manhnt-theme', 'studio_img_theme']; // choices saved before the pages shared one key
  function applySiteTheme(t) {
    const root = document.documentElement;
    root.classList.toggle('dark', t === 'dark');
    root.setAttribute('data-theme', t);
    document.dispatchEvent(new CustomEvent('site-theme', { detail: t }));
  }
  function setSiteTheme(t) {
    applySiteTheme(t);
    try { localStorage.setItem(THEME_KEY, t); } catch (_) { /* private mode: theme just isn't remembered */ }
  }
  (function () {
    let saved = null;
    try { saved = [THEME_KEY, ...LEGACY_THEME_KEYS].map(k => localStorage.getItem(k)).find(v => v === 'light' || v === 'dark') || null; } catch (_) {}
    applySiteTheme(saved || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  })();
  // another open tab (e.g. the guide opened from the studio) switched theme: follow it
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY && (e.newValue === 'light' || e.newValue === 'dark')) applySiteTheme(e.newValue); });

  /* ======================================================================
     TRANG CHỦ DẠNG KHUNG — chạy ở mọi trang
     home.html giữ thanh trên + chân trang; iframe #home-frame phủ kín màn hình và nạp trang theo #mục trên địa chỉ:
     /home#du-an → src/du-an.html, /home#pdf-pro → tools/pdf-pro/. Link tới các trang này (kể cả link về home#…
     trong công cụ) chỉ đổi #mục của khung ngoài, không chuyển cả trang.
     ====================================================================== */
  const HOME_PAGES = {
    'gioi-thieu': 'src/trang-chu.html', 'nang-luc': 'src/nang-luc.html', 'hanh-trinh': 'src/hanh-trinh.html', 'du-an': 'src/du-an.html',
    'dich-vu': 'src/dich-vu.html', 'ghi-chu': 'src/goc-chia-se.html', 'lien-he': 'src/lien-he.html',
    'studio': 'tools/studio-xu-ly-anh-pro/', 'pdf-pro': 'tools/pdf-pro/', 'ho-tro-tai': 'tools/ho-tro-tai/',
    'tien-ich-vbhc': 'tools/tien-ich-tra-cuu-vbhc/',
  };
  let homeHost = null; // window của home.html khi trang này đang nằm trong iframe của nó
  try { if (window.parent !== window && window.parent.document.getElementById('home-frame')) homeHost = window.parent; } catch (_) { /* file://: the documents can't reach each other */ }
  if (homeHost) document.documentElement.classList.add('in-home-frame'); // css: hide the tool's own header/footer, the frame has them
  const homeKey = (hash) => { try { const k = decodeURIComponent(hash.slice(1)).split('/')[0]; return Object.prototype.hasOwnProperty.call(HOME_PAGES, k) ? k : null; } catch (_) { return null; } };
  const hashText = (hash) => { try { return decodeURIComponent(hash.slice(1)); } catch (_) { return ''; } };
  const homeSub = (hash) => hashText(hash).split('/').slice(1).join('/'); // "#du-an/studio" → "studio"
  const bareUrl = (u) => u.origin + u.pathname.replace(/(index)?\.html$/, ''); // /home.html = /home, /tools/pdf-pro/index.html = /tools/pdf-pro/
  function homeKeyOfLink(a, hw) {
    const raw = a.getAttribute('href');
    if (raw.charAt(0) === '#') return homeKey(raw);
    const u = new URL(a.href);
    if (bareUrl(u) === bareUrl(hw.location)) return u.hash ? homeKey(u.hash) : 'gioi-thieu';
    return Object.keys(HOME_PAGES).find(k => bareUrl(new URL(HOME_PAGES[k], hw.location.href)) === bareUrl(u)) || null;
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    const hw = homeHost || (document.getElementById('home-frame') ? window : null);
    if (!a || !hw || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const key = a.getAttribute('href') === '#top' ? 'top' : homeKeyOfLink(a, hw);
    if (!key) return;
    e.preventDefault();
    if (key === 'top' || key === (homeKey(hw.location.hash) || 'gioi-thieu')) hw.document.getElementById('home-frame').contentWindow.scrollTo({ top: 0, behavior: 'smooth' });
    else hw.location.hash = key;
  });
  // cửa sổ nổi của trang nhúng phải phủ cả thanh trên / chân trang của khung ngoài: nâng iframe lên khi có cửa sổ đang mở
  if (homeHost) document.addEventListener('DOMContentLoaded', () => {
    const dialogs = document.querySelectorAll('.modal-backdrop, [role="dialog"]');
    if (!dialogs.length) return;
    const sync = () => { window.frameElement.style.zIndex = Array.prototype.some.call(dialogs, d => d.getClientRects().length > 0) ? '60' : ''; };
    new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] });
  });

  // nạp thư viện ngoài khi cần (HEIC, ZIP, OCR...), dùng chung cho Studio và PDF Pro
  // mã băm (SRI) của thư viện tải từ CDN: file bị sửa trên CDN thì trình duyệt không chạy. Đổi phiên bản thì tính lại:
  //   curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A   (tests/csp.test.mjs bắt URL thiếu mã)
  const SRI = {
    'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js': 'sha384-OTofQ0MEeiSgh62havBcemCIK0gqj809wX6UA0uPISNMRnR6NZyCdGzX3SbLrgwL',
    'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js': 'sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG',
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js': 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F',
  };
  function loadScriptOnce(src, globalName) {
    return new Promise((resolve, reject) => {
      if (window[globalName]) return resolve(window[globalName]);
      const s = document.createElement('script'); s.src = src; s.async = true;
      if (SRI[src]) { s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; }
      s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error('Không thể tải ' + globalName + '.')));
      s.onerror = () => { s.remove(); reject(new Error('Không thể tải ' + globalName + ' (kiểm tra kết nối mạng hoặc tải lại trang).')); };
      document.head.appendChild(s);
    });
  }


  /* ======================================================================
     MỜI CÀ PHÊ — popup VietQR dùng chung cho Studio và Hướng dẫn
     (cùng tài khoản và giá với trang chủ; link home trên nút chỉ là dự phòng khi không có JS)
     ====================================================================== */
  // Mời cà phê: giá, tài khoản và nội dung chuyển khoản ở một chỗ cho mọi trang (home.js, Studio, Hướng dẫn)
  const COFFEE_PRICE = 30000;
  const coffeeQr = (cups) => {
    const amount = cups * COFFEE_PRICE;
    const note = `Moi ManhNT ${cups} ly ca phe`; // no diacritics: many banks strip or reject them in the transfer note
    return { amount, note, src: `https://img.vietqr.io/image/MB-0973032890-qr_only.png?amount=${amount}&addInfo=${encodeURIComponent(note)}&accountName=${encodeURIComponent('NGUYEN TIEN MANH')}` };
  };
  function initCoffee(toast) {
    if (!document.getElementById('coffeeModal')) return;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => Array.from(document.querySelectorAll(s));
    let coffeeCups = 1;
    const setCoffee = (n) => {
      coffeeCups = Math.max(1, Math.min(100, parseInt(n, 10) || 1));
      const { amount, note, src } = coffeeQr(coffeeCups);
      $('#coffeeAmount').textContent = `${amount.toLocaleString('vi-VN')} VNĐ`;
      $('#coffeeNote').textContent = note;
      $('#coffeeQr').src = src;
      $$('.coffee-cup').forEach(b => b.classList.toggle('btn-primary', +b.dataset.cups === coffeeCups));
    };
    let coffeeOpener = null; // keyboard focus goes back to the button that opened the window
    const closeCoffee = () => { $('#coffeeModal').classList.add('hidden'); coffeeOpener?.focus(); coffeeOpener = null; };
    const copyCoffee = async (text, msg) => {
      try { await navigator.clipboard.writeText(text); toast(msg); } catch (_) { toast(`Không sao chép tự động được, hãy chép tay: ${text}`, true); }
    };
    $('#btn-coffee').addEventListener('click', (e) => {
      e.preventDefault();
      coffeeOpener = e.currentTarget;
      setCoffee(coffeeCups);
      $('#coffeeModal').classList.remove('hidden');
      $('#coffeeCloseBtn').focus();
    });
    $$('.coffee-cup').forEach(b => b.addEventListener('click', () => { $('#coffeeCustom').value = ''; setCoffee(b.dataset.cups); }));
    $('#coffeeCustom').addEventListener('input', (e) => { if (e.target.value !== '') setCoffee(e.target.value); });
    $('#coffeeCustom').addEventListener('change', (e) => { if (e.target.value !== '') e.target.value = coffeeCups; });
    $('#coffeeQr').addEventListener('error', () => { $('#coffeeQr').alt = 'Không tải được mã QR, hãy chuyển khoản theo thông tin bên dưới.'; });
    $('#coffeeCopyAcc').addEventListener('click', () => copyCoffee('0973032890', 'Đã sao chép số tài khoản MB Bank'));
    $('#coffeeCopyNote').addEventListener('click', () => copyCoffee($('#coffeeNote').textContent, 'Đã sao chép nội dung chuyển khoản'));
    $('#coffeeCloseBtn').addEventListener('click', closeCoffee);
    $('#coffeeDoneBtn').addEventListener('click', () => { closeCoffee(); toast('Cảm ơn tấm lòng của bạn rất nhiều! ❤️'); });
    $('#coffeeModal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCoffee(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#coffeeModal').classList.contains('hidden')) closeCoffee(); });
  }

  window.MNT = { page, setSiteTheme, HOME_PAGES, homeHost, homeKey, homeSub, hashText, loadScriptOnce, initCoffee, coffeeQr };
})();
