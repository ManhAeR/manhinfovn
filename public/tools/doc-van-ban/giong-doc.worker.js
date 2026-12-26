// Web Worker của trang Đọc văn bản: chữ → phiên âm (Piper + eSpeak NG) → tiếng nói (mô hình Piper chạy bằng ONNX Runtime) → MP3 (lamejs).
// Mọi thứ chạy trong trình duyệt; mạng chỉ dùng để tải các tệp trong FILES, một lần cho mỗi bộ giọng. js/doc-van-ban.js gọi: { id, op, …dữ liệu } → { id, result } hoặc { id, error }.
'use strict';
// size, sha256: tệp tải về phải đúng từng byte mới dùng; mb: lượng thật sự phải tải (tệp .wasm được nén trên đường truyền). Tệp trong giong/ do scripts/doc-van-ban-vendor.mjs tạo và in mã.
const FILES = {
  vais: { mb: 63, url: 'https://huggingface.co/rhasspy/piper-voices/resolve/6992629d6fdfcf57cbf19cae34e747a532a390f6/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx', size: 63221984, sha256: '0567643f67b8329a46b3f0b549befc58e1e7e21ef558677768068d23a41d8471' },
  cake: { mb: 77, url: 'https://huggingface.co/CakeByVPBank/piper-pgl-v4-vi_VN-version39_epoch39/resolve/8ea50134bea762f6a1faac671e1a33c41871289c/vi_VN-csa-voice-piper-v3-medium.onnx', size: 77100991, sha256: '99424831c88afec929eba3aef83a1b3d92f261b0bdc771bc2458f7f1ba63b6d2' },
  ort: { mb: 3, url: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.wasm', size: 14848852, sha256: '4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d' },
  phonemizer: { mb: 0, url: 'giong/piper_phonemize.wasm', size: 635212, sha256: 'b777cd107a91d2bcc6a1ea46f2c26a662a7407394fe84589198aeaa83dd7a9d6' },
  phonemizerData: { mb: 1, url: 'giong/piper_phonemize.data', size: 867679, sha256: '5db2b213aa2e16e17512551092b70d55800e73885ddf5aacfff7f937dc499aa2' },
};
const ENGINE = ['ort', 'phonemizer', 'phonemizerData']; // dùng chung cho mọi giọng
// tên giọng trong ô chọn của trang → tệp mô hình (FILES), người đọc trong mô hình; noise, noiseW: tác giả từng giọng khuyên dùng; gain: bộ năm giọng nhỏ tiếng hơn VAIS;
// length: lớn thì đọc chậm; đã đo để mức 1× của giọng nào cũng 4,8 đến 5,2 tiếng một giây, gần nhịp người đọc bình thường (theo số tác giả khuyên, 1 hoặc 1,2, thì từ 4,3 đến 6,2). Đổi thì đo lại, sửa cả SAMPLE_PACE trong js/doc-van-ban.js
const CAKE = { model: 'cake', noise: 0.667, noiseW: 0.8, gain: 1.6 };
const VOICES = {
  vais: { model: 'vais', noise: 0.5, length: 1, noiseW: 0.333, gain: 1 },
  'ngoc-lan': { ...CAKE, sid: 0, length: 1.06 }, 'minh-anh': { ...CAKE, sid: 1, length: 1.95 }, 'quang-huy': { ...CAKE, sid: 2, length: 1.9 },
  'thu-ha': { ...CAKE, sid: 3, length: 1.6 }, 'yen-nhi': { ...CAKE, sid: 4, length: 0.78 },
};
const CACHE = 'giong-doc', SAMPLE_RATE = 22050;
const keyOf = (f) => new URL('giong/' + f.sha256, self.location.href).href; // tên theo mã: đổi phiên bản là tải lại, không lẫn bản cũ
const openCache = () => caches.open(CACHE).catch(() => null); // cửa sổ ẩn danh có thể cấm lưu

let session = null, model = null, engine = false, phonemizerWasm = null, phonemizerData = null, mp3 = null;

async function download(f, onBytes) {
  let res;
  try { res = await fetch(f.url); } catch { throw new Error('Không tải được giọng đọc. Kiểm tra kết nối mạng rồi bấm Đọc để tải lại.'); }
  if (!res.ok) throw new Error(`Máy chủ giọng đọc trả lỗi ${res.status}. Thử lại sau ít phút.`);
  const bytes = new Uint8Array(f.size), reader = res.body.getReader();
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read().catch(() => { throw new Error('Mất kết nối khi đang tải giọng đọc. Bấm Đọc để tải lại.'); });
    if (done) break;
    if (at + value.length > f.size) { at = -1; break; }
    bytes.set(value, at); at += value.length;
    onBytes(value.length);
  }
  const hash = at === f.size && [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (hash !== f.sha256) throw new Error('Tệp giọng đọc tải về bị hỏng nên không dùng. Bấm Đọc để tải lại.');
  return bytes;
}

// tệp nào khỏi tải: đã nằm trong kho. Phần dùng chung đang chạy mà kho không còn (vừa xóa giọng) thì vẫn phải lưu lại cho lần sau; không có kho thì khỏi
async function keptFiles() {
  const cache = await openCache(), kept = new Set(cache ? (await cache.keys()).map((r) => r.url) : []);
  return (n) => kept.has(keyOf(FILES[n])) || (!cache && engine && ENGINE.includes(n));
}
// mỗi giọng: mb còn phải tải (0: có đủ trên máy hoặc đang mở), open: đang mở sẵn, size: dung lượng của bộ giọng
async function status() {
  const has = await keptFiles();
  return Object.fromEntries(Object.entries(VOICES).map(([id, v]) => [id, { mb: v.model === model ? 0 : [v.model, ...ENGINE].reduce((s, n) => s + (has(n) ? 0 : FILES[n].mb), 0), open: v.model === model, size: FILES[v.model].mb }]));
}
async function load({ id, voice }) {
  const want = VOICES[voice].model;
  if (model === want) return { stored: true, voices: await status() };
  const has = await keptFiles(), cache = await openCache(), list = [want, ...ENGINE.filter((n) => !engine || !has(n))], total = list.reduce((s, n) => s + FILES[n].size, 0);
  let loaded = 0, shown = 0, stored = !!cache;
  const add = (n) => { loaded += n; if (loaded - shown > total / 200 || loaded === total) { shown = loaded; postMessage({ id, progress: loaded / total }); } };
  const got = {};
  for (const name of list) {
    const f = FILES[name], hit = cache && await cache.match(keyOf(f));
    if (hit) { got[name] = new Uint8Array(await hit.arrayBuffer()); add(f.size); continue; }
    got[name] = await download(f, add);
    if (cache) await cache.put(keyOf(f), new Response(got[name])).catch(() => { stored = false; }); // hết chỗ lưu: lần này vẫn đọc được
  }
  if (cache) { const keep = new Set(Object.values(FILES).map(keyOf)); for (const r of await cache.keys()) if (!keep.has(r.url)) await cache.delete(r); }
  try {
    if (!engine) await startEngine(got);
    await close(); // mỗi lúc chỉ mở một bộ giọng cho đỡ tốn bộ nhớ
    session = await ort.InferenceSession.create(got[want]);
  } catch { throw new Error('Trình duyệt này chưa chạy được giọng đọc. Cần Chrome, Edge, Firefox bản mới hoặc Safari 16.4 trở lên.'); }
  model = want;
  return { stored, voices: await status() };
}
async function close() { const s = session; session = model = null; await s?.release(); }
async function remove({ voice }) { // xóa bộ giọng khỏi máy; hết giọng thì xóa cả phần dùng chung
  const cache = await openCache(), name = VOICES[voice].model;
  if (model === name) await close();
  if (cache) {
    await cache.delete(keyOf(FILES[name]));
    const kept = new Set((await cache.keys()).map((r) => r.url));
    if (!Object.values(VOICES).some((v) => kept.has(keyOf(FILES[v.model])))) await caches.delete(CACHE);
  }
  return status();
}
async function startEngine(got) {
  importScripts('giong/ort.wasm.min.js', 'giong/piper_phonemize.js', 'giong/lamejs.iife.js');
  ort.env.wasm.numThreads = 1; // nhiều luồng cần trang cách ly nguồn gốc (COOP/COEP), khung ở trang chủ không có
  ort.env.wasm.wasmPaths = { mjs: new URL('giong/ort-wasm-simd-threaded.mjs', self.location.href).href };
  ort.env.wasm.wasmBinary = got.ort.buffer;
  phonemizerWasm = await WebAssembly.compile(got.phonemizer);
  phonemizerData = got.phonemizerData.buffer;
  engine = true;
}

// một bộ phiên âm mới cho mỗi câu (~10 ms): chương trình gốc viết để chạy một lần, gọi lại nhiều lần trên cùng một bộ thì hỏng bộ nhớ
async function phonemeIds(text) {
  const out = [];
  const m = await createPiperPhonemize({
    print: (line) => out.push(line), printErr: () => {}, locateFile: (u) => u, getPreloadedPackage: () => phonemizerData,
    instantiateWasm: (imports, done) => { WebAssembly.instantiate(phonemizerWasm, imports).then(done); return {}; },
  });
  m.callMain(['-l', 'vi', '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  return out.flatMap((line) => JSON.parse(line).phoneme_ids);
}

// nhanh, chậm mà giữ cao độ (WSOLA): ghép các khung 46 ms chồng nửa, mỗi khung dời tối đa 12 ms tới chỗ khớp sóng nhất với khung trước.
// Tốc độ người dùng chọn không dùng tham số độ dài của mô hình: đặt 1,8× nó chỉ nhanh lên khoảng 1,2 lần.
function stretch(x, speed) {
  if (speed === 1) return x;
  const HALF = 512, SEEK = 256, out = new Float32Array(Math.round(x.length / speed)), at = (i) => x[i] || 0;
  let prev = 0;
  for (let k = 0; k * HALF < out.length; k++) {
    const ideal = Math.round(k * HALF * speed);
    let from = ideal, best = -Infinity;
    if (k) {
      for (let d = Math.max(-SEEK, -ideal); d <= SEEK; d += 2) {
        let dot = 0, power = 1e-6;
        for (let i = 0; i < HALF; i += 2) { const v = at(ideal + d + i); dot += v * at(prev + HALF + i); power += v * v; }
        const score = dot / Math.sqrt(power);
        if (score > best) { best = score; from = ideal + d; }
      }
    }
    for (let i = 0; i < HALF && k * HALF + i < out.length; i++) {
      const w = k ? 0.5 - 0.5 * Math.cos(Math.PI * i / HALF) : 1;
      out[k * HALF + i] = w * at(from + i) + (1 - w) * at(prev + HALF + i);
    }
    prev = from;
  }
  return out;
}

// phần gần lặng (chỉ có tiếng thở) mô hình để ở đầu và cuối câu, có câu gần 1 giây: chừa lại nhiều nhất 0,15 giây mỗi bên
function trim(x) {
  const STEP = 220, KEEP = 0.15 * SAMPLE_RATE, power = [];
  for (let i = 0; i + STEP <= x.length; i += STEP) { let p = 0; for (let j = i; j < i + STEP; j++) p += x[j] * x[j]; power.push(p); }
  const spoken = (p) => p > 0.0009 * loudest, loudest = power.reduce((a, b) => Math.max(a, b), 0); // 3% độ to
  const first = power.findIndex(spoken);
  if (first < 0) return x;
  let last = power.length - 1;
  while (!spoken(power[last])) last--;
  return x.slice(Math.max(0, first * STEP - KEEP), (last + 1) * STEP + KEEP);
}

async function synth({ text, speed, voice }) {
  const v = VOICES[voice];
  if (v.model !== model) throw new Error('Giọng đọc chưa mở. Bấm Đọc lại.');
  const ids = BigInt64Array.from(await phonemeIds(text), BigInt);
  if (!ids.length) return new Float32Array(SAMPLE_RATE / 10);
  const feeds = {
    input: new ort.Tensor('int64', ids, [1, ids.length]), input_lengths: new ort.Tensor('int64', BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor('float32', Float32Array.of(v.noise, v.length, v.noiseW), [3]),
  };
  if ('sid' in v) feeds.sid = new ort.Tensor('int64', BigInt64Array.of(BigInt(v.sid)), [1]);
  const { output } = await session.run(feeds), pcm = Float32Array.from(output.data, (a) => Math.max(-1, Math.min(1, a * v.gain)));
  output.dispose();
  return stretch(trim(pcm), speed);
}

const OPS = {
  status, load, remove,
  synth,
  mp3Start: () => { mp3 = { encoder: new lamejs.Mp3Encoder(1, SAMPLE_RATE, 64), parts: [] }; },
  // thêm một câu và khoảng lặng sau câu
  async mp3Add({ pause, ...d }) {
    const pcm = await synth(d), wave = new Int16Array(pcm.length + Math.round(pause * SAMPLE_RATE));
    for (let i = 0; i < pcm.length; i++) wave[i] = pcm[i] * 32767;
    for (let i = 0; i < wave.length; i += 1152) { const b = mp3.encoder.encodeBuffer(wave.subarray(i, i + 1152)); if (b.length) mp3.parts.push(new Uint8Array(b)); }
  },
  mp3End: () => { const tail = mp3.encoder.flush(), blob = new Blob([...mp3.parts, new Uint8Array(tail)], { type: 'audio/mpeg' }); mp3 = null; return blob; },
};

let queue = Promise.resolve(); // từng việc một, đúng thứ tự gọi
const dropped = new Set(); // id những câu tạo sẵn không cần nữa
self.onmessage = ({ data }) => {
  if (data.op === 'drop') { for (const id of data.ids) dropped.add(id); return; }
  queue = queue.then(async () => {
    try {
      if (dropped.delete(data.id)) throw new Error('bỏ');
      const result = await OPS[data.op](data);
      postMessage({ id: data.id, result }, result instanceof Float32Array ? [result.buffer] : []);
    } catch (err) { postMessage({ id: data.id, error: err?.message || String(err) }); }
  });
};
