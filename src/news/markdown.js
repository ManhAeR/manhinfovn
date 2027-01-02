// The small Markdown of news articles: ![words](/tep/…) pictures on a line of their own ("Ảnh: …" on the next line says where one comes from), ## and ### headings, - and 1. lists, > quotes, ``` code, **bold**, `code`, [text](https://… or /tin/…).
// Every piece of text is escaped first; the only tags in the result are the ones written here.
import { esc } from '../render/util.js';
import { UPLOAD_IMAGE } from '../render/images.js';

const PICTURE = /^!\[([^\[\]]*)\]\(([^()\s]*)\)$/;
const CODE = /^[ \t]*```.*$/m; // may stand under a step of a list
const lines = (src) => String(src ?? '').replace(/\r\n?/g, '\n');
// the pictures of a text, and the words of its ## headings (as typed), outside code
export const pictures = (src) => lines(src).split(CODE).filter((_, i) => i % 2 === 0).flatMap((p) => p.split('\n').map((l) => PICTURE.exec(l.trim())).filter(Boolean)).map(([, alt, href]) => ({ alt: alt.trim(), href, ok: UPLOAD_IMAGE.test(href) }));
export const headings = (src) => lines(src).split(CODE).filter((_, i) => i % 2 === 0).flatMap((p) => p.split('\n').map((l) => /^#{1,2} (.*)$/.exec(l.trim())?.[1]).filter(Boolean));

// code spans are cut out before the rest, so ** or [ ] inside them stay as typed
const inline = (s) => s.split(/(`[^`\n]+`)/).map((part, i) => (i % 2 ? `<code>${esc(part.slice(1, -1))}</code>` : esc(part)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(/\[([^\[\]]+)\]\((https:\/\/(?:[^\s()<>]|\([^\s()<>]*\))+)\)/g, (m, text, url) => (/&quot;|&#39;/.test(url) ? m : `<a href="${url}" target="_blank" rel="noopener nofollow">${text}</a>`))
  .replace(/\[([^\[\]]+)\]\((\/tin\/[a-z0-9-]+)\)/g, '<a href="$2">$1</a>')
  .replace(/\n/g, '<br>'))).join('');

const list = (tag, lines, mark) => `<${tag}>${lines.map((l) => `<li>${inline(l.replace(mark, ''))}</li>`).join('')}</${tag}>`;

export function markdown(src) {
  const out = [];
  let section = 0; // the ## headings are numbered, for the contents of a long article
  lines(src).split(CODE).forEach((part, i) => {
    if (i % 2) { out.push(`<pre><code>${esc(part.replace(/^\n|\n$/g, ''))}</code></pre>`); return; }
    // a heading, a list or a quote may follow a paragraph without an empty line between them
    const kind = (l) => (/^#{1,6} /.test(l) ? 'h' : PICTURE.test(l) && UPLOAD_IMAGE.test(PICTURE.exec(l)[2]) ? 'img' : /^[-*] /.test(l) ? 'ul' : /^\d+[.)] /.test(l) ? 'ol' : /^> ?/.test(l) ? 'q' : 'p');
    for (const block of part.split(/\n\s*\n/)) {
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const k = kind(run[0]);
        if (k === 'ul') out.push(list('ul', run, /^[-*] /));
        else if (k === 'ol') out.push(list('ol', run, /^\d+[.)] /).replace('<ol>', () => { const n = /^\d+/.exec(run[0])[0]; return n === '1' ? '<ol>' : `<ol start="${n}">`; })); // a blank line or a command between two steps starts a new list
        else if (k === 'q') out.push(`<blockquote><p>${inline(run.map((l) => l.replace(/^> ?/, '')).join('\n'))}</p></blockquote>`);
        else out.push(`<p>${inline(run.join('\n'))}</p>`);
        run = [];
      };
      for (const [i, l] of block.split('\n').map((x) => x.trim()).filter(Boolean).entries()) {
        const k = kind(l);
        // "Ảnh: …" right under a picture says where it comes from
        if (i && k === 'p' && !run.length && l.startsWith('Ảnh: ') && out.at(-1).startsWith('<figure>')) { out.push(out.pop().replace(/<\/figcaption><\/figure>$/, () => `<small>${inline(l)}</small></figcaption></figure>`)); continue; }
        if (run.length && kind(run[0]) !== k) flush();
        if (k === 'h') { const level = /^#{1,2} /.test(l) ? 2 : 3; out.push(`<h${level}${level === 2 ? ` id="muc-${++section}"` : ''}>${inline(l.replace(/^#+ /, ''))}</h${level}>`); }
        else if (k === 'img') { const [, alt, href] = PICTURE.exec(l); out.push(`<figure><img src="${esc(href)}" alt="${esc(alt)}" loading="lazy"><figcaption>${esc(alt)}</figcaption></figure>`); }
        else run.push(l);
      }
      flush();
    }
  });
  return out.join('\n');
}

export const readMinutes = (body) => Math.max(1, Math.round(String(body || '').split(/\s+/).filter(Boolean).length / 200));
