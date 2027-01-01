// What the admin page may edit, and in what form: the block fields (src/render/blocks.js) plus the site parts below.
// schema() is sent to the admin page, which builds its forms from it; shapeProblems() checks that content matches it.
// Field kinds are listed in blocks.js; "choice" picks one of options; readonly fields are shown but not editable.
import { BLOCK_TYPES, ACCENTS, SPAN } from '../render/blocks.js';
import { SVGS, PICTURES, ILLUSTRATIONS, svgIcon } from '../render/svgs.js';
import { SECTION_KEYS } from '../content.js';
import { ROUTES } from '../render/routes.js';
import { PAGE_TEXTS } from '../render/texts.js';
import { OG_IMAGES } from '../render/images.js';
import ICON_NAMES from '../render/icon-names.json' with { type: 'json' };

const t = (name, label) => ({ name, kind: 'text', ...(label ? { label } : {}) });
const btn = [t('label'), { name: 'icon', kind: 'icon' }, { name: 'href', kind: 'href' }];

export const MAX_TITLE = 80, MAX_DESC = 200;

export const SITE_FIELDS = {
  header: [
    t('brand', 'Tên thương hiệu'), t('brandAccent', 'Phần tô màu của tên'), t('tagline', 'Dòng phụ'),
    t('navLabel', 'Tên vùng menu (cho trình đọc màn hình)'), t('themeTitle', 'Lời nhắc nút Sáng/Tối'), t('menuTitle', 'Lời nhắc nút menu điện thoại'),
    { name: 'nav', kind: 'list', label: 'Mục trên thanh trên', fixed: true, fields: [{ ...t('key', 'Mã trang'), readonly: true }, t('label'), { name: 'icon', kind: 'icon' }] },
    { name: 'toolsMenu', kind: 'group', label: 'Nút Công cụ', fields: [t('label'), { name: 'icon', kind: 'icon' }, { name: 'after', kind: 'choice', label: 'Đứng sau mục', options: SECTION_KEYS }] },
  ],
  tool: [
    t('key', 'Mã (địa chỉ /#mã)'), t('name', 'Tên'), t('desc'), { name: 'icon', kind: 'icon' }, { name: 'href', kind: 'href', label: 'Đường dẫn' },
    { name: 'open', kind: 'choice', label: 'Cách mở', options: ['frame', 'tab'] }, { ...t('updatedAt', 'Cập nhật lần cuối'), readonly: true },
  ],
  footer: [
    t('coffeeButton', 'Nhãn nút Mời cà phê'), t('coffeeHint', 'Lời nhắc nút Mời cà phê'), t('copyright', 'Dòng bản quyền'), t('owner', 'Tên hiển thị'), t('fullName', 'Họ tên'),
    t('intro'), t('email'), { name: 'website', kind: 'href', label: 'Link website' }, t('websiteTitle', 'Lời nhắc link website'),
    { name: 'github', kind: 'href', label: 'Link GitHub' }, t('githubInfo', 'Lời nhắc link GitHub'), { name: 'social', kind: 'href', label: 'Link mạng xã hội' },
    t('socialLabel', 'Tên mạng xã hội'), t('socialTitle', 'Lời nhắc mạng xã hội'), t('socialInfo', 'Ghi chú mạng xã hội'), t('shareLabel', 'Nhãn nút Chia sẻ'), t('topLabel', 'Nhãn nút Lên đầu trang'),
  ],
  coffee: [
    { name: 'price', kind: 'number', label: 'Giá một ly (đồng)' }, t('bankCode', 'Mã ngân hàng (VietQR)'), t('bankShort', 'Tên ngân hàng ngắn'), t('bankName', 'Tên ngân hàng đầy đủ'),
    t('account', 'Số tài khoản'), t('holder', 'Chủ tài khoản (không dấu)'), t('note', 'Nội dung chuyển khoản ({cups} = số ly)'),
    { name: 'cups', kind: 'list', label: 'Các mốc số ly', fields: [{ name: '', kind: 'number' }] },
    t('badge'), t('title'), t('studioTitle', 'Tiêu đề trong Studio'), t('cupsText', 'Dòng số ly ({cups} = số ly)'), { name: 'invite', kind: 'rich', label: 'Lời mời' }, t('thanks', 'Lời cảm ơn'),
    { name: 'labels', kind: 'group', label: 'Nhãn trong cửa sổ', fields: ['amount', 'bank', 'holder', 'account', 'note', 'noteShort', 'other', 'cup', 'copy', 'done', 'close'].map((n) => t(n)) },
    t('doneToast', 'Báo khi bấm Hoàn tất'), t('noteToast', 'Báo khi sao chép nội dung'),
  ],
  notFound: [
    t('code', 'Mã lỗi'), t('title'), t('message', 'Lời nhắn'),
    { name: 'buttons', kind: 'list', fields: [...btn, { name: 'primary', kind: 'bool', label: 'Nút chính' }] },
  ],
  meta: [{ ...t('title', 'Tiêu đề trình duyệt'), max: MAX_TITLE }, { ...t('description', 'Mô tả (Google, Facebook, Zalo)'), max: MAX_DESC }, { name: 'image', kind: 'image', label: 'Ảnh khi chia sẻ link', options: OG_IMAGES, size: [1200, 630] }, t('imageAlt', 'Mô tả ảnh chia sẻ (cho người không xem được ảnh)'), t('siteName', 'Tên site khi chia sẻ link (dùng cho mọi trang)')],
};

