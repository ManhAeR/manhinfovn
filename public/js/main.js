/* JS dùng chung cho cả 3 trang.
   Nạp trong <head> (không defer): cấu hình Tailwind + theme của trang chủ phải chạy trước khi trang được vẽ.
   Phần còn lại chạy khi DOM sẵn sàng, theo <html data-page="home|studio|guide"> (trang tools/ho-tro-tai dùng data-page="home" + data-tool). */
(function () {
  const page = document.documentElement.dataset.page;

  /* ======================================================================
     TRANG CHỦ — chạy ngay trong <head>
     ====================================================================== */
  if (page === 'home') {
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ['"Be Vietnam Pro"', '"Plus Jakarta Sans"', 'sans-serif'],
            display: ['"Plus Jakarta Sans"', '"Be Vietnam Pro"', 'sans-serif'],
          },
          colors: {
            brand: {
              50: '#eef2ff',
              100: '#e0e7ff',
              500: '#6366f1',
              600: '#4f46e5',
              700: '#4338ca',
            }
          },
          animation: {
            'blob': 'blob 12s infinite',
          },
          keyframes: {
            blob: {
              '0%': { transform: 'translate(0px, 0px) scale(1)' },
              '33%': { transform: 'translate(30px, -40px) scale(1.08)' },
              '66%': { transform: 'translate(-20px, 20px) scale(0.95)' },
              '100%': { transform: 'translate(0px, 0px) scale(1)' },
            }
          }
        }
      }
    };
  }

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
  };
  let homeHost = null; // window của home.html khi trang này đang nằm trong iframe của nó
  try { if (window.parent !== window && window.parent.document.getElementById('home-frame')) homeHost = window.parent; } catch (_) { /* file://: the documents can't reach each other */ }
  if (homeHost) document.documentElement.classList.add('in-home-frame'); // css: hide the tool's own header/footer, the frame has them
  const homeKey = (hash) => { try { const k = decodeURIComponent(hash.slice(1)); return Object.prototype.hasOwnProperty.call(HOME_PAGES, k) ? k : null; } catch (_) { return null; } };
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

  /* ======================================================================
     PDF PRO — tools/pdf-pro/index.html (khung giống home.html, data-tool="pdf-pro")
     Chạy sau initHome(): dùng chung thanh trên, chân trang, Mời cà phê, theme và toast của trang chủ.
     ====================================================================== */
  // #region pdf-helpers (pure functions, checked by tests/pdf-pro.test.mjs)
  // "1-3, 4-6, 7-" → [[1, 3], [4, 6], [7, total]]; parts outside 1..total or unreadable are skipped
  function pdfParseRanges(text, total) {
    const out = [];
    for (const part of String(text || '').split(',').map(s => s.trim()).filter(Boolean)) {
      const m = /^(\d+)\s*(?:(-)\s*(\d*))?$/.exec(part);
      if (!m) continue;
      const a = Math.max(1, +m[1]);
      const b = m[2] ? (m[3] === '' ? total : Math.min(total, +m[3])) : a;
      if (a <= b && a <= total) out.push([a, b]);
    }
    return out;
  }
  // A point and an angle as the reader sees the page (after its /Rotate) → page coordinates for pdf-lib.
  // box: the page's visible box {x, y, width, height} before rotation; rotation: the page's /Rotate.
  function pdfToPageSpace(rotation, box, vx, vy, angle = 0) {
    const r = ((rotation % 360) + 360) % 360;
    let x = vx, y = vy;
    if (r === 90) { x = box.width - vy; y = vx; }
    else if (r === 180) { x = box.width - vx; y = box.height - vy; }
    else if (r === 270) { x = vy; y = box.height - vx; }
    return { x: box.x + x, y: box.y + y, rotate: angle + r };
  }
  // the page size the reader sees
  function pdfVisualSize(rotation, box) {
    return ((rotation % 360) + 360) % 180 ? [box.height, box.width] : [box.width, box.height];
  }
  // page size (pt) for a page made from an image of w × h px; mode: a4-auto | a4-v | a4-h | orig
  function pdfImagePageSize(mode, w, h, marginPt) {
    const A4W = 595.28, A4H = 841.89;
    if (mode === 'a4-v') return [A4W, A4H];
    if (mode === 'a4-h') return [A4H, A4W];
    if (mode === 'orig') return [w * 0.75 + marginPt * 2, h * 0.75 + marginPt * 2]; // 96 DPI, like the image shown at 100 %
    return w > h ? [A4H, A4W] : [A4W, A4H];
  }
  // #endregion pdf-helpers

  function initPdfPro() {
    'use strict';
    const $ = (id) => document.getElementById(id);
    const CDN = 'https://cdn.jsdelivr.net/npm/';
    const PDFJS = CDN + 'pdfjs-dist@3.11.174/';
    const A4 = [595.28, 841.89];
    const MM = 2.8346; // pt per mm
    const FONT = '"Be Vietnam Pro", Arial, sans-serif'; // canvas text (Vietnamese), same font as the site
    const toast = (msg, type) => window.showToast(msg, type === 'err' ? 'error' : type === 'info' ? 'info' : undefined);

    if (!window.pdfjsLib || !window.PDFLib) {
      $('empty-state').querySelector('h2').textContent = 'Không tải được thư viện PDF';
      $('empty-state').querySelector('p').textContent = 'Kiểm tra kết nối mạng rồi tải lại trang.';
      toast('Không tải được thư viện PDF. Kiểm tra kết nối mạng rồi tải lại trang.', 'err');
      return;
    }
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'build/pdf.worker.min.js';
    const openPdf = (bytes, password) => pdfjsLib.getDocument({
      data: bytes.slice(), password,
      cMapUrl: PDFJS + 'cmaps/', cMapPacked: true, standardFontDataUrl: PDFJS + 'standard_fonts/',
      isEvalSupported: false,
    }).promise;

    /* ---------- trạng thái ---------- */
    const state = {
      sources: new Map(), // id -> { id, name, type: 'pdf'|'image'|'blank'|'divider', pdfBytes, pdfDoc, encrypted, imgEl, orient, title, sub }
      pages: [],          // { uid, sourceId, sourceName, pageIndex, rotation, selected, splitPart, splitRatio, annotations, redactions, rev }
      lastSelectedIdx: -1,
      history: [],
      redoStack: [],
      gridClass: 'grid-md',
      giapLaiImg: null,
      camStream: null,
      camFacing: 'environment',
      camCapturedCount: 0,
    };
    let uidCounter = 1, revCounter = 1, effectsVersion = 0;
    const nextUid = () => 'pg_' + (uidCounter++) + '_' + Math.random().toString(36).slice(2, 6);
    const nextSrcId = (kind) => 'src_' + kind + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const clone = (v) => JSON.parse(JSON.stringify(v || []));
    const newPage = (src, pageIndex) => ({ uid: nextUid(), sourceId: src.id, sourceName: src.name, pageIndex, rotation: 0, selected: false, annotations: [], redactions: [], rev: 0 });
    const selectedIdx = () => state.pages.map((p, i) => p.selected ? i : -1).filter(i => i >= 0);
    const targetIdx = () => { const s = selectedIdx(); return s.length ? s : state.pages.map((_, i) => i); };
    const fileStem = (fallback) => ($('out-filename').value.trim() || fallback).replace(/[\\/:*?"<>|]+/g, '-');

    function showProgress(title, pct = 0, sub = 'Vui lòng chờ giây lát') {
      $('progress-overlay').classList.add('open');
      $('progress-title').textContent = title;
      $('progress-bar').style.width = Math.max(0, Math.min(100, pct)) + '%';
      $('progress-sub').textContent = sub;
    }
    const hideProgress = () => $('progress-overlay').classList.remove('open');
    const modalOpener = {};
    const openModal = (id) => {
      if (!$(id).classList.contains('open')) modalOpener[id] = document.activeElement;
      $(id).classList.add('open');
    };
    const closeModal = (id) => {
      $(id).classList.remove('open');
      // focus left inside a closed window would make the keyboard shortcuts think a text box is in use
      if ($(id).contains(document.activeElement)) (modalOpener[id]?.isConnected ? modalOpener[id] : document.activeElement).focus?.();
      if ($(id).contains(document.activeElement)) document.activeElement.blur();
    };

    /* ---------- tab cài đặt ---------- */
    document.querySelectorAll('#pdf-app .tab-btn').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('#pdf-app .tab-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
      document.querySelectorAll('#pdf-app .tab-pane').forEach(p => p.classList.toggle('hidden', p.id !== btn.dataset.tab));
    }));

    /* ---------- hoàn tác / làm lại ---------- */
    const snapshot = () => state.pages.map(p => ({ ...p, annotations: clone(p.annotations), redactions: clone(p.redactions) }));
    function pushHistory(snap = snapshot()) {
      state.history.push(snap);
      if (state.history.length > 30) state.history.shift();
      state.redoStack = [];
      updateHistoryButtons();
    }
    function updateHistoryButtons() {
      $('btn-undo').disabled = !state.history.length;
      $('btn-redo').disabled = !state.redoStack.length;
    }
    function undo() {
      if (!state.history.length) return;
      state.redoStack.push(state.pages);
      state.pages = state.history.pop();
      renderGrid(); updateHistoryButtons();
      toast('Đã hoàn tác', 'info');
    }
    function redo() {
      if (!state.redoStack.length) return;
      state.history.push(state.pages);
      state.pages = state.redoStack.pop();
      renderGrid(); updateHistoryButtons();
    }
    $('btn-undo').addEventListener('click', undo);
    $('btn-redo').addEventListener('click', redo);

    /* ---------- bộ cấu hình mẫu ---------- */
    const BUILTIN_PRESETS = {
      default: { scanFilter: 'none', bright: 0, contrast: 0, crop: 0, deskew: 0, simEnable: false, simColor: 'gray', simSkew: 0.8, simNoise: 18, nup: '1', pgnum: false, pgnumSkip: false, wm: false, normA4: false, addToc: false, compress: 'none', stripMeta: true },
      report: { scanFilter: 'none', bright: 0, contrast: 0, crop: 0, deskew: 0, simEnable: false, simColor: 'gray', simSkew: 0.8, simNoise: 18, nup: '1', pgnum: true, pgnumSkip: true, wm: false, normA4: true, addToc: true, compress: '150', stripMeta: true },
      scan_sim: { scanFilter: 'none', bright: 0, contrast: 5, crop: 0, deskew: 0, simEnable: true, simColor: 'gray', simSkew: 0.9, simNoise: 20, nup: '1', pgnum: false, pgnumSkip: false, wm: false, normA4: true, addToc: false, compress: '150', stripMeta: true },
    };
    const PRESET_KEY = 'pdf-pro-presets';
    function loadSavedPresets() {
      try { const v = JSON.parse(localStorage.getItem(PRESET_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; }
    }
    function storePresets(v) {
      try { localStorage.setItem(PRESET_KEY, JSON.stringify(v)); return true; } catch (_) { toast('Trình duyệt không cho lưu (chế độ ẩn danh?)', 'err'); return false; }
    }
    function currentSettings() {
      return {
        scanFilter: $('scan-filter-mode').value, bright: +$('scan-bright').value, contrast: +$('scan-contrast').value,
        crop: +$('scan-crop').value, deskew: +$('scan-deskew').value,
        simEnable: $('sim-scan-enable').checked, simColor: $('sim-scan-color').value, simSkew: +$('sim-scan-skew').value, simNoise: +$('sim-scan-noise').value,
        nup: $('nup-mode').value, pgnum: $('pgnum-enable').checked, pgnumSkip: $('pgnum-skip-first').checked, wm: $('wm-enable').checked,
        normA4: $('opt-norm-a4').checked, addToc: $('opt-add-toc').checked, compress: $('compress-mode').value, stripMeta: $('opt-strip-meta').checked,
      };
    }
    function applySettings(s) {
      const d = BUILTIN_PRESETS.default;
      s = { ...d, ...s };
      $('scan-filter-mode').value = s.scanFilter;
      $('scan-bright').value = s.bright; $('scan-contrast').value = s.contrast;
      $('scan-crop').value = s.crop; $('scan-deskew').value = s.deskew;
      $('sim-scan-enable').checked = !!s.simEnable;
      $('sim-scan-color').value = s.simColor; $('sim-scan-skew').value = s.simSkew; $('sim-scan-noise').value = s.simNoise;
      $('nup-mode').value = s.nup; $('pgnum-enable').checked = !!s.pgnum; $('pgnum-skip-first').checked = !!s.pgnumSkip;
      $('wm-enable').checked = !!s.wm; $('opt-norm-a4').checked = !!s.normA4; $('opt-add-toc').checked = !!s.addToc;
      $('compress-mode').value = s.compress; $('opt-strip-meta').checked = s.stripMeta !== false;
      syncRangeLabels(); toggleSimScanUI(); refreshThumbs();
    }
    function fillPresetSelect() {
      const sel = $('preset-select');
      while (sel.options.length > 3) sel.remove(3);
      Object.keys(loadSavedPresets()).forEach(k => sel.add(new Option('★ ' + k, 'custom:' + k)));
    }
    fillPresetSelect();
    $('preset-select').addEventListener('change', () => {
      const v = $('preset-select').value;
      const custom = v.startsWith('custom:');
      applySettings(custom ? loadSavedPresets()[v.slice(7)] || {} : BUILTIN_PRESETS[v] || BUILTIN_PRESETS.default);
      $('btn-del-preset').classList.toggle('hidden', !custom);
      toast('Đã áp dụng mẫu cài đặt');
    });
    $('btn-save-preset').addEventListener('click', () => {
      const name = (prompt('Đặt tên cho mẫu cài đặt mới:') || '').trim().slice(0, 60);
      if (!name) return;
      const saved = loadSavedPresets();
      saved[name] = currentSettings();
      if (!storePresets(saved)) return;
      fillPresetSelect();
      $('preset-select').value = 'custom:' + name;
      $('btn-del-preset').classList.remove('hidden');
      toast('Đã lưu mẫu: ' + name);
    });
    $('btn-del-preset').addEventListener('click', () => {
      const v = $('preset-select').value;
      if (!v.startsWith('custom:')) return;
      const saved = loadSavedPresets();
      delete saved[v.slice(7)];
      if (!storePresets(saved)) return;
      fillPresetSelect();
      $('preset-select').value = 'default';
      $('btn-del-preset').classList.add('hidden');
      toast('Đã xóa mẫu: ' + v.slice(7), 'info');
    });

    /* ---------- mật khẩu PDF ---------- */
    function askPassword(filename, retry) {
      return new Promise((resolve) => {
        $('pw-filename').textContent = (retry ? 'Mật khẩu chưa đúng. ' : '') + 'File: ' + filename;
        $('pw-input').value = '';
        openModal('password-modal');
        $('pw-input').focus();
        const done = (val) => {
          closeModal('password-modal');
          $('pw-form').onsubmit = null; $('pw-skip').onclick = null;
          resolve(val);
        };
        $('pw-form').onsubmit = (e) => { e.preventDefault(); done($('pw-input').value); };
        $('pw-skip').onclick = () => done(null);
      });
    }
    // open a PDF file with pdf.js, asking for the password when needed; null = skipped
    async function readPdfFile(f) {
      const bytes = new Uint8Array(await f.arrayBuffer());
      let password, tries = 0;
      for (;;) {
        try {
          const pdfDoc = await openPdf(bytes, password);
          const src = { id: nextSrcId('pdf'), name: f.name, type: 'pdf', pdfBytes: bytes, pdfDoc, encrypted: password !== undefined };
          state.sources.set(src.id, src);
          return src;
        } catch (err) {
          if (err?.name !== 'PasswordException') throw err;
          password = await askPassword(f.name, tries++ > 0);
          if (password === null) return null;
        }
      }
    }

    /* ---------- nạp file ---------- */
    const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
    const isHeic = (f) => /\.(heic|heif)$/i.test(f.name) || /hei[cf]/i.test(f.type);
    const isImage = (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp)$/i.test(f.name);
    async function handleFiles(fileList) {
      const files = Array.from(fileList || []).sort((a, b) => a.name.localeCompare(b.name, 'vi', { numeric: true }));
      if (!files.length) return;
      const snap = snapshot();
      let added = 0;
      try {
        for (let i = 0; i < files.length; i++) {
          const f = files[i];
          showProgress(`Đang mở (${i + 1}/${files.length}): ${f.name}`, Math.round(((i + 0.5) / files.length) * 100));
          try {
            if (isPdf(f)) {
              const src = await readPdfFile(f);
              if (!src) continue;
              for (let p = 0; p < src.pdfDoc.numPages; p++) state.pages.push(newPage(src, p));
              added += src.pdfDoc.numPages;
            } else if (isHeic(f)) {
              const heic2any = await loadScriptOnce(CDN + 'heic2any@0.0.4/dist/heic2any.min.js', 'heic2any');
              const out = await heic2any({ blob: f, toType: 'image/jpeg', quality: 0.92 });
              await addImageBlob(Array.isArray(out) ? out[0] : out, f.name);
              added++;
            } else if (isImage(f)) {
              await addImageBlob(f, f.name);
              added++;
            } else {
              toast(`Bỏ qua ${f.name}: chỉ nhận PDF và ảnh`, 'info');
            }
          } catch (e) {
            console.error(e);
            toast(`Không mở được ${f.name}: ${e?.message || 'file hỏng hoặc không đúng định dạng'}`, 'err');
          }
        }
      } finally {
        hideProgress();
      }
      if (added) {
        pushHistory(snap);
        renderGrid();
        toast(`Đã thêm ${added} trang`);
      }
    }
    async function addImageBlob(blob, name) {
      const url = URL.createObjectURL(blob);
      let img;
      try { img = await loadImage(url); } catch (e) { URL.revokeObjectURL(url); throw e; }
      const src = { id: nextSrcId('img'), name, type: 'image', imgEl: img, width: img.naturalWidth, height: img.naturalHeight };
      state.sources.set(src.id, src);
      state.pages.push(newPage(src, 0));
    }
    function loadImage(src) {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => rej(new Error('trình duyệt không đọc được ảnh này'));
        img.src = src;
      });
    }
    const pick = () => $('file-input-main').click();
    $('btn-add-files-top').addEventListener('click', pick);
    $('btn-empty-pick').addEventListener('click', pick);
    $('file-input-main').addEventListener('change', (e) => { const files = Array.from(e.target.files); e.target.value = ''; handleFiles(files); });

    const dz = $('workspace-dropzone');
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
    dz.addEventListener('dragover', (e) => { if (hasFiles(e)) { e.preventDefault(); dz.classList.add('ring-2', 'ring-indigo-500'); } });
    dz.addEventListener('dragleave', (e) => { if (!dz.contains(e.relatedTarget)) dz.classList.remove('ring-2', 'ring-indigo-500'); });
    dz.addEventListener('drop', (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dz.classList.remove('ring-2', 'ring-indigo-500');
      handleFiles(e.dataTransfer.files);
    });
    // a file dropped beside the drop zone must not make the browser leave the page to open it
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('beforeunload', (e) => { if (state.pages.length) { e.preventDefault(); e.returnValue = ''; } });

    /* ---------- vẽ một trang lên canvas ---------- */
    const imgCache = new Map(); // dataUrl -> HTMLImageElement (signatures, stamps)
    async function cachedImage(url) {
      if (!imgCache.has(url)) imgCache.set(url, loadImage(url));
      return imgCache.get(url);
    }
    // draws signatures, text, marks; returns nothing. sw/sh: canvas size the normalized positions refer to
    async function drawAnnotations(ctx, items, sw, sh, selIdx = -1) {
      for (let i = 0; i < items.length; i++) {
        const a = items[i];
        if (a.type === 'image' && a.dataUrl) {
          try { ctx.drawImage(await cachedImage(a.dataUrl), a.x * sw, a.y * sh, a.w * sw, a.h * sh); } catch (_) { /* unreadable image: skip it */ }
        } else if (a.type === 'text') {
          const px = Math.max(8, Math.round((a.size || 22) * (sw / 600)));
          ctx.fillStyle = a.color || '#dc2626';
          ctx.font = `bold ${px}px ${FONT}`;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(a.text || '', a.x * sw, a.y * sh);
          a.bw = ctx.measureText(a.text || '').width / sw; a.bh = px / sh; // box for hit-testing in the sign window
        } else if (a.type === 'highlight') {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.42)';
          ctx.fillRect(a.x * sw, a.y * sh, a.w * sw, a.h * sh);
        } else if (a.type === 'rect') {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = Math.max(1.5, sw / 240);
          ctx.strokeRect(a.x * sw, a.y * sh, a.w * sw, a.h * sh);
        } else if (a.type === 'arrow') {
          drawArrow(ctx, a.x1 * sw, a.y1 * sh, a.x2 * sw, a.y2 * sh, Math.max(1.8, sw / 220));
        }
        if (i === selIdx) {
          ctx.save();
          ctx.strokeStyle = '#4f46e5'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
          const b = annotBox(a);
          ctx.strokeRect(b.x * sw - 4, b.y * sh - 4, b.w * sw + 8, b.h * sh + 8);
          ctx.restore();
        }
      }
    }
    function annotBox(a) {
      if (a.type === 'text') return { x: a.x, y: a.y - (a.bh || 0.03), w: a.bw || 0.2, h: (a.bh || 0.03) * 1.25 };
      if (a.type === 'arrow') return { x: Math.min(a.x1, a.x2), y: Math.min(a.y1, a.y2), w: Math.abs(a.x2 - a.x1), h: Math.abs(a.y2 - a.y1) };
      return { x: a.x, y: a.y, w: a.w, h: a.h };
    }
    function drawArrow(ctx, x1, y1, x2, y2, lw) {
      const head = lw * 4.5, ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.strokeStyle = ctx.fillStyle = '#dc2626';
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - head * Math.cos(ang - Math.PI / 6), y2 - head * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(x2 - head * Math.cos(ang + Math.PI / 6), y2 - head * Math.sin(ang + Math.PI / 6));
      ctx.closePath(); ctx.fill();
    }

    const MAX_CANVAS_PX = 16e6; // stays under the canvas area limit of phones (iOS Safari ≈ 16.7 MP)
    // Renders one page. Returns { rawWidth }: the width in px of the whole page before split/crop (to work out pt per px).
    async function renderPageToCanvas(page, canvas, targetWidth = 340, applyEffects = true, opts = {}) {
      const src = state.sources.get(page.sourceId);
      if (!src) return { rawWidth: 1 };
      targetWidth = Math.max(40, Math.min(6000, Math.round(targetWidth)));
      const raw = document.createElement('canvas');
      const rctx = raw.getContext('2d');
      const rot = ((page.rotation % 360) + 360) % 360;

      if (src.type === 'pdf') {
        const pdfPage = await src.pdfDoc.getPage(page.pageIndex + 1);
        const rotation = (pdfPage.rotate + rot) % 360;
        const vp1 = pdfPage.getViewport({ scale: 1, rotation });
        let scale = targetWidth / vp1.width;
        const area = vp1.width * vp1.height * scale * scale;
        if (area > MAX_CANVAS_PX) scale *= Math.sqrt(MAX_CANVAS_PX / area);
        const vp = pdfPage.getViewport({ scale, rotation });
        raw.width = Math.max(1, Math.round(vp.width));
        raw.height = Math.max(1, Math.round(vp.height));
        rctx.fillStyle = '#ffffff'; rctx.fillRect(0, 0, raw.width, raw.height);
        await pdfPage.render({ canvasContext: rctx, viewport: vp }).promise;
      } else if (src.type === 'image') {
        const img = src.imgEl;
        const swap = rot === 90 || rot === 270;
        const w0 = swap ? img.naturalHeight : img.naturalWidth;
        const h0 = swap ? img.naturalWidth : img.naturalHeight;
        let scale = Math.min(2, targetWidth / w0);
        if (w0 * h0 * scale * scale > MAX_CANVAS_PX) scale = Math.sqrt(MAX_CANVAS_PX / (w0 * h0));
        raw.width = Math.max(1, Math.round(w0 * scale));
        raw.height = Math.max(1, Math.round(h0 * scale));
        rctx.fillStyle = '#ffffff'; rctx.fillRect(0, 0, raw.width, raw.height);
        rctx.save();
        rctx.translate(raw.width / 2, raw.height / 2);
        rctx.rotate((rot * Math.PI) / 180);
        const dw = swap ? raw.height : raw.width, dh = swap ? raw.width : raw.height;
        rctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
        rctx.restore();
      } else {
        const landscape = (rot === 90 || rot === 270) ? src.orient !== 'h' : src.orient === 'h';
        raw.width = targetWidth;
        raw.height = Math.round(landscape ? targetWidth * (A4[0] / A4[1]) : targetWidth * (A4[1] / A4[0]));
        rctx.fillStyle = '#ffffff'; rctx.fillRect(0, 0, raw.width, raw.height);
        if (src.type === 'divider') {
          rctx.fillStyle = '#1e293b';
          rctx.fillRect(raw.width * 0.12, raw.height * 0.44, raw.width * 0.76, Math.max(2, raw.height * 0.004));
          rctx.font = `bold ${Math.round(raw.width * 0.055)}px ${FONT}`;
          rctx.textAlign = 'center';
          rctx.fillText(src.title || 'PHẦN MỚI', raw.width / 2, raw.height * 0.41, raw.width * 0.8);
          if (src.sub) {
            rctx.fillStyle = '#64748b';
            rctx.font = `${Math.round(raw.width * 0.032)}px ${FONT}`;
            rctx.fillText(src.sub, raw.width / 2, raw.height * 0.49, raw.width * 0.8);
          }
        }
      }

      // half of a scanned A3 / book spread
      let work = raw;
      if (page.splitPart) {
        const ratio = page.splitRatio || 0.5;
        const sc = document.createElement('canvas');
        const vertical = page.splitPart === 'left' || page.splitPart === 'right';
        const cut = Math.round((vertical ? raw.width : raw.height) * ratio);
        const first = page.splitPart === 'left' || page.splitPart === 'top';
        sc.width = vertical ? Math.max(1, first ? cut : raw.width - cut) : raw.width;
        sc.height = vertical ? raw.height : Math.max(1, first ? cut : raw.height - cut);
        sc.getContext('2d').drawImage(raw, vertical && !first ? cut : 0, !vertical && !first ? cut : 0, sc.width, sc.height, 0, 0, sc.width, sc.height);
        work = sc;
      }

      const cropPct = applyEffects ? +$('scan-crop').value / 100 : 0;
      const simEnable = applyEffects && $('sim-scan-enable').checked;
      const sx = Math.round(work.width * cropPct), sy = Math.round(work.height * cropPct);
      const sw = Math.max(1, work.width - sx * 2), sh = Math.max(1, work.height - sy * 2);
      canvas.width = sw; canvas.height = sh;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = simEnable ? '#f4f3ee' : '#ffffff';
      ctx.fillRect(0, 0, sw, sh);

      let skew = applyEffects ? +$('scan-deskew').value : 0;
      if (simEnable) { // same small tilt for a page every time (from its id), different between pages
        let h = 0;
        for (let i = 0; i < page.uid.length; i++) h = (h * 31 + page.uid.charCodeAt(i)) & 0xffff;
        skew += (((h % 200) / 100) - 1) * +$('sim-scan-skew').value;
      }
      ctx.save();
      ctx.translate(sw / 2, sh / 2);
      if (Math.abs(skew) > 0.01) ctx.rotate((skew * Math.PI) / 180);
      ctx.drawImage(work, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();

      if (applyEffects) {
        const mode = $('scan-filter-mode').value;
        const bright = +$('scan-bright').value, contrast = +$('scan-contrast').value;
        if (mode !== 'none' || bright || contrast || simEnable) {
          const imgData = ctx.getImageData(0, 0, sw, sh), d = imgData.data;
          const cf = (259 * (contrast + 255)) / (255 * (259 - contrast));
          const simColor = $('sim-scan-color').value, simNoise = +$('sim-scan-noise').value;
          for (let i = 0; i < d.length; i += 4) {
            let r = d[i], g = d[i + 1], b = d[i + 2];
            if (bright || contrast) {
              r = cf * (r + bright - 128) + 128; g = cf * (g + bright - 128) + 128; b = cf * (b + bright - 128) + 128;
            }
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            if (mode === 'enhance') { if (lum > 205) r = g = b = 255; else { r *= 0.92; g *= 0.92; b *= 0.92; } }
            else if (mode === 'bw') r = g = b = lum > 165 ? 255 : 0;
            else if (mode === 'gray') r = g = b = lum;
            if (simEnable) {
              const l2 = 0.299 * r + 0.587 * g + 0.114 * b;
              if (simColor === 'gray') { r = l2 * 0.98; g = l2 * 0.98; b = l2 * 0.95; }
              else if (simColor === 'bw') r = g = b = l2 > 175 ? 245 : 22;
              else { r *= 0.98; g *= 0.97; b *= 0.94; }
              if (simNoise > 0) { const n = (Math.random() - 0.5) * simNoise * 1.4; r += n; g += n; b += n; }
            }
            d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
            d[i + 1] = g < 0 ? 0 : g > 255 ? 255 : g;
            d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }

      for (const r of (opts.noRedactions ? [] : page.redactions || [])) {
        ctx.fillStyle = r.color || '#000000';
        ctx.fillRect(r.x * sw, r.y * sh, r.w * sw, r.h * sh);
      }
      if (!opts.noAnnotations) await drawAnnotations(ctx, page.annotations || [], sw, sh);
      return { rawWidth: raw.width };
    }

    /* ---------- lưới trang (ảnh thu nhỏ vẽ khi cuộn tới, giữ lại khi trang không đổi) ---------- */
    const thumbCache = new Map(); // uid -> { key, canvas }
    const thumbKey = (p) => [effectsVersion, p.rotation, p.splitPart || '', p.splitRatio || 0, p.rev || 0].join('|');
    const thumbObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const card = entry.target;
        thumbObserver.unobserve(card);
        const page = state.pages.find(p => p.uid === card.dataset.uid);
        const canvas = card.querySelector('canvas');
        if (page && canvas && !canvas.dataset.rendered) {
          canvas.dataset.rendered = '1';
          renderPageToCanvas(page, canvas, 280, true).catch(err => { console.error(err); canvas.dataset.rendered = ''; });
        }
      });
    }, { rootMargin: '300px' });
    function refreshThumbs() { effectsVersion++; if (state.pages.length) renderGrid(); }

    const ZOOM_SVG = '<svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/><path d="M11 8v6M8 11h6"/></svg>';
    function updateSelectionUI() {
      const n = state.pages.filter(p => p.selected).length;
      $('lbl-sel-count').textContent = `${n} trang đang chọn`;
      document.querySelectorAll('#pages-grid .page-card').forEach(card => {
        const p = state.pages[+card.dataset.idx];
        const on = !!p?.selected;
        card.classList.toggle('selected', on);
        card.setAttribute('aria-pressed', String(on));
      });
    }
    function renderGrid() {
      const grid = $('pages-grid'), empty = $('empty-state');
      const total = state.pages.length;
      $('stat-total').textContent = `${total} trang`;
      $('stat-files').textContent = `${new Set(state.pages.map(p => p.sourceId)).size} file nguồn`;
      if (state.lastSelectedIdx >= total) state.lastSelectedIdx = -1;
      grid.replaceChildren();
      thumbObserver.disconnect();
      const live = new Set(state.pages.map(p => p.uid));
      for (const uid of thumbCache.keys()) if (!live.has(uid)) thumbCache.delete(uid);
      if (!total) { grid.classList.add('hidden'); empty.classList.remove('hidden'); updateSelectionUI(); return; }
      empty.classList.add('hidden');
      grid.className = `grid gap-3 ${state.gridClass}`;

      state.pages.forEach((page, idx) => {
        const card = document.createElement('div');
        card.className = 'page-card';
        card.draggable = true;
        card.tabIndex = 0;
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `Trang ${idx + 1}: ${page.sourceName}`);
        card.dataset.uid = page.uid;
        card.dataset.idx = idx;

        const wrap = document.createElement('div');
        wrap.className = 'thumb-wrap';
        const key = thumbKey(page);
        let entry = thumbCache.get(page.uid);
        if (!entry || entry.key !== key) { entry = { key, canvas: document.createElement('canvas') }; thumbCache.set(page.uid, entry); }
        wrap.append(entry.canvas);

        const tags = document.createElement('div');
        tags.className = 'absolute top-1.5 left-1.5 flex items-center gap-1';
        const tag = (text, cls, title) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; if (title) s.title = title; tags.append(s); };
        tag(String(idx + 1), 'px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold');
        if (page.splitPart) tag('½', 'px-1 rounded bg-purple-600 text-white text-[10px] font-bold', 'Nửa trang đã cắt đôi');
        if (page.annotations?.length) tag('Ký', 'px-1 rounded bg-indigo-600 text-white text-[9px] font-bold', 'Có chữ ký / đánh dấu');
        if (page.redactions?.length) tag('Che', 'px-1 rounded bg-slate-900 text-white text-[9px] font-bold', 'Có khung che thông tin');
        const zoomBtn = document.createElement('button');
        zoomBtn.type = 'button';
        zoomBtn.className = 'card-actions btn-zoom absolute top-1.5 right-1.5 w-7 h-7 rounded-md bg-slate-900/75 text-white flex items-center justify-center';
        zoomBtn.title = 'Xem lớn';
        zoomBtn.setAttribute('aria-label', `Xem lớn trang ${idx + 1}`);
        zoomBtn.innerHTML = ZOOM_SVG;
        wrap.append(tags, zoomBtn);

        const meta = document.createElement('div');
        meta.className = 'mt-1.5 flex items-center justify-between gap-1 text-[11px]';
        const name = document.createElement('span');
        name.className = 'truncate text-[var(--pdf-muted)]';
        name.textContent = name.title = page.sourceName; // file names come from the user's disk: text only, never HTML
        const deg = document.createElement('span');
        deg.className = 'shrink-0 text-[10px] font-semibold text-[var(--pdf-muted)]';
        deg.textContent = page.rotation ? page.rotation + '°' : '';
        meta.append(name, deg);
        card.append(wrap, meta);

        card.addEventListener('click', (e) => {
          if (e.target.closest('.btn-zoom')) return openZoom(idx);
          if (e.shiftKey && state.lastSelectedIdx >= 0) {
            const a = Math.min(state.lastSelectedIdx, idx), b = Math.max(state.lastSelectedIdx, idx);
            for (let i = a; i <= b; i++) state.pages[i].selected = true;
          } else {
            page.selected = !page.selected;
            state.lastSelectedIdx = idx;
          }
          updateSelectionUI();
        });
        card.addEventListener('keydown', (e) => {
          if (e.target !== card) return;
          if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); page.selected = !page.selected; state.lastSelectedIdx = idx; updateSelectionUI(); }
        });
        card.addEventListener('dblclick', () => openZoom(idx));
        card.addEventListener('dragstart', (e) => { dragSrcIdx = idx; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(idx)); });
        card.addEventListener('dragover', (e) => { if (dragSrcIdx >= 0) { e.preventDefault(); card.classList.add('drag-over'); } });
        card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
        card.addEventListener('drop', (e) => {
          card.classList.remove('drag-over');
          if (dragSrcIdx < 0) return;
          e.preventDefault(); e.stopPropagation();
          if (dragSrcIdx !== idx) {
            pushHistory();
            const [moved] = state.pages.splice(dragSrcIdx, 1);
            state.pages.splice(idx, 0, moved);
            renderGrid();
          }
          dragSrcIdx = -1;
        });
        card.addEventListener('dragend', () => { dragSrcIdx = -1; });

        grid.append(card);
        if (!entry.canvas.dataset.rendered) thumbObserver.observe(card);
      });
      updateSelectionUI();
    }
    let dragSrcIdx = -1;

    document.querySelectorAll('#pdf-app .grid-size-btn').forEach(btn => btn.addEventListener('click', () => {
      document.querySelectorAll('#pdf-app .grid-size-btn').forEach(b => b.classList.toggle('active', b === btn));
      state.gridClass = btn.dataset.size;
      $('pages-grid').className = `grid gap-3 ${state.gridClass}` + (state.pages.length ? '' : ' hidden');
    }));

    /* ---------- tab 1: chọn, xoay, sắp xếp ---------- */
    const selectWhere = (fn) => { state.pages.forEach((p, i) => { p.selected = fn(p, i); }); updateSelectionUI(); };
    $('btn-sel-all').addEventListener('click', () => selectWhere(() => true));
    $('btn-sel-none').addEventListener('click', () => selectWhere(() => false));
    $('btn-sel-inv').addEventListener('click', () => selectWhere(p => !p.selected));
    $('btn-sel-odd').addEventListener('click', () => selectWhere((_, i) => i % 2 === 0));
    $('btn-sel-even').addEventListener('click', () => selectWhere((_, i) => i % 2 === 1));
    $('btn-sel-blank').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      let found = 0;
      const c = document.createElement('canvas');
      try {
        for (let i = 0; i < state.pages.length; i++) {
          showProgress(`Đang tìm trang trắng ${i + 1}/${state.pages.length}`, Math.round(((i + 1) / state.pages.length) * 100));
          await renderPageToCanvas(state.pages[i], c, 100, false);
          const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
          let ink = 0;
          for (let j = 0; j < d.length; j += 16) if (d[j] < 240 || d[j + 1] < 240 || d[j + 2] < 240) ink++;
          state.pages[i].selected = ink / (d.length / 16) < 0.005;
          if (state.pages[i].selected) found++;
        }
      } catch (e) { toast('Lỗi khi tìm trang trắng: ' + e.message, 'err'); }
      finally { hideProgress(); }
      updateSelectionUI();
      toast(found ? `Đã chọn ${found} trang trắng` : 'Không có trang trắng nào', found ? undefined : 'info');
    });
    function rotateTargets(delta) {
      if (!state.pages.length) return;
      pushHistory();
      targetIdx().forEach(i => { state.pages[i].rotation = (state.pages[i].rotation + delta) % 360; });
      renderGrid();
    }
    $('btn-rot-left').addEventListener('click', () => rotateTargets(270));
    $('btn-rot-right').addEventListener('click', () => rotateTargets(90));
    $('btn-dup-pages').addEventListener('click', () => {
      const idxs = selectedIdx();
      if (!idxs.length) return toast('Chọn ít nhất 1 trang để nhân bản', 'info');
      pushHistory();
      idxs.reverse().forEach(i => {
        const p = state.pages[i];
        state.pages.splice(i + 1, 0, { ...p, uid: nextUid(), selected: false, annotations: clone(p.annotations), redactions: clone(p.redactions) });
      });
      renderGrid();
      toast(`Đã nhân bản ${idxs.length} trang`);
    });
    $('btn-rev-pages').addEventListener('click', () => {
      if (state.pages.length < 2) return;
      pushHistory();
      const sel = selectedIdx();
      if (sel.length >= 2) {
        const items = sel.map(i => state.pages[i]).reverse();
        sel.forEach((idx, k) => { state.pages[idx] = items[k]; });
      } else state.pages.reverse();
      renderGrid();
      toast(sel.length >= 2 ? 'Đã đảo thứ tự các trang đang chọn' : 'Đã đảo thứ tự cả tập');
    });
    $('btn-del-pages').addEventListener('click', () => {
      const n = state.pages.filter(p => p.selected).length;
      if (!n) return toast('Chưa chọn trang nào để xóa', 'info');
      pushHistory();
      state.pages = state.pages.filter(p => !p.selected);
      renderGrid();
      toast(`Đã xóa ${n} trang (Ctrl+Z để hoàn tác)`);
    });
    $('btn-clear-all').addEventListener('click', () => {
      if (!state.pages.length) return;
      if (!confirm('Xóa toàn bộ các trang đang có?')) return;
      pushHistory();
      state.pages = [];
      renderGrid();
    });
    function insertBlankOrDivider(type, orient = 'v', title = '', sub = '') {
      pushHistory();
      const src = { id: nextSrcId(type), name: type === 'divider' ? (title || 'Trang phân cách') : 'Trang trắng A4', type, orient, title, sub };
      state.sources.set(src.id, src);
      const pg = newPage(src, 0);
      const lastSel = selectedIdx().pop();
      if (lastSel !== undefined) state.pages.splice(lastSel + 1, 0, pg); else state.pages.push(pg);
      renderGrid();
    }
    $('btn-add-blank-v').addEventListener('click', () => insertBlankOrDivider('blank', 'v'));
    $('btn-add-blank-h').addEventListener('click', () => insertBlankOrDivider('blank', 'h'));
    $('btn-open-divider').addEventListener('click', () => { $('div-title').value = ''; $('div-sub').value = ''; openModal('divider-modal'); $('div-title').focus(); });
    $('div-cancel').addEventListener('click', () => closeModal('divider-modal'));
    $('divider-form').addEventListener('submit', (e) => {
      e.preventDefault();
      insertBlankOrDivider('divider', 'v', $('div-title').value.trim() || 'PHẦN MỚI', $('div-sub').value.trim());
      closeModal('divider-modal');
      toast('Đã chèn trang phân cách');
    });
    $('btn-split-half').addEventListener('click', () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      const dir = $('split-half-dir').value;
      const ratio = Math.max(0.3, Math.min(0.7, (+$('split-half-pos').value || 50) / 100));
      const targets = new Set(targetIdx());
      pushHistory();
      const next = [];
      state.pages.forEach((p, idx) => {
        if (!targets.has(idx)) return next.push(p);
        const base = { ...p, splitRatio: ratio, selected: false, annotations: [], redactions: [] }; // marks were placed on the whole page
        next.push({ ...base, uid: nextUid(), splitPart: dir === 'vertical' ? 'left' : 'top' }, { ...base, uid: nextUid(), splitPart: dir === 'vertical' ? 'right' : 'bottom' });
      });
      state.pages = next;
      renderGrid();
      toast(`Đã cắt đôi ${targets.size} trang thành ${targets.size * 2} trang`);
    });
    $('btn-duplex-merge').addEventListener('click', async () => {
      const f1 = $('duplex-front').files[0], f2 = $('duplex-back').files[0];
      if (!f1 || !f2) return toast('Chọn đủ 2 file: mặt trước và mặt sau', 'err');
      const snap = snapshot();
      try {
        showProgress('Đang ghép xen kẽ 2 mặt...', 30);
        const s1 = await readPdfFile(f1);
        const s2 = s1 && await readPdfFile(f2);
        if (!s1 || !s2) return;
        const n1 = s1.pdfDoc.numPages, n2 = s2.pdfDoc.numPages;
        const rev = $('duplex-rev-back').checked;
        for (let i = 0; i < Math.max(n1, n2); i++) {
          if (i < n1) state.pages.push(newPage(s1, i));
          if (i < n2) state.pages.push(newPage(s2, rev ? n2 - 1 - i : i));
        }
        pushHistory(snap);
        renderGrid();
        $('duplex-front').value = ''; $('duplex-back').value = '';
        toast(n1 === n2 ? 'Đã ghép xen kẽ 2 mặt' : `Đã ghép, nhưng 2 file lệch số trang (${n1} và ${n2})`, n1 === n2 ? undefined : 'info');
      } catch (e) {
        toast('Lỗi ghép xen kẽ: ' + e.message, 'err');
      } finally { hideProgress(); }
    });

    /* ---------- tab 2: scan ---------- */
    const RANGES = [['scan-bright', 'val-bright', ''], ['scan-contrast', 'val-contrast', ''], ['scan-crop', 'val-crop', '%'], ['scan-deskew', 'val-deskew', '°'], ['sim-scan-skew', 'val-sim-skew', '°'], ['sim-scan-noise', 'val-sim-noise', '']];
    const syncRangeLabels = () => RANGES.forEach(([id, lbl, unit]) => { $(lbl).textContent = $(id).value + unit; });
    function toggleSimScanUI() {
      const on = $('sim-scan-enable').checked;
      $('sim-scan-body').classList.toggle('opacity-60', !on);
      $('sim-scan-body').classList.toggle('pointer-events-none', !on);
    }
    $('sim-scan-enable').addEventListener('change', () => { toggleSimScanUI(); refreshThumbs(); });
    ['scan-filter-mode', 'sim-scan-color'].forEach(id => $(id).addEventListener('change', refreshThumbs));
    RANGES.forEach(([id, lbl, unit]) => {
      $(id).addEventListener('input', () => { $(lbl).textContent = $(id).value + unit; });
      $(id).addEventListener('change', refreshThumbs);
    });

    /* ---------- tab 3: giáp lai ---------- */
    async function removeWhiteBg(imgEl) {
      const c = document.createElement('canvas');
      c.width = imgEl.naturalWidth; c.height = imgEl.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(imgEl, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height), d = id.data;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) d[i + 3] = 0;
      ctx.putImageData(id, 0, 0);
      return loadImage(c.toDataURL('image/png'));
    }
    async function readImageFile(f, removeBg) {
      const url = URL.createObjectURL(f);
      try {
        const img = await loadImage(url);
        return removeBg ? await removeWhiteBg(img) : img;
      } finally { URL.revokeObjectURL(url); }
    }
    $('giaplai-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        state.giapLaiImg = await readImageFile(f, $('giaplai-remove-bg').checked);
        $('giaplai-preview-status').classList.remove('hidden');
        $('giaplai-enable').checked = true;
        toast('Đã nạp con dấu giáp lai');
      } catch (err) { toast('Không đọc được ảnh con dấu: ' + err.message, 'err'); }
    });

    /* ---------- xem lớn ---------- */
    let zoomIdx = 0, zoomSeq = 0;
    async function openZoom(idx) {
      if (idx < 0 || idx >= state.pages.length) return;
      zoomIdx = idx;
      const my = ++zoomSeq;
      openModal('zoom-modal');
      $('zoom-title').textContent = `Trang ${idx + 1} / ${state.pages.length} — ${state.pages[idx].sourceName}`;
      $('zoom-prev').disabled = idx === 0; $('zoom-move-up').disabled = idx === 0;
      $('zoom-next').disabled = $('zoom-move-down').disabled = idx === state.pages.length - 1;
      const c = document.createElement('canvas');
      await renderPageToCanvas(state.pages[idx], c, 900, true);
      if (my !== zoomSeq) return; // the reader already moved on to another page
      const zc = $('zoom-canvas');
      zc.width = c.width; zc.height = c.height;
      zc.getContext('2d').drawImage(c, 0, 0);
    }
    const zoomRotate = (delta) => { pushHistory(); state.pages[zoomIdx].rotation = (state.pages[zoomIdx].rotation + delta) % 360; renderGrid(); openZoom(zoomIdx); };
    const zoomMove = (step) => {
      const j = zoomIdx + step;
      if (j < 0 || j >= state.pages.length) return;
      pushHistory();
      [state.pages[zoomIdx], state.pages[j]] = [state.pages[j], state.pages[zoomIdx]];
      renderGrid(); openZoom(j);
    };
    $('zoom-close').addEventListener('click', () => closeModal('zoom-modal'));
    $('zoom-prev').addEventListener('click', () => openZoom(zoomIdx - 1));
    $('zoom-next').addEventListener('click', () => openZoom(zoomIdx + 1));
    $('zoom-rot-l').addEventListener('click', () => zoomRotate(270));
    $('zoom-rot-r').addEventListener('click', () => zoomRotate(90));
    $('zoom-move-up').addEventListener('click', () => zoomMove(-1));
    $('zoom-move-down').addEventListener('click', () => zoomMove(1));

    /* ---------- chụp bằng camera ---------- */
    function stopCameraStream() {
      state.camStream?.getTracks().forEach(t => t.stop());
      state.camStream = null;
      $('cam-video').srcObject = null;
    }
    const closeCamera = () => { stopCameraStream(); closeModal('camera-modal'); };
    async function startCamera(resetCount = true) {
      openModal('camera-modal');
      $('cam-fallback-msg').classList.add('hidden');
      if (resetCount) { state.camCapturedCount = 0; $('cam-count').textContent = '0 trang đã chụp'; }
      if (!navigator.mediaDevices?.getUserMedia) { $('cam-fallback-msg').classList.remove('hidden'); return; }
      try {
        stopCameraStream();
        state.camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.camFacing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!$('camera-modal').classList.contains('open')) return stopCameraStream(); // closed while asking for permission
        $('cam-video').srcObject = state.camStream;
      } catch (_) {
        $('cam-fallback-msg').classList.remove('hidden');
      }
    }
    $('btn-open-camera').addEventListener('click', () => startCamera());
    $('btn-empty-camera').addEventListener('click', () => startCamera());
    $('cam-close').addEventListener('click', closeCamera);
    $('cam-done').addEventListener('click', closeCamera);
    $('cam-switch').addEventListener('click', () => { state.camFacing = state.camFacing === 'environment' ? 'user' : 'environment'; startCamera(false); });
    $('cam-orient').addEventListener('change', () => { $('cam-guide-frame').style.aspectRatio = $('cam-orient').value === 'v' ? '210 / 297' : '297 / 210'; });
    $('cam-btn-native').addEventListener('click', () => $('file-input-camera-fallback').click());
    $('file-input-camera-fallback').addEventListener('change', async (e) => {
      const files = Array.from(e.target.files);
      e.target.value = '';
      if (!files.length) return;
      closeCamera();
      await handleFiles(files);
    });
    $('cam-snap').addEventListener('click', async () => {
      const v = $('cam-video');
      if (!v.videoWidth) return toast('Camera chưa sẵn sàng', 'info');
      const aspect = $('cam-orient').value === 'v' ? 210 / 297 : 297 / 210;
      let cw = v.videoWidth, ch = v.videoHeight;
      if (cw / ch > aspect) cw = Math.round(ch * aspect); else ch = Math.round(cw / aspect);
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const ctx = c.getContext('2d');
      ctx.drawImage(v, (v.videoWidth - cw) / 2, (v.videoHeight - ch) / 2, cw, ch, 0, 0, cw, ch);
      const mode = $('cam-filter').value;
      if (mode !== 'none') {
        const id = ctx.getImageData(0, 0, cw, ch), d = id.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (mode === 'bw') d[i] = d[i + 1] = d[i + 2] = lum > 155 ? 255 : 0;
          else if (lum > 195) d[i] = d[i + 1] = d[i + 2] = 255;
        }
        ctx.putImageData(id, 0, 0);
      }
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
      pushHistory();
      await addImageBlob(blob, `Chup_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.jpg`);
      state.camCapturedCount++;
      $('cam-count').textContent = `${state.camCapturedCount} trang đã chụp`;
      renderGrid();
      toast('Đã chụp và thêm 1 trang');
    });

    /* ---------- ký tên, con dấu, chèn chữ, đánh dấu ---------- */
    let signPageIdx = 0, signItems = [], signSelIdx = -1, signTool = 'select', signDragging = false, signStart = { x: 0, y: 0 };
    const signBase = document.createElement('canvas');
    const pageOptions = (sel, current) => {
      sel.replaceChildren(...state.pages.map((p, i) => new Option(`Trang ${i + 1}`, i)));
      sel.value = current;
    };
    const firstSelectedOr0 = () => Math.max(0, state.pages.findIndex(p => p.selected));
    function setAnnotTool(tool) {
      signTool = tool;
      document.querySelectorAll('#pdf-app .annot-tool-btn').forEach(b => {
        b.classList.toggle('btn-primary', b.dataset.tool === tool);
        b.setAttribute('aria-pressed', String(b.dataset.tool === tool));
      });
    }
    document.querySelectorAll('#pdf-app .annot-tool-btn').forEach(b => b.addEventListener('click', () => setAnnotTool(b.dataset.tool)));
    setAnnotTool('select');
    $('btn-open-sign').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      signPageIdx = firstSelectedOr0();
      pageOptions($('sign-page-select'), signPageIdx);
      $('sign-apply-all').checked = false;
      openModal('sign-modal');
      await loadSignPage(signPageIdx);
    });
    $('sign-close').addEventListener('click', () => closeModal('sign-modal'));
    $('sign-page-select').addEventListener('change', () => { signPageIdx = +$('sign-page-select').value; loadSignPage(signPageIdx); });
    async function loadSignPage(idx) {
      const p = state.pages[idx];
      signItems = clone(p.annotations);
      signSelIdx = -1;
      await renderPageToCanvas(p, signBase, 720, true, { noAnnotations: true });
      const sc = $('sign-canvas');
      sc.width = signBase.width; sc.height = signBase.height;
      await drawSignOverlay();
    }
    async function drawSignOverlay() {
      const sc = $('sign-canvas'), ctx = sc.getContext('2d');
      ctx.clearRect(0, 0, sc.width, sc.height);
      ctx.drawImage(signBase, 0, 0);
      await drawAnnotations(ctx, signItems, sc.width, sc.height, signSelIdx);
    }
    function syncScaleSlider() {
      const a = signItems[signSelIdx];
      let pct = 100;
      if (a?.type === 'image') pct = (a.w / (a.baseW || a.w)) * 100;
      else if (a?.type === 'text') pct = ((a.size || 22) / (a.baseSize || a.size || 22)) * 100;
      $('sign-item-scale').value = Math.round(pct);
    }
    $('sign-img-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        const img = await readImageFile(f, $('sign-rm-bg').checked);
        const c = document.createElement('canvas');
        const k = Math.min(1, 1200 / img.naturalWidth); // a signature never needs more than 1200 px: keeps history and exports light
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const w = 0.25, h = w * (img.naturalHeight / img.naturalWidth) * (signBase.width / signBase.height);
        signItems.push({ type: 'image', dataUrl: c.toDataURL('image/png'), x: 0.6, y: 0.72, w, h, baseW: w, baseH: h });
        signSelIdx = signItems.length - 1;
        setAnnotTool('select'); syncScaleSlider(); drawSignOverlay();
      } catch (err) { toast('Không đọc được ảnh: ' + err.message, 'err'); }
    });
    $('sign-add-text').addEventListener('click', () => {
      const text = $('sign-text-val').value.trim();
      if (!text) return toast('Nhập chữ cần chèn trước', 'info');
      const size = Math.max(10, Math.min(72, +$('sign-text-size').value || 22));
      signItems.push({ type: 'text', text, color: $('sign-text-color').value, size, baseSize: size, x: 0.12, y: 0.15 });
      signSelIdx = signItems.length - 1;
      setAnnotTool('select'); syncScaleSlider(); drawSignOverlay();
    });
    $('sign-item-scale').addEventListener('input', () => {
      const a = signItems[signSelIdx];
      if (!a) return;
      const f = +$('sign-item-scale').value / 100;
      if (a.type === 'image') { a.w = (a.baseW || a.w) * f; a.h = (a.baseH || a.h) * f; }
      else if (a.type === 'text') a.size = Math.round((a.baseSize || 22) * f);
      drawSignOverlay();
    });
    $('sign-del-item').addEventListener('click', () => { if (signSelIdx < 0) return; signItems.splice(signSelIdx, 1); signSelIdx = -1; drawSignOverlay(); });
    $('sign-clear-page').addEventListener('click', () => { signItems = []; signSelIdx = -1; drawSignOverlay(); });
    const normPos = (canvas, e) => {
      const r = canvas.getBoundingClientRect();
      return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) };
    };
    const signCanvas = $('sign-canvas');
    signCanvas.addEventListener('pointerdown', (e) => {
      const pos = normPos(signCanvas, e);
      signStart = pos; signDragging = true;
      signCanvas.setPointerCapture(e.pointerId);
      if (signTool === 'select') {
        signSelIdx = -1;
        for (let i = signItems.length - 1; i >= 0; i--) {
          const b = annotBox(signItems[i]), pad = 0.015;
          if (pos.x >= b.x - pad && pos.x <= b.x + b.w + pad && pos.y >= b.y - pad && pos.y <= b.y + b.h + pad) { signSelIdx = i; break; }
        }
        syncScaleSlider();
      } else if (signTool === 'highlight' || signTool === 'rect') {
        signItems.push({ type: signTool, x: pos.x, y: pos.y, w: 0, h: 0 });
        signSelIdx = signItems.length - 1;
      } else if (signTool === 'arrow') {
        signItems.push({ type: 'arrow', x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y });
        signSelIdx = signItems.length - 1;
      }
      drawSignOverlay();
    });
    signCanvas.addEventListener('pointermove', (e) => {
      if (!signDragging || signSelIdx < 0) return;
      const pos = normPos(signCanvas, e), a = signItems[signSelIdx];
      if (signTool === 'select') {
        const dx = pos.x - signStart.x, dy = pos.y - signStart.y;
        if (a.type === 'arrow') { a.x1 += dx; a.y1 += dy; a.x2 += dx; a.y2 += dy; } else { a.x += dx; a.y += dy; }
        signStart = pos;
      } else if (signTool === 'arrow') { a.x2 = pos.x; a.y2 = pos.y; }
      else { a.x = Math.min(signStart.x, pos.x); a.y = Math.min(signStart.y, pos.y); a.w = Math.abs(pos.x - signStart.x); a.h = Math.abs(pos.y - signStart.y); }
      drawSignOverlay();
    });
    const endSignDrag = () => {
      if (!signDragging) return;
      signDragging = false;
      const a = signItems[signSelIdx];
      // a click without dragging leaves an invisible mark: drop it
      const tiny = a && ((a.type === 'highlight' || a.type === 'rect') ? a.w < 0.005 || a.h < 0.005 : a.type === 'arrow' && Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < 0.01);
      if (tiny && signTool !== 'select') { signItems.splice(signSelIdx, 1); signSelIdx = -1; drawSignOverlay(); }
    };
    signCanvas.addEventListener('pointerup', endSignDrag);
    signCanvas.addEventListener('pointercancel', endSignDrag);
    $('sign-save').addEventListener('click', () => {
      pushHistory();
      const targets = $('sign-apply-all').checked ? state.pages : [state.pages[signPageIdx]];
      targets.forEach(p => { p.annotations = clone(signItems); p.rev = revCounter++; });
      closeModal('sign-modal');
      renderGrid();
      toast(targets.length > 1 ? `Đã lưu lớp ký cho ${targets.length} trang` : 'Đã lưu chữ ký và đánh dấu');
    });

    /* ---------- che thông tin ---------- */
    let redPageIdx = 0, redBoxes = [], redDrawing = false, redStart = { x: 0, y: 0 };
    const redBase = document.createElement('canvas');
    $('btn-open-redact').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      redPageIdx = firstSelectedOr0();
      pageOptions($('redact-page-select'), redPageIdx);
      openModal('redact-modal');
      await loadRedactPage(redPageIdx);
    });
    $('redact-close').addEventListener('click', () => closeModal('redact-modal'));
    $('redact-page-select').addEventListener('change', () => { redPageIdx = +$('redact-page-select').value; loadRedactPage(redPageIdx); });
    async function loadRedactPage(idx) {
      const p = state.pages[idx];
      redBoxes = clone(p.redactions);
      await renderPageToCanvas(p, redBase, 720, true, { noRedactions: true });
      const rc = $('redact-canvas');
      rc.width = redBase.width; rc.height = redBase.height;
      drawRedactOverlay();
    }
    function drawRedactOverlay() {
      const rc = $('redact-canvas'), ctx = rc.getContext('2d');
      ctx.drawImage(redBase, 0, 0);
      redBoxes.forEach(r => {
        ctx.fillStyle = r.color === '#ffffff' ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.75)';
        ctx.fillRect(r.x * rc.width, r.y * rc.height, r.w * rc.width, r.h * rc.height);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.5;
        ctx.strokeRect(r.x * rc.width, r.y * rc.height, r.w * rc.width, r.h * rc.height);
      });
    }
    const redCanvas = $('redact-canvas');
    redCanvas.addEventListener('pointerdown', (e) => {
      redDrawing = true;
      redCanvas.setPointerCapture(e.pointerId);
      redStart = normPos(redCanvas, e);
      redBoxes.push({ x: redStart.x, y: redStart.y, w: 0, h: 0, color: $('redact-color').value });
    });
    redCanvas.addEventListener('pointermove', (e) => {
      if (!redDrawing) return;
      const pos = normPos(redCanvas, e), box = redBoxes[redBoxes.length - 1];
      box.x = Math.min(redStart.x, pos.x); box.y = Math.min(redStart.y, pos.y);
      box.w = Math.abs(pos.x - redStart.x); box.h = Math.abs(pos.y - redStart.y);
      drawRedactOverlay();
    });
    const endRedact = () => {
      if (!redDrawing) return;
      redDrawing = false;
      const box = redBoxes[redBoxes.length - 1];
      if (box && (box.w < 0.003 || box.h < 0.003)) { redBoxes.pop(); drawRedactOverlay(); }
    };
    redCanvas.addEventListener('pointerup', endRedact);
    redCanvas.addEventListener('pointercancel', endRedact);
    $('redact-undo').addEventListener('click', () => { redBoxes.pop(); drawRedactOverlay(); });
    $('redact-save').addEventListener('click', () => {
      pushHistory();
      const p = state.pages[redPageIdx];
      p.redactions = clone(redBoxes);
      p.rev = revCounter++;
      closeModal('redact-modal');
      renderGrid();
      toast(redBoxes.length ? `Đã lưu ${redBoxes.length} khung che` : 'Đã bỏ khung che của trang');
    });

    /* ---------- đối chiếu 2 trang ---------- */
    $('btn-open-compare').addEventListener('click', async () => {
      if (state.pages.length < 2) return toast('Cần ít nhất 2 trang để đối chiếu', 'info');
      const sel = selectedIdx();
      pageOptions($('cmp-page-a'), sel[0] ?? 0);
      pageOptions($('cmp-page-b'), sel[1] ?? (sel[0] === 1 ? 0 : 1));
      openModal('compare-modal');
      await renderCompare();
    });
    $('cmp-close').addEventListener('click', () => closeModal('compare-modal'));
    ['cmp-page-a', 'cmp-page-b', 'cmp-mode'].forEach(id => $(id).addEventListener('change', renderCompare));
    async function renderCompare() {
      const ca = $('cmp-canvas-a'), cb = $('cmp-canvas-b'), cd = $('cmp-canvas-diff');
      await renderPageToCanvas(state.pages[+$('cmp-page-a').value], ca, 680, true);
      await renderPageToCanvas(state.pages[+$('cmp-page-b').value], cb, 680, true);
      const diff = $('cmp-mode').value === 'diff';
      $('cmp-side-view').classList.toggle('hidden', diff);
      $('cmp-diff-view').classList.toggle('hidden', !diff);
      if (!diff) return;
      const w = Math.max(ca.width, cb.width), h = Math.max(ca.height, cb.height);
      const pixels = (c) => {
        const t = document.createElement('canvas'); t.width = w; t.height = h;
        const x = t.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(c, 0, 0);
        return x.getImageData(0, 0, w, h).data;
      };
      const da = pixels(ca), db = pixels(cb);
      cd.width = w; cd.height = h;
      const out = cd.getContext('2d').createImageData(w, h), od = out.data;
      let diffCount = 0;
      for (let i = 0; i < da.length; i += 4) {
        if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 65) {
          diffCount++; od[i] = 239; od[i + 1] = 35; od[i + 2] = 60; od[i + 3] = 255;
        } else {
          od[i] = od[i + 1] = od[i + 2] = Math.round((0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2]) * 0.35 + 165); od[i + 3] = 255;
        }
      }
      cd.getContext('2d').putImageData(out, 0, 0);
      $('cmp-diff-stat').textContent = `Khác nhau ${((diffCount / (w * h)) * 100).toFixed(2)}% điểm ảnh (tô đỏ)`;
    }

    /* ---------- tìm từ khóa & OCR ---------- */
    const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, '');
    let ocrWorker = null, ocrWorkerLang = '', ocrLogger = null;
    async function getOcrWorker(lang, onProgress) {
      const Tesseract = await loadScriptOnce(CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js', 'Tesseract');
      ocrLogger = onProgress;
      if (ocrWorker && ocrWorkerLang === lang) return ocrWorker;
      if (ocrWorker) { await ocrWorker.terminate(); ocrWorker = null; }
      ocrWorker = await Tesseract.createWorker(lang, 1, { logger: (m) => ocrLogger?.(m) });
      ocrWorkerLang = lang;
      return ocrWorker;
    }
    const OCR_STEPS = { 'loading tesseract core': 'Đang tải bộ đọc chữ', 'initializing tesseract': 'Đang khởi động', 'loading language traineddata': 'Đang tải dữ liệu ngôn ngữ', 'initializing api': 'Đang khởi động', 'recognizing text': 'Đang đọc chữ' };
    $('btn-open-ocr').addEventListener('click', () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      pageOptions($('ocr-page-select'), firstSelectedOr0());
      openModal('ocr-modal');
      $('ocr-search-input').focus();
    });
    $('ocr-close').addEventListener('click', () => closeModal('ocr-modal'));
    $('pdf-search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = fold($('ocr-search-input').value);
      if (!q) return;
      const hits = [];
      for (let i = 0; i < state.pages.length; i++) {
        const text = await pageTextLayer(state.pages[i]);
        if (text !== null && fold(text).includes(q)) hits.push(i + 1);
      }
      $('ocr-search-res').textContent = hits.length
        ? `Có ở trang: ${hits.join(', ')}`
        : 'Không thấy trong chữ của PDF. Nếu là bản scan (ảnh), hãy dùng phần đọc chữ bên dưới.';
    });
    // text the PDF itself carries for this page; null when the page is an image or its text would not match what is shown
    async function pageTextLayer(p) {
      const src = state.sources.get(p.sourceId);
      if (src?.type === 'divider') return [src.title, src.sub].filter(Boolean).join('\n');
      if (src?.type !== 'pdf' || p.splitPart || p.redactions?.length) return null; // covered or cut text must not leak into the result
      const tc = await (await src.pdfDoc.getPage(p.pageIndex + 1)).getTextContent();
      return tc.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim();
    }
    async function ocrPage(p, lang, onProgress) {
      const c = document.createElement('canvas');
      await renderPageToCanvas(p, c, 1500, true);
      const worker = await getOcrWorker(lang, onProgress);
      return (await worker.recognize(c)).data.text.trim();
    }
    $('btn-run-ocr').addEventListener('click', async () => {
      const status = $('ocr-status');
      status.classList.remove('hidden');
      $('btn-run-ocr').disabled = true;
      try {
        status.textContent = 'Đang chuẩn bị...';
        $('ocr-output').value = await ocrPage(state.pages[+$('ocr-page-select').value], $('ocr-lang').value, (m) => {
          if (m.status) status.textContent = `${OCR_STEPS[m.status] || m.status} (${Math.round((m.progress || 0) * 100)}%)`;
        });
        status.textContent = '✓ Đã đọc xong';
      } catch (e) {
        status.textContent = 'Lỗi đọc chữ: ' + (e?.message || e) + ' (cần mạng ở lần đầu)';
      } finally { $('btn-run-ocr').disabled = false; }
    });
    $('btn-ocr-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText($('ocr-output').value); toast('Đã sao chép'); }
      catch (_) { $('ocr-output').select(); toast('Trình duyệt chặn sao chép, hãy nhấn Ctrl+C', 'info'); }
    });
    $('btn-ocr-txt').addEventListener('click', () => downloadBlob(new Blob([$('ocr-output').value], { type: 'text/plain;charset=utf-8' }), 'doc-chu.txt'));

    /* ---------- xuất file ---------- */
    $('split-zip-mode').addEventListener('change', () => {
      const m = $('split-zip-mode').value, inp = $('split-zip-param');
      inp.classList.toggle('hidden', m === 'each');
      inp.placeholder = m === 'every' ? 'Số trang mỗi file (vd. 2)' : 'Khoảng trang (vd. 1-3, 4-6, 7-)';
      if (m === 'every') inp.value = '2';
      if (m === 'ranges') inp.value = '1-2, 3-';
    });
    const effectsOn = () => $('scan-filter-mode').value !== 'none' || +$('scan-bright').value !== 0 || +$('scan-contrast').value !== 0 || +$('scan-crop').value > 0 || +$('scan-deskew').value !== 0;
    // pages that cannot be copied as they are (vector) and go out as a picture
    const needsRaster = (p) => effectsOn() || $('sim-scan-enable').checked || $('compress-mode').value !== 'none' || !!p.redactions?.length || !!p.annotations?.length || !!p.splitPart;
    async function copyableDoc(src) {
      if (src.type !== 'pdf' || src.encrypted) return null;
      if (src.libDoc === undefined) {
        try { src.libDoc = await PDFLib.PDFDocument.load(src.pdfBytes, { updateMetadata: false }); }
        catch (_) { src.libDoc = null; } // encrypted with an owner password, or a file pdf-lib can't parse: send it as a picture
      }
      return src.libDoc;
    }
    // width (pt) of the page as the reader sees it; images are laid out on their own (img-page-size)
    async function visualWidthPt(p, src) {
      if (src.type === 'pdf') {
        const pg = await src.pdfDoc.getPage(p.pageIndex + 1);
        return pg.getViewport({ scale: 1, rotation: (pg.rotate + p.rotation) % 360 }).width;
      }
      const rot = ((p.rotation % 360) + 360) % 360;
      const landscape = (rot === 90 || rot === 270) ? src.orient !== 'h' : src.orient === 'h';
      return landscape ? A4[1] : A4[0];
    }
    async function rasterPage(outDoc, p, src, dpi, jpgQ, normA4, canvas) {
      if (src.type === 'image') {
        const marginPt = +$('img-margin').value * MM;
        const iw = (p.rotation % 180 ? src.height : src.width), ih = (p.rotation % 180 ? src.width : src.height);
        const [pw, ph] = pdfImagePageSize(normA4 ? 'a4-auto' : $('img-page-size').value, iw, ih, marginPt);
        const availW = Math.max(10, pw - marginPt * 2), availH = Math.max(10, ph - marginPt * 2);
        await renderPageToCanvas(p, canvas, availW * dpi / 72, true);
        let img = canvas;
        if ($('img-fit').value === 'cover') { // cut the picture to the page's shape, then fill the page
          const want = availW / availH, have = canvas.width / canvas.height;
          const cw = have > want ? Math.round(canvas.height * want) : canvas.width;
          const ch = have > want ? canvas.height : Math.round(canvas.width / want);
          img = document.createElement('canvas'); img.width = cw; img.height = ch;
          img.getContext('2d').drawImage(canvas, (canvas.width - cw) / 2, (canvas.height - ch) / 2, cw, ch, 0, 0, cw, ch);
        }
        const k = Math.min(availW / img.width, availH / img.height);
        const pg = outDoc.addPage([pw, ph]);
        const jpg = await outDoc.embedJpg(await canvasBytes(img, 'image/jpeg', jpgQ));
        pg.drawImage(jpg, { x: (pw - img.width * k) / 2, y: (ph - img.height * k) / 2, width: img.width * k, height: img.height * k });
        return;
      }
      const wPt = await visualWidthPt(p, src);
      const { rawWidth } = await renderPageToCanvas(p, canvas, wPt * dpi / 72, true);
      const ptPerPx = wPt / rawWidth;
      let pw = canvas.width * ptPerPx, ph = canvas.height * ptPerPx;
      let dw = pw, dh = ph;
      if (normA4) {
        [pw, ph] = canvas.width > canvas.height ? [A4[1], A4[0]] : A4;
        const k = Math.min(pw / canvas.width, ph / canvas.height);
        dw = canvas.width * k; dh = canvas.height * k;
      }
      const pg = outDoc.addPage([pw, ph]);
      const jpg = await outDoc.embedJpg(await canvasBytes(canvas, 'image/jpeg', jpgQ));
      pg.drawImage(jpg, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    }
    function canvasBytes(canvas, type, q) {
      return new Promise((res, rej) => canvas.toBlob(b => (b ? b.arrayBuffer().then(res, rej) : rej(new Error('Trang quá lớn, trình duyệt không tạo được ảnh'))), type, q));
    }
    function fitToA4(pg) {
      const box = pg.getMediaBox();
      const rot = ((pg.getRotation().angle % 360) + 360) % 360;
      const [vw, vh] = pdfVisualSize(rot, box);
      const [tvw, tvh] = vw > vh ? [A4[1], A4[0]] : A4;
      const [tw, th] = rot % 180 ? [tvh, tvw] : [tvw, tvh];
      const k = Math.min(tw / box.width, th / box.height);
      pg.scaleContent(k, k);
      pg.translateContent((tw - box.width * k) / 2 - box.x * k, (th - box.height * k) / 2 - box.y * k);
      pg.setMediaBox(0, 0, tw, th);
      pg.setCropBox(0, 0, tw, th);
    }
    async function drawTocPages(outDoc, groups, tocCount, nup) {
      const PER_PAGE = 26;
      for (let t = 0; t < tocCount; t++) {
        const tc = document.createElement('canvas');
        tc.width = 1240; tc.height = 1754;
        const x = tc.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, tc.width, tc.height);
        x.fillStyle = '#0f172a'; x.font = `bold 46px ${FONT}`; x.textAlign = 'center';
        x.fillText(t ? 'MỤC LỤC (tiếp)' : 'MỤC LỤC HỒ SƠ', tc.width / 2, 160);
        x.fillStyle = '#4f46e5'; x.fillRect(420, 185, 400, 5);
        x.font = `26px ${FONT}`;
        let y = 270;
        groups.slice(t * PER_PAGE, (t + 1) * PER_PAGE).forEach((g, k) => {
          const n = t * PER_PAGE + k + 1;
          x.textAlign = 'left'; x.fillStyle = '#1e293b';
          let label = `${n}. ${g.name}`;
          while (x.measureText(label).width > 880 && label.length > 4) label = label.slice(0, -2);
          if (label !== `${n}. ${g.name}`) label = label.slice(0, -1) + '…';
          x.fillText(label, 110, y);
          x.textAlign = 'right'; x.fillStyle = '#4f46e5';
          x.fillText(`Trang ${Math.floor((g.start0 + tocCount) / nup) + 1}`, 1130, y);
          x.fillStyle = '#e2e8f0'; x.fillRect(110, y + 14, 1020, 1.5);
          y += 52;
        });
        const jpg = await outDoc.embedJpg(await canvasBytes(tc, 'image/jpeg', 0.9));
        outDoc.addPage(A4).drawImage(jpg, { x: 0, y: 0, width: A4[0], height: A4[1] });
      }
    }
    function addBookmarks(doc, items) {
      const { PDFName, PDFHexString } = PDFLib;
      const ctx = doc.context, pages = doc.getPages();
      const outlinesRef = ctx.nextRef(), refs = items.map(() => ctx.nextRef());
      items.forEach((it, i) => {
        const entry = { Title: PDFHexString.fromText(it.title), Parent: outlinesRef, Dest: [pages[it.pageIndex].ref, 'XYZ', null, null, null] };
        if (i > 0) entry.Prev = refs[i - 1];
        if (i < refs.length - 1) entry.Next = refs[i + 1];
        ctx.assign(refs[i], ctx.obj(entry));
      });
      ctx.assign(outlinesRef, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
      doc.catalog.set(PDFName.of('Outlines'), outlinesRef);
      doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
    }
    async function textImage(doc, text, color, alpha) {
      const c = document.createElement('canvas');
      c.width = 1000; c.height = 240;
      const x = c.getContext('2d');
      x.fillStyle = color; x.globalAlpha = alpha;
      x.font = `bold 110px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(text, 500, 120, 960);
      return doc.embedPng(await canvasBytes(c, 'image/png'));
    }

    async function buildPdfBytes(pageList, { toc = false, progressFrom = 0, progressTo = 85 } = {}) {
      const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
      const outDoc = await PDFDocument.create({ updateMetadata: false });
      const font = await outDoc.embedFont(StandardFonts.Helvetica);
      const normA4 = $('opt-norm-a4').checked;
      const simOn = $('sim-scan-enable').checked;
      const compMode = $('compress-mode').value;
      const jpgQ = compMode !== 'none' ? +$('compress-jpg-q').value || 0.72 : simOn ? 0.8 : 0.92; // scan noise makes JPEG heavy
      const dpi = simOn ? 175 : compMode !== 'none' ? +compMode : 180;
      const nup = +$('nup-mode').value;

      showProgress('Đang chuẩn bị xuất...', progressFrom);
      const groups = [];
      pageList.forEach((p, i) => { if (!groups.length || groups[groups.length - 1].name !== p.sourceName) groups.push({ name: p.sourceName, start0: i }); });
      const tocCount = toc && groups.length ? Math.ceil(groups.length / 26) : 0;
      if (tocCount) await drawTocPages(outDoc, groups, tocCount, nup);

      const canvas = document.createElement('canvas');
      for (let i = 0; i < pageList.length; i++) {
        showProgress(`Đang xuất trang ${i + 1}/${pageList.length}...`, progressFrom + Math.round(((i + 1) / pageList.length) * (progressTo - progressFrom)));
        const p = pageList[i], src = state.sources.get(p.sourceId);
        const lib = !needsRaster(p) && await copyableDoc(src);
        if (lib) {
          const [copied] = await outDoc.copyPages(lib, [p.pageIndex]);
          if (p.rotation) copied.setRotation(degrees((copied.getRotation().angle + p.rotation) % 360));
          if (normA4) fitToA4(copied);
          outDoc.addPage(copied);
        } else {
          await rasterPage(outDoc, p, src, dpi, jpgQ, normA4, canvas);
        }
      }

      let finalDoc = outDoc;
      if (nup > 1) {
        finalDoc = await PDFDocument.create({ updateMetadata: false });
        const embedded = await finalDoc.embedPages(outDoc.getPages());
        const rows = nup === 2 ? 1 : 2, cols = 2;
        const [pw, ph] = nup === 2 ? [A4[1], A4[0]] : A4;
        const cellW = pw / cols, cellH = ph / rows;
        for (let i = 0; i < embedded.length; i += nup) {
          const pg = finalDoc.addPage([pw, ph]);
          for (let k = 0; k < nup && i + k < embedded.length; k++) {
            const ep = embedded[i + k];
            const col = k % cols, row = Math.floor(k / cols);
            const s = Math.min((cellW - 16) / ep.width, (cellH - 16) / ep.height);
            pg.drawPage(ep, { x: col * cellW + (cellW - ep.width * s) / 2, y: ph - (row + 1) * cellH + (cellH - ep.height * s) / 2, width: ep.width * s, height: ep.height * s });
          }
        }
      }

      const pages = finalDoc.getPages(), total = pages.length;
      const wmText = $('wm-enable').checked ? $('wm-text').value.trim() : '';
      const wm = wmText ? await textImage(finalDoc, wmText, $('wm-color').value, Math.max(5, Math.min(80, +$('wm-opacity').value || 18)) / 100) : null;
      const pgnumOn = $('pgnum-enable').checked;
      // giáp lai: across every page, or (1 page per sheet only) across the chosen pages
      let giapPages = [];
      if ($('giaplai-enable').checked && state.giapLaiImg) {
        if ($('giaplai-scope').value === 'selected' && nup === 1) giapPages = pageList.map((p, i) => p.selected ? i + tocCount : -1).filter(i => i >= 0);
        if (!giapPages.length) giapPages = pages.map((_, i) => i); // nothing chosen: stamp the whole set
      }
      const skipFirst = $('pgnum-skip-first').checked;
      const startNum = Math.max(1, +$('pgnum-start').value || 1);
      const fSize = Math.max(6, Math.min(40, +$('pgnum-size').value || 11));
      for (let i = 0; i < total; i++) {
        const pg = pages[i];
        const box = pg.getCropBox();
        const rot = ((pg.getRotation().angle % 360) + 360) % 360;
        const [W, H] = pdfVisualSize(rot, box);
        if (wm) {
          const ang = +$('wm-angle').value, rad = ang * Math.PI / 180;
          const w = Math.min(W, H) * (ang ? 0.95 : 0.8), h = w * 0.24;
          // keep the picture's centre on the page centre whatever the angle (pdf-lib turns it around its corner)
          const vx = W / 2 - (w / 2 * Math.cos(rad) - h / 2 * Math.sin(rad));
          const vy = H / 2 - (w / 2 * Math.sin(rad) + h / 2 * Math.cos(rad));
          const at = pdfToPageSpace(rot, box, vx, vy, ang);
          pg.drawImage(wm, { x: at.x, y: at.y, width: w, height: h, rotate: degrees(at.rotate) });
        }
        if (pgnumOn && !(skipFirst && i === 0)) {
          const num = startNum + i - (skipFirst ? 1 : 0);
          const tot = startNum + total - 1 - (skipFirst ? 1 : 0);
          const fmt = $('pgnum-fmt').value;
          const txt = fmt === 'n' ? `${num}` : fmt === 'n/t' ? `${num} / ${tot}` : fmt === 'dash' ? `- ${num} -` : `Trang ${num} / ${tot}`;
          const pos = $('pgnum-pos').value;
          const tw = font.widthOfTextAtSize(txt, fSize);
          const vx = pos.endsWith('l') ? 32 : pos.endsWith('r') ? W - tw - 32 : (W - tw) / 2;
          const vy = pos.startsWith('t') ? H - 28 : 20;
          const at = pdfToPageSpace(rot, box, vx, vy);
          pg.drawText(txt, { x: at.x, y: at.y, size: fSize, font, color: rgb(0.2, 0.2, 0.2), rotate: degrees(at.rotate) });
        }
        const g = giapPages.indexOf(i);
        if (g >= 0) {
          const img = state.giapLaiImg, n = giapPages.length;
          const sliceW = img.naturalWidth / n;
          const gc = document.createElement('canvas');
          gc.width = Math.max(2, Math.round(sliceW)); gc.height = img.naturalHeight;
          gc.getContext('2d').drawImage(img, g * sliceW, 0, sliceW, gc.height, 0, 0, gc.width, gc.height);
          const gImg = await finalDoc.embedPng(await canvasBytes(gc, 'image/png'));
          const sizePt = Math.max(20, Math.min(60, +$('giaplai-size').value || 36)) * MM;
          const dw = sizePt / n;
          const at = pdfToPageSpace(rot, box, W - dw, (H - sizePt) / 2);
          pg.drawImage(gImg, { x: at.x, y: at.y, width: dw, height: sizePt, rotate: degrees(at.rotate) });
        }
      }

      if ($('opt-add-bookmarks').checked && groups.length) {
        addBookmarks(finalDoc, groups.map(g => ({ title: g.name.replace(/\.(pdf|jpe?g|png|webp|heic|heif|gif|bmp)$/i, ''), pageIndex: Math.min(total - 1, Math.floor((g.start0 + tocCount) / nup)) })));
      }
      if (!$('opt-strip-meta').checked) {
        finalDoc.setTitle(fileStem('Ho-so-PDF'));
        finalDoc.setCreator('PDF Pro — manh.info.vn');
        finalDoc.setCreationDate(new Date());
      }
      return finalDoc.save();
    }

    function downloadBlob(blob, filename) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    const mb = (n) => (n / 1024 / 1024).toFixed(2) + ' MB';
    async function exportPdf(pageList, name, okMsg) {
      try {
        const bytes = await buildPdfBytes(pageList, { toc: $('opt-add-toc').checked });
        downloadBlob(new Blob([bytes], { type: 'application/pdf' }), name);
        toast(`${okMsg} ${name} (${mb(bytes.length)})`);
      } catch (e) {
        console.error(e);
        toast('Lỗi xuất PDF: ' + e.message, 'err');
      } finally { hideProgress(); }
    }
    $('btn-export-all').addEventListener('click', () => {
      if (!state.pages.length) return toast('Chưa có trang nào để xuất', 'info');
      exportPdf(state.pages, fileStem('Ho-so-PDF') + '.pdf', 'Đã xuất');
    });
    $('btn-export-sel').addEventListener('click', () => {
      const sel = state.pages.filter(p => p.selected);
      if (!sel.length) return toast('Chọn các trang cần tách trước', 'info');
      exportPdf(sel, fileStem('Ho-so-PDF') + '_tach.pdf', `Đã tách ${sel.length} trang ra`);
    });
    $('btn-export-split-zip').addEventListener('click', async () => {
      const total = state.pages.length;
      if (!total) return toast('Chưa có trang nào', 'info');
      const mode = $('split-zip-mode').value, param = $('split-zip-param').value.trim();
      const chunks = [];
      if (mode === 'each') state.pages.forEach((p, i) => chunks.push({ name: `Trang_${i + 1}.pdf`, pages: [p] }));
      else if (mode === 'every') {
        const n = Math.max(1, parseInt(param, 10) || 2);
        for (let i = 0; i < total; i += n) chunks.push({ name: `Phan_${i / n + 1}_tr${i + 1}-${Math.min(i + n, total)}.pdf`, pages: state.pages.slice(i, i + n) });
      } else {
        pdfParseRanges(param, total).forEach(([a, b], k) => chunks.push({ name: `Khoang_${k + 1}_tr${a}-${b}.pdf`, pages: state.pages.slice(a - 1, b) }));
      }
      if (!chunks.length) return toast(`Khoảng trang chưa đúng (tập có ${total} trang), ví dụ: 1-3, 4-6, 7-`, 'err');
      try {
        const JSZip = await loadScriptOnce(CDN + 'jszip@3.10.1/dist/jszip.min.js', 'JSZip');
        const zip = new JSZip();
        for (let i = 0; i < chunks.length; i++) {
          const bytes = await buildPdfBytes(chunks[i].pages, { progressFrom: Math.round(i / chunks.length * 95), progressTo: Math.round((i + 1) / chunks.length * 95) });
          zip.file(chunks[i].name, bytes);
        }
        showProgress('Đang nén .zip...', 98);
        downloadBlob(await zip.generateAsync({ type: 'blob' }), fileStem('Tach-PDF') + '.zip');
        toast(`Đã tải ${chunks.length} file trong .zip`);
      } catch (e) {
        console.error(e);
        toast('Lỗi tách file: ' + e.message, 'err');
      } finally { hideProgress(); }
    });
    $('btn-export-images').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      const targets = targetIdx().map(i => state.pages[i]);
      const fmt = $('exp-img-fmt').value, ext = fmt === 'image/png' ? 'png' : 'jpg';
      const dpi = +$('exp-img-dpi').value || 150;
      try {
        const JSZip = await loadScriptOnce(CDN + 'jszip@3.10.1/dist/jszip.min.js', 'JSZip');
        const zip = new JSZip();
        const c = document.createElement('canvas');
        for (let i = 0; i < targets.length; i++) {
          showProgress(`Đang xuất ảnh ${i + 1}/${targets.length}...`, Math.round(((i + 1) / targets.length) * 95));
          const p = targets[i], src = state.sources.get(p.sourceId);
          const wPt = src.type === 'image' ? (p.rotation % 180 ? src.height : src.width) * 0.75 : await visualWidthPt(p, src);
          await renderPageToCanvas(p, c, wPt * dpi / 72, true);
          zip.file(`Trang_${String(state.pages.indexOf(p) + 1).padStart(3, '0')}.${ext}`, await canvasBytes(c, fmt, 0.9));
        }
        showProgress('Đang nén .zip...', 98);
        downloadBlob(await zip.generateAsync({ type: 'blob' }), fileStem('Anh-PDF') + '.zip');
        toast(`Đã xuất ${targets.length} ảnh`);
      } catch (e) {
        console.error(e);
        toast('Lỗi xuất ảnh: ' + e.message, 'err');
      } finally { hideProgress(); }
    });
    // all text: the PDF's own text where it matches what is shown, OCR for scans, cut or covered pages
    async function extractAllText() {
      const out = [];
      for (let i = 0; i < state.pages.length; i++) {
        const p = state.pages[i], src = state.sources.get(p.sourceId);
        showProgress(`Đang lấy chữ trang ${i + 1}/${state.pages.length}...`, Math.round(((i + 1) / state.pages.length) * 100));
        let text = src?.type === 'blank' ? '' : await pageTextLayer(p);
        if (text === null || (src?.type === 'pdf' && text.length < 3)) { // no text layer (a scan) or one that would not match the page
          showProgress(`Trang ${i + 1} là ảnh: đang đọc chữ (OCR)...`, Math.round(((i + 1) / state.pages.length) * 100), 'Lần đầu cần tải bộ đọc chữ (cần mạng)');
          text = await ocrPage(p, 'vie+eng');
        }
        out.push({ title: `Trang ${i + 1} (${p.sourceName})`, text: text || '' });
      }
      return out;
    }
    const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    $('btn-export-md').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      try {
        const parts = await extractAllText();
        const md = parts.map(p => `## ${p.title}\n\n${p.text}`).join('\n\n---\n\n');
        downloadBlob(new Blob([md], { type: 'text/markdown;charset=utf-8' }), fileStem('Trich-xuat') + '.md');
        toast('Đã lưu chữ ra file .md');
      } catch (e) { toast('Lỗi lấy chữ: ' + e.message, 'err'); }
      finally { hideProgress(); }
    });
    $('btn-export-doc').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      try {
        const parts = await extractAllText();
        const body = parts.map(p => `<h2>${escapeHtml(p.title)}</h2><p>${escapeHtml(p.text).replace(/\n/g, '<br/>')}</p>`).join('');
        const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>@page{size:A4;margin:2cm 2cm 2cm 3cm;}body{font-family:"Times New Roman",serif;font-size:14pt;line-height:1.4;}h2{font-size:13pt;}</style></head><body>${body}</body></html>`;
        downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), fileStem('Trich-xuat') + '.doc');
        toast('Đã lưu chữ ra file Word (.doc)');
      } catch (e) { toast('Lỗi lấy chữ: ' + e.message, 'err'); }
      finally { hideProgress(); }
    });

    /* ---------- mẹo nhanh, phím tắt, Esc ---------- */
    $('btn-open-guide').addEventListener('click', () => openModal('guide-modal'));
    $('guide-close').addEventListener('click', () => closeModal('guide-modal'));
    // Esc closes windows that hold no unsaved work (the sign and cover windows close with their own buttons)
    const ESC_CLOSE = { 'zoom-modal': () => closeModal('zoom-modal'), 'camera-modal': closeCamera, 'compare-modal': () => closeModal('compare-modal'), 'ocr-modal': () => closeModal('ocr-modal'), 'divider-modal': () => closeModal('divider-modal'), 'password-modal': () => $('pw-skip').click(), 'guide-modal': () => closeModal('guide-modal') };
    window.addEventListener('keydown', (e) => {
      const open = Array.from(document.querySelectorAll('#pdf-app .modal-backdrop.open')).filter(m => m.id !== 'progress-overlay');
      if (open.length) {
        const top = open[open.length - 1];
        if (e.key === 'Escape' && ESC_CLOSE[top.id]) { e.preventDefault(); ESC_CLOSE[top.id](); }
        else if (top.id === 'zoom-modal' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) openZoom(zoomIdx + (e.key === 'ArrowLeft' ? -1 : 1));
        return;
      }
      if ($('progress-overlay').classList.contains('open')) return;
      const el = document.activeElement;
      if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
      const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (mod && k === 'a' && state.pages.length) { e.preventDefault(); selectWhere(() => true); }
      else if (e.key === 'Delete' && state.pages.some(p => p.selected)) $('btn-del-pages').click();
    });

    syncRangeLabels();
    renderGrid();
  }

  // nạp thư viện ngoài khi cần (HEIC, ZIP, OCR...), dùng chung cho Studio và PDF Pro
  function loadScriptOnce(src, globalName) {
    return new Promise((resolve, reject) => {
      if (window[globalName]) return resolve(window[globalName]);
      const s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error('Không thể tải ' + globalName + '.')));
      s.onerror = () => { s.remove(); reject(new Error('Không thể tải ' + globalName + ' (cần kết nối mạng).')); };
      document.head.appendChild(s);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    const tool = document.documentElement.dataset.tool;
    if (page === 'home') { initHome(); if (tool === 'ho-tro-tai') initVideoTool(); else if (tool === 'pdf-pro') initPdfPro(); }
    else if (page === 'studio') initStudio();
    else if (page === 'guide') initGuide();
  });

  /* ======================================================================
     TRANG HỖ TRỢ TẢI VIDEO — tools/ho-tro-tai/index.html (khung giống home.html, data-tool="ho-tro-tai")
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
    const url = (String(text).match(/https?:\/\/\S+/i) || [''])[0];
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
      btn.disabled = true;
      let ok = false, msg = '';
      try {
        const res = await fetch('/api/contact', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'Báo lỗi trang tải video', contact: '(không để lại)', topic: 'Báo lỗi tải video', message: `Nền tảng: ${link.platform.name}\nLink: ${link.url}`, website: '' }),
        });
        ok = res.ok;
        if (!ok) msg = (await res.json().catch(() => ({}))).error || '';
      } catch (_) { /* offline or no Worker (local test server) */ }
      if (ok) { reported.add(link.url); btn.textContent = 'Đã báo lỗi, cảm ơn bạn!'; showToast('Đã gửi link lỗi cho MạnhNT, cảm ơn bạn!'); }
      else { btn.disabled = false; showToast(msg || 'Chưa gửi được. Bạn gửi link qua email contact@manh.info.vn giúp mình nhé.', 'error'); }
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
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { /* no offline copy, page still works */ });

    renderHistory();
  }

  /* ======================================================================
     TRANG CHỦ — home.html (địa chỉ /home; "/" là trang tạm index.html)
     ====================================================================== */
  function initHome() {
    // Khởi tạo bộ icon Lucide
    lucide.createIcons();

    // Trong iframe của home.html, toast hiện ở khung ngoài; mỗi trang mục giữ cửa sổ nổi của riêng nó (du-an.html, goc-chia-se.html)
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
      mobileMenuBtn.addEventListener('click', () => {
        mobileMenu.classList.toggle('hidden');
      });

      document.querySelectorAll('.mobile-nav-link').forEach(link => {
        link.addEventListener('click', () => {
          mobileMenu.classList.add('hidden');
        });
      });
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

    // Clipboard API first; the execCommand fallback (file:// or old browsers) reports failure via its return value, not by throwing
    async function copyToClipboard(text, successMsg) {
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch (_) {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
        textarea.remove();
      }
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
    }, { threshold: 0.12 });

    document.querySelectorAll('.reveal-on-scroll').forEach(el => revealObserver.observe(el));

    /* ---------------------------------------------------------------------
       4.5. BỘ LỌC DANH MỤC DỰ ÁN TRỰC TIẾP
    --------------------------------------------------------------------- */
    function filterProjects(category, activeBtn) {
      // Cập nhật trạng thái nút lọc
      document.querySelectorAll('.project-filter-btn').forEach(btn => {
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
    const PROJECTS_DATA = {
      studio: {
        badge: 'Image Tool • Xử lý ngay trên trình duyệt',
        title: 'Studio Xử Lý Ảnh Toàn Diện — Pro',
        desc: 'Bộ công cụ ảnh cho việc văn phòng. Ảnh được xử lý ngay trên trình duyệt, không tải lên máy chủ nào, nên dùng được cho giấy tờ và hồ sơ nội bộ.',
        features: [
          'Đổi cỡ, nén theo dung lượng mục tiêu (dưới 500 KB / 1 MB), đổi tên và đóng dấu hàng loạt; tự xóa EXIF/GPS khi xuất.',
          'Scan tài liệu chụp bằng điện thoại và 16 hiệu ứng ảnh, xem so sánh trước/sau.',
          'Tách chữ ký, con dấu, logo khỏi nền giấy để dán vào Word; che mờ khuôn mặt, biển số, số CCCD.',
          'Ghép lưới ảnh, xuất PDF A4 và làm ảnh thẻ 3×4, 4×6 chuẩn 300 DPI kèm tờ in 10×15 cm.'
        ],
        tags: ['HTML5 Canvas', 'JavaScript thuần', 'Xử lý trên máy', 'Không cần cài đặt']
      },
      vanbanden: {
        badge: 'Web & Desktop App • Phiên bản 2.4',
        title: 'Phần mềm Quản lý văn bản đến (VanBanDen)',
        desc: 'Phần mềm cho văn thư và chuyên viên tổng hợp: vào sổ văn bản đến, giao người xử lý, theo dõi hạn và tra cứu lại khi cần. Mình viết nó để thay cuốn sổ theo dõi và các file Excel rời bằng một danh sách chung.',
        features: [
          'Vào sổ văn bản đến với số đến tự tăng; báo ngay nếu số ký hiệu đã được nhập trước đó.',
          'Tô màu theo trạng thái: xanh là đã xong, vàng là đang xử lý, đỏ là còn dưới 24 giờ đến hạn.',
          'Tìm theo trích yếu, cơ quan ban hành hoặc người chủ trì giải quyết.',
          'Xuất bảng thống kê tình hình giải quyết văn bản theo tuần, theo tháng.'
        ],
        tags: ['HTML / Tailwind CSS', 'JavaScript', 'Lưu dữ liệu trên máy', 'Giao diện văn phòng']
      },
      videodl: {
        badge: 'Trang web + phần mềm Windows • YouTube, Facebook, TikTok',
        title: 'Hỗ trợ tải video YouTube, Facebook, TikTok',
        desc: 'Gồm hai phần. Trang web manh.info.vn/tools/ho-tro-tai/ kiểm tra link, xem trước video và hướng dẫn tải. Phần mềm nhỏ cho Windows 10/11 làm việc tải: máy chủ Flask chỉ chạy trên máy bạn, video tải thẳng từ nền tảng về máy.',
        features: [
          'Trang web: dán link (kể cả đoạn chia sẻ có lẫn chữ) để biết nền tảng, xem trước tiêu đề và ảnh bìa, lưu lịch sử link trên máy, báo link lỗi bằng một nút.',
          'Cài trang web như ứng dụng trên điện thoại, rồi chia sẻ link từ YouTube/TikTok/Facebook thẳng vào đó.',
          'YouTube đến 4K, thấy trước dung lượng; lấy riêng âm thanh MP3.',
          'TikTok luôn tải bản không logo; Facebook bản SD/HD, cả video riêng tư bạn xem được (dán mã nguồn trang, xử lý ngay trên máy).',
          'Tự chuyển sang H.264 khi máy không mở được bản 2K/4K hoặc TikTok 1080p.',
          'Lần chạy đầu tự tải Python, yt-dlp, ffmpeg; gỡ cài đặt ngay từ biểu tượng ở khay hệ thống.'
        ],
        tags: ['Python', 'yt-dlp', 'ffmpeg', 'PWA']
      },
      pdfpro: {
        badge: 'Web App • Xử lý PDF ngay trên trình duyệt',
        title: 'PDF Pro — ghép, tách, ký và soạn hồ sơ PDF',
        desc: 'Công cụ PDF cho việc soạn hồ sơ: gom nhiều file PDF và ảnh thành một tập, sắp lại trang, ký, đóng dấu rồi xuất. File được xử lý ngay trên trình duyệt, không tải lên máy chủ nào.',
        features: [
          'Ghép PDF và ảnh (cả HEIC từ iPhone), kéo thả đổi thứ tự, xoay, nhân bản, xóa trang; cắt đôi trang A3/sách mở; ghép xen kẽ 2 mặt scan; hoàn tác 30 bước.',
          'Chụp tài liệu bằng camera, làm sạch bản scan, tạo bản giả scan; ký tên, chèn chữ, đánh dấu, che thông tin nhạy cảm.',
          'Đánh số trang, chữ chìm, dấu giáp lai, mục lục và dấu trang (bookmark) theo từng file; chuẩn hóa khổ A4, gộp 2 hoặc 4 trang vào 1 tờ.',
          'Xuất PDF, tách thành nhiều file trong .zip, xuất ảnh; tìm từ khóa, đọc chữ trên bản scan (OCR tiếng Việt) và lưu ra .md hoặc Word.'
        ],
        tags: ['pdf.js', 'pdf-lib', 'Tesseract OCR', 'Xử lý trên máy']
      },
      portfolio: {
        badge: 'Website cá nhân • manh.info.vn',
        title: 'Website Cá nhân MạnhNT (manh.info.vn)',
        desc: 'Trang giới thiệu của Nguyễn Tiến Mạnh: hồ sơ, dự án, bài ghi chú và cách liên hệ. Khung trang đứng yên, chỉ phần nội dung ở giữa đổi theo mục bạn chọn, nên chuyển mục không phải tải lại cả trang.',
        features: [
          'Giới thiệu, Năng lực, Hành trình, Dự án, Dịch vụ, Góc chia sẻ và Liên hệ là bảy trang riêng. Bấm menu thì trang cũ mờ đi, trang mới trồi lên.',
          'Studio ảnh, PDF Pro và trang tải video mở ngay trong khung này. Địa chỉ đổi theo mục (ví dụ manh.info.vn/home#pdf-pro), nên gửi link cho người khác hay bấm Quay lại vẫn về đúng chỗ.',
          'Nền có các hạt sáng trôi chậm, nghiêng nhẹ theo chuột. Chế độ sáng/tối chọn một lần là dùng cho mọi trang.',
          'Nút Mời cà phê nằm ở đầu chân trang, tạo mã VietQR theo số ly bạn chọn.',
          'Chạy trên Cloudflare Workers. Lời nhắn ở mục Liên hệ về Telegram của mình, khóa bot giữ ở máy chủ nên không lộ ra trình duyệt.'
        ],
        tags: ['Tailwind CSS', 'Cloudflare Workers', 'VietQR', 'Telegram']
      },
      datacleaner: {
        badge: 'Web Utility • Xử lý trên máy',
        title: 'Bộ tiện ích chuẩn hóa và tra cứu dữ liệu hành chính',
        desc: 'Công cụ web làm sạch danh sách trước khi tổng hợp: tìm bản ghi trùng, thống nhất định dạng và đánh dấu dòng thiếu thông tin. Dữ liệu được xử lý ngay trên trình duyệt, không gửi lên máy chủ.',
        features: [
          'Viết hoa họ tên tiếng Việt cho đúng, thống nhất định dạng ngày/tháng/năm và số định danh.',
          'Tìm bản ghi trùng hoặc thiếu trường bắt buộc trước khi tổng hợp.',
          'Xử lý trên trình duyệt, dữ liệu nội bộ không đi ra ngoài.',
          'Sao chép kết quả dán thẳng vào Excel / Google Sheets, giữ nguyên các cột.'
        ],
        tags: ['JavaScript', 'Kiểm tra dữ liệu', 'Xử lý trên máy', 'Dùng với Excel']
      }
    };

    function openProjectModal(projectKey) {
      const project = PROJECTS_DATA[projectKey];
      if (!project) return;

      document.getElementById('modal-project-badge').textContent = project.badge;
      document.getElementById('modal-project-title').textContent = project.title;
      document.getElementById('modal-project-desc').textContent = project.desc;

      const featuresEl = document.getElementById('modal-project-features');
      featuresEl.innerHTML = project.features.map(item => `
        <li class="flex items-start gap-2.5">
          <span class="w-5 h-5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">✓</span>
          <span>${item}</span>
        </li>
      `).join('');

      const tagsEl = document.getElementById('modal-project-tags');
      tagsEl.innerHTML = project.tags.map(tag => `
        <span class="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-medium">${tag}</span>
      `).join('');

      placeModal(document.getElementById('project-modal'), true);
    }

    /* ---------------------------------------------------------------------
       6. LOGIC MỤC MỜI CÀ PHÊ & TẠO MÃ VIETQR ĐỘNG (MB BANK - 0973032890)
    --------------------------------------------------------------------- */
    const PRICE_PER_CUP = 30000;
    let selectedCups = 1;

    function updateCoffeeUI(cups) {
      const parsed = Math.max(1, Math.min(100, parseInt(cups, 10) || 1));
      selectedCups = parsed;
      document.querySelectorAll('.coffee-modal-cup').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.cups === selectedCups)));
      const modalCustom = document.getElementById('coffee-modal-custom');
      if (modalCustom && document.activeElement !== modalCustom) modalCustom.value = [1, 2, 3, 5].includes(selectedCups) ? '' : selectedCups;
    }

    const selectedCoffeeCups = () => selectedCups;

    function selectCoffeeCups(cups) {
      updateCoffeeUI(cups);
    }

    function openCoffeeModal() {
      const totalAmount = selectedCups * PRICE_PER_CUP;
      const finalNote = `Moi ManhNT ${selectedCups} ly ca phe`; // no diacritics: many banks strip or reject them in the transfer note

      document.getElementById('qr-amount-display').textContent = `${totalAmount.toLocaleString('vi-VN')} VNĐ`;
      document.getElementById('qr-cups-display').textContent = `(Tương đương ${selectedCups} ly cà phê gửi MạnhNT)`;
      document.getElementById('qr-note-text').textContent = finalNote;

      // Cập nhật đường dẫn ảnh VietQR động phóng to cho ngân hàng MB Bank - STK 0973032890
      const qrImg = document.getElementById('vietqr-image');
      if (qrImg) {
        const encodedNote = encodeURIComponent(finalNote);
        const encodedName = encodeURIComponent('NGUYEN TIEN MANH');
        qrImg.src = `https://img.vietqr.io/image/MB-0973032890-qr_only.png?amount=${totalAmount}&addInfo=${encodedNote}&accountName=${encodedName}`;
      }

      placeModal(document.getElementById('coffee-modal'), true);
    }

    function closeModal(modalId) {
      const modal = document.getElementById(modalId);
      if (modal && !modal.classList.contains('hidden')) placeModal(modal, false);
    }

    function placeModal(modal, open) {
      modal.classList.toggle('hidden', !open);
      modal.classList.toggle('flex', open);
      document.body.style.overflow = open ? 'hidden' : '';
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
    const ARTICLES_DATA = {
      vanbanden_ui: {
        category: 'Quy trình văn thư',
        meta: '12/11/2026 • 3 phút đọc',
        title: 'Theo dõi văn bản đến bằng màu trạng thái thay cho sổ giấy',
        paragraphs: [
          'Bộ phận văn thư mỗi ngày nhận hàng chục văn bản, mỗi văn bản có độ khẩn và hạn trả lời khác nhau. Theo dõi bằng sổ giấy hoặc một file Excel thì muốn biết văn bản nào sắp trễ hạn phải dò lại từng dòng.',
          'Trong VanBanDen, mỗi văn bản có một nhãn màu: xanh lá là đã xong, vàng là đang xử lý, đỏ là còn dưới 24 giờ đến hạn. Ô tìm kiếm tìm cùng lúc trong trích yếu, cơ quan ban hành và người chủ trì, nên tra lại văn bản cũ không cần nhớ số ký hiệu.',
          'Mở phần mềm ra, những dòng màu đỏ là việc cần làm trước trong ngày. Nếu bộ phận bạn chưa dùng phần mềm, cách tô màu này làm được ngay trong Excel bằng Conditional Formatting: so cột hạn xử lý với hàm TODAY() và đặt màu cho từng khoảng thời gian.'
        ]
      },
      cloudflare_pages: {
        category: 'Website & Cloudflare',
        meta: '28/11/2026 • 3 phút đọc',
        title: 'Đưa website tĩnh lên Cloudflare Workers với tên miền .info.vn',
        paragraphs: [
          'Trang cá nhân hay trang giới thiệu dự án phần lớn chỉ là HTML, CSS và JavaScript. Thuê VPS cho loại trang này vừa tốn phí hằng tháng vừa phải tự lo cập nhật bảo mật. Cloudflare Workers phục vụ được file tĩnh, và gói miễn phí là đủ cho một trang cá nhân.',
          'Với manh.info.vn, mọi file web nằm trong thư mục public. File wrangler.jsonc khai báo thư mục đó ở mục assets, còn một Worker nhỏ chỉ xử lý đường dẫn /api/contact để chuyển lời nhắn sang Telegram. Sửa xong, chạy npx wrangler deploy là bản mới lên mạng.',
          'Khóa bot Telegram không bao giờ viết vào mã nguồn. Mình lưu nó bằng lệnh npx wrangler secret put TELEGRAM_BOT_TOKEN; khi chạy thử trên máy thì để trong file .dev.vars và cho file này vào .gitignore. Tên miền .info.vn chuyển nameserver về Cloudflare, rồi gắn vào Worker làm Custom Domain, chứng chỉ HTTPS được cấp tự động.'
        ]
      },
      excel_automation: {
        category: 'Excel',
        meta: '09/12/2026 • 3 phút đọc',
        title: 'Gộp báo cáo từ nhiều file Excel bằng Power Query',
        paragraphs: [
          'Nhiều báo cáo tuần, báo cáo tháng có cấu trúc giống hệt nhau, chỉ khác số liệu. Vậy mà lần nào cũng phải mở từng file của từng bộ phận rồi chép sang file tổng.',
          'Cách mình làm: để tất cả file cùng mẫu vào một thư mục. Trong file tổng, vào Data > Get Data > From File > From Folder, chọn thư mục đó rồi bấm Combine & Transform Data. Power Query ghép các file thành một bảng, kèm cột tên file để biết dòng nào của bộ phận nào. Bỏ dòng trống và chỉnh kiểu dữ liệu một lần là xong.',
          'Kỳ sau chỉ cần chép file mới vào thư mục và bấm Data > Refresh All. Ở phần tính toán, mình dùng XLOOKUP thay cho VLOOKUP để không bị lệch khi chèn cột, FILTER và UNIQUE để lọc danh sách, LET để đặt tên cho các bước trung gian cho công thức dễ đọc.'
        ]
      }
    };

    function openArticleModal(articleKey) {
      const article = ARTICLES_DATA[articleKey];
      if (!article) return;

      document.getElementById('modal-article-category').textContent = article.category;
      document.getElementById('modal-article-meta').textContent = article.meta;
      document.getElementById('modal-article-title').textContent = article.title;

      const bodyEl = document.getElementById('modal-article-body');
      bodyEl.innerHTML = article.paragraphs.map(p => `<p>${p}</p>`).join('');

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

    const CONTACT_EMAIL = 'contact@manh.info.vn';
    // Turnstile anti-spam widget, only when a site key is set on the form
    const contactForm = document.getElementById('quick-contact-form');
    if (contactForm?.dataset.turnstileSitekey) {
      const box = document.getElementById('contact-turnstile');
      box.className = 'cf-turnstile';
      box.dataset.sitekey = contactForm.dataset.turnstileSitekey;
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
      s.async = true;
      document.head.appendChild(s);
    }

    // "Nhận tài nguyên" ở trang Dịch vụ chuyển sang trang Liên hệ kèm lời nhắn điền sẵn
    let prefill = null;
    try { prefill = JSON.parse(sessionStorage.getItem('contact-prefill')); sessionStorage.removeItem('contact-prefill'); } catch (_) {}
    if (prefill && contactForm) {
      document.getElementById('contact-topic').value = prefill.topic;
      document.getElementById('contact-message').value = prefill.message;
      document.getElementById('contact-name')?.focus({ preventScroll: true });
    }

    async function handleContactSubmit(event) {
      event.preventDefault();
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
        successDetail.textContent = `Cảm ơn ${name}! MạnhNT sẽ phản hồi qua ${contactInfo} sớm nhất có thể.`;
        successBox.classList.remove('hidden');
        showToast('Đã gửi lời nhắn thành công');
        return;
      }
      // 404/405: function not deployed, 501: not configured yet — otherwise it is a real error the visitor can fix or retry
      if (res && ![404, 405, 501].includes(res.status)) {
        const data = await res.json().catch(() => ({}));
        window.turnstile?.reset();
        successBox.classList.add('hidden');
        showToast(data.error || 'Chưa gửi được lời nhắn. Vui lòng thử lại.', 'error');
        return;
      }

      // fallback: the message goes out through the visitor's own email app
      const subject = `[manh.info.vn] ${topic} — ${name}`;
      const body = `${message}\n\n---\nHọ tên: ${name}\nLiên hệ: ${contactInfo}\nChủ đề: ${topic}`;
      (host || window).location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

      successTitle.textContent = 'Đã mở ứng dụng email để gửi lời nhắn!';
      successDetail.textContent = `Cảm ơn ${name}! Hãy bấm Gửi trong ứng dụng email vừa mở. Nếu máy chưa cài ứng dụng email, bạn gửi trực tiếp tới ${CONTACT_EMAIL}.`;
      successBox.classList.remove('hidden');
      showToast('Đã mở ứng dụng email với nội dung lời nhắn');
    }

    /* ---------------------------------------------------------------------
       10. YÊU CẦU NHẬN TÀI NGUYÊN / BIỂU MẪU MIỄN PHÍ
    --------------------------------------------------------------------- */
    function requestResource(resourceName) {
      try {
        sessionStorage.setItem('contact-prefill', JSON.stringify({
          topic: 'Tự động hóa Excel & Báo cáo',
          message: `Xin chào MạnhNT, mình muốn đăng ký nhận tài nguyên "${resourceName}". Nhờ bạn gửi qua thông tin liên hệ của mình nhé!`,
        }));
      } catch (_) { /* private mode: the contact page just opens empty */ }
      showToast(`Đã điền sẵn yêu cầu nhận "${resourceName}" ở form liên hệ!`);
      (host || window).location.hash = '#lien-he';
    }

    // khung ngoài: nạp vào iframe trang của #mục hiện tại; trang cũ mờ đi rồi trang mới trồi lên (css: is-leaving / is-entering)
    if (frame) {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let shown = frame.getAttribute('src');
      let leaveTimer = 0;
      const load = (url) => { try { frame.contentWindow.location.replace(url); } catch (_) { frame.src = url; } }; // replace: the hash change is the only history entry
      const show = (animate) => {
        const page = HOME_PAGES[homeKey(location.hash) || 'gioi-thieu'];
        if (page === shown) return;
        shown = page;
        const url = new URL(page, location.href).href;
        clearTimeout(leaveTimer);
        if (!animate || calm) return load(url);
        frame.classList.remove('is-entering');
        frame.classList.add('is-leaving');
        leaveTimer = setTimeout(() => load(url), 220);
      };
      frame.addEventListener('load', () => {
        frame.classList.remove('is-leaving', 'is-entering');
        void frame.offsetWidth; // restart the enter animation
        if (!calm) frame.classList.add('is-entering');
        // the particles follow the mouse over the page inside the frame too
        try { frame.contentWindow.addEventListener('mousemove', (e) => window.dispatchEvent(new MouseEvent('mousemove', { clientX: e.clientX, clientY: e.clientY }))); } catch (_) {}
      });
      frame.addEventListener('animationend', () => frame.classList.remove('is-entering'));
      show(false);
      window.addEventListener('hashchange', () => show(true));
      initHomeCanvas(document.getElementById('home-canvas'));
    }

    // Các hàm được gọi từ thuộc tính onclick/onsubmit… trong home.html và các trang mục
    Object.assign(window, { closeModal, copyToClipboard, selectedCoffeeCups, filterProjects, handleContactSubmit, openArticleModal, openCoffeeModal, openProjectModal, requestResource, selectCoffeeCups, showToast, toggleFaq });
  }

  // Nền hạt sáng nối chòm sao, nghiêng nhẹ theo chuột: giống index.html
  function initHomeCanvas(canvas) {
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    let width = 0, height = 0, particles = [], mouseX = 0, mouseY = 0, targetX = 0, targetY = 0;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const sameWidth = width === window.innerWidth && particles.length;
      width = window.innerWidth; height = window.innerHeight;
      canvas.width = width * dpr; canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (sameWidth) return; // mobile address bar showing/hiding: keep the particles where they are
      const count = Math.min(Math.floor((width * height) / 22000), 68);
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width, y: Math.random() * height, r: Math.random() * 1.6 + 0.6,
        vx: (Math.random() - 0.5) * 0.24, vy: (Math.random() - 0.5) * 0.24,
        depth: Math.random() * 0.8 + 0.2, alpha: Math.random() * 0.5 + 0.25,
      }));
    }
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', (e) => { targetX = (e.clientX / width - 0.5) * 28; targetY = (e.clientY / height - 0.5) * 28; });
    resize();
    (function frame() {
      ctx.clearRect(0, 0, width, height);
      mouseX += (targetX - mouseX) * 0.05; mouseY += (targetY - mouseY) * 0.05;
      const isDark = document.documentElement.classList.contains('dark');
      const dotRgb = isDark ? '147, 197, 253' : '37, 99, 235';
      const lineRgb = isDark ? '125, 211, 252' : '59, 130, 246';
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x += p.vx; p.y += p.vy;
        if (p.x < -10) p.x = width + 10; if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10; if (p.y > height + 10) p.y = -10;
        const x = p.x + mouseX * p.depth, y = p.y + mouseY * p.depth;
        ctx.beginPath(); ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${dotRgb}, ${isDark ? p.alpha : p.alpha * 0.55})`; ctx.fill();
        for (let k = i + 1; k < particles.length; k++) {
          const q = particles[k];
          const x2 = q.x + mouseX * q.depth, y2 = q.y + mouseY * q.depth;
          const d = (x - x2) * (x - x2) + (y - y2) * (y - y2);
          if (d < 13500) {
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2);
            ctx.strokeStyle = `rgba(${lineRgb}, ${(1 - d / 13500) * (isDark ? 0.14 : 0.09)})`; ctx.lineWidth = 0.8; ctx.stroke();
          }
        }
      }
      requestAnimationFrame(frame);
    })();
  }

  /* ======================================================================
     STUDIO XỬ LÝ ẢNH — tools/studio-xu-ly-anh-pro/index.html
     ====================================================================== */
  function initStudio() {
    (() => {
      'use strict';
      const $ = (s) => document.querySelector(s);
      const $$ = (s) => Array.from(document.querySelectorAll(s));

      /* =====================================================================
         1. CORE STABILITY, MEMORY GUARDS, THEME & DROPZONE BINDER
         ===================================================================== */
      // iPadOS reports itself as "Macintosh"; touch support tells it apart from a real Mac (Safari canvas limit ~16.7 MP)
      const IS_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
      const PREVIEW_MAX = 1600; // on-screen previews are rendered at most this size; downloads use full resolution
      const MAX_SAFE_DIM = IS_MOBILE ? 4096 : 8192;
      const yieldUI = () => new Promise(r => setTimeout(r, 0));
      const trackedUrls = new Set();

      window.addEventListener('dragover', (e) => e.preventDefault());
      window.addEventListener('drop', (e) => e.preventDefault());

      function makeObjUrl(blob) { const u = URL.createObjectURL(blob); trackedUrls.add(u); return u; }
      function freeObjUrl(u) { if (u && trackedUrls.has(u)) { URL.revokeObjectURL(u); trackedUrls.delete(u); } }
      function cloneCanvas(src) {
        const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
        c.getContext('2d').drawImage(src, 0, 0); return c;
      }
      function drawSafeCanvas(img) {
        const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
        const scale = Math.min(1, MAX_SAFE_DIM / Math.max(sw, sh, 1));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(sw * scale)); c.height = Math.max(1, Math.round(sh * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        return c;
      }
      // "Xóa ảnh": empty the preview canvases, show the placeholder again, disable the buttons that need an image
      function clearStage(canvases, empties, buttons) {
        canvases.forEach(id => { const c = $('#' + id); c.width = 0; c.height = 0; });
        empties.forEach(id => $('#' + id).classList.remove('hidden'));
        buttons.forEach(id => { $('#' + id).disabled = true; });
      }
      function downscaleCanvas(src, maxDim) {
        const s = Math.min(1, maxDim / Math.max(src.width, src.height, 1));
        if (s === 1) return src;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s));
        const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
        return c;
      }
      function toast(msg, isWarn = false) {
        const el = document.createElement('div');
        el.className = 'toast-pill' + (isWarn ? ' warn' : '');
        el.textContent = msg;
        $('#toastWrap').appendChild(el);
        setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, isWarn ? 4200 : 2800);
      }
      function fmtBytes(b) {
        if (b < 1024) return b + ' B';
        if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
        return (b / 1048576).toFixed(2) + ' MB';
      }
      function slugifyVN(str) {
        return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
          .replace(/[^a-z0-9\s_-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-');
      }
      // Rough "is this photo good enough to submit" check on a 1024 px copy (smaller copies hide camera shake).
      // Warnings only, never blocks. blur = strongest edges (99.9th percentile of |Laplacian|) are weak; skipped for flat images.
      // contrast = spread between the 0.1% darkest and 0.1% brightest pixels, so a white page with only a signature still passes.
      // No "too bright" warning: a clean white scan cannot be told apart from an over-exposed photo this way.
      // Calibrated in Chrome on 12 MP samples: sharp photo/document/signature 80-430, 3px blur 40-110, 6px+ blur 15-23; fog range 27.
      const QUALITY_LIMITS = { minSide: 640, dark: 60, flatRange: 40, blurEdge: 30 };
      function assessImageQuality(src) {
        const s = Math.min(1, 1024 / Math.max(src.width, src.height));
        const w = Math.max(3, Math.round(src.width * s)), h = Math.max(3, Math.round(src.height * s));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
        const lum = new Uint32Array(256); let sum = 0;
        for (let i = 0, p = 0; i < g.length; i++, p += 4) { const y = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]; g[i] = y; sum += y; lum[y | 0]++; }
        const n = g.length, mean = sum / n;
        const lumPct = (q) => { let a = 0; for (let v = 0; v < 256; v++) { a += lum[v]; if (a >= n * q) return v; } return 255; };
        const range = lumPct(0.999) - lumPct(0.001);
        const hist = new Uint32Array(1021); let cnt = 0;
        for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
          const i = y * w + x, lap = Math.abs(4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]);
          hist[Math.min(1020, lap | 0)]++; cnt++;
        }
        let edge = 0, acc = 0; const target = cnt * 0.999;
        for (let v = 0; v < hist.length; v++) { acc += hist[v]; if (acc >= target) { edge = v; break; } }
        const L = QUALITY_LIMITS, issues = [];
        if (Math.max(src.width, src.height) < L.minSide) issues.push('Độ phân giải thấp');
        if (mean < L.dark) issues.push('Thiếu sáng');
        if (range < L.flatRange) issues.push('Tương phản thấp');
        else if (edge < L.blurEdge) issues.push('Có thể bị mờ');
        return { issues, mean: Math.round(mean), range, edge };
      }
      // "Đặt tên theo danh sách": one name per line in paste order; Excel rows (tab-separated) are joined
      function parseNameList(text) {
        const rows = String(text || '').replace(/\r/g, '').split('\n').map(r => r.split('\t').map(x => x.trim()).filter(Boolean).join(' '));
        while (rows.length && !rows[rows.length - 1]) rows.pop(); // blank rows in the middle keep their position
        return rows;
      }
      // two outputs with the same name would overwrite each other inside the ZIP
      function uniqueName(name, used) {
        let n = name, k = 2; const dot = name.lastIndexOf('.'), stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : '';
        while (used.has(n)) n = `${stem}-${k++}${ext}`;
        used.add(n); return n;
      }
      function downloadBlob(blob, filename) {
        const u = makeObjUrl(blob); const a = document.createElement('a');
        a.href = u; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => freeObjUrl(u), 2500);
      }
      function canvasToBlob(canvas, type = 'image/png', quality = 0.9) {
        return new Promise((res) => canvas.toBlob(b => res(b), type, quality));
      }
      function hexToRgb(hex) {
        const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '#ffffff');
        return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
      }
      function rgbToHex(r, g, b) {
        return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
      }
      function isHeicFile(file) {
        const n = (file?.name || '').toLowerCase(), t = (file?.type || '').toLowerCase();
        return n.endsWith('.heic') || n.endsWith('.heif') || t.includes('heic') || t.includes('heif');
      }
      function normalizeHeicResult(res) { return Array.isArray(res) ? res[0] : res; }

      function checkSoftLimits(files, maxMB, maxCount, label) {
        if (maxCount && files.length > maxCount) {
          toast(`${label}: Đã chọn ${files.length} ảnh (khuyến nghị <= ${maxCount} ảnh/lần để mượt).`, true);
        }
        const over = files.filter(f => f.size > maxMB * 1024 * 1024);
        if (over.length) {
          toast(`${label}: Có ${over.length} ảnh lớn hơn ${maxMB} MB — sẽ tự hạ ngưỡng an toàn ${MAX_SAFE_DIM}px.`, true);
        }
      }

      function bindDropZone(dropSel, inputSel, { multiple = false, maxMB = 20, maxCount = 0, label = 'Tab', onFiles }) {
        const zone = $(dropSel), input = $(inputSel);
        if (!zone || !input) return;
        zone.dataset.dropBound = '1';
        const handle = async (rawList) => {
          const imgs = Array.from(rawList || []).filter(f => f.type.startsWith('image/') || isHeicFile(f));
          if (!imgs.length) return toast('Vui lòng chọn hoặc kéo thả file ảnh hợp lệ (JPG, PNG, WEBP, HEIC).', true);
          const picked = multiple ? imgs : [imgs[0]];
          checkSoftLimits(picked, maxMB, maxCount, label);
          try { await onFiles(picked); } catch (err) { toast(`${label}: ${err.message}`, true); }
        };
        zone.addEventListener('click', (e) => { if (e.target !== input) input.click(); });
        zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
        zone.addEventListener('dragenter', (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('dragover'); });
        zone.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('dragover'); });
        zone.addEventListener('dragleave', (e) => {
          e.preventDefault(); e.stopPropagation();
          if (!zone.contains(e.relatedTarget)) zone.classList.remove('dragover');
        });
        zone.addEventListener('drop', async (e) => {
          e.preventDefault(); e.stopPropagation(); zone.classList.remove('dragover');
          if (e.dataTransfer?.files?.length) await handle(e.dataTransfer.files);
        });
        input.addEventListener('change', async (e) => {
          if (e.target.files?.length) await handle(e.target.files);
          e.target.value = '';
        });
      }

      async function loadImageFromFile(file) {
        let srcBlob = file;
        if (isHeicFile(file)) {
          toast('Đang giải mã ảnh HEIC từ iPhone...');
          try {
            const heic2any = await loadScriptOnce('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js', 'heic2any');
            srcBlob = normalizeHeicResult(await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 }));
          } catch (_) {
            throw new Error(`Không giải mã được HEIC "${file.name}" (cần internet để tải bộ giải mã).`);
          }
        }
        const url = makeObjUrl(srcBlob);
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = () => { freeObjUrl(url); reject(new Error(`Không đọc được ảnh "${file.name}" (file hỏng hoặc định dạng không hỗ trợ).`)); };
          im.src = url;
        });
        return { img, url, srcBlob };
      }

      /* Pure-JS EXIF/GPS Detector */
      function detectExifGps(arrayBuffer) {
        const view = new DataView(arrayBuffer);
        if (view.byteLength < 12 || view.getUint16(0) !== 0xFFD8) return { hasExif: false, hasGps: false };
        let offset = 2;
        while (offset + 4 < view.byteLength) {
          const marker = view.getUint16(offset); offset += 2;
          if (marker === 0xFFE1) {
            const len = view.getUint16(offset);
            const hdr = String.fromCharCode(view.getUint8(offset + 2), view.getUint8(offset + 3), view.getUint8(offset + 4), view.getUint8(offset + 5));
            if (hdr === 'Exif') {
              const tiff = offset + 8, little = view.getUint16(tiff) === 0x4949;
              const ifdPos = tiff + view.getUint32(tiff + 4, little);
              let hasGps = false;
              if (ifdPos + 2 < view.byteLength) {
                const entries = view.getUint16(ifdPos, little);
                for (let i = 0; i < entries; i++) {
                  const p = ifdPos + 2 + i * 12;
                  if (p + 2 < view.byteLength && view.getUint16(p, little) === 0x8825) { hasGps = true; break; }
                }
              }
              return { hasExif: true, hasGps };
            }
            offset += len;
          } else if ((marker & 0xFF00) !== 0xFF00) break;
          else offset += view.getUint16(offset);
        }
        return { hasExif: false, hasGps: false };
      }

      /* Any metadata block that may carry GPS/camera/author info (EXIF, XMP, IPTC, PNG text chunks).
         Unknown or unparsable files count as "has metadata" so they are never passed through untouched. */
      function detectMetadata(arrayBuffer) {
        const v = new DataView(arrayBuffer), n = v.byteLength, tag = (o) => n >= o + 4 ? String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) : '';
        try {
          if (n > 4 && v.getUint16(0) === 0xFFD8) {                       // JPEG: APP1 (EXIF/XMP), APP13 (IPTC)
            for (let o = 2; o + 4 <= n;) {
              const m = v.getUint16(o); if (m === 0xFFE1 || m === 0xFFED) return true;
              if (m === 0xFFDA || (m & 0xFF00) !== 0xFF00) return false;   // start of scan: no more metadata segments
              o += 2 + v.getUint16(o + 2);
            }
            return false;
          }
          if (n > 8 && v.getUint32(0) === 0x89504E47) {                   // PNG: eXIf + text chunks
            for (let o = 8; o + 8 <= n;) {
              const t = tag(o + 4); if (['eXIf', 'tEXt', 'iTXt', 'zTXt'].includes(t)) return true;
              if (t === 'IEND') return false; o += 12 + v.getUint32(o);
            }
            return false;
          }
          if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {                    // WEBP: EXIF / XMP chunks
            for (let o = 12; o + 8 <= n;) {
              const t = tag(o); if (t === 'EXIF' || t === 'XMP ') return true;
              const s = v.getUint32(o + 4, true); o += 8 + s + (s & 1);
            }
            return false;
          }
        } catch (_) { /* truncated file: treat as unsafe below */ }
        return true;
      }

      /* Theme: shared site theme (setSiteTheme) — this page only syncs its sun/moon icons */
      const syncThemeIcons = () => { const t = document.documentElement.getAttribute('data-theme'); $('#icoSun').classList.toggle('hidden', t === 'light'); $('#icoMoon').classList.toggle('hidden', t === 'dark'); };
      syncThemeIcons(); document.addEventListener('site-theme', syncThemeIcons);
      $('#themeToggle').addEventListener('click', () => setSiteTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

      /* Tab Routing + URL ?the= Support */
      let activeTab = 'tab1';
      function switchMainTab(id) {
        activeTab = id;
        $$('.nav-tab[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
        $$('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== id));
      }
      $$('.nav-tab[data-tab]').forEach(btn => btn.addEventListener('click', () => switchMainTab(btn.dataset.tab)));
      $$('.t4-sub-btn').forEach(btn => btn.addEventListener('click', () => {
        $$('.t4-sub-btn').forEach(b => b.classList.toggle('active', b === btn));
        $$('.t4-panel').forEach(p => p.classList.toggle('hidden', p.id !== btn.dataset.sub));
      }));
      (() => {
        const q = new URLSearchParams(location.search).get('the') || location.hash.replace('#', '');
        const map = { 'hieu-ung': 'tab2', 'xoa-nen': 'tab3', 'van-phong': 'tab4' };
        if (map[q]) switchMainTab(map[q]);
      })();

      /* Global Ctrl+V Paste */
      window.addEventListener('paste', async (e) => {
        const files = Array.from(e.clipboardData?.files || []).filter(f => f.type.startsWith('image/') || isHeicFile(f));
        if (!files.length) return;
        try {
          if (activeTab === 'tab1') { checkSoftLimits(files, 30, 40, 'Tab 1'); await addTab1Files(files); return; } // addTab1Files reports per-file errors itself
          else if (activeTab === 'tab2') { checkSoftLimits([files[0]], 20, 0, 'Tab 2'); await loadEffectFile(files[0]); }
          else if (activeTab === 'tab3') { checkSoftLimits([files[0]], 15, 0, 'Tab 3'); await loadBgFile(files[0]); }
          else if (activeTab === 'tab4') {
            if (!$('#t4a').classList.contains('hidden')) { checkSoftLimits([files[0]], 20, 0, 'Tab 4A'); await loadRedactFile(files[0]); }
            else if (!$('#t4b').classList.contains('hidden')) { checkSoftLimits(files, 20, 50, 'Tab 4B'); await addCollageFiles(files); return; }
            else { checkSoftLimits([files[0]], 15, 0, 'Tab 4C'); await loadIdFile(files[0]); }
          }
          toast('Đã dán ảnh từ Clipboard!');
        } catch (err) { toast(err.message, true); }
      });

      /* =====================================================================
         2. TAB 1 — RESIZE, COMPRESS, WATERMARK, RENAME, EDIT & COMPARE
         ===================================================================== */
      const rState = { items: [], wmLogoImg: null, wmPos: 'br', compressMode: 'quality', editIdx: -1, cmpIdx: 0 };
      const PRESET_KEY = 'studio_img_user_presets';
      function getUserPresets() { try { return JSON.parse(localStorage.getItem(PRESET_KEY) || '[]'); } catch (_) { return []; } }
      function renderUserPresets() {
        const wrap = $('#rUserPresets'); wrap.innerHTML = '';
        getUserPresets().forEach((p, idx) => {
          const el = document.createElement('span');
          el.className = 'badge badge-accent'; el.style.cursor = 'pointer';
          el.innerHTML = `<span></span> <b data-del="${idx}" style="margin-left:4px;">&times;</b>`;
          el.firstElementChild.textContent = p.name; // user-typed: never parse as HTML
          el.addEventListener('click', (e) => {
            if (e.target.dataset.del !== undefined) {
              const arr = getUserPresets(); arr.splice(idx, 1);
              try { localStorage.setItem(PRESET_KEY, JSON.stringify(arr)); } catch (_) {}
              renderUserPresets(); return;
            }
            $('#rMode').value = p.mode; updateResizeModeUI();
            $('#rMaxPx').value = p.maxPx; $('#rPercent').value = p.percent;
            $('#rFixedW').value = p.fw; $('#rFixedH').value = p.fh;
            $('#rFitMode').value = p.fit; $('#rFormat').value = p.fmt;
            $('#rQuality').value = p.q; $('#rQualityVal').textContent = p.q + '%';
            toast('Đã áp dụng preset: ' + p.name);
          });
          wrap.appendChild(el);
        });
      }
      $('#rSavePresetBtn').addEventListener('click', () => {
        const name = $('#rPresetName').value.trim();
        if (!name) return toast('Nhập tên preset trước khi lưu.');
        const arr = getUserPresets();
        arr.push({ name, mode: $('#rMode').value, maxPx: $('#rMaxPx').value, percent: $('#rPercent').value, fw: $('#rFixedW').value, fh: $('#rFixedH').value, fit: $('#rFitMode').value, fmt: $('#rFormat').value, q: $('#rQuality').value });
        try { localStorage.setItem(PRESET_KEY, JSON.stringify(arr)); } catch (_) {}
        $('#rPresetName').value = ''; renderUserPresets(); toast('Đã lưu preset: ' + name);
      });
      renderUserPresets();

      function updateResizeModeUI() {
        const m = $('#rMode').value;
        $('#rModeMax').classList.toggle('hidden', m !== 'max');
        $('#rModePercent').classList.toggle('hidden', m !== 'percent');
        $('#rModeFixed').classList.toggle('hidden', m !== 'fixed');
      }
      $('#rMode').addEventListener('change', updateResizeModeUI);
      $$('.r-preset-btn').forEach(b => b.addEventListener('click', () => {
        const p = b.dataset.p.split(':'); $('#rMode').value = p[0]; updateResizeModeUI();
        if (p[0] === 'max') $('#rMaxPx').value = p[1];
        if (p[0] === 'percent') $('#rPercent').value = p[1];
        if (p[0] === 'fixed') { $('#rFixedW').value = p[1]; $('#rFixedH').value = p[2]; }
      }));
      // Values chosen to stay inside the limits most portals publish; the UI tells users to double-check
      const HOSO_PRESETS = {
        thpt: { name: 'Ảnh dự thi THPT 4×6', mode: 'fixed', fw: 400, fh: 600, fit: 'cover', kb: 500, dpi: false, note: '400×600 px · JPG · ≤ 500 KB' },
        hochieu: { name: 'Ảnh hộ chiếu online 4×6', mode: 'fixed', fw: 472, fh: 709, fit: 'cover', kb: 2048, dpi: true, note: '472×709 px · JPG · 300 DPI · ≤ 2 MB. Ảnh cần nền trắng: dùng Tab 4C nếu phải đổi nền' },
        giayto: { name: 'Giấy tờ nộp dịch vụ công', mode: 'max', max: 2000, kb: 1024, dpi: false, note: 'cạnh dài 2000 px · JPG · ≤ 1 MB mỗi ảnh' }
      };
      $$('.r-hoso-btn').forEach(b => b.addEventListener('click', () => {
        const p = HOSO_PRESETS[b.dataset.h];
        $('#rMode').value = p.mode; updateResizeModeUI();
        if (p.mode === 'max') $('#rMaxPx').value = p.max;
        else { $('#rFixedW').value = p.fw; $('#rFixedH').value = p.fh; $('#rFitMode').value = p.fit; }
        $('#rFormat').value = 'image/jpeg'; $('#rMaxKB').value = p.kb; $('#rDpi300').checked = p.dpi;
        $('.r-cmode-btn[data-cm="maxkb"]').click();
        $$('.r-hoso-btn').forEach(x => x.classList.toggle('btn-primary', x === b));
        toast(`Đã áp dụng mẫu "${p.name}": ${p.note}.`);
      }));
      // once the user changes a setting by hand the highlighted submission preset no longer describes it
      const clearHosoMark = () => $$('.r-hoso-btn').forEach(x => x.classList.remove('btn-primary'));
      ['#rMode', '#rMaxPx', '#rPercent', '#rFixedW', '#rFixedH', '#rFitMode', '#rFormat', '#rMaxKB', '#rQuality', '#rDpi300'].forEach(sel => { $(sel).addEventListener('input', clearHosoMark); $(sel).addEventListener('change', clearHosoMark); });
      $$('.r-preset-btn, .r-kb-pill, .r-cmode-btn[data-cm="quality"]').forEach(b => b.addEventListener('click', clearHosoMark));
      $$('.r-cmode-btn').forEach(b => b.addEventListener('click', () => {
        rState.compressMode = b.dataset.cm;
        $$('.r-cmode-btn').forEach(x => x.classList.toggle('active', x === b));
        $('#rQualityWrap').classList.toggle('hidden', rState.compressMode !== 'quality');
        $('#rMaxKBWrap').classList.toggle('hidden', rState.compressMode !== 'maxkb');
      }));
      $$('.r-kb-pill').forEach(b => b.addEventListener('click', () => { $('#rMaxKB').value = b.dataset.kb; }));
      $('#rQuality').addEventListener('input', () => $('#rQualityVal').textContent = $('#rQuality').value + '%');
      $('#rWmType').addEventListener('change', () => {
        const t = $('#rWmType').value;
        $('#rWmBody').classList.toggle('hidden', t === 'none');
        $('#rWmTextWrap').classList.toggle('hidden', t !== 'text');
        $('#rWmLogoWrap').classList.toggle('hidden', t !== 'logo');
      });
      $$('#wmPosGrid .pos-cell').forEach(cell => cell.addEventListener('click', () => {
        rState.wmPos = cell.dataset.pos;
        $$('#wmPosGrid .pos-cell').forEach(c => c.classList.toggle('active', c === cell));
      }));

      /* Dropzone #1 & #2 */
      bindDropZone('#rDropZone', '#rFileInput', { multiple: true, maxMB: 30, maxCount: 40, label: 'Tab 1', onFiles: addTab1Files });
      bindDropZone('#wmLogoDropZone', '#wmLogoInput', {
        multiple: false, maxMB: 5, maxCount: 1, label: 'Logo Watermark',
        onFiles: async ([file]) => {
          const { img, url } = await loadImageFromFile(file);
          rState.wmLogoImg = drawSafeCanvas(img); freeObjUrl(url);
          $('#wmLogoName').textContent = `${file.name} (${rState.wmLogoImg.width}×${rState.wmLogoImg.height})`;
          $('#wmLogoRemoveBtn').classList.remove('hidden');
          toast('Đã nạp ảnh Logo!');
        }
      });
      const removeLogo = (e) => {
        e.stopPropagation(); // the button sits inside the drop zone, which would open the file picker
        if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        rState.wmLogoImg = null; $('#wmLogoInput').value = '';
        $('#wmLogoName').textContent = 'Chưa chọn file logo'; $('#wmLogoRemoveBtn').classList.add('hidden');
        toast('Đã xóa logo.');
      };
      $('#wmLogoRemoveBtn').addEventListener('click', removeLogo);
      $('#wmLogoRemoveBtn').addEventListener('keydown', removeLogo);

      // Tab 1 keeps only the source blob + a small thumbnail per item; full-size pixels are decoded on demand
      // (40 phone photos held as canvases would need ~2 GB of RAM). `canvas` is set only after an edit.
      function makeThumbUrl(src) {
        const t = downscaleCanvas(src, 240);
        return t.toDataURL('image/jpeg', 0.7);
      }
      async function itemCanvas(it) {
        if (it.canvas) return it.canvas;
        const { img, url } = await loadImageFromFile(new File([it.srcBlob], it.name, { type: it.srcBlob.type || it.origType }));
        const c = drawSafeCanvas(img); freeObjUrl(url); return c;
      }
      async function addTab1Files(files) {
        for (const file of files) {
          try {
            const buf = await file.arrayBuffer(), exif = detectExifGps(buf), hasMeta = detectMetadata(buf);
            const { img, url, srcBlob } = await loadImageFromFile(file);
            const canvas = drawSafeCanvas(img); freeObjUrl(url);
            rState.items.push({
              name: file.name, origSize: file.size, origType: file.type || 'image/jpeg', origFile: file, srcBlob,
              origW: img.naturalWidth, origH: img.naturalHeight, w: canvas.width, h: canvas.height, canvas: null, edited: false,
              thumbUrl: makeThumbUrl(canvas), exif, hasMeta, focalX: 0.5, focalY: 0.5, quality: assessImageQuality(canvas),
              outBlob: null, outW: 0, outH: 0, outName: '', keptOriginal: false
            });
          } catch (err) { toast(err.message || ('Không đọc được file: ' + file.name), true); }
        }
        renderTab1List();
        const flagged = rState.items.filter(i => i.quality.issues.length).length;
        if (flagged) toast(`Có ${flagged} ảnh nên xem lại trước khi nộp (nhãn vàng: mờ, thiếu sáng, độ phân giải thấp...).`);
      }

      function renderTab1List() {
        const list = $('#rList'), has = rState.items.length > 0, hasOut = rState.items.some(i => i.outBlob);
        $('#rProcessBtn').disabled = !has; $('#rClearBtn').disabled = !has;
        $('#rDownloadZipBtn').disabled = !hasOut; $('#rCompareAllBtn').disabled = !hasOut;
        updateNameListInfo();
        if (!has) {
          list.innerHTML = '<div class="text-sm text-muted" style="text-align:center; padding:42px 12px;">Chưa có ảnh nào. Hãy kéo thả ảnh vào khung trên.</div>';
          return;
        }
        list.innerHTML = '';
        rState.items.forEach((it, idx) => {
          const div = document.createElement('div'); div.className = 'item-card';
          const exifBadge = (it.exif.hasGps ? '<span class="badge badge-warn">GPS (sẽ xóa)</span>' : (it.exif.hasExif ? '<span class="badge badge-accent">EXIF</span>' : ''))
            + it.quality.issues.map(q => `<span class="badge badge-warn" title="Kiểm tra tự động, chỉ mang tính gợi ý">⚠ ${q}</span>`).join(' ');
          let meta = `<span class="text-xs text-muted tabular">${it.w}×${it.h} · ${fmtBytes(it.origSize)}</span>`;
          if (it.outBlob) {
            const pct = Math.round((1 - it.outBlob.size / Math.max(1, it.origSize)) * 100);
            meta += ` → <strong class="text-xs tabular" style="color:var(--success)">${it.outW}×${it.outH} · ${fmtBytes(it.outBlob.size)} (${pct >= 0 ? '-' + pct : '+' + Math.abs(pct)}%)${it.keptOriginal ? ' · giữ ảnh gốc' : ''}</strong>`;
          }
          div.innerHTML = `
            <img class="item-thumb" src="${it.thumbUrl}" alt="" />
            <div style="min-width:0;">
              <div class="flex items-center gap-1 flex-wrap"><strong class="text-sm" style="word-break:break-all;" data-name></strong> ${exifBadge}</div>
              <div class="mt-2">${meta}</div>
            </div>
            <div class="flex gap-1">
              <button class="btn btn-sm" data-edit="${idx}">Sửa</button>
              ${it.outBlob ? `<button class="btn btn-success btn-sm" data-dl="${idx}">Tải</button>` : ''}
              <button class="btn btn-sm btn-ghost" data-del="${idx}" aria-label="Xóa ảnh">✕</button>
            </div>`;
          div.querySelector('[data-name]').textContent = it.outName || it.name; // file names can contain markup
          div.querySelector('[data-edit]').addEventListener('click', () => { if (!tab1Busy()) openEditModal(idx); });
          div.querySelector('[data-del]').addEventListener('click', () => { if (tab1Busy()) return; rState.items.splice(idx, 1); renderTab1List(); });
          const dl = div.querySelector('[data-dl]'); if (dl) dl.addEventListener('click', () => downloadBlob(it.outBlob, it.outName));
          list.appendChild(div);
        });
      }

      function renderResizedCanvas(srcCanvas, opts) {
        const sw = srcCanvas.width, sh = srcCanvas.height;
        let tw = sw, th = sh, capped = false;
        // every size is capped at MAX_SAFE_DIM: larger canvases fail silently (blank output) in browsers
        if (opts.mode === 'max') {
          const want = Math.max(16, opts.maxPx), m = Math.min(MAX_SAFE_DIM, want); capped = want > m;
          const s = (Math.max(sw, sh) > m || !opts.noUpscale) ? m / Math.max(sw, sh) : 1;
          tw = Math.max(1, Math.round(sw * s)); th = Math.max(1, Math.round(sh * s));
        } else if (opts.mode === 'percent') {
          const want = Math.max(0.01, opts.percent / 100), s = Math.min(want, MAX_SAFE_DIM / Math.max(sw, sh)); capped = s < want;
          tw = Math.max(1, Math.round(sw * s)); th = Math.max(1, Math.round(sh * s));
        } else if (opts.mode === 'fixed') {
          tw = Math.min(MAX_SAFE_DIM, Math.max(16, opts.fixedW)); th = Math.min(MAX_SAFE_DIM, Math.max(16, opts.fixedH));
          capped = tw < opts.fixedW || th < opts.fixedH;
        }
        const out = document.createElement('canvas'); out.width = tw; out.height = th; out.capped = capped;
        const ctx = out.getContext('2d');
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        if (opts.mode === 'fixed') {
          if (opts.fitMode === 'blur') {
            const sCov = Math.max(tw / sw, th / sh);
            ctx.save(); ctx.filter = 'blur(22px)';
            ctx.drawImage(srcCanvas, (tw - sw * sCov) / 2, (th - sh * sCov) / 2, sw * sCov, sh * sCov);
            ctx.restore();
            ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(0, 0, tw, th);
            const sCon = Math.min(tw / sw, th / sh);
            ctx.drawImage(srcCanvas, (tw - sw * sCon) / 2, (th - sh * sCon) / 2, sw * sCon, sh * sCon);
          } else if (opts.fitMode === 'cover') {
            const sCov = Math.max(tw / sw, th / sh), dw = sw * sCov, dh = sh * sCov;
            const ox = Math.min(0, Math.max(tw - dw, tw / 2 - dw * (opts.focalX ?? 0.5)));
            const oy = Math.min(0, Math.max(th - dh, th / 2 - dh * (opts.focalY ?? 0.5)));
            ctx.drawImage(srcCanvas, ox, oy, dw, dh);
          } else {
            ctx.fillStyle = opts.bgColor || '#ffffff'; ctx.fillRect(0, 0, tw, th);
            const sCon = Math.min(tw / sw, th / sh);
            ctx.drawImage(srcCanvas, (tw - sw * sCon) / 2, (th - sh * sCon) / 2, sw * sCon, sh * sCon);
          }
        } else {
          if (opts.format === 'image/jpeg') { ctx.fillStyle = opts.bgColor || '#ffffff'; ctx.fillRect(0, 0, tw, th); }
          ctx.drawImage(srcCanvas, 0, 0, tw, th);
        }
        return out;
      }

      function applyWatermark(canvas, wm) {
        if (!wm || wm.type === 'none') return;
        const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
        const m = Math.round(Math.min(w, h) * (wm.margin / 100));
        ctx.save(); ctx.globalAlpha = Math.max(0.05, Math.min(1, wm.opacity / 100));
        const drawAt = (x, y, align, base) => {
          if (wm.type === 'text') {
            const fs = Math.max(12, Math.round(Math.min(w, h) * (wm.size / 100)));
            ctx.font = `700 ${fs}px sans-serif`; ctx.fillStyle = wm.color || '#ffffff';
            ctx.textAlign = align; ctx.textBaseline = base;
            ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 4;
            ctx.fillText(wm.text || 'Watermark', x, y);
          } else if (wm.type === 'logo' && wm.logoImg) {
            const lw = Math.max(24, Math.round(w * (wm.size / 100) * 3));
            const lh = Math.round(lw * (wm.logoImg.height / wm.logoImg.width));
            const dx = align === 'right' ? x - lw : (align === 'center' ? x - lw / 2 : x);
            const dy = base === 'bottom' ? y - lh : (base === 'middle' ? y - lh / 2 : y);
            ctx.drawImage(wm.logoImg, dx, dy, lw, lh);
          }
        };
        if (wm.tile) {
          const step = Math.max(120, Math.round(Math.min(w, h) * 0.28));
          ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 6);
          for (let y = -h; y < h; y += step) for (let x = -w; x < w; x += step) drawAt(x, y, 'center', 'middle');
        } else {
          const map = {
            tl: [m, m, 'left', 'top'], tc: [w / 2, m, 'center', 'top'], tr: [w - m, m, 'right', 'top'],
            ml: [m, h / 2, 'left', 'middle'], mc: [w / 2, h / 2, 'center', 'middle'], mr: [w - m, h / 2, 'right', 'middle'],
            bl: [m, h - m, 'left', 'bottom'], bc: [w / 2, h - m, 'center', 'bottom'], br: [w - m, h - m, 'right', 'bottom']
          };
          const [x, y, a, b] = map[wm.pos] || map.br; drawAt(x, y, a, b);
        }
        ctx.restore();
      }

      async function compressToTargetKB(canvas, mime, targetKB) {
        const targetBytes = targetKB * 1024;
        let cur = canvas;
        if (mime === 'image/png') {
          let blob = await canvasToBlob(cur, mime);
          for (let i = 0; i < 6 && blob.size > targetBytes && cur.width > 120; i++) {
            const n = document.createElement('canvas'); n.width = Math.round(cur.width * 0.8); n.height = Math.round(cur.height * 0.8);
            n.getContext('2d').drawImage(cur, 0, 0, n.width, n.height); cur = n; blob = await canvasToBlob(cur, mime);
          }
          return { blob, canvas: cur };
        }
        let lo = 0.08, hi = 0.96, best = null;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2, b = await canvasToBlob(cur, mime, mid);
          if (b.size <= targetBytes) { best = b; lo = mid; } else hi = mid;
        }
        if (!best) {
          best = await canvasToBlob(cur, mime, 0.08);
          for (let i = 0; i < 5 && best.size > targetBytes && cur.width > 120; i++) {
            const n = document.createElement('canvas'); n.width = Math.round(cur.width * 0.78); n.height = Math.round(cur.height * 0.78);
            n.getContext('2d').drawImage(cur, 0, 0, n.width, n.height); cur = n; best = await canvasToBlob(cur, mime, 0.4);
          }
        }
        return { blob: best, canvas: cur };
      }

      function formatBatchName(tpl, origName, idx, start, pad, w, h, mime, listName = '') {
        const base = slugifyVN(origName.replace(/\.[^/.]+$/, '')) || 'anh';
        const stt = String(start + idx).padStart(pad, '0');
        const d = new Date();
        const ngay = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
        const raw = (tpl || '{ten}').replace(/\{ds\}/gi, () => listName || base).replace(/\{ten\}/gi, base).replace(/\{stt\}/gi, stt).replace(/\{rong\}/gi, w).replace(/\{cao\}/gi, h).replace(/\{ngay\}/gi, ngay);
        const ext = mime === 'image/png' ? 'png' : (mime === 'image/webp' ? 'webp' : 'jpg');
        return `${slugifyVN(raw) || 'anh'}.${ext}`;
      }

      function updateNameListInfo() {
        const names = parseNameList($('#rNameList').value), n = rState.items.length, info = $('#rNameListInfo');
        if (!names.length) { info.textContent = ''; return; }
        const tpl = $('#rRenameTpl').value;
        info.textContent = !/\{ds\}/i.test(tpl) ? `Có ${names.length} tên. Thêm {ds} vào mẫu tên để dùng danh sách.`
          : !n ? `Có ${names.length} tên. Thêm ảnh theo đúng thứ tự trong danh sách.`
          : names.length === n ? `Khớp: ${n} tên cho ${n} ảnh.`
          : names.length < n ? `${names.length} tên cho ${n} ảnh: ảnh ${names.length + 1}–${n} dùng tên gốc.`
          : `${names.length} tên nhưng chỉ có ${n} ảnh: ${names.length - n} tên cuối không dùng.`;
      }
      $('#rNameList').addEventListener('input', () => {
        if (parseNameList($('#rNameList').value).length && !/\{ds\}/i.test($('#rRenameTpl').value)) {
          $('#rRenameTpl').value = '{ds}'; toast('Đã đổi mẫu tên thành {ds} để đặt tên theo danh sách.');
        }
        updateNameListInfo();
      });
      $('#rRenameTpl').addEventListener('input', updateNameListInfo);

      let tab1Running = false;
      function tab1Busy() { if (tab1Running) toast('Đang xử lý ảnh, vui lòng chờ xong.', true); return tab1Running; }
      $('#rProcessBtn').addEventListener('click', async () => {
        if (!rState.items.length || tab1Running) return;
        tab1Running = true;
        ['#rProcessBtn', '#rClearBtn', '#rDownloadZipBtn', '#rCompareAllBtn'].forEach(s => { $(s).disabled = true; });
        $('#rProgressBar').style.width = '0%'; $('#rProgressPct').textContent = '0%';
        $('#rProgressWrap').classList.remove('hidden');
        const opts = {
          mode: $('#rMode').value, maxPx: +$('#rMaxPx').value || 1200, percent: +$('#rPercent').value || 50,
          fixedW: +$('#rFixedW').value || 1200, fixedH: +$('#rFixedH').value || 630, fitMode: $('#rFitMode').value,
          noUpscale: $('#rNoUpscale').checked, format: $('#rFormat').value, bgColor: $('#rBgColor').value,
          compressMode: rState.compressMode, quality: (+$('#rQuality').value || 85) / 100,
          maxKB: +$('#rMaxKB').value || 300, keepSmaller: $('#rKeepSmaller').checked
        };
        const wm = {
          type: $('#rWmType').value, text: $('#rWmText').value, logoImg: rState.wmLogoImg,
          pos: rState.wmPos, tile: $('#rWmTile').checked, color: $('#rWmColor').value,
          size: +$('#rWmSize').value || 5, opacity: +$('#rWmOpacity').value || 55, margin: +$('#rWmMargin').value || 3
        };
        const tpl = $('#rRenameTpl').value, start = +$('#rRenameStart').value || 1, pad = +$('#rRenamePad').value || 2;
        const names = parseNameList($('#rNameList').value), usedNames = new Set(), dpi300 = $('#rDpi300').checked;
        let ok = 0, failed = 0, capped = false;
        try {
          for (let i = 0; i < rState.items.length; i++) {
            const it = rState.items[i];
            try {
              const mime = opts.format === 'keep' ? (it.origType === 'image/png' ? 'image/png' : 'image/jpeg') : opts.format;
              let outC = renderResizedCanvas(await itemCanvas(it), { ...opts, format: mime, focalX: it.focalX, focalY: it.focalY });
              capped = capped || outC.capped;
              applyWatermark(outC, wm);
              let blob;
              if (opts.compressMode === 'maxkb') { const r = await compressToTargetKB(outC, mime, opts.maxKB); blob = r.blob; outC = r.canvas; }
              else blob = await canvasToBlob(outC, mime, opts.quality);
              if (!blob) throw new Error('trình duyệt không tạo được file (ảnh quá lớn?)');
              // "Keep original if smaller" may only hand back the untouched original when it is truly equivalent:
              // same pixels (no edit, no resize, no watermark), a browser-safe format, and no EXIF/GPS to leak.
              const sameAsOriginal = !it.edited && wm.type === 'none' && outC.width === it.origW && outC.height === it.origH;
              const safeOriginal = ['image/jpeg', 'image/png', 'image/webp'].includes(it.origType) && !it.hasMeta;
              it.keptOriginal = !!(opts.keepSmaller && it.origFile && blob.size > it.origSize && sameAsOriginal && safeOriginal);
              if (it.keptOriginal) blob = it.origFile;
              else if (dpi300 && mime === 'image/jpeg') blob = await jpegWithDpi(blob, 300);
              it.outBlob = blob; it.outW = outC.width; it.outH = outC.height;
              it.outName = uniqueName(formatBatchName(tpl, it.name, i, start, pad, outC.width, outC.height, it.keptOriginal ? it.origType : mime, names[i]), usedNames);
              ok++;
            } catch (err) {
              failed++; it.outBlob = null;
              toast(`Lỗi khi xử lý "${it.name}": ${err.message}`, true);
            }
            const pct = Math.round(((i + 1) / rState.items.length) * 100);
            $('#rProgressBar').style.width = pct + '%'; $('#rProgressPct').textContent = pct + '%';
            await yieldUI();
          }
        } finally {
          tab1Running = false;
          setTimeout(() => $('#rProgressWrap').classList.add('hidden'), 400);
          renderTab1List();
        }
        if (capped) toast(`Kích thước vượt giới hạn an toàn ${MAX_SAFE_DIM}px của thiết bị nên đã được giảm xuống.`, true);
        toast(failed ? `Xong ${ok}/${ok + failed} ảnh, ${failed} ảnh lỗi.` : `Đã xử lý xong ${ok} ảnh!`, failed > 0);
      });

      $('#rDownloadZipBtn').addEventListener('click', async () => {
        const done = rState.items.filter(i => i.outBlob); if (!done.length) return;
        try {
          const JSZip = await loadScriptOnce('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip');
          const zip = new JSZip(); done.forEach(i => zip.file(i.outName, i.outBlob));
          downloadBlob(await zip.generateAsync({ type: 'blob' }), 'studio-anh-pro.zip');
          toast('Đã tải gói ZIP!');
        } catch (_) { toast('Không tải được JSZip khi offline. Vui lòng tải lẻ từng ảnh.', true); }
      });
      $('#rClearBtn').addEventListener('click', () => { if (tab1Busy()) return; rState.items = []; renderTab1List(); });

      /* Edit Modal */
      const editState = { work: null, crop: null, dragging: false, sx: 0, sy: 0, focalMode: false, fx: 0.5, fy: 0.5 };
      async function openEditModal(idx) {
        rState.editIdx = idx; const it = rState.items[idx];
        try { editState.work = cloneCanvas(await itemCanvas(it)); } catch (err) { return toast(err.message, true); }
        editState.crop = null; editState.focalMode = false;
        editState.fx = it.focalX ?? 0.5; editState.fy = it.focalY ?? 0.5;
        $('#editFocalBtn').classList.remove('is-active');
        $('#editModal').classList.remove('hidden'); renderEditCanvas();
      }
      function renderEditCanvas() {
        const c = $('#editCanvas'), w = editState.work; c.width = w.width; c.height = w.height;
        const ctx = c.getContext('2d'); ctx.drawImage(w, 0, 0);
        if (editState.crop) {
          const { x, y, cw, ch } = editState.crop;
          ctx.fillStyle = 'rgba(0,0,0,0.48)';
          ctx.fillRect(0, 0, c.width, y); ctx.fillRect(0, y + ch, c.width, c.height - y - ch);
          ctx.fillRect(0, y, x, ch); ctx.fillRect(x + cw, y, c.width - x - cw, ch);
          ctx.strokeStyle = '#6366f1'; ctx.lineWidth = Math.max(2, c.width / 280); ctx.strokeRect(x, y, cw, ch);
        }
        ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = Math.max(2, c.width / 250);
        ctx.beginPath(); ctx.arc(editState.fx * c.width, editState.fy * c.height, Math.max(8, c.width / 60), 0, Math.PI * 2); ctx.stroke();
      }
      function transformEdit(fn) { const s = editState.work, d = document.createElement('canvas'); fn(s, d); editState.work = d; editState.crop = null; renderEditCanvas(); }
      $('#editRotL').addEventListener('click', () => transformEdit((s, d) => { d.width = s.height; d.height = s.width; const x = d.getContext('2d'); x.translate(0, d.height); x.rotate(-Math.PI / 2); x.drawImage(s, 0, 0); }));
      $('#editRotR').addEventListener('click', () => transformEdit((s, d) => { d.width = s.height; d.height = s.width; const x = d.getContext('2d'); x.translate(d.width, 0); x.rotate(Math.PI / 2); x.drawImage(s, 0, 0); }));
      $('#editFlipH').addEventListener('click', () => transformEdit((s, d) => { d.width = s.width; d.height = s.height; const x = d.getContext('2d'); x.translate(d.width, 0); x.scale(-1, 1); x.drawImage(s, 0, 0); }));
      $('#editFlipV').addEventListener('click', () => transformEdit((s, d) => { d.width = s.width; d.height = s.height; const x = d.getContext('2d'); x.translate(0, d.height); x.scale(1, -1); x.drawImage(s, 0, 0); }));
      $('#editFocalBtn').addEventListener('click', () => { editState.focalMode = !editState.focalMode; $('#editFocalBtn').classList.toggle('is-active', editState.focalMode); });
      $('#editResetCrop').addEventListener('click', () => { editState.crop = null; renderEditCanvas(); });
      $('#editCanvas').addEventListener('pointerdown', (e) => {
        const r = e.target.getBoundingClientRect();
        const x = (e.clientX - r.left) * (e.target.width / r.width), y = (e.clientY - r.top) * (e.target.height / r.height);
        if (editState.focalMode) { editState.fx = Math.max(0, Math.min(1, x / e.target.width)); editState.fy = Math.max(0, Math.min(1, y / e.target.height)); renderEditCanvas(); return; }
        editState.dragging = true; editState.sx = x; editState.sy = y;
      });
      $('#editCanvas').addEventListener('pointermove', (e) => {
        if (!editState.dragging) return;
        const r = e.target.getBoundingClientRect();
        const cx = (e.clientX - r.left) * (e.target.width / r.width), cy = (e.clientY - r.top) * (e.target.height / r.height);
        const W = e.target.width, H = e.target.height, sx = editState.sx, sy = editState.sy;
        let cw = cx - sx, ch = cy - sy;
        // room left inside the image in the drag direction; the crop never extends past the image edge
        const roomW = cw >= 0 ? W - sx : sx, roomH = ch >= 0 ? H - sy : sy;
        if ($('#editRatio').value !== 'free') {
          const [rw, rh] = $('#editRatio').value.split(':').map(Number);
          ch = Math.sign(ch || 1) * Math.abs(cw) * (rh / rw);
          const k = Math.min(1, roomW / Math.max(1e-6, Math.abs(cw)), roomH / Math.max(1e-6, Math.abs(ch))); // shrink both sides to keep the ratio
          cw *= k; ch *= k;
        } else {
          cw = Math.sign(cw) * Math.min(Math.abs(cw), roomW); ch = Math.sign(ch) * Math.min(Math.abs(ch), roomH);
        }
        editState.crop = { x: Math.min(sx, sx + cw), y: Math.min(sy, sy + ch), cw: Math.abs(cw), ch: Math.abs(ch) };
        renderEditCanvas();
      });
      ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, () => { editState.dragging = false; }));
      $('#editApplyBtn').addEventListener('click', () => {
        let fin = editState.work;
        if (editState.crop && editState.crop.cw > 10 && editState.crop.ch > 10) {
          const { x, y, cw, ch } = editState.crop, c = document.createElement('canvas');
          c.width = Math.round(cw); c.height = Math.round(ch);
          c.getContext('2d').drawImage(fin, x, y, cw, ch, 0, 0, c.width, c.height); fin = c;
        }
        const it = rState.items[rState.editIdx];
        it.canvas = fin; it.edited = true; it.w = fin.width; it.h = fin.height;
        it.thumbUrl = makeThumbUrl(fin); it.focalX = editState.fx; it.focalY = editState.fy; it.outBlob = null; it.quality = assessImageQuality(fin);
        $('#editModal').classList.add('hidden'); renderTab1List(); toast('Đã cập nhật ảnh!');
      });
      $('#editCloseBtn').addEventListener('click', () => $('#editModal').classList.add('hidden'));

      /* Compare Modal */
      // Decoded before/after pair for the item on screen only (outputs are kept as blobs, not canvases)
      const cmpCache = { it: null, out: null, src: null };
      async function renderCompareModal() {
        const done = rState.items.filter(i => i.outBlob); if (!done.length) return;
        rState.cmpIdx = Math.max(0, Math.min(done.length - 1, rState.cmpIdx));
        const it = done[rState.cmpIdx], c = $('#cmpCanvas');
        if (cmpCache.it !== it || cmpCache.blob !== it.outBlob) {
          try {
            const out = downscaleCanvas(await createImageBitmap(it.outBlob), PREVIEW_MAX), src = downscaleCanvas(await itemCanvas(it), PREVIEW_MAX);
            Object.assign(cmpCache, { it, blob: it.outBlob, out, src });
          } catch (err) { return toast(err.message || 'Không mở được ảnh để so sánh.', true); }
        }
        const pv = cmpCache.out;
        c.width = pv.width; c.height = pv.height;
        const ctx = c.getContext('2d'), split = (+$('#cmpRange').value / 100) * c.width;
        ctx.drawImage(pv, 0, 0);
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, c.height); ctx.clip(); ctx.drawImage(cmpCache.src, 0, 0, c.width, c.height); ctx.restore();
        ctx.strokeStyle = '#6366f1'; ctx.lineWidth = Math.max(2, c.width / 250);
        ctx.beginPath(); ctx.moveTo(split, 0); ctx.lineTo(split, c.height); ctx.stroke();
        const pct = Math.round((1 - it.outBlob.size / Math.max(1, it.origSize)) * 100);
        $('#cmpStats').textContent = `${it.outName} · Gốc: ${fmtBytes(it.origSize)} → Sau: ${fmtBytes(it.outBlob.size)} (${pct >= 0 ? '-' + pct : '+' + Math.abs(pct)}%)`;
        const strip = $('#cmpThumbs'); strip.innerHTML = '';
        done.forEach((d, i) => {
          const b = document.createElement('button'); b.className = 'btn btn-sm ' + (i === rState.cmpIdx ? 'btn-primary' : '');
          const p = Math.round((1 - d.outBlob.size / Math.max(1, d.origSize)) * 100);
          b.textContent = `#${i + 1} (${p >= 0 ? '-' + p : '+' + Math.abs(p)}%)`;
          b.addEventListener('click', () => { rState.cmpIdx = i; renderCompareModal(); });
          strip.appendChild(b);
        });
      }
      $('#rCompareAllBtn').addEventListener('click', () => { rState.cmpIdx = 0; $('#compareModal').classList.remove('hidden'); renderCompareModal(); });
      $('#cmpRange').addEventListener('input', renderCompareModal);
      $('#cmpPrevBtn').addEventListener('click', () => { rState.cmpIdx--; renderCompareModal(); });
      $('#cmpNextBtn').addEventListener('click', () => { rState.cmpIdx++; renderCompareModal(); });
      function closeCompare() { $('#compareModal').classList.add('hidden'); cmpCache.it = cmpCache.out = cmpCache.src = null; }
      $('#cmpCloseBtn').addEventListener('click', closeCompare);

      /* =====================================================================
         3. TAB 2 — 16 EFFECTS & DOCUMENT SCAN
         ===================================================================== */
      const EFFECTS = [
        { id: 'docscan', name: 'Scan tài liệu' }, { id: 'none', name: 'Gốc' },
        { id: 'bw', name: 'Đen trắng' }, { id: 'contrast', name: 'Tương phản cao' },
        { id: 'sepia', name: 'Sepia' }, { id: 'invert', name: 'Âm bản' },
        { id: 'sketch', name: 'Bút chì' }, { id: 'emboss', name: 'Dập nổi' },
        { id: 'sharpen', name: 'Làm nét' }, { id: 'blur', name: 'Mờ Gaussian' },
        { id: 'duotone', name: 'Duotone' }, { id: 'vintage', name: 'Cổ điển' },
        { id: 'grain', name: 'Hạt phim' }, { id: 'warm', name: 'Tông ấm' },
        { id: 'cool', name: 'Tông lạnh' }, { id: 'cartoon', name: 'Hoạt hình' }
      ];
      // orig/base are full resolution (used for downloads); pOrig/pBase/pOut are the on-screen preview copies
      const eState = { orig: null, base: null, pOrig: null, pBase: null, pOut: null, pScale: 1, fx: 'docscan', view: 'after', stack: 0, debounceId: null };
      bindDropZone('#eDropZone', '#eFileInput', { multiple: false, maxMB: 20, maxCount: 1, label: 'Tab 2', onFiles: async ([f]) => loadEffectFile(f) });

      // pxScale keeps pixel-sized effects (blur radius) looking the same on a downscaled preview
      function applyEffectCanvas(src, fxId, intensity, pxScale = 1) {
        const t = Math.max(0, Math.min(1, intensity / 100));
        const c = cloneCanvas(src), w = c.width, h = c.height, ctx = c.getContext('2d');
        if (t <= 0 || fxId === 'none') return c;
        if (fxId === 'blur') {
          const tmp = cloneCanvas(src); ctx.clearRect(0, 0, w, h); ctx.filter = `blur(${(t * 8 * pxScale).toFixed(2)}px)`;
          ctx.drawImage(tmp, 0, 0); ctx.filter = 'none'; return c;
        }
        const imgData = ctx.getImageData(0, 0, w, h), d = imgData.data, orig = new Uint8ClampedArray(d);
        if (fxId === 'docscan') {
          const bgC = document.createElement('canvas'); bgC.width = Math.max(8, Math.round(w / 18)); bgC.height = Math.max(8, Math.round(h / 18));
          bgC.getContext('2d').drawImage(src, 0, 0, bgC.width, bgC.height);
          const upC = document.createElement('canvas'); upC.width = w; upC.height = h; upC.getContext('2d').drawImage(bgC, 0, 0, w, h);
          const bg = upC.getContext('2d').getImageData(0, 0, w, h).data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * orig[i] + 0.587 * orig[i + 1] + 0.114 * orig[i + 2];
            const bgLum = Math.max(40, 0.299 * bg[i] + 0.587 * bg[i + 1] + 0.114 * bg[i + 2]);
            let norm = (lum / bgLum) * 255;
            norm = norm > 215 ? 255 : Math.max(0, Math.min(255, (norm - 128) * 1.9 + 135));
            d[i] = orig[i] * (1 - t) + norm * t; d[i + 1] = orig[i + 1] * (1 - t) + norm * t; d[i + 2] = orig[i + 2] * (1 - t) + norm * t;
          }
        } else if (fxId === 'emboss' || fxId === 'sharpen' || fxId === 'sketch') {
          const k = fxId === 'emboss' ? [-2, -1, 0, -1, 1, 1, 0, 1, 2] : (fxId === 'sharpen' ? [0, -1, 0, -1, 5, -1, 0, -1, 0] : [-1, -1, -1, -1, 8, -1, -1, -1, -1]);
          for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
            let r = 0, g = 0, b = 0, ki = 0;
            for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
              const p = ((y + ky) * w + (x + kx)) * 4, wv = k[ki++];
              r += orig[p] * wv; g += orig[p + 1] * wv; b += orig[p + 2] * wv;
            }
            const idx = (y * w + x) * 4;
            if (fxId === 'sketch') { const v = 255 - Math.min(255, Math.abs(r + g + b) / 2); r = g = b = v; }
            else if (fxId === 'emboss') { r += 128; g += 128; b += 128; }
            d[idx] = orig[idx] * (1 - t) + Math.max(0, Math.min(255, r)) * t;
            d[idx + 1] = orig[idx + 1] * (1 - t) + Math.max(0, Math.min(255, g)) * t;
            d[idx + 2] = orig[idx + 2] * (1 - t) + Math.max(0, Math.min(255, b)) * t;
          }
        } else {
          for (let i = 0; i < d.length; i += 4) {
            let r = orig[i], g = orig[i + 1], b = orig[i + 2];
            if (fxId === 'bw') { const v = 0.299 * r + 0.587 * g + 0.114 * b; r = g = b = v; }
            else if (fxId === 'sepia') { const nr = r * 0.393 + g * 0.769 + b * 0.189, ng = r * 0.349 + g * 0.686 + b * 0.168, nb = r * 0.272 + g * 0.534 + b * 0.131; r = nr; g = ng; b = nb; }
            else if (fxId === 'invert') { r = 255 - r; g = 255 - g; b = 255 - b; }
            else if (fxId === 'duotone') { const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255; r = 30 + l * 210; g = 45 + l * 140; b = 120 + l * 135; }
            else if (fxId === 'grain') { const n = (Math.random() - 0.5) * 65; r += n; g += n; b += n; }
            else if (fxId === 'vintage') { r = r * 0.9 + 28; g = g * 0.85 + 18; b = b * 0.7 + 15; }
            else if (fxId === 'contrast') { r = (r - 128) * 1.55 + 128; g = (g - 128) * 1.55 + 128; b = (b - 128) * 1.55 + 128; }
            else if (fxId === 'warm') { r += 28; g += 10; b -= 18; }
            else if (fxId === 'cool') { r -= 18; g += 8; b += 30; }
            else if (fxId === 'cartoon') { const lv = 5; r = Math.round(r / 255 * lv) * (255 / lv); g = Math.round(g / 255 * lv) * (255 / lv); b = Math.round(b / 255 * lv) * (255 / lv); }
            d[i] = orig[i] * (1 - t) + Math.max(0, Math.min(255, r)) * t;
            d[i + 1] = orig[i + 1] * (1 - t) + Math.max(0, Math.min(255, g)) * t;
            d[i + 2] = orig[i + 2] * (1 - t) + Math.max(0, Math.min(255, b)) * t;
          }
        }
        ctx.putImageData(imgData, 0, 0); return c;
      }

      function renderEffectGridThumbs() {
        const grid = $('#eGrid'); grid.innerHTML = '';
        let tSrc = null;
        if (eState.pBase) { tSrc = document.createElement('canvas'); tSrc.width = 92; tSrc.height = 60; tSrc.getContext('2d').drawImage(eState.pBase, 0, 0, 92, 60); }
        EFFECTS.forEach(fx => {
          const card = document.createElement('div'); card.className = 'fx-card ' + (eState.fx === fx.id ? 'active' : '');
          const url = tSrc ? applyEffectCanvas(tSrc, fx.id, 100).toDataURL('image/jpeg', 0.6) : '';
          card.innerHTML = `${url ? `<img src="${url}" alt="" />` : '<div style="height:34px;"></div>'}<span>${fx.name}</span>`;
          card.addEventListener('click', () => { eState.fx = fx.id; $$('.fx-card').forEach(el => el.classList.remove('active')); card.classList.add('active'); renderEffectPreview(); });
          grid.appendChild(card);
        });
      }
      renderEffectGridThumbs();

      // recompute=false only re-composites (split divider / view switch) without re-running the effect
      function renderEffectPreview(recompute = true) {
        if (!eState.pBase) return;
        if (recompute || !eState.pOut) eState.pOut = applyEffectCanvas(eState.pBase, eState.fx, +$('#eIntensity').value, eState.pScale);
        const out = eState.pOut, c = $('#eCanvas'); c.width = out.width; c.height = out.height;
        const ctx = c.getContext('2d');
        if (eState.view === 'before') ctx.drawImage(eState.pOrig, 0, 0, c.width, c.height);
        else if (eState.view === 'after') ctx.drawImage(out, 0, 0);
        else {
          const split = (+$('#eSplitRange').value / 100) * c.width;
          ctx.drawImage(out, 0, 0); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, c.height); ctx.clip();
          ctx.drawImage(eState.pOrig, 0, 0, c.width, c.height); ctx.restore();
          ctx.strokeStyle = '#6366f1'; ctx.lineWidth = Math.max(2, c.width / 250);
          ctx.beginPath(); ctx.moveTo(split, 0); ctx.lineTo(split, c.height); ctx.stroke();
        }
        $('#eEmpty').classList.add('hidden');
        $('#eResetBtn').disabled = false; $('#eKeepStackBtn').disabled = false; $('#eRemoveBtn').disabled = false;
        $('#eDownloadBtn').disabled = false; $('#eSendTab1Btn').disabled = false;
        $('#eStackBadge').textContent = eState.stack + ' lớp';
      }
      function setEffectBase(base) {
        eState.base = base; eState.pBase = downscaleCanvas(base, PREVIEW_MAX); eState.pScale = eState.pBase.width / base.width; eState.pOut = null;
      }
      function setEffectSource(c) {
        eState.orig = c; eState.pOrig = downscaleCanvas(c, PREVIEW_MAX); eState.stack = 0; setEffectBase(cloneCanvas(c));
        renderEffectGridThumbs(); renderEffectPreview();
      }
      // full-resolution result, computed only when the user downloads / sends / stacks
      function effectFullOutput() { return applyEffectCanvas(eState.base, eState.fx, +$('#eIntensity').value); }
      async function loadEffectFile(file) {
        const { img, url } = await loadImageFromFile(file);
        const c = drawSafeCanvas(img); freeObjUrl(url);
        setEffectSource(c);
      }
      $('#eFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        try { setEffectSource(cloneCanvas(await itemCanvas(rState.items[0]))); } catch (err) { toast(err.message, true); }
      });
      $('#eIntensity').addEventListener('input', () => {
        $('#eIntensityVal').textContent = $('#eIntensity').value + '%';
        clearTimeout(eState.debounceId); eState.debounceId = setTimeout(renderEffectPreview, 80);
      });
      $('#eKeepStackBtn').addEventListener('click', () => {
        if (!eState.base) return; setEffectBase(effectFullOutput()); eState.stack++;
        renderEffectGridThumbs(); renderEffectPreview(); toast('Đã giữ hiệu ứng hiện tại!');
      });
      $('#eResetBtn').addEventListener('click', () => {
        if (!eState.orig) return; setEffectBase(cloneCanvas(eState.orig)); eState.stack = 0;
        renderEffectGridThumbs(); renderEffectPreview();
      });
      $('#eRemoveBtn').addEventListener('click', () => {
        clearTimeout(eState.debounceId);
        Object.assign(eState, { orig: null, base: null, pOrig: null, pBase: null, pOut: null, stack: 0 });
        $('#eFileInput').value = ''; $('#eStackBadge').textContent = '0 lớp';
        clearStage(['eCanvas'], ['eEmpty'], ['eResetBtn', 'eKeepStackBtn', 'eRemoveBtn', 'eDownloadBtn', 'eSendTab1Btn']);
        renderEffectGridThumbs(); toast('Đã xóa ảnh khỏi Tab 2.');
      });
      $$('.e-view-btn').forEach(b => b.addEventListener('click', () => {
        eState.view = b.dataset.v; $$('.e-view-btn').forEach(x => x.classList.toggle('active', x === b));
        $('#eSplitWrap').classList.toggle('hidden', eState.view !== 'split'); renderEffectPreview(false);
      }));
      $('#eSplitRange').addEventListener('input', () => renderEffectPreview(false));
      $('#eDownloadBtn').addEventListener('click', async () => {
        if (!eState.base) return; const m = $('#eFormat').value, ext = m === 'image/png' ? 'png' : (m === 'image/webp' ? 'webp' : 'jpg');
        downloadBlob(await canvasToBlob(effectFullOutput(), m, 0.92), `hieu-ung-${eState.fx}.${ext}`);
      });
      $('#eSendTab1Btn').addEventListener('click', async () => {
        if (!eState.base) return; const b = await canvasToBlob(effectFullOutput(), 'image/png');
        await addTab1Files([new File([b], `hieu-ung-${eState.fx}.png`, { type: 'image/png' })]); toast('Đã đưa ảnh sang Tab 1!');
      });

      /* =====================================================================
         4. TAB 3 — REMOVE BG, FLOOD FILL, BFS DUST, BRUSH & PNG pHYs
         ===================================================================== */
      // src = full resolution (downloads); prev = preview copy (scale = prev/src); mask is painted at preview resolution
      const bState = { src: null, prev: null, scale: 1, out: null, mask: null, undo: [], redo: [], tool: 'none', view: 'after', drawing: false, debounceId: null, raf: 0 };
      const bMask = () => ({ data: bState.mask, w: bState.prev.width, h: bState.prev.height });
      function setBgSource(c) {
        bState.src = c; bState.prev = downscaleCanvas(c, PREVIEW_MAX); bState.scale = bState.prev.width / c.width;
        bState.mask = new Int8Array(bState.prev.width * bState.prev.height); bState.undo = []; bState.redo = []; updateBgUndoUI();
      }
      bindDropZone('#bDropZone', '#bFileInput', { multiple: false, maxMB: 15, maxCount: 1, label: 'Tab 3', onFiles: async ([f]) => loadBgFile(f) });

      function pushBgUndo() {
        if (!bState.mask) return;
        bState.undo.push(new Int8Array(bState.mask));
        if (bState.undo.length > 8) bState.undo.shift();
        bState.redo = []; updateBgUndoUI();
      }
      function updateBgUndoUI() { $('#bUndoBtn').disabled = !bState.undo.length; $('#bRedoBtn').disabled = !bState.redo.length; }

      function removeDustBFS(alpha, w, h, minPixels) {
        if (minPixels <= 0) return;
        const vis = new Uint8Array(w * h), q = new Int32Array(w * h), comp = [];
        for (let i = 0; i < w * h; i++) {
          if (vis[i] || alpha[i] < 16) continue;
          let head = 0, tail = 0; q[tail++] = i; vis[i] = 1; comp.length = 0;
          while (head < tail) {
            const p = q[head++]; comp.push(p); const x = p % w, y = (p - x) / w;
            if (x > 0 && !vis[p - 1] && alpha[p - 1] >= 16) { vis[p - 1] = 1; q[tail++] = p - 1; }
            if (x + 1 < w && !vis[p + 1] && alpha[p + 1] >= 16) { vis[p + 1] = 1; q[tail++] = p + 1; }
            if (y > 0 && !vis[p - w] && alpha[p - w] >= 16) { vis[p - w] = 1; q[tail++] = p - w; }
            if (y + 1 < h && !vis[p + w] && alpha[p + w] >= 16) { vis[p + w] = 1; q[tail++] = p + w; }
          }
          if (comp.length < minPixels) for (let k = 0; k < comp.length; k++) alpha[comp[k]] = 0;
        }
      }

      function processBgRemoval(srcCanvas, opts, manualMask = null) {
        let work = srcCanvas;
        if (opts.rotate && Math.abs(opts.rotate) > 0.05) {
          const c = document.createElement('canvas'); c.width = srcCanvas.width; c.height = srcCanvas.height;
          const ctx = c.getContext('2d'); ctx.fillStyle = opts.bgHex || '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
          ctx.translate(c.width / 2, c.height / 2); ctx.rotate(opts.rotate * Math.PI / 180);
          ctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2); work = c;
        }
        const w = work.width, h = work.height, out = cloneCanvas(work), ctx = out.getContext('2d');
        const imgData = ctx.getImageData(0, 0, w, h), d = imgData.data;
        const [br, bg, bb] = hexToRgb(opts.bgHex), [ir, ig, ib] = hexToRgb(opts.inkHex);
        const tol = opts.tol, feather = Math.max(1, opts.feather), alpha = new Uint8Array(w * h);

        if (opts.mode === 'product') {
          const bgMask = new Uint8Array(w * h), q = new Int32Array(w * h); let head = 0, tail = 0;
          const isBg = (p) => Math.hypot(d[p * 4] - br, d[p * 4 + 1] - bg, d[p * 4 + 2] - bb) <= tol + feather;
          const push = (p) => { if (!bgMask[p] && isBg(p)) { bgMask[p] = 1; q[tail++] = p; } };
          for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
          for (let y = 0; y < h; y++) { push(y * w); push(y * w + (w - 1)); }
          while (head < tail) {
            const p = q[head++], x = p % w, y = (p - x) / w;
            if (x > 0) push(p - 1); if (x + 1 < w) push(p + 1); if (y > 0) push(p - w); if (y + 1 < h) push(p + w);
          }
          for (let p = 0; p < w * h; p++) alpha[p] = bgMask[p] ? 0 : 255;
        } else {
          for (let p = 0; p < w * h; p++) {
            const i = p * 4, dist = Math.hypot(d[i] - br, d[i + 1] - bg, d[i + 2] - bb);
            let a = 255;
            if (opts.mode === 'chroma') {
              const gDom = d[i + 1] - Math.max(d[i], d[i + 2]);
              if (dist < tol || gDom > 45) a = 0; else if (dist < tol + feather) a = Math.round(((dist - tol) / feather) * 255);
            } else {
              if (dist <= tol) a = 0; else if (dist < tol + feather) a = Math.round(((dist - tol) / feather) * 255);
            }
            if (opts.keepInk && a > 0 && Math.hypot(d[i] - ir, d[i + 1] - ig, d[i + 2] - ib) > tol * 2.1 + 35) a = 0;
            alpha[p] = a;
          }
        }
        if (opts.dust > 0) removeDustBFS(alpha, w, h, opts.dust);
        // manualMask: Int8Array of w*h, or { data, w, h } painted at preview resolution and sampled up here
        if (manualMask) {
          const mk = manualMask.data || manualMask, mw = manualMask.w || w, mh = manualMask.h || h;
          if (mk.length === mw * mh) {
            for (let y = 0; y < h; y++) {
              const row = Math.min(mh - 1, Math.floor(y * mh / h)) * mw;
              for (let x = 0; x < w; x++) {
                const m = mk[row + Math.min(mw - 1, Math.floor(x * mw / w))];
                if (m === -1) alpha[y * w + x] = 0; else if (m === 1) alpha[y * w + x] = 255;
              }
            }
          }
        }
        const darken = (opts.darken || 0) / 100, recolor = opts.recolor && opts.recolor !== 'keep' ? hexToRgb(opts.recolor) : null;
        for (let p = 0; p < w * h; p++) {
          const i = p * 4; let a = alpha[p];
          if (a > 0 && darken > 0) a = Math.min(255, Math.round(a * (1 + darken * 1.4)));
          d[i + 3] = a;
          if (a > 0 && recolor) { d[i] = recolor[0]; d[i + 1] = recolor[1]; d[i + 2] = recolor[2]; }
          else if (a > 0 && a < 240 && opts.defringe > 0) {
            const f = (opts.defringe / 100) * (1 - a / 255);
            d[i] = Math.max(0, Math.min(255, d[i] - (br - d[i]) * f * 0.5));
            d[i + 1] = Math.max(0, Math.min(255, d[i + 1] - (bg - d[i + 1]) * f * 0.5));
            d[i + 2] = Math.max(0, Math.min(255, d[i + 2] - (bb - d[i + 2]) * f * 0.5));
          }
        }
        ctx.putImageData(imgData, 0, 0);
        if (opts.trim) {
          let minX = w, minY = h, maxX = -1, maxY = -1;
          for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 12) {
            if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
          }
          if (maxX >= minX && maxY >= minY) {
            const pad = Math.max(0, opts.trimPad || 0), tw = maxX - minX + 1 + pad * 2, th = maxY - minY + 1 + pad * 2;
            const tc = document.createElement('canvas'); tc.width = tw; tc.height = th;
            tc.getContext('2d').drawImage(out, minX, minY, maxX - minX + 1, maxY - minY + 1, pad, pad, maxX - minX + 1, maxY - minY + 1);
            return tc;
          }
        }
        return out;
      }

      const CRC_TABLE = (() => {
        const t = new Uint32Array(256);
        for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
        return t;
      })();
      function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
      async function injectPngPhys(pngBlob, widthPx, widthCm) {
        const buf = new Uint8Array(await pngBlob.arrayBuffer());
        const ppm = Math.max(1000, Math.round(widthPx / (Math.max(0.5, widthCm) / 100)));
        const chunk = new Uint8Array(21), dv = new DataView(chunk.buffer);
        dv.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
        dv.setUint32(17, crc32(chunk.subarray(4, 17)));
        const res = new Uint8Array(buf.length + chunk.length);
        res.set(buf.subarray(0, 33), 0); res.set(chunk, 33); res.set(buf.subarray(33), 33 + chunk.length);
        return new Blob([res], { type: 'image/png' });
      }

      function getBgOpts(allowTrim = true) {
        const rc = $('#bRecolor').value;
        return {
          mode: $('#bMode').value, bgHex: $('#bBgColor').value, inkHex: $('#bInkColor').value, keepInk: $('#bKeepInk').checked,
          tol: +$('#bTol').value, feather: +$('#bFeather').value, darken: +$('#bDarken').value, defringe: +$('#bDefringe').value,
          dust: +$('#bDust').value, rotate: +$('#bRotate').value, recolor: rc === 'custom' ? $('#bRecolorCustom').value : rc,
          trim: allowTrim && $('#bTrim').checked, trimPad: +$('#bTrimPad').value || 0
        };
      }
      // Preview runs on bState.prev (≤ PREVIEW_MAX px): pixel-sized options are scaled to match the full-size result
      function getBgPreviewOpts() {
        const o = getBgOpts(bState.tool === 'none'), s = bState.scale;
        o.trimPad = Math.round(o.trimPad * s); o.dust = Math.round(o.dust * s * s);
        return o;
      }
      // recompute=false only re-composites (split divider / view switch)
      function renderBgPreview(recompute = true) {
        if (!bState.src) return;
        if (recompute || !bState.out) bState.out = processBgRemoval(bState.prev, getBgPreviewOpts(), bMask());
        const c = $('#bCanvas'); c.width = bState.out.width; c.height = bState.out.height;
        const ctx = c.getContext('2d');
        if (bState.view === 'before') ctx.drawImage(bState.prev, 0, 0, c.width, c.height);
        else if (bState.view === 'after') ctx.drawImage(bState.out, 0, 0);
        else {
          const split = (+$('#bSplitRange').value / 100) * c.width;
          ctx.drawImage(bState.out, 0, 0); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, c.height); ctx.clip();
          ctx.drawImage(bState.prev, 0, 0, c.width, c.height); ctx.restore();
          ctx.strokeStyle = '#6366f1'; ctx.lineWidth = Math.max(2, c.width / 250);
          ctx.beginPath(); ctx.moveTo(split, 0); ctx.lineTo(split, c.height); ctx.stroke();
        }
        $('#bEmpty').classList.add('hidden');
        $('#bAutoBgBtn').disabled = false; $('#bResetBtn').disabled = false; $('#bRemoveBtn').disabled = false; $('#bCopyWordBtn').disabled = false;
        $('#bDownloadPngBtn').disabled = false; $('#bDownloadJpgBtn').disabled = false; $('#bSendTab1Btn').disabled = false;
        const s = bState.scale, approx = s < 1 ? '≈ ' : '';
        $('#bInfo').textContent = `Đầu ra: ${approx}${Math.round(bState.out.width / s)} × ${Math.round(bState.out.height / s)} px`;
      }
      function scheduleBgRender() { clearTimeout(bState.debounceId); bState.debounceId = setTimeout(renderBgPreview, 120); }
      function bgFullOutput() { return processBgRemoval(bState.src, getBgOpts(true), bMask()); }

      async function loadBgFile(file) {
        const { img, url } = await loadImageFromFile(file);
        const c = drawSafeCanvas(img); freeObjUrl(url);
        setBgSource(c);
        const px = c.getContext('2d').getImageData(2, 2, 1, 1).data; $('#bBgColor').value = rgbToHex(px[0], px[1], px[2]);
        renderBgPreview();
      }
      $('#bFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        try { setBgSource(cloneCanvas(await itemCanvas(rState.items[0]))); } catch (err) { return toast(err.message, true); }
        renderBgPreview();
      });
      $('#bAutoBgBtn').addEventListener('click', () => {
        if (!bState.src) return;
        const px = bState.src.getContext('2d').getImageData(2, 2, 1, 1).data;
        $('#bBgColor').value = rgbToHex(px[0], px[1], px[2]); renderBgPreview(); toast('Đã tự dò màu nền góc ảnh!');
      });
      $('#bResetBtn').addEventListener('click', () => {
        if (!bState.src) return;
        bState.mask = new Int8Array(bState.mask.length); bState.undo = []; bState.redo = []; updateBgUndoUI();
        $('#bRotate').value = 0; $('#bRotateVal').textContent = '0°'; $('#bDust').value = 0; $('#bDustVal').textContent = '0';
        renderBgPreview();
      });
      $('#bRemoveBtn').addEventListener('click', () => {
        clearTimeout(bState.debounceId); if (bState.raf) cancelAnimationFrame(bState.raf);
        Object.assign(bState, { src: null, prev: null, scale: 1, out: null, mask: null, undo: [], redo: [], drawing: false, raf: 0 });
        updateBgUndoUI(); $('#bFileInput').value = ''; $('#bInfo').textContent = '';
        clearStage(['bCanvas'], ['bEmpty'], ['bAutoBgBtn', 'bResetBtn', 'bRemoveBtn', 'bCopyWordBtn', 'bDownloadPngBtn', 'bDownloadJpgBtn', 'bSendTab1Btn']);
        toast('Đã xóa ảnh khỏi Tab 3.');
      });
      $$('.b-tool-btn').forEach(b => b.addEventListener('click', () => {
        bState.tool = b.dataset.tool; $$('.b-tool-btn').forEach(x => x.classList.toggle('active', x === b));
        const c = $('#bCanvas'); c.style.cursor = bState.tool === 'none' ? 'default' : 'crosshair';
        // block page scrolling under the finger only while a drawing/picking tool is active
        c.style.touchAction = bState.tool === 'none' ? '' : 'none';
        renderBgPreview();
      }));
      ['bTol', 'bFeather', 'bDarken', 'bDefringe', 'bDust', 'bRotate'].forEach(id => {
        $('#' + id).addEventListener('input', () => { $('#' + id + 'Val').textContent = $('#' + id).value + (id === 'bRotate' ? '°' : ''); scheduleBgRender(); });
      });
      ['bMode', 'bBgColor', 'bInkColor', 'bKeepInk', 'bRecolor', 'bRecolorCustom', 'bTrim', 'bTrimPad'].forEach(id => $('#' + id).addEventListener('change', () => renderBgPreview()));
      $('#bBrushSize').addEventListener('input', () => $('#bBrushSizeVal').textContent = $('#bBrushSize').value + 'px');

      function applyBrushAt(e) {
        if (!bState.src || !bState.mask) return;
        const c = $('#bCanvas'), r = c.getBoundingClientRect(), w = bState.prev.width, h = bState.prev.height;
        const x = Math.round((e.clientX - r.left) * (w / r.width)), y = Math.round((e.clientY - r.top) * (h / r.height));
        // brush size is in full-resolution pixels, as before
        const rad = Math.max(1, Math.round(+$('#bBrushSize').value * bState.scale)), val = bState.tool === 'erase' ? -1 : 1;
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad) {
          const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < w && ny >= 0 && ny < h) bState.mask[ny * w + nx] = val;
        }
        // at most one re-render per frame, however fast the pointer moves
        if (!bState.raf) bState.raf = requestAnimationFrame(() => { bState.raf = 0; renderBgPreview(); });
      }
      $('#bCanvas').addEventListener('pointerdown', (e) => {
        if (!bState.src) return;
        if (bState.tool === 'pick-bg' || bState.tool === 'pick-ink') {
          const r = e.target.getBoundingClientRect();
          const x = Math.min(bState.src.width - 1, Math.max(0, Math.round((e.clientX - r.left) * (bState.src.width / r.width))));
          const y = Math.min(bState.src.height - 1, Math.max(0, Math.round((e.clientY - r.top) * (bState.src.height / r.height))));
          const px = bState.src.getContext('2d').getImageData(x, y, 1, 1).data, hex = rgbToHex(px[0], px[1], px[2]);
          if (bState.tool === 'pick-bg') $('#bBgColor').value = hex; else { $('#bInkColor').value = hex; $('#bKeepInk').checked = true; }
          renderBgPreview(); toast('Đã chọn màu: ' + hex); return;
        }
        if (bState.tool === 'erase' || bState.tool === 'restore') { pushBgUndo(); bState.drawing = true; applyBrushAt(e); }
      });
      $('#bCanvas').addEventListener('pointermove', (e) => { if (bState.drawing) applyBrushAt(e); });
      ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, () => { bState.drawing = false; }));
      $('#bUndoBtn').addEventListener('click', () => { if (!bState.undo.length) return; bState.redo.push(new Int8Array(bState.mask)); bState.mask = bState.undo.pop(); updateBgUndoUI(); renderBgPreview(); });
      $('#bRedoBtn').addEventListener('click', () => { if (!bState.redo.length) return; bState.undo.push(new Int8Array(bState.mask)); bState.mask = bState.redo.pop(); updateBgUndoUI(); renderBgPreview(); });
      $$('.b-backdrop-btn').forEach(b => b.addEventListener('click', () => { $$('.b-backdrop-btn').forEach(x => x.classList.toggle('active', x === b)); $('#bStage').className = 'stage ' + b.dataset.bg; }));
      $$('.b-view-btn').forEach(b => b.addEventListener('click', () => { bState.view = b.dataset.v; $$('.b-view-btn').forEach(x => x.classList.toggle('active', x === b)); $('#bSplitRange').classList.toggle('hidden', bState.view !== 'split'); renderBgPreview(false); }));
      $('#bSplitRange').addEventListener('input', () => renderBgPreview(false));
      $('#bDownloadPngBtn').addEventListener('click', async () => {
        if (!bState.src) return; const fin = bgFullOutput();
        downloadBlob(await injectPngPhys(await canvasToBlob(fin, 'image/png'), fin.width, +$('#bWordCm').value || 4.5), 'xoa-nen-pro.png');
      });
      $('#bDownloadJpgBtn').addEventListener('click', async () => {
        if (!bState.src) return; const fin = bgFullOutput();
        const c = document.createElement('canvas'); c.width = fin.width; c.height = fin.height;
        const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(fin, 0, 0);
        downloadBlob(await canvasToBlob(c, 'image/jpeg', 0.92), 'xoa-nen-pro.jpg');
      });
      $('#bCopyWordBtn').addEventListener('click', async () => {
        if (!bState.src) return;
        if (location.protocol === 'file:') return toast('Trình duyệt chặn Clipboard trên file:///. Hãy tải PNG hoặc mở qua localhost.', true);
        try {
          const fin = bgFullOutput();
          const blob = await injectPngPhys(await canvasToBlob(fin, 'image/png'), fin.width, +$('#bWordCm').value || 4.5);
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          toast('Đã sao chép ảnh chuẩn cm! Mở Word và nhấn Ctrl+V.');
        } catch (e) { toast('Không thể ghi Clipboard: ' + e.message, true); }
      });
      $('#bSendTab1Btn').addEventListener('click', async () => {
        if (!bState.src) return; const b = await canvasToBlob(bgFullOutput(), 'image/png');
        await addTab1Files([new File([b], 'xoa-nen.png', { type: 'image/png' })]); toast('Đã đưa ảnh sang Tab 1!');
      });

      /* =====================================================================
         5. TAB 4A — REDACTION (BLUR / PIXELATE / BLACK)
         ===================================================================== */
      const mState = { src: null, boxes: [], dragging: false, sx: 0, sy: 0, curBox: null };
      bindDropZone('#oRedactDropZone', '#mFileInput', { multiple: false, maxMB: 20, maxCount: 1, label: 'Tab 4A', onFiles: async ([f]) => loadRedactFile(f) });

      function renderRedactedCanvas(src, boxes) {
        const c = cloneCanvas(src), ctx = c.getContext('2d');
        boxes.forEach(b => {
          const x = Math.max(0, Math.round(b.x)), y = Math.max(0, Math.round(b.y));
          const w = Math.min(c.width - x, Math.round(b.w)), h = Math.min(c.height - y, Math.round(b.h));
          if (w < 2 || h < 2) return;
          if (b.mode === 'black') { ctx.fillStyle = '#0f172a'; ctx.fillRect(x, y, w, h); }
          else if (b.mode === 'blur') { ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.filter = `blur(${b.strength}px)`; ctx.drawImage(src, 0, 0); ctx.restore(); }
          else {
            const step = Math.max(4, b.strength), sw = Math.max(1, Math.round(w / step)), sh = Math.max(1, Math.round(h / step));
            const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh; tmp.getContext('2d').drawImage(src, x, y, w, h, 0, 0, sw, sh);
            ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, sw, sh, x, y, w, h); ctx.restore();
          }
        });
        return c;
      }
      function renderRedactPreview() {
        if (!mState.src) return;
        const out = renderRedactedCanvas(mState.src, mState.curBox ? [...mState.boxes, mState.curBox] : mState.boxes);
        const c = $('#mCanvas'); c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0);
        $('#mEmpty').classList.add('hidden'); $('#mUndoBtn').disabled = !mState.boxes.length; $('#mClearBtn').disabled = !mState.boxes.length;
        $('#mDownloadPngBtn').disabled = false; $('#mDownloadJpgBtn').disabled = false; $('#mRemoveBtn').disabled = false;
      }
      async function loadRedactFile(file) { const { img, url } = await loadImageFromFile(file); mState.src = drawSafeCanvas(img); freeObjUrl(url); mState.boxes = []; renderRedactPreview(); }
      $('#mFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        try { mState.src = cloneCanvas(await itemCanvas(rState.items[0])); } catch (err) { return toast(err.message, true); }
        mState.boxes = []; renderRedactPreview();
      });
      $('#mStrength').addEventListener('input', () => $('#mStrengthVal').textContent = $('#mStrength').value);
      $('#mCanvas').addEventListener('pointerdown', (e) => {
        if (!mState.src) return; const r = e.target.getBoundingClientRect(); mState.dragging = true;
        mState.sx = (e.clientX - r.left) * (e.target.width / r.width); mState.sy = (e.clientY - r.top) * (e.target.height / r.height);
      });
      $('#mCanvas').addEventListener('pointermove', (e) => {
        if (!mState.dragging) return; const r = e.target.getBoundingClientRect();
        const cx = (e.clientX - r.left) * (e.target.width / r.width), cy = (e.clientY - r.top) * (e.target.height / r.height);
        mState.curBox = { x: Math.min(mState.sx, cx), y: Math.min(mState.sy, cy), w: Math.abs(cx - mState.sx), h: Math.abs(cy - mState.sy), mode: $('#mMode').value, strength: +$('#mStrength').value };
        if (!mState.raf) mState.raf = requestAnimationFrame(() => { mState.raf = 0; renderRedactPreview(); });
      });
      const endRedactDrag = () => {
        if (!mState.dragging) return; // pointerup anywhere else on the page must not re-render this tab
        if (mState.curBox && mState.curBox.w > 4 && mState.curBox.h > 4) mState.boxes.push(mState.curBox);
        mState.dragging = false; mState.curBox = null; renderRedactPreview();
      };
      ['pointerup', 'pointercancel'].forEach(t => window.addEventListener(t, endRedactDrag));
      $('#mUndoBtn').addEventListener('click', () => { mState.boxes.pop(); renderRedactPreview(); });
      $('#mClearBtn').addEventListener('click', () => { mState.boxes = []; renderRedactPreview(); });
      $('#mRemoveBtn').addEventListener('click', () => {
        if (mState.raf) cancelAnimationFrame(mState.raf);
        Object.assign(mState, { src: null, boxes: [], dragging: false, curBox: null, raf: 0 }); $('#mFileInput').value = '';
        clearStage(['mCanvas'], ['mEmpty'], ['mUndoBtn', 'mClearBtn', 'mRemoveBtn', 'mDownloadPngBtn', 'mDownloadJpgBtn']);
        toast('Đã xóa ảnh khỏi Tab 4A.');
      });
      $('#mDownloadPngBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#mCanvas'), 'image/png'), 'che-mo.png'));
      $('#mDownloadJpgBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#mCanvas'), 'image/jpeg', 0.92), 'che-mo.jpg'));

      /* =====================================================================
         6. TAB 4B — COLLAGE GRID & PURE-JS A4 PDF
         ===================================================================== */
      const cState = { items: [] };
      bindDropZone('#oCollageDropZone', '#cFileInput', { multiple: true, maxMB: 20, maxCount: 50, label: 'Tab 4B', onFiles: addCollageFiles });

      function renderCollageCanvas(items, layout, gap, bgColor, radius = 0) {
        let cols = 2, rows = 2;
        if (layout === 'auto') { cols = Math.max(1, Math.ceil(Math.sqrt(items.length))); rows = Math.max(1, Math.ceil(items.length / cols)); }
        else [cols, rows] = layout.split('x').map(Number);
        const cellW = 600, cellH = 450, c = document.createElement('canvas');
        c.width = cols * cellW + (cols + 1) * gap; c.height = rows * cellH + (rows + 1) * gap;
        const ctx = c.getContext('2d'); ctx.fillStyle = bgColor || '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
        for (let i = 0; i < cols * rows; i++) {
          const src = items[i]; if (!src) continue;
          const col = i % cols, row = Math.floor(i / cols), dx = gap + col * (cellW + gap), dy = gap + row * (cellH + gap);
          const s = Math.max(cellW / src.width, cellH / src.height), sw = cellW / s, sh = cellH / s;
          ctx.save();
          if (radius > 0) {
            const r = Math.min(radius, cellW / 2, cellH / 2);
            ctx.beginPath(); ctx.moveTo(dx + r, dy); ctx.arcTo(dx + cellW, dy, dx + cellW, dy + cellH, r);
            ctx.arcTo(dx + cellW, dy + cellH, dx, dy + cellH, r); ctx.arcTo(dx, dy + cellH, dx, dy, r); ctx.arcTo(dx, dy, dx + cellW, dy, r); ctx.closePath(); ctx.clip();
          }
          ctx.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, dx, dy, cellW, cellH);
          ctx.restore();
        }
        return c;
      }

      async function buildPureJsA4Pdf(canvases, perPage = 4) {
        const enc = new TextEncoder(), chunks = []; let len = 0;
        const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); len += b.length; };
        const pushBin = (b) => { chunks.push(b); len += b.length; };
        const imgObjs = [];
        for (const cv of canvases) {
          const bytes = new Uint8Array(await (await canvasToBlob(cv, 'image/jpeg', 0.85)).arrayBuffer());
          imgObjs.push({ w: cv.width, h: cv.height, bytes });
        }
        pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
        const offsets = [0], totalPages = Math.ceil(imgObjs.length / perPage), pageIds = [], objects = [];
        let nextId = 3;
        for (let p = 0; p < totalPages; p++) {
          const slice = imgObjs.slice(p * perPage, (p + 1) * perPage);
          const cols = perPage === 4 ? 2 : 1, rows = perPage === 1 ? 1 : 2, margin = 28, gap = 14;
          const cellW = (595 - margin * 2 - gap * (cols - 1)) / cols, cellH = (842 - margin * 2 - gap * (rows - 1)) / rows;
          let stream = ''; const xobjRefs = [];
          slice.forEach((im, idx) => {
            const imId = nextId++; objects.push({ id: imId, img: im });
            const name = `/Im${idx}`; xobjRefs.push(`${name} ${imId} 0 R`);
            const col = idx % cols, row = Math.floor(idx / cols), scale = Math.min(cellW / im.w, cellH / im.h);
            const dw = im.w * scale, dh = im.h * scale;
            const x = margin + col * (cellW + gap) + (cellW - dw) / 2, y = 842 - margin - (row + 1) * cellH - row * gap + (cellH - dh) / 2;
            stream += `q ${dw.toFixed(2)} 0 0 ${dh.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm ${name} Do Q\n`;
          });
          const contentId = nextId++; objects.push({ id: contentId, str: `<< /Length ${stream.length} >>\nstream\n${stream}endstream` });
          const pageId = nextId++; pageIds.push(pageId);
          objects.push({ id: pageId, str: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << ${xobjRefs.join(' ')} >> >> /Contents ${contentId} 0 R >>` });
        }
        const allObjs = [
          { id: 1, str: '<< /Type /Catalog /Pages 2 0 R >>' },
          { id: 2, str: `<< /Type /Pages /Kids [${pageIds.map(id => id + ' 0 R').join(' ')}] /Count ${pageIds.length} >>` },
          ...objects
        ].sort((a, b) => a.id - b.id);
        for (const o of allObjs) {
          offsets[o.id] = len; pushStr(`${o.id} 0 obj\n`);
          if (o.img) {
            pushStr(`<< /Type /XObject /Subtype /Image /Width ${o.img.w} /Height ${o.img.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${o.img.bytes.length} >>\nstream\n`);
            pushBin(o.img.bytes); pushStr('\nendstream\nendobj\n');
          } else pushStr(`${o.str}\nendobj\n`);
        }
        const xrefPos = len; pushStr(`xref\n0 ${allObjs.length + 1}\n0000000000 65535 f \n`);
        for (let i = 1; i <= allObjs.length; i++) pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
        pushStr(`trailer\n<< /Size ${allObjs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
        return new Blob(chunks, { type: 'application/pdf' });
      }

      function renderCollagePreview() {
        const thumbs = $('#cThumbList'); thumbs.innerHTML = '';
        cState.items.forEach((_, i) => {
          const b = document.createElement('span'); b.className = 'badge badge-accent'; b.style.cursor = 'pointer';
          b.innerHTML = `#${i + 1} <b data-x="${i}" style="margin-left:3px;">&times;</b>`;
          b.addEventListener('click', (e) => {
            if (e.target.dataset.x !== undefined) { cState.items.splice(i, 1); renderCollagePreview(); }
            else if (i > 0) { [cState.items[i - 1], cState.items[i]] = [cState.items[i], cState.items[i - 1]]; renderCollagePreview(); }
          });
          thumbs.appendChild(b);
        });
        const has = cState.items.length > 0;
        $('#cDownloadPngBtn').disabled = !has; $('#cDownloadJpgBtn').disabled = !has; $('#cExportPdfBtn').disabled = !has;
        if (!has) { $('#cEmpty').classList.remove('hidden'); return; }
        const out = renderCollageCanvas(cState.items, $('#cLayout').value, +$('#cGap').value, $('#cBgColor').value, +$('#cRad').value);
        const c = $('#cCanvas'); c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0);
        $('#cEmpty').classList.add('hidden');
      }
      async function addCollageFiles(files) {
        for (const f of files) {
          try { const { img, url } = await loadImageFromFile(f); cState.items.push(drawSafeCanvas(img)); freeObjUrl(url); }
          catch (err) { toast(err.message, true); } // one bad file must not drop the rest
        }
        renderCollagePreview();
      }
      $('#cFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        const items = [];
        for (const it of rState.items) { try { items.push(cloneCanvas(await itemCanvas(it))); } catch (err) { toast(err.message, true); } }
        cState.items = items; renderCollagePreview();
      });
      $('#cClearBtn').addEventListener('click', () => { cState.items = []; renderCollagePreview(); });
      $('#cLayout').addEventListener('change', renderCollagePreview);
      $('#cBgColor').addEventListener('change', renderCollagePreview);
      $('#cGap').addEventListener('input', () => { $('#cGapVal').textContent = $('#cGap').value + 'px'; renderCollagePreview(); });
      $('#cRad').addEventListener('input', () => { $('#cRadVal').textContent = $('#cRad').value + 'px'; renderCollagePreview(); });
      $('#cDownloadPngBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#cCanvas'), 'image/png'), 'ghep-luoi.png'));
      $('#cDownloadJpgBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#cCanvas'), 'image/jpeg', 0.92), 'ghep-luoi.jpg'));
      $('#cExportPdfBtn').addEventListener('click', async () => {
        if (!cState.items.length) return;
        downloadBlob(await buildPureJsA4Pdf(cState.items, +$('#cPdfPerPage').value || 4), 'studio-anh-A4.pdf');
        toast('Đã xuất PDF A4 thành công!');
      });

      /* =====================================================================
         7. TAB 4C — ID PHOTO (300 DPI) & 10x15cm PRINT SHEET
         ===================================================================== */
      const ID_SIZES = { '3x4': [354, 472], '4x6': [472, 709], '2x3': [236, 354] };
      const idState = { src: null };
      bindDropZone('#oIdDropZone', '#idFileInput', { multiple: false, maxMB: 15, maxCount: 1, label: 'Tab 4C', onFiles: async ([f]) => loadIdFile(f) });

      // white-background removal depends only on the source, so it is computed once per source, not on every zoom/pan tick
      const idWhiteCache = new WeakMap();
      function renderIdPhotoCanvas(src, sizeKey, zoom, panX, panY, bgColor, removeWhite) {
        const [tw, th] = ID_SIZES[sizeKey] || ID_SIZES['3x4'];
        let work = src;
        if (removeWhite && bgColor !== 'keep') {
          work = idWhiteCache.get(src);
          if (!work) { work = processBgRemoval(src, { mode: 'product', bgHex: '#ffffff', tol: 38, feather: 12, trim: false }); idWhiteCache.set(src, work); }
        }
        const c = document.createElement('canvas'); c.width = tw; c.height = th;
        const ctx = c.getContext('2d');
        ctx.fillStyle = bgColor === 'keep' ? '#ffffff' : (bgColor || '#1d63dc'); ctx.fillRect(0, 0, tw, th);
        const s = Math.max(tw / work.width, th / work.height) * zoom, dw = work.width * s, dh = work.height * s;
        ctx.drawImage(work, (tw - dw) / 2 + panX, (th - dh) / 2 + panY, dw, dh);
        return c;
      }
      function buildIdPrintSheet(singleCanvas) {
        const sheet = document.createElement('canvas'); sheet.width = 1181; sheet.height = 1772;
        const ctx = sheet.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, sheet.width, sheet.height);
        const pw = singleCanvas.width, ph = singleCanvas.height, gap = 24;
        const cols = Math.floor((sheet.width - gap) / (pw + gap)), rows = Math.floor((sheet.height - gap) / (ph + gap));
        const sx = Math.round((sheet.width - (cols * pw + (cols - 1) * gap)) / 2), sy = Math.round((sheet.height - (rows * ph + (rows - 1) * gap)) / 2);
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
        for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
          const x = sx + col * (pw + gap), y = sy + r * (ph + gap);
          ctx.drawImage(singleCanvas, x, y); ctx.strokeRect(x - 1, y - 1, pw + 2, ph + 2);
        }
        return sheet;
      }
      function renderIdPreview() {
        if (!idState.src) return;
        const single = renderIdPhotoCanvas(idState.src, $('#idSize').value, +$('#idZoom').value, +$('#idPanX').value, +$('#idPanY').value, $('#idBgColor').value, $('#idRemoveWhite').checked);
        const sheet = buildIdPrintSheet(single);
        const c1 = $('#idCanvas'); c1.width = single.width; c1.height = single.height; c1.getContext('2d').drawImage(single, 0, 0);
        const c2 = $('#idSheetCanvas'); c2.width = sheet.width; c2.height = sheet.height; c2.getContext('2d').drawImage(sheet, 0, 0);
        $('#idEmpty').classList.add('hidden'); $('#idSheetEmpty').classList.add('hidden');
        $('#idDownloadSingleBtn').disabled = false; $('#idDownloadSheetBtn').disabled = false; $('#idRemoveBtn').disabled = false;
      }
      // ID output is at most 709 px tall at zoom 2.5x, so a 2400 px source keeps full quality and keeps sliders fast
      const ID_SRC_MAX = 2400;
      async function loadIdFile(file) { const { img, url } = await loadImageFromFile(file); idState.src = downscaleCanvas(drawSafeCanvas(img), ID_SRC_MAX); freeObjUrl(url); renderIdPreview(); }
      $('#idFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        try { idState.src = downscaleCanvas(cloneCanvas(await itemCanvas(rState.items[0])), ID_SRC_MAX); } catch (err) { return toast(err.message, true); }
        renderIdPreview();
      });
      $('#idRemoveBtn').addEventListener('click', () => {
        idState.src = null; $('#idFileInput').value = '';
        clearStage(['idCanvas', 'idSheetCanvas'], ['idEmpty', 'idSheetEmpty'], ['idDownloadSingleBtn', 'idDownloadSheetBtn', 'idRemoveBtn']);
        toast('Đã xóa ảnh khỏi Tab 4C.');
      });
      ['idSize', 'idBgColor', 'idRemoveWhite'].forEach(id => $('#' + id).addEventListener('change', renderIdPreview));
      ['idZoom', 'idPanX', 'idPanY'].forEach(id => $('#' + id).addEventListener('input', () => { $('#' + id + 'Val').textContent = $('#' + id).value + (id === 'idZoom' ? 'x' : ''); renderIdPreview(); }));
      // Browsers write JFIF density "1:1, no unit"; print apps then guess 72/96 DPI and print ID photos at the wrong size.
      async function jpegWithDpi(blob, dpi) {
        const b = new Uint8Array(await blob.arrayBuffer());
        const isJfif = b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF && b[3] === 0xE0 && String.fromCharCode(b[6], b[7], b[8], b[9]) === 'JFIF';
        if (!isJfif) return blob;
        b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 0xFF; b[16] = dpi >> 8; b[17] = dpi & 0xFF; // units = dots per inch
        return new Blob([b], { type: 'image/jpeg' });
      }
      $('#idDownloadSingleBtn').addEventListener('click', async () => downloadBlob(await jpegWithDpi(await canvasToBlob($('#idCanvas'), 'image/jpeg', 0.95), 300), `anh-the-${$('#idSize').value}.jpg`));
      $('#idDownloadSheetBtn').addEventListener('click', async () => downloadBlob(await jpegWithDpi(await canvasToBlob($('#idSheetCanvas'), 'image/jpeg', 0.95), 300), `trang-in-10x15-${$('#idSize').value}.jpg`));

      /* Global Keyboard Shortcuts */
      window.addEventListener('keydown', (e) => {
        if (!$('#compareModal').classList.contains('hidden')) {
          if (e.key === 'ArrowLeft') { rState.cmpIdx--; renderCompareModal(); }
          if (e.key === 'ArrowRight') { rState.cmpIdx++; renderCompareModal(); }
          if (e.key === 'Escape') closeCompare();
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          if (activeTab === 'tab3') { e.preventDefault(); $('#bUndoBtn').click(); }
          else if (activeTab === 'tab4' && !$('#t4a').classList.contains('hidden')) { e.preventDefault(); $('#mUndoBtn').click(); }
        }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && activeTab === 'tab3') { e.preventDefault(); $('#bRedoBtn').click(); }
      });

      /* =====================================================================
         8. SELF-TEST SUITE (15 AUTOMATED TESTS)
         ===================================================================== */
      function makeDemoPhoto() {
        const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d');
        const g = x.createLinearGradient(0, 0, 800, 600); g.addColorStop(0, '#38bdf8'); g.addColorStop(1, '#6366f1');
        x.fillStyle = g; x.fillRect(0, 0, 800, 600);
        x.fillStyle = '#fde047'; x.beginPath(); x.arc(640, 120, 65, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#1e293b'; x.fillRect(100, 320, 600, 200);
        x.fillStyle = '#ffffff'; x.font = 'bold 42px sans-serif'; x.fillText('STUDIO PRO DEMO', 210, 435);
        return c;
      }
      function makeDemoSignature() {
        const c = document.createElement('canvas'); c.width = 500; c.height = 260; const x = c.getContext('2d');
        x.fillStyle = '#f8fafc'; x.fillRect(0, 0, 500, 260);
        x.fillStyle = '#111827'; x.font = 'bold 28px serif'; x.fillText('Giám Đốc Ký Tên', 60, 150);
        x.strokeStyle = '#dc2626'; x.lineWidth = 6; x.beginPath(); x.arc(340, 130, 55, 0, Math.PI * 2); x.stroke();
        x.fillStyle = '#dc2626'; x.font = 'bold 18px sans-serif'; x.fillText('ĐÃ DUYỆT', 295, 136);
        x.fillRect(20, 20, 2, 2); x.fillRect(460, 220, 2, 2);
        return c;
      }
      function makeDemoProduct() {
        const c = document.createElement('canvas'); c.width = 400; c.height = 400; const x = c.getContext('2d');
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, 400, 400); x.fillStyle = '#2563eb'; x.fillRect(90, 90, 220, 220);
        x.fillStyle = '#ffffff'; x.fillRect(150, 150, 100, 100); return c;
      }
      function makeSyntheticExifJpeg() {
        const bytes = new Uint8Array(48), dv = new DataView(bytes.buffer);
        dv.setUint16(0, 0xFFD8); dv.setUint16(2, 0xFFE1); dv.setUint16(4, 36);
        bytes.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6); dv.setUint16(12, 0x4949); dv.setUint16(14, 42, true);
        dv.setUint32(16, 8, true); dv.setUint16(20, 1, true); dv.setUint16(22, 0x8825, true);
        return bytes.buffer;
      }
      function assert(cond, msg) { if (!cond) throw new Error(msg); }

      async function runAllSelfTests() {
        const resBox = $('#selfTestResults'); resBox.innerHTML = '';
        const photo = makeDemoPhoto(), sig = makeDemoSignature(), prod = makeDemoProduct();
        const tests = [
          { name: '1. Rename template & Vietnamese diacritic slugify', fn: async () => {
            const n = formatBatchName('{ten}-{rong}x{cao}-{stt}', 'Hồ Sơ Quý 4.png', 0, 1, 2, 1200, 800, 'image/webp');
            assert(n === 'ho-so-quy-4-1200x800-01.webp', 'Sai tên: ' + n);
            const names = parseNameList('Nguyễn Văn An\t001\r\n\nTrần Thị Bình\n\n');
            assert(names.length === 3 && names[0] === 'Nguyễn Văn An 001' && names[1] === '', 'Sai danh sách tên: ' + JSON.stringify(names));
            const d1 = formatBatchName('{ds}', 'IMG_01.jpg', 0, 1, 2, 10, 10, 'image/jpeg', names[0]);
            const d2 = formatBatchName('{ds}', 'IMG_02.jpg', 1, 1, 2, 10, 10, 'image/jpeg', names[1]);
            assert(d1 === 'nguyen-van-an-001.jpg' && d2 === 'img_02.jpg', 'Sai tên theo danh sách: ' + d1 + ', ' + d2);
            const used = new Set(), u = ['a.jpg', 'a.jpg', 'a.jpg'].map(x => uniqueName(x, used));
            assert(u.join() === 'a.jpg,a-2.jpg,a-3.jpg', 'Trùng tên file: ' + u.join());
            return n + ' · ' + d1;
          }},
          { name: '2. Tab 1: Resize Fit + Blur Fill', fn: async () => {
            const out = renderResizedCanvas(photo, { mode: 'fixed', fixedW: 600, fixedH: 300, fitMode: 'blur', format: 'image/jpeg' });
            assert(out.width === 600 && out.height === 300, 'Cỡ Blur Fill sai'); return `Khung Blur Fill ${out.width}×${out.height} px`;
          }},
          { name: '3. Tab 1: Max-KB Binary Search compression', fn: async () => {
            const { blob } = await compressToTargetKB(photo, 'image/jpeg', 25);
            assert(blob && blob.size <= 25 * 1024, 'Vượt 25 KB'); return `Đạt ${fmtBytes(blob.size)} (<= 25 KB)`;
          }},
          { name: '4. Tab 1: Watermark text & diagonal repeat', fn: async () => {
            const c = cloneCanvas(photo);
            applyWatermark(c, { type: 'text', text: 'TEST', pos: 'br', tile: true, color: '#ffffff', size: 6, opacity: 60, margin: 3 });
            assert(c.width === photo.width, 'Lỗi watermark'); return 'Đóng dấu lặp chéo OK';
          }},
          { name: '5. Tab 1: EXIF/GPS detector & kiểm tra chất lượng ảnh', fn: async () => {
            const info = detectExifGps(makeSyntheticExifJpeg());
            assert(info.hasExif && info.hasGps, 'Không phát hiện EXIF/GPS');
            // metadata gate for "keep original": tagged JPEG must be caught, clean canvas output must pass
            assert(detectMetadata(makeSyntheticExifJpeg()), 'Bỏ sót siêu dữ liệu JPEG');
            for (const m of ['image/jpeg', 'image/png']) assert(!detectMetadata(await (await canvasToBlob(prod, m, 0.8)).arrayBuffer()), 'Báo nhầm siêu dữ liệu ' + m);
            const pngWithText = new Uint8Array(await (await canvasToBlob(prod, 'image/png')).arrayBuffer());
            const tx = new Uint8Array(16); new DataView(tx.buffer).setUint32(0, 4); tx.set([116, 69, 88, 116, 71, 80, 83, 0], 4); // "tEXt" "GPS\0"
            const tagged = new Uint8Array(pngWithText.length + 16); tagged.set(pngWithText.subarray(0, 33)); tagged.set(tx, 33); tagged.set(pngWithText.subarray(33), 49);
            assert(detectMetadata(tagged.buffer), 'Bỏ sót chunk tEXt trong PNG');
            // quality check: sharp text passes, the same text blurred / darkened is flagged
            const doc = document.createElement('canvas'); doc.width = 1200; doc.height = 900; const dx = doc.getContext('2d');
            dx.fillStyle = '#f4f4f0'; dx.fillRect(0, 0, 1200, 900); dx.fillStyle = '#111'; dx.font = '28px serif';
            for (let r = 0; r < 18; r++) dx.fillText('Cộng hòa xã hội chủ nghĩa Việt Nam — Độc lập', 60, 70 + r * 44);
            // blur by shrinking 8x and scaling back, darken with an overlay: no ctx.filter (missing in older Safari)
            const small = document.createElement('canvas'); small.width = 150; small.height = 112; const sm = small.getContext('2d'); sm.imageSmoothingQuality = 'high'; sm.drawImage(doc, 0, 0, 150, 112);
            const blurred = document.createElement('canvas'); blurred.width = 1200; blurred.height = 900; const bl = blurred.getContext('2d'); bl.imageSmoothingQuality = 'high'; bl.drawImage(small, 0, 0, 1200, 900);
            const dark = cloneCanvas(doc), dk = dark.getContext('2d'); dk.fillStyle = 'rgba(0,0,0,0.8)'; dk.fillRect(0, 0, 1200, 900);
            const qs = assessImageQuality(doc), qb = assessImageQuality(blurred), qd = assessImageQuality(dark);
            assert(!qs.issues.length, 'Báo nhầm ảnh nét: ' + qs.issues.join());
            assert(qb.issues.includes('Có thể bị mờ'), 'Bỏ sót ảnh mờ (edge ' + qb.edge + ')');
            assert(qd.issues.includes('Thiếu sáng'), 'Bỏ sót ảnh tối');
            return `Chặn EXIF/GPS & siêu dữ liệu · Kiểm tra ảnh: nét ${qs.edge}, mờ ${qb.edge}`;
          }},
          { name: '6. Tab 2: Effects & Document Scan filter', fn: async () => {
            const s2 = applyEffectCanvas(applyEffectCanvas(sig, 'docscan', 100), 'sharpen', 80);
            assert(s2.width === sig.width, 'Lỗi hiệu ứng'); return 'Scan tài liệu + Xếp chồng Làm nét OK';
          }},
          { name: '7. Tab 3: Signature extraction + Ink recolor', fn: async () => {
            const out = processBgRemoval(sig, { mode: 'signature', bgHex: '#f8fafc', inkHex: '#dc2626', keepInk: true, tol: 40, feather: 10, recolor: '#1d4ed8', trim: false });
            assert(out.width === sig.width, 'Lỗi tách chữ ký'); return 'Tách mực & đổi màu xanh ký OK';
          }},
          { name: '8. Tab 3: Product white-bg Flood Fill (keeps inner white)', fn: async () => {
            const out = processBgRemoval(prod, { mode: 'product', bgHex: '#ffffff', tol: 30, feather: 10, trim: false });
            const d = out.getContext('2d').getImageData(0, 0, out.width, out.height).data;
            assert(d[(5 * out.width + 5) * 4 + 3] === 0 && d[(200 * out.width + 200) * 4 + 3] === 255, 'Flood Fill sai');
            return 'Xóa nền mép, giữ nguyên nhãn trắng bên trong';
          }},
          { name: '9. Tab 3: Despeckle BFS + Auto-trim + Micro-rotate', fn: async () => {
            const out = processBgRemoval(sig, { mode: 'signature', bgHex: '#f8fafc', inkHex: '#dc2626', keepInk: true, tol: 40, feather: 10, dust: 20, rotate: 2.5, trim: true, trimPad: 4 });
            assert(out.width < sig.width && out.height < sig.height, 'Chưa cắt sát sau lọc bụi');
            return `Khử bụi BFS + Xoay 2.5° + Auto-trim → ${out.width}×${out.height} px`;
          }},
          { name: '10. Tab 3: PNG pHYs Word cm chunk injection', fn: async () => {
            const inj = await injectPngPhys(await canvasToBlob(sig, 'image/png'), sig.width, 4.5);
            const txt = new TextDecoder('latin1').decode(new Uint8Array(await inj.arrayBuffer()).subarray(33, 54));
            assert(txt.includes('pHYs'), 'Thiếu chunk pHYs'); return `Ghi chunk pHYs thành công (${fmtBytes(inj.size)})`;
          }},
          { name: '11. Tab 4A: Sensitive info Pixelate/Blur redaction', fn: async () => {
            const out = renderRedactedCanvas(photo, [{ x: 80, y: 80, w: 100, h: 60, mode: 'blur', strength: 12 }, { x: 240, y: 180, w: 100, h: 60, mode: 'pixel', strength: 16 }]);
            assert(out.width === photo.width, 'Lỗi che mờ'); return 'Che Blur & Pixelate OK';
          }},
          { name: '12. Tab 4B: Collage 2×2 grid rendering', fn: async () => {
            const col = renderCollageCanvas([photo, sig, prod, photo], '2x2', 16, '#ffffff', 12);
            assert(col.width === 1248 && col.height === 948, 'Sai cỡ lưới'); return `Lưới 2×2 bo góc (${col.width}×${col.height} px)`;
          }},
          { name: '13. Tab 4B: Pure-JS PDF A4 header (%PDF-1.4) & bytes', fn: async () => {
            const pdf = await buildPureJsA4Pdf([photo, prod], 2);
            const txt = new TextDecoder('latin1').decode(new Uint8Array(await pdf.arrayBuffer()));
            assert(txt.startsWith('%PDF-1.4') && txt.trim().endsWith('%%EOF'), 'PDF không hợp lệ');
            return `PDF 1.4 hợp lệ (${fmtBytes(pdf.size)})`;
          }},
          { name: '14. Tab 4C: ID Photo 3×4 + 10×15cm Sheet, HEIC Guard & Guide Link', fn: async () => {
            const id1 = renderIdPhotoCanvas(photo, '3x4', 1, 0, 0, '#1d63dc', false);
            const sheet = buildIdPrintSheet(id1);
            assert(id1.width === 354 && id1.height === 472 && sheet.width === 1181 && sheet.height === 1772, 'Sai cỡ ảnh thẻ');
            const dpiBytes = new Uint8Array(await (await jpegWithDpi(await canvasToBlob(id1, 'image/jpeg', 0.9), 300)).arrayBuffer());
            assert(dpiBytes[13] === 1 && ((dpiBytes[14] << 8) | dpiBytes[15]) === 300, 'File ảnh thẻ thiếu 300 DPI');
            assert(isHeicFile({ name: 'IMG_1.HEIC', type: '' }) && normalizeHeicResult(['A', 'B']) === 'A', 'HEIC guard sai');
            const link = document.getElementById('btn-open-guide');
            assert(link && link.getAttribute('href') === '../../src/huong-dan-su-dung.html', 'Thiếu link huong-dan-su-dung.html');
            return 'Ảnh thẻ 354×472 + Trang in 1181×1772 + HEIC Guard + Link Hướng dẫn OK';
          }},
          { name: '15. All 7 Drag & Drop zones & max-size guidance notes', fn: async () => {
            const ids = ['rDropZone', 'wmLogoDropZone', 'eDropZone', 'bDropZone', 'oRedactDropZone', 'oCollageDropZone', 'oIdDropZone'];
            ids.forEach(id => {
              const el = document.getElementById(id);
              assert(el && el.dataset.dropBound === '1', 'Thiếu dropzone #' + id);
              const hint = el.parentElement?.querySelector('.drop-hint-pill');
              assert(hint && hint.textContent.includes('Khuyến nghị tối đa'), 'Thiếu ghi chú dung lượng tại #' + id);
            });
            return 'Đủ 7/7 vùng kéo thả kèm ghi chú dung lượng khuyến nghị';
          }}
        ];

        let pass = 0; const t0All = performance.now();
        for (const tc of tests) {
          const t0 = performance.now(), row = document.createElement('div');
          row.className = 'sub-panel flex items-center justify-between gap-2 text-xs';
          try {
            const detail = await tc.fn(); pass++;
            row.innerHTML = `<div><strong>${tc.name}</strong><div class="text-muted">${detail}</div></div><span class="badge badge-ok tabular">PASS · ${(performance.now() - t0).toFixed(1)}ms</span>`;
          } catch (err) {
            row.innerHTML = `<div><strong>${tc.name}</strong><div style="color:var(--danger)">${err.message}</div></div><span class="badge badge-err">FAIL</span>`;
          }
          resBox.appendChild(row); await yieldUI();
        }
        $('#selfTestSummary').innerHTML = `Kết quả: <strong style="color:${pass === tests.length ? 'var(--success)' : 'var(--danger)'}">${pass}/${tests.length} PASS</strong> · Tổng thời gian: <strong>${(performance.now() - t0All).toFixed(0)} ms</strong>`;
      }

      initCoffee(toast);

      // no button for visitors any more: developers open tools/studio-xu-ly-anh-pro/#selftest
      const openSelfTest = () => { if (location.hash === '#selftest') { $('#selfTestModal').classList.remove('hidden'); runAllSelfTests(); } };
      window.addEventListener('hashchange', openSelfTest);
      openSelfTest();
      $('#runSelfTestBtn').addEventListener('click', runAllSelfTests);
      $('#selfTestCloseBtn').addEventListener('click', () => $('#selfTestModal').classList.add('hidden'));
      $('#loadDemoAllBtn').addEventListener('click', async () => {
        const pBlob = await canvasToBlob(makeDemoPhoto(), 'image/jpeg', 0.9);
        const sBlob = await canvasToBlob(makeDemoSignature(), 'image/png');
        const prBlob = await canvasToBlob(makeDemoProduct(), 'image/png');
        await addTab1Files([new File([pBlob], 'anh-mau-studio.jpg', { type: 'image/jpeg' }), new File([prBlob], 'san-pham-nen-trang.png', { type: 'image/png' })]);
        await loadEffectFile(new File([sBlob], 'scan-mau.png', { type: 'image/png' }));
        await loadBgFile(new File([sBlob], 'chu-ky-dau-do.png', { type: 'image/png' }));
        await loadRedactFile(new File([pBlob], 'che-mo-mau.jpg', { type: 'image/jpeg' }));
        cState.items = [makeDemoPhoto(), makeDemoSignature(), makeDemoProduct(), makeDemoPhoto()]; renderCollagePreview();
        idState.src = makeDemoPhoto(); renderIdPreview();
        $('#selfTestModal').classList.add('hidden'); toast('Đã nạp ảnh mẫu vào cả 4 Tab!');
      });
    })();
  }

  /* ======================================================================
     HƯỚNG DẪN SỬ DỤNG — src/huong-dan-su-dung.html
     ====================================================================== */
  /* ======================================================================
     MỜI CÀ PHÊ — popup VietQR dùng chung cho Studio và Hướng dẫn
     (cùng tài khoản và giá với trang chủ; link home trên nút chỉ là dự phòng khi không có JS)
     ====================================================================== */
  function initCoffee(toast) {
    if (!document.getElementById('coffeeModal')) return;
    const $ = (s) => document.querySelector(s);
    const $$ = (s) => Array.from(document.querySelectorAll(s));
    const COFFEE_PRICE = 30000;
    let coffeeCups = 1;
    const setCoffee = (n) => {
      coffeeCups = Math.max(1, Math.min(100, parseInt(n, 10) || 1));
      const amount = coffeeCups * COFFEE_PRICE;
      const note = `Moi ManhNT ${coffeeCups} ly ca phe`; // no diacritics: many banks strip or reject them in the transfer note
      $('#coffeeAmount').textContent = `${amount.toLocaleString('vi-VN')} VNĐ`;
      $('#coffeeNote').textContent = note;
      $('#coffeeQr').src = `https://img.vietqr.io/image/MB-0973032890-qr_only.png?amount=${amount}&addInfo=${encodeURIComponent(note)}&accountName=${encodeURIComponent('NGUYEN TIEN MANH')}`;
      $$('.coffee-cup').forEach(b => b.classList.toggle('btn-primary', +b.dataset.cups === coffeeCups));
    };
    const closeCoffee = () => $('#coffeeModal').classList.add('hidden');
    const copyCoffee = async (text, msg) => {
      try { await navigator.clipboard.writeText(text); toast(msg); } catch (_) { toast(`Không sao chép tự động được, hãy chép tay: ${text}`, true); }
    };
    $('#btn-coffee').addEventListener('click', (e) => {
      e.preventDefault();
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

      function runSearch() {
        const q = stripVN(searchInput.value.trim());
        searchClear.classList.toggle('hidden', !q);
        if (!q) {
          sections.forEach(s => s.classList.remove('hidden'));
          scenarios.forEach(c => c.classList.remove('hidden'));
          faqs.forEach(f => f.classList.remove('hidden'));
          searchCount.classList.add('hidden');
          $('#noSearchResult').classList.add('hidden');
          return;
        }
        const terms = q.split(/\s+/).filter(Boolean);
        const match = (txt) => { const n = stripVN(txt); return terms.every(t => n.includes(t)); };
        let hits = 0;
        scenarios.forEach(c => c.classList.toggle('hidden', !match(c.textContent + ' ' + (c.dataset.keywords || ''))));
        sections.forEach(sec => {
          const ok = match(sec.textContent);
          sec.classList.toggle('hidden', !ok);
          if (ok) hits++;
        });
        faqs.forEach(f => {
          const ok = match(f.textContent + ' ' + (f.dataset.keywords || ''));
          f.classList.toggle('hidden', !ok);
          if (ok) f.classList.add('open');
        });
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
        const stt = String(Math.max(0, parseInt(wStart.value, 10) || 1)).padStart(parseInt(wPad.value, 10) || 2, '0');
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
        btn.closest('.faq-item').classList.toggle('open');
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
})();
