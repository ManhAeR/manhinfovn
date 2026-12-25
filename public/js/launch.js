/* Cửa sổ đếm ngược đến ngày ra mắt, phủ trang chủ (#launch-gate trong index.html). Không có cách đóng: phần còn lại của trang bị khóa (inert).
   data-left: số mili giây còn lại theo giờ máy chủ, do Worker ghi (src/launch.js); mở bằng máy chủ tĩnh trên máy thì tính theo giờ máy.
   Hết giờ thì tải lại trang: từ lúc đó Worker không gửi cửa sổ này nữa. */
(function () {
  // #region launch-text (checked by tests/launch-gate.test.mjs)
  function launchText(ms) {
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 3600)} giờ ${Math.floor(s / 60) % 60} phút ${s % 60} giây nữa`;
  }
  // 70 (at the start and before it) to 100 (at the launch), evenly; cut to 2 decimals, so 100 never shows early
  function launchProgress(left, total) {
    return Math.floor((100 - 30 * Math.min(1, left / total)) * 100) / 100;
  }
  // #endregion launch-text
  const gate = document.getElementById('launch-gate');
  if (!gate) return;
  const end = gate.dataset.left ? Date.now() + Number(gate.dataset.left) : Date.parse(gate.dataset.launch);
  if (end <= Date.now()) return gate.remove();

  for (const el of document.body.children) if (el !== gate) el.inert = true;
  // inert on the iframe does not stop the page inside it from taking the focus (a window it opens by itself, #du-an/studio): lock that page too
  const frame = document.getElementById('home-frame');
  function lock() {
    try { frame.contentDocument.documentElement.inert = true; } catch { /* file://: the documents can't reach each other */ }
    if (!gate.contains(document.activeElement)) document.getElementById('launch-panel').focus({ preventScroll: true });
  }
  frame.addEventListener('load', lock);
  lock();

  const form = document.getElementById('launch-form'), btn = form.querySelector('button');
  const out = document.getElementById('launch-countdown');
  const percent = document.getElementById('launch-percent'), bar = document.getElementById('launch-progress');
  const total = Date.parse(gate.dataset.launch) - Date.parse(gate.dataset.start);
  function tick() {
    const left = end - Date.now();
    if (left > 0) {
      out.textContent = launchText(left);
      const p = launchProgress(left, total);
      percent.textContent = p.toFixed(2).replace('.', ',') + '%';
      bar.setAttribute('aria-valuenow', p);
      bar.firstElementChild.style.width = p + '%';
    } else if (!btn.disabled) location.reload(); // a message being sent is finished first
  }
  tick();
  setInterval(tick, 1000);

  const note = document.getElementById('launch-note');
  function say(text, kind) { note.textContent = text; note.dataset.kind = kind; }
  // the message box is one line high and grows with its text
  const box = form.elements.message;
  function fit() { box.style.height = ''; if (box.value) box.style.height = box.scrollHeight + box.offsetHeight - box.clientHeight + 'px'; }
  box.addEventListener('input', fit);
  window.addEventListener('resize', fit);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = form.elements, value = (n) => f[n].value.trim();
    const empty = ['name', 'contact', 'message'].find((n) => !value(n));
    if (empty) { say('Vui lòng điền đủ họ tên, số điện thoại và nội dung.', 'err'); return f[empty].focus(); }
    const label = btn.querySelector('span');
    btn.disabled = true;
    label.textContent = 'Đang gửi...';
    let res = null, data = {};
    try {
      res = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: value('name'), contact: value('contact'), topic: 'tin nhắn từ cửa sổ đếm ngược', message: value('message'), website: f.website.value }),
      });
      data = await res.json();
    } catch { /* offline, or no Worker: the words below */ }
    btn.disabled = false;
    label.textContent = 'Gửi';
    if (!res || !res.ok) return say(data.error || 'Chưa gửi được tin nhắn. Bạn thử lại sau ít phút hoặc gửi email tới ' + (window.MNT?.site.email || 'contact@manh.info.vn') + '.', 'err');
    say(`Đã gửi! Cảm ơn ${value('name')}, ${window.MNT?.site.owner || 'MạnhNT'} sẽ phản hồi qua ${value('contact')}.`, 'ok');
    form.reset();
    fit();
  });
})();