// the pages without a section of their own in the admin menu
const PAGE_NAMES = { home: 'Trang chủ', tin: 'Tin công nghệ', 404: 'Trang 404', studio: 'Studio ảnh', 'pdf-pro': 'PDF Pro', 'tien-ich': 'Dữ liệu hành chính', 'doc-van-ban': 'Đọc văn bản', 'tao-ma-qr': 'Tạo mã QR', video: 'Hỗ trợ tải video', 'huong-dan': 'Hướng dẫn sử dụng', 'update-qlvb': 'Quản lý văn bản đến', 'nhac-het-gio': 'Nhắc hết giờ làm việc' };
// every page with the head fields it carries: a field its head has no tag for would change nothing
const titles = () => [...ROUTES].sort((a, b) => (a.page === '404') - (b.page === '404')).map((r) => ({
  page: r.page, name: PAGE_NAMES[r.page] || '', path: r.variant === 'section' ? `/#${r.page}` : r.paths[0], ...(r.variant === 'section' ? { file: r.file } : {}),
  fields: SITE_FIELDS.meta.filter((f) => r.metaTags.includes(f.name) || (r.metaTags.includes('og') && (f.name !== 'siteName' || r.page === 'home'))),
}));

// labels by field name, for fields without their own
export const LABELS = {
  a: 'Câu trả lời', accent: 'Màu nhấn', account: 'Số tài khoản', amount: 'Số tiền', author: 'Tác giả', authorLabel: 'Nhãn tác giả', avatar: 'Ảnh đại diện', badge: 'Huy hiệu',
  badgeTitle: 'Lời nhắc huy hiệu', bank: 'Ngân hàng', blocks: 'Các khối bên trong', buttonLabel: 'Nhãn nút', buttons: 'Các nút', category: 'Nhóm',
  close: 'Nút Đóng', closeLabel: 'Nhãn nút Đóng', contact: 'Ô liên hệ', copy: 'Nút Copy', copyLabel: 'Nhãn nút sao chép', copyToast: 'Báo khi sao chép',
  cup: 'Chữ "ly"', date: 'Ngày', desc: 'Mô tả', detail: 'Cửa sổ chi tiết', detailIcon: 'Biểu tượng nút chi tiết', detailLabel: 'Nhãn nút chi tiết',
  done: 'Nút Hoàn tất', downloadLabel: 'Nhãn nút tải thẳng (trống: Tải về)', email: 'Email', emailLabel: 'Nhãn email', emoji: 'Emoji', eyebrow: 'Dòng nhỏ trên tiêu đề', featured: 'Thẻ lớn',
  features: 'Tính năng', file: 'Tệp tải thẳng (ví dụ /mau-bieu/ten-tep.xlsx; trống: nút mở form liên hệ)', featuresTitle: 'Tiêu đề phần tính năng', filters: 'Nhóm lọc', greeting: 'Lời chào', groups: 'Nhóm', holder: 'Chủ tài khoản',
  href: 'Liên kết', icon: 'Biểu tượng', illustration: 'Hình minh họa', imageRight: 'Hình bên phải', intro: 'Đoạn giới thiệu', items: 'Các mục',
  key: 'Mã', label: 'Nhãn', labels: 'Nhãn các ô', layout: 'Kiểu hiển thị', level: 'Mức (%)', link: 'Nút liên kết', message: 'Lời nhắn',
  name: 'Tên', nickname: 'Biệt danh', note: 'Ghi chú', noteShort: 'Nội dung (ngắn)', open: 'Mở sẵn', other: 'Nút Khác', paragraphs: 'Các đoạn',
  pillars: 'Trụ cột', place: 'Nơi ở', placeIcon: 'Biểu tượng nơi ở', placeNote: 'Ghi chú nơi ở', placeholders: 'Chữ gợi ý trong ô', q: 'Câu hỏi',
  readLabel: 'Nhãn nút đọc', readTime: 'Thời gian đọc', role: 'Chức danh', status: 'Trạng thái', submitLabel: 'Nhãn nút gửi',
  successTitle: 'Tiêu đề khi gửi xong', summary: 'Tóm tắt', tag: 'Nhãn', tagAccent: 'Màu nhãn', tags: 'Thẻ', target: 'Mở ở', title: 'Tiêu đề',
  toast: 'Báo sau khi bấm', topic: 'Chủ đề liên hệ điền sẵn', topics: 'Danh sách chủ đề', value: 'Con số', year: 'Năm', yearNote: 'Ghi chú năm',
};

