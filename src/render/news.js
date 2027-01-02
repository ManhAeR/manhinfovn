// The news pages: the list (/tin/), one article (/tin/<slug>), the news part of the home page, /rss.xml.
// data.news is put there by src/news/pages.js; without it (static files, no article yet) the list says so and the home page has no news.
import { esc, jsonScript } from './util.js';
import { icon } from './icon.js';
import { CATEGORIES, MAX_SOURCES } from '../news/validate.js';
import { routeFor } from './routes.js';
import { markdown, headings, readMinutes } from '../news/markdown.js';

const ORIGIN = 'https://manh.info.vn';
export const PAGE_SIZE = 10;
const cat = (key) => (Object.hasOwn(CATEGORIES, key) ? CATEGORIES[key] : { name: key, icon: 'newspaper' });
const vnTime = (iso) => new Date(Date.parse(iso) + 7 * 3600e3).toISOString().replace(/^(\d+)-(\d+)-(\d+)T(\d+:\d+).*/, '$4, $3/$2/$1');
const listPath = ({ category, q, tag, page }) => {
  const s = new URLSearchParams(Object.entries({ tim: q, the: tag, 'chu-de': category, trang: page > 1 ? page : '' }).filter(([, v]) => v)).toString();
  return 'tin/' + (s ? '?' + s : '');
};
const time = (iso) => `<time datetime="${esc(iso)}">${vnTime(iso)}</time>`;
// above the title: what kind of article; under it: when, and on the page of the article by whom
const meta = (x) => `<p class="tin-meta">${x.first ? `<span class="tin-pin">${icon('bookmark-plus', 'w-3.5 h-3.5')} Bài ghim</span>` : ''}<span class="tin-chip" data-cat="${esc(x.category)}">${esc(cat(x.category).name)}</span></p>`;
const byline = (a, owner) => `<p class="tin-by">${a.published_at ? `Đăng lúc ${time(a.published_at)} · ` : ''}${!a.edited_at && a.ai === 2 ? 'AI soạn và kiểm duyệt' : `${a.edited_at ? 'Chỉnh sửa' : a.ai ? 'Duyệt' : 'Viết'} bởi ${esc(owner)}`}${a.edited_at ? ` lúc ${time(a.edited_at)}` : ''}</p>`;
const cover = (x, big) => `<span class="tin-cover${big ? ' is-big' : ''}" data-cat="${esc(x.category)}" aria-hidden="true">${x.image ? `<img src="${esc(x.image)}" alt="" width="1200" height="630" loading="lazy">` : icon(cat(x.category).icon, big ? 'w-16 h-16' : 'w-10 h-10')}</span>`;

const card = (x, base, H, big) => `
        <article class="bento-card tin-card${big ? ' is-big' : ''} rounded-3xl">
          <div class="tin-card-in">
            ${cover(x, big)}
            <div class="tin-card-text">
              ${meta(x)}
              <${H} class="font-display font-bold text-slate-900 dark:text-white"><a href="${base}tin/${esc(x.slug)}">${esc(x.title)}</a></${H}>
              <p class="tin-by">${time(x.published_at)}</p>
              <p class="tin-summary text-slate-600 dark:text-slate-300">${esc(x.summary)}</p>
              <span class="tin-more text-indigo-600 dark:text-indigo-400">Xem chi tiết ${icon('arrow-right', 'w-4 h-4')}</span>
            </div>
          </div>
        </article>`;

const chips = (base, on) => `
      <nav class="tin-cats" aria-label="Chuyên mục">
        <a href="${base}tin/"${on === '' ? ' aria-current="page"' : ''}>Tất cả</a>${Object.entries(CATEGORIES).map(([k, c]) => `
        <a href="${base}${esc(listPath({ category: k }))}"${on === k ? ' aria-current="page"' : ''}>${icon(c.icon, 'w-3.5 h-3.5')} ${esc(c.name)}</a>`).join('')}
      </nav>`;

const searchBox = (base, { q = '', category = '' }) => `
        <form class="tin-search" role="search" action="${base}tin/" method="get">${category ? `
          <input type="hidden" name="chu-de" value="${esc(category)}">` : ''}
          <input type="search" name="tim" value="${esc(q)}" maxlength="100" placeholder="Tìm bài viết" aria-label="Tìm bài viết">
          <button type="submit">Tìm</button>
        </form>`;

