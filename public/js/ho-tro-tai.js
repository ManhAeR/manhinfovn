/* JS riêng của trang tải video (tools/ho-tro-tai/), chạy sau home.js.
   Nạp sau js/main.js (defer). */
(function () {
  const { site } = window.MNT;

  /* ======================================================================
     TRANG HỖ TRỢ TẢI VIDEO — tools/ho-tro-tai/index.html (khung giống index.html, data-tool="ho-tro-tai")
     ====================================================================== */
  // #region video-helpers (pure functions, checked by tests/video-tool.test.mjs)
  // same link patterns as the Windows app (YTB-TT-Download/app.py: YT_RE, TT_RE, FB_RE)
  const VIDEO_PLATFORMS = [
    { name: 'YouTube', re: /^https?:\/\/([a-z0-9-]+\.)*(youtube\.com|youtu\.be)\/\S+/i, note: 'chọn chất lượng từ 360p đến 4K hoặc lấy riêng MP3.', oembed: 'https://www.youtube.com/oembed?format=json&url=' },
    { name: 'TikTok', re: /^https?:\/\/([a-z0-9-]+\.)*tiktok\.com\/\S+/i, note: 'tải bản không logo.', oembed: 'https://www.tiktok.com/oembed?url=' },
    // Facebook oEmbed needs an app token: no preview
    { name: 'Facebook', re: /^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.watch|fb\.com)\/\S+/i, note: 'tải bản SD/HD; video riêng tư dùng nút "Tải video FB riêng tư".' },
  ];
  // shared text often wraps the link in other words ("Xem video này https://vt.tiktok.com/...")
  function videoLinkIn(text) {
    // "(https://youtu.be/abc)." in a chat: the closing marks are not part of the link (no video link of these sites ends in one)
    const url = (String(text).match(/https?:\/\/\S+/i) || [''])[0].replace(/[.,;:!?)\]}'"»…]+$/u, '');
    const platform = VIDEO_PLATFORMS.find(p => p.re.test(url)) || null;
    return platform ? { url, platform } : null;
  }
  // newest published release of the Windows app (the repo also holds other projects)
  function pickVideoRelease(list) {
    for (const r of Array.isArray(list) ? list : []) {
      if (!r || r.draft || r.prerelease) continue;
      const assets = Array.isArray(r.assets) ? r.assets : [];
      const zip = assets.find(a => /^ManhNT-Video-Downloader-v\d+(\.\d+)*\.zip$/.test(a.name || ''));
      if (!zip || !/^https:\/\/github\.com\//.test(zip.browser_download_url || '')) continue;
      const sha = assets.find(a => a.name === zip.name + '.sha256' && /^https:\/\/github\.com\//.test(a.browser_download_url || ''));
      return { version: zip.name.match(/v(\d+(\.\d+)*)\.zip$/)[1], url: zip.browser_download_url, size: zip.size || 0, date: r.published_at || '', sha: sha ? sha.browser_download_url : '' };
    }
    return null;
  }
  // #endregion video-helpers

  // runs after initHome(): the page reuses the home header, footer, coffee modal and toast
  function initVideoTool() {
    const input = document.getElementById('vd-url');
    const out = document.getElementById('vd-result');
    const preview = document.getElementById('vd-preview');
    const historyBox = document.getElementById('vd-history');
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

    /* 1. Lịch sử link: chỉ lưu trên máy này (localStorage), tối đa 5 link */
    const HISTORY_KEY = 'vd-history';
    const loadHistory = () => {
      try { const h = JSON.parse(localStorage.getItem(HISTORY_KEY)); return Array.isArray(h) ? h.filter(u => typeof u === 'string' && videoLinkIn(u)).slice(0, 5) : []; } catch (_) { return []; }
    };
    const storeHistory = (h) => { try { h.length ? localStorage.setItem(HISTORY_KEY, JSON.stringify(h)) : localStorage.removeItem(HISTORY_KEY); } catch (_) { /* private mode */ } renderHistory(); };
    function renderHistory() {
      const h = loadHistory();
      historyBox.replaceChildren();
      historyBox.classList.toggle('hidden', !h.length);
      if (!h.length) return;
      historyBox.append(el('span', 'text-xs text-slate-500 dark:text-slate-400 mr-1', 'Link gần đây:'));
      for (const u of h) {
        const b = el('button', 'max-w-[16rem] truncate px-3 py-1 rounded-full text-xs bg-slate-900/[0.05] hover:bg-rose-500/15 dark:bg-white/10 dark:hover:bg-rose-500/20 text-slate-700 dark:text-slate-200 transition-all', u.replace(/^https?:\/\/(www\.)?/, ''));
        b.type = 'button'; b.title = u;
        b.addEventListener('click', () => { input.value = u; check(); });
        historyBox.append(b);
      }
      const clear = el('button', 'px-3 py-1 rounded-full text-xs text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 underline', 'Xóa lịch sử');
      clear.type = 'button';
      clear.addEventListener('click', () => storeHistory([]));
      historyBox.append(clear);
    }

    /* 2. Báo link lỗi: gửi về Telegram qua form liên hệ sẵn có (/api/contact) */
    const reported = new Set();
    async function report(link, btn) {
      if (location.pathname.startsWith('/admin/')) return showToast('Đây là bản xem trước nên không gửi báo lỗi', 'info'); // the preview in the admin page
      btn.disabled = true;
      let ok = false, msg = '';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Báo lỗi trang tải video', contact: '(không để lại)', topic: 'Báo lỗi tải video', message: `Nền tảng: ${link.platform.name}\nLink: ${link.url}`, website: '',
            token: document.querySelector('#vd-turnstile [name="cf-turnstile-response"]')?.value || '' }),
        });
        ok = res.ok;
        if (!ok) msg = (await res.json().catch(() => ({}))).error || '';
      } catch (_) { /* offline or no Worker (local test server) */ }
      window.turnstile?.reset(); // a token is good for one send only
      if (ok) { reported.add(link.url); btn.textContent = 'Đã báo lỗi, cảm ơn bạn!'; showToast(`Đã gửi link lỗi cho ${site.owner || 'MạnhNT'}, cảm ơn bạn!`); }
      else { btn.disabled = false; showToast(msg || (site.email ? `Chưa gửi được. Bạn gửi link qua email ${site.email} giúp mình nhé.` : 'Chưa gửi được. Bạn thử lại sau nhé.'), 'error'); }
    }

    /* 3. Xem trước video bằng oEmbed chính thức (YouTube, TikTok cho phép gọi thẳng từ trình duyệt) */
    let previewSeq = 0;
    async function showPreview(link) {
      const my = ++previewSeq;
      preview.replaceChildren();
      preview.classList.add('hidden');
      if (!link.platform.oembed) return;
      let data = null;
      try {
        const res = await fetch(link.platform.oembed + encodeURIComponent(link.url), { signal: AbortSignal.timeout(8000) });
        if (res.ok) data = await res.json();
      } catch (_) { /* network error or timeout: say so below */ }
      if (my !== previewSeq) return; // a newer link was checked meanwhile
      preview.classList.remove('hidden');
      if (!data) {
        preview.append(el('p', 'text-xs text-slate-500 dark:text-slate-400', 'Không xem trước được: video có thể đã bị xóa, đang để riêng tư, hoặc link chưa đúng.'));
        return;
      }
      const card = el('div', 'flex flex-col sm:flex-row gap-4 p-3 rounded-2xl bg-white/70 dark:bg-white/5 border border-slate-200 dark:border-white/10');
      const thumb = typeof data.thumbnail_url === 'string' && /^https:\/\//.test(data.thumbnail_url) ? data.thumbnail_url : '';
      const player = (String(data.html || '').match(/https:\/\/www\.tiktok\.com\/player\/v1\/\d+/) || [''])[0];
      if (thumb) {
        const img = el('img', 'w-full sm:w-48 aspect-video object-cover rounded-xl bg-slate-200 dark:bg-white/10');
        img.src = thumb; img.alt = 'Ảnh bìa video'; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
        card.append(img);
      } else if (player) {
        // TikTok gives no thumbnail here: show its official embed player (muted, no autoplay)
        const f = el('iframe', 'w-full sm:w-[260px] h-[460px] rounded-xl border-0 bg-black');
        f.src = player + '?autoplay=0&muted=1&description=1'; f.title = 'Trình phát TikTok'; f.loading = 'lazy';
        f.allow = 'encrypted-media; fullscreen; picture-in-picture';
        card.append(f);
      }
      const info = el('div', 'min-w-0 text-sm');
      info.append(el('p', 'font-semibold text-slate-900 dark:text-white break-words', data.title || `Video ${link.platform.name}`));
      if (data.author_name) info.append(el('p', 'mt-1 text-xs text-slate-500 dark:text-slate-400', data.author_name));
      card.append(info);
      preview.append(card);
    }

    function check() {
      const raw = input.value.trim();
      const link = videoLinkIn(raw);
      out.replaceChildren();
      out.className = 'mt-3 text-sm ' + (link ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300');
      if (!link) {
        previewSeq++; preview.replaceChildren(); preview.classList.add('hidden');
        out.textContent = !raw ? 'Bạn dán link video vào ô trên nhé.' : 'Chưa nhận ra link. Phần mềm nhận link YouTube, TikTok và Facebook (bắt đầu bằng https://).';
        return;
      }
      if (link.url !== raw) input.value = link.url;
      out.append(el('span', null, `Link ${link.platform.name} hợp lệ. Dán link này vào phần mềm để tải: ${link.platform.note} `));
      const rep = el('button', 'underline text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 disabled:no-underline disabled:cursor-default', reported.has(link.url) ? 'Đã báo lỗi, cảm ơn bạn!' : 'Link này tải không được? Báo cho MạnhNT');
      rep.type = 'button'; rep.disabled = reported.has(link.url);
      rep.addEventListener('click', () => report(link, rep));
      out.append(rep);
      storeHistory([link.url, ...loadHistory().filter(u => u !== link.url)].slice(0, 5));
      showPreview(link);
    }
    document.getElementById('vd-check').addEventListener('submit', (e) => { e.preventDefault(); check(); });

    /* 4. Nút Dán: đọc clipboard (trình duyệt sẽ hỏi quyền; Firefox không cho trang web đọc) */
    document.getElementById('vd-paste').addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) { showToast('Bộ nhớ tạm đang trống. Bạn sao chép link video trước nhé.', 'info'); return; }
        input.value = text.trim(); check();
      } catch (_) {
        input.focus();
        showToast('Trình duyệt chưa cho đọc bộ nhớ tạm. Bạn bấm vào ô rồi nhấn Ctrl + V (điện thoại: giữ ngón tay → Dán).', 'info');
      }
    });

    /* 5. Bản cài mới nhất trên GitHub Releases (chưa có thì giữ nút Liên hệ nhận bản cài) */
    (async () => {
      const KEY = 'vd-release';
      let rel;
      try { rel = JSON.parse(sessionStorage.getItem(KEY) || 'undefined'); } catch (_) { rel = undefined; }
      if (rel === undefined) {
        try {
          const res = await fetch('https://api.github.com/repos/ManhAeR/cac-du-an-cua-toi/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json' } });
          if (!res.ok) return; // rate limit (60 lượt/giờ mỗi IP) or GitHub down: keep the contact button
          rel = pickVideoRelease(await res.json());
          try { sessionStorage.setItem(KEY, JSON.stringify(rel)); } catch (_) {}
        } catch (_) { return; }
      }
      if (!rel) return;
      const btn = document.getElementById('vd-download');
      const info = document.getElementById('vd-release');
      btn.href = rel.url;
      btn.querySelector('svg, i')?.replaceWith(Object.assign(document.createElement('i'), { className: 'w-4 h-4' }));
      btn.querySelector('i').setAttribute('data-lucide', 'download');
      lucide.createIcons();
      btn.querySelector('span').textContent = `Tải bản ${rel.version}` + (rel.size ? ` (${(rel.size / 1048576).toFixed(1)} MB)` : '');
      const d = rel.date ? new Date(rel.date) : null;
      info.replaceChildren(el('span', null, 'File ZIP cho Windows 10/11 64-bit' + (d && !isNaN(d) ? ` · phát hành ${d.toLocaleDateString('vi-VN')}` : '')));
      if (rel.sha) {
        const a = el('a', 'underline hover:text-rose-600', 'mã SHA-256 để kiểm tra file');
        a.href = rel.sha; a.rel = 'noopener';
        info.append(' · ', a);
      }
      info.classList.remove('hidden');
    })();

    /* 6. Ứng dụng cài lên màn hình chính (PWA): nhận link khi bấm Chia sẻ từ app YouTube/TikTok/Facebook */
    const params = new URLSearchParams(location.search);
    const shared = ['url', 'text', 'title'].map(k => params.get(k)).find(v => v && videoLinkIn(v));
    if (shared) {
      input.value = shared;
      history.replaceState(null, '', location.pathname + location.hash);
      check();
    }
    if ('serviceWorker' in navigator && location.protocol !== 'file:' && !location.pathname.startsWith('/admin/')) navigator.serviceWorker.register('sw.js').catch(() => { /* no offline copy, page still works */ });

    renderHistory();
  }

  document.addEventListener('DOMContentLoaded', initVideoTool);
})();
