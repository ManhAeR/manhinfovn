// Layout check in the browser, before and after a change to a page's markup. Paste this file into the JS console (or
// javascript_tool) followed by a call, e.g.  snap('du-an-1280', 'save')  then later  snap('du-an-1280', 'compare').
// It lists every visible element that has text of its own, or is an svg/img/input, as [tag, text, x, y, w, h] in page
// coordinates, in DOM order, and keeps it in localStorage of this origin ('save'); 'compare' returns at most 20 elements
// that moved or resized by more than 1 px or changed text, or 'khớp'. On /home the page inside the frame is measured
// when frame=true, the outer page otherwise. Nothing leaves the browser.
async function snap(name, mode, frame) {
  const f = frame && document.getElementById('home-frame');
  const sleep0 = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 100; i++) { // wait for the page (or the page in the frame) to finish loading
    const d = f ? f.contentDocument : document;
    if (d && d.readyState === 'complete' && d.querySelector(f ? 'main' : 'body') && (!f || f.contentWindow.location.href !== 'about:blank')) break;
    await sleep0(100);
  }
  await sleep0(500);
  const win = f ? f.contentWindow : window, doc = win.document;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const h = doc.documentElement.scrollHeight;
  for (let y = 0; y < h; y += win.innerHeight / 2) { win.scrollTo({ top: y, behavior: 'instant' }); await sleep(60); } // let reveal-on-scroll show everything
  win.scrollTo({ top: 0, behavior: 'instant' }); await sleep(1500); // instant: the site sets scroll-behavior: smooth
  const out = [];
  for (const el of doc.querySelectorAll('body *')) {
    const tag = el.tagName.toLowerCase();
    if (el.closest('svg') && tag !== 'svg') continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    if (!own && !['svg', 'img', 'input', 'textarea', 'select', 'iframe'].includes(tag)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || win.getComputedStyle(el).visibility === 'hidden') continue;
    out.push([tag, own.slice(0, 60), Math.round(r.x + win.scrollX), Math.round(r.y + win.scrollY), Math.round(r.width), Math.round(r.height)]);
  }
  const key = 'layout-snap:' + name;
  if (mode === 'save') { localStorage.setItem(key, JSON.stringify(out)); return `đã lưu ${out.length} phần tử`; }
  const a = JSON.parse(localStorage.getItem(key) || 'null');
  if (!a) return 'chưa có bản lưu ' + name;
  const diffs = a.length !== out.length ? [`số phần tử: ${a.length} → ${out.length}`] : [];
  for (let i = 0; i < Math.min(a.length, out.length) && diffs.length < 20; i++) {
    const [x, y] = [a[i], out[i]];
    if (x[0] !== y[0] || x[1] !== y[1] || x.slice(2).some((v, k) => Math.abs(v - y[k + 2]) > 1)) diffs.push(`#${i}: ${JSON.stringify(x)} → ${JSON.stringify(y)}`);
  }
  return diffs.length ? diffs.join('\n') : 'khớp';
}
