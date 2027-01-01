// Which file of public/ is built how. paths: the addresses the Worker sees for it (Cloudflare serves /x and /x.html,
// /tools/a/ and /tools/a/index.html). base: prefix that turns a site path ("", "tools/pdf-pro/") into the link the file
// uses today, so the static files keep working on a plain local server. self: the tool's own folder, linked as "./".
// shell: a page of its own with the look of index.html (spinning logo, floating footer, wide coffee window).
// bareHeader: the header holds the logo and the light/dark button only, no menu.
// offWithTool: the page answers 404 while no tool shown in the menu opens it (src/index.js); the file stays, showing the tool brings it back.
// metaTags: the head tags of the page that carry its text (a page without a tag keeps going without it)
const section = (file, page, metaTags = ['title', 'og']) => ({ file: `src/${file}.html`, paths: [`/src/${file}`, `/src/${file}.html`], page, variant: 'section', base: '../', metaTags });
const FULL = ['title', 'description', 'og'];
const tool = (dir, page, extra = {}) => ({ file: `tools/${dir}/index.html`, paths: [`/tools/${dir}/`, `/tools/${dir}/index.html`], page, variant: 'page', base: '../../', self: `tools/${dir}/`, metaTags: FULL, ...extra });

export const ROUTES = [
  { file: 'index.html', paths: ['/', '/index.html'], page: 'home', variant: 'home', base: '', metaTags: FULL },
  { file: '404.html', paths: ['/404.html'], page: '404', variant: 'page', base: '/', coffeeH: 'h2', metaTags: ['title'] },
  section('trang-chu', 'gioi-thieu', ['title']),
  section('nang-luc', 'nang-luc'),
  section('hanh-trinh', 'hanh-trinh'),
  section('du-an', 'du-an'),
  section('dich-vu', 'dich-vu'),
  section('goc-chia-se', 'ghi-chu'),
  section('lien-he', 'lien-he'),
  tool('ho-tro-tai', 'video', { offWithTool: true }),
  tool('pdf-pro', 'pdf-pro'),
  tool('tien-ich-tra-cuu-vbhc', 'tien-ich'),
  tool('doc-van-ban', 'doc-van-ban'),
  tool('tao-ma-qr', 'tao-ma-qr'),
  tool('studio-xu-ly-anh-pro', 'studio', { variant: 'studio', coffeeH: 'h2' }),
  { file: 'src/huong-dan-su-dung.html', paths: ['/src/huong-dan-su-dung', '/src/huong-dan-su-dung.html'], page: 'huong-dan', variant: 'studio', base: '../', metaTags: FULL },
  { file: 'update-qlvb/index.html', paths: ['/update-qlvb/', '/update-qlvb/index.html'], page: 'update-qlvb', variant: 'page', shell: true, base: '../', metaTags: FULL }, // the document software prints this address: keep it
  { file: 'nhac-het-gio/index.html', paths: ['/nhac-het-gio/', '/nhac-het-gio/index.html'], page: 'nhac-het-gio', variant: 'page', shell: true, bareHeader: true, base: '../', metaTags: FULL },
  { file: 'tin/index.html', paths: ['/tin/', '/tin/index.html'], page: 'tin', variant: 'page', shell: true, base: '../', metaTags: FULL },
];

const BY_PATH = new Map(ROUTES.flatMap((r) => r.paths.map((p) => [p, r])));
const NOT_FOUND = ROUTES[1];
// /tin/<slug>: one news article, built from the file of /tin/ (src/news/pages.js finds the article)
const ARTICLE = { ...BY_PATH.get('/tin/'), article: true };

// the route of a served page; any 404 answer is the 404 page
export function routeFor(pathname, status) {
  if (status === 404) return NOT_FOUND;
  return BY_PATH.get(pathname) || (/^\/tin\/[a-z0-9-]+$/.test(pathname) ? ARTICLE : null);
}

// link from this file to a site path without the leading "/" ("" = the home page, "#du-an", "tools/pdf-pro/")
// a tool page links its sibling tools as ../<dir>/, like the files always did
export function link(route, target) {
  if (!route.self) return route.base + target || './';
  if (target === route.self) return './';
  return target.startsWith('tools/') ? '../' + target.slice(6) : route.base + target;
}

// the home frame opens PDF Pro and the data tool, which use the camera: a page that turns it off turns it off for its frames too
export const HOME_PERMISSIONS = 'camera=(self), microphone=(), geolocation=(), payment=()';
