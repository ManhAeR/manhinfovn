/* Nắn phẳng giấy tờ chụp xiên: kéo 4 góc, ảnh ra thẳng. Dùng chung cho Studio ảnh và PDF Pro.
   window.Straighten.open(canvas, { title, shape }) → canvas đã nắn, hoặc null khi đóng. Phần tính toán có test: tests/straighten.test.mjs */
(function (root) {
  'use strict';
  const MAX_PX = 12e6; // below the canvas limit of phones (iOS Safari ≈ 16.7 MP)
  const SHAPES = { auto: 0, 'a4-v': 210 / 297, 'a4-h': 297 / 210, card: 85.6 / 53.98 }; // width / height; card: ID-1, the size of a CCCD

  // corners in order: top left, top right, bottom right, bottom left (px of the source)
  const cross = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  const isConvex = (q) => q.every((p, i) => cross(p, q[(i + 1) % 4], q[(i + 2) % 4]) > 0);
  // (u, v) in 0..1 of the flat picture → the point of the source, seen in perspective (unit square → quadrilateral)
  function quadMap([p0, p1, p2, p3]) {
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dy1 = p1.y - p2.y, dy2 = p3.y - p2.y;
    const sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y, den = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
    const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y;
    return (u, v) => { const w = g * u + h * v + 1; return { x: (a * u + b * v + p0.x) / w, y: (d * u + e * v + p0.y) / w }; };
  }
  function quadSize([p0, p1, p2, p3], ratio = 0) {
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    let w = Math.max(dist(p0, p1), dist(p3, p2)), h = Math.max(dist(p0, p3), dist(p1, p2));
    if (ratio) { w = Math.max(w, h * ratio); h = w / ratio; }
    const k = Math.min(1, Math.sqrt(MAX_PX / (w * h)));
    return [Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k))];
  }
  // RGBA pixels of the flat picture, each one mixed from its 4 neighbours in the source
  function warp(src, sw, sh, q, w, h) {
    const out = new Uint8ClampedArray(w * h * 4), at = quadMap(q);
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
      const p = at((x + 0.5) / w, (y + 0.5) / h);
      const fx = Math.max(0, Math.min(sw - 1, p.x - 0.5)), fy = Math.max(0, Math.min(sh - 1, p.y - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
      const i = (y0 * sw + x0) * 4, r = x0 + 1 < sw ? 4 : 0, d = y0 + 1 < sh ? sw * 4 : 0;
      for (let c = 0; c < 4; c++) out[o + c] = (src[i + c] * (1 - ax) + src[i + r + c] * ax) * (1 - ay) + (src[i + d + c] * (1 - ax) + src[i + d + r + c] * ax) * ay;
    }
    return out;
  }
  function flatten(canvas, q, ratio) {
    const [w, h] = quadSize(q, ratio), out = document.createElement('canvas');
    const src = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    out.width = w; out.height = h;
    out.getContext('2d').putImageData(new ImageData(warp(src, canvas.width, canvas.height, q, w, h), w, h), 0, 0);
    return out;
  }
  function turned(canvas) { // 90° clockwise
    const c = document.createElement('canvas'), x = c.getContext('2d');
    c.width = canvas.height; c.height = canvas.width;
    x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(canvas, 0, 0);
    return c;
  }

  const BTN = 'padding:8px 14px;border-radius:10px;border:1px solid #64748b;background:#1e293b;color:#fff;font-weight:600;cursor:pointer'; // its own look: the two pages style buttons differently
  const NAMES = ['trên trái', 'trên phải', 'dưới phải', 'dưới trái'];
  function open(source, { title = 'Nắn phẳng giấy tờ', shape = 'auto' } = {}) {
    return new Promise((resolve) => {
      let canvas = source, q = null, drag = -1, result = null;
      const dlg = document.createElement('dialog');
      dlg.setAttribute('aria-labelledby', 'st-title');
      dlg.style.cssText = 'margin:auto;max-width:min(960px,96vw);max-height:96vh;padding:14px;border:1px solid #475569;border-radius:16px;background:#0f172a;color:#f1f5f9;font-size:13px';
      dlg.innerHTML = `
        <h2 id="st-title" style="margin:0 0 4px;font-size:15px;font-weight:700"></h2>
        <p style="margin:0 0 10px">Kéo 4 chấm tròn vào đúng 4 góc của tờ giấy (hoặc chọn chấm rồi bấm phím mũi tên).</p>
        <div style="display:flex;justify-content:center;padding:14px;background:#020617;border-radius:12px">
          <div data-st="box" style="position:relative;touch-action:none"></div>
        </div>
        <p data-st="msg" role="alert" style="margin:8px 0 0;min-height:18px;color:#fda4af"></p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
          <label>Khổ giấy
            <select data-st="shape" style="margin-left:4px;padding:6px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#f1f5f9">
              <option value="auto">Theo 4 góc</option><option value="a4-v">A4 dọc</option><option value="a4-h">A4 ngang</option><option value="card">Thẻ CCCD (85,6 × 54 mm)</option>
            </select></label>
          <span style="display:flex;flex-wrap:wrap;gap:8px">
            <button type="button" data-st="turn" style="${BTN}">Xoay 90°</button>
            <button type="button" data-st="cancel" style="${BTN}">Bỏ qua</button>
            <button type="button" data-st="ok" style="${BTN};background:#4f46e5;border-color:#818cf8">Nắn phẳng</button>
          </span>
        </div>`;
      const el = (n) => dlg.querySelector(`[data-st="${n}"]`), box = el('box');
      dlg.querySelector('#st-title').textContent = title;
      el('shape').value = shape;
      const view = document.createElement('canvas');
      view.style.cssText = 'display:block;max-width:100%;max-height:58vh;width:auto;height:auto';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      svg.setAttribute('preserveAspectRatio', 'none');
      poly.setAttribute('fill', 'rgba(99,102,241,.22)'); poly.setAttribute('stroke', '#818cf8'); poly.setAttribute('stroke-width', '2'); poly.setAttribute('vector-effect', 'non-scaling-stroke');
      svg.append(poly);
      const dots = NAMES.map((n, i) => {
        const b = document.createElement('button');
        b.type = 'button'; b.setAttribute('aria-label', `Góc ${n}`);
        b.style.cssText = 'position:absolute;width:28px;height:28px;margin:-14px 0 0 -14px;padding:0;border-radius:50%;border:3px solid #4f46e5;box-shadow:0 0 0 2px #fff;background:rgba(255,255,255,.35);cursor:grab;touch-action:none';
        b.addEventListener('pointerdown', (e) => { drag = i; b.setPointerCapture(e.pointerId); });
        b.addEventListener('pointermove', (e) => { if (drag === i) { const r = view.getBoundingClientRect(); move(i, (e.clientX - r.left) / r.width * canvas.width, (e.clientY - r.top) / r.height * canvas.height); } });
        ['pointerup', 'pointercancel'].forEach(t => b.addEventListener(t, () => { drag = -1; }));
        b.addEventListener('keydown', (e) => {
          const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (!d) return;
          e.preventDefault();
          const step = Math.max(canvas.width, canvas.height) / (e.shiftKey ? 50 : 400);
          move(i, q[i].x + d[0] * step, q[i].y + d[1] * step);
        });
        return b;
      });
      box.append(view, svg, ...dots);
      function move(i, x, y) {
        q[i] = { x: Math.max(0, Math.min(canvas.width, x)), y: Math.max(0, Math.min(canvas.height, y)) };
        draw();
      }
      function draw() {
        dots.forEach((b, i) => { b.style.left = q[i].x / canvas.width * 100 + '%'; b.style.top = q[i].y / canvas.height * 100 + '%'; });
        poly.setAttribute('points', q.map(p => `${p.x},${p.y}`).join(' '));
        const ok = isConvex(q);
        el('ok').disabled = !ok; el('ok').style.opacity = ok ? 1 : 0.5;
        el('msg').textContent = ok ? '' : 'Bốn góc đang chéo nhau: đặt lại cho đúng thứ tự trên trái, trên phải, dưới phải, dưới trái.';
      }
      function show(c) {
        canvas = c;
        const { width: w, height: h } = c, m = 0.06;
        view.width = w; view.height = h; view.getContext('2d').drawImage(c, 0, 0);
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        q = [[m, m], [1 - m, m], [1 - m, 1 - m], [m, 1 - m]].map(([x, y]) => ({ x: x * w, y: y * h }));
        draw();
      }
      el('turn').addEventListener('click', () => show(turned(canvas)));
      el('cancel').addEventListener('click', () => dlg.close());
      el('ok').addEventListener('click', () => {
        try { result = flatten(canvas, q, SHAPES[el('shape').value]); dlg.close(); }
        catch (err) { el('msg').textContent = 'Không nắn được ảnh này: ' + err.message; }
      });
      dlg.addEventListener('keydown', (e) => e.stopPropagation()); // Delete, Ctrl+Z… of the page behind must not run
      dlg.addEventListener('close', () => { dlg.remove(); resolve(result); });
      document.body.append(dlg);
      show(source);
      dlg.showModal();
    });
  }

  const api = { MAX_PX, SHAPES, isConvex, quadMap, quadSize, warp, open };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Straighten = api;
})(typeof self !== 'undefined' ? self : this);
