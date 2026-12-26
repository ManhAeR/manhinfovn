// Fetches the voice engine files of the reading tool into public/tools/doc-van-ban/giong/ (network needed, run by hand after a version change):
//   node scripts/doc-van-ban-vendor.mjs
// piper_phonemize (Piper + eSpeak NG) ships the data of ~100 languages (18 MB): only Vietnamese, and English for foreign words, are kept.
// Prints the SHA-256 of the files the page's worker checks: copy them into FILES of public/tools/doc-van-ban/giong-doc.worker.js.
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../public/tools/doc-van-ban/giong/', import.meta.url));
const SPDX = 'https://cdn.jsdelivr.net/gh/spdx/license-list-data@v3.27.0/text/';
const NPM = 'https://cdn.jsdelivr.net/npm/', PIPER = NPM + '@diffusionstudio/piper-wasm@1.0.0/build/', ORT = NPM + 'onnxruntime-web@1.31.1/dist/';
const get = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return Buffer.from(await res.arrayBuffer());
};
const [js, wasm, data, ort, ortGlue, ortWasm, lame, gpl, lgpl] = await Promise.all([PIPER + 'piper_phonemize.js', PIPER + 'piper_phonemize.wasm', PIPER + 'piper_phonemize.data',
  ORT + 'ort.wasm.min.js', ORT + 'ort-wasm-simd-threaded.mjs', ORT + 'ort-wasm-simd-threaded.wasm', NPM + '@breezystack/lamejs@1.2.7/dist/lamejs.iife.js',
  SPDX + 'GPL-3.0-only.txt', SPDX + 'LGPL-3.0-only.txt'].map(get));

const KEEP = /^\/espeak-ng-data\/(phondata|phontab|phonindex|intonations|vi_dict|en_dict|lang\/aav\/vi(-VN-x-(central|south))?|lang\/gmw\/en(-US)?)$/;
const source = js.toString('utf8'), table = source.match(/"files":(\[.*?\])/)[1];
const files = [], parts = [];
let at = 0;
for (const f of JSON.parse(table)) {
  if (!KEEP.test(f.filename)) continue;
  parts.push(data.subarray(f.start, f.end));
  files.push({ filename: f.filename, start: at, end: at += f.end - f.start });
}
if (files.length !== 11) throw new Error(`eSpeak data: ${files.length} files kept, expected 11`);
const small = source.replace(table, () => JSON.stringify(files)).replace(/"remote_package_size":\d+/, `"remote_package_size":${at}`);

mkdirSync(out, { recursive: true });
const save = (name, body) => { writeFileSync(out + name, body); return body; };
save('piper_phonemize.js', small); save('ort.wasm.min.js', ort); save('ort-wasm-simd-threaded.mjs', ortGlue); save('lamejs.iife.js', lame); save('GPL-3.0.txt', gpl); save('LGPL-3.0.txt', lgpl);
for (const [name, body] of [['piper_phonemize.wasm', save('piper_phonemize.wasm', wasm)], ['piper_phonemize.data', save('piper_phonemize.data', Buffer.concat(parts))], ['onnxruntime-web .wasm (from jsDelivr)', ortWasm]]) {
  console.log(`${name}: ${body.length} bytes, sha256 ${createHash('sha256').update(body).digest('hex')}`);
}
