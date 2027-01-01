/* =========================================================================
   TẠO MÃ QR — tools/tao-ma-qr/index.html (khung giống index.html, data-tool="tao-ma-qr")
   Chữ trong mã và các ô đen trắng: js/qr-core.js (window.QRC). Không lưu, không gửi những gì gõ vào.
   ========================================================================= */
(function () {
  'use strict';
  const Q = window.QRC, $ = (id) => document.getElementById(id), form = $('qr-form');
  if (!Q || !form) return;
  const f = form.elements, out = $('qr-out'), status = $('qr-status'), buttons = [$('qr-png'), $('qr-svg')];
  const ASK = { link: 'Gõ đường link để tạo mã.', wifi: 'Gõ tên mạng và mật khẩu để tạo mã.', card: 'Gõ họ tên để tạo mã.' };
  const NAMES = { link: 'ma-qr', wifi: 'ma-qr-wifi', card: 'ma-qr-danh-thiep' };
  let svg = '';

  function content() {
    if (f.kind.value === 'link') return Q.link(f.link.value);
    if (f.kind.value === 'wifi') return f.type.value !== 'nopass' && !f.pass.value ? '' : Q.wifi({ name: f.ssid.value, pass: f.pass.value, type: f.type.value, hidden: f.hidden.checked });
    return Q.card({ name: f.name.value, org: f.org.value, title: f.title.value, phone: f.phone.value, email: f.email.value, url: f.url.value, address: f.address.value });
  }

  function draw() {
    const kind = f.kind.value, text = content();
    for (const box of form.querySelectorAll('[data-kind]')) box.classList.toggle('hidden', box.dataset.kind !== kind);
    $('qr-pass-box').classList.toggle('hidden', f.type.value === 'nopass');
    let note = '';
    svg = '';
    if (text) {
      try {
        const m = Q.encode(text);
        svg = Q.svg(m);
        note = m.length > 77 ? 'Nội dung dài nên mã dày: in to và quét thử trước khi dùng.' : kind === 'link' && text !== f.link.value.trim() ? `Mã mở ${text}` : '';
      } catch (e) { note = e.message; }
    }
    out.innerHTML = svg; // chỉ gồm số do qr-core.js tính, không có chữ người dùng gõ
    if (svg) { out.firstChild.setAttribute('role', 'img'); out.firstChild.setAttribute('aria-label', 'Mã QR vừa tạo'); } else out.textContent = note || ASK[kind];
    status.textContent = svg ? note : '';
    for (const b of buttons) b.disabled = !svg;
  }

  function save(blob, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `${NAMES[f.kind.value]}.${type}`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  buttons[1].addEventListener('click', () => save(new Blob([svg], { type: 'image/svg+xml' }), 'svg'));
  buttons[0].addEventListener('click', () => {
    // vẽ từ các ô, không qua ảnh SVG: cạnh mỗi ô tròn điểm ảnh nên mã sắc nét
    const m = Q.encode(content()), n = m.length + Q.QUIET * 2, k = Math.ceil(1024 / n), c = document.createElement('canvas');
    c.width = c.height = n * k;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
    m.forEach((row, y) => row.forEach((on, x) => { if (on) g.fillRect((x + Q.QUIET) * k, (y + Q.QUIET) * k, k, k); }));
    c.toBlob((blob) => (blob ? save(blob, 'png') : window.showToast?.('Chưa tạo được ảnh. Bạn thử Tải SVG.')), 'image/png');
  });

  form.addEventListener('input', draw);
  form.addEventListener('submit', (e) => e.preventDefault());
  draw();
})();
