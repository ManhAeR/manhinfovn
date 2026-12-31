/* JS dùng chung cho mọi trang: theme sáng/tối, chuyển mục của khung trang chủ.
   Nạp trong <head> (không defer): theme phải được đặt trước khi trang được vẽ (không nháy màu).
   Phần riêng của từng trang nằm ở các file js khác (nạp sau, defer). */
(function () {
  /* ======================================================================
     GIAO DIỆN SÁNG / TỐI DÙNG CHUNG CHO MỌI TRANG — chạy ngay trong <head>
     Trang chủ đọc class "dark" (Tailwind), Studio & Hướng dẫn đọc data-theme:
     cả hai được đặt cùng lúc từ một khóa lưu duy nhất.
     Tự đổi theo giờ trên máy: Sáng 06:00–18:00, Tối 18:00–06:00. Bấm nút Sáng/Tối là chọn tay,
     lựa chọn đó giữ đến mốc 06:00 hoặc 18:00 kế tiếp rồi trang lại tự đổi theo giờ.
     ====================================================================== */
  // #region theme-helpers (pure functions, checked by tests/theme.test.mjs)
  // the theme the clock asks for at local time d
  function clockTheme(d) { const h = d.getHours(); return h >= 6 && h < 18 ? 'light' : 'dark'; }
  // the next 06:00 or 18:00 after d, local time, in ms
  function nextThemeSwitch(d) {
    const n = new Date(d.getTime()), h = d.getHours();
    n.setHours(h < 6 ? 6 : h < 18 ? 18 : 30, 0, 0, 0); // 30 h = 06:00 tomorrow
    return n.getTime();
  }
  // a hand-picked theme holds until its switch time; one more than 13 h ahead means the clock was set back, so it is dropped
  // (12 h is the longest wait, 13 h on the night the clocks go back in countries with summer time)
  function pickTheme(saved, until, d) {
    const left = Number(until) - d.getTime();
    return (saved === 'light' || saved === 'dark') && left > 0 && left <= 13 * 3600e3 ? saved : clockTheme(d);
  }
  // #endregion theme-helpers
  const THEME_KEY = 'site-theme', THEME_UNTIL_KEY = 'site-theme-until';
  let memPick = null; // the hand pick of this page when storage is blocked, so the 30 s check does not undo it
  function applySiteTheme(t) {
    const root = document.documentElement;
    root.classList.toggle('dark', t === 'dark');
    root.setAttribute('data-theme', t);
    document.dispatchEvent(new CustomEvent('site-theme', { detail: t }));
  }
  function currentTheme() {
    if (memPick) return pickTheme(memPick.saved, memPick.until, new Date()); // this page's own pick could not be saved
    let saved = null, until = 0;
    try { saved = localStorage.getItem(THEME_KEY); until = localStorage.getItem(THEME_UNTIL_KEY); } catch (_) { /* private mode: follow the clock */ }
    return pickTheme(saved, until, new Date());
  }
  function setSiteTheme(t) {
    applySiteTheme(t);
    const until = nextThemeSwitch(new Date());
    try { localStorage.setItem(THEME_UNTIL_KEY, String(until)); localStorage.setItem(THEME_KEY, t); memPick = null; } catch (_) { memPick = { saved: t, until }; } // storage blocked: kept for this page only
  }
  applySiteTheme(currentTheme());
  // follow the clock while the page stays open (checked every 30 s and when the tab comes back), and follow other tabs
  // (e.g. the guide opened from the studio, or the home frame and the page inside it) when one switches by hand
  const followTheme = () => { const t = currentTheme(); if (t !== document.documentElement.getAttribute('data-theme')) applySiteTheme(t); };
  setInterval(followTheme, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) followTheme(); });
  // paper is white: dark text while printing, then the reader's theme again
  window.addEventListener('beforeprint', () => applySiteTheme('light'));
  window.addEventListener('afterprint', followTheme);
  window.addEventListener('storage', (e) => { if (e.key === THEME_KEY || e.key === THEME_UNTIL_KEY || e.key === null) followTheme(); });

  /* ======================================================================
     TRANG CHỦ DẠNG KHUNG — chạy ở mọi trang
     index.html giữ thanh trên + chân trang; iframe #home-frame phủ kín màn hình và nạp trang theo #mục trên địa chỉ:
     /#du-an → src/du-an.html, /#pdf-pro → tools/pdf-pro/. Link tới các trang này (kể cả link về /#…
     trong công cụ) chỉ đổi #mục của khung ngoài, không chuyển cả trang.
     ====================================================================== */
  // site-data: the page's content for the scripts, written by the Worker (src/render/page.js siteData) just before this file
  const site = (() => { try { return JSON.parse(document.getElementById('site-data').textContent); } catch (_) { return { homePages: {}, coffee: null }; } })();
  const HOME_PAGES = site.homePages || {};
  let homeHost = null; // window của index.html khi trang này đang nằm trong iframe của nó
  try { if (window.parent !== window && window.parent.document.getElementById('home-frame')) homeHost = window.parent; } catch (_) { /* file://: the documents can't reach each other */ }
  if (homeHost) document.documentElement.classList.add('in-home-frame'); // css: hide the tool's own header/footer, the frame has them
  const homeKey = (hash) => { try { const k = decodeURIComponent(hash.slice(1)).split('/')[0]; return Object.prototype.hasOwnProperty.call(HOME_PAGES, k) ? k : null; } catch (_) { return null; } };
  const hashText = (hash) => { try { return decodeURIComponent(hash.slice(1)); } catch (_) { return ''; } };
  // index.html with news on it (src/render/news.js): the plain address shows #news-home, the frame only opens for a #section.
  // Set here, while the head is read, so neither shows for a moment in place of the other (css: html.news-on)
  const startKey = site.news ? '/' : 'gioi-thieu';
  const newsShown = () => !!site.news && !homeKey(location.hash);
  document.documentElement.classList.toggle('news-on', newsShown());
  const homeSub = (hash) => hashText(hash).split('/').slice(1).join('/'); // "#du-an/studio" → "studio"
  // #region home-redirect (checked by tests/home-redirect.test.mjs)
  // a code renamed in the admin page: "page/old" first, then the first part alone, keeping what follows it
  function redirectedHash(text, map) {
    if (!text || !map) return null;
    const own = (k) => (Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null);
    const seg = text.split('/');
    const two = seg.length > 1 && own(seg[0] + '/' + seg[1]);
    if (two) return [two, ...seg.slice(2)].join('/');
    const one = own(seg[0]);
    return one ? [one, ...seg.slice(1)].join('/') : null;
  }
  // #endregion home-redirect
  // index.html: an old #code becomes the new one before the frame picks its page (replaceState fires no hashchange)
  const followRenamed = () => {
    const to = document.getElementById('home-frame') && redirectedHash(hashText(location.hash), site.redirects);
    if (to) history.replaceState(history.state, '', '#' + to);
  };
  window.addEventListener('hashchange', followRenamed);
  // index.html: the frame gets its page once the HTML is parsed, before the deferred scripts, so /#pdf-pro never loads trang-chu first
  document.addEventListener('readystatechange', () => {
    const f = document.readyState === 'interactive' && document.getElementById('home-frame');
    if (f) followRenamed();
    const sub = homeSub(location.hash);
    if (f && newsShown()) return document.documentElement.classList.add('news-on');
    if (f && !f.getAttribute('src')) f.setAttribute('src', HOME_PAGES[homeKey(location.hash) || 'gioi-thieu'] + (sub ? '#' + encodeURIComponent(sub) : ''));
  });
  // #region home-links (checked by tests/home-redirect.test.mjs)
  const bareUrl = (u) => u.origin + u.pathname.replace(/(index)?\.html$/, ''); // /index.html = /, /tools/pdf-pro/index.html = /tools/pdf-pro/
  // the home address (without "#") a link leads to, window part included ("du-an/studio"); null: not a page of the home frame.
  // Every link to it is one, also with an old or unknown code: the outer page sorts that out, never a home inside the frame
  // start: what the plain home address shows, '/' for the news
  function homeTarget(raw, abs, homeUrl, pages, start = 'gioi-thieu') {
    const text = (hash) => { try { return decodeURIComponent(hash.slice(1)); } catch (_) { return ''; } };
    const u = new URL(abs), home = new URL(homeUrl), sub = text(u.hash);
    if (raw === '#top') return 'top';
    if (raw.charAt(0) === '#') return Object.prototype.hasOwnProperty.call(pages, sub.split('/')[0]) ? sub : null;
    // /home: the address of the home page before it moved to /
    if ([bareUrl(home), bareUrl(home) + 'home'].includes(bareUrl(u))) return sub || start;
    const key = Object.keys(pages).find(k => bareUrl(new URL(pages[k], homeUrl)) === bareUrl(u));
    return key ? key + (sub && sub !== 'top' ? '/' + sub : '') : null;
  }
  // #endregion home-links
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href]');
    const hw = homeHost || (document.getElementById('home-frame') ? window : null);
    if (!a || !hw || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
    const to = homeTarget(a.getAttribute('href'), a.href, hw.location.href, HOME_PAGES, hw.MNT.startKey);
    if (!to) return;
    e.preventDefault();
    if (to === 'top' || to === (hashText(hw.location.hash) || hw.MNT.startKey)) (hw.document.documentElement.classList.contains('news-on') ? hw : hw.document.getElementById('home-frame').contentWindow).scrollTo({ top: 0, behavior: 'smooth' });
    else if (to === '/') { hw.history.pushState(null, '', hw.location.pathname + hw.location.search); hw.dispatchEvent(new hw.Event('hashchange')); hw.scrollTo(0, 0); }
    else hw.location.hash = to;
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
  const scriptLoads = new Map(); // src → pending load, so two clicks at once add the script only once
  function loadScriptOnce(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (scriptLoads.has(src)) return scriptLoads.get(src);
    const load = new Promise((resolve, reject) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      if (SRI[src]) { s.integrity = SRI[src]; s.crossOrigin = 'anonymous'; }
      s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error('Không thể tải ' + globalName + '.')));
      s.onerror = () => { s.remove(); reject(new Error('Không thể tải ' + globalName + ' (kiểm tra kết nối mạng hoặc tải lại trang).')); };
      document.head.appendChild(s);
    }).finally(() => scriptLoads.delete(src)); // a failed load can be tried again
    scriptLoads.set(src, load);
    return load;
  }

  // chữ thường không dấu, và tên tệp/đường dẫn không dấu
  const stripVN = (str) => String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const slugifyVN = (str) => stripVN(str).replace(/[^a-z0-9\s_-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
  // tải một Blob về máy
  function downloadBlob(blob, filename) {
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }

  // chép chữ vào bộ nhớ tạm, trả về đã chép được hay chưa. Clipboard API first; the execCommand fallback (http://, file://, old
  // browsers) reports failure through its return value, not by throwing
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;opacity:0';
      document.body.append(ta); ta.select();
      try { return document.execCommand('copy'); } catch (_) { return false; } finally { ta.remove(); }
    }
  }

  /* ======================================================================
     MỜI CÀ PHÊ — giá, tài khoản và nội dung chuyển khoản ở một chỗ cho mọi trang (home.js, Studio, Hướng dẫn)
     Studio và Hướng dẫn dùng chung popup ở initCoffee; link home trên nút chỉ là dự phòng khi không có JS
     ====================================================================== */
  // same as coffeeTransfer() in src/render/chrome.js; the note has no diacritics: many banks strip or reject them
  // cups: số ly gõ vào, đưa về 1–100
  const coffeeQr = (typed) => {
    const cups = Math.max(1, Math.min(100, parseInt(typed, 10) || 1));
    const c = site.coffee, amount = cups * c.price, note = String(c.note).replace('{cups}', cups);
    return { cups, amount, note, src: `https://img.vietqr.io/image/${encodeURIComponent(c.bankCode)}-${encodeURIComponent(c.account)}-qr_only.png?amount=${amount}&addInfo=${encodeURIComponent(note)}&accountName=${encodeURIComponent(c.holder)}` };
  };
  // the "other number of cups" box: a whole number from 1 to 100, or null when it holds something else
  const typedCups = (el) => (/^\d{1,3}$/.test(el.value) && +el.value >= 1 && +el.value <= 100 ? +el.value : null);
  // on leaving the box: something that is no number of cups is said and put back, never dropped quietly
  const settleCups = (el, cups, toast) => {
    if (typedCups(el) !== null || (el.value === '' && !el.validity.badInput)) return;
    el.value = cups;
    toast(`Số ly là số nguyên từ 1 đến 100. Đang giữ ${cups} ly.`, 'error');
  };
  function initCoffee(toast) {
    if (!site.coffee || !document.getElementById('coffeeModal')) return;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => Array.from(document.querySelectorAll(s));
    let coffeeCups = 1;
    const setCoffee = (n) => {
      const { cups, amount, note, src } = coffeeQr(n);
      coffeeCups = cups;
      $('#coffeeAmount').textContent = `${amount.toLocaleString('vi-VN')} VNĐ`;
      $('#coffeeNote').textContent = note;
      $('#coffeeQr').src = src;
      $$('.coffee-cup').forEach(b => b.classList.toggle('btn-primary', +b.dataset.cups === coffeeCups));
    };
    let coffeeOpener = null; // keyboard focus goes back to the button that opened the window
    const closeCoffee = () => { $('#coffeeModal').classList.add('hidden'); coffeeOpener?.focus(); coffeeOpener = null; };
    const copyCoffee = async (text, msg) => {
      if (await copyText(text)) toast(msg); else toast(`Không sao chép tự động được, hãy chép tay: ${text}`, true);
    };
    $('#btn-coffee').addEventListener('click', (e) => {
      e.preventDefault();
      coffeeOpener = e.currentTarget;
      setCoffee(coffeeCups);
      $('#coffeeModal').classList.remove('hidden');
      $('#coffeeCloseBtn').focus();
    });
    $$('.coffee-cup').forEach(b => b.addEventListener('click', () => { $('#coffeeCustom').value = ''; setCoffee(b.dataset.cups); }));
    $('#coffeeCustom').addEventListener('input', (e) => { const n = typedCups(e.target); if (n) setCoffee(n); });
    $('#coffeeCustom').addEventListener('change', (e) => settleCups(e.target, coffeeCups, toast));
    $('#coffeeQr').addEventListener('error', () => { $('#coffeeQr').alt = 'Không tải được mã QR, hãy chuyển khoản theo thông tin bên dưới.'; });
    $('#coffeeCopyAcc').addEventListener('click', () => copyCoffee(site.coffee.account, `Đã sao chép số tài khoản ${site.coffee.bankShort}`));
    $('#coffeeCopyNote').addEventListener('click', () => copyCoffee($('#coffeeNote').textContent, site.coffee.noteToast));
    $('#coffeeCloseBtn').addEventListener('click', closeCoffee);
    $('#coffeeDoneBtn').addEventListener('click', () => { closeCoffee(); toast(site.coffee.doneToast); });
    $('#coffeeModal').addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCoffee(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#coffeeModal').classList.contains('hidden')) closeCoffee(); });
  }

  // #region offline (checked by tests/service-worker.test.mjs)
  // Tool pages open without a network: registers the page's sw.js. The first visit loads everything before the service worker is there,
  // so the page hands over the files it used (and `extra`) to be kept.
  function keepOffline(...extra) {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:' || location.pathname.startsWith('/admin/')) return;
    const first = !navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      const used = performance.getEntriesByType('resource').filter((r) => ['script', 'link', 'css', 'other'].includes(r.initiatorType)).map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && /\.(js|css|woff2)$/.test(u.pathname)).map((u) => u.href);
      if (first) reg.active.postMessage([location.pathname, ...extra.map((f) => new URL(f, location.href).href), ...used]);
    }).catch(() => {});
  }
  // #endregion offline

  /* The floating "Mời cà phê" button steps aside while it would cover something to press or type in */
  document.addEventListener('DOMContentLoaded', () => {
    const fab = document.querySelector('.coffee-fab');
    if (!fab) return;
    let waiting = false;
    const look = () => {
      waiting = false;
      const { left, top, width, height } = fab.getBoundingClientRect(), parts = [0, 0.25, 0.5, 0.75, 1]; // close enough together to meet a thin slider
      if (!width) return; // not shown on this page
      const covers = parts.some(x => parts.some(y =>
        document.elementsFromPoint(left + x * width, top + y * height).some(el => !fab.contains(el) && el.closest('a, button, input, select, textarea, label, summary, [role=button]'))));
      fab.classList.toggle('is-aside', covers);
    };
    const later = () => { if (!waiting) { waiting = true; requestAnimationFrame(look); } };
    for (const type of ['scroll', 'click', 'change']) document.addEventListener(type, later, { capture: true, passive: true });
    window.addEventListener('resize', later); window.addEventListener('load', later);
    later();
  });

  /* Tab stays inside the window on top (role="dialog" aria-modal="true"), on every page. <dialog> does this by itself. */
  const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])';
  const shown = (el) => el.checkVisibility({ visibilityProperty: true }), opened = (el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const box = Array.from(document.querySelectorAll('[aria-modal="true"]')).filter(opened).pop();
    if (!box || document.querySelector('dialog[open]')) return;
    const all = Array.from(box.querySelectorAll(FOCUSABLE)).filter(shown), first = all[0], last = all[all.length - 1], at = document.activeElement;
    if (!first) return e.preventDefault();
    if (box.contains(at) && at !== (e.shiftKey ? first : last)) return; // the browser moves on by itself
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  });

  window.MNT = { site, startKey, keepOffline, setSiteTheme, HOME_PAGES, homeHost, homeKey, homeSub, hashText, loadScriptOnce, copyText, stripVN, slugifyVN, downloadBlob, initCoffee, coffeeQr, typedCups, settleCups };
})();
