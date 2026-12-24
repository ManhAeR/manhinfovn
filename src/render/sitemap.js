// /sitemap.xml from content: home, the visible tools that live on this site, the Studio guide and the document software
import { esc } from './util.js';

const ORIGIN = 'https://manh.info.vn';
const inSite = (h) => /^\/(?![/\\])/.test(String(h || ''));
const day = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) ? d : '');

export function sitemapXml(data) {
  const tools = (data.site.tools || []).filter((t) => !t.hidden && inSite(t.href));
  const studio = (data.site.tools || []).find((t) => String(t.href).startsWith('/tools/studio-xu-ly-anh-pro'));
  const urls = [
    ['/home', data.pages.home.updatedAt],
    ...[...new Map(tools.map((t) => [t.href, [t.href, t.updatedAt]])).values()], // two tools on one page: one entry
    ...(studio && !studio.hidden ? [['/src/huong-dan-su-dung', studio.updatedAt]] : []), // the guide is Studio's: it changes and goes with it
    ['/update-qlvb/'],
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, d]) => `  <url><loc>${esc(ORIGIN + p)}</loc>${day(d) ? `<lastmod>${day(d)}</lastmod>` : ''}</url>`).join('\n')}
</urlset>
`;
}
