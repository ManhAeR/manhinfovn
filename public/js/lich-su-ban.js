/* Lịch sử cập nhật của trang giới thiệu phần mềm (update-qlvb/, nhac-het-gio/): thêm bản mới chỉ có trên GitHub. Chạy sau main.js. */
(function () {
  // The page comes with the versions written in /admin (src/render/texts.js). find(known) gives the versions that are not among them,
  // as { version, date: 'dd/mm/yyyy' or '', lines }; the five highest of all stay.
  window.MNT.addVersions = function (find) {
    const box = document.getElementById('version-history'), empty = document.getElementById('version-history-row');
    const rows = [...box.querySelectorAll('[data-version]')], version = (el) => el.dataset.version;
    const fresh = find(rows.map(version)).map(x => {
      const el = empty.content.firstElementChild.cloneNode(true);
      el.dataset.version = x.version;
      el.querySelector('span').textContent = `Phiên bản ${x.version}${x.date ? ` (${x.date})` : ''}`;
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
  };
})();
