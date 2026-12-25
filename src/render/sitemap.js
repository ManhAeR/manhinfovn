// /sitemap.xml from content: home, the visible tools that live on this site, the Studio guide and the document software
import { esc } from './util.js';
import { routeFor } from './routes.js';

const ORIGIN = 'https://manh.info.vn';
const inSite = (h) => /^\/(?![/\\])/.test(String(h || ''));
const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : '');

export function sitemapXml(data) {
  // the later of the tool's card and the words of its page (both stamped by src/admin/api.js)
  const latest = (path, d) => [day(d), day(data.pages[routeFor(path, 200)?.page]?.updatedAt)].sort().pop();
  const tools = (data.site.tools || []).filter((t) => !t.hidden && inSite(t.href));
  const studio = (data.site.tools || []).find((t) => String(t.href).startsWith('/tools/studio-xu-ly-anh-pro'));
  const urls = [
    ['/', data.pages.home.updatedAt],
    ...[...new Map(tools.map((t) => [t.href, [t.href, latest(t.href, t.updatedAt)]])).values()], // two tools on one page: one entry
    ...(studio && !studio.hidden ? [['/src/huong-dan-su-dung', latest('/src/huong-dan-su-dung', studio.updatedAt)]] : []), // the guide is Studio's: it changes and goes with it
    ['/update-qlvb/', latest('/update-qlvb/')],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, d]) => `  <url><loc>${esc(ORIGIN + p)}</loc>${day(d) ? `<lastmod>${day(d)}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}
