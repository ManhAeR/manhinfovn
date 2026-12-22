/* JS riêng của trang hướng dẫn (src/huong-dan-su-dung.html).
   Nạp sau js/main.js (defer); phần dùng chung lấy từ window.MNT. */
(function () {
  const { setSiteTheme, initCoffee } = window.MNT;

  /* ======================================================================
     HƯỚNG DẪN SỬ DỤNG — src/huong-dan-su-dung.html
     ====================================================================== */
  function initGuide() {
    (() => {
      'use strict';
      const $ = (s) => document.querySelector(s);
      const $$ = (s) => Array.from(document.querySelectorAll(s));

      /* 1. FLOATING TOAST */
      function showToast(msg) {
        const el = document.createElement('div');
        el.className = 'toast-pill';
        el.textContent = msg;
        $('#toastWrap').appendChild(el);
        setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, 2600);
      }
      initCoffee(showToast);

      /* Theme: shared site theme (setSiteTheme) — this page only syncs its sun/moon icons */
      const syncThemeIcons = () => { const t = document.documentElement.getAttribute('data-theme'); $('#icoSun').classList.toggle('hidden', t === 'light'); $('#icoMoon').classList.toggle('hidden', t === 'dark'); };
      syncThemeIcons(); document.addEventListener('site-theme', syncThemeIcons);
      $('#themeToggle').addEventListener('click', () => setSiteTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
      $('#printBtn').addEventListener('click', () => window.print());

      /* 3. VIETNAMESE ACCENT-INSENSITIVE HELPERS */
      function stripVN(str) {
        return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
      }
      function slugifyVN(str) {
        return stripVN(str).replace(/[^a-z0-9\s_-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
      }

      /* 4. LIVE SEARCH (Shortcuts "/" and "Esc") */
      const searchInput = $('#searchInput');
      const searchCount = $('#searchCount');
      const searchClear = $('#searchClear');
      const sections = $$('.searchable-section');
      const scenarios = $$('#scenarioGrid .scenario-card');
      const faqs = $$('.faq-item');

      // answers the search opened are closed again with it; ones the reader opened stay
      const closeAuto = (f) => { if (f.dataset.auto) { delete f.dataset.auto; f.classList.remove('open'); } };
      function runSearch() {
        const q = stripVN(searchInput.value.trim());
        searchClear.classList.toggle('hidden', !q);
        if (!q) {
          sections.forEach(s => s.classList.remove('hidden'));
          scenarios.forEach(c => c.classList.remove('hidden'));
          faqs.forEach(f => { f.classList.remove('hidden'); closeAuto(f); });
          searchCount.classList.add('hidden');
          $('#noSearchResult').classList.add('hidden');
          return;
        }
        const terms = q.split(/\s+/).filter(Boolean);
        const match = (txt) => { const n = stripVN(txt); return terms.every(t => n.includes(t)); };
        let hits = 0;
        scenarios.forEach(c => c.classList.toggle('hidden', !match(c.textContent + ' ' + (c.dataset.keywords || ''))));
        // questions first: one that matches by its keywords keeps its section on screen
        faqs.forEach(f => {
          const ok = match(f.textContent + ' ' + (f.dataset.keywords || ''));
          f.classList.toggle('hidden', !ok);
          if (!ok) closeAuto(f);
          else if (!f.classList.contains('open')) { f.classList.add('open'); f.dataset.auto = '1'; }
        });
        sections.forEach(sec => {
          const ok = match(sec.textContent) || !!sec.querySelector('.faq-item:not(.hidden)');
          sec.classList.toggle('hidden', !ok);
          if (ok) hits++;
        });
        hits += scenarios.filter(c => !c.classList.contains('hidden')).length; // a matching scenario card is a result too
        searchCount.textContent = `${hits} mục`;
        searchCount.classList.remove('hidden');
        $('#noSearchResult').classList.toggle('hidden', hits > 0);
      }

      searchInput.addEventListener('input', runSearch);
      searchClear.addEventListener('click', () => { searchInput.value = ''; runSearch(); searchInput.focus(); });
      window.addEventListener('keydown', (e) => {
        if (e.key === '/' && document.activeElement !== searchInput && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
          e.preventDefault(); searchInput.focus(); searchInput.select();
        } else if (e.key === 'Escape' && document.activeElement === searchInput) {
          searchInput.value = ''; runSearch(); searchInput.blur();
        }
      });

      /* 5. SCENARIO QUICK-JUMP + PULSE */
      scenarios.forEach(btn => btn.addEventListener('click', () => {
        const target = document.getElementById(btn.dataset.target);
        if (!target) return;
        target.classList.remove('hidden');
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        target.classList.remove('highlight-pulse');
        void target.offsetWidth;
        target.classList.add('highlight-pulse');
        setTimeout(() => target.classList.remove('highlight-pulse'), 1800);
      }));

      /* 6. SCROLL-SPY FOR SIDEBAR & MOBILE PILLS */
      const tocLinks = $$('.toc-link');
      const tocPills = $$('.toc-pill');
      const setActiveToc = (id) => {
        tocLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
        tocPills.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + id));
      };
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
          entries.forEach(en => { if (en.isIntersecting) setActiveToc(en.target.id); });
        }, { rootMargin: '-18% 0px -65% 0px', threshold: 0.01 });
        sections.forEach(s => io.observe(s));
      }

      /* 7. INTERACTIVE WIDGET: BATCH RENAME SIMULATOR */
      const wOrig = $('#wOrigName'), wPat = $('#wPattern'), wStart = $('#wStart'), wPad = $('#wPad'), wRes = $('#wResult');
      function updateRenamePreview() {
        const base = slugifyVN(wOrig.value.replace(/\.[^/.]+$/, '')) || 'anh';
        const pat = wPat.value.trim() || '{ten}';
        const stt = String(wStart.value === '' ? 1 : Math.max(0, parseInt(wStart.value, 10) || 0)).padStart(parseInt(wPad.value, 10) || 2, '0');
        const d = new Date();
        const ngay = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const out = pat
          .replace(/\{ten\}/gi, base)
          .replace(/\{stt\}/gi, stt)
          .replace(/\{rong\}/gi, '1200')
          .replace(/\{cao\}/gi, '800')
          .replace(/\{ngay\}/gi, ngay);
        wRes.textContent = `${slugifyVN(out) || 'anh'}.webp`;
      }
      $$('.var-chip').forEach(btn => btn.addEventListener('click', () => {
        const v = btn.dataset.var, cur = wPat.value;
        wPat.value = cur ? (cur.endsWith('-') || cur.endsWith('_') ? cur + v : cur + '-' + v) : v;
        updateRenamePreview(); wPat.focus();
      }));
      [wOrig, wPat, wStart, wPad].forEach(el => el.addEventListener('input', updateRenamePreview));
      updateRenamePreview();

      /* 8. INTERACTIVE TAB 3 MODE SUB-TABS */
      $$('.ptab-btn').forEach(btn => btn.addEventListener('click', () => {
        $$('.ptab-btn').forEach(b => b.classList.toggle('active', b === btn));
        $$('.ptab-panel').forEach(p => p.classList.toggle('active', p.id === btn.dataset.ptab));
      }));

      /* 9. FAQ ACCORDION & 1-CLICK COPY COMMANDS (document.execCommand) */
      $$('.faq-q').forEach(btn => btn.addEventListener('click', () => {
        const f = btn.closest('.faq-item');
        f.classList.toggle('open'); delete f.dataset.auto;
      }));
      // Clipboard API first; execCommand signals failure through its return value, not an exception
      $$('.copy-cmd-btn').forEach(btn => btn.addEventListener('click', async () => {
        // data-copy-from: copy a long block (e.g. the PowerShell script) from the element with that id
        const txt = btn.dataset.copy || document.getElementById(btn.dataset.copyFrom || '')?.textContent || '';
        let ok = false;
        try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {
          const ta = document.createElement('textarea');
          ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select();
          try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
          ta.remove();
        }
        showToast(ok ? (txt.length > 80 ? 'Đã sao chép đoạn lệnh' : 'Đã sao chép: ' + txt) : 'Không thể tự sao chép, vui lòng bôi đen để copy.');
      }));
    })();
  }

  document.addEventListener('DOMContentLoaded', initGuide);
})();