export const ONE_A_PAGE = ['projects', 'articles', 'contactForm', 'faq']; // their scripts look for one of each on a page

export function schema() {
  return {
    blocks: Object.fromEntries(Object.entries(BLOCK_TYPES).map(([type, b]) => [type, { label: b.label, fields: b.fields }])),
    site: SITE_FIELDS,
    titles: titles(),
    texts: Object.fromEntries(Object.entries(PAGE_TEXTS).map(([page, x]) => [page, x.fields])),
    labels: LABELS,
    choices: {
      icons: ICON_NAMES, svgIcons: Object.keys(SVGS).map((n) => 'svg:' + n), accents: Object.keys(ACCENTS),
      illustrations: [...Object.keys(PICTURES), ...Object.keys(ILLUSTRATIONS)], widths: Object.keys(SPAN.md).map(Number), sections: SECTION_KEYS, oneAPage: ONE_A_PAGE,
    },
    // thumbnails beside the pickers (the site's own drawings; Lucide icons are drawn by js/vendor/lucide.min.js)
    previews: {
      svgIcons: Object.fromEntries(Object.keys(SVGS).map((n) => ['svg:' + n, svgIcon(n, 'w-full h-full')])),
      illustrations: { ...Object.fromEntries(Object.entries(PICTURES).map(([n, svg]) => [n, { bg: '', svg }])), ...ILLUSTRATIONS },
      accents: Object.fromEntries(Object.entries(ACCENTS).map(([n, a]) => [n, { bullet: a.bullet, pale: a.pale }])), // class names only
    },
  };
}

const WANT = { list: 'array', blocks: 'array', group: 'object', bool: 'boolean', number: 'number' };

// every value outside the fields, or of the wrong kind; "where" names the part, e.g. "footer.la: no field"
export function shapeProblems(data) {
  const problems = [];
  const walk = (obj, fields, where, extra = []) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) { problems.push(`${where}: not an object`); return; }
    const names = new Set(fields.map((f) => f.name));
    for (const k of Object.keys(obj)) if (!extra.includes(k) && !names.has(k)) problems.push(`${where}.${k}: no field`);
    if ('hidden' in obj && typeof obj.hidden !== 'boolean') problems.push(`${where}.hidden: bool but ${typeof obj.hidden}`);
    for (const f of fields) {
      const v = obj[f.name];
      if (v === undefined) continue;
      const shape = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
      if (shape !== (WANT[f.kind] || 'string')) { problems.push(`${where}.${f.name}: ${f.kind} but ${shape}`); continue; }
      if (f.kind === 'group') walk(v, f.fields, `${where}.${f.name}`);
      if (f.kind === 'list' && f.fields?.[0]?.name) v.forEach((it) => walk(it, f.fields, `${where}.${f.name}[]`, ['hidden']));
      if (f.kind === 'list' && !f.fields?.[0]?.name) v.forEach((it) => { if (typeof it !== (WANT[f.fields?.[0]?.kind] || 'string')) problems.push(`${where}.${f.name}[]: ${typeof it}`); });
      if (f.kind === 'blocks') v.forEach((ib) => block(ib, `${where}>`));
    }
  };
  const block = (b, pre = '') => {
    const type = b && Object.hasOwn(BLOCK_TYPES, b.type) ? b.type : null;
    if (!type) { problems.push(`${pre}block: unknown type ${b && b.type}`); return; }
    walk(b, BLOCK_TYPES[type].fields, pre + type, ['id', 'type', 'width', 'hidden']);
  };
  const s = data.site;
  walk(s.header, SITE_FIELDS.header, 'header');
  s.tools.forEach((x) => walk(x, SITE_FIELDS.tool, 'tools[]', ['hidden']));
  walk(s.footer, SITE_FIELDS.footer, 'footer');
  walk(s.coffee, SITE_FIELDS.coffee, 'coffee');
  walk(s.notFound, SITE_FIELDS.notFound, 'notFound');
  for (const [key, pg] of Object.entries(data.pages)) {
    walk(pg.meta, SITE_FIELDS.meta, `${key}.meta`);
    if (Object.hasOwn(PAGE_TEXTS, key)) walk(pg.text, PAGE_TEXTS[key].fields, `${key}.text`);
    for (const b of pg.blocks || []) block(b);
  }
  return problems;
}
