/* JS riêng của PDF Pro (tools/pdf-pro/), chạy sau home.js.
   Nạp sau js/main.js (defer); phần dùng chung lấy từ window.MNT. */
(function () {
  const { loadScriptOnce, copyText, downloadBlob, stripVN } = window.MNT;

  /* ======================================================================
     PDF PRO — tools/pdf-pro/index.html (khung giống index.html, data-tool="pdf-pro")
     Chạy sau initHome(): dùng chung thanh trên, chân trang, Mời cà phê, theme và toast của trang chủ.
     ====================================================================== */
  // #region pdf-helpers (pure functions, checked by tests/pdf-pro.test.mjs)
  // "1-3, 4-6, 7-" → { ranges: [[1, 3], [4, 6], [7, total]], bad: [] }; bad: the parts that cannot be read or are not pages of this file
  function pdfParseRanges(text, total) {
    const ranges = [], bad = [];
    for (const part of String(text || '').split(',').map(s => s.trim()).filter(Boolean)) {
      const m = /^(\d+)\s*(?:(-)\s*(\d*))?$/.exec(part);
      const a = m ? +m[1] : 0, b = m && m[2] ? (m[3] === '' ? total : +m[3]) : a;
      if (a >= 1 && a <= b && b <= total) ranges.push([a, b]); else bad.push(part);
    }
    return { ranges, bad };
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
  // size of the part a page keeps from a w × h picture cut in two (the whole picture when it is not cut)
  function pdfHalfSize({ splitPart, splitRatio = 0.5 }, w, h) {
    const k = splitPart === 'left' || splitPart === 'top' ? splitRatio : 1 - splitRatio;
    return splitPart === 'left' || splitPart === 'right' ? [w * k, h] : splitPart ? [w, h * k] : [w, h];
  }
  // sheets of one file that get the cross-page seal: the chosen pages, after `offset` pages of contents; nothing chosen in the whole set: every sheet
  function pdfSealPages(pages, allPages, offset, total) {
    if (!allPages.some(p => p.selected)) return Array.from({ length: total }, (_, i) => i);
    return pages.map((p, i) => p.selected ? i + offset : -1).filter(i => i >= 0);
  }
  // n-up: where to draw a w × h page with /Rotate `rotation` so it fits the cell (x, y, cw, ch) with `margin`, as the reader sees it.
  // An embedded page drops its /Rotate (clockwise), so it is turned back here; drawPage rotates counter-clockwise around (x, y).
  function pdfNupPlacement(rotation, w, h, cell, margin) {
    const r = ((rotation % 360) + 360) % 360, [vw, vh] = r % 180 ? [h, w] : [w, h];
    const s = Math.min((cell.w - 2 * margin) / vw, (cell.h - 2 * margin) / vh);
    const bx = cell.x + (cell.w - vw * s) / 2, by = cell.y + (cell.h - vh * s) / 2;
    const [ox, oy] = { 90: [0, vh * s], 180: [vw * s, vh * s], 270: [vw * s, 0] }[r] || [0, 0];
    return { x: bx + ox, y: by + oy, width: w * s, height: h * s, rotate: -r };
  }
  // saved presets (JSON text) as a map with no prototype: a preset named "__proto__" is a key, not silently dropped
  function pdfPresetMap(text) {
    try { const v = JSON.parse(text || '{}'); return Object.assign(Object.create(null), v && typeof v === 'object' ? v : {}); } catch (_) { return Object.create(null); }
  }
  // Turns a page's cover boxes and marks with the page (delta 90/180/270, clockwise) so they stay on the same content.
  // Coordinates are 0..1 of the page after rotation and split; aspect = page width / height before the turn (text size follows the width).
  function pdfRotateMarks(redactions, annotations, delta, aspect = 1) {
    const box = (o) => ({ ...o, x: 1 - o.y - o.h, y: o.x, w: o.h, h: o.w });
    let reds = redactions || [], anns = annotations || [];
    for (let k = 0, n = (((delta / 90) % 4) + 4) % 4; k < n; k++, aspect = 1 / aspect) {
      reds = reds.map(box);
      anns = anns.map(a => {
        const rot = ((a.rot || 0) + 90) % 360;
        if (a.type === 'arrow') return { ...a, x1: 1 - a.y1, y1: a.x1, x2: 1 - a.y2, y2: a.x2 };
        // the size slider of the sign window scales from baseSize / baseW, baseH: they turn with the mark
        if (a.type === 'text') return { ...a, x: 1 - a.y, y: a.x, rot, size: (a.size || 22) * aspect, ...(a.baseSize ? { baseSize: a.baseSize * aspect } : {}) };
        return a.type === 'image' ? { ...box(a), rot, ...(a.baseW ? { baseW: a.baseH, baseH: a.baseW } : {}) } : box(a);
      });
    }
    return { redactions: reds, annotations: anns };
  }
  // which half of the turned page a half of a cut page becomes (delta 90/180/270, clockwise); ratio: where the cut is, from the left or top
  function pdfRotateSplit(part, ratio, delta) {
    for (let n = (((delta / 90) % 4) + 4) % 4; n > 0; n--) {
      if (part === 'top' || part === 'bottom') ratio = 1 - ratio;
      part = { left: 'top', top: 'right', right: 'bottom', bottom: 'left' }[part];
    }
    return { splitPart: part, splitRatio: ratio };
  }
  // the marks of a page after "put on every page": its own ones stay, those that came from the edited page (before) give way to the new ones (now)
  function pdfMergeMarks(own, before, now) {
    const id = (m) => JSON.stringify({ ...m, hit: undefined }), gone = new Set([...(before || []), ...now].map(id)); // hit: added when a text mark is drawn
    return [...(own || []).filter(m => !gone.has(id(m))), ...now];
  }
  // "fit in N MB": the levels tried one after the other, [DPI, JPEG quality], from clear to light
  const PDF_SQUEEZE = [[150, 0.72], [130, 0.65], [110, 0.6], [96, 0.55], [80, 0.5], [72, 0.42], [60, 0.35]];
  // the next level worth trying after level i gave `size` bytes; -1 after the last. Pictures shrink a little less than this guess,
  // so it never skips a clearer level that could have been enough
  function pdfSqueezeNext(i, size, target) {
    const last = PDF_SQUEEZE.length - 1, weight = ([dpi, q]) => dpi * dpi * q;
    if (i >= last) return -1;
    for (let j = i + 1; j < last; j++) if (size * weight(PDF_SQUEEZE[j]) / weight(PDF_SQUEEZE[i]) <= target) return j;
    return last;
  }
  // the number printed on sheet i (from 0), or its place in the file when no numbers are printed; null: the sheet left without one
  function pdfSheetNumber(i, { on, start, skipFirst }) {
    if (!on) return i + 1;
    return skipFirst && i === 0 ? null : start + i - (skipFirst ? 1 : 0);
  }
  // the pages of doc, ready for embedPages() of another document: pdf-lib writes pictures only on flush/save (without it they
  // come out blank), and a page with no content cannot be embedded, so it gets an empty one
  async function pdfPagesToEmbed(doc) {
    await doc.flush();
    const pages = doc.getPages();
    pages.forEach(p => { if (!p.node.Contents()) p.pushOperators(); });
    return pages;
  }
  // positions in a list of page numbers, split so that no round holds the same page twice (pdf-lib would hand back one shared page)
  function pdfCopyRounds(indexes) {
    const rounds = [], seen = new Map();
    indexes.forEach((x, at) => { const n = seen.get(x) || 0; seen.set(x, n + 1); (rounds[n] ||= []).push(at); });
    return rounds;
  }
  const pdfScaledRect = (r, k, dx, dy) => r.map((v, i) => v * k + (i % 2 ? dy : dx));
  // what a reader shows of the page: its crop box, never more than the sheet
  function pdfVisibleBox(pg) {
    const m = pg.getMediaBox(), c = pg.getCropBox();
    const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y), width = Math.min(m.x + m.width, c.x + c.width) - x, height = Math.min(m.y + m.height, c.y + c.height) - y;
    return width > 0 && height > 0 ? { x, y, width, height } : m;
  }
  function pdfAnnots(PDFLib, pg) {
    const list = pg.node.Annots();
    return list ? Array.from({ length: list.size() }, (_, i) => list.lookup(i)).filter(a => a instanceof PDFLib.PDFDict) : [];
  }
  // the page scaled and centred on A4; what was cropped away stays hidden
  function pdfFitToA4(PDFLib, pg) {
    const { PDFName, PDFNumber } = PDFLib, A4 = [595.28, 841.89], { context } = pg.doc;
    const box = pdfVisibleBox(pg), sheet = pg.getMediaBox(), cropped = box.width < sheet.width || box.height < sheet.height;
    const rot = ((pg.getRotation().angle % 360) + 360) % 360;
    const [vw, vh] = pdfVisualSize(rot, box);
    const [tvw, tvh] = vw > vh ? [A4[1], A4[0]] : A4;
    const [tw, th] = rot % 180 ? [tvh, tvw] : [tvw, tvh];
    const k = Math.min(tw / box.width, th / box.height);
    const dx = (tw - box.width * k) / 2 - box.x * k, dy = (th - box.height * k) / 2 - box.y * k;
    if (cropped && pg.node.Contents()) {
      const add = (...ops) => context.register(context.contentStream(ops));
      pg.node.normalize();
      pg.node.wrapContentStreams(add(PDFLib.pushGraphicsState(), PDFLib.rectangle(box.x, box.y, box.width, box.height), PDFLib.clip(), PDFLib.endPath()), add(PDFLib.popGraphicsState()));
    }
    pg.scaleContent(k, k);
    pg.translateContent(dx, dy);
    for (const a of pdfAnnots(PDFLib, pg)) { // filled fields, stamps, links: drawn over the page, they do not follow its content
      const key = PDFName.of('Rect'), r = a.lookup(key);
      if (!(r instanceof PDFLib.PDFArray) || r.size() !== 4) continue;
      const [x1, y1, x2, y2] = [0, 1, 2, 3].map(i => r.lookup(i, PDFNumber).asNumber());
      const flags = a.lookup(PDFName.of('F')), outside = Math.max(x1, x2) <= box.x || Math.min(x1, x2) >= box.x + box.width || Math.max(y1, y2) <= box.y || Math.min(y1, y2) >= box.y + box.height;
      if (cropped && outside) a.set(PDFName.of('F'), PDFNumber.of((flags instanceof PDFNumber ? flags.asNumber() : 0) | 2)); // 2 = Hidden
      a.set(key, context.obj(pdfScaledRect([x1, y1, x2, y2], k, dx, dy)));
    }
    pg.setMediaBox(0, 0, tw, th);
    pg.setCropBox(0, 0, tw, th);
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
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../../js/vendor/pdf.worker.min.js', location.href).href; // same copy as pdf.min.js; cmaps and fonts (data, not code) still come from PDFJS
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
    const newPage = (src, pageIndex) => (src.used = true, { uid: nextUid(), sourceId: src.id, sourceName: src.name, pageIndex, rotation: 0, selected: false, annotations: [], redactions: [], rev: 0 });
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
      pruneSources();
      updateHistoryButtons();
    }
    // a file no page, undo step or redo step uses any more is freed; "used" skips one still loading (no page made yet)
    function pruneSources() {
      const live = new Set([state.pages, ...state.history, ...state.redoStack].flat().map(p => p.sourceId));
      for (const [id, src] of state.sources) {
        if (!src.used || live.has(id)) continue;
        src.pdfDoc?.destroy();
        if (src.imgEl?.src.startsWith('blob:')) URL.revokeObjectURL(src.imgEl.src);
        state.sources.delete(id);
      }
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
      try { return pdfPresetMap(localStorage.getItem(PRESET_KEY)); } catch (_) { return pdfPresetMap(null); } // site data blocked: no saved presets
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
        normA4: $('opt-norm-a4').checked, addToc: $('opt-add-toc').checked, compress: $('compress-mode').value, compressMb: $('compress-mb').value, ocrText: $('opt-ocr-text').checked, stripMeta: $('opt-strip-meta').checked,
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
      $('compress-mode').value = s.compress; $('compress-mb').value = s.compressMb || 5; $('opt-ocr-text').checked = !!s.ocrText; $('opt-strip-meta').checked = s.stripMeta !== false;
      syncRangeLabels(); toggleSimScanUI(); syncCompressUI(); refreshThumbs();
    }
    function syncCompressUI() {
      const target = $('compress-mode').value === 'target';
      $('compress-mb-row').classList.toggle('hidden', !target);
      $('compress-q-row').classList.toggle('hidden', target);
    }
    $('compress-mode').addEventListener('change', syncCompressUI);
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
            toast(`Không mở được ${f.name}: ${why(e)}`, 'err');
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
    window.addEventListener('beforeunload', (e) => { if (state.pages.length && !window.MNT.leaveOk) { e.preventDefault(); e.returnValue = ''; } }); // leaveOk: js/home.js already asked

    // what went wrong, in Vietnamese: the libraries throw in English (console.error keeps their words)
    const why = (e) => {
      const m = String(e?.message || e || '');
      if (/[^\x00-\x7f]/.test(m)) return m; // thrown by this page
      if (/PDF|xref|trailer|parse/i.test(m + e?.name)) return 'tệp hỏng hoặc không phải PDF';
      if (/fetch|network|load/i.test(m)) return 'mất mạng hoặc máy chủ không trả lời';
      if (/memory|allocation|array length/i.test(m)) return 'máy không đủ bộ nhớ, hãy làm ít trang hơn mỗi lần';
      return 'tệp hỏng hoặc trình duyệt không xử lý được';
    };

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
          try {
            const img = await cachedImage(a.dataUrl), w = a.w * sw, h = a.h * sh, q = a.rot || 0, [dw, dh] = q % 180 ? [h, w] : [w, h];
            ctx.save(); ctx.translate(a.x * sw + w / 2, a.y * sh + h / 2); ctx.rotate(q * Math.PI / 180);
            ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh); ctx.restore();
          } catch (_) { /* unreadable image: skip it */ }
        } else if (a.type === 'text') {
          const px = Math.max(8, Math.round((a.size || 22) * (sw / 600)));
          const q = (a.rot || 0) * Math.PI / 180, ax = a.x * sw, ay = a.y * sh;
          ctx.save(); ctx.translate(ax, ay); ctx.rotate(q);
          ctx.fillStyle = a.color || '#dc2626';
          ctx.font = `bold ${px}px ${FONT}`;
          ctx.textBaseline = 'alphabetic';
          ctx.fillText(a.text || '', 0, 0);
          const tw = ctx.measureText(a.text || '').width;
          ctx.restore();
          // box for hit-testing in the sign window: the text's corners, turned with it
          const pts = [[0, -px], [tw, -px], [0, px / 4], [tw, px / 4]].map(([u, v]) => [ax + u * Math.cos(q) - v * Math.sin(q), ay + u * Math.sin(q) + v * Math.cos(q)]);
          const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
          a.hit = { x: Math.min(...xs) / sw, y: Math.min(...ys) / sh, w: (Math.max(...xs) - Math.min(...xs)) / sw, h: (Math.max(...ys) - Math.min(...ys)) / sh };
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
      if (a.type === 'text') return a.hit || { x: a.x, y: a.y - 0.03, w: 0.2, h: 0.0375 };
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
      page.aspect = work.width / work.height; // used to keep text marks the same size when the page is turned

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

      // cover boxes and marks are stored on the page before crop and tilt: draw them with the same move as the content,
      // so changing crop, tilt or a preset after covering never slides the content out from under a box
      const reds = opts.noRedactions ? [] : page.redactions || [], anns = opts.noAnnotations ? [] : page.annotations || [];
      if (reds.length || anns.length) {
        ctx.save();
        ctx.translate(sw / 2, sh / 2);
        if (Math.abs(skew) > 0.01) ctx.rotate((skew * Math.PI) / 180);
        ctx.translate(-sw / 2 - sx, -sh / 2 - sy);
        for (const r of reds) {
          ctx.fillStyle = r.color || '#000000';
          ctx.fillRect(r.x * work.width, r.y * work.height, r.w * work.width, r.h * work.height);
        }
        await drawAnnotations(ctx, anns, work.width, work.height);
        ctx.restore();
      }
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
      } catch (e) { toast('Lỗi khi tìm trang trắng: ' + why(e), 'err'); }
      finally { hideProgress(); }
      updateSelectionUI();
      toast(found ? `Đã chọn ${found} trang trắng` : 'Không có trang trắng nào', found ? undefined : 'info');
    });
    // turns pages with their cover boxes and marks
    function rotatePages(idxs, delta) {
      idxs.forEach(i => {
        const p = state.pages[i];
        Object.assign(p, pdfRotateMarks(p.redactions, p.annotations, delta, p.aspect || 1), p.splitPart && pdfRotateSplit(p.splitPart, p.splitRatio, delta));
        if (p.aspect && (delta / 90) % 2) p.aspect = 1 / p.aspect;
        p.rotation = (p.rotation + delta) % 360;
      });
    }
    function rotateTargets(delta) {
      if (!state.pages.length) return;
      pushHistory();
      rotatePages(targetIdx(), delta);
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
      let cut = 0, kept = 0, halves = 0;
      state.pages.forEach((p, idx) => {
        if (!targets.has(idx)) return next.push(p);
        if (p.splitPart) { halves++; return next.push(p); } // a second cut would start from the whole page again and give each half twice
        // marks were placed on the whole page: dropping them would show again what was covered
        if (p.redactions?.length || p.annotations?.length) { kept++; return next.push(p); }
        cut++;
        const base = { ...p, aspect: 0, splitRatio: ratio, selected: false, annotations: [], redactions: [] }; // aspect: set again when the half is drawn
        next.push({ ...base, uid: nextUid(), splitPart: dir === 'vertical' ? 'left' : 'top' }, { ...base, uid: nextUid(), splitPart: dir === 'vertical' ? 'right' : 'bottom' });
      });
      state.pages = next;
      renderGrid();
      if (kept) toast(`${kept} trang có khung che hoặc chữ ký nên chưa cắt đôi. Hãy cắt đôi trước rồi mới che, ký.`, 'info');
      if (halves) toast(`${halves} trang là nửa đã cắt nên giữ nguyên`, 'info');
      if (cut) toast(`Đã cắt đôi ${cut} trang thành ${cut * 2} trang`);
    });
    $('btn-duplex-merge').addEventListener('click', async () => {
      const f1 = $('duplex-front').files[0], f2 = $('duplex-back').files[0];
      if (!f1 || !f2) return toast('Chọn đủ 2 file: mặt trước và mặt sau', 'err');
      const snap = snapshot();
      try {
        showProgress('Đang ghép xen kẽ 2 mặt...', 30);
        const s1 = await readPdfFile(f1);
        let s2 = null;
        // the back file was skipped or broken: free the front one, no page will ever use it
        try { s2 = s1 && await readPdfFile(f2); } finally { if (s1 && !s2) { s1.used = true; pruneSources(); } }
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
        toast('Lỗi ghép xen kẽ: ' + why(e), 'err');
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
    let giapFile = null;
    $('giaplai-file').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = ''; // the same file can be chosen again
      if (!f) return;
      try {
        state.giapLaiImg = await readImageFile(f, $('giaplai-remove-bg').checked);
        giapFile = f;
        $('giaplai-preview-status').classList.remove('hidden');
        $('giaplai-enable').checked = true;
        toast('Đã nạp con dấu giáp lai');
      } catch (err) { toast('Không đọc được ảnh con dấu: ' + why(err), 'err'); }
    });

    $('giaplai-remove-bg').addEventListener('change', async () => {
      if (!giapFile) return;
      try { state.giapLaiImg = await readImageFile(giapFile, $('giaplai-remove-bg').checked); } catch (err) { toast('Không đọc được ảnh con dấu: ' + why(err), 'err'); }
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
      try { await renderPageToCanvas(state.pages[idx], c, 900, true); } catch (err) { if (my === zoomSeq) toast('Không hiển thị được trang này: ' + why(err), 'err'); return; }
      if (my !== zoomSeq) return; // the reader already moved on to another page
      const zc = $('zoom-canvas');
      zc.width = c.width; zc.height = c.height;
      zc.getContext('2d').drawImage(c, 0, 0);
    }
    const zoomRotate = (delta) => { pushHistory(); rotatePages([zoomIdx], delta); renderGrid(); openZoom(zoomIdx); };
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
    let camSeq = 0; // each start or stop gets a number; a stream that arrives for an older number is stopped at once
    function stopCameraStream() {
      camSeq++;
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
      stopCameraStream();
      const my = camSeq;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: state.camFacing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        // a second tap, a camera switch or closing the window while asking for permission: this stream is no longer wanted
        if (my !== camSeq || !$('camera-modal').classList.contains('open')) { stream.getTracks().forEach(t => t.stop()); return; }
        state.camStream = stream;
        $('cam-video').srcObject = stream;
      } catch (_) {
        if (my === camSeq) $('cam-fallback-msg').classList.remove('hidden'); // a newer start may already be showing video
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
      if (!blob) return toast('Không lưu được ảnh vừa chụp, hãy chụp lại', 'err');
      pushHistory();
      await addImageBlob(blob, `Chup_${new Date().toTimeString().slice(0, 8).replace(/:/g, '')}.jpg`);
      state.camCapturedCount++;
      $('cam-count').textContent = `${state.camCapturedCount} trang đã chụp`;
      renderGrid();
      toast('Đã chụp và thêm 1 trang');
    });

    /* ---------- nắn phẳng trang chụp xiên (js/straighten.js) ---------- */
    $('btn-straighten').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      const idx = firstSelectedOr0(), p = state.pages[idx], src = state.sources.get(p.sourceId);
      // the marks would end up on other content, and a cover box must never slide off
      if (p.redactions?.length || p.annotations?.length) return toast(`Trang ${idx + 1} đã che hoặc ký. Hãy nắn phẳng trước, rồi mới che và ký.`, 'info');
      try {
        const c = document.createElement('canvas');
        await renderPageToCanvas(p, c, src.type === 'image' ? (p.rotation % 180 ? src.height : src.width) : 2400, false);
        const flat = await window.Straighten.open(c, { title: `Nắn phẳng trang ${idx + 1}` });
        if (!flat) return;
        const blob = new Blob([await canvasBytes(flat, 'image/jpeg', 0.92)], { type: 'image/jpeg' }), snap = snapshot();
        await addImageBlob(blob, p.sourceName);
        const page = state.pages.pop();
        page.selected = p.selected;
        state.pages[idx] = page;
        pushHistory(snap);
        renderGrid();
        toast(`Đã nắn phẳng trang ${idx + 1}`);
      } catch (err) { console.error(err); toast('Không nắn được trang này: ' + why(err), 'err'); }
    });

    /* ---------- ký tên, con dấu, chèn chữ, đánh dấu ---------- */
    // signShown: the page whose picture and marks are on screen, -1 while another one is loading
    let signShown = -1, signSeq = 0, signItems = [], signSelIdx = -1, signTool = 'select', signDragging = false, signStart = { x: 0, y: 0 };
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
      const idx = firstSelectedOr0();
      pageOptions($('sign-page-select'), idx);
      $('sign-apply-all').checked = false;
      openModal('sign-modal');
      await loadSignPage(idx);
    });
    $('sign-close').addEventListener('click', () => { if (dropMarks(signShown, 'annotations', signItems)) closeModal('sign-modal'); });
    // going to another page keeps what was drawn on this one
    $('sign-page-select').addEventListener('change', () => {
      if (signShown >= 0 && keepMarks(signShown, 'annotations', signItems)) toast(`Đã lưu chữ ký và đánh dấu của trang ${signShown + 1}`);
      loadSignPage(+$('sign-page-select').value);
    });
    const marksChanged = (idx, field, marks) => idx >= 0 && JSON.stringify(state.pages[idx][field] || []) !== JSON.stringify(marks);
    // the X of a mark window: true when nothing new is lost, or the user agrees to lose it
    const dropMarks = (idx, field, marks) => !marksChanged(idx, field, marks) || confirm('Phần vừa thêm trên trang này chưa lưu. Đóng và bỏ phần đó?');
    function keepMarks(idx, field, marks) {
      const p = state.pages[idx];
      if (!marksChanged(idx, field, marks)) return false;
      pushHistory();
      p[field] = clone(marks); p.rev = revCounter++;
      renderGrid();
      return true;
    }
    // the page drawn for a mark window; null when a newer page was asked for meanwhile, or it cannot be drawn
    async function markPicture(p, opts, isLatest) {
      const c = document.createElement('canvas');
      try { await renderPageToCanvas(p, c, 720, false, opts); } catch (err) { if (isLatest()) toast('Không hiển thị được trang này: ' + why(err), 'err'); return null; }
      return isLatest() ? c : null;
    }
    function showPicture(base, c) { base.width = c.width; base.height = c.height; base.getContext('2d').drawImage(c, 0, 0); }
    async function loadSignPage(idx) {
      const p = state.pages[idx], my = ++signSeq;
      signShown = -1; signDragging = false;
      const c = await markPicture(p, { noAnnotations: true }, () => my === signSeq);
      if (!c) return;
      showPicture(signBase, c);
      signItems = clone(p.annotations); signSelIdx = -1; signShown = idx;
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
        addSignItem({ type: 'image', dataUrl: c.toDataURL('image/png'), x: 0.6, y: 0.72, w, h, baseW: w, baseH: h });
      } catch (err) { toast('Không đọc được ảnh: ' + why(err), 'err'); }
    });
    function addSignItem(item) {
      if (signShown < 0) return toast('Trang đang mở, đợi một chút rồi thêm lại', 'info');
      signItems.push(item);
      signSelIdx = signItems.length - 1;
      setAnnotTool('select'); syncScaleSlider(); drawSignOverlay();
    }
    $('sign-add-text').addEventListener('click', () => {
      const text = $('sign-text-val').value.trim();
      if (!text) return toast('Nhập chữ cần chèn trước', 'info');
      const size = Math.max(10, Math.min(72, +$('sign-text-size').value || 22));
      addSignItem({ type: 'text', text, color: $('sign-text-color').value, size, baseSize: size, x: 0.12, y: 0.15 });
    });
    // width (pt) the content of this page has on paper, so a stamp comes out at its real size
    async function contentWidthPt(p) {
      const src = state.sources.get(p.sourceId);
      if (src.type !== 'image') return pdfHalfSize(p, await visualWidthPt(p, src), 1)[0];
      const turned = p.rotation % 180, marginPt = +$('img-margin').value * MM;
      const [iw, ih] = pdfHalfSize(p, turned ? src.height : src.width, turned ? src.width : src.height);
      const [pw, ph] = pdfImagePageSize($('opt-norm-a4').checked ? 'a4-auto' : $('img-page-size').value, iw, ih, marginPt);
      return iw * Math[$('img-fit').value === 'cover' ? 'max' : 'min']((pw - marginPt * 2) / iw, (ph - marginPt * 2) / ih);
    }
    // Mẫu dấu "ĐẾN", Phụ lục IV mục V Nghị định 30/2020/NĐ-CP: khung 50 × 35 mm, 5 dòng
    const DEN_KEY = 'pdf-pro-den-org', DEN_MM = [50, 35];
    function denStamp({ org, no, date, to, file }) {
      const K = 24, c = document.createElement('canvas'), x = c.getContext('2d'); // 24 px mỗi mm
      c.width = DEN_MM[0] * K; c.height = DEN_MM[1] * K;
      x.scale(K, K);
      x.strokeStyle = x.fillStyle = '#dc2626'; x.lineWidth = 0.35; x.textBaseline = 'alphabetic';
      x.strokeRect(0.3, 0.3, 49.4, 34.4);
      x.beginPath(); x.moveTo(0.3, 7.6); x.lineTo(49.7, 7.6); x.stroke();
      const font = (bold, size) => { x.font = `${bold ? 'bold ' : ''}${size}px "Times New Roman", Tinos, serif`; };
      x.textAlign = 'center'; font(true, 4); x.fillText(org || 'TÊN CƠ QUAN, TỔ CHỨC', 25, 5.4, 47);
      x.textAlign = 'left';
      const row = (label, value, left, y) => { // chỗ chưa điền để dòng chấm, viết tay sau
        font(true, 3.7); x.fillText(label, left, y);
        const from = left + x.measureText(label).width + 0.8;
        font(false, 3.9);
        if (value) return x.fillText(value, from, y, 48.3 - from);
        for (let d = from; d < 48.3; d += 0.9) x.fillRect(d, y - 0.25, 0.3, 0.3);
      };
      font(true, 4.4); x.fillText('ĐẾN', 1.8, 15.6);
      row('Số:', no, 14, 13); row('Ngày:', date, 14, 19.2); row('Chuyển:', to, 1.8, 25.6); row('Số và ký hiệu HS:', file, 1.8, 32);
      return c.toDataURL('image/png');
    }
    const today = new Date();
    $('den-date').value = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    try { $('den-org').value = localStorage.getItem(DEN_KEY) || ''; } catch (_) { /* storage blocked: typed again each time */ }
    $('den-add').addEventListener('click', async () => {
      if (signShown < 0) return toast('Trang đang mở, đợi một chút rồi thêm lại', 'info');
      const p = state.pages[signShown], v = (id) => $(id).value.trim(), seq = signSeq;
      const dataUrl = denStamp({ org: v('den-org'), no: v('den-no'), date: v('den-date').split('-').reverse().join('/'), to: v('den-to'), file: v('den-file') });
      const w = DEN_MM[0] * MM / await contentWidthPt(p);
      if (seq !== signSeq) return; // another page was opened meanwhile
      const h = w * (DEN_MM[1] / DEN_MM[0]) * (signBase.width / signBase.height);
      addSignItem({ type: 'image', dataUrl, x: 0.08, y: 0.16, w, h, baseW: w, baseH: h });
      try { localStorage.setItem(DEN_KEY, v('den-org')); } catch (_) { /* as above */ }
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
      if (signShown < 0) return;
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
    $('sign-save').addEventListener('click', async () => {
      if (signShown < 0) return toast('Trang đang mở, đợi một chút rồi lưu lại', 'info');
      pushHistory();
      const shown = state.pages[signShown], before = shown.annotations;
      const targets = $('sign-apply-all').checked ? state.pages : [shown];
      targets.forEach(p => { p.annotations = clone(p === shown ? signItems : pdfMergeMarks(p.annotations, before, signItems)); p.rev = revCounter++; });
      closeModal('sign-modal');
      renderGrid();
      toast(targets.length > 1 ? `Đã lưu lớp ký cho ${targets.length} trang` : 'Đã lưu chữ ký và đánh dấu');
      // turning a page keeps the text size only when its shape is known: small drawing for pages not shown yet
      const c = document.createElement('canvas');
      for (const p of targets) if (!p.aspect) await renderPageToCanvas(p, c, 40, false).catch(() => {});
    });

    /* ---------- che thông tin ---------- */
    let redShown = -1, redSeq = 0, redBoxes = [], redDrawing = false, redStart = { x: 0, y: 0 };
    const redBase = document.createElement('canvas');
    $('btn-open-redact').addEventListener('click', async () => {
      if (!state.pages.length) return toast('Chưa có trang nào', 'info');
      const idx = firstSelectedOr0();
      pageOptions($('redact-page-select'), idx);
      openModal('redact-modal');
      await loadRedactPage(idx);
    });
    $('redact-close').addEventListener('click', () => { if (dropMarks(redShown, 'redactions', redBoxes)) closeModal('redact-modal'); });
    $('redact-page-select').addEventListener('change', () => {
      if (redShown >= 0 && keepMarks(redShown, 'redactions', redBoxes)) toast(`Đã lưu khung che của trang ${redShown + 1}`);
      loadRedactPage(+$('redact-page-select').value);
    });
    async function loadRedactPage(idx) {
      const p = state.pages[idx], my = ++redSeq;
      redShown = -1; redDrawing = false;
      const c = await markPicture(p, { noRedactions: true }, () => my === redSeq);
      if (!c) return;
      showPicture(redBase, c);
      redBoxes = clone(p.redactions); redShown = idx; // boxes and picture change together: a box never lands on another page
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
      if (redShown < 0) return;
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
      if (redShown < 0) return toast('Trang đang mở, đợi một chút rồi lưu lại', 'info');
      keepMarks(redShown, 'redactions', redBoxes);
      closeModal('redact-modal');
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
    let cmpSeq = 0;
    async function renderCompare() {
      const ca = $('cmp-canvas-a'), cb = $('cmp-canvas-b'), cd = $('cmp-canvas-diff'), my = ++cmpSeq;
      const a = document.createElement('canvas'), b = document.createElement('canvas');
      try {
        await renderPageToCanvas(state.pages[+$('cmp-page-a').value], a, 680, true);
        await renderPageToCanvas(state.pages[+$('cmp-page-b').value], b, 680, true);
      } catch (err) { if (my === cmpSeq) toast('Không hiển thị được trang này: ' + why(err), 'err'); return; }
      if (my !== cmpSeq) return; // other pages were chosen meanwhile
      showPicture(ca, a); showPicture(cb, b);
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
    const fold = (s) => stripVN(s).replace(/\s+/g, '');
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
    const closeOcr = () => { // free the engine unless a read is still running; it reloads from the browser cache next time
      closeModal('ocr-modal');
      if (!$('btn-run-ocr').disabled) { ocrWorker?.terminate(); ocrWorker = null; }
    };
    $('ocr-close').addEventListener('click', closeOcr);
    let searchSeq = 0;
    $('pdf-search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const q = fold($('ocr-search-input').value), my = ++searchSeq;
      if (!q) return;
      const hits = [];
      for (let i = 0; i < state.pages.length; i++) {
        const text = await pageTextLayer(state.pages[i]).catch(() => null); // a broken page is skipped, not fatal
        if (my !== searchSeq) return; // a newer search is running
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
      // covered, cut or cropped-away text must not leak into the result (those pages are read by OCR instead)
      if (src?.type !== 'pdf' || p.splitPart || p.redactions?.length || +$('scan-crop').value > 0) return null;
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
        status.textContent = 'Lỗi đọc chữ: ' + why(e) + ' (cần mạng ở lần đầu)';
      } finally { $('btn-run-ocr').disabled = false; }
    });
    $('btn-ocr-copy').addEventListener('click', async () => {
      if (await copyText($('ocr-output').value)) return toast('Đã sao chép');
      $('ocr-output').select(); toast('Trình duyệt chặn sao chép, hãy nhấn Ctrl+C', 'info');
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
    let squeeze = null; // [DPI, JPEG quality] while buildPdf looks for a size that fits
    const compression = () => squeeze || (['none', 'target'].includes($('compress-mode').value) ? null : [+$('compress-mode').value, +$('compress-jpg-q').value || 0.72]);
    const needsRaster = (p) => effectsOn() || $('sim-scan-enable').checked || !!compression() || !!p.redactions?.length || !!p.annotations?.length || !!p.splitPart;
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
    // returns where the whole page picture sits on the new page (pt), for the text layer
    async function rasterPage(outDoc, p, src, dpi, jpgQ, normA4, canvas) {
      if (src.type === 'image') {
        const marginPt = +$('img-margin').value * MM;
        const fullW = p.rotation % 180 ? src.height : src.width, [iw, ih] = pdfHalfSize(p, fullW, p.rotation % 180 ? src.width : src.height);
        const [pw, ph] = pdfImagePageSize(normA4 ? 'a4-auto' : $('img-page-size').value, iw, ih, marginPt);
        const availW = Math.max(10, pw - marginPt * 2), availH = Math.max(10, ph - marginPt * 2);
        await renderPageToCanvas(p, canvas, availW * dpi / 72 * fullW / iw, true); // the width asked for is that of the picture before the cut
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
        return { x: (pw - canvas.width * k) / 2, y: (ph - canvas.height * k) / 2, width: canvas.width * k, height: canvas.height * k };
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
      const area = { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh };
      pg.drawImage(jpg, area);
      return area;
    }
    // Invisible words over a scan, so the PDF can be searched and copied from. Tesseract makes them as a PDF page with text only.
    // The page is read as it is shown (after covers), so covered text never gets in. texts: page uid → words, kept between tries.
    async function addTextLayer(outDoc, pg, p, texts, area) {
      const { PDFDocument, degrees } = PDFLib;
      if (!texts.has(p.uid)) {
        const c = document.createElement('canvas');
        await renderPageToCanvas(p, c, 1800, true);
        const { data } = await (await getOcrWorker('vie+eng', null)).recognize(c, { pdfTextOnly: true }, { text: true, pdf: true });
        texts.set(p.uid, data.text.trim() ? { doc: await PDFDocument.load(new Uint8Array(data.pdf)), aspect: c.width / c.height } : null);
      }
      const words = texts.get(p.uid);
      if (!words) return;
      const [layer] = await outDoc.embedPdf(words.doc, [0]);
      const box = pg.getCropBox(), rot = ((pg.getRotation().angle % 360) + 360) % 360, [W, H] = pdfVisualSize(rot, box);
      if (!area) { // a copied page: its picture fills the page, or is centred on A4
        const w = Math.min(W, H * words.aspect), h = w / words.aspect;
        area = { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h };
      }
      const at = pdfToPageSpace(rot, box, area.x, area.y);
      pg.drawPage(layer, { x: at.x, y: at.y, width: area.width, height: area.height, rotate: degrees(at.rotate) });
    }
    function canvasBytes(canvas, type, q) {
      return new Promise((res, rej) => canvas.toBlob(b => (b ? b.arrayBuffer().then(res, rej) : rej(new Error('Trang quá lớn, trình duyệt không tạo được ảnh'))), type, q));
    }
    // filled fields, stamps, notes: lost when the page is placed on a shared sheet as a drawing
    const hasMarks = (pg) => pdfAnnots(PDFLib, pg).some(a => !['/Link', '/Popup'].includes(String(a.lookup(PDFLib.PDFName.of('Subtype')))));
    async function drawTocPages(outDoc, groups, tocCount, nup, numbering) {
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
          const no = pdfSheetNumber(Math.floor((g.start0 + tocCount) / nup), numbering);
          if (no !== null) x.fillText(`Trang ${no}`, 1130, y);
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

    const targetBytes = () => Math.max(0.1, parseFloat($('compress-mb').value) || 5) * 1e6; // 1 MB = 1,000,000 bytes: fits whichever way the site counts
    const overTarget = (bytes) => $('compress-mode').value === 'target' && bytes.length > targetBytes();
    // the PDF to download; "fit in N MB" builds it again, lighter each time, until it fits (or gives the lightest one)
    async function buildPdf(pageList, opts = {}) {
      const texts = new Map();
      let best = await buildPdfBytes(pageList, { ...opts, texts }); // as it is first: text stays text when the file is small enough
      try {
        for (let i = 0; i >= 0 && overTarget(best);) {
          squeeze = PDF_SQUEEZE[i];
          const out = await buildPdfBytes(pageList, { ...opts, texts });
          if (out.length < best.length) best = out;
          i = pdfSqueezeNext(i, out.length, targetBytes());
        }
      } finally { squeeze = null; }
      return best;
    }
    async function buildPdfBytes(pageList, { toc = false, progressFrom = 0, progressTo = 85, texts } = {}) {
      const { PDFDocument, StandardFonts, rgb, degrees } = PDFLib;
      const outDoc = await PDFDocument.create({ updateMetadata: false });
      const font = await outDoc.embedFont(StandardFonts.Helvetica);
      const normA4 = $('opt-norm-a4').checked;
      const simOn = $('sim-scan-enable').checked;
      const comp = compression(), addText = $('opt-ocr-text').checked;
      const jpgQ = comp ? comp[1] : simOn ? 0.8 : 0.92; // scan noise makes JPEG heavy
      const dpi = squeeze ? squeeze[0] : simOn ? 175 : comp ? comp[0] : 180;
      const nup = +$('nup-mode').value;
      const numbering = { on: $('pgnum-enable').checked, start: Math.max(1, +$('pgnum-start').value || 1), skipFirst: $('pgnum-skip-first').checked };

      showProgress('Đang chuẩn bị xuất...', progressFrom);
      const groups = [];
      pageList.forEach((p, i) => { if (!groups.length || groups[groups.length - 1].name !== p.sourceName) groups.push({ name: p.sourceName, start0: i }); });
      const tocCount = toc && groups.length ? Math.ceil(groups.length / 26) : 0;
      if (tocCount) await drawTocPages(outDoc, groups, tocCount, nup, numbering);

      // copy the pages of one file in one go: a font or picture shared by its pages is then stored once, not once per page
      const copies = new Map(), bySource = new Map(); // page uid → copied page
      for (const p of pageList) {
        const src = state.sources.get(p.sourceId), lib = !needsRaster(p) && await copyableDoc(src);
        if (!lib || (nup > 1 && hasMarks(lib.getPage(p.pageIndex)))) continue;
        (bySource.get(lib) || bySource.set(lib, []).get(lib)).push(p);
      }
      for (const [lib, list] of bySource) for (const round of pdfCopyRounds(list.map(p => p.pageIndex))) {
        const copied = await outDoc.copyPages(lib, round.map(at => list[at].pageIndex));
        round.forEach((at, i) => copies.set(list[at].uid, copied[i]));
      }

      const canvas = document.createElement('canvas');
      for (let i = 0; i < pageList.length; i++) {
        const pct = progressFrom + Math.round(((i + 1) / pageList.length) * (progressTo - progressFrom));
        showProgress(`${squeeze ? `Đang nén (${dpi} DPI)` : 'Đang xuất'} trang ${i + 1}/${pageList.length}...`, pct);
        const p = pageList[i], src = state.sources.get(p.sourceId);
        const copied = copies.get(p.uid);
        if (copied) {
          if (p.rotation) copied.setRotation(degrees((copied.getRotation().angle + p.rotation) % 360));
          if (normA4) pdfFitToA4(PDFLib, copied);
          outDoc.addPage(copied);
        }
        const area = copied ? null : await rasterPage(outDoc, p, src, dpi, jpgQ, normA4, canvas);
        if (addText && (copied ? (await pageTextLayer(p)).length < 3 : src.type !== 'blank' || p.annotations?.length)) {
          if (!texts.has(p.uid)) showProgress(`Đang đọc chữ trang ${i + 1}/${pageList.length}...`, pct, 'Lần đầu cần tải bộ đọc chữ (cần mạng)');
          await addTextLayer(outDoc, outDoc.getPages().at(-1), p, texts, area);
        }
      }

      let finalDoc = outDoc;
      if (nup > 1) {
        finalDoc = await PDFDocument.create({ updateMetadata: false });
        const outPages = await pdfPagesToEmbed(outDoc), embedded = await finalDoc.embedPages(outPages, outPages.map(pg => { const b = pdfVisibleBox(pg); return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height }; }));
        const rows = nup === 2 ? 1 : 2, cols = 2;
        const [pw, ph] = nup === 2 ? [A4[1], A4[0]] : A4;
        const cellW = pw / cols, cellH = ph / rows;
        for (let i = 0; i < embedded.length; i += nup) {
          const pg = finalDoc.addPage([pw, ph]);
          for (let k = 0; k < nup && i + k < embedded.length; k++) {
            const ep = embedded[i + k], col = k % cols, row = Math.floor(k / cols);
            const at = pdfNupPlacement(outPages[i + k].getRotation().angle, ep.width, ep.height, { x: col * cellW, y: ph - (row + 1) * cellH, w: cellW, h: cellH }, 8);
            pg.drawPage(ep, { ...at, rotate: degrees(at.rotate) });
          }
        }
      }

      const pages = finalDoc.getPages(), total = pages.length;
      const wmText = $('wm-enable').checked ? $('wm-text').value.trim() : '';
      const wm = wmText ? await textImage(finalDoc, wmText, $('wm-color').value, Math.max(5, Math.min(80, +$('wm-opacity').value || 18)) / 100) : null;
      // giáp lai: across every page, or (1 page per sheet only) across the chosen pages
      let giapPages = [];
      if ($('giaplai-enable').checked && state.giapLaiImg) {
        const chosen = $('giaplai-scope').value === 'selected' && nup === 1 ? state.pages : []; // the whole set, not just the pages of this file
        giapPages = pdfSealPages(pageList, chosen, tocCount, total);
      }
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
        const num = numbering.on ? pdfSheetNumber(i, numbering) : null;
        if (num !== null) {
          const tot = pdfSheetNumber(total - 1, numbering);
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

    const mb = (n) => (n / 1e6).toFixed(2) + ' MB';
    async function exportPdf(pageList, name, okMsg) {
      try {
        const bytes = await buildPdf(pageList, { toc: $('opt-add-toc').checked });
        downloadBlob(new Blob([bytes], { type: 'application/pdf' }), name);
        if (overTarget(bytes)) toast(`Đã nén hết mức nhưng ${name} vẫn nặng ${mb(bytes.length)}, chưa xuống dưới ${targetBytes() / 1e6} MB. Hãy tách bớt trang.`, 'err');
        else toast(`${okMsg} ${name} (${mb(bytes.length)})`);
      } catch (e) {
        console.error(e);
        toast('Lỗi xuất PDF: ' + why(e), 'err');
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
        const n = /^\d+$/.test(param) ? +param : 0;
        if (n < 1) return toast('Số trang mỗi file phải là số nguyên từ 1 trở lên', 'err');
        for (let i = 0; i < total; i += n) chunks.push({ name: `Phan_${i / n + 1}_tr${i + 1}-${Math.min(i + n, total)}.pdf`, pages: state.pages.slice(i, i + n) });
      } else {
        const { ranges, bad } = pdfParseRanges(param, total);
        if (bad.length) return toast(`Khoảng trang chưa đúng: ${bad.join(', ')} (tập có ${total} trang). Ví dụ đúng: 1-3, 4-6, 7-`, 'err');
        ranges.forEach(([a, b], k) => chunks.push({ name: `Khoang_${k + 1}_tr${a}-${b}.pdf`, pages: state.pages.slice(a - 1, b) }));
      }
      if (!chunks.length) return toast(`Khoảng trang chưa đúng (tập có ${total} trang), ví dụ: 1-3, 4-6, 7-`, 'err');
      try {
        const JSZip = await loadScriptOnce(CDN + 'jszip@3.10.1/dist/jszip.min.js', 'JSZip');
        const zip = new JSZip();
        let over = 0;
        for (let i = 0; i < chunks.length; i++) {
          const bytes = await buildPdf(chunks[i].pages, { progressFrom: Math.round(i / chunks.length * 95), progressTo: Math.round((i + 1) / chunks.length * 95) });
          zip.file(chunks[i].name, bytes);
          if (overTarget(bytes)) over++;
        }
        showProgress('Đang nén .zip...', 98);
        downloadBlob(await zip.generateAsync({ type: 'blob' }), fileStem('Tach-PDF') + '.zip');
        toast(`Đã tải ${chunks.length} file trong .zip` + (over ? `; ${over} file vẫn nặng hơn ${targetBytes() / 1e6} MB dù đã nén hết mức` : ''), over ? 'err' : undefined);
      } catch (e) {
        console.error(e);
        toast('Lỗi tách file: ' + why(e), 'err');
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
        toast('Lỗi xuất ảnh: ' + why(e), 'err');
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
      } catch (e) { toast('Lỗi lấy chữ: ' + why(e), 'err'); }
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
      } catch (e) { toast('Lỗi lấy chữ: ' + why(e), 'err'); }
      finally { hideProgress(); }
    });

    /* ---------- mẹo nhanh, phím tắt, Esc ---------- */
    $('btn-open-guide').addEventListener('click', () => openModal('guide-modal'));
    $('guide-close').addEventListener('click', () => closeModal('guide-modal'));
    // Esc closes windows that hold no unsaved work (the sign and cover windows close with their own buttons)
    const ESC_CLOSE = { 'zoom-modal': () => closeModal('zoom-modal'), 'camera-modal': closeCamera, 'compare-modal': () => closeModal('compare-modal'), 'ocr-modal': closeOcr, 'divider-modal': () => closeModal('divider-modal'), 'password-modal': () => $('pw-skip').click(), 'guide-modal': () => closeModal('guide-modal') };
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

  document.addEventListener('DOMContentLoaded', initPdfPro);
})();
