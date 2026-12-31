// The rules a save must pass, checked by the Worker before it writes (src/admin/api.js). Each problem names the field by its
// path in the content (e.g. "pages.du-an.blocks.0.items.2.title"), so the admin page can open that field.
import { isContent, SECTION_KEYS } from '../content.js';
import { safeHref, own, inSite } from '../render/util.js';
import { BLOCK_TYPES, ACCENTS, SPAN } from '../render/blocks.js';
import { SVGS, PICTURES, ILLUSTRATIONS } from '../render/svgs.js';
import { PAGE_TEXTS } from '../render/texts.js';
import { UPLOAD_IMAGE } from '../render/images.js';
import { SITE_FIELDS, MAX_TITLE, MAX_DESC, ONE_A_PAGE, shapeProblems } from './schema.js';
import { renderHtml } from '../render/page.js';
import { ROUTES } from '../render/routes.js';
import ICON_NAMES from '../render/icon-names.json' with { type: 'json' };

const ICONS = new Set(ICON_NAMES);
const ID = /^(?!__)[a-z0-9_-]{1,40}$/, TOOL_KEY = /^[a-z0-9-]{1,40}$/;
const HASH_CODE = /^[a-z0-9_-]{1,40}(\/[a-z0-9_-]{1,40})?$/, MAX_REDIRECTS = 200;
const EMAIL = /^[^\s@"<>]+@[^\s@"<>]+\.[^\s@"<>]+$/;
const MAX_TEXT = 5000;
const len = (s) => Array.from(s).length;

// the shown tools whose page, and the shown templates whose file, is on this site: it must exist (the Worker asks ASSETS before saving)
export function framePaths(data) {
  const files = (blocks, at) => (blocks || []).flatMap((b, i) => (b.hidden ? [] : b.type === 'resources'
    ? (b.items || []).flatMap((x, j) => (!x.hidden && inSite(x.file) && !x.file.startsWith('/tep/') ? [{ path: `${at}.${i}.items.${j}.file`, href: x.file, file: true }] : []))
    : files(b.blocks, `${at}.${i}.blocks`)));
  return [...data.site.tools.flatMap((t, i) => (!t.hidden && inSite(t.href) ? [{ path: `site.tools.${i}.href`, href: t.href, tab: t.open !== 'frame' }] : [])),
    ...Object.entries(data.pages).flatMap(([page, pg]) => files(pg.blocks, `pages.${page}.blocks`))];
}

// every place that names an uploaded file: { path, href }
export function uploadRefs(data) {
  const out = [];
  const walk = (v, path) => {
    if (typeof v === 'string') { if (v.startsWith('/tep/')) out.push({ path, href: v }); } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk(data, '');
  return out;
}

// parts of the content no page reads, such as site.abc, unless one of the known copies has them (inside a part, shapeProblems looks)
export function strangeParts(data, ...known) {
  const parts = (d) => ['', 'site', 'pages', ...Object.keys(d.pages).map((k) => 'pages.' + k)].flatMap((at) => {
    const part = at ? at.split('.').reduce((o, k) => o[k], d) : d;
    return Object.keys(Object(part)).map((k) => (at ? `${at}.${k}` : k));
  });
  const fine = new Set(['redirects', ...known.flatMap(parts), ...Object.keys(data.pages).map((k) => `pages.${k}.updatedAt`)]);
  return parts(data).filter((p) => !fine.has(p) && !(p.split('.').length === 3 && !fine.has(p.slice(0, p.lastIndexOf('.'))))) // a strange page is named once
    .map((path) => ({ path, msg: `Phần "${path}" không có trong nội dung trang web.` }));
}

// an imported copy may lack a part the checks or the pages read: say so instead of throwing
export function validate(data) {
  try {
    const out = check(data);
    if (!out.length) for (const route of ROUTES) renderHtml(REGIONS, route, data); // every region of every page can be built
    return out;
  } catch (err) {
    return [{ path: '', msg: `Nội dung thiếu phần mà trang web cần để dựng (${String(err && err.message).slice(0, 120)}).` }];
  }
}
const marks = (...names) => names.map((n) => `<!--c:${n}--><!--/c:${n}-->`).join('');
const REGIONS = marks('data', 'header', 'footer', 'coffee', 'othertools', 'notfound', 'meta', 'blocks', 'modals');

function check(data) {
  if (!isContent(data)) return [{ path: '', msg: 'Nội dung thiếu phần chính (thanh trên, menu, các trang).' }];
  const shape = shapeProblems(data);
  if (shape.length) return shape.map((s) => ({ path: '', msg: `Sai cấu trúc: ${s}` }));
  const out = [];
  const bad = (path, msg) => out.push({ path, msg });

  const field = (f, v, p) => {
    if ((f.kind === 'text' || f.kind === 'rich') && len(v) > MAX_TEXT) bad(p, `Dài quá ${MAX_TEXT} ký tự.`);
    if (f.name === 'email' && v !== '' && !EMAIL.test(v)) bad(p, 'Email không đúng dạng ten@tenmien.');
    if (f.name === 'version' && !/^\d+\.\d+\.\d+$/.test(v)) bad(p, 'Phiên bản gồm 3 số cách nhau bằng dấu chấm, ví dụ 1.0.6.');
    if (f.kind === 'href' && v !== '' && safeHref(v) !== v) bad(p, 'Liên kết phải bắt đầu bằng https://, mailto:, # hoặc / (trang trong site).');
    if (f.kind === 'icon' && v !== '' && !(v.startsWith('svg:') ? own(SVGS, v.slice(4)) : ICONS.has(v))) bad(p, `Không có biểu tượng "${v}".`);
    if (f.kind === 'accent' && v !== '' && !own(ACCENTS, v)) bad(p, `Không có màu "${v}".`);
    if (f.kind === 'illustration' && v !== '' && !own(PICTURES, v) && !own(ILLUSTRATIONS, v)) bad(p, `Không có hình "${v}".`);
    if (f.kind === 'image' && v !== '' && !f.options.includes(v) && !UPLOAD_IMAGE.test(v)) bad(p, 'Chỉ chọn ảnh có sẵn hoặc ảnh đã tải lên.');
    if (f.kind === 'choice' && !f.options.includes(v)) bad(p, `Chỉ chọn một trong: ${f.options.filter(Boolean).join(', ')}.`);
  };
  const visit = (obj, fields, path) => {
    for (const f of fields) {
      const v = obj[f.name], p = `${path}.${f.name}`;
      if (v === undefined) continue;
      field(f, v, p);
      if (f.kind === 'group') visit(v, f.fields, p);
      if (f.kind === 'list' && f.fields[0].name) {
        v.forEach((it, i) => visit(it, f.fields, `${p}.${i}`));
        if (f.fields.some((x) => x.name === 'key')) keys(v, p, ID);
        if (f.fields.some((x) => x.name === 'version')) v.forEach((it, i) => { if (v.findIndex((x) => x.version === it.version) < i) bad(`${p}.${i}.version`, `Phiên bản "${it.version}" bị trùng.`); });
      }
      if (f.kind === 'blocks') v.forEach((b, i) => block(b, `${p}.${i}`));
    }
  };
  const keys = (items, p, rule) => {
    const seen = new Set();
    items.forEach((it, i) => {
      if (!rule.test(it.key)) bad(`${p}.${i}.key`, 'Mã chỉ gồm chữ thường không dấu, số, gạch nối (tối đa 40 ký tự).');
      else if (seen.has(it.key)) bad(`${p}.${i}.key`, `Mã "${it.key}" bị trùng.`);
      seen.add(it.key);
    });
  };
  let ids, count;
  const block = (b, p) => {
    if (!ID.test(String(b.id))) bad(`${p}.id`, 'Mã khối chỉ gồm chữ thường không dấu, số, gạch nối.');
    else if (ids.has(b.id)) bad(`${p}.id`, `Mã khối "${b.id}" bị trùng trong trang.`);
    ids.add(b.id);
    if (b.width !== undefined && !own(SPAN.md, b.width)) bad(`${p}.width`, 'Độ rộng chỉ được 4, 5, 6, 7, 8 hoặc 12 cột.');
    count[b.type] = (count[b.type] || 0) + 1;
    visit(b, BLOCK_TYPES[b.type].fields, p);
    // a project shows under the filters named in its group (words split by spaces): an unknown one hides it from every filter
    if (b.type === 'projects') {
      const keys = new Set((b.filters || []).map((f) => f.key));
      (b.items || []).forEach((x, i) => {
        const miss = String(x.category || '').split(/\s+/).filter((w) => w && !keys.has(w));
        if (miss.length) bad(`${p}.items.${i}.category`, `Nhóm "${miss.join(' ')}" không có trong Bộ lọc của khối (mã bộ lọc: ${[...keys].filter((k) => k !== 'all').join(', ')}).`);
      });
    }
  };

  const s = data.site;
  visit(s.header, SITE_FIELDS.header, 'site.header');
  const navKeys = s.header.nav.map((n) => n.key);
  if (navKeys.length !== SECTION_KEYS.length || !SECTION_KEYS.every((k) => navKeys.includes(k))) bad('site.header.nav', 'Thanh trên phải có đủ 7 trang mục, mỗi trang một lần.');
  const toolKeys = new Set();
  s.tools.forEach((t, i) => {
    const p = `site.tools.${i}`;
    visit(t, SITE_FIELDS.tool, p);
    if (!TOOL_KEY.test(t.key)) bad(`${p}.key`, 'Mã chỉ gồm chữ thường không dấu, số, gạch nối (tối đa 40 ký tự).');
    else if (SECTION_KEYS.includes(t.key) || t.key === 'top') bad(`${p}.key`, `Mã "${t.key}" trùng tên một trang mục hoặc từ dành riêng.`);
    else if (toolKeys.has(t.key)) bad(`${p}.key`, `Mã "${t.key}" bị trùng.`);
    toolKeys.add(t.key);
    if (!t.href) bad(`${p}.href`, 'Công cụ cần có đường dẫn.');
    else if (t.open === 'frame' && !inSite(t.href)) bad(`${p}.href`, 'Mở trong khung trang chủ chỉ nhận trang trong site (bắt đầu bằng /). Link ngoài thì chọn mở tab mới.');
    else if (t.open === 'tab' && !inSite(t.href) && !t.href.startsWith('https://')) bad(`${p}.href`, 'Đường dẫn phải bắt đầu bằng https:// hoặc /.');
  });
  visit(s.footer, SITE_FIELDS.footer, 'site.footer');
  visit(s.coffee, SITE_FIELDS.coffee, 'site.coffee');
  const c = s.coffee;
  if (!Number.isInteger(c.price) || c.price < 1000 || c.price > 10_000_000) bad('site.coffee.price', 'Giá là số nguyên từ 1.000 đến 10.000.000 đồng.');
  if (!/^\d{6,20}$/.test(c.account)) bad('site.coffee.account', 'Số tài khoản chỉ gồm 6–20 chữ số.');
  if (!/^[A-Z0-9]{2,12}$/.test(c.bankCode)) bad('site.coffee.bankCode', 'Mã ngân hàng viết hoa, không dấu (ví dụ MB, VCB).');
  if (!(c.cups.length >= 1 && c.cups.length <= 6 && c.cups.every((n) => Number.isInteger(n) && n >= 1 && n <= 99))) bad('site.coffee.cups', 'Từ 1 đến 6 mốc, mỗi mốc là số nguyên 1–99.');
  visit(s.notFound, SITE_FIELDS.notFound, 'site.notFound');

  for (const [key, pg] of Object.entries(data.pages)) {
    const p = `pages.${key}`;
    visit(pg.meta, SITE_FIELDS.meta, `${p}.meta`);
    const title = String(pg.meta.title || '').trim();
    if (!title || len(title) > MAX_TITLE) bad(`${p}.meta.title`, `Tiêu đề trang cần có, tối đa ${MAX_TITLE} ký tự.`);
    if (len(pg.meta.description || '') > MAX_DESC) bad(`${p}.meta.description`, `Mô tả trang tối đa ${MAX_DESC} ký tự.`);
    if (own(PAGE_TEXTS, key)) visit(pg.text, PAGE_TEXTS[key].fields, `${p}.text`);
    ids = new Set(); count = {};
    (pg.blocks || []).forEach((b, i) => block(b, `${p}.blocks.${i}`));
    for (const t of ONE_A_PAGE) if (count[t] > 1) bad(`${p}.blocks`, `Mỗi trang chỉ có một khối "${BLOCK_TYPES[t].label}".`);
  }
  const r = data.redirects;
  if (r !== undefined) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) bad('redirects', 'Danh sách chuyển hướng mã không hợp lệ.');
    else {
      const lines = Object.entries(r);
      if (lines.length > MAX_REDIRECTS) bad('redirects', `Tối đa ${MAX_REDIRECTS} chuyển hướng mã.`);
      const live = new Set([...toolKeys, ...SECTION_KEYS, 'top']);
      const items = (page, blocks) => { for (const b of blocks || []) { if (b.type === 'projects' || b.type === 'articles') (b.items || []).forEach((x) => live.add(`${page}/${x.key}`)); items(page, b.blocks); } };
      for (const [page, pg] of Object.entries(data.pages)) items(page, pg.blocks);
      for (const [from, to] of lines) {
        if (live.has(from)) bad(`redirects.${from}`, `Mã "${from}" đang được dùng nên không thể chuyển hướng: xóa dòng này trong Chuyển hướng mã.`);
        else if (own(r, to)) bad(`redirects.${from}`, `"${from}" chuyển tới "${to}", mà "${to}" cũng là mã cũ: trỏ thẳng tới mã đang dùng.`);
        if (!HASH_CODE.test(from) || typeof to !== 'string' || !HASH_CODE.test(to) || from === to) bad(`redirects.${from}`, `Chuyển hướng "${from}" → "${to}" không hợp lệ: chỉ a-z, 0-9, - và _, dạng mã hoặc trang/mã, và khác nhau.`);
      }
    }
  }
  return out;
}
