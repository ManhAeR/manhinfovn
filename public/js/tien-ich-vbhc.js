/* =========================================================================
   BỘ TIỆN ÍCH DỮ LIỆU HÀNH CHÍNH — tools/tien-ich-tra-cuu-vbhc/index.html (khung giống index.html, data-tool="tien-ich-vbhc")
   Chỉ nối giao diện với js/vbhc-core.js (window.VBHC). Bảng lớn (trên BIG dòng) chạy trong Web Worker tools/tien-ich-tra-cuu-vbhc/vbhc-worker.js.
   Không lưu dữ liệu người dùng dán vào; chỉ danh mục xã, bảng chuyển đổi xã (nếu mở tệp), mẫu kiểm tra và phân hệ đang mở được nhớ, nút "Xóa phiên làm việc" xóa hết.
   ========================================================================= */
(function () {
  'use strict';
  const V = window.VBHC;
  if (!V || !document.getElementById('vb-app')) return;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const toast = (msg, kind) => { if (window.showToast) window.showToast(msg, kind); };
  const icons = () => { if (window.lucide) window.lucide.createIcons(); };
  const fmtN = (n) => Number(n).toLocaleString('vi-VN');
  const lines = (s) => String(s).split(/\r?\n/);
  const MAX_VIEW = 500; // dòng hiển thị trong bảng; tệp xuất luôn đủ
  const BIG = 3000; // từ đây trở lên thì chạy trong Web Worker
  const LS = 'vbhc_';
  const store = {
    get(k) { try { return localStorage.getItem(LS + k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(LS + k, v); return true; } catch (_) { return false; } },
    clear() { try { Object.keys(localStorage).filter(k => k.startsWith(LS)).forEach(k => localStorage.removeItem(k)); Object.keys(sessionStorage).filter(k => k.startsWith(LS)).forEach(k => sessionStorage.removeItem(k)); } catch (_) {} },
  };
  let communes = [], addrMap = []; // danh mục xã (tab Tra cứu), bảng chuyển đổi xã cũ → mới (tab Văn bản)
  const localDate = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  /* ---------- sao chép, tải tệp, đọc tệp ---------- */
  async function copyResult(text, what) {
    if (!text) return toast('Chưa có gì để sao chép', 'info');
    if (!(await window.MNT.copyText(text))) return toast('Trình duyệt chặn sao chép: hãy bôi đen rồi Ctrl+C', 'error');
    toast(`Đã sao chép ${what || 'kết quả'}`);
  }
  const download = (name, data, type) => window.MNT.downloadBlob(data instanceof Blob ? data : new Blob([data], { type }), name);
  const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const saveCsv = (name, headers, rows) => download(`${name}-${localDate()}.csv`, new Blob([V.toUtf16le(V.toCsv(headers, rows))], { type: 'text/csv;charset=utf-16le' }));
  async function readText(file) {
    const buf = await file.arrayBuffer(), bom = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
    if (bom[0] === 0xFF && bom[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf); // .csv do trang này xuất ra, hoặc "Unicode Text" của Excel
    if (bom[0] === 0xFE && bom[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (_) { return new TextDecoder('windows-1252').decode(buf); } // CSV cũ lưu bằng font TCVN3/VNI: giữ nguyên ký tự để đổi bảng mã sau
  }
  async function readRows(file) {
    if (/\.xls$/i.test(file.name)) throw new Error('Tệp .xls (Excel 97–2003) chưa đọc được: mở bằng Excel rồi lưu lại dạng .xlsx');
    if (/\.xlsx$/i.test(file.name)) { // nhiều trang: lấy trang hiện đầu tiên có dữ liệu (trang đầu hay là ghi chú)
      const x = await V.openXlsx(await file.arrayBuffer());
      for (let i = x.first; i < x.sheets.length; i++) { if (x.sheets[i].hidden) continue; const r = await x.read(i); if (r.length > 1) return r; }
      return x.read(x.first);
    }
    const text = await readText(file);
    if (/\.json$/i.test(file.name)) {
      const data = JSON.parse(text);
      const arr = Array.isArray(data) ? data : Object.values(data).find(Array.isArray) || [];
      if (!arr.length) return [];
      if (Array.isArray(arr[0])) return arr.map(r => r.map(String));
      const keys = [...new Set(arr.flatMap(o => Object.keys(o || {})))]; // dòng sau có thể có trường mà dòng đầu không có
      return [keys, ...arr.map(o => keys.map(k => String(o?.[k] ?? '')))];
    }
    return V.parseDelimited(text);
  }
  async function busy(btn, fn) {
    if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.textContent = 'Đang xử lý…'; }
    try { return await fn(); }
    catch (e) { if (!e.cleared) toast(e.message || 'Có lỗi khi xử lý', 'error'); } // cleared: the session was wiped on purpose
    finally { if (btn) { btn.disabled = false; btn.innerHTML = btn.dataset.label; icons(); } }
  }

  /* ---------- Web Worker cho bảng lớn ---------- */
  let worker = null, seq = 0;
  const pending = new Map();
  function workerCall(op, args) {
    if (!worker) {
      worker = new Worker('vbhc-worker.js');
      worker.onmessage = (e) => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); e.data.error ? p.reject(new Error(e.data.error)) : p.resolve(e.data.result); };
      worker.onerror = (e) => { e.preventDefault(); pending.forEach(p => p.reject(new Error('Web Worker lỗi'))); pending.clear(); worker.terminate(); worker = null; };
    }
    return new Promise((resolve, reject) => { const id = ++seq; pending.set(id, { resolve, reject }); worker.postMessage({ id, op, args }); });
  }
  async function compute(op, args, size) {
    if (size >= BIG && window.Worker) {
      try { return await workerCall(op, args); } catch (e) { if (e.cleared) throw e; console.warn('Worker:', e); } // không tạo được worker: chạy ngay trên trang (trừ khi vừa xóa phiên: dữ liệu cũ không được chạy lại)
    }
    await new Promise(r => setTimeout(r)); // để nút "Đang xử lý…" kịp hiện
    return V[op](...args);
  }

  /* ---------- thông báo dạng thẻ ---------- */
  const STATUS = { ok: ['is-ok', '✓'], warn: ['is-warn', '!'], err: ['is-err', '✗'] };
  const note = (status, html) => `<div class="vb-note ${STATUS[status][0]}"><b>${STATUS[status][1]}</b> ${html}</div>`;

  /* =======================================================================
     PHÂN HỆ (TAB)
     ======================================================================= */
  const tabs = [...document.querySelectorAll('.vb-tab')];
  function showTab(tab, focus) {
    tabs.forEach(t => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      $(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (focus) tab.focus();
    try { sessionStorage.setItem(LS + 'tab', tab.id); } catch (_) {}
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => showTab(t));
    t.addEventListener('keydown', (e) => {
      const j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (j === undefined) return;
      e.preventDefault();
      showTab(tabs[(j + tabs.length) % tabs.length], true);
    });
  });
  try { const saved = $(sessionStorage.getItem(LS + 'tab') || ''); if (saved && tabs.includes(saved)) showTab(saved); } catch (_) {}

  // nút Copy / .txt dùng chung: data-copy="id ô", data-save="id ô" data-name="tên tệp"
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-copy]');
    if (c) return copyResult($(c.dataset.copy).value);
    const s = e.target.closest('[data-save]');
    if (s) { const v = $(s.dataset.save).value; if (!v) return toast('Chưa có kết quả', 'info'); download(s.dataset.name, '\uFEFF' + v.replace(/\r?\n/g, '\r\n'), 'text/plain;charset=utf-8'); }
  });

  /* =======================================================================
     1. KIỂM TRA BẢNG
     ======================================================================= */
  const TYPE_OPTIONS = [['skip', 'Bỏ qua'], ['name', 'Họ tên'], ['cccd', 'CCCD / số định danh'], ['mst', 'Mã số thuế'], ['bhxh', 'Mã BHXH'], ['phone', 'Số điện thoại'],
    ['email', 'Email'], ['date', 'Ngày tháng'], ['gender', 'Giới tính'], ['address', 'Địa chỉ'], ['text', 'Chữ (chỉ theo quy tắc)']];
  const tb = { headers: [], rows: [], types: [], rules: [], result: null, original: new Map(), undo: [], source: 'text', fileName: '', xlsx: null, run: 0, picked: new Set(), text: '' }; // picked: cột người dùng tự chọn loại; run: lần kiểm tra gần nhất, kết quả của lần cũ hơn bị bỏ
  // các dòng → tiêu đề, dữ liệu và loại cột, theo ô "dòng đầu là tiêu đề"
  function setTable(all) {
    const width = all.reduce((m, r) => Math.max(m, r.length), 0); // no spread: 100k+ rows overflow the call stack
    all = all.map(r => r.concat(Array(width - r.length).fill('')));
    const hasHead = $('tb-header').checked;
    tb.headers = hasHead && all.length ? all[0].map((h, i) => h || `Cột ${i + 1}`) : Array.from({ length: width }, (_, i) => `Cột ${i + 1}`);
    tb.rows = hasHead ? all.slice(1) : all;
    tb.types = V.guessColTypes(tb.headers, tb.rows, hasHead); tb.picked = new Set();
  }
  function loadTable(all, source, fileName) {
    clearTimeout(tbTimer); tbTimer = 0;
    setTable(all);
    tb.run++; tb.result = null; tb.original.clear(); tb.undo = []; tb.rules = []; tb.source = source; tb.fileName = fileName || '';
    $('tb-undo').disabled = true; $('tb-statsbox').classList.add('hidden');
    showSrc();
    $('tb-resultbox').classList.add('hidden'); $('tb-merge').classList.add('hidden');
    renderCols();
  }
  function renderCols() {
    mgInfo();
    const box = $('tb-colsbox');
    if (!tb.headers.length || !tb.rows.length) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const stats = tb.result && tb.result.colStats;
    $('tb-cols').innerHTML = tb.headers.map((h, c) => {
      const rule = tb.rules[c] || {};
      const ruleText = [rule.required && 'bắt buộc', rule.maxLen && 'tối đa ' + rule.maxLen, rule.allowed && rule.allowed.length && rule.allowed.length + ' giá trị'].filter(Boolean).join(', ');
      return `<div class="text-sm"><label class="block"><span class="font-semibold truncate block" title="${esc(h)}">${esc(h)}</span>
      <select class="vb-input mt-1" data-col="${c}">${TYPE_OPTIONS.map(([v, l]) => `<option value="${v}"${tb.types[c] === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      ${stats && tb.types[c] !== 'skip' ? `<span class="text-xs"><span class="vb-ok">✓ ${fmtN(stats[c].ok)}</span> · <span class="vb-warn">! ${fmtN(stats[c].warn)}</span> · <span class="vb-err">✗ ${fmtN(stats[c].err)}</span></span>` : ''}
      ${tb.types[c] === 'skip' ? '' : `<details class="mt-1 text-xs"><summary class="cursor-pointer">Quy tắc${ruleText ? ': ' + esc(ruleText) : ''}</summary>
        <label class="mt-1 flex items-center gap-1.5"><input type="checkbox" class="vb-check" data-rule="required" data-col="${c}"${rule.required ? ' checked' : ''} /> Bắt buộc nhập</label>
        <label class="mt-1 block">Tối đa ký tự<input type="number" min="1" class="vb-input mt-0.5" data-rule="maxLen" data-col="${c}" value="${rule.maxLen || ''}" /></label>
        <label class="mt-1 block">Giá trị cho phép (cách nhau dấu ;)<input type="text" class="vb-input mt-0.5" data-rule="allowed" data-col="${c}" value="${esc((rule.allowed || []).join('; '))}" placeholder="Kinh; Tày; Thái" /></label></details>`}</div>`;
    }).join('');
  }
  function setRule(c, key, value) {
    const r = { ...(tb.rules[c] || {}) };
    if (key === 'required') r.required = value; else if (key === 'maxLen') r.maxLen = Math.max(0, parseInt(value, 10) || 0) || undefined;
    else r.allowed = value.split(';').map(x => x.trim()).filter(Boolean);
    tb.rules[c] = r.required || r.maxLen || (r.allowed && r.allowed.length) ? r : null;
  }
  $('tb-cols').addEventListener('change', (e) => {
    const t = e.target, c = t.dataset.col;
    if (c == null) return;
    if (t.dataset.rule) setRule(+c, t.dataset.rule, t.type === 'checkbox' ? t.checked : t.value);
    else { tb.types[+c] = t.value; tb.picked.add(+c); }
    if (tb.result) validate(); else renderCols();
  });
  // mẫu kiểm tra: loại dữ liệu và quy tắc theo tên cột, lưu trên máy
  // đối tượng không có prototype: tên mẫu "__proto__", "toString" vẫn là khóa thường
  const tplAll = () => { try { return Object.assign(Object.create(null), JSON.parse(store.get('tpl') || '{}')); } catch (_) { return Object.create(null); } };
  function renderTpl(pick) {
    const names = Object.keys(tplAll()).sort(V.compareVi);
    $('tb-tpl').innerHTML = names.length ? names.map(n => `<option${n === pick ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">Chưa có mẫu</option>';
  }
  $('tb-tpl-save').addEventListener('click', () => {
    if (!tb.headers.length) return;
    const name = (window.prompt('Tên mẫu kiểm tra', $('tb-tpl').value || (tb.fileName ? tb.fileName.replace(/\.[^.]+$/, '') : 'Mẫu 1')) || '').trim();
    if (!name) return;
    const all = tplAll(), cols = Object.create(null);
    tb.headers.forEach((h, c) => { cols[V.fold(h)] = { type: tb.types[c], rule: tb.rules[c] || null }; });
    all[name] = { cols };
    if (!store.set('tpl', JSON.stringify(all))) return toast('Không lưu được mẫu (bộ nhớ trình duyệt đầy hoặc bị chặn)', 'error');
    renderTpl(name); toast(`Đã lưu mẫu "${name}"`);
  });
  $('tb-tpl-apply').addEventListener('click', () => {
    const t = tplAll()[$('tb-tpl').value];
    if (!t) return toast('Chưa chọn mẫu', 'info');
    let n = 0;
    tb.headers.forEach((h, c) => { const x = Object.hasOwn(t.cols, V.fold(h)) && t.cols[V.fold(h)]; if (x) { tb.types[c] = x.type; tb.rules[c] = x.rule; tb.picked[x.type === 'skip' ? 'delete' : 'add'](c); n++; } });
    if (!n) return toast('Bảng này không có cột nào trùng tên với mẫu', 'info');
    toast(`Đã áp mẫu cho ${n}/${tb.headers.length} cột`);
    if (tb.result) validate(); else renderCols();
  });
  $('tb-tpl-del').addEventListener('click', () => {
    const all = tplAll(), name = $('tb-tpl').value;
    if (!all[name]) return;
    delete all[name]; store.set('tpl', JSON.stringify(all)); renderTpl(); toast(`Đã xóa mẫu "${name}"`);
  });
  renderTpl();
  let tbTimer = 0;
  // tải lại hay rời trang cũng mất phần đã sửa
  window.addEventListener('beforeunload', (e) => { if (tableEdited() && !window.MNT.leaveOk) e.preventDefault(); }); // leaveOk: js/home.js đã hỏi rồi
  // bảng đã sửa trên trang (còn bước hoàn tác): nạp dữ liệu khác là mất phần đã sửa, phải hỏi trước
  const tableEdited = () => tb.undo.some(step => !step.layout);
  const keepEdits = () => tableEdited() && !confirm('Bảng đang có phần đã sửa. Nạp dữ liệu mới sẽ bỏ hết các chỗ đã sửa. Vẫn nạp?');
  const readInput = () => {
    clearTimeout(tbTimer); tbTimer = 0;
    if (keepEdits()) { $('tb-input').value = tb.text; return false; } // giữ bảng: ô dán trở lại chữ cũ cho khớp
    $('tb-sheet-wrap').classList.add('hidden');
    loadTable(V.parseDelimited($('tb-input').value), 'text');
    return true;
  };
  $('tb-input').addEventListener('input', () => { clearTimeout(tbTimer); tbTimer = setTimeout(readInput, 300); });
  // đổi ngay trên bảng đang có, không đọc lại ô dán: các ô đã sửa còn nguyên, và hoàn tác được
  $('tb-header').addEventListener('change', (e) => {
    if (tbTimer && readInput()) return; // vừa dán xong
    if (!tb.headers.length) return;
    const on = e.target.checked, checked = !!tb.result, { rules, types, picked } = tb, marks = [...tb.original];
    snapshot(!on, true);
    setTable(on ? tb.rows : [tb.headers.map((h, i) => (h === `Cột ${i + 1}` ? '' : h)), ...tb.rows]);
    Object.assign(tb, { rules, picked, types: tb.types.map((t, c) => (picked.has(c) ? types[c] : t)) }); // loại đã tự chọn thì giữ
    tb.original = new Map(marks.map(([k, v]) => { const [r, c] = k.split(':'); return [(+r + (on ? -1 : 1)) + ':' + c, v]; }).filter(([k]) => k[0] !== '-'));
    tb.run++; tb.result = null;
    showSrc();
    if (checked && tb.rows.length) return validate();
    $('tb-resultbox').classList.add('hidden');
    renderCols();
  });
  $('tb-cross').addEventListener('change', () => { if (tb.result) validate(); });
  async function openTableFile(file) {
    let rows;
    if (/\.xlsx$/i.test(file.name)) { // nhiều trang tính: cho chọn trang
      const x = tb.xlsx = await V.openXlsx(await file.arrayBuffer());
      $('tb-sheet').innerHTML = x.sheets.map((sh, i) => `<option value="${i}"${i === x.first ? ' selected' : ''}>${esc(sh.name)}${sh.hidden ? ' (ẩn)' : ''}</option>`).join('');
      $('tb-sheet').dataset.file = file.name; $('tb-sheet').dataset.now = x.first;
      rows = await x.read(x.first);
    } else { tb.xlsx = null; rows = await readRows(file); }
    await showFileRows(rows, file.name);
    $('tb-sheet-wrap').classList.toggle('hidden', !tb.xlsx || tb.xlsx.sheets.length < 2);
  }
  $('tb-sheet').addEventListener('change', (e) => busy(null, async () => {
    if (keepEdits()) return void (e.target.value = $('tb-sheet').dataset.now);
    await showFileRows(await tb.xlsx.read(+e.target.value), $('tb-sheet').dataset.file);
    $('tb-sheet').dataset.now = e.target.value;
    $('tb-sheet-wrap').classList.remove('hidden');
  }));
  async function showFileRows(rows, name) {
    if (!rows.length) return toast('Trang tính không có dữ liệu', 'error');
    if (rows.length < 2000) { $('tb-input').value = V.rowsToText(rows); loadTable(rows, 'text'); }
    else { $('tb-input').value = ''; loadTable(rows, 'file', name); } // bảng lớn: không đổ cả tệp vào ô nhập
    await validate();
  }
  // một tệp: mở như thường; nhiều tệp: gộp thành một bảng, ghép cột theo tên
  async function openTables(list) {
    const files = [...list].sort((a, b) => V.compareVi(a.name, b.name));
    if (files.length === 1) return openTableFile(files[0]);
    const tables = [], bad = [];
    for (const f of files) {
      try { tables.push({ name: f.name, rows: await readRows(f) }); }
      catch (e) { bad.push(`${f.name}: ${e.message}`); } // một tệp hỏng không làm mất các tệp còn lại
    }
    const m = V.mergeTables(tables, $('tb-header').checked);
    if (!m.rows.length) throw new Error(bad[0] || 'Các tệp đã chọn không có dòng dữ liệu nào');
    tb.xlsx = null; $('tb-sheet-wrap').classList.add('hidden');
    $('tb-header').checked = true; // bảng gộp luôn có dòng tiêu đề
    await showFileRows([m.headers, ...m.rows], `${files.length} tệp đã gộp`);
    const lines = [`Đã gộp ${tables.length - m.empty.length} tệp thành ${fmtN(m.rows.length)} dòng. Cột "${V.MERGE_FROM}" cho biết dòng đó lấy từ tệp nào.`,
      ...m.partial.map(c => `Cột "${c.name}" chỉ có ở: ${c.files.join(', ')}.`),
      ...(m.empty.length ? [`Không có dữ liệu: ${m.empty.join(', ')}.`] : []), ...bad.map(b => 'Không đọc được ' + b)];
    $('tb-merge').classList.remove('hidden');
    $('tb-merge').innerHTML = note(bad.length || m.empty.length || m.partial.length ? 'warn' : 'ok', lines.map(esc).join('<br>'));
  }
  $('tb-file').addEventListener('change', (e) => { const list = [...e.target.files]; e.target.value = ''; if (list.length && !keepEdits()) busy(null, () => openTables(list)); });
  $('tb-sample').addEventListener('click', () => {
    if (keepEdits()) return;
    $('tb-header').checked = true;
    $('tb-input').value = [
      'Họ và tên\tSố CCCD\tNgày sinh\tGiới tính\tSố điện thoại\tEmail\tMã số thuế\tĐịa chỉ thường trú',
      'nguyễn văn an\t030095001234\t12/05/1995\tNam\t+84 912 345 678\tan.nguyen@gmial.com\t030095001234\tthôn 2, xã an lão, huyện an lão, TP. Hải Phòng',
      'Trần Thị Bình\t001305000001\t3/7/2005\tNữ\t0987654321\tbinh.tran@gmail.com\t0100109106\tSố 5 ngõ 12 phố Huế, phường Hai Bà Trưng, Thành phố Hà Nội',
      'LÊ VĂN CƯỜNG\t079090001122\t1990-11-20\tNữ\t0123456789\tcuong@gmail\t0100109109\tTổ 3, P. 5, Q.3, TP.HCM',
      'Phạm Thị Dung\t099092004455\t29/02/1993\tNữ\t912345678\tdung.pham@yahoo.com\t0100109106-001\txã Phú Quốc, tỉnh Kiên Giang',
      'Nguyễn Văn An\t030095001234\t12/05/1995\tNam\t0912345678\tan.nguyen@gmail.com\t\tđặc khu Phú Quốc, tỉnh An Giang',
    ].join('\n');
    loadTable(V.parseDelimited($('tb-input').value), 'text');
    validate();
  });
  /* ---------- trộn bảng vào mẫu Word ---------- */
  const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const mg = { doc: null, name: '' };
  function mgInfo() {
    const keys = new Set(tb.headers.map(V.fieldKey)), rows = tb.rows.length;
    $('mg-fields').textContent = tb.headers.length ? tb.headers.map(h => `{{${h}}}`).join('   ') : 'Chưa có bảng: dán bảng hoặc mở tệp ở trên trước.';
    const pick = $('mg-name'), old = pick.value;
    pick.innerHTML = tb.headers.map((h, c) => `<option value="${c}">${esc(h)}</option>`).join('');
    if (pick.options[old]) pick.value = old;
    $('mg-name-wrap').classList.toggle('hidden', $('mg-mode').value !== 'zip');
    $('mg-run').disabled = !mg.doc || !rows;
    if (!mg.doc) return void ($('mg-info').innerHTML = '');
    const miss = mg.doc.fields.filter(f => !keys.has(V.fieldKey(f)));
    $('mg-info').innerHTML = !mg.doc.fields.length ? note('err', `${esc(mg.name)}: không thấy ô nào dạng {{Tên cột}}. Mở mẫu bằng Word, gõ các ô rồi lưu lại.`)
      : note(miss.length ? 'warn' : 'ok', `${esc(mg.name)}: ${mg.doc.fields.length} ô điền, ${fmtN(rows)} dòng dữ liệu.` + (miss.length ? ` Bảng không có cột cho ${miss.map(f => esc(`{{${f}}}`)).join(', ')}: các ô này sẽ để nguyên.` : ''))
      + ($('mg-mode').value === 'one' && mg.doc.numbered && rows > 1 ? note('warn', 'Mẫu có danh sách đánh số tự động của Word: trong một tệp chung, số sẽ chạy tiếp từ người này sang người sau. Cần số bắt đầu lại từ 1 thì chọn "Mỗi dòng một tệp".') : '');
  }
  $('mg-mode').addEventListener('change', mgInfo);
  mgInfo();
  $('mg-file').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) busy(null, async () => { mg.doc = null; mgInfo(); mg.doc = await V.openDocx(await f.arrayBuffer()); mg.name = f.name; mgInfo(); });
  });
  async function deflated(name, bytes) { // các tệp .docx giống nhau gần hết: nén lại cho nhẹ
    const data = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    return { name, raw: { method: 8, data, crc: V.crc32(bytes), size: bytes.length } };
  }
  $('mg-run').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    if (tbTimer) readInput(); // vừa dán xong đã bấm
    if (!tb.rows.length) return toast('Chưa có dữ liệu', 'info');
    const people = tb.rows.map(r => Object.fromEntries(tb.headers.map((h, c) => [h, r[c]]).reverse())); // hai cột cùng tên: lấy cột đầu
    const stem = mg.name.replace(/\.[^.]+$/, '');
    if ($('mg-mode').value === 'one') download(`${stem}-${localDate()}.docx`, mg.doc.fillAll(people), DOCX_TYPE);
    else {
      const col = +$('mg-name').value, width = String(people.length).length, files = [];
      for (let i = 0; i < people.length; i++) {
        const label = String(tb.rows[i][col] ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
        files.push(await deflated(`${String(i + 1).padStart(width, '0')} ${label || stem}`.replace(/[. ]+$/, '') + '.docx', mg.doc.fill(people[i])));
      }
      download(`${stem}-${localDate()}.zip`, V.zipStore(files), 'application/zip');
    }
    toast(`Đã tạo ${fmtN(people.length)} bản từ mẫu ${mg.name}`);
  }));
  $('tb-run').addEventListener('click', (e) => { if (tbTimer) readInput(); busy(e.currentTarget, validate); }); // vừa dán xong đã bấm: đọc bảng mới trước
  // mọi lần sửa bảng đều gọi validate: chờ lần gần nhất xong thì gợi ý mới đúng với chữ đang có trong ô
  let checking = null;
  const validate = () => (checking = runCheck());
  async function checked() { let p; do { p = checking; await p; } while (p !== checking); }
  async function runCheck() {
    if (!tb.rows.length) return toast('Chưa có dữ liệu', 'info');
    const run = ++tb.run;
    const result = await compute('validateTable', [tb.headers, tb.rows, tb.types, { cross: $('tb-cross').checked, rules: tb.rules, communes }], tb.rows.length);
    if (run !== tb.run) return; // bảng đã đổi trong lúc tính
    tb.result = result;
    renderCols(); renderTable(); renderChanges();
    if (!$('tb-statsbox').classList.contains('hidden')) renderStats();
    $('tb-undo').disabled = !tb.undo.length;
  }
  function scoreColor(s) { return s >= 90 ? '#10b981' : s >= 70 ? '#f59e0b' : '#e11d48'; }
  let drawing = false; // bảng đang vẽ lại: ô bị gỡ đi cũng báo focusout
  function renderTable() {
    const r = tb.result;
    $('tb-resultbox').classList.remove('hidden');
    const kpi = (v, l, cls = '') => `<div class="vb-kpi"><b class="${cls}">${v}</b><span>${l}</span></div>`;
    $('tb-kpi').innerHTML = `<div class="vb-kpi flex items-center gap-3"><span class="vb-score" style="--vb-score:${r.score};--vb-score-color:${scoreColor(r.score)}"><span>${r.score}</span></span><span title="Tỉ lệ ô hợp lệ trên số ô đã kiểm (ô cảnh báo tính nửa điểm)">Điểm chất lượng</span></div>`
      + kpi(fmtN(tb.rows.length), 'dòng') + kpi(fmtN(r.totals.ok), 'dòng hợp lệ', 'vb-ok') + kpi(fmtN(r.totals.warn), 'dòng cần xem', 'vb-warn') + kpi(fmtN(r.totals.err), 'dòng có lỗi', 'vb-err');
    const filter = $('tb-filter').value;
    const keep = (i) => filter === 'all' || (filter === 'bad' ? r.rowStatus[i] !== 'ok' : r.rowStatus[i] === filter);
    const idx = [];
    for (let i = 0; i < tb.rows.length && idx.length < MAX_VIEW; i++) if (keep(i)) idx.push(i);
    const total = filter === 'all' ? tb.rows.length : r.rowStatus.filter((s, i) => keep(i)).length;
    const head = `<tr><th>#</th>${tb.headers.map(h => `<th>${esc(h)}</th>`).join('')}<th>Ghi chú</th></tr>`;
    const body = idx.map(i => {
      const cells = tb.rows[i].map((v, c) => {
        const res = r.cells[i][c];
        const cls = [res && res.status !== 'ok' ? 'is-' + res.status : '', tb.original.has(i + ':' + c) ? 'is-fixed' : ''].filter(Boolean).join(' ');
        const tip = res ? res.msg + (res.fix ? ` | Gợi ý: ${res.fix}` : '') : '';
        return `<td contenteditable="true" spellcheck="false" data-r="${i}" data-c="${c}"${cls ? ` class="${cls}"` : ''}${tip ? ` title="${esc(tip)}"` : ''}>${esc(v)}</td>`;
      }).join('');
      const fixable = r.cells[i].some((res, c) => res && res.fix && res.fix !== tb.rows[i][c]);
      const issues = r.rowIssues[i];
      return `<tr><td class="num">${i + 1}</td>${cells}<td class="text-xs min-w-[26rem]">${issues.length ? issues.map(esc).join('<br />') : '<span class="vb-ok">Hợp lệ</span>'}${fixable ? ` <button type="button" class="vb-btn vb-btn-sm mt-1" data-fixrow="${i}">Sửa theo gợi ý</button>` : ''}</td></tr>`;
    }).join('');
    const wrap = $('tb-tablewrap');
    const top = wrap.scrollTop, left = wrap.scrollLeft;
    // ô đang gõ khi bảng vẽ lại (vừa sửa ô trước rồi bấm sang ô này): giữ chữ đang gõ và con trỏ
    const cur = document.activeElement, at = wrap.contains(cur) && cur.matches('td[data-r]') ? { sel: `td[data-r="${cur.dataset.r}"][data-c="${cur.dataset.c}"]`, text: cur.textContent, pos: getSelection().focusOffset } : null;
    drawing = true;
    wrap.innerHTML = idx.length ? `<table class="vb-table"><thead>${head}</thead><tbody>${body}</tbody></table>` : '<p class="p-4 text-sm">Không có dòng nào khớp bộ lọc.</p>';
    drawing = false;
    const td = at && wrap.querySelector(at.sel);
    if (td) { if (td.textContent !== at.text) td.textContent = at.text; td.focus(); if (td.firstChild) getSelection().collapse(td.firstChild, Math.min(at.pos, td.firstChild.length)); }
    wrap.scrollTop = top; wrap.scrollLeft = left;
    $('tb-more').textContent = total > idx.length ? `Đang hiện ${fmtN(idx.length)}/${fmtN(total)} dòng. Tệp xuất .xlsx, .csv có đủ mọi dòng.` : '';
  }
  $('tb-filter').addEventListener('change', () => tb.result && renderTable());
  // sửa tay ngay trong ô: rời ô là kiểm tra lại
  $('tb-tablewrap').addEventListener('focusout', (e) => {
    const td = e.target.closest('td[data-r]');
    if (!td || drawing) return;
    const r = +td.dataset.r, c = +td.dataset.c, v = td.textContent.replace(/\s+/g, ' ').trim();
    if (v === tb.rows[r][c]) return;
    edit(() => setCell(r, c, v));
    validate();
  });
  $('tb-tablewrap').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('td[data-r]')) { e.preventDefault(); e.target.blur(); } });
  // hoàn tác: mỗi bước là một nhóm ô { r, c, old, had, orig }, một dòng vừa thêm (pop) hoặc một bản chụp cả bảng (khi thêm cột)
  let batch = null;
  const UNDO_MAX = 30;
  function pushUndo(step) { tb.undo.push(step); if (tb.undo.length > UNDO_MAX) tb.undo.shift(); $('tb-undo').disabled = false; }
  function edit(fn) { batch = []; let n; try { fn(); } finally { n = batch.length; if (n) pushUndo({ cells: batch }); batch = null; } return n; }
  function snapshot(head = $('tb-header').checked, layout = false) { pushUndo({ layout, snap: { head, headers: [...tb.headers], types: [...tb.types], rules: [...tb.rules], picked: new Set(tb.picked), rows: tb.rows.map(r => [...r]), original: new Map(tb.original), text: $('tb-input').value } }); }
  // dòng đếm dưới ô dán: gọi lại sau mỗi lần số dòng đổi (mở tệp, quét QR, hoàn tác)
  function showSrc() {
    tb.text = $('tb-input').value;
    const n = `${fmtN(tb.rows.length)} dòng, ${tb.headers.length} cột`;
    $('tb-src').textContent = tb.source === 'file' ? `Đang dùng tệp ${tb.fileName}: ${n}. Dán vào ô trên để dùng dữ liệu khác.` : tb.rows.length ? n : '';
  }
  function undo() {
    const step = tb.undo.pop();
    if (!step) return;
    if (step.pop) { tb.rows.pop(); $('tb-input').value = step.text; }
    else if (step.snap) { Object.assign(tb, { headers: step.snap.headers, types: step.snap.types, rules: step.snap.rules, rows: step.snap.rows, original: step.snap.original, picked: step.snap.picked }); $('tb-input').value = step.snap.text; $('tb-header').checked = step.snap.head; }
    else for (const x of step.cells.reverse()) { tb.rows[x.r][x.c] = x.old; const k = x.r + ':' + x.c; if (x.had) tb.original.set(k, x.orig); else tb.original.delete(k); }
    const td = document.activeElement; // con trỏ còn trong ô: bảng vẽ lại giữ chữ của ô này, nên phải trả chữ cũ trước
    if (td.matches('td[data-r]')) td.textContent = tb.rows[+td.dataset.r]?.[+td.dataset.c] ?? '';
    showSrc();
    if (tb.rows.length) validate(); else { tb.run++; tb.result = null; $('tb-resultbox').classList.add('hidden'); renderCols(); $('tb-undo').disabled = !tb.undo.length; }
    toast('Đã hoàn tác', 'info');
  }
  $('tb-undo').addEventListener('click', undo);
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || $('panel-bang').hidden || !tb.undo.length) return;
    const t = e.target;
    if (t !== document.body && !$('panel-bang').contains(t)) return;
    if (t.matches('input, textarea, select')) return; // ô nhập chữ: để trình duyệt tự hoàn tác
    if (t.matches('td[data-r]') && t.textContent.replace(/\s+/g, ' ').trim() !== tb.rows[+t.dataset.r][+t.dataset.c]) return; // ô đang gõ dở
    e.preventDefault();
    undo();
  });
  function setCell(r, c, v) {
    const k = r + ':' + c;
    if (batch) batch.push({ r, c, old: tb.rows[r][c], had: tb.original.has(k), orig: tb.original.get(k) });
    if (!tb.original.has(k)) tb.original.set(k, tb.rows[r][c]);
    else if (tb.original.get(k) === v) tb.original.delete(k);
    tb.rows[r][c] = v;
  }
  function applyFixes(rowsIdx) {
    let n = 0;
    for (const i of rowsIdx) tb.result.cells[i].forEach((res, c) => { if (res && res.fix && res.fix !== tb.rows[i][c]) { setCell(i, c, res.fix); n++; } });
    return n;
  }
  // giữ con trỏ trong ô đang gõ khi nhấn nút: rời ô là bảng vẽ lại, nút bị thay trước khi nhả chuột và lần bấm bị mất
  $('tb-tablewrap').addEventListener('mousedown', (e) => { if (e.target.closest('[data-fixrow]')) e.preventDefault(); });
  $('tb-tablewrap').addEventListener('click', (e) => {
    const b = e.target.closest('[data-fixrow]');
    if (!b) return;
    if (document.activeElement.matches('td[data-r]')) document.activeElement.blur();
    busy(null, async () => { await checked(); if (tb.result && edit(() => applyFixes([+b.dataset.fixrow]))) await validate(); });
  });
  $('tb-fixall').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    await checked();
    if (!tb.result) return;
    const n = edit(() => applyFixes(tb.rows.keys()));
    if (!n) return toast('Không còn gợi ý sửa tự động nào', 'info');
    await validate();
    toast(`Đã sửa ${fmtN(n)} ô theo gợi ý. Xem bảng "Đã thay đổi" để đối chiếu.`);
  }));
  $('tb-fill').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const f = V.fillFromCccd(tb.headers, tb.rows, tb.types);
    if (!f) return toast('Bảng chưa có cột CCCD: chọn loại "CCCD / số định danh" cho cột đó', 'info');
    if (!f.gender && !f.year) return toast('Không có ô nào điền được từ CCCD', 'info');
    snapshot();
    const ig = tb.types.indexOf('gender');
    if (ig >= 0) f.rows.forEach((row, i) => { if (row[ig] !== tb.rows[i][ig]) setCell(i, ig, row[ig]); });
    if (f.headers.length > tb.headers.length) {
      tb.headers = f.headers; tb.types = f.types;
      tb.rows.forEach((row, i) => row.push(f.rows[i][f.rows[i].length - 1]));
    }
    await validate();
    toast([f.gender && `Đã điền ${fmtN(f.gender)} ô giới tính`, f.year && `thêm cột "Năm sinh (theo CCCD)" (${fmtN(f.year)} dòng)`].filter(Boolean).join(', '));
  }));
  $('tb-convert').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const cols = tb.types.map((t, c) => (t === 'address' ? c : -1)).filter(c => c >= 0);
    if (!cols.length) return toast('Chưa có cột nào chọn loại "Địa chỉ"', 'info');
    let need = 0;
    const n = edit(() => tb.rows.forEach((row, i) => cols.forEach(c => {
      if (!String(row[c] || '').trim()) return;
      const r = V.convertAddress(row[c], addrMap);
      if (r.notes.length) need++;
      if (r.text && r.text !== row[c]) setCell(i, c, r.text);
    })));
    if (!n) return toast('Không có địa chỉ nào cần đổi', 'info');
    await validate();
    toast(`Đã đổi ${fmtN(n)} địa chỉ sang 2 cấp${need ? `; ${fmtN(need)} địa chỉ cần tra lại tên xã mới${addrMap.length ? '' : ' (mở bảng chuyển đổi xã ở tab Văn bản để đổi luôn tên xã)'}` : ''}`);
  }));
  function renderStats() {
    const box = $('tb-statsbox');
    const st = V.tableStats(tb.rows, tb.types, new Date(), tb.headers);
    const pct = (n, of) => (of ? (n / of * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + '%' : '');
    const bars = (title, items, of) => { const max = Math.max(1, ...items.map(x => x[1])); return `<div class="vb-kpi"><h3 class="text-sm font-bold">${title}</h3><table class="vb-table vb-bars mt-1"><tbody>${items.map(([l, n]) => `<tr><td>${esc(l)}</td><td class="num">${fmtN(n)}</td><td class="num text-xs">${pct(n, of)}</td><td class="w-2/5"><span class="vb-bar" style="width:${(n / max * 100).toFixed(1)}%"></span></td></tr>`).join('')}</tbody></table></div>`; };
    const withAge = st.total - st.noAge;
    box.innerHTML = `<div class="grid lg:grid-cols-3 gap-3">${bars('Giới tính', Object.entries(st.gender).filter(([k, n]) => k !== 'Không rõ' || n), st.total)}
      ${bars('Nhóm tuổi (đến hôm nay)', st.ages.filter(a => a.count).map(a => [a.label, a.count]).concat(st.noAge ? [['Không rõ', st.noAge]] : []), st.total)}
      ${st.birthPlaces.length ? bars('Nơi đăng ký khai sinh (theo 3 số đầu CCCD)', st.birthPlaces.slice(0, 10).map(p => [p.old + (p.now.endsWith(p.old) ? '' : ' → ' + p.now), p.count]), st.birthPlaces.reduce((a, p) => a + p.count, 0)) : '<div class="vb-kpi text-sm">Chưa có cột CCCD để thống kê nơi khai sinh.</div>'}</div>
      <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">${fmtN(st.total)} dòng. ${st.fromCccd ? `${fmtN(st.fromCccd)} người không có ngày sinh hợp lệ được tính tuổi theo năm sinh trên CCCD (sai lệch tối đa 1 tuổi). ` : ''}${st.yearOnly ? `${fmtN(st.yearOnly)} người chỉ có năm sinh được tính tuổi theo năm (sai lệch tối đa 1 tuổi). ` : ''}${withAge ? '' : 'Chưa có cột ngày sinh hoặc CCCD để tính tuổi.'}</p>`;
    box.classList.remove('hidden');
  }
  $('tb-stats').addEventListener('click', () => {
    if (!$('tb-statsbox').classList.contains('hidden')) return $('tb-statsbox').classList.add('hidden');
    if (!['cccd', 'date', 'gender'].some(t => tb.types.includes(t))) return toast('Cần ít nhất một cột CCCD, ngày sinh hoặc giới tính', 'info');
    renderStats();
  });

  // quét QR trên CCCD gắn chip: thêm một dòng vào bảng
  const QR_TYPES = ['cccd', 'skip', 'name', 'date', 'gender', 'address', 'date'];
  function addQrRow(raw) {
    const out = $('qr-status');
    const p = V.parseCccdQr(raw);
    if (!p) { out.innerHTML = '<span class="vb-err">Không phải mã QR của CCCD (cần 12 số định danh rồi các trường cách nhau dấu |)</span>'; return false; }
    if (!tb.headers.length || (!tb.rows.length && tb.source === 'text' && !$('tb-input').value.trim())) {
      $('tb-header').checked = true;
      loadTable([V.QR_HEADERS], 'text');
      tb.types = [...QR_TYPES];
    }
    const ic = tb.types.indexOf('cccd');
    const dup = ic >= 0 ? tb.rows.findIndex(r => V.digitsOnly(r[ic] || '') === p[0]) : -1;
    if (dup >= 0) { out.innerHTML = `<span class="vb-warn">Số ${esc(p[0])} đã có ở dòng ${dup + 1}, không thêm lại</span>`; return false; }
    const used = new Set();
    const row = tb.headers.map((h, c) => {
      const fh = V.fold(h);
      let k = V.QR_HEADERS.findIndex(q => V.fold(q) === fh);
      if (k < 0) k = /cmnd|cmt/.test(fh) ? 1 : /ngay cap/.test(fh) ? 6 : ({ cccd: 0, name: 2, date: 3, gender: 4, address: 5 })[tb.types[c]] ?? -1;
      if (k < 0 || used.has(k)) return '';
      used.add(k);
      return p[k];
    });
    if (!used.has(0) && !used.has(2)) { out.innerHTML = '<span class="vb-err">Bảng đang mở không có cột CCCD hay họ tên để điền: xóa ô dán bảng rồi quét để lập bảng mới</span>'; return false; }
    pushUndo({ pop: true, text: $('tb-input').value }); // chỉ thêm 1 dòng: không chụp cả bảng
    tb.rows.push(row);
    if (tb.source === 'text') $('tb-input').value = V.rowsToText($('tb-header').checked ? [tb.headers, ...tb.rows] : tb.rows);
    showSrc();
    out.innerHTML = `<span class="vb-ok">Đã thêm dòng ${tb.rows.length}: ${esc(p[2] || p[0])}</span>`;
    validate();
    return true;
  }
  $('qr-input').addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (e.target.value.trim()) addQrRow(e.target.value); e.target.value = ''; });
  let cam = null, camStarting = false; // camStarting: a second tap while the camera opens would start a second stream that Stop cannot reach
  function stopCam() { if (cam) { clearInterval(cam.timer); cam.stream.getTracks().forEach(t => t.stop()); cam = null; $('qr-video').srcObject = null; } $('qr-camwrap').classList.add('hidden'); }
  if ('BarcodeDetector' in window) $('qr-cam').classList.remove('hidden'); // Chrome Android, Safari 17+; Chrome máy tính Windows chưa có
  $('qr-cam').addEventListener('click', () => { if (cam || camStarting) return; camStarting = true; busy(null, startCam).finally(() => { camStarting = false; }); });
  async function startCam() {
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
    catch (err) { throw new Error(err.name === 'NotAllowedError' ? 'Chưa cho phép dùng camera: bấm biểu tượng ổ khóa cạnh địa chỉ trang để cho phép' : `Không mở được camera: ${err.message}`); }
    const video = $('qr-video');
    let det;
    try { det = new window.BarcodeDetector({ formats: ['qr_code'] }); video.srcObject = stream; await video.play(); }
    catch (err) { stream.getTracks().forEach(t => t.stop()); video.srcObject = null; throw new Error(`Không mở được camera: ${err.message}`); } // không để camera bật mà không có nút Dừng
    $('qr-camwrap').classList.remove('hidden');
    let last = '', lastAt = 0, running = false;
    cam = { stream, timer: setInterval(async () => {
      if ($('panel-bang').hidden || document.hidden) return stopCam(); // rời tab hoặc ẩn trang: tắt camera, không thêm dòng ngầm
      if (running || video.readyState < 2) return;
      running = true;
      try { const codes = await det.detect(video); const v = codes[0] && codes[0].rawValue; if (v && (v !== last || Date.now() - lastAt > 4000)) { last = v; lastAt = Date.now(); if (addQrRow(v) && navigator.vibrate) navigator.vibrate(80); } }
      catch (_) {} finally { running = false; }
    }, 300) };
  }
  $('qr-stop').addEventListener('click', stopCam);

  function diffHtml(a, b) { return V.diffWords(a, b).map(p => (p.op === 'eq' ? esc(p.text) : `<${p.op}>${esc(p.text)}</${p.op}>`)).join(''); }
  function renderChanges() {
    const box = $('tb-changes');
    if (!tb.original.size) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const items = [...tb.original].slice(0, 300).map(([k, old]) => { const [r, c] = k.split(':').map(Number); return `<tr><td class="num">${r + 1}</td><td>${esc(tb.headers[c])}</td><td>${diffHtml(old, tb.rows[r][c])}</td></tr>`; }).join('');
    box.classList.remove('hidden');
    box.innerHTML = `<details class="vb-details" open><summary>Đã thay đổi ${fmtN(tb.original.size)} ô (đỏ gạch: giá trị cũ, xanh: giá trị mới)</summary>
      <div class="vb-tablewrap max-h-[16rem] mt-2 vb-diff p-0"><table class="vb-table"><thead><tr><th>Dòng</th><th>Cột</th><th>Trước → sau</th></tr></thead><tbody>${items}</tbody></table></div></details>`;
  }
  const STATUS_TEXT = { ok: 'Hợp lệ', warn: 'Cần xem', err: 'Lỗi' };
  function exportRows() {
    const r = tb.result;
    const head = [...tb.headers, 'Kết quả kiểm tra', 'Ghi chú'];
    const rows = tb.rows.map((row, i) => [...row, STATUS_TEXT[r.rowStatus[i]], r.rowIssues[i].join('; ')]);
    const marks = [[], ...tb.rows.map((row, i) => [...r.cells[i].map(res => (res && res.status !== 'ok' ? res.status : '')), r.rowStatus[i] === 'ok' ? '' : r.rowStatus[i]])];
    return { head, rows, marks };
  }
  const baseName = () => (tb.fileName ? tb.fileName.replace(/\.[^.]+$/, '') + '-da-kiem-tra' : 'kiem-tra-du-lieu');
  $('tb-xlsx').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    await checked(); // vừa sửa ô đã bấm: chờ kết quả mới
    if (!tb.result) return;
    const { head, rows, marks } = exportRows();
    download(`${baseName()}-${localDate()}.xlsx`, new Blob([V.writeXlsx([head, ...rows], marks, 'Kiem tra')], { type: XLSX_TYPE }));
  }));
  $('tb-csv').addEventListener('click', (e) => busy(e.currentTarget, async () => { await checked(); if (!tb.result) return; const { head, rows } = exportRows(); saveCsv(baseName(), head, rows); }));
  $('tb-mask').addEventListener('click', () => {
    if (!tb.rows.length) return;
    const { rows, asName: named } = V.maskTable(tb.headers, tb.rows, tb.types, tb.picked);
    download(`du-lieu-an-danh-${localDate()}.xlsx`, new Blob([V.writeXlsx([tb.headers, ...rows], [], 'An danh')], { type: XLSX_TYPE }));
    const open = tb.headers.filter((h, c) => tb.types[c] === 'skip' && !named.includes(c)), asName = named.map(c => tb.headers[c]);
    toast('Đã xuất bản ẩn danh.' + (open.length ? ` Cột chưa chọn loại chỉ che số giấy tờ, SĐT, email, hãy xem lại: ${open.slice(0, 5).join(', ')}${open.length > 5 ? '…' : ''}.` : ' CCCD, SĐT, email, MST, họ tên, ngày sinh, địa chỉ đã được che bớt.')
      + (asName.length ? ` Cột có chữ, đã che như họ tên: ${asName.slice(0, 5).join(', ')}${asName.length > 5 ? '…' : ''}. Muốn giữ chữ thì chọn loại khác cho cột rồi chọn lại "Bỏ qua".` : ''), open.length || asName.length ? 'info' : undefined);
  });

  // kiểm tra nhanh 1 giá trị
  function checkOne() {
    const v = $('one-input').value, t = $('one-type').value;
    const out = $('one-result');
    if (!v.trim()) { out.innerHTML = ''; return; }
    const res = V.validateByType(v, t);
    let extra = '';
    const c = (res.kind === 'cccd' || res.kind === 'bhxh' || res.kind === 'mst') && V.decodeCCCD(v);
    if (c && c.place) extra = `<br />Tỉnh cũ: ${esc(c.place.oldName)} (mã ${c.prov}) → nay: ${esc(c.place.newName)}. Thế kỷ ${c.century}, số thứ tự ${c.serial}.`;
    if (res.fix) extra += `<br />Gợi ý: <b>${esc(res.fix)}</b>`;
    out.innerHTML = note(res.status, `<b>${esc(res.type)}</b>: ${esc(res.msg)}${extra}`);
  }
  $('one-input').addEventListener('input', checkOne);
  $('one-type').addEventListener('change', checkOne);

  /* =======================================================================
     2. TRÙNG LẶP
     ======================================================================= */
  const ddMode = () => document.querySelector('input[name="dd-mode"]:checked').value;
  const dd = { headers: [], out: null };
  function ddUi() {
    const cmp = ddMode() === 'compare';
    $('dd-op').classList.toggle('hidden', !cmp);
    $('dd-b-wrap').classList.toggle('hidden', !cmp);
    $('dd-lists').classList.toggle('lg:grid-cols-2', cmp);
    $('dd-a-label').textContent = cmp ? 'A' : '(mỗi dòng một mục)';
    const tbl = $('dd-table').checked;
    $('dd-keysbox').classList.toggle('hidden', !tbl);
    if (tbl) {
      const head = V.parseDelimited($('dd-a').value)[0] || [];
      if (head.join('\u0001') !== dd.headers.join('\u0001')) {
        dd.headers = head;
        $('dd-keys').innerHTML = head.length ? head.map((h, i) => `<label class="vb-seg"><input type="checkbox" data-key="${i}" checked /> <span>${esc(h || 'Cột ' + (i + 1))}</span></label>`).join('')
          : '<span class="text-xs">Dán bảng (có dòng tiêu đề) vào danh sách A trước.</span>';
      }
    }
    const f = +$('dd-fuzzy').value;
    $('dd-fuzzy-val').textContent = f <= 69 ? 'Tắt' : `giống ≥ ${f}%`;
  }
  document.querySelectorAll('input[name="dd-mode"]').forEach(r => r.addEventListener('change', ddUi));
  ['dd-table', 'dd-fuzzy'].forEach(id => $(id).addEventListener('input', ddUi));
  $('dd-a').addEventListener('input', () => { if ($('dd-table').checked) ddUi(); });
  function ddItems(text, list) {
    if ($('dd-table').checked) {
      const at = [], rows = V.parseDelimited(text, null, at);
      return rows.slice(1).map((r, i) => ({ cells: r, text: V.rowsToText([r]), line: at[i + 1], list }));
    }
    return lines(text).map((t, i) => ({ cells: [t], text: t, line: i + 1, list })).filter(x => !$('dd-skip').checked || x.text.trim() !== '');
  }
  $('dd-run').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const cmp = ddMode() === 'compare', tbl = $('dd-table').checked;
    const itemsA = ddItems($('dd-a').value, 'A'), itemsB = cmp ? ddItems($('dd-b').value, 'B') : [], items = [...itemsA, ...itemsB];
    if (!items.length) return toast('Chưa có dữ liệu', 'info');
    const o = { caseIns: $('dd-case').checked, accents: $('dd-accents').checked, trim: $('dd-trim').checked, punct: $('dd-punct').checked, phone: $('dd-phone').checked };
    const keyCols = tbl ? [...document.querySelectorAll('#dd-keys [data-key]:checked')].map(x => +x.dataset.key) : [0];
    if (!keyCols.length) return toast('Chọn ít nhất một cột để so', 'info');
    let head = tbl ? V.parseDelimited($('dd-a').value)[0] || [] : null;
    if (tbl && itemsA.length && itemsB.length) { // xếp cột của B theo tên cột của A, cột chỉ có ở B thêm vào cuối
      const al = V.alignColumns(head, itemsA.map(it => it.cells), V.parseDelimited($('dd-b').value)[0], itemsB.map(it => it.cells)), at = al.at;
      const miss = keyCols.filter(c => at[c] < 0).map(c => head[c] || `Cột ${c + 1}`);
      if (miss.length) return toast(`Danh sách B không có cột "${miss.join('", "')}": bỏ chọn cột đó, hoặc sửa tiêu đề cho giống danh sách A`, 'error');
      head = al.head;
      itemsB.forEach((it, i) => { it.cells = al.rowsB[i]; it.text = V.rowsToText([it.cells]); });
    }
    const keys = items.map(it => keyCols.map(c => V.matchKey(it.cells[c] || '', o)).join(' | '));
    const f = +$('dd-fuzzy').value;
    let groups;
    if (f > 69) groups = await compute('fuzzyGroups', [keys, f / 100], items.length > 300 ? BIG : 0); // so từng cặp: 1.500 dòng là hơn 1 triệu lần so
    else groups = V.dedupe(keys, k => k);
    groups.sort((a, b) => a[0] - b[0]);
    let pick;
    if (!cmp) {
      const keep = $('dd-keep').value;
      pick = keep === 'first' ? groups.map(g => g[0]) : keep === 'last' ? groups.map(g => g[g.length - 1])
        : keep === 'dups' ? groups.filter(g => g.length > 1).flat() : groups.filter(g => g.length === 1).flat();
    } else {
      const op = $('dd-op').value;
      pick = groups.filter(g => {
        const hasA = g.some(i => items[i].list === 'A'), hasB = g.some(i => items[i].list === 'B');
        return op === 'and' ? hasA && hasB : op === 'a-b' ? hasA && !hasB : op === 'b-a' ? hasB && !hasA : true;
      }).map(g => g.find(i => items[i].list === (op === 'b-a' ? 'B' : 'A')) ?? g[0]);
    }
    pick.sort((a, b) => a - b);
    let outItems = pick.map(i => items[i]);
    if ($('dd-sort').checked) outItems = [...outItems].sort((a, b) => V.compareVi(a.cells[keyCols[0]] || '', b.cells[keyCols[0]] || ''));
    dd.out = { head, items: outItems };
    $('dd-out').value = (head ? [V.rowsToText([head])] : []).concat(outItems.map(x => x.text)).join('\n');
    const dupGroups = groups.filter(g => g.length > 1);
    const kpi = (v, l) => `<div class="vb-kpi"><b>${fmtN(v)}</b><span>${l}</span></div>`;
    $('dd-kpi').innerHTML = kpi(items.length, 'mục đầu vào') + kpi(dupGroups.length, 'nhóm bị trùng') + kpi(dupGroups.reduce((s, g) => s + g.length - 1, 0), 'mục lặp lại') + kpi(outItems.length, 'mục kết quả');
    $('dd-groups').innerHTML = dupGroups.length ? `<table class="vb-table"><thead><tr><th>Nhóm</th><th>Số lần</th><th>Các mục (dòng)</th></tr></thead><tbody>${dupGroups.slice(0, 300).map((g, n) => `<tr><td class="num">${n + 1}</td><td class="num">${g.length}</td><td>${g.map(i => `${cmp ? `<b>${items[i].list}</b>:` : ''}${items[i].line} ${esc(items[i].text)}`).join('<br />')}</td></tr>`).join('')}</tbody></table>${dupGroups.length > 300 ? `<p class="p-2 text-xs">Hiện 300/${fmtN(dupGroups.length)} nhóm.</p>` : ''}`
      : '<p class="p-4 text-sm vb-ok">Không có mục nào trùng.</p>';
    $('dd-resultbox').classList.remove('hidden');
  }));
  $('dd-csv').addEventListener('click', () => {
    if (!dd.out) return toast('Chưa có kết quả', 'info');
    if (dd.out.head) return saveCsv('loc-trung', dd.out.head, dd.out.items.map(x => x.cells));
    saveCsv('loc-trung', ['Giá trị', 'Dòng gốc'], dd.out.items.map(x => [x.text, x.line]));
  });

  // đối chiếu 2 bảng theo cột khóa
  const cp = { a: null, b: null, res: null, sig: null, text: '' };
  function tableOf(text) {
    const rows = V.parseDelimited(text).filter(r => r.some(x => String(x).trim()));
    if (!rows.length) return null;
    const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const all = rows.map(r => r.concat(Array(w - r.length).fill('')));
    return { headers: all[0].map((h, i) => String(h).trim() || `Cột ${i + 1}`), rows: all.slice(1) };
  }
  const findCol = (t, name) => t.headers.findIndex(h => V.fold(h) === V.fold(name));
  function cpKeys() {
    cp.a = tableOf($('cp-a').value); cp.b = tableOf($('cp-b').value);
    const text = JSON.stringify([$('cp-a').value, $('cp-b').value]);
    if (text !== cp.text) { cp.text = text; cp.res = null; $('cp-resultbox').classList.add('hidden'); } // kết quả cũ chỉ vào các dòng của bảng cũ
    const shared = cp.a && cp.b ? cp.a.headers.filter(h => findCol(cp.b, h) >= 0) : [];
    const sig = shared.join('\u0001') + (cp.a && cp.b ? '' : '\u0002');
    if (sig === cp.sig) return;
    cp.sig = sig;
    const pick = shared.filter(h => V.guessColType(h) === 'cccd');
    const def = new Set(pick.length ? pick.slice(0, 1) : shared.slice(0, 1));
    $('cp-keys').innerHTML = shared.length ? shared.map(h => `<label class="vb-seg"><input type="checkbox" data-cpkey="${esc(h)}"${def.has(h) ? ' checked' : ''} /> <span>${esc(h)}</span></label>`).join('')
      : `<span class="text-xs">${cp.a && cp.b ? 'Hai bảng chưa có cột nào cùng tên.' : 'Dán hai bảng để chọn.'}</span>`;
  }
  let cpTimer = 0;
  ['cp-a', 'cp-b'].forEach(id => {
    $(id).addEventListener('input', () => { clearTimeout(cpTimer); cpTimer = setTimeout(cpKeys, 300); });
    $(id + '-file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) busy(null, async () => { $(id).value = V.rowsToText(await readRows(f)); cpKeys(); toast(`Đã mở ${f.name}`); }); });
  });
  const CP_STATUS = { noKey: 'Trống cột khóa, không so được', changed: 'Khác giá trị', same: 'Giống nhau', onlyA: 'Chỉ có ở A', onlyB: 'Chỉ có ở B' };
  function cpItems() {
    const { res } = cp;
    return [...res.both.map(x => ({ kind: x.diffs.length ? 'changed' : 'same', ...x })), ...res.onlyA.map(a => ({ kind: 'onlyA', a })), ...res.onlyB.map(b => ({ kind: 'onlyB', b })),
      ...res.noKeyA.map(a => ({ kind: 'noKey', a })), ...res.noKeyB.map(b => ({ kind: 'noKey', b }))];
  }
  const bRowAsA = (j) => cp.res.bCol.map(y => (y >= 0 ? cp.b.rows[j][y] : ''));
  function cpRender() {
    const f = $('cp-filter').value;
    const items = cpItems().filter(x => f === 'all' || (f === 'diff' ? x.kind !== 'same' : x.kind === f));
    const view = items.slice(0, MAX_VIEW);
    const cell = (x, c) => {
      if (x.a == null) { const y = cp.res.bCol[c]; return esc(y >= 0 ? cp.b.rows[x.b][y] : ''); }
      const d = x.diffs && x.diffs.find(z => z.x === c);
      return d ? diffHtml(d.from, d.to) : esc(cp.a.rows[x.a][c]);
    };
    $('cp-table').innerHTML = view.length ? `<table class="vb-table vb-diff"><thead><tr><th>Trạng thái</th><th>Dòng A</th><th>Dòng B</th>${cp.a.headers.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${view.map(x => `<tr>
      <td class="${x.kind === 'onlyA' ? 'is-err' : x.kind === 'same' ? '' : 'is-warn'}">${CP_STATUS[x.kind]}</td><td class="num">${x.a == null ? '' : x.a + 2}</td><td class="num">${x.b == null ? '' : x.b + 2}</td>
      ${cp.a.headers.map((_, c) => `<td${x.diffs && x.diffs.some(z => z.x === c) ? ' class="is-warn"' : ''}>${cell(x, c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      : '<p class="p-4 text-sm">Không có dòng nào khớp bộ lọc.</p>';
    const extraB = cp.b.headers.filter((_, y) => !cp.res.bCol.includes(y));
    $('cp-note').textContent = [items.length > view.length ? `Đang hiện ${fmtN(view.length)}/${fmtN(items.length)} dòng; tệp .xlsx có đủ.` : '',
      cp.res.dupA ? `Bảng A có ${fmtN(cp.res.dupA)} dòng trùng khóa.` : '', cp.res.dupB ? `Bảng B có ${fmtN(cp.res.dupB)} dòng trùng khóa (chỉ so dòng đầu tiên).` : '',
      ...[['A', cp.res.noKeyA], ['B', cp.res.noKeyB]].map(([t, r]) => (r.length ? `Bảng ${t} có ${fmtN(r.length)} dòng trống cột khóa, không so được.` : '')),
      extraB.length ? `Cột chỉ có ở B, không so: ${extraB.join(', ')}.` : '', 'Số dòng tính cả dòng tiêu đề, không đếm dòng trống.'].filter(Boolean).join(' ');
  }
  $('cp-run').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    cpKeys();
    if (!cp.a || !cp.b) return toast('Dán đủ hai bảng (có dòng tiêu đề)', 'info');
    const names = [...document.querySelectorAll('#cp-keys [data-cpkey]:checked')].map(x => x.dataset.cpkey);
    if (!names.length) return toast('Chọn ít nhất một cột khóa', 'info');
    await new Promise(r => setTimeout(r));
    cp.res = V.compareTables(cp.a, cp.b, names.map(n => findCol(cp.a, n)), names.map(n => findCol(cp.b, n)));
    const changed = cp.res.both.filter(x => x.diffs.length).length;
    const kpi = (v, l, cls = '') => `<div class="vb-kpi"><b class="${cls}">${fmtN(v)}</b><span>${l}</span></div>`;
    $('cp-kpi').innerHTML = kpi(cp.res.both.length - changed, 'giống nhau', 'vb-ok') + kpi(changed, 'khác giá trị', 'vb-warn') + kpi(cp.res.onlyA.length, 'chỉ có ở A', 'vb-err') + kpi(cp.res.onlyB.length, 'chỉ có ở B', 'vb-warn');
    $('cp-resultbox').classList.remove('hidden');
    cpRender();
  }));
  $('cp-filter').addEventListener('change', () => cp.res && cpRender());
  $('cp-xlsx').addEventListener('click', () => {
    if (!cp.res) return toast('Bấm "Đối chiếu" trước', 'info');
    const head = ['Trạng thái', ...cp.a.headers, 'Ghi chú'];
    const rows = [head], marks = [[]];
    for (const x of cpItems()) {
      let vals, note = '';
      const m = cp.a.headers.map(() => '');
      if (x.a == null) vals = bRowAsA(x.b);
      else {
        vals = [...cp.a.rows[x.a]];
        if (x.diffs) x.diffs.forEach(d => { vals[d.x] = d.to; m[d.x] = 'warn'; });
        if (x.diffs && x.diffs.length) note = x.diffs.map(d => `${d.col}: ${d.from || '(trống)'} → ${d.to || '(trống)'}`).join('; ');
      }
      rows.push([CP_STATUS[x.kind], ...vals, note]);
      marks.push([x.kind === 'onlyA' ? 'err' : x.kind === 'same' ? '' : 'warn', ...m, '']);
    }
    download(`doi-chieu-2-bang-${localDate()}.xlsx`, new Blob([V.writeXlsx(rows, marks, 'Doi chieu')], { type: XLSX_TYPE }));
  });

  /* =======================================================================
     3. NGÀY THÁNG
     ======================================================================= */
  const dt = { rows: [] };
  $('dt-run').addEventListener('click', () => {
    const amb = $('dt-amb').value, pivot = Math.min(99, Math.max(0, +$('dt-pivot').value || 0)), fmt = $('dt-fmt').value, onErr = $('dt-onerr').value;
    // dòng trống giữ chỗ: cột kết quả dán lại Excel phải khớp từng dòng
    dt.rows = lines($('dt-input').value.trimEnd()).map((raw, i) => {
      if (!raw.trim()) return { i: i + 1, blank: true, raw: '', out: '', err: '' };
      const d = V.parseVNDate(raw, amb, pivot);
      return { i: i + 1, raw, ok: d.ok, kind: d.kind, out: d.ok ? V.formatVNDate(d.y, d.m, d.d, fmt) : onErr === 'mark' ? `[LỖI] ${raw.trim()}` : onErr === 'keep' ? raw.trim() : '', err: d.err };
    });
    const dates = dt.rows.filter(r => !r.blank);
    if (!dates.length) { dt.rows = []; return toast('Chưa có ngày nào', 'info'); }
    const bad = dates.filter(r => !r.ok).length;
    $('dt-kpi').innerHTML = `<span class="vb-ok font-semibold">${fmtN(dates.length - bad)} đọc được</span> · <span class="vb-err font-semibold">${fmtN(bad)} không đọc được</span>`;
    $('dt-out').value = dt.rows.map(r => r.out).join('\n');
    renderDates();
    $('dt-resultbox').classList.remove('hidden');
  });
  function renderDates() {
    const f = $('dt-filter').value;
    const view = dt.rows.filter(r => !r.blank).filter(r => f === 'all' || (f === 'ok') === r.ok).slice(0, MAX_VIEW);
    $('dt-table').innerHTML = `<table class="vb-table"><thead><tr><th>#</th><th>Giá trị gốc</th><th>Nhận dạng</th><th>Kết quả</th></tr></thead><tbody>${view.map(r => `<tr><td class="num">${r.i}</td><td>${esc(r.raw)}</td><td class="text-xs">${esc(r.kind)}</td><td class="${r.ok ? '' : 'is-err'}">${r.ok ? esc(r.out) : esc(r.err)}</td></tr>`).join('')}</tbody></table>`;
  }
  $('dt-filter').addEventListener('change', renderDates);
  $('dt-csv').addEventListener('click', () => (dt.rows.length ? saveCsv('chuan-hoa-ngay', ['Giá trị gốc', 'Kết quả', 'Ghi chú'], dt.rows.map(r => [r.raw, r.out, r.ok ? r.kind : r.err])) : toast('Chưa có kết quả', 'info')));

  /* =======================================================================
     4. VĂN BẢN & VIẾT HOA
     ======================================================================= */
  const clean = (s) => V.stripInvisible(s).normalize('NFC').replace(/\s+/g, ' ').trim();
  const LEGACY_NAME = { tcvn3: 'TCVN3', vni: 'VNI', unicode: 'Unicode (giữ nguyên)' };
  function transform() {
    const mode = $('tx-mode').value;
    const input = lines($('tx-input').value);
    const notes = [];
    let out, stat = '';
    const each = (fn) => input.map((l, i) => (l.trim() ? fn(l, i) : ''));
    switch (mode) {
      case 'name': out = each(l => V.titleCaseVN(clean(l))); break;
      case 'address': out = each((l, i) => { const a = V.normalizeAddress(clean(l), $('tx-abbr').checked, true); V.checkAddress(a).forEach(w => notes.push([i + 1, w])); return a; }); break;
      case 'convert': out = each((l, i) => {
        const r = V.convertAddress(clean(l), addrMap);
        r.notes.forEach(w => notes.push([i + 1, w]));
        if (!r.notes.length) V.checkAddress(r.text, communes).filter(w => w.startsWith('Không thấy')).forEach(w => notes.push([i + 1, w])); // tên xã cũ chưa đổi: khỏi soát danh mục mới
        return r.text;
      }); break;
      case 'org': out = each((l, i) => { if (V.orgDoubt(clean(l))) notes.push([i + 1, 'Dòng gõ IN HOA có từ ngoài danh mục: xem lại chữ hoa của tên riêng']); return V.orgCase(clean(l)); }); break;
      case 'citation': out = each((l, i) => { const c = V.normalizeCitation(l); c.notes.forEach(w => notes.push([i + 1, w])); return c.text; }); break;
      case 'sentence': out = each(l => V.sentenceCase(clean(l))); break;
      case 'split': out = each(l => { const n = V.splitName(V.titleCaseVN(clean(l)), $('tx-compound').checked); return [n.ho, n.dem, n.ten].join('\t'); }); out.unshift('Họ\tĐệm\tTên'); break;
      case 'join': out = each(l => V.titleCaseVN(V.joinName(...l.split(/\t|;|\|/).concat('', '', '').slice(0, 3)))); break;
      case 'sortname': out = input.filter(l => l.trim()).map(clean).sort(V.compareVNName); break;
      case 'sortplain': out = input.filter(l => l.trim()).map(clean).sort(V.compareVi); break;
      case 'legacy': {
        const kinds = {};
        const fixed = V.fixLegacyLines(input, $('tx-legacy').value); // cả danh sách một lần: dòng không rõ bảng mã đi theo các dòng rõ
        out = each((l, i) => { const r = fixed[i]; kinds[r.kind] = (kinds[r.kind] || 0) + 1; if (r.maybe) notes.push([i + 1, `Có thể là "${r.maybe}" gõ bằng font VNI. Nếu đúng, chọn VNI ở ô bảng mã`]); return r.text; });
        stat = 'Nhận ra: ' + Object.entries(kinds).map(([k, n]) => `${LEGACY_NAME[k]} ${n} dòng`).join(', ');
        break;
      }
      case 'upper': out = each(l => V.upperVi(clean(l))); break;
      case 'lower': out = each(l => V.lowerVi(clean(l))); break;
      case 'noaccent': out = each(l => V.removeAccents(clean(l))); break;
      case 'slug': out = each(l => V.slugId(clean(l))); break;
      default: out = input;
    }
    $('tx-output').value = out.join('\n');
    const changed = ['split', 'sortname', 'sortplain'].includes(mode) ? [] : input.map((l, i) => [i, l, out[i]]).filter(([, a, b]) => a.trim() && a !== b);
    $('tx-stat').textContent = stat || (input.some(l => l.trim()) ? `${fmtN(input.filter(l => l.trim()).length)} dòng, ${fmtN(changed.length)} dòng thay đổi` : '');
    $('tx-notes').classList.toggle('hidden', !notes.length);
    $('tx-notes').innerHTML = notes.length ? note('warn', `<b>${notes.length} lưu ý</b><ul class="mt-1 space-y-0.5">${notes.slice(0, 200).map(([n, w]) => `<li>Dòng ${n}: ${esc(w)}</li>`).join('')}</ul>`) : '';
    $('tx-diffbox').classList.toggle('hidden', !changed.length);
    $('tx-diff').innerHTML = changed.slice(0, 300).map(([i, a, b]) => `<div><span class="opacity-60">${i + 1}.</span> ${diffHtml(a, b)}</div>`).join('');
  }
  let txTimer = 0;
  const txAuto = () => { clearTimeout(txTimer); txTimer = setTimeout(() => { if ($('tx-input').value.length < 500000) transform(); }, 350); };
  $('tx-run').addEventListener('click', transform);
  $('tx-input').addEventListener('input', txAuto);
  ['tx-abbr', 'tx-compound', 'tx-legacy'].forEach(id => $(id).addEventListener('change', transform));
  $('tx-mode').addEventListener('change', () => {
    const m = $('tx-mode').value;
    $('tx-legacy-wrap').classList.toggle('hidden', m !== 'legacy');
    $('tx-map-wrap').classList.toggle('hidden', m !== 'convert');
    $('tx-abbr').closest('label').classList.toggle('hidden', m !== 'address');
    $('tx-compound').closest('label').classList.toggle('hidden', m !== 'split' && m !== 'sortname');
    transform();
  });
  function setAddrMap(list, save) {
    addrMap = list;
    $('tx-map-status').textContent = list.length ? `Đã có bảng chuyển đổi: ${fmtN(list.length)} xã cũ (lưu trên máy này)` : 'Chưa có bảng chuyển đổi: chỉ bỏ huyện, đổi tỉnh.';
    if (save && !store.set('addrmap', JSON.stringify(list))) toast('Không lưu được bảng chuyển đổi trên máy, chỉ dùng được trong lần mở này', 'info');
  }
  $('tx-map-file').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) busy(null, async () => { const list = V.parseAddressMap(await readRows(f)); if (!list.length) throw new Error('Không đọc được dòng nào có cả xã cũ và xã mới'); setAddrMap(list, true); transform(); toast(`Đã nạp ${fmtN(list.length)} dòng chuyển đổi`); });
  });
  try { const saved = JSON.parse(store.get('addrmap') || '[]'); if (Array.isArray(saved) && saved.length) setAddrMap(saved, false); } catch (_) {}
  $('tx-mode').dispatchEvent(new Event('change'));
  $('tx-apply').addEventListener('click', () => { if (!$('tx-output').value) return; $('tx-input').value = $('tx-output').value; transform(); toast('Đã đưa kết quả sang ô đầu vào'); });

  /* =======================================================================
     5. QUY TRÌNH 1 CHẠM
     ======================================================================= */
  const OPT_LABEL = { name: 'Họ tên', address: 'Địa chỉ', org: 'Cơ quan', upper: 'IN HOA', none: 'Không', exact: 'Giống hệt', fuzzy: 'Gần đúng (≥ 88%)', plain: 'Cả dòng' };
  $('pp-steps').innerHTML = V.PIPE_STEPS.map(s => `<div class="vb-kpi flex flex-wrap items-center gap-2 text-sm"><label class="inline-flex items-center gap-2 font-semibold"><input type="checkbox" class="vb-check" data-step="${s.id}" /> ${esc(s.label)}</label>
    ${s.option ? `<select class="vb-input w-auto ml-auto" data-step-opt="${s.id}" aria-label="${esc(s.label)}">${s.option.map(o => `<option value="${o}">${s.id === 'sort' && o === 'name' ? 'Theo tên người' : OPT_LABEL[o]}</option>`).join('')}</select>` : ''}</div>`).join('');
  $('pp-presets').innerHTML = Object.entries(V.PRESETS).map(([k, p]) => `<button type="button" class="vb-btn" data-preset="${k}">${esc(p.label)}</button>`).join('');
  $('pp-presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const steps = V.PRESETS[b.dataset.preset].steps;
    document.querySelectorAll('[data-step]').forEach(cb => {
      const v = steps[cb.dataset.step];
      cb.checked = !!v;
      const sel = document.querySelector(`[data-step-opt="${cb.dataset.step}"]`);
      if (sel && typeof v === 'string') sel.value = v;
    });
    toast(`Đã chọn bộ "${V.PRESETS[b.dataset.preset].label}"`, 'info');
  });
  $('pp-run').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const steps = {};
    document.querySelectorAll('[data-step]:checked').forEach(cb => { const sel = document.querySelector(`[data-step-opt="${cb.dataset.step}"]`); steps[cb.dataset.step] = sel ? sel.value : 1; });
    if (!Object.keys(steps).length) return toast('Tick ít nhất một bước hoặc chọn một bộ có sẵn', 'info');
    const input = lines($('pp-input').value);
    if (!input.some(l => l.trim())) return toast('Chưa có dữ liệu', 'info');
    const res = await compute('runPipeline', [input, steps], input.length);
    $('pp-output').value = res.lines.join('\n');
    $('pp-log').textContent = [...res.log, `Kết quả ${fmtN(res.lines.length)} dòng`].join(' · ');
    const sameOrder = !steps.dedup && !steps.sort;
    const raw = input.filter(l => (steps.clean ? clean(l) : l) !== ''); // runPipeline bỏ dòng trống sau bước làm sạch
    const changed = sameOrder ? raw.map((a, i) => [i, a, res.lines[i]]).filter(([, a, b]) => a !== b) : [];
    $('pp-diffbox').classList.toggle('hidden', !sameOrder || !changed.length);
    $('pp-diff').innerHTML = changed.slice(0, 300).map(([i, a, b]) => `<div><span class="opacity-60">${i + 1}.</span> ${diffHtml(a, b)}</div>`).join('');
  }));

  /* =======================================================================
     6. TIỀN & ÂM LỊCH
     ======================================================================= */
  const mn = { rows: [] };
  $('mn-run').addEventListener('click', () => {
    mn.rows = lines($('mn-input').value.trimEnd()).map(raw => { if (!raw.trim()) return { raw: '', blank: true }; const n = V.parseMoney(raw); return { raw, n, ok: n != null && Number.isFinite(n), note: V.moneyNote(raw) }; });
    const sums = mn.rows.filter(r => !r.blank); // dòng trống chỉ giữ chỗ trong cột kết quả
    if (!sums.length) { mn.rows = []; return toast('Chưa có số tiền nào', 'info'); }
    $('mn-table').innerHTML = `<table class="vb-table"><thead><tr><th>Gõ vào</th><th>Số tiền</th><th>Bằng chữ</th></tr></thead><tbody>${sums.slice(0, MAX_VIEW).map(r => `<tr><td>${esc(r.raw)}</td>${r.ok ? `<td class="whitespace-nowrap font-semibold">${V.formatVND(r.n)} đ${r.note ? `<br /><span class="vb-warn text-xs font-normal">${esc(r.note)}</span>` : ''}</td><td>${esc(V.moneyToWords(r.n))}</td>` : `<td colspan="2" class="is-err">${esc(r.note || 'Không đọc được số tiền')}</td>`}</tr>`).join('')}</tbody></table>`;
    $('mn-words').value = mn.rows.map(r => (r.ok ? V.moneyToWords(r.n) : '')).join('\n');
  });
  $('mn-csv').addEventListener('click', () => (mn.rows.length ? saveCsv('so-tien', ['Gõ vào', 'Số tiền (đồng)', 'Bằng chữ'], mn.rows.map(r => [r.raw, r.ok ? V.formatVND(r.n) : '', r.blank ? '' : r.ok ? V.moneyToWords(r.n) : r.note || 'Không đọc được'])) : toast('Chưa có kết quả', 'info')));
  const LUNAR_MONTH = (m) => (m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m));
  function lunarText(l) { return `Ngày ${l.day} tháng ${LUNAR_MONTH(l.month)}${l.leap ? ' (nhuận)' : ''} năm ${V.yearCanChi(l.year)} (${l.year})`; }
  function solarChanged() {
    const v = $('lu-solar').value;
    const out = $('lu-solar-out');
    if (!v) { out.innerHTML = ''; return; }
    const [y, m, d] = v.split('-').map(Number);
    if (y < 1900 || y > 2199) { out.innerHTML = note('err', 'Chỉ tính được năm 1900–2199'); return; }
    const l = V.solarToLunar(d, m, y);
    out.innerHTML = note('ok', `<b>${esc(lunarText(l))}</b><br />${V.VN_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ngày ${V.dayCanChi(l.jd)}, tháng ${V.monthCanChi(l.month, l.year)}`);
    $('lu-d').value = l.day; $('lu-m').value = l.month; $('lu-y').value = l.year; $('lu-leap').checked = l.leap;
    lunarChanged(true);
  }
  function lunarChanged(fromSolar) {
    const d = +$('lu-d').value, m = +$('lu-m').value, y = +$('lu-y').value;
    const out = $('lu-lunar-out');
    if (!d || !m || !y) { out.innerHTML = ''; return; }
    if (d > 30 || m > 12 || y < 1900 || y > 2199) { out.innerHTML = note('err', 'Ngày 1–30, tháng 1–12, năm 1900–2199'); return; }
    const s = V.lunarToSolar(d, m, y, $('lu-leap').checked);
    if (!s) { out.innerHTML = note('err', `Năm ${y} không có tháng ${m} nhuận`); return; }
    const back = V.solarToLunar(s.day, s.month, s.year);
    if (back.day !== d || back.month !== m) { out.innerHTML = note('err', `Tháng ${LUNAR_MONTH(m)} năm ${y} chỉ có 29 ngày`); return; }
    out.innerHTML = note('ok', `Dương lịch: <b>${V.VN_DAYS[new Date(Date.UTC(s.year, s.month - 1, s.day)).getUTCDay()]}, ${V.formatVNDate(s.year, s.month, s.day)}</b>`);
    if (!fromSolar) $('lu-solar').value = `${s.year}-${String(s.month).padStart(2, '0')}-${String(s.day).padStart(2, '0')}`;
  }
  $('lu-solar').addEventListener('input', solarChanged);
  ['lu-d', 'lu-m', 'lu-y', 'lu-leap'].forEach(id => $(id).addEventListener('input', () => lunarChanged(false)));
  $('lu-solar').value = localDate();
  solarChanged();

  // hạn giải quyết theo ngày làm việc
  const dl = { year: 0, edited: false };
  const dlYear = () => +($('dl-start').value || localDate()).slice(0, 4);
  const isoText = (x) => { const [y, m, d] = x.split('-').map(Number); return `${V.VN_DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${V.formatVNDate(y, m, d)}`; };
  function dlFill() {
    const y = dlYear();
    $('dl-hol').value = [y, y + 1].flatMap(V.holidaysOfYear).map(h => `${h.date}  ${h.name}`).join('\n');
    Object.assign(dl, { year: y, edited: false });
  }
  function dlHolidays() {
    const list = [], names = new Map(), given = []; // given: ngày bù đã ghi sẵn trong danh sách
    let bad = 0;
    lines($('dl-hol').value).forEach(l => {
      const t = l.trim();
      if (!t) return;
      const first = t.split(/\s+/)[0];
      let iso = (first.match(/^\d{4}-\d{2}-\d{2}$/) || [])[0];
      if (!iso) { const d = V.parseVNDate(first); if (d.ok) iso = `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`; }
      if (!iso) { bad++; return; }
      list.push(iso); names.set(iso, t.slice(first.length).trim());
      if (/(?<!\p{L})bù(?!\p{L})/iu.test(t.normalize('NFC'))) given.push(iso);
    });
    return { list, names, given, bad, years: new Set(list.map(x => +x.slice(0, 4))) };
  }
  function dlRun() {
    if (!dl.edited && dlYear() !== dl.year) dlFill();
    const h = dlHolidays(), opts = { saturday: $('dl-sat').checked, holidays: h.list, given: h.given };
    const warn = h.bad ? note('warn', `${h.bad} dòng trong danh sách ngày nghỉ không đọc được ngày`) : '';
    const start = $('dl-start').value, n = Math.floor(+$('dl-n').value);
    if (start && n >= 1 && n <= 3650) {
      const r = V.workingDeadline(start, n, { ...opts, mode: $('dl-mode').value });
      const comp = new Set(r.comp);
      const off = r.skipped.filter(x => h.names.has(x) || comp.has(x));
      const endYear = +r.end.slice(0, 4);
      $('dl-out').innerHTML = note('ok', `Hạn cuối: <b>${isoText(r.end)}</b><br />Tính từ ${isoText(V.addDays(start, 1))}; bỏ qua ${fmtN(r.skipped.length - off.length)} ngày nghỉ cuối tuần${off.length ? ` và ${off.length} ngày lễ, Tết, nghỉ bù:<ul class="mt-1 text-xs">${off.slice(0, 20).map(x => `<li>${isoText(x)}: ${esc(comp.has(x) && !h.names.has(x) ? 'nghỉ bù' : h.names.get(x) || 'ngày nghỉ')}</li>`).join('')}</ul>` : ''}`)
        + (h.years.has(endYear) ? '' : note('warn', `Hạn rơi vào năm ${endYear} nhưng danh sách ngày nghỉ chưa có năm này`)) + warn;
    } else $('dl-out').innerHTML = start ? note('err', 'Số ngày từ 1 đến 3.650') : '';
    const a = $('dl-a').value, b = $('dl-b').value;
    $('dl-count').innerHTML = a && b ? (b > a ? note('ok', `<b>${fmtN(V.countWorkingDays(a, b, opts))} ngày làm việc</b> (${fmtN(Math.round((Date.parse(b) - Date.parse(a)) / 86400000))} ngày lịch)`) : note('warn', 'Ngày sau phải muộn hơn ngày trước')) : '';
  }
  ['dl-start', 'dl-n', 'dl-mode', 'dl-sat', 'dl-a', 'dl-b'].forEach(id => $(id).addEventListener('input', dlRun));
  $('dl-hol').addEventListener('input', () => { dl.edited = true; dlRun(); });
  $('dl-reset').addEventListener('click', () => { dlFill(); dlRun(); });
  $('dl-start').value = $('dl-a').value = localDate();
  dlFill(); dlRun();

  /* =======================================================================
     7. TRA CỨU
     ======================================================================= */
  function renderProvinces() {
    const q = V.fold($('lk-q').value);
    const list = V.PROVINCES.filter(p => !q || V.fold([p.code, p.name, p.region, p.status, ...p.old.flatMap(o => [o.name, o.code]), ...p.plates].join(' ')).includes(q));
    $('lk-provinces').innerHTML = list.length ? `<table class="vb-table"><thead><tr><th>Mã</th><th>Tỉnh, thành phố</th><th>Vùng</th><th>Gồm tỉnh cũ (mã CCCD)</th><th>Biển số</th><th class="text-right">Diện tích (km²)</th><th class="text-right">Dân số</th></tr></thead><tbody>${list.map(p => `<tr>
      <td class="num">${p.code}</td><td><b>${esc(p.name)}</b><span class="vb-msg">${p.type === 'TP TW' ? 'Thành phố trực thuộc TW' : 'Tỉnh'} · <span class="${p.status === 'Sáp nhập' ? 'vb-warn' : 'vb-ok'}">${p.status}</span></span></td>
      <td class="text-xs">${esc(p.region)}</td><td>${p.old.map(o => `${esc(o.name)} <span class="font-mono text-xs opacity-70">${o.code}</span>`).join('<br />')}</td>
      <td class="font-mono text-xs">${p.plates.join(', ')}</td><td class="num">${fmtN(p.area)}</td><td class="num">${fmtN(p.pop)}</td></tr>`).join('')}</tbody></table>` : '<p class="p-4 text-sm">Không tìm thấy.</p>';
  }
  $('lk-q').addEventListener('input', renderProvinces);
  renderProvinces();
  $('lk-zones').innerHTML = V.SPECIAL_ZONES.map(z => `<li class="flex justify-between gap-2"><b>Đặc khu ${esc(z.name)}</b><span class="text-xs text-right opacity-80">${esc(z.province)}</span></li>`).join('');
  $('lk-plate').addEventListener('input', () => {
    const v = $('lk-plate').value;
    if (!v.trim()) { $('lk-plate-out').innerHTML = ''; return; }
    const r = V.lookupPlate(v);
    $('lk-plate-out').innerHTML = r.ok ? note('ok', `Ký hiệu <b>${r.plate}</b>: ${esc(r.oldName)}${r.newCode ? ` → nay thuộc <b>${esc(r.newName)}</b>${r.merged ? ' (sau sáp nhập)' : ''}` : ` (${esc(r.newName)})`}`) : note('err', esc(r.msg));
  });
  $('lk-cccd').addEventListener('input', () => {
    const v = $('lk-cccd').value;
    if (!v.trim()) { $('lk-cccd-out').innerHTML = ''; return; }
    const res = V.validateCCCD(v), c = V.decodeCCCD(v);
    $('lk-cccd-out').innerHTML = note(res.status, esc(res.msg) + (c && c.place ? `<br />Mã tỉnh ${c.prov} · số thứ 4 = ${c.gc} (thế kỷ ${c.century}, ${c.gender}) · năm ${c.year} · số ngẫu nhiên ${c.serial}` : ''));
  });
  $('lk-mst').addEventListener('input', () => {
    const d = V.digitsOnly($('lk-mst').value).slice(0, 9);
    const out = $('lk-mst-out');
    if (d.length < 9) { out.innerHTML = d ? `<span class="text-xs">Cần đủ 9 số (đang có ${d.length})</span>` : ''; return; }
    const ck = V.mstCheckDigit(d);
    out.innerHTML = ck.digit === null ? note('err', `Tổng có trọng số = ${ck.sum}, chia hết cho 11: không có MST hợp lệ nào bắt đầu bằng 9 số này`)
      : note('ok', `Tổng có trọng số = ${ck.sum}, dư ${ck.rem} khi chia 11 → chữ số thứ 10 là <b>${ck.digit}</b>.<br />MST đầy đủ: <b class="font-mono">${d}${ck.digit}</b>`);
  });
  // danh mục xã: người dùng tự mở tệp, nhớ trên máy
  function setCommunes(list, save) {
    communes = list;
    const k = { 'Xã': 0, 'Phường': 0, 'Đặc khu': 0 };
    list.forEach(c => { k[c.kind]++; });
    $('lk-xa-status').textContent = list.length ? `Đã có ${fmtN(list.length)} đơn vị (${fmtN(k['Xã'])} xã, ${fmtN(k['Phường'])} phường, ${fmtN(k['Đặc khu'])} đặc khu)${list.length !== 3321 ? '. Danh mục đầy đủ theo QĐ 19/2025 có 3.321 đơn vị.' : '.'}` : 'Chưa có danh mục.';
    $('lk-xa-q').disabled = !list.length;
    if (save && !store.set('communes', JSON.stringify(list))) toast('Không lưu được danh mục trên máy (bộ nhớ trình duyệt đầy), chỉ dùng được trong lần mở này', 'info');
    searchXa();
  }
  function searchXa() {
    const q = $('lk-xa-q').value;
    const found = communes.length ? V.searchCommunes(communes, q, 200) : [];
    $('lk-xa-out').innerHTML = found.length ? `<table class="vb-table"><thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th>Tỉnh, thành phố</th></tr></thead><tbody>${found.map(c => `<tr><td class="font-mono">${esc(c.code)}</td><td>${esc(c.name)}</td><td class="text-xs">${esc(c.kind)}</td><td>${esc(c.province)}</td></tr>`).join('')}</tbody></table>` : (communes.length && q ? '<p class="p-4 text-sm">Không tìm thấy.</p>' : '');
  }
  $('lk-xa-q').addEventListener('input', searchXa);
  $('lk-xa-file').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (f) busy(null, async () => { const list = V.parseCommunes(await readRows(f)); if (!list.length) throw new Error('Không thấy cột mã 5 số và tên xã trong tệp'); setCommunes(list, true); toast(`Đã nạp ${fmtN(list.length)} đơn vị cấp xã`); });
  });
  try { const saved = JSON.parse(store.get('communes') || '[]'); if (Array.isArray(saved) && saved.length) setCommunes(saved, false); } catch (_) {}

  /* =======================================================================
     KÉO THẢ TỆP VÀO CÁC Ô NHẬP
     ======================================================================= */
  document.querySelectorAll('.vb-drop').forEach(ta => {
    ta.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); ta.classList.add('is-over'); } });
    ta.addEventListener('dragleave', () => ta.classList.remove('is-over'));
    ta.addEventListener('drop', (e) => {
      const files = [...e.dataTransfer.files], f = files[0]; // chép ra ngay: sau sự kiện này danh sách bị xóa
      ta.classList.remove('is-over');
      if (!f) return;
      e.preventDefault();
      busy(null, async () => {
        if (ta.id === 'tb-input') return openTables(files);
        const rows = await readRows(f);
        ta.value = $('dd-table').checked || rows.some(r => r.length > 1) ? V.rowsToText(rows) : rows.map(r => r[0]).join('\n');
        ta.dispatchEvent(new Event('input'));
        toast(`Đã mở ${f.name}`);
      });
    });
  });

  /* =======================================================================
     TỰ KIỂM TRA & XÓA PHIÊN
     ======================================================================= */
  $('vb-selftest').addEventListener('click', (e) => busy(e.currentTarget, async () => {
    const t0 = performance.now();
    const res = V.runSelfTests();
    const ms = Math.round(performance.now() - t0);
    let workerLine;
    try {
      const rows = [['030095001234', 'Nữ']];
      const w = await workerCall('validateTable', [['CCCD', 'Giới tính'], rows, ['cccd', 'gender'], {}]);
      workerLine = w.rowStatus[0] === 'err' ? '<li class="vb-ok">✓ Web Worker chạy được (dùng cho bảng từ 3.000 dòng)</li>' : '<li class="vb-err">✗ Web Worker trả kết quả sai</li>';
    } catch (err) { if (err.cleared) throw err; workerLine = `<li class="vb-warn">! Web Worker không chạy: bảng lớn sẽ xử lý ngay trên trang (${esc(err.message)})</li>`; }
    const fail = res.filter(r => !r.ok);
    const out = $('vb-selftest-out');
    out.classList.remove('hidden');
    out.innerHTML = note(fail.length ? 'err' : 'ok', `<b>${res.length - fail.length}/${res.length} bài kiểm tra đạt</b> (${ms} ms)
      <ul class="mt-2 grid md:grid-cols-2 gap-x-6 gap-y-0.5 text-xs">${res.map(r => `<li class="${r.ok ? 'vb-ok' : 'vb-err'}">${r.ok ? '✓' : '✗'} ${esc(r.name)}${r.ok ? '' : `: ${esc(r.err)}`}</li>`).join('')}${workerLine}</ul>`);
  }));
  $('vb-clear').addEventListener('click', () => {
    if (!window.confirm('Xóa mọi dữ liệu đã dán, kết quả, mẫu kiểm tra, danh mục xã và bảng chuyển đổi đã lưu trên máy này?')) return;
    stopCam();
    document.querySelectorAll('#vb-app textarea, #vb-app input').forEach(el => {
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = el.defaultChecked;
      else if (el.type !== 'file') el.value = el.defaultValue;
    });
    document.querySelectorAll('#vb-app select').forEach(s => { s.selectedIndex = [...s.options].findIndex(o => o.defaultSelected); if (s.selectedIndex < 0) s.selectedIndex = 0; });
    ['tb-colsbox', 'tb-resultbox', 'tb-statsbox', 'tb-sheet-wrap', 'tb-merge', 'cp-resultbox', 'dd-resultbox', 'dt-resultbox', 'vb-selftest-out', 'tx-notes', 'tx-diffbox', 'pp-diffbox'].forEach(id => $(id).classList.add('hidden'));
    ['tb-tablewrap', 'tb-changes', 'dd-groups', 'dt-table', 'mn-table', 'tx-diff', 'pp-diff', 'one-result', 'lk-plate-out', 'lk-cccd-out', 'lk-mst-out', 'cp-table', 'qr-status'].forEach(id => { $(id).innerHTML = ''; });
    ['tb-src', 'tx-stat', 'pp-log'].forEach(id => { $(id).textContent = ''; });
    tb.run++; clearTimeout(tbTimer); tbTimer = 0;
    Object.assign(tb, { headers: [], rows: [], types: [], rules: [], undo: [], result: null, source: 'text', fileName: '', xlsx: null }); tb.original.clear();
    mg.doc = null; mgInfo();
    $('tb-undo').disabled = true;
    Object.assign(cp, { a: null, b: null, res: null, sig: null }); cpKeys();
    setAddrMap([], false); renderTpl(); dlFill(); dlRun();
    dd.out = null; dd.headers = []; dt.rows = []; mn.rows = [];
    store.clear();
    setCommunes([], false);
    if (worker) { worker.terminate(); worker = null; }
    // jobs still waiting on the stopped worker end with an error, so their busy buttons come back
    const wiped = Object.assign(new Error('Đã xóa phiên làm việc.'), { cleared: true });
    pending.forEach(p => p.reject(wiped)); pending.clear();
    ddUi(); $('tx-mode').dispatchEvent(new Event('change')); renderProvinces();
    $('lu-solar').value = localDate(); solarChanged();
    toast('Đã xóa phiên làm việc');
  });

  ddUi();
  icons();
  window.MNT.keepOffline(); // mở được khi mất mạng
})();
