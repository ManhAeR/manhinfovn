/* JS riêng của trang giới thiệu phần mềm Quản lý văn bản đến (update-qlvb/), chạy sau home.js.
   Nút tải: hỏi GitHub Releases bản mới nhất rồi trỏ thẳng vào gói .zip; không hỏi được thì giữ link trang phát hành trong HTML.
   Lịch sử cập nhật: thêm bản mới chưa có trong /admin, lấy ghi chú phát hành từ cùng câu trả lời đó. */
(function () {
  // #region qlvb-helpers (pure functions, checked by tests/update-qlvb.test.mjs)
  // published versions of the document software, highest first (the repo also holds other projects, each with its own tag prefix)
  function qlvbReleases(list) {
    return (Array.isArray(list) ? list : [])
      .filter(r => r && !r.draft && !r.prerelease && /^qlvb-v\d+\.\d+\.\d+$/.test(r.tag_name || ''))
      .map(r => ({ ...r, version: r.tag_name.slice(6) }))
      .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }));
  }
  // the highest one with its package
  function pickQlvbRelease(list) {
    for (const r of qlvbReleases(list)) {
      const zip = (Array.isArray(r.assets) ? r.assets : []).find(a => a.name === `quan-ly-van-ban-den-${r.version}.zip`);
      if (zip && /^https:\/\/github\.com\//.test(zip.browser_download_url || '')) return { version: r.version, url: zip.browser_download_url, size: zip.size || 0, date: r.published_at || '' };
    }
    return null;
  }
  // what changed in the last five versions but the known ones: the lines of their release notes, without the Markdown marks
  function qlvbHistory(list, known = []) {
    return qlvbReleases(list).filter(r => !known.includes(r.version)).map(r => ({
      version: r.version, date: r.published_at || '',
      lines: String(r.body || '').split(/\r?\n/).map(s => s.replace(/^\s*([-*]|#+)\s+/, '').replace(/\*\*|`/g, '').trim()).filter(Boolean),
    })).filter(x => x.lines.length).slice(0, 5);
  }
  // #endregion qlvb-helpers

  const vn = { timeZone: 'Asia/Ho_Chi_Minh' };

  // the page comes with the versions written in /admin (src/render/texts.js); a newer one that is only on GitHub joins them
  function showHistory(list) {
    const box = document.getElementById('qlvb-history'), empty = document.getElementById('qlvb-history-row');
    const rows = [...box.querySelectorAll('[data-version]')], version = (el) => el.dataset.version;
    const fresh = qlvbHistory(list, rows.map(version)).map(x => {
      const el = empty.content.firstElementChild.cloneNode(true), at = new Date(x.date);
      el.dataset.version = x.version;
      el.querySelector('span').textContent = `Phiên bản ${x.version}${isNaN(at) ? '' : ` (${at.toLocaleDateString('vi-VN', vn)})`}`;
      el.querySelector('ul').append(...x.lines.map(s => Object.assign(document.createElement('li'), { textContent: s })));
      return el;
    });
    const top = [...rows.filter(el => !el.hidden), ...fresh].sort((a, b) => version(b).localeCompare(version(a), 'en', { numeric: true })).slice(0, 5);
    if (!top.some(el => fresh.includes(el))) return;
    // the newest is open, like when the page comes with it
    top.forEach((el, i) => {
      el.querySelector('button').setAttribute('aria-expanded', String(!i));
      el.querySelector('.faq-content').classList.toggle('hidden', !!i);
      el.querySelector('.faq-icon').classList.toggle('rotate-180', !i);
    });
    box.replaceChildren(...top);
    if (window.lucide) window.lucide.createIcons();
  }

  document.addEventListener('DOMContentLoaded', async () => {
    // GitHub answers 60 times an hour for one network address (a whole office): the list is kept 10 minutes in this browser,
    // and longer when GitHub refuses
    const KEY = 'qlvb-releases';
    let saved = null, list = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (_) { /* storage blocked: ask each time */ }
    const age = saved && Array.isArray(saved.list) ? Date.now() - saved.at : NaN;
    if (age >= 0 && age < 600e3) list = saved.list;
    else {
      try {
        const res = await fetch('https://api.github.com/repos/ManhAeR/cac-du-an-cua-toi/releases?per_page=100', { headers: { Accept: 'application/vnd.github+json' } });
        if (res.ok) list = await res.json();
      } catch (_) { /* no network or GitHub down */ }
      if (list) { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), list })); } catch (_) { /* not kept */ } }
      else if (age >= 0) list = saved.list; // without any list the buttons keep the releases page
    }
    showHistory(list);
    const rel = pickQlvbRelease(list);
    if (!rel) return;
    const size = rel.size ? ` (${(rel.size / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB)` : '';
    document.querySelectorAll('[data-qlvb-download]').forEach(a => {
      a.href = rel.url;
      a.removeAttribute('target');
      a.querySelector('span').textContent = `Tải bản ${rel.version}${size}`;
    });
    const at = new Date(rel.date);
    if (!isNaN(at)) document.getElementById('qlvb-release').textContent = `Bản mới nhất, phát hành ngày ${at.toLocaleDateString('vi-VN', vn)} lúc ${at.toLocaleTimeString('vi-VN', { ...vn, hour: '2-digit', minute: '2-digit' })}. Tệp ".zip" cho Windows.`;
  });
})();
