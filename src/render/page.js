// Builds a page: every <!--c:name-->…<!--/c:name--> region of the file is replaced with HTML made from the content.
// One function for the Worker (each request) and scripts/sync-static.mjs (the files in public/).
import { renderHeader, renderFooter, renderCoffee, renderMeta, renderNotFound, renderOtherTools } from './chrome.js';
import { ROUTES } from './routes.js';
import { renderBlocks, renderProjectModal, renderArticleModal } from './blocks.js';
import { textRegions } from './texts.js';
import { renderNews, renderNewsHead } from './news.js';
import { jsonScript, inSite } from './util.js';
import { withoutHiddenTools } from '../../public/js/admin-lib.js';

// Regions whose markers are missing, repeated or out of order are left as they are: a page edited by hand never gets cut in the wrong place.
export function spliceRegions(html, renderers) {
  let out = html;
  for (const [name, render] of Object.entries(renderers)) {
    const open = `<!--c:${name}-->`, close = `<!--/c:${name}-->`;
    const a = out.indexOf(open), b = out.indexOf(close);
    if (a < 0 && b < 0) continue;
    if (a < 0 || b < a || out.indexOf(open, a + 1) >= 0 || out.indexOf(close, b + 1) >= 0) {
      console.error(`render: markers of region "${name}" are broken, region left as is`);
      continue;
    }
    out = out.slice(0, a + open.length) + render() + out.slice(b);
  }
  return out;
}

// stands for the version of the document software in any text of the content; src/qlvb-version.js finds the number
export const QLVB_TOKEN = '{phien-ban-qlvb}';

// stands for the number of projects shown on the web, in any text of the content
const PROJECTS_TOKEN = '{so-du-an}';
const projectCount = (data) => Object.values(data.pages).flatMap((p) => blocksOfType(p, 'projects')).flatMap((b) => (b.items || []).filter((x) => !x.hidden)).length;

// the regions every route may have; a file without a region's markers simply keeps that part as it is
// qlvb: the version to show; the static files (and a visit while GitHub is down) say "mới nhất"
export function renderHtml(html, route, data, qlvb = 'mới nhất') {
  data = withoutHiddenTools(data); // a hidden tool's cards and buttons are not shown
  return spliceRegions(html, {
    meta: () => renderMeta(data, route),
    data: () => jsonScript('site-data', siteData(route, data)),
    header: () => renderHeader(data, route),
    footer: () => renderFooter(data, route),
    coffee: () => renderCoffee(data, route),
    othertools: () => renderOtherTools(data, route),
    notfound: () => renderNotFound(data, route),
    blocks: () => renderBlocks(data.pages[route.page], { route, data, page: data.pages[route.page] }),
    modals: () => renderModals(data.pages[route.page]),
    news: () => renderNews(data, route),
    newshead: () => renderNewsHead(data),
    ...textRegions(route.page, data.pages[route.page]?.text),
  }).replaceAll(QLVB_TOKEN, qlvb).replaceAll(PROJECTS_TOKEN, () => projectCount(data));
}

// #<key> of index.html → the page its frame loads: every section page (hidden from the menu too, so old links still open)
// and every tool shown in the frame (a tool named like a section never replaces it)
export function homePages(data) {
  const pages = {};
  for (const r of ROUTES) if (r.variant === 'section') pages[r.page] = r.file;
  for (const t of data.site.tools) if (!t.hidden && t.open === 'frame' && inSite(t.href) && !Object.hasOwn(pages, t.key)) pages[t.key] = t.href.slice(1);
  return pages;
}

// the detail windows of a section page: one per projects or articles block (also inside a column group)
const blocksOfType = (page, type) => (page?.blocks || []).filter((b) => b && !b.hidden).flatMap((b) => (b.type === type ? [b] : blocksOfType(b, type)));
function renderModals(page) {
  return blocksOfType(page, 'projects').map(renderProjectModal).join('') + blocksOfType(page, 'articles').map(renderArticleModal).join('');
}

// what js/main.js and js/home.js read from <script id="site-data">
export function siteData(route, data) {
  const out = { homePages: homePages(data), coffee: data.site.coffee, email: data.site.footer.email, owner: data.site.footer.owner };
  if (route.variant === 'home' && data.redirects && Object.keys(data.redirects).length) out.redirects = data.redirects; // renamed codes, js/main.js
  if (route.variant === 'home' && data.news) out.news = true; // the plain address shows the news, not the frame: js/main.js, js/home.js
  const page = route.variant === 'section' ? data.pages[route.page] : null;
  const projects = blocksOfType(page, 'projects').flatMap((b) => (b.items || []).filter((x) => !x.hidden));
  if (projects.length) out.projects = Object.fromEntries(projects.map((x) => [x.key, x.detail]));
  const articles = blocksOfType(page, 'articles').flatMap((b) => (b.items || []).filter((x) => !x.hidden));
  if (articles.length) out.articles = Object.fromEntries(articles.map((x) => [x.key, { category: x.category, meta: [x.date, x.readTime].filter(Boolean).join(' • '), title: x.title, paragraphs: x.paragraphs || [] }]));
  return out;
}
