/* JS riêng của Studio xử lý ảnh (tools/studio-xu-ly-anh-pro/).
   Nạp sau js/main.js (defer); phần dùng chung lấy từ window.MNT. */
(function () {
  const { setSiteTheme, loadScriptOnce, initCoffee, slugifyVN, downloadBlob } = window.MNT;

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
      const tooBig = (img) => Math.max(img.naturalWidth, img.naturalHeight) > MAX_SAFE_DIM;
      // name: given when the user adds the picture, to say so if it opens smaller than it is
      function drawSafeCanvas(img, name) {
        const sw = img.naturalWidth || img.width, sh = img.naturalHeight || img.height;
        const scale = Math.min(1, MAX_SAFE_DIM / Math.max(sw, sh, 1));
        if (name && scale < 1) toast(`Ảnh "${name}" cỡ ${sw}×${sh} vượt mức ${MAX_SAFE_DIM}px thiết bị này mở được, đã thu nhỏ còn ${Math.round(sw * scale)}×${Math.round(sh * scale)}.`, true);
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
      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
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
      // #endregion studio-helpers
      // toBlob hands back null when the image is too big for memory: turn that into an error the user sees
      function canvasToBlob(canvas, type = 'image/png', quality = 0.9) {
        if (type === 'image/jpeg') { // JPEG has no transparency: see-through parts become white, not black
          canvas = cloneCanvas(canvas);
          const x = canvas.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, canvas.width, canvas.height);
        }
        return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Ảnh quá lớn, trình duyệt không tạo được file. Thử giảm kích thước.'))), type, quality));
      }
      // download/send buttons have no try/catch of their own: show whatever they throw instead of failing silently
      window.addEventListener('unhandledrejection', (e) => toast(e.reason?.message || 'Có lỗi, vui lòng thử lại.', true));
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

      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
      /* Pure-JS EXIF/GPS Detector */
      function detectExifGps(arrayBuffer) {
        const view = new DataView(arrayBuffer);
        if (view.byteLength < 12 || view.getUint16(0) !== 0xFFD8) return { hasExif: false, hasGps: false };
        let offset = 2;
        try { while (offset + 4 < view.byteLength) {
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
        } } catch (_) { /* a file cut short: reading past its end */ }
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
      // #endregion studio-helpers

      /* Theme: shared site theme (setSiteTheme) — this page only syncs its sun/moon icons */
      const syncThemeIcons = () => { const t = document.documentElement.getAttribute('data-theme'); $('#icoSun').classList.toggle('hidden', t === 'light'); $('#icoMoon').classList.toggle('hidden', t === 'dark'); };
      syncThemeIcons(); document.addEventListener('site-theme', syncThemeIcons);
      $('#themeToggle').addEventListener('click', () => setSiteTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));

      /* Tab Routing + URL ?the= Support */
      let activeTab = 'tab1';
      function switchMainTab(id) {
        activeTab = id;
        $$('.nav-tab[data-tab]').forEach(b => { b.classList.toggle('active', b.dataset.tab === id); b.setAttribute('aria-selected', String(b.dataset.tab === id)); });
        $$('.tab-panel').forEach(p => p.classList.toggle('hidden', p.id !== id));
      }
      $$('.nav-tab[data-tab]').forEach(btn => btn.addEventListener('click', () => switchMainTab(btn.dataset.tab)));
      $$('.t4-sub-btn').forEach(btn => btn.addEventListener('click', () => {
        $$('.t4-sub-btn').forEach(b => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', String(b === btn)); });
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
      const rState = { items: [], wmLogoImg: null, wmPos: 'br', compressMode: 'quality', cmpIdx: 0 };
      const PRESET_KEY = 'studio_img_user_presets';
      function getUserPresets() { try { const a = JSON.parse(localStorage.getItem(PRESET_KEY)); return Array.isArray(a) ? a.filter(p => p && p.name) : []; } catch (_) { return []; } }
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
              try { localStorage.setItem(PRESET_KEY, JSON.stringify(arr)); } catch (_) { return toast('Không xóa được preset: trình duyệt đang chặn bộ nhớ lưu trữ.', true); }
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
        const arr = getUserPresets(), old = arr.findIndex(p => p.name === name);
        if (old >= 0 && !confirm(`Đã có preset "${name}". Thay bằng thiết lập đang chọn?`)) return;
        arr.splice(old >= 0 ? old : arr.length, 1, { name, mode: $('#rMode').value, maxPx: $('#rMaxPx').value, percent: $('#rPercent').value, fw: $('#rFixedW').value, fh: $('#rFixedH').value, fit: $('#rFitMode').value, fmt: $('#rFormat').value, q: $('#rQuality').value });
        try { localStorage.setItem(PRESET_KEY, JSON.stringify(arr)); } catch (_) { return toast('Không lưu được preset: trình duyệt đang chặn hoặc hết bộ nhớ lưu trữ.', true); }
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
        return t.toDataURL('image/webp', 0.7); // WEBP (PNG on Safari) keeps see-through parts, JPEG turns them black
      }
      async function itemCanvas(it) {
        if (it.canvas) return it.canvas;
        const { img, url } = await loadImageFromFile(new File([it.srcBlob], it.name, { type: it.srcBlob.type || it.origType }));
        const c = drawSafeCanvas(img); freeObjUrl(url); return c;
      }
      async function addTab1Files(files) {
        const shrunk = [];
        for (const file of files) {
          try {
            const buf = await file.arrayBuffer(), exif = detectExifGps(buf), hasMeta = detectMetadata(buf);
            const { img, url, srcBlob } = await loadImageFromFile(file);
            const canvas = drawSafeCanvas(img); freeObjUrl(url);
            rState.items.push({
              name: file.name, origSize: file.size, origType: file.type || 'image/jpeg', origFile: file, srcBlob,
              origW: img.naturalWidth, origH: img.naturalHeight, w: canvas.width, h: canvas.height, canvas: null, edited: false,
              thumbUrl: makeThumbUrl(canvas), exif, hasMeta, focalX: 0.5, focalY: 0.5, quality: assessImageQuality(canvas),
              tooBig: tooBig(img), outBlob: null, outW: 0, outH: 0, outName: '', keptOriginal: false
            });
            if (tooBig(img)) shrunk.push(rState.items.at(-1));
          } catch (err) { toast(err.message || ('Không đọc được file: ' + file.name), true); }
        }
        renderTab1List();
        if (shrunk.length) toast(`${shrunk.length === 1 ? `Ảnh "${shrunk[0].name}" (${shrunk[0].origW}×${shrunk[0].origH}) vượt` : `${shrunk.length} ảnh vượt`} mức ${MAX_SAFE_DIM}px thiết bị này mở được, đã thu nhỏ${shrunk.length === 1 ? ` còn ${shrunk[0].w}×${shrunk[0].h}` : ''}.`, true);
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
          let meta = `<span class="text-xs text-muted tabular">${it.tooBig ? `gốc ${it.origW}×${it.origH}, thu nhỏ còn ` : ''}${it.w}×${it.h} · ${fmtBytes(it.origSize)}</span>`;
          if (it.outBlob) {
            const pct = Math.round((1 - it.outBlob.size / Math.max(1, it.origSize)) * 100);
            meta += ` → <strong class="text-xs tabular" style="color:var(--success)">${it.outW}×${it.outH} · ${fmtBytes(it.outBlob.size)} (${pct >= 0 ? '-' + pct : '+' + Math.abs(pct)}%)${it.keptOriginal ? ' · giữ ảnh gốc' : ''}</strong>`;
            if (it.overKB) meta += ` <span class="badge badge-warn">Vượt ${it.overKB} KB</span>`;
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
            blurFill(ctx, srcCanvas, tw, th);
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
          const R = Math.hypot(w, h) / 2 + step; // the turned grid must still reach every corner of a very wide or tall image
          for (let y = -R; y < R; y += step) for (let x = -R; x < R; x += step) drawAt(x, y, 'center', 'middle');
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
        const shrink = (f) => {
          const n = document.createElement('canvas'); n.width = Math.max(1, Math.round(cur.width * f)); n.height = Math.max(1, Math.round(cur.height * f));
          n.getContext('2d').drawImage(cur, 0, 0, n.width, n.height); cur = n;
        };
        // shrinking goes on until the file fits or the picture is 120 px wide (5 steps stopped a 4K photo at ~31 KB);
        // the caller compares the result with the target and tells the user when it still does not fit
        if (mime === 'image/png') {
          let blob = await canvasToBlob(cur, mime);
          for (let i = 0; i < 25 && blob.size > targetBytes && cur.width > 120; i++) { shrink(0.8); blob = await canvasToBlob(cur, mime); }
          return { blob, canvas: cur };
        }
        let lo = 0.08, hi = 0.96, best = null;
        for (let i = 0; i < 8; i++) {
          const mid = (lo + hi) / 2, b = await canvasToBlob(cur, mime, mid);
          if (b.size <= targetBytes) { best = b; lo = mid; } else hi = mid;
        }
        if (!best) {
          best = await canvasToBlob(cur, mime, 0.08);
          for (let i = 0; i < 25 && best.size > targetBytes && cur.width > 120; i++) { shrink(0.78); best = await canvasToBlob(cur, mime, 0.4); }
          if (best.size > targetBytes) { const b = await canvasToBlob(cur, mime, 0.08); if (b && b.size < best.size) best = b; }
        }
        return { blob: best, canvas: cur };
      }

      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
      // "Giữ như gốc": browsers write PNG, WEBP and JPEG only, so every other kind becomes JPEG
      const outputType = (format, origType) => (format !== 'keep' ? format : ['image/png', 'image/webp'].includes(origType) ? origType : 'image/jpeg');
      // the picture itself, blurred, as the backdrop of a tw × th frame; drawn 3 blur radii larger on every side, where a blur fades out
      function blurFill(ctx, src, tw, th) {
        const R = 22, k = Math.max((tw + 6 * R) / src.width, (th + 6 * R) / src.height), w = src.width * k, h = src.height * k;
        ctx.save(); ctx.filter = `blur(${R}px)`; ctx.drawImage(src, (tw - w) / 2, (th - h) / 2, w, h); ctx.restore();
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
      // #endregion studio-helpers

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
        // an empty box, 0 or a negative number is said, never swapped for another number quietly
        const mode = $('#rMode').value, mark = $('#rWmType').value, boxes = [
          ...(mode === 'max' ? [['rMaxPx', 'Cạnh dài tối đa']] : mode === 'percent' ? [['rPercent', 'Tỷ lệ (%)']] : mode === 'fixed' ? [['rFixedW', 'Rộng (px)'], ['rFixedH', 'Cao (px)']] : []),
          ...(rState.compressMode === 'maxkb' ? [['rMaxKB', 'Dung lượng tối đa (KB)']] : []),
          ...(mark === 'none' ? [] : [['rWmSize', 'Cỡ dấu (%)', true], ['rWmOpacity', 'Độ mờ dấu (%)', true], ['rWmMargin', 'Lề dấu (%)', true]]),
          ['rRenameStart', 'STT bắt đầu']
        ];
        for (const [id, label, capped] of boxes) {
          const el = $('#' + id), v = el.value === '' ? NaN : +el.value;
          if (v >= +el.min && !(capped && v > +el.max)) continue;
          el.focus();
          return toast(`${label}: nhập số từ ${el.min}${capped ? ' đến ' + el.max : ' trở lên'}.`, true);
        }
        if (mark === 'logo' && !rState.wmLogoImg) return toast('Bạn chọn đóng dấu bằng logo nhưng chưa tải logo lên. Chọn file logo hoặc đổi kiểu dấu.', true);
        if (mark === 'text' && !$('#rWmText').value.trim()) { $('#rWmText').focus(); return toast('Chưa có nội dung chữ để đóng dấu.', true); }
        tab1Running = true;
        ['#rProcessBtn', '#rClearBtn', '#rDownloadZipBtn', '#rCompareAllBtn'].forEach(s => { $(s).disabled = true; });
        $('#rProgressBar').style.width = '0%'; $('#rProgressPct').textContent = '0%';
        $('#rProgressWrap').classList.remove('hidden');
        const opts = {
          mode, maxPx: +$('#rMaxPx').value, percent: +$('#rPercent').value,
          fixedW: +$('#rFixedW').value, fixedH: +$('#rFixedH').value, fitMode: $('#rFitMode').value,
          noUpscale: $('#rNoUpscale').checked, format: $('#rFormat').value, bgColor: $('#rBgColor').value,
          compressMode: rState.compressMode, quality: (+$('#rQuality').value || 85) / 100,
          maxKB: +$('#rMaxKB').value, keepSmaller: $('#rKeepSmaller').checked
        };
        const wm = {
          type: mark, text: $('#rWmText').value, logoImg: rState.wmLogoImg,
          pos: rState.wmPos, tile: $('#rWmTile').checked, color: $('#rWmColor').value,
          size: +$('#rWmSize').value, opacity: +$('#rWmOpacity').value, margin: +$('#rWmMargin').value
        };
        const tpl = $('#rRenameTpl').value, start = parseInt($('#rRenameStart').value, 10), pad = +$('#rRenamePad').value || 2; // 0 is a valid start (min="0")
        const names = parseNameList($('#rNameList').value), usedNames = new Set(), dpi300 = $('#rDpi300').checked;
        let ok = 0, failed = 0, capped = false, missed = 0, shrunk = 0;
        try {
          for (let i = 0; i < rState.items.length; i++) {
            const it = rState.items[i];
            try {
              const mime = outputType(opts.format, it.origType);
              let outC = renderResizedCanvas(await itemCanvas(it), { ...opts, format: mime, focalX: it.focalX, focalY: it.focalY });
              capped = capped || outC.capped || (opts.mode === 'keep' && it.tooBig);
              applyWatermark(outC, wm);
              let blob, w0 = outC.width;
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
              it.overKB = opts.compressMode === 'maxkb' && blob.size > opts.maxKB * 1024 ? opts.maxKB : 0;
              if (it.overKB) missed++; else if (outC.width < w0) shrunk++;
              it.outBlob = blob; it.outW = outC.width; it.outH = outC.height;
              it.outName = uniqueName(formatBatchName(tpl, it.name, i, start, pad, outC.width, outC.height, blob.type || mime, names[i]), usedNames);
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
        if (shrunk) toast(`Đã thu nhỏ kích thước ${shrunk} ảnh để xuống dưới ${opts.maxKB} KB.`);
        if (missed) toast(`${missed} ảnh vẫn lớn hơn ${opts.maxKB} KB dù đã giảm chất lượng và kích thước. Hãy đặt mức KB cao hơn.`, true);
        toast(failed ? `Xong ${ok}/${ok + failed} ảnh, ${failed} ảnh lỗi.` : missed ? `Xong ${ok} ảnh, ${missed} ảnh chưa đạt ${opts.maxKB} KB.` : `Đã xử lý xong ${ok} ảnh!`, failed > 0 || missed > 0);
      });

      $('#rDownloadZipBtn').addEventListener('click', async () => {
        const done = rState.items.filter(i => i.outBlob); if (!done.length) return;
        try {
          const JSZip = await loadScriptOnce('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js', 'JSZip');
          const zip = new JSZip(); done.forEach(i => zip.file(i.outName, i.outBlob));
          downloadBlob(await zip.generateAsync({ type: 'blob' }), 'studio-anh-pro.zip');
          toast('Đã tải gói ZIP!');
        } catch (err) { toast('Không tạo được gói ZIP: ' + (err?.message || 'cần mạng để tải JSZip lần đầu') + '. Bạn có thể tải lẻ từng ảnh.', true); }
      });
      $('#rClearBtn').addEventListener('click', () => { if (tab1Busy() || !confirm(`Xóa ${rState.items.length} ảnh khỏi danh sách? Ảnh đã sửa mà chưa tải về sẽ mất.`)) return; rState.items = []; renderTab1List(); });

      /* Edit Modal */
      const editState = { item: null, work: null, crop: null, dragging: false, sx: 0, sy: 0, focalMode: false, fx: 0.5, fy: 0.5 };
      async function openEditModal(idx) {
        const it = editState.item = rState.items[idx];
        let work;
        try { work = cloneCanvas(await itemCanvas(it)); } catch (err) { return toast(err.message, true); }
        if (editState.item !== it || !rState.items.includes(it)) return; // another picture was opened, or this one deleted, while it loaded
        editState.work = work;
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
      // move: where the focal point (0..1) goes, so it stays on the same spot of the picture
      function transformEdit(fn, move) {
        const s = editState.work, d = document.createElement('canvas'); fn(s, d); editState.work = d; editState.crop = null;
        [editState.fx, editState.fy] = move(editState.fx, editState.fy); renderEditCanvas();
      }
      $('#editRotL').addEventListener('click', () => transformEdit((s, d) => { d.width = s.height; d.height = s.width; const x = d.getContext('2d'); x.translate(0, d.height); x.rotate(-Math.PI / 2); x.drawImage(s, 0, 0); }, (fx, fy) => [fy, 1 - fx]));
      $('#editRotR').addEventListener('click', () => transformEdit((s, d) => { d.width = s.height; d.height = s.width; const x = d.getContext('2d'); x.translate(d.width, 0); x.rotate(Math.PI / 2); x.drawImage(s, 0, 0); }, (fx, fy) => [1 - fy, fx]));
      $('#editFlipH').addEventListener('click', () => transformEdit((s, d) => { d.width = s.width; d.height = s.height; const x = d.getContext('2d'); x.translate(d.width, 0); x.scale(-1, 1); x.drawImage(s, 0, 0); }, (fx, fy) => [1 - fx, fy]));
      $('#editFlipV').addEventListener('click', () => transformEdit((s, d) => { d.width = s.width; d.height = s.height; const x = d.getContext('2d'); x.translate(0, d.height); x.scale(1, -1); x.drawImage(s, 0, 0); }, (fx, fy) => [fx, 1 - fy]));
      $('#editStraighten').addEventListener('click', async () => {
        const flat = await window.Straighten.open(editState.work);
        if (flat) transformEdit((s, d) => { d.width = flat.width; d.height = flat.height; d.getContext('2d').drawImage(flat, 0, 0); }, () => [0.5, 0.5]); // the corners moved freely: back to the centre
      });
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
          c.getContext('2d').drawImage(fin, x, y, cw, ch, 0, 0, c.width, c.height);
          const inside = (at, from, size) => { const v = (at - from) / size; return v >= 0 && v <= 1 ? v : 0.5; }; // a point cut away: the centre
          editState.fx = inside(editState.fx * fin.width, x, cw); editState.fy = inside(editState.fy * fin.height, y, ch); fin = c;
        }
        const it = editState.item;
        it.canvas = fin; it.edited = true; it.w = fin.width; it.h = fin.height;
        it.thumbUrl = makeThumbUrl(fin); it.focalX = editState.fx; it.focalY = editState.fy; it.outBlob = null; it.quality = assessImageQuality(fin);
        $('#editModal').classList.add('hidden'); renderTab1List(); toast('Đã cập nhật ảnh!');
      });
      $('#editCloseBtn').addEventListener('click', () => $('#editModal').classList.add('hidden'));

      /* Compare Modal */
      // Decoded before/after pair for the item on screen only (outputs are kept as blobs, not canvases)
      const cmpCache = { it: null, out: null, src: null };
      let cmpSeq = 0;
      async function renderCompareModal() {
        const seq = ++cmpSeq;
        const done = rState.items.filter(i => i.outBlob); if (!done.length) return;
        rState.cmpIdx = Math.max(0, Math.min(done.length - 1, rState.cmpIdx));
        const it = done[rState.cmpIdx], c = $('#cmpCanvas');
        if (cmpCache.it !== it || cmpCache.blob !== it.outBlob) {
          try {
            const out = downscaleCanvas(await createImageBitmap(it.outBlob), PREVIEW_MAX), src = downscaleCanvas(await itemCanvas(it), PREVIEW_MAX);
            if (seq !== cmpSeq) return; // another picture was picked while this one opened
            Object.assign(cmpCache, { it, blob: it.outBlob, out, src });
          } catch (err) { if (seq === cmpSeq) toast(err.message || 'Không mở được ảnh để so sánh.', true); return; }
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
      const eState = { orig: null, base: null, pOrig: null, pBase: null, pOut: null, pScale: 1, fx: 'docscan', kept: '', view: 'after', stack: 0, debounceId: null };
      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
      // the effect is now part of the picture: choose none, or it would run a second time; its name stays for the file
      function keepEffect(st) { if (st.fx !== 'none') st.kept = st.fx; st.fx = 'none'; st.stack++; }
      const effectFileName = (st, ext) => `hieu-ung-${st.fx === 'none' && st.kept ? st.kept : st.fx}.${ext}`;
      // Replaces x, y, w, h of ctx by the same area of src blurred by r px. A blur fades out near the edge of its picture, so what is
      // blurred here has its edge pixels carried on for 3 r around. A wide blur works on a small copy: same look, within canvas limits.
      function applyBlur(ctx, src, x, y, w, h, r) {
        const f = Math.min(1, 8 / r), tw = Math.max(1, Math.round(w * f)), th = Math.max(1, Math.round(h * f)), p = Math.ceil(3 * r * Math.max(tw / w, th / h));
        const tmp = document.createElement('canvas'); tmp.width = tw + 2 * p; tmp.height = th + 2 * p;
        const t = tmp.getContext('2d'); t.imageSmoothingQuality = 'high';
        for (const [sx, sw, dx, dw] of [[x, 1, 0, p], [x, w, p, tw], [x + w - 1, 1, p + tw, p]])
          for (const [sy, sh, dy, dh] of [[y, 1, 0, p], [y, h, p, th], [y + h - 1, 1, p + th, p]]) t.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
        const kx = w / tw, ky = h / th;
        ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.clearRect(x, y, w, h); ctx.filter = `blur(${r}px)`;
        ctx.drawImage(tmp, x - p * kx, y - p * ky, tmp.width * kx, tmp.height * ky); ctx.restore();
      }
      // #endregion studio-helpers
      bindDropZone('#eDropZone', '#eFileInput', { multiple: false, maxMB: 20, maxCount: 1, label: 'Tab 2', onFiles: async ([f]) => loadEffectFile(f) });

      // pxScale keeps pixel-sized effects (blur radius) looking the same on a downscaled preview;
      // kStep spreads the 3×3 kernels on the full-size image so sharpen/emboss/sketch look as strong as in the preview
      function applyEffectCanvas(src, fxId, intensity, pxScale = 1, kStep = 1) {
        const t = Math.max(0, Math.min(1, intensity / 100));
        const c = cloneCanvas(src), w = c.width, h = c.height, ctx = c.getContext('2d');
        if (t <= 0 || fxId === 'none') return c;
        if (fxId === 'blur') {
          applyBlur(ctx, src, 0, 0, w, h, t * 8 * pxScale); return c;
        }
        const imgData = ctx.getImageData(0, 0, w, h), d = imgData.data, orig = new Uint8ClampedArray(d);
        if (fxId === 'docscan') {
          const bgC = document.createElement('canvas'); const cell = Math.max(1, Math.max(w, h) / 40); // paper colour: cells wide enough that bold strokes and stamps are averaged out
          bgC.width = Math.max(1, Math.round(w / cell)); bgC.height = Math.max(1, Math.round(h / cell));
          const bx = bgC.getContext('2d'); bx.imageSmoothingQuality = 'high'; bx.drawImage(src, 0, 0, bgC.width, bgC.height);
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
          for (let y = kStep; y < h - kStep; y++) for (let x = kStep; x < w - kStep; x++) {
            let r = 0, g = 0, b = 0, ki = 0;
            for (let ky = -1; ky <= 1; ky++) for (let kx = -1; kx <= 1; kx++) {
              const p = ((y + ky * kStep) * w + (x + kx * kStep)) * 4, wv = k[ki++];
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
          const card = document.createElement('button'), on = eState.fx === fx.id;
          card.type = 'button'; card.className = 'fx-card ' + (on ? 'active' : ''); card.setAttribute('aria-pressed', String(on));
          const url = tSrc ? applyEffectCanvas(tSrc, fx.id, 100).toDataURL('image/webp', 0.6) : '';
          card.innerHTML = `${url ? `<img src="${url}" alt="" />` : '<div style="height:34px;"></div>'}<span>${fx.name}</span>`;
          card.addEventListener('click', () => { eState.fx = fx.id; $$('.fx-card').forEach(el => { el.classList.toggle('active', el === card); el.setAttribute('aria-pressed', String(el === card)); }); renderEffectPreview(); });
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
        eState.orig = c; eState.pOrig = downscaleCanvas(c, PREVIEW_MAX); eState.stack = 0; eState.kept = ''; setEffectBase(cloneCanvas(c));
        renderEffectGridThumbs(); renderEffectPreview();
      }
      // full-resolution result, computed only when the user downloads / sends / stacks
      function effectFullOutput() { return applyEffectCanvas(eState.base, eState.fx, +$('#eIntensity').value, 1, Math.max(1, Math.round(1 / eState.pScale))); }
      async function loadEffectFile(file) {
        const { img, url } = await loadImageFromFile(file);
        const c = drawSafeCanvas(img, file.name); freeObjUrl(url);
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
        if (!eState.base) return; setEffectBase(effectFullOutput()); keepEffect(eState);
        renderEffectGridThumbs(); renderEffectPreview(); toast('Đã giữ hiệu ứng hiện tại!');
      });
      $('#eResetBtn').addEventListener('click', () => {
        if (!eState.orig) return; setEffectBase(cloneCanvas(eState.orig)); eState.stack = 0; eState.kept = '';
        renderEffectGridThumbs(); renderEffectPreview();
      });
      $('#eRemoveBtn').addEventListener('click', () => {
        clearTimeout(eState.debounceId);
        Object.assign(eState, { orig: null, base: null, pOrig: null, pBase: null, pOut: null, stack: 0, kept: '' });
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
        if (!eState.base) return; const b = await canvasToBlob(effectFullOutput(), $('#eFormat').value, 0.92);
        downloadBlob(b, effectFileName(eState, { 'image/png': 'png', 'image/webp': 'webp' }[b.type] || 'jpg')); // Safari cannot write WEBP and hands back a PNG
      });
      $('#eSendTab1Btn').addEventListener('click', async () => {
        if (!eState.base) return; const b = await canvasToBlob(effectFullOutput(), 'image/png');
        await addTab1Files([new File([b], effectFileName(eState, 'png'), { type: 'image/png' })]); toast('Đã đưa ảnh sang Tab 1!');
      });

      /* =====================================================================
         4. TAB 3 — REMOVE BG, FLOOD FILL, BFS DUST, BRUSH & PNG pHYs
         ===================================================================== */
      // src = full resolution (downloads); prev = preview copy (scale = prev/src); mask is painted at preview resolution
      const bState = { src: null, prev: null, scale: 1, out: null, mask: null, undo: [], redo: [], tool: 'none', view: 'after', drawing: false, debounceId: null, raf: 0 };
      const bMask = () => ({ data: bState.mask, w: bState.prev.width, h: bState.prev.height });
      function setBgSource(c) {
        const under = c.getContext('2d'); // see-through parts read as black: put white paper under them, or black ink goes with the background
        under.globalCompositeOperation = 'destination-over'; under.fillStyle = '#ffffff'; under.fillRect(0, 0, c.width, c.height); under.globalCompositeOperation = 'source-over';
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
        const vis = new Uint8Array(w * h), q = new Int32Array(w * h); // q[0..tail) is the current component
        for (let i = 0; i < w * h; i++) {
          if (vis[i] || alpha[i] < 16) continue;
          let head = 0, tail = 0; q[tail++] = i; vis[i] = 1;
          while (head < tail) {
            const p = q[head++], x = p % w, y = (p - x) / w;
            if (x > 0 && !vis[p - 1] && alpha[p - 1] >= 16) { vis[p - 1] = 1; q[tail++] = p - 1; }
            if (x + 1 < w && !vis[p + 1] && alpha[p + 1] >= 16) { vis[p + 1] = 1; q[tail++] = p + 1; }
            if (y > 0 && !vis[p - w] && alpha[p - w] >= 16) { vis[p - w] = 1; q[tail++] = p - w; }
            if (y + 1 < h && !vis[p + w] && alpha[p + w] >= 16) { vis[p + w] = 1; q[tail++] = p + w; }
          }
          if (tail < minPixels) for (let k = 0; k < tail; k++) alpha[q[k]] = 0;
        }
      }

      // a point of the turned picture (deg clockwise around its middle) → the same point before the turn
      function unturn(x, y, w, h, deg) {
        const a = (deg || 0) * Math.PI / 180, dx = x - w / 2, dy = y - h / 2;
        return [Math.cos(a) * dx + Math.sin(a) * dy + w / 2, Math.cos(a) * dy - Math.sin(a) * dx + h / 2];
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
        // manualMask: Int8Array of w*h, or { data, w, h } painted at preview resolution and sampled up here.
        // It lies on the picture before the turn, so strokes stay on what they cover when the angle changes
        if (manualMask) {
          const mk = manualMask.data || manualMask, mw = manualMask.w || w, mh = manualMask.h || h;
          if (mk.length === mw * mh) {
            const [ox, oy] = unturn(0.5, 0.5, w, h, opts.rotate), a = (opts.rotate || 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
              const mx = Math.floor((ox + cos * x + sin * y) * mw / w), my = Math.floor((oy + cos * y - sin * x) * mh / h);
              if (mx < 0 || my < 0 || mx >= mw || my >= mh) continue;
              const m = mk[my * mw + mx];
              if (m === -1) alpha[y * w + x] = 0; else if (m === 1) alpha[y * w + x] = 255;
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
            tc.offX = minX - pad; tc.offY = minY - pad; // where the cut piece sat, for the before/after view
            return tc;
          }
        }
        return out;
      }

      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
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
        // a pHYs the browser already wrote is overwritten (always 21 bytes), never doubled: two make the PNG invalid
        for (let p = 8, bv = new DataView(buf.buffer); p + 12 <= buf.length;) {
          const type = String.fromCharCode(...buf.subarray(p + 4, p + 8));
          if (type === 'pHYs') { buf.set(chunk, p); return new Blob([buf], { type: 'image/png' }); }
          if (type === 'IDAT' || type === 'IEND') break;
          p += 12 + bv.getUint32(p);
        }
        const res = new Uint8Array(buf.length + chunk.length);
        res.set(buf.subarray(0, 33), 0); res.set(chunk, 33); res.set(buf.subarray(33), 33 + chunk.length);
        return new Blob([res], { type: 'image/png' });
      }
      // #endregion studio-helpers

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
        const offX = -(bState.out.offX || 0), offY = -(bState.out.offY || 0);
        if (bState.view === 'before') ctx.drawImage(bState.prev, offX, offY);
        else if (bState.view === 'after') ctx.drawImage(bState.out, 0, 0);
        else {
          const split = (+$('#bSplitRange').value / 100) * c.width;
          ctx.drawImage(bState.out, 0, 0); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, split, c.height); ctx.clip();
          ctx.drawImage(bState.prev, offX, offY); ctx.restore();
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

      function pickCornerBg() { const px = bState.src.getContext('2d').getImageData(2, 2, 1, 1).data; $('#bBgColor').value = rgbToHex(px[0], px[1], px[2]); }
      async function loadBgFile(file) {
        const { img, url } = await loadImageFromFile(file);
        const c = drawSafeCanvas(img, file.name); freeObjUrl(url);
        setBgSource(c); pickCornerBg(); renderBgPreview();
      }
      $('#bFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        try { setBgSource(cloneCanvas(await itemCanvas(rState.items[0]))); } catch (err) { return toast(err.message, true); }
        pickCornerBg(); renderBgPreview();
      });
      $('#bAutoBgBtn').addEventListener('click', () => {
        if (!bState.src) return;
        pickCornerBg(); renderBgPreview(); toast('Đã tự dò màu nền góc ảnh!');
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
        const [x, y] = unturn((e.clientX - r.left) * (w / r.width), (e.clientY - r.top) * (h / r.height), w, h, +$('#bRotate').value).map(Math.round);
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
          const r = e.target.getBoundingClientRect(), { width: w, height: h } = bState.src;
          const [px0, py0] = unturn((e.clientX - r.left) * (w / r.width), (e.clientY - r.top) * (h / r.height), w, h, +$('#bRotate').value);
          const x = Math.min(w - 1, Math.max(0, Math.round(px0))), y = Math.min(h - 1, Math.max(0, Math.round(py0)));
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
        downloadBlob(await canvasToBlob(fin, 'image/jpeg', 0.92), 'xoa-nen-pro.jpg');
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

      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
      function renderRedactedCanvas(src, boxes) {
        const c = cloneCanvas(src), ctx = c.getContext('2d');
        boxes.forEach(b => {
          const x = Math.max(0, Math.round(b.x)), y = Math.max(0, Math.round(b.y));
          const w = Math.min(c.width - x, Math.round(b.w)), h = Math.min(c.height - y, Math.round(b.h));
          if (w < 2 || h < 2) return;
          if (b.mode === 'black') { ctx.fillStyle = '#0f172a'; ctx.fillRect(x, y, w, h); return; }
          // strength is in px: on a 4000 px photo 18 px left an ID number readable, so never go below a quarter of the box
          const k = Math.max(4, b.strength, Math.min(w, h) / 4);
          // Safari before 18 has no ctx.filter: a "blur" there would leave the box readable, so it pixelates instead
          if (b.mode === 'blur' && 'filter' in CanvasRenderingContext2D.prototype) applyBlur(ctx, src, x, y, w, h, k);
          else {
            const sw = Math.max(1, Math.round(w / k)), sh = Math.max(1, Math.round(h / k));
            const tmp = document.createElement('canvas'); tmp.width = sw; tmp.height = sh; tmp.getContext('2d').drawImage(src, x, y, w, h, 0, 0, sw, sh);
            ctx.clearRect(x, y, w, h); // squares made from a see-through picture are see-through too: the original must not stay under them
            ctx.save(); ctx.imageSmoothingEnabled = false; ctx.drawImage(tmp, 0, 0, sw, sh, x, y, w, h); ctx.restore();
          }
        });
        return c;
      }
      // #endregion studio-helpers
      function renderRedactPreview() {
        if (!mState.src) return;
        const out = renderRedactedCanvas(mState.src, mState.curBox ? [...mState.boxes, mState.curBox] : mState.boxes);
        const c = $('#mCanvas'); c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0);
        $('#mEmpty').classList.add('hidden'); $('#mUndoBtn').disabled = !mState.boxes.length; $('#mClearBtn').disabled = !mState.boxes.length;
        $('#mDownloadPngBtn').disabled = false; $('#mDownloadJpgBtn').disabled = false; $('#mRemoveBtn').disabled = false;
      }
      async function loadRedactFile(file) { const { img, url } = await loadImageFromFile(file); mState.src = drawSafeCanvas(img, file.name); freeObjUrl(url); mState.boxes = []; renderRedactPreview(); }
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
        if (mState.boxes.length && !confirm('Xóa ảnh cùng các vùng đã che? Bản chưa tải về sẽ mất.')) return;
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
        let cols, rows;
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

      const CARD_PT = [85.6 * 72 / 25.4, 53.98 * 72 / 25.4]; // a CCCD at its real size (ID-1), in PDF points
      // perPage: 1, 2, 4, or 'card' = 2 per page, front above back, at the real size of a CCCD
      async function buildPureJsA4Pdf(canvases, perPage = 4) {
        const card = perPage === 'card', count = card ? 2 : perPage;
        const enc = new TextEncoder(), chunks = []; let len = 0;
        const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); len += b.length; };
        const pushBin = (b) => { chunks.push(b); len += b.length; };
        const imgObjs = [];
        for (const cv of canvases) {
          const bytes = new Uint8Array(await (await canvasToBlob(cv, 'image/jpeg', card ? 0.92 : 0.85)).arrayBuffer());
          imgObjs.push({ w: cv.width, h: cv.height, bytes });
        }
        pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');
        const offsets = [0], totalPages = Math.ceil(imgObjs.length / count), pageIds = [], objects = [];
        let nextId = 3;
        for (let p = 0; p < totalPages; p++) {
          const slice = imgObjs.slice(p * count, (p + 1) * count);
          const cols = count === 4 ? 2 : 1, rows = count === 1 ? 1 : 2, gap = card ? 28 : 14;
          const [cellW, cellH] = card ? CARD_PT : [(595 - 28 * 2 - gap * (cols - 1)) / cols, (842 - 28 * 2 - gap * (rows - 1)) / rows];
          const left = (595 - cols * cellW - (cols - 1) * gap) / 2, top = (842 - rows * cellH - (rows - 1) * gap) / 2;
          let stream = ''; const xobjRefs = [];
          slice.forEach((im, idx) => {
            const imId = nextId++; objects.push({ id: imId, img: im });
            const name = `/Im${idx}`; xobjRefs.push(`${name} ${imId} 0 R`);
            const col = idx % cols, row = Math.floor(idx / cols), scale = Math.min(cellW / im.w, cellH / im.h);
            const dw = im.w * scale, dh = im.h * scale;
            const x = left + col * (cellW + gap) + (cellW - dw) / 2, y = 842 - top - (row + 1) * cellH - row * gap + (cellH - dh) / 2;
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
          b.innerHTML = `#${i + 1} <button type="button" data-flat class="btn btn-sm" style="padding:1px 6px; margin-left:4px;" aria-label="Nắn phẳng ảnh ${i + 1}" title="Giấy tờ chụp xiên: kéo 4 góc cho thẳng">Nắn 4 góc</button> <b data-x="${i}" style="margin-left:3px;">&times;</b>`;
          b.addEventListener('click', async (e) => {
            if (e.target.dataset.flat !== undefined) {
              const flat = await window.Straighten.open(cState.items[i], { title: `Nắn phẳng ảnh #${i + 1}`, shape: $('#cPdfPerPage').value === 'card' ? 'card' : 'auto' });
              if (flat) { cState.items[i] = downscaleCanvas(flat, PREVIEW_MAX); renderCollagePreview(); }
            } else if (e.target.dataset.x !== undefined) { cState.items.splice(i, 1); renderCollagePreview(); }
            else if (i > 0) { [cState.items[i - 1], cState.items[i]] = [cState.items[i], cState.items[i - 1]]; renderCollagePreview(); }
          });
          thumbs.appendChild(b);
        });
        const has = cState.items.length > 0;
        $('#cDownloadPngBtn').disabled = !has; $('#cDownloadJpgBtn').disabled = !has; $('#cExportPdfBtn').disabled = !has;
        if (!has) { $('#cEmpty').classList.remove('hidden'); return; }
        const layout = $('#cLayout').value;
        const cells = layout === 'auto' ? Infinity : layout.split('x').reduce((a, b) => a * b, 1);
        if (cState.items.length > cells) { // say which photos the PNG/JPG grid leaves out
          [...thumbs.children].slice(cells).forEach(b => { b.style.opacity = '0.45'; b.title = 'Không vừa lưới này'; });
          const note = document.createElement('span'); note.className = 'text-xs';
          note.textContent = `Ảnh #${cells + 1}${cState.items.length > cells + 1 ? '–#' + cState.items.length : ''} không vừa bố cục "${$('#cLayout').selectedOptions[0].textContent}" nên không có trong PNG/JPG: chọn bố cục Tự động hoặc lưới lớn hơn (PDF vẫn đủ ảnh).`;
          thumbs.appendChild(note);
        }
        const out = renderCollageCanvas(cState.items, layout, +$('#cGap').value, $('#cBgColor').value, +$('#cRad').value);
        const c = $('#cCanvas'); c.width = out.width; c.height = out.height; c.getContext('2d').drawImage(out, 0, 0);
        $('#cEmpty').classList.add('hidden');
      }
      async function addCollageFiles(files) {
        for (const f of files) {
          try { const { img, url } = await loadImageFromFile(f); cState.items.push(downscaleCanvas(drawSafeCanvas(img), PREVIEW_MAX)); freeObjUrl(url); } // cells are 600×450; 1600 px ≈ 210 DPI on an A4 PDF page
          catch (err) { toast(err.message, true); } // one bad file must not drop the rest
        }
        renderCollagePreview();
      }
      $('#cFromTab1Btn').addEventListener('click', async () => {
        if (!rState.items.length) return toast('Tab 1 chưa có ảnh.');
        const items = [];
        for (const it of rState.items) { try { items.push(cloneCanvas(downscaleCanvas(await itemCanvas(it), PREVIEW_MAX))); } catch (err) { toast(err.message, true); } }
        cState.items = items; renderCollagePreview();
      });
      $('#cClearBtn').addEventListener('click', () => { if (!cState.items.length || !confirm(`Xóa ${cState.items.length} ảnh khỏi danh sách ghép?`)) return; cState.items = []; renderCollagePreview(); });
      $('#cLayout').addEventListener('change', renderCollagePreview);
      $('#cBgColor').addEventListener('change', renderCollagePreview);
      $('#cGap').addEventListener('input', () => { $('#cGapVal').textContent = $('#cGap').value + 'px'; renderCollagePreview(); });
      $('#cRad').addEventListener('input', () => { $('#cRadVal').textContent = $('#cRad').value + 'px'; renderCollagePreview(); });
      $('#cDownloadPngBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#cCanvas'), 'image/png'), 'ghep-luoi.png'));
      $('#cDownloadJpgBtn').addEventListener('click', async () => downloadBlob(await canvasToBlob($('#cCanvas'), 'image/jpeg', 0.92), 'ghep-luoi.jpg'));
      $('#cExportPdfBtn').addEventListener('click', async () => {
        if (!cState.items.length) return;
        const per = $('#cPdfPerPage').value, card = per === 'card';
        downloadBlob(await buildPureJsA4Pdf(cState.items, card ? per : +per), card ? 'giay-to-2-mat-A4.pdf' : 'studio-anh-A4.pdf');
        const loose = card ? cState.items.flatMap((c, i) => (Math.abs(c.width / c.height / (CARD_PT[0] / CARD_PT[1]) - 1) > 0.03 ? ['#' + (i + 1)] : [])) : [];
        if (loose.length) toast(`Đã xuất PDF, nhưng ảnh ${loose.join(', ')} chưa sát mép thẻ nên in ra nhỏ hơn cỡ thật. Bấm "Nắn 4 góc" ở ảnh đó rồi xuất lại.`, true);
        else toast(card ? 'Đã xuất PDF. Khi in chọn cỡ 100% (Actual size) để thẻ đúng cỡ thật.' : 'Đã xuất PDF A4 thành công!');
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
      // #region studio-helpers (pure functions, checked by tests/studio.test.mjs)
      // Browsers write JFIF density "1:1, no unit"; print apps then guess 72/96 DPI and print ID photos at the wrong size.
      async function jpegWithDpi(blob, dpi) {
        const b = new Uint8Array(await blob.arrayBuffer());
        const isJfif = b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF && b[3] === 0xE0 && String.fromCharCode(b[6], b[7], b[8], b[9]) === 'JFIF';
        if (!isJfif) return blob;
        b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 0xFF; b[16] = dpi >> 8; b[17] = dpi & 0xFF; // units = dots per inch
        return new Blob([b], { type: 'image/jpeg' });
      }
      // #endregion studio-helpers
      $('#idDownloadSingleBtn').addEventListener('click', async () => downloadBlob(await jpegWithDpi(await canvasToBlob($('#idCanvas'), 'image/jpeg', 0.95), 300), `anh-the-${$('#idSize').value}.jpg`));
      $('#idDownloadSheetBtn').addEventListener('click', async () => downloadBlob(await jpegWithDpi(await canvasToBlob($('#idSheetCanvas'), 'image/jpeg', 0.95), 300), `trang-in-10x15-${$('#idSize').value}.jpg`));

      // edit, compare and self-test windows: focus goes to their Đóng button and back to the opener on close, however they close
      [['#editModal', '#editCloseBtn'], ['#compareModal', '#cmpCloseBtn'], ['#selfTestModal', '#selfTestCloseBtn']].forEach(([m, b]) => {
        const modal = $(m); let opener = null;
        new MutationObserver(() => {
          const open = !modal.classList.contains('hidden');
          if (open && !opener) { opener = document.activeElement; $(b).focus(); }
          else if (!open && opener) { if (opener.isConnected) opener.focus(); opener = null; }
        }).observe(modal, { attributes: true, attributeFilter: ['class'] });
      });

      /* Global Keyboard Shortcuts */
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { // compare closes below; these two close with their own button
          if (!$('#editModal').classList.contains('hidden')) $('#editCloseBtn').click();
          else if (!$('#selfTestModal').classList.contains('hidden')) $('#selfTestCloseBtn').click();
        }
        if (!$('#compareModal').classList.contains('hidden')) {
          if (e.key === 'ArrowLeft') { rState.cmpIdx--; renderCompareModal(); }
          if (e.key === 'ArrowRight') { rState.cmpIdx++; renderCompareModal(); }
          if (e.key === 'Escape') closeCompare();
        }
        const typing = e.target.closest?.('input, textarea, select, [contenteditable]'); // there Ctrl+Z / Ctrl+Y undo the typing
        if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          if (activeTab === 'tab3') { e.preventDefault(); $('#bUndoBtn').click(); }
          else if (activeTab === 'tab4' && !$('#t4a').classList.contains('hidden')) { e.preventDefault(); $('#mUndoBtn').click(); }
        }
        if (!typing && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && activeTab === 'tab3') { e.preventDefault(); $('#bRedoBtn').click(); }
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
            for (let n = 12; n < 60; n++) detectExifGps(makeSyntheticExifJpeg().slice(0, n)); // a file cut short must not throw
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
            const jpg = await createImageBitmap(await canvasToBlob(out, 'image/jpeg', 0.9)), jc = document.createElement('canvas'); jc.width = jpg.width; jc.height = jpg.height;
            const jx = jc.getContext('2d'); jx.drawImage(jpg, 0, 0);
            assert(jx.getImageData(5, 5, 1, 1).data[0] > 250, 'Phần trong suốt thành màu đen khi lưu JPG');
            return 'Xóa nền mép, giữ nguyên nhãn trắng bên trong';
          }},
          { name: '9. Tab 3: Despeckle BFS + Auto-trim + Micro-rotate', fn: async () => {
            const out = processBgRemoval(sig, { mode: 'signature', bgHex: '#f8fafc', inkHex: '#dc2626', keepInk: true, tol: 40, feather: 10, dust: 20, rotate: 2.5, trim: true, trimPad: 4 });
            assert(out.width < sig.width && out.height < sig.height, 'Chưa cắt sát sau lọc bụi');
            // a brush stroke stays on the spot it covers when the picture is turned
            const blk = document.createElement('canvas'); blk.width = blk.height = 100; const kx = blk.getContext('2d'); kx.fillStyle = '#000'; kx.fillRect(0, 0, 100, 100);
            const mask = new Int8Array(10000); for (let y = 45; y < 55; y++) for (let x = 75; x < 85; x++) mask[y * 100 + x] = -1;
            const t = processBgRemoval(blk, { mode: 'signature', bgHex: '#ffffff', inkHex: '#000000', tol: 10, feather: 5, rotate: 90 }, mask).getContext('2d');
            assert(t.getImageData(50, 80, 1, 1).data[3] === 0 && t.getImageData(80, 50, 1, 1).data[3] === 255, 'Nét cọ lệch khi xoay');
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
            const id = document.createElement('canvas'); id.width = 856; id.height = 540; id.getContext('2d').fillRect(0, 0, 856, 540);
            const sizes = [...(await (await buildPureJsA4Pdf([id, id, id], 'card')).text()).matchAll(/q ([\d.]+) 0 0 ([\d.]+)/g)];
            assert(sizes.length === 3 && sizes.every(m => Math.abs(m[1] / 72 * 25.4 - 85.6) < 0.2 && Math.abs(m[2] / 72 * 25.4 - 53.98) < 0.2), 'Thẻ CCCD không đúng cỡ thật');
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
      // tải lại hay rời trang là mất ảnh đang làm dở. leaveOk: js/home.js đã hỏi rồi
      window.addEventListener('beforeunload', (e) => { if ((rState.items.length || mState.boxes.length || cState.items.length) && !window.MNT.leaveOk) e.preventDefault(); });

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

  document.addEventListener('DOMContentLoaded', initStudio);
})();