const mostRead = (most, base) => ((most || []).length < 3 ? '' : `
      <section class="bento-card rounded-3xl tin-most" aria-labelledby="tin-most"><div class="relative z-10">
        <h2 id="tin-most" class="font-display text-xl font-bold text-slate-900 dark:text-white">Đọc nhiều</h2>
        <ol>${most.map((x) => `<li><a href="${base}tin/${esc(x.slug)}">${esc(x.title)}</a></li>`).join('')}</ol>
      </div></section>`);

const head = (data, title, on, base, n = {}) => {
  const hero = data.pages.tin.text.hero;
  return `
      <header class="tin-head">
        <h1 class="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">${esc(title || hero.title)}</h1>
        <p class="mt-2 text-slate-600 dark:text-slate-300">${esc(hero.desc)}</p>${searchBox(base, n)}${chips(base, on)}
      </header>`;
};

function pager({ page, total, category, q, tag }, base) {
  const last = Math.ceil(total / PAGE_SIZE);
  if (last < 2) return '';
  const to = (p, text, rel) => `<a href="${base}${esc(listPath({ category, q, tag, page: p }))}"${rel ? ` rel="${rel}"` : ''}${p === page ? ' aria-current="page"' : ''}>${text}</a>`;
  const near = Array.from({ length: last }, (_, i) => i + 1).filter((p) => p === 1 || p === last || Math.abs(p - page) < 2);
  return `
      <nav class="tin-pager" aria-label="Các trang">${page > 1 ? to(page - 1, 'Mới hơn', 'prev') : ''}${near.map((p, i) => (i && p - near[i - 1] > 1 ? '<span>…</span>' : '') + to(p, p)).join('')}${page < last ? to(page + 1, 'Cũ hơn', 'next') : ''}</nav>`;
}

const empty = (text) => `
      <div class="bento-card rounded-3xl p-8 text-center"><p class="relative z-10 text-slate-600 dark:text-slate-300">${esc(text)}</p></div>`;

const listTitle = (n) => (n.q ? `Tìm: ${n.q}` : n.tag ? `#${n.tag}` : n.category ? cat(n.category).name : '');

function list(data, base) {
  const n = data.news || { items: [], total: 0, page: 1, category: '' };
  const title = listTitle(n), wide = n.q || n.tag;
  return head(data, title, wide && !n.category ? null : n.category, base, n) + (wide ? `
      <p class="tin-found" role="status">${n.total ? `Có ${n.total} bài.` : `Không tìm thấy bài nào có "${esc(n.q || n.tag)}"${n.category ? ' ở chuyên mục này' : ''}.`} <a href="${base}tin/">Xem tất cả bài</a></p>` : '') + (n.items.length ? `
      <div class="tin-grid">${n.items.map((x) => card(x, base, 'h2')).join('')}
      </div>` + pager(n, base) + mostRead(n.most, base) : wide ? '' : empty('Chưa có bài viết nào ở mục này.'));
}

// the contents of a long article: three parts and three minutes, or more
function contents(a) {
  const parts = headings(a.body);
  return parts.length < 3 || readMinutes(a.body) < 3 ? '' : `
          <nav class="tin-toc" aria-labelledby="tin-toc"><p id="tin-toc" class="font-display font-bold text-slate-900 dark:text-white">Trong bài</p>
            <ol>${parts.map((t, i) => `<li><a href="#muc-${i + 1}">${esc(t.replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\((?:[^()]|\([^()]*\))*\)/g, '$1'))}</a></li>`).join('')}</ol>
          </nav>`;
}

const READER = 'tools/doc-van-ban/';

// the tool of this site an article is about, by the words of its title, summary and tags, or named three times in its text; the first line that fits wins
const word = (s) => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, 'giu');
const HELPS = [
  ['tao-ma-qr', word('mã qr|qr code')],
  ['pdf-pro', word('pdf')],
  ['tien-ich', word('cccd|căn cước|mã số thuế|bhxh|bảo hiểm xã hội|địa chỉ hành chính|lọc trùng')],
  ['doc-van-ban', word('giọng đọc|giọng nói|đọc văn bản|mp3')],
  ['studio', word('nén ảnh|ảnh thẻ|cắt ảnh|tách nền|heic|chữ ký(?! số)|chỉnh sửa ảnh|chỉnh ảnh|ảnh scan')],
];
export function toolFor(tools, a) {
  const times = (text, re) => (text.normalize('NFC').match(re) || []).length, head = [a.title, a.summary, ...a.tags].join('\n');
  const find = (fits) => HELPS.filter(([, re]) => fits(re)).map(([page]) => tools.find((t) => !t.hidden && routeFor(t.href, 200)?.page === page)).find(Boolean);
  return find((re) => times(head, re)) || find((re) => times(a.body || '', re) >= 3) || null;
}

