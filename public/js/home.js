/* JS riêng của trang chủ index.html, các trang mục src/*.html, trang 404 và khung chung của các công cụ.
   Nạp sau js/main.js (defer); phần dùng chung lấy từ window.MNT. */
(function () {
  const { site, startKey, setSiteTheme, HOME_PAGES, homeHost, homeKey, homeSub, hashText, copyText, coffeeQr } = window.MNT;

  /* ======================================================================
     TRANG CHỦ — index.html (địa chỉ /)
     ====================================================================== */
  function initHome() {
    // Khởi tạo bộ icon Lucide
    lucide.createIcons();

    // Trong iframe của index.html, toast hiện ở khung ngoài; mỗi trang mục giữ cửa sổ nổi của riêng nó (du-an.html, goc-chia-se.html)
    const frame = document.getElementById('home-frame');
    const host = homeHost;

    /* ---------------------------------------------------------------------
       1. CHUYỂN ĐỔI GIAO DIỆN SÁNG / TỐI (DARK / LIGHT MODE) & MENU MOBILE
    --------------------------------------------------------------------- */
    const themeToggleBtn = document.getElementById('theme-toggle');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        setSiteTheme(document.documentElement.classList.contains('dark') ? 'light' : 'dark');
      });
    }

    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (mobileMenuBtn && mobileMenu) {
      // bấm nút để mở hay đóng; Esc, bấm ra ngoài hoặc vào khung trang cũng đóng, như menu "Công cụ" bên dưới
      const setMenuOpen = (open) => { mobileMenu.classList.toggle('hidden', !open); mobileMenuBtn.setAttribute('aria-expanded', String(open)); };
      mobileMenuBtn.setAttribute('aria-controls', 'mobile-menu');
      setMenuOpen(false);
      mobileMenuBtn.addEventListener('click', () => setMenuOpen(mobileMenu.classList.contains('hidden')));
      document.addEventListener('click', (e) => { if (!mobileMenu.contains(e.target) && !mobileMenuBtn.contains(e.target)) setMenuOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !mobileMenu.classList.contains('hidden')) { setMenuOpen(false); mobileMenuBtn.focus(); } });
      window.addEventListener('blur', () => setMenuOpen(false)); // a click inside the frame takes focus away from this page
      document.querySelectorAll('.mobile-nav-link').forEach(link => link.addEventListener('click', () => setMenuOpen(false)));
    }

    // menu "Công cụ": bấm để bật tắt (màn cảm ứng không có rê chuột); bấm ra ngoài, vào khung trang hoặc Esc thì đóng
    const toolsBtn = document.getElementById('nav-tools-btn');
    if (toolsBtn) {
      const tools = toolsBtn.parentElement;
      const setToolsOpen = (open) => { tools.classList.toggle('open', open); toolsBtn.setAttribute('aria-expanded', String(open)); };
      toolsBtn.addEventListener('click', () => setToolsOpen(!tools.classList.contains('open')));
      document.addEventListener('click', (e) => { if (!tools.contains(e.target)) setToolsOpen(false); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setToolsOpen(false); });
      window.addEventListener('blur', () => setToolsOpen(false)); // a click inside the frame takes focus away from this page
      tools.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { setToolsOpen(false); a.blur(); }));
    }

    /* ---------------------------------------------------------------------
       2. HIỆU ỨNG SPOTLIGHT THEO CHUỘT & NGHIÊNG 3D NHẸ TRÊN HERO CARD
    --------------------------------------------------------------------- */
    document.querySelectorAll('.bento-card').forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);
      });
    });

    const heroTiltCard = document.getElementById('hero-tilt-card');
    if (heroTiltCard && window.matchMedia('(pointer: fine)').matches) {
      heroTiltCard.addEventListener('mousemove', (e) => {
        const rect = heroTiltCard.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width - 0.5;
        const y = (e.clientY - rect.top) / rect.height - 0.5;
        heroTiltCard.style.transform = `perspective(1200px) rotateX(${(-y * 3).toFixed(2)}deg) rotateY(${(x * 3).toFixed(2)}deg)`;
      });
      heroTiltCard.addEventListener('mouseleave', () => {
        heroTiltCard.style.transform = '';
      });
    }

    /* ---------------------------------------------------------------------
       3. SAO CHÉP CLIPBOARD & THÔNG BÁO TOAST NỔI
    --------------------------------------------------------------------- */
    // kind: 'error' | 'info' | (none) = success
    function showToast(message, kind) {
      if (host) return host.showToast(message, kind);
      const container = document.getElementById('toast-container');
      if (!container) return;

      const toast = document.createElement('div');
      toast.className = 'pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 text-xs sm:text-sm font-medium shadow-xl border border-white/10 dark:border-slate-200 transition-all duration-300 translate-y-2 opacity-0';
      const mark = { error: ['!', 'text-rose-400 dark:text-rose-600'], info: ['i', 'text-sky-400 dark:text-sky-600'] }[kind] || ['✓', 'text-emerald-400 dark:text-emerald-600'];
      const icon = document.createElement('span');
      icon.className = mark[1] + ' font-bold';
      icon.textContent = mark[0];
      const text = document.createElement('span');
      text.textContent = message; // messages can carry server text: never parse them as HTML
      toast.append(icon, text);
      if (kind === 'error') toast.setAttribute('role', 'alert');

      container.appendChild(toast);
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
      });

      setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
      }, 3200);
    }

    async function copyToClipboard(text, successMsg) {
      const ok = await copyText(text);
      showToast(ok ? (successMsg || 'Đã sao chép vào bộ nhớ tạm!') : `Không thể sao chép tự động, vui lòng sao chép thủ công: ${text}`, ok ? undefined : 'error');
    }

    /* ---------------------------------------------------------------------
       4. HIỆU ỨNG REVEAL KHI CUỘN TRANG + NAVBAR ĐỘNG
    --------------------------------------------------------------------- */
    const mainNavbar = (host ? host.document : document).getElementById('main-navbar'); // in the frame: the outer navbar follows this page's scroll

    window.addEventListener('scroll', () => {
      const scrollTop = window.scrollY;

      // Hiệu ứng thu gọn & tăng độ nổi khối Navbar khi cuộn xuống
      if (mainNavbar) {
        if (scrollTop > 40) {
          mainNavbar.classList.add('py-2', 'shadow-2xl', 'border-indigo-500/20');
          mainNavbar.classList.remove('py-2.5');
        } else {
          mainNavbar.classList.add('py-2.5');
          mainNavbar.classList.remove('py-2', 'shadow-2xl', 'border-indigo-500/20');
        }
      }
    }, { passive: true });

    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0 }); // 0, not 0.12: a section taller than ~8 screens (Dự án on a small phone) never reaches 12% and stayed invisible

    document.documentElement.classList.add('reveal-ready'); // from here on this script shows the blocks; without it css/style.css does after 3 s
    document.querySelectorAll('.reveal-on-scroll').forEach(el => revealObserver.observe(el));

    /* ---------------------------------------------------------------------
       4.5. BỘ LỌC DANH MỤC DỰ ÁN TRỰC TIẾP
    --------------------------------------------------------------------- */
    function filterProjects(category, activeBtn) {
      // Cập nhật trạng thái nút lọc
      document.querySelectorAll('.project-filter-btn').forEach(btn => {
        btn.setAttribute('aria-pressed', String(btn === activeBtn)); // screen readers hear which filter is on
        btn.className = 'project-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-all';
      });
      if (activeBtn) {
        activeBtn.className = 'project-filter-btn px-3.5 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white shadow-sm transition-all';
      }

      // Lọc thẻ dự án hỗ trợ đa danh mục (tách theo khoảng trắng) và hiển thị rõ nét
      document.querySelectorAll('.project-card').forEach(card => {
        const categories = (card.getAttribute('data-category') || '').split(/\s+/);
        if (category === 'all' || categories.includes(category)) {
          card.classList.remove('hidden');
          card.style.opacity = '1';
          card.style.transform = '';
        } else {
          card.classList.add('hidden');
        }
      });
    }

    /* ---------------------------------------------------------------------
       5. MODAL CHI TIẾT DỰ ÁN (PROJECT DETAILS MODAL)
    --------------------------------------------------------------------- */
    // badge, title, desc, features[], tags[] of each project: written by the Worker from content (src/render/page.js siteData)
    const PROJECTS_DATA = site.projects || {};

    function openProjectModal(projectKey, fromAddress) {
      const project = Object.hasOwn(PROJECTS_DATA, projectKey) && PROJECTS_DATA[projectKey]; // own keys only: "#constructor" is not a project
      if (!project) return;
      if (!fromAddress) routeWindow(projectKey);

      document.getElementById('modal-project-badge').textContent = project.badge;
      document.getElementById('modal-project-title').textContent = project.title;
      document.getElementById('modal-project-desc').textContent = project.desc;

      // text from the data goes in with textContent only, never as HTML
      const el = (tag, className, text) => { const e = document.createElement(tag); e.className = className; e.textContent = text; return e; };
      document.getElementById('modal-project-features').replaceChildren(...(project.features || []).map(item => {
        const li = el('li', 'flex items-start gap-2.5', '');
        li.append(el('span', 'w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5', '✓'), el('span', '', item));
        return li;
      }));
      document.getElementById('modal-project-tags').replaceChildren(...(project.tags || []).map(tag =>
        el('span', 'px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium', tag)));

      placeModal(document.getElementById('project-modal'), true);
    }

    /* ---------------------------------------------------------------------
       6. LOGIC MỤC MỜI CÀ PHÊ & TẠO MÃ VIETQR ĐỘNG (giá, tài khoản, lời nhắn: site.coffee từ #site-data)
    --------------------------------------------------------------------- */
    let selectedCups = 1;

    function selectCoffeeCups(cups) {
      if (site.coffee) selectedCups = coffeeQr(cups).cups;
      document.querySelectorAll('.coffee-modal-cup').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.cups === selectedCups)));
      const modalCustom = document.getElementById('coffee-modal-custom');
      if (modalCustom && document.activeElement !== modalCustom) modalCustom.value = (site.coffee?.cups || []).includes(selectedCups) ? '' : selectedCups;
    }

    function openCoffeeModal() {
      if (!site.coffee) return placeModal(document.getElementById('coffee-modal'), true); // the window then holds a note only (src/render/chrome.js)
      const { amount: totalAmount, note: finalNote, src } = coffeeQr(selectedCups);

      document.getElementById('qr-amount-display').textContent = `${totalAmount.toLocaleString('vi-VN')} VNĐ`;
      document.getElementById('qr-cups-display').textContent = site.coffee.cupsText.replace('{cups}', selectedCups);
      document.getElementById('qr-note-text').textContent = finalNote;

      const qrImg = document.getElementById('vietqr-image');
      if (qrImg) qrImg.src = src;

      placeModal(document.getElementById('coffee-modal'), true);
    }

    function closeModal(modalId, fromAddress) {
      const modal = document.getElementById(modalId);
      if (!modal || modal.classList.contains('hidden')) return;
      placeModal(modal, false);
      if (!fromAddress && modalId !== 'coffee-modal') routeWindow('');
    }

    // Cửa sổ dự án / bài viết có địa chỉ riêng trên khung ngoài: /#du-an/studio, /#ghi-chu/<bài>.
    // Mở bằng cách bấm thì thêm một bước lịch sử (nút Back đóng cửa sổ); mở từ link gửi sang thì đóng chỉ xóa phần sau "/".
    let windowPushed = false;
    function routeWindow(sub) {
      const key = host && homeKey(host.location.hash);
      if (!key || homeSub(host.location.hash) === sub) return;
      if (sub) { windowPushed = true; host.location.hash = '#' + key + '/' + sub; }
      else if (windowPushed) { windowPushed = false; host.history.back(); }
      else { host.history.replaceState(null, '', '#' + key); location.replace(location.href.split('#')[0] + '#'); }
    }
    function openWindowFromAddress() {
      const sub = hashText(location.hash); // inside the frame the hash is only the window: #studio
      if (document.getElementById('project-modal')) { if (Object.hasOwn(PROJECTS_DATA, sub)) openProjectModal(sub, true); else closeModal('project-modal', true); }
      if (document.getElementById('article-modal')) { if (Object.hasOwn(ARTICLES_DATA, sub)) openArticleModal(sub, true); else closeModal('article-modal', true); }
      if (!sub) windowPushed = false;
    }

    // keyboard focus goes into the window when it opens and back to the button that opened it when it closes
    const openers = new Map();
    function placeModal(modal, open) {
      const wasOpen = !modal.classList.contains('hidden');
      modal.classList.toggle('hidden', !open);
      modal.classList.toggle('flex', open);
      document.body.style.overflow = open ? 'hidden' : '';
      if (open === wasOpen) return; // the coffee window re-opens on every key in its cups box: leave focus there
      if (open) modal.querySelectorAll('.overflow-y-auto').forEach(e => { e.scrollTop = 0; }); // the browser keeps the place of the text shown last
      if (open) { openers.set(modal, document.activeElement); modal.querySelector('button, a[href], input')?.focus({ preventScroll: true }); }
      else { openers.get(modal)?.focus?.({ preventScroll: true }); openers.delete(modal); }
    }

    // Đóng modal khi click ra ngoài vùng nội dung hoặc nhấn phím Escape
    ['project-modal', 'coffee-modal', 'article-modal'].forEach(id => {
      const modalEl = document.getElementById(id);
      if (!modalEl) return;
      modalEl.addEventListener('click', (e) => {
        if (e.target === modalEl) closeModal(id);
      });
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeModal('project-modal');
        closeModal('coffee-modal');
        closeModal('article-modal');
      }
    });

    /* ---------------------------------------------------------------------
       8. DỮ LIỆU & MODAL ĐỌC BÀI VIẾT (NOTES & INSIGHTS)
    --------------------------------------------------------------------- */
    // category, meta, title, paragraphs[] of each article: written by the Worker from content (src/render/page.js siteData)
    const ARTICLES_DATA = site.articles || {};

    function openArticleModal(articleKey, fromAddress) {
      const article = Object.hasOwn(ARTICLES_DATA, articleKey) && ARTICLES_DATA[articleKey];
      if (!article) return;
      if (!fromAddress) routeWindow(articleKey);

      document.getElementById('modal-article-category').textContent = article.category;
      document.getElementById('modal-article-meta').textContent = article.meta;
      document.getElementById('modal-article-title').textContent = article.title;

      const bodyEl = document.getElementById('modal-article-body');
      bodyEl.replaceChildren(...(article.paragraphs || []).map(text => { const p = document.createElement('p'); p.textContent = text; return p; }));

      placeModal(document.getElementById('article-modal'), true);
    }

    /* ---------------------------------------------------------------------
       9. XỬ LÝ ACCORDION FAQ & FORM LIÊN HỆ NHANH
    --------------------------------------------------------------------- */
    function toggleFaq(buttonEl) {
      const faqItem = buttonEl.closest('.faq-item');
      const contentEl = faqItem.querySelector('.faq-content');
      const iconEl = faqItem.querySelector('.faq-icon');
      const isExpanded = buttonEl.getAttribute('aria-expanded') === 'true';

      buttonEl.setAttribute('aria-expanded', String(!isExpanded));
      contentEl.classList.toggle('hidden');
      iconEl.classList.toggle('rotate-180');
    }

    // Turnstile anti-spam: put the Cloudflare site key here to turn it on (empty = off), and set the Worker secret
    // TURNSTILE_SECRET too (see src/index.js). Covers the contact form and "Báo link lỗi" on the video page.
    const TURNSTILE_SITEKEY = '';
    const contactForm = document.getElementById('quick-contact-form');
    const tsBoxes = ['contact-turnstile', 'vd-turnstile'].map(id => document.getElementById(id)).filter(Boolean);
    if (TURNSTILE_SITEKEY && tsBoxes.length) {
      tsBoxes.forEach(box => { box.className = 'cf-turnstile mt-3'; box.dataset.sitekey = TURNSTILE_SITEKEY; });
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      document.head.appendChild(s);
    }

    // "Nhận tài nguyên" ở trang Dịch vụ, "báo lại tôi" ở trang tin (js/tin.js) chuyển sang trang Liên hệ kèm lời nhắn điền sẵn
    // #region contact-prefill — tests/news-features.test.mjs
    // khung ngoài (index.html) cũng chạy tệp này nhưng không có form: để nguyên cho trang Liên hệ bên trong lấy
    function takePrefill(form) {
      if (!form) return null;
      try { const v = JSON.parse(sessionStorage.getItem('contact-prefill')); sessionStorage.removeItem('contact-prefill'); return v; } catch (_) { return null; }
    }
    // #endregion contact-prefill
    const prefill = takePrefill(contactForm);
    if (prefill) {
      const topicBox = document.getElementById('contact-topic');
      if ([...topicBox.options].some(o => o.value === prefill.topic)) topicBox.value = prefill.topic; // a topic no longer offered keeps the first one
      document.getElementById('contact-message').value = prefill.message;
      document.getElementById('contact-name')?.focus({ preventScroll: true });
      if (contactForm.getBoundingClientRect().top > innerHeight / 2) contactForm.scrollIntoView(); // điện thoại: form nằm dưới phần hỏi đáp
    }

    async function handleContactSubmit(event) {
      event.preventDefault();
      if (location.pathname.startsWith('/admin/')) return showToast('Đây là bản xem trước nên không gửi lời nhắn'); // the preview in the admin page
      const form = document.getElementById('quick-contact-form');
      const name = document.getElementById('contact-name').value.trim();
      const contactInfo = document.getElementById('contact-email').value.trim();
      const topic = document.getElementById('contact-topic').value;

      const message = document.getElementById('contact-message').value.trim();
      const successBox = document.getElementById('contact-success-box');
      const successDetail = document.getElementById('contact-success-detail');
      const successTitle = document.getElementById('contact-success-title');
      const btn = form.querySelector('button[type="submit"]');
      const btnLabel = btn.querySelector('span');
      const oldLabel = btnLabel.textContent;

      btn.disabled = true;
      btnLabel.textContent = 'Đang gửi...';
      let res = null;
      try {
        res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name, contact: contactInfo, topic, message,
            website: form.elements.website?.value || '',
            token: form.querySelector('[name="cf-turnstile-response"]')?.value || '',
          }),
        });
      } catch { /* offline, or opened without the Cloudflare function: fall back to the email app below */ }
      btn.disabled = false;
      btnLabel.textContent = oldLabel;

      if (res?.ok) {
        form.reset();
        window.turnstile?.reset();
        successTitle.textContent = 'Đã gửi lời nhắn!';
        successDetail.textContent = `Cảm ơn ${name}! ${site.owner || 'MạnhNT'} sẽ phản hồi qua ${contactInfo} sớm nhất có thể.`;
        successBox.classList.remove('hidden');
        showToast('Đã gửi lời nhắn thành công');
        return;
      }
      // 404/405: function not deployed — otherwise it is a real error the visitor can fix or retry
      if (!site.email || (res && ![404, 405].includes(res.status))) {
        const data = (await res?.json().catch(() => null)) || {};
        window.turnstile?.reset();
        successBox.classList.add('hidden');
        showToast(data.error || 'Chưa gửi được lời nhắn. Vui lòng thử lại.', 'error');
        return;
      }

      // fallback: the message goes out through the visitor's own email app
      const subject = `[manh.info.vn] ${topic} — ${name}`;
      const body = `${message}\n\n---\nHọ tên: ${name}\nLiên hệ: ${contactInfo}\nChủ đề: ${topic}`;
      (host || window).location.href = `mailto:${site.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      successTitle.textContent = 'Đã mở ứng dụng email để gửi lời nhắn!';
      successDetail.textContent = `Cảm ơn ${name}! Hãy bấm Gửi trong ứng dụng email vừa mở. Nếu máy chưa cài ứng dụng email, bạn gửi trực tiếp tới ${site.email}.`;
      successBox.classList.remove('hidden');
      showToast('Đã mở ứng dụng email với nội dung lời nhắn');
    }

    /* ---------------------------------------------------------------------
       10. YÊU CẦU NHẬN TÀI NGUYÊN / BIỂU MẪU MIỄN PHÍ
    --------------------------------------------------------------------- */
    // topic, message and toast come with the button (src/render/blocks.js resources)
    function requestResource(resourceName, el) {
      const { topic = '', message = resourceName, toast = resourceName } = el?.dataset || {};
      try {
        sessionStorage.setItem('contact-prefill', JSON.stringify({ topic, message }));
      } catch (_) { /* private mode: the contact page just opens empty */ }
      showToast(toast);
      (host || window).location.hash = '#lien-he';
    }

    // khung ngoài: nạp vào iframe trang của #mục hiện tại; trang cũ mờ đi rồi trang mới trồi lên (css: is-leaving / is-entering)
    if (frame) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let shown = (frame.getAttribute('src') || '').split('#')[0]; // set by main.js from the #section
      let shownHash = location.hash, leaveTimer = 0;
      const load = (url) => { try { frame.contentWindow.location.replace(url); } catch (_) { frame.src = url; } }; // replace: the hash change is the only history entry
      // a page with unsaved work (PDF Pro) cancels "beforeunload". Asked here, before anything fades or moves: the browser's own question
      // comes too late, and "stay" left an empty frame under the wrong address
      const mayLeave = () => {
        try {
          const w = frame.contentWindow;
          if (w.dispatchEvent(new w.Event('beforeunload', { cancelable: true }))) return true;
          if (!window.confirm('Trang này còn việc đang làm, rời đi là mất. Bạn vẫn muốn rời đi?')) return false;
          w.MNT.leaveOk = true; // answered: js/pdf-pro.js lets go, so the browser does not ask again
        } catch (_) { /* file://: the page inside cannot be reached, the browser asks */ }
        return true;
      };
      const baseTitle = document.title;
      // tab title follows the section ("Dự án — MạnhNT"); the plain address keeps the site title
      const setTitle = () => { try { document.title = homeKey(location.hash) && frame.contentDocument.title || baseTitle; } catch (_) {} };
      const show = (animate) => {
        const page = HOME_PAGES[homeKey(location.hash) || startKey];
        if (!page) { // the news of the home page: the frame lets go of the page it held
          if (shown && !mayLeave()) return history.replaceState(history.state, '', shownHash);
          clearTimeout(leaveTimer);
          if (shown) load('about:blank');
          shown = ''; shownHash = location.hash;
          document.title = baseTitle;
          return document.documentElement.classList.add('news-on');
        }
        const sub = homeSub(location.hash);
        const url = new URL(page, location.href).href + (sub ? '#' + encodeURIComponent(sub) : '');
        if (page === shown) {
          shownHash = location.hash;
          setTitle();
          const w = frame.contentWindow;
          if (w.location.href !== 'about:blank' && hashText(w.location.hash) !== sub) w.location.replace(url.split('#')[0] + '#' + encodeURIComponent(sub)); // absolute: a relative URL would resolve against this page
          return;
        }
        if (animate && !mayLeave()) return history.replaceState(history.state, '', shownHash || location.pathname + location.search);
        shown = page;
        shownHash = location.hash;
        document.documentElement.classList.remove('news-on');
        clearTimeout(leaveTimer);
        if (!animate || calm) return load(url);
        frame.classList.remove('is-entering');
        frame.classList.add('is-leaving');
        leaveTimer = setTimeout(() => load(url), 220);
      };
      frame.addEventListener('load', () => {
        setTitle();
        frame.classList.remove('is-leaving', 'is-entering');
        void frame.offsetWidth; // restart the enter animation
        if (!calm) frame.classList.add('is-entering');
        // the particles follow the mouse over the page inside the frame too
        try { frame.contentWindow.addEventListener('mousemove', (e) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY }))); } catch (_) {}
      });
      frame.addEventListener('animationend', () => frame.classList.remove('is-entering'));
      show(false);
      window.addEventListener('hashchange', () => show(true));
    }

    if (!frame) { openWindowFromAddress(); window.addEventListener('hashchange', openWindowFromAddress); }

    // Nút Chia sẻ ở chân trang: gửi link file của mục đang xem (ứng dụng chat đọc ảnh xem trước ở đó, người bấm vào được đưa về /#mục)
    async function shareCurrentPage() {
      const key = homeKey(location.hash) || startKey, sub = homeSub(location.hash);
      const url = key === '/' || key === 'gioi-thieu' ? location.href.split('#')[0] + (site.news && key !== '/' ? '#' + key : '')
        : new URL(HOME_PAGES[key].replace(/\.html$/, ''), location.href).href + (sub ? '#' + encodeURIComponent(sub) : '');
      if (navigator.share) {
        try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      copyToClipboard(url, 'Đã chép link trang này');
    }

    // Các hàm được gọi từ thuộc tính onclick/onsubmit… trong index.html và các trang mục
    // Nút trong HTML ghi việc cần làm ở data-action (CSP chặn onclick="..." viết thẳng trong HTML)
    const ACTIONS = {
      coffee: (cups) => { if (cups) selectCoffeeCups(cups); openCoffeeModal(); },
      info: (msg) => showToast(msg, 'info'),
      share: () => shareCurrentPage(),
      close: (id, el) => { closeModal(id); if (el.dataset.toast) showToast(el.dataset.toast); },
      copy: (text, el) => copyToClipboard(el.dataset.copyFrom ? document.getElementById(el.dataset.copyFrom).textContent.trim() : text, el.dataset.toast),
      top: () => window.scrollTo({ top: 0, behavior: 'smooth' }),
      resource: (name, el) => requestResource(name, el),
      filter: (category, el) => filterProjects(category, el),
      project: (key) => openProjectModal(key),
      article: (key) => openArticleModal(key),
      faq: (_, el) => toggleFaq(el),
    };
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el || !Object.hasOwn(ACTIONS, el.dataset.action)) return;
      if (el.tagName === 'A') e.preventDefault(); // these links are href="#" placeholders: stay on the page
      ACTIONS[el.dataset.action](el.dataset.arg, el);
    });
    // ô "số ly khác" trong hộp mời cà phê
    document.addEventListener('input', (e) => { const n = e.target.matches?.('[data-coffee-custom]') && window.MNT.typedCups(e.target); if (n) { selectCoffeeCups(n); openCoffeeModal(); } });
    document.addEventListener('change', (e) => { if (e.target.matches?.('[data-coffee-custom]')) window.MNT.settleCups(e.target, selectedCups, showToast); });
    // ảnh QR không tải được (mất mạng, VietQR lỗi): đổi sang ảnh dự phòng; lỗi ảnh không nổi bọt nên nghe ở pha capture
    const useFallback = (img) => { const u = img.dataset?.fallback; if (u && img.getAttribute('src') !== u) img.src = u; };
    document.addEventListener('error', (e) => useFallback(e.target), true);
    document.querySelectorAll('img[data-fallback]').forEach(img => { if (img.complete && !img.naturalWidth) useFallback(img); }); // failed before this script ran
    contactForm?.addEventListener('submit', handleContactSubmit);
    Object.assign(window, { closeModal, showToast }); // pdf-pro.js, ho-tro-tai.js, tien-ich-vbhc.js, doc-van-ban.js
  }

  document.addEventListener('DOMContentLoaded', initHome);
})();
