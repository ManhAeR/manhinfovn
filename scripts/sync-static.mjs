// Rebuilds the marked regions of the pages in public/ from content/default.json (src/render/*), so the static files
// are exactly what the Worker serves when nothing was saved in the admin page.
//   node scripts/sync-static.mjs           write files whose only change is layout of the markup (line breaks, indentation)
//   node scripts/sync-static.mjs --check   write nothing; exit 1 if any file would change
//   node scripts/sync-static.mjs --force   also write files whose text or tags change (after checking the page in a browser)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderHtml } from '../src/render/page.js';
import { ROUTES } from '../src/render/routes.js';
import { DEFAULT } from '../src/content.js';

const pub = fileURLToPath(new URL('../public/', import.meta.url));
const check = process.argv.includes('--check'), force = process.argv.includes('--force');
// same page for the browser: comments dropped (but the region markers), runs of white space are one space, white space between two tags is nothing
export const norm = (s) => s.replace(/<!--(?!\/?c:)[\s\S]*?-->/g, '').replace(/\s+/g, ' ').replace(/> </g, '><').trim();

let changed = 0, blocked = 0;
for (const r of ROUTES) {
  const raw = readFileSync(pub + r.file, 'utf8');
  const crlf = raw.includes('\r\n');
  const old = raw.replace(/\r/g, '');
  const out = renderHtml(old, r, DEFAULT);
  if (out === old) continue;
  changed++;
  const a = norm(old), b = norm(out);
  let note = 'chỉ đổi cách xuống dòng/thụt lề';
  if (a !== b) {
    let i = 0; while (a[i] === b[i]) i++;
    note = `KHÁC SAU CHUẨN HÓA tại ký tự ${i}:\n    cũ: …${a.slice(Math.max(0, i - 40), i + 80)}\n    mới: …${b.slice(Math.max(0, i - 40), i + 80)}`;
    if (!force) blocked++;
  }
  console.log(`${r.file}: ${note}`);
  if (!check && (a === b || force)) writeFileSync(pub + r.file, crlf ? out.replace(/\n/g, '\r\n') : out);
}
if (check) { console.log(changed ? `${changed} tệp sẽ đổi` : 'mọi tệp đã khớp default.json'); process.exit(changed ? 1 : 0); }
if (blocked) { console.log(`${blocked} tệp khác sau chuẩn hóa nên chưa ghi (xem trên trình duyệt rồi chạy lại với --force)`); process.exit(1); }
console.log(changed ? `đã ghi ${changed} tệp` : 'mọi tệp đã khớp default.json');
