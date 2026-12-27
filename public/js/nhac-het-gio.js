/* JS riêng của trang giới thiệu phần mềm Nhắc hết giờ làm việc (nhac-het-gio/), chạy sau home.js và lich-su-ban.js.
   Đọc phien-ban.txt của phần mềm trên GitHub để ghi số bản mới nhất và thêm bản mới vào Lịch sử cập nhật.
   Nút tải trỏ tới gói có địa chỉ cố định (luôn là bản mới nhất), nên không đọc được GitHub vẫn tải được. */
(function () {
  // #region nhac-helpers (pure functions, checked by tests/nhac-het-gio.test.mjs)
  // the version file: "1.0.9 - 27/12/2026", then one "- …" line for each change; versions that say something, highest first
  function nhacVersions(text) {
    const all = [];
    for (const line of String(text ?? '').replace(/^\ufeff/, '').split(/\r?\n/)) {
      const head = /^(\d+\.\d+\.\d+) - (\d{2}\/\d{2}\/\d{4})\s*$/.exec(line), item = /^- (.*\S)/.exec(line);
      if (head) all.push({ version: head[1], date: head[2], lines: [] });
      else if (item && all.length) all[all.length - 1].lines.push(item[1]);
    }
    return all.filter(x => x.lines.length).sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }));
  }
  // #endregion nhac-helpers

  document.addEventListener('DOMContentLoaded', async () => {
    let all = [];
    try {
      const res = await fetch('https://raw.githubusercontent.com/ManhAeR/cac-du-an-cua-toi/main/nhac-thoi-gian/phien-ban.txt');
      if (res.ok) all = nhacVersions(await res.text());
    } catch (_) { /* no network or GitHub down: the page keeps its own words */ }
    if (!all.length) return;
    window.MNT.addVersions((known) => all.filter(x => !known.includes(x.version)));
    document.querySelector('[data-nhac-download] span').textContent = `Tải bản ${all[0].version}`;
    document.getElementById('nhac-release').textContent = `Bản mới nhất, phát hành ngày ${all[0].date}. Tệp ".zip" cho Windows 10 và 11.`;
  });
})();