function full(data, base) {
  const { article: a, related, older, newer } = data.news, owner = data.site.footer.owner;
  const listen = data.site.tools.some((t) => !t.hidden && routeFor(t.href, 200)?.page === 'doc-van-ban');
  const tool = toolFor(data.site.tools, a);
  const side = (x, rel, label) => (x ? `
        <a href="${base}tin/${esc(x.slug)}" rel="${rel}" class="bento-card rounded-3xl tin-side is-${rel}"><span class="relative z-10"><small>${label}</small><b class="font-display text-slate-900 dark:text-white">${esc(x.title)}</b></span></a>` : '<span></span>');
  return `
      <nav class="tin-crumbs" aria-label="Đường dẫn trang"><a href="${base || './'}">Trang chủ</a> / <a href="${base}tin/">${esc(data.pages.tin.text.hero.title)}</a> / <a href="${base}${esc(listPath({ category: a.category }))}">${esc(cat(a.category).name)}</a></nav>${a.status === 'published' ? '' : `
      <p class="tin-draft">Bản xem trước: bài này chưa hiện trên web.</p>`}
      <article class="bento-card rounded-3xl tin-article">
        <div class="relative z-10">
          ${meta(a)}
          <h1 class="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">${esc(a.title)}</h1>
          ${byline(a, owner)}
          <p class="tin-lead text-slate-700 dark:text-slate-200">${esc(a.summary)}</p>${a.image ? `
          <img class="tin-hero" src="${esc(a.image)}" alt="" width="1200" height="630">` : ''}${listen ? `
          <a class="tin-listen" data-listen href="${base}${READER}">${icon('volume-2', 'w-4 h-4')} Nghe bài</a>` : ''}${contents(a)}
          <div class="tin-body text-slate-700 dark:text-slate-200">
${markdown(a.body)}
          </div>${a.sources.length ? `
          <section class="tin-sources"><h2 class="font-display font-bold text-slate-900 dark:text-white">Nguồn tham khảo</h2>
            <ul>${a.sources.slice(0, MAX_SOURCES).map((s) => `<li><a href="${esc(s.url)}"${s.url.startsWith('/') ? '' : ' target="_blank" rel="noopener nofollow"'}>${esc(s.title)}</a></li>`).join('')}</ul>
          </section>` : ''}
          <footer class="tin-foot text-slate-500 dark:text-slate-400">
            <span>${a.ai === 2 ? 'Bài do AI soạn và kiểm duyệt.' : a.ai ? `Bài do AI soạn, ${esc(owner)} duyệt.` : `Tác giả: ${esc(owner)}`}</span>${a.tags.length ? `
            <span class="tin-tags">${a.tags.map((t) => `<a href="${base}${esc(listPath({ tag: t }))}">#${esc(t)}</a>`).join(' ')}</span>` : ''}
            <a class="tin-report" href="${base || './'}#lien-he" data-report="${esc(a.title)}">Báo bài sai</a>
            <button type="button" data-action="share">${icon('share-2', 'w-4 h-4')} Chia sẻ</button>
          </footer>
        </div>
      </article>${tool ? `
      <a class="bento-card rounded-3xl tin-tool" href="${base}${esc(tool.href.replace(/^\//, ''))}">
        <span class="relative z-10">${icon(tool.icon, 'w-6 h-6')}<span><b class="font-display text-slate-900 dark:text-white">${esc(tool.name)}</b><small>${esc(tool.desc)}</small></span><em>Dùng ngay ${icon('arrow-right', 'w-4 h-4')}</em></span>
      </a>` : ''}${older || newer ? `
      <nav class="tin-sides" aria-label="Bài trước và bài sau">${side(older, 'prev', 'Bài trước')}${side(newer, 'next', 'Bài sau')}
      </nav>` : ''}${related.length ? `
      <section aria-labelledby="tin-related"><h2 id="tin-related" class="font-display text-xl font-bold text-slate-900 dark:text-white mb-4">Bài viết liên quan</h2>
        <div class="tin-grid">${related.map((x) => card(x, base, 'h3')).join('')}
        </div>
      </section>` : ''}`;
}

