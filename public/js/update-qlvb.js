/* JS riêng của trang giới thiệu phần mềm Quản lý văn bản đến (update-qlvb/), chạy sau home.js.
   Nút tải: hỏi GitHub Releases bản mới nhất rồi trỏ thẳng vào gói .zip; không hỏi được thì giữ link trang phát hành trong HTML. */
(function () {
  // #region qlvb-helpers (pure function, checked by tests/update-qlvb.test.mjs)
  // highest published version of the document software (the repo also holds other projects, each with its own tag prefix)
  function pickQlvbRelease(list) {
    let best = null;
    for (const r of Array.isArray(list) ? list : []) {
      const v = r && !r.draft && !r.prerelease && /^qlvb-v(\d+)\.(\d+)\.(\d+)$/.exec(r.tag_name || '');
      if (!v) continue;
      const version = v.slice(1).join('.');
      const zip = (Array.isArray(r.assets) ? r.assets : []).find(a => a.name === `quan-ly-van-ban-den-${version}.zip`);
      if (!zip || !/^https:\/\/github\.com\//.test(zip.browser_download_url || '')) continue;
      if (best && version.localeCompare(best.version, 'en', { numeric: true }) <= 0) continue;
      best = { version, url: zip.browser_download_url, size: zip.size || 0, date: r.published_at || '' };
    }
    return best;
  }
  // #endregion qlvb-helpers

  document.addEventListener('DOMContentLoaded', async () => {
    let rel = null;
    try {
      const res = await fetch('https://api.github.com/repos/ManhAeR/cac-du-an-cua-toi/releases?per_page=100', { headers: { Accept: 'application/vnd.github+json' } });
      if (res.ok) rel = pickQlvbRelease(await res.json());
    } catch (_) { /* no network or GitHub down: the buttons keep the releases page */ }
    if (!rel) return;
    const size = rel.size ? ` (${(rel.size / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB)` : '';
    document.querySelectorAll('[data-qlvb-download]').forEach(a => {
      a.href = rel.url;
      a.removeAttribute('target');
      a.querySelector('span').textContent = `Tải bản ${rel.version}${size}`;
    });
    const at = new Date(rel.date), vn = { timeZone: 'Asia/Ho_Chi_Minh' };
    if (!isNaN(at)) document.getElementById('qlvb-release').textContent = `Bản mới nhất, phát hành ngày ${at.toLocaleDateString('vi-VN', vn)} lúc ${at.toLocaleTimeString('vi-VN', { ...vn, hour: '2-digit', minute: '2-digit' })}. Tệp ".zip" cho Windows.`;
  });
})();
