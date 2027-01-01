// Pure helpers of the admin page (/admin, js/admin.js), also imported by the Worker (src/admin/api.js, src/render/page.js, src/files.js, src/news/store.js),
// so both count and match the same way. No DOM here.

const isObj = (v) => v !== null && typeof v === 'object';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// small letters without accents: "Mật khẩu" → "mat khau"
export const fold = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

// [i, j] of the items equal in both lists, in order: the longest such run. The equal start and end are taken off first,
// so the table below covers only the part that was edited
function unchanged(a, b) {
  let A = a.map((x) => JSON.stringify(x)), B = b.map((x) => JSON.stringify(x));
  let s = 0, e = 0;
  while (s < A.length && s < B.length && A[s] === B[s]) s++;
  while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
  const start = Array.from({ length: s }, (_, i) => [i, i]), end = Array.from({ length: e }, (_, i) => [A.length - e + i, B.length - e + i]);
  A = A.slice(s, A.length - e); B = B.slice(s, B.length - e);
  const L = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  for (let i = 0, j = 0; i < A.length && j < B.length;) {
    if (A[i] === B[j]) { out.push([s + i, s + j]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  return [...start, ...out, ...end];
}

// the id of each item ("id" of a block, "key" of a project, tool…) when every item has a distinct one, else null
function ids(arr) {
  const out = arr.map((x) => (isObj(x) && !Array.isArray(x) ? (typeof x.id === 'string' ? x.id : typeof x.key === 'string' ? x.key : null) : null));
  return out.every((k) => k !== null) && new Set(out).size === out.length ? out : null;
}

// what changed from a to b: { path, kind: edit|add|remove|move, before?, after? }; lists of blocks or keyed items are
// matched by id, so moving a block is one "move" and a new item one "add" (paths of edits and adds index into b, removes into a)
export function diffContent(a, b, path = '') {
  const at = (k) => (path ? `${path}.${k}` : String(k));
  // a group, list or map that appears or goes away: its fields one by one
  if (a === undefined && isObj(b)) a = Array.isArray(b) ? [] : {};
  if (b === undefined && isObj(a)) b = Array.isArray(a) ? [] : {};
  if (Array.isArray(a) && Array.isArray(b)) {
    const ia = ids(a), ib = ids(b);
    if (ia && ib && (a.length || b.length)) {
      const out = [], adds = [], removes = [], renamed = new Set();
      ib.forEach((k, j) => {
        const i = ia.indexOf(k);
        if (i >= 0) out.push(...diffContent(a[i], b[j], at(j)));
        // a new code where an item of the same type went away: that item renamed in place
        else if (j < ia.length && !ib.includes(ia[j]) && a[j].type === b[j].type) { renamed.add(j); out.push(...diffContent(a[j], b[j], at(j))); }
        else adds.push({ path: at(j), kind: 'add', after: b[j] });
      });
      ia.forEach((k, i) => { if (!ib.includes(k) && !renamed.has(i)) removes.push({ path: at(i), kind: 'remove', before: a[i] }); });
      const kept = ia.filter((k) => ib.includes(k)), order = ib.filter((k) => ia.includes(k));
      out.push(...adds, ...removes);
      if (!same(kept, order)) out.push({ path, kind: 'move' });
      return out;
    }
    // no codes: items left as they were anchor the rest; between two anchors, items pair up by place (an edit),
    // the ones left over were taken out or put in
    const out = [];
    let pi = 0, pj = 0;
    for (const [ai, bj] of [...unchanged(a, b), [a.length, b.length]]) {
      const n = Math.min(ai - pi, bj - pj);
      for (let t = 0; t < n; t++) out.push(...diffContent(a[pi + t], b[pj + t], at(pj + t)));
      for (let i = pi + n; i < ai; i++) out.push({ path: at(i), kind: 'remove', before: a[i] });
      for (let j = pj + n; j < bj; j++) out.push({ path: at(j), kind: 'add', after: b[j] });
      pi = ai + 1; pj = bj + 1;
    }
    return out;
  }
  if (isObj(a) && isObj(b) && Array.isArray(a) === Array.isArray(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap((k) => diffContent(a[k], b[k], at(k)));
  }
  return same(a, b) ? [] : [{ path, kind: 'edit', before: a, after: b }];
}

// a backup file worth loading: the same parts of the site and pages as the content on the web, with the lists the editor walks
export function looksLikeContent(x, base) {
  const s = isObj(x) && x.site, p = isObj(x) && x.pages;
  if (!isObj(s) || !isObj(s.header) || !Array.isArray(s.header.nav) || !Array.isArray(s.tools) || !isObj(p) || Array.isArray(p)) return false;
  if (!Object.keys(base.site).every((k) => isObj(s[k]) && Array.isArray(s[k]) === Array.isArray(base.site[k]))) return false;
  return Object.keys(base.pages).every((k) => isObj(p[k]) && (!Array.isArray(base.pages[k].blocks) || Array.isArray(p[k].blocks)));
}

// a copy made before a page, a part of its texts or a field of its head could be edited takes them from base; home and the pages
// with blocks are never filled in whole: without them the copy is not one of this site. The same object when nothing is missing
export function fillPages(data, base) {
  if (!isObj(data) || !isObj(data.pages)) return data;
  if (isObj(data.site) && isObj(data.site.header) && 'logo' in data.site.header) { // the letter of the former logo: a field no more, a save would be refused
    const { logo, ...header } = data.site.header;
    data = { ...data, site: { ...data.site, header } };
  }
  if (isObj(data.site) && isObj(data.site.footer) && !('copyright' in data.site.footer)) { // the line was built from a year and a place, two fields no more
    const { year, place, ...footer } = data.site.footer;
    data = { ...data, site: { ...data.site, footer: { ...footer, copyright: base.site.footer.copyright } } };
  }
  const pages = {};
  for (const [k, b] of Object.entries(base.pages)) {
    const pg = data.pages[k];
    if (pg === undefined) { if (k !== 'home' && !b.blocks) pages[k] = structuredClone(b); continue; }
    if (!isObj(pg) || !isObj(pg.meta)) continue;
    const text = b.text && (!pg.text || (isObj(pg.text) && Object.keys(b.text).some((g) => !(g in pg.text)))), meta = Object.keys(b.meta).some((f) => !(f in pg.meta));
    if (text || meta) pages[k] = { ...pg, meta: { ...b.meta, ...pg.meta }, ...(text ? { text: { ...structuredClone(b.text), ...pg.text } } : {}) };
  }
  return Object.keys(pages).length ? { ...data, pages: { ...data.pages, ...pages } } : data;
}

// find & replace: the fields that hold names and addresses for the code, not words for readers
const MACHINE = new Set(['id', 'key', 'href', 'type', 'width', 'icon', 'accent', 'illustration', 'open', 'updatedAt', 'category', 'image', 'avatar', 'file']);
const pattern = (needle, matchCase) => new RegExp(needle.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), matchCase ? 'gu' : 'giu');
const tail = (s, n) => Array.from(s).slice(-n).join(''), head = (s, n) => Array.from(s).slice(0, n).join('');

// every match in the words of the site and its pages: { path, before, match, after } (30 characters around)
export function findText(data, needle, matchCase) {
  if (!needle) return [];
  const out = [];
  const walk = (v, path) => {
    if (typeof v === 'string') {
      v = v.normalize('NFC'); // an accent typed as a separate character (macOS) reads the same
      for (const m of v.matchAll(pattern(needle, matchCase))) out.push({ path, before: tail(v.slice(0, m.index), 30), match: m[0], after: head(v.slice(m.index + m[0].length), 30) });
    } else if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) if (!MACHINE.has(k)) walk(x, `${path}.${k}`);
    }
  };
  walk(data.site, 'site');
  walk(data.pages, 'pages');
  return out;
}

const parentOf = (data, path) => {
  const seg = path.split('.');
  let cur = data;
  for (const k of seg.slice(0, -1)) cur = isObj(cur) ? cur[k] : undefined;
  return [cur, seg[seg.length - 1]];
};

// replaces every match in the one field at path; returns how many
export function replaceText(data, path, needle, replacement, matchCase) {
  const [obj, k] = parentOf(data, path);
  if (!needle || !isObj(obj) || typeof obj[k] !== 'string') return 0;
  let n = 0;
  obj[k] = obj[k].normalize('NFC').replace(pattern(needle, matchCase), () => { n++; return replacement; });
  return n;
}

// old → new code of a /#… address (a tool "pdf-pro", or "du-an/studio" for a project on its page), kept when a code is
// renamed: earlier renames follow to the new code, and renaming back to an old code drops its line (no loop)
export function addRedirect(map, from, to) {
  if (from === to) return map;
  for (const k of Object.keys(map)) if (map[k] === from) map[k] = to;
  delete map[to];
  map[from] = to;
  for (const k of Object.keys(map)) if (map[k] === k) delete map[k];
  return map;
}

// ---------- a tool of the Tools menu and what points at it ----------
// /home: the address of the home page before it moved to /
const homeLink = (href, key) => ['/#', '/home#', 'home#'].some((p) => href === p + key || href.startsWith(`${p}${key}/`));
const pageLinks = (tool) => {
  const h = String(tool.href || '');
  if (!h.startsWith('/') || h === '/') return [h];
  const dir = h.replace(/\/(index\.html)?$/, '');
  return [h, dir, dir + '/', dir + '/index.html'];
};
export function pointsToTool(href, tool, byPage = true) {
  if (typeof href !== 'string' || !href) return false;
  return homeLink(href, tool.key) || (byPage && pageLinks(tool).includes(href));
}
// a page two tools open (a copy of a tool): links to that page belong to the other one while it is shown
const ownsPage = (data, tool, self) => !(data.site.tools || []).some((x) => x && x !== self && x.key !== tool.key && !x.hidden && pageLinks(x).includes(String(tool.href || '')));

// { path, kind } of everything on the pages and the rest of the site that points at the tool:
// item = a card, button or menu entry linking to it (an element of a list); link = a link field ({ label, href }) outside a list;
// text = words naming it (its name, its page or /#code) that someone has to rewrite by hand.
// self: the tool in data when tool is an earlier state of it (retargetTool)
export function toolRefs(data, tool, self = tool) {
  const out = [], byPage = ownsPage(data, tool, self);
  const name = String(tool.name || '').trim().toLowerCase();
  const words = [tool.href && tool.href.length > 1 && tool.href.startsWith('/') ? tool.href.toLowerCase() : null, `/#${tool.key}`, `home#${tool.key}`, Array.from(name).length >= 3 ? name : null].filter(Boolean);
  const walk = (v, path, inList) => {
    if (typeof v === 'string') {
      if (!path.endsWith('.href') && words.some((w) => v.toLowerCase().includes(w))) out.push({ path, kind: 'text' });
      return;
    }
    if (!isObj(v)) return;
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}.${i}`, true)); return; }
    const own = pointsToTool(v.href, tool, byPage), viaLink = isObj(v.link) && pointsToTool(v.link.href, tool, byPage);
    if ((own || viaLink) && inList) { out.push({ path, kind: 'item' }); return; }
    if (own) { out.push({ path, kind: 'link' }); return; }
    if (viaLink) out.push({ path: `${path}.link`, kind: 'link' });
    for (const [k, x] of Object.entries(v)) if (!(viaLink && k === 'link')) walk(x, `${path}.${k}`, false);
  };
  for (const [k, v] of Object.entries(data.site || {})) if (k !== 'tools') walk(v, `site.${k}`, false);
  walk(data.pages, 'pages', false);
  return out;
}

// takes the refs (item, link) out of data, in place; list items from the last one, so the earlier indexes still hold
export function dropToolRefs(data, refs) {
  const gone = refs.filter((r) => r.kind !== 'text').sort((a, b) => b.path.localeCompare(a.path, 'en', { numeric: true }));
  for (const r of gone) {
    const [obj, k] = parentOf(data, r.path);
    if (Array.isArray(obj)) obj.splice(+k, 1);
    else if (isObj(obj)) delete obj[k];
  }
  return gone.length;
}

// what the pages show: the content without the cards, buttons and links of hidden tools (the saved content keeps them,
// so showing the tool again brings them back); the same object when no tool is hidden
export function withoutHiddenTools(data) {
  const hidden = (data.site && Array.isArray(data.site.tools) ? data.site.tools : []).filter((t) => t && t.hidden);
  if (!hidden.length) return data;
  const copy = structuredClone(data);
  for (const t of hidden) dropToolRefs(copy, toolRefs(copy, t));
  return copy;
}

// links to a home address that got a new code ("du-an/cu" → "du-an/moi"); how many changed
export function renameHomeLinks(data, from, to) {
  let n = 0;
  const walk = (v) => {
    if (!v || typeof v !== 'object') return;
    if (typeof v.href === 'string' && homeLink(v.href, from)) { v.href = v.href.replace('#' + from, '#' + to); n++; }
    Object.values(v).forEach(walk);
  };
  walk(data.site); walk(data.pages);
  return n;
}

// a tool got a new code or page: every link to it follows (keeping what comes after /#code/); returns how many changed
export function retargetTool(data, before, after) {
  let n = 0;
  for (const r of toolRefs(data, before, after)) {
    if (r.kind === 'text') continue;
    const [obj, k] = parentOf(data, r.path);
    const v = obj && obj[k];
    const target = isObj(v) && pointsToTool(v.href, before) ? v : isObj(v) && isObj(v.link) ? v.link : null;
    if (!target) continue;
    const old = target.href;
    const next = homeLink(old, before.key) ? old.replace(`#${before.key}`, `#${after.key}`) : after.href;
    if (next !== old) { target.href = next; n++; }
  }
  return n;
}

// unsaved drafts in this browser whose tab is closed, newest first. store: localStorage; live: keys held by the tabs still open
export function leftDrafts(store, live) {
  return Object.keys(store).filter((k) => /^admin-draft(:|$)/.test(k) && !live.includes(k))
    .map((key) => { try { return { ...JSON.parse(store[key]), key }; } catch { return { key }; } }) // broken draft: ignore
    .filter((d) => d.data).sort((a, b) => b.at - a.at);
}

// an item of a list dragged in front of the one at "before" (the length of the list: to the end); returns its new place
export function moveTo(arr, from, before) {
  const to = before > from ? before - 1 : before;
  if (to !== from) arr.splice(to, 0, arr.splice(from, 1)[0]);
  return to;
}

// the field search: list of { path, where, value }; every word must be in the name or the text, hits in the name come first
export function matchFields(list, query, max = 12) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const all = (s) => words.every((w) => s.includes(w));
  const byName = [], byText = [];
  for (const x of list) { const name = fold(x.where); if (all(name)) byName.push(x); else if (all(`${name} ${fold(x.value)}`)) byText.push(x); }
  return [...byName, ...byText].slice(0, max);
}