// an article as the site draws it, alone: for the admin page, beside the boxes it is typed in
export const articleAlone = (data, article) => full({ ...data, news: { article, related: [] } }, '/');

// region "news" of index.html and tin/index.html
export function renderNews(data, route) {
  const base = esc(route.base);
  if (route.variant !== 'home') return (data.news?.article ? full(data, base) : list(data, base)) + '\n    ';
  if (!data.news) return '';
  const [first, ...rest] = data.news.items;
  return `
  <main id="news-home" class="tin-main max-w-6xl mx-auto px-4 sm:px-6 pt-28 pb-28 space-y-6">${head(data, '', '', base)}
      ${card(first, base, 'h2', true)}${rest.length ? `
      <div class="tin-grid">${rest.map((x) => card(x, base, 'h2')).join('')}
      </div>` : ''}${pager({ ...data.news, page: 1 }, base)}${mostRead(data.news.most, base)}
  </main>
  `;
}

// the <title>, description and share tags of a news page (src/render/chrome.js renderMeta reads them)
export function newsMeta(data) {
  const m = data.pages.tin.meta, n = data.news, owner = data.pages.home.meta.siteName || 'MạnhNT';
  const c = n.article?.category || n.category, pic = Object.hasOwn(CATEGORIES, c) ? { image: `/og/og-tin-${c}.jpg`, imageAlt: `Tin công nghệ: ${cat(c).name}` } : {};
  if (n.article) return { ...m, ...pic, ...(n.article.slug ? { image: n.article.image || `/tin/anh/${n.article.slug}.jpg`, imageAlt: n.article.title } : {}), title: `${n.article.title} — ${owner}`, description: n.article.summary };
  if (listTitle(n)) return { ...m, ...pic, title: `${listTitle(n)} — ${m.title}` };
  return n.page > 1 ? { ...m, title: `${m.title} (trang ${n.page})` } : m;
}

// region "newshead" of tin/index.html: the tags that change with the address
export function renderNewsHead(data) {
  const n = data.news, a = n?.article, url = `${ORIGIN}/${a ? 'tin/' + a.slug : listPath(n || {})}`;
  const tags = [`<link rel="canonical" href="${esc(url)}" />`, `<meta property="og:type" content="${a ? 'article' : 'website'}" />`, `<meta property="og:url" content="${esc(url)}" />`];
  if (n?.q) tags.push('<meta name="robots" content="noindex" />'); // a search is not a page of its own
  if (n) tags.push('<link rel="alternate" type="application/rss+xml" title="Tin công nghệ" href="/rss.xml" />');
  if (a) {
    const m = data.pages.tin.meta, person = { '@type': 'Person', name: data.site.footer.fullName || data.site.footer.owner, url: ORIGIN + '/' };
    tags.push(jsonScript('', {
      '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.title, description: a.summary, mainEntityOfPage: url, inLanguage: 'vi',
      image: [ORIGIN + (m.image || '/og/og-home.jpg')], datePublished: a.published_at || a.created_at, dateModified: a.edited_at || a.published_at || a.updated_at, author: person, publisher: person,
    }).replace(/^<script[^>]*>/, '<script type="application/ld+json">'));
  }
  return '\n  ' + tags.join('\n  ') + '\n  ';
}

// a control character would make the whole feed unreadable
const xml = (s) => esc(String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ''));
export function rssXml(data, items) {
  const { title, desc } = data.pages.tin.text.hero;
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>${xml(title)}</title><link>${ORIGIN}/tin/</link><description>${xml(desc)}</description><language>vi</language>
${items.map((x) => `  <item><title>${xml(x.title)}</title><link>${ORIGIN}/tin/${x.slug}</link><guid>${ORIGIN}/tin/${x.slug}</guid><pubDate>${new Date(x.published_at).toUTCString()}</pubDate><category>${xml(cat(x.category).name)}</category><description>${xml(x.summary)}</description></item>`).join('\n')}
</channel></rss>
`;
}
