/* =========================================================================
   ĐỌC VĂN BẢN THÀNH TIẾNG — tools/doc-van-ban/index.html (khung giống index.html, data-tool="doc-van-ban")
   Chia câu, đổi chữ để đọc: js/doc-van-ban-core.js (window.DVB). Tạo tiếng nói, MP3: Web Worker tools/doc-van-ban/giong-doc.worker.js.
   Chữ người dùng dán vào không lưu lâu dài (chỉ nhớ giọng, tốc độ, danh sách cách đọc riêng; chữ đang gõ giữ trong thẻ này để F5 không mất, đóng thẻ là hết), không gửi đi đâu; chỉ giọng của trình duyệt có nhãn "đọc qua mạng" mới gửi chữ tới hãng trình duyệt.
   ========================================================================= */
(function () {
  'use strict';
  const D = window.DVB, $ = (id) => document.getElementById(id);
  if (!D || !$('dv-app')) return;
  const input = $('dv-text'), view = $('dv-view'), status = $('dv-status'), bar = $('dv-bar'), speed = $('dv-speed'), pick = $('dv-voice'), dict = $('dv-dict');
  const toast = (msg, kind) => window.showToast?.(msg, kind);
  const say = (msg) => { status.textContent = msg; };
  const fmt = (n) => n.toLocaleString('vi-VN');
  const pauseAfter = (s) => (s.endsParagraph ? 0.6 : /[.!?…]\W*$/.test(s.text) ? 0.25 : 0.05); // giây lặng sau đoạn, sau câu, giữa câu dài bị cắt đôi
  const CANCELLED = 'Đã hủy tải giọng đọc.', SWITCHED = 'đổi giọng';
  const rate = () => Number(speed.value);
  const SAVED = 'doc-van-ban-'; // nhớ trên máy này: giong, nhip-doc (tốc độ; tên cũ toc-do bỏ, vì mức 1× trước đây mỗi giọng một khác), cach-doc
  const recall = (k) => { try { return localStorage.getItem(SAVED + k); } catch { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(SAVED + k, v); return true; } catch { return false; } };

  let mode = 'idle'; // idle | playing | paused | loading | mp3
  let run = 0; // mỗi lần đọc, dừng, tạo MP3 là một lượt mới; việc của lượt cũ tự bỏ
  let segs = [], at = 0;
  let moved = false; // đang tạm dừng mà đổi giọng: đọc tiếp thì tạo lại tiếng từ đầu câu

  /* ---------- 1. Giọng tải về, chạy trong Web Worker ---------- */
  let worker = null, lastId = 0;
  let info = null; // giọng → { mb còn phải tải, open: đang mở, size }, xem status() trong worker
  const calls = new Map();
  function call(op, data, onProgress) {
    if (!worker) {
      worker = new Worker('giong-doc.worker.js');
      worker.onmessage = ({ data: m }) => {
        const c = calls.get(m.id);
        if (!c) return;
        if ('progress' in m) return c.onProgress?.(m.progress);
        calls.delete(m.id);
        if ('error' in m) c.reject(new Error(m.error)); else c.resolve(m.result);
      };
      worker.onerror = () => dropWorker('Giọng đọc dừng đột ngột. Tải lại trang rồi thử lại.');
    }
    return new Promise((resolve, reject) => { const id = ++lastId; calls.set(id, { resolve, reject, onProgress }); worker.postMessage({ ...data, op, id }); });
  }
  function dropWorker(reason) {
    worker?.terminate(); worker = null; ahead.clear();
    for (const c of calls.values()) c.reject(new Error(reason));
    calls.clear();
    info = null; // hỏi lại ở lần dùng sau, bằng worker mới
  }
  const askInfo = () => call('status').then((x) => { info = x; refresh(); });
  const setOf = (id) => (id.startsWith(DEVICE) ? 'may' : id === 'vais' ? 'vais' : 'nam-giong'); // năm giọng còn lại chung một bộ, tải một lần là có cả
  let opening = null, then = ''; // việc tải đang chạy { set, done }; việc sẽ làm ngay khi tải xong, ghi cạnh tiến độ
  async function loadVoice() {
    const back = mode === 'paused' ? 'paused' : 'idle', have = info?.[pick.value].mb === 0;
    const show = (p) => { showBar(p); say((p < 1 ? `${have ? 'Đang mở' : 'Đang tải'} giọng đọc… ${Math.round(p * 100)}%` : 'Đang khởi động giọng đọc…') + then); };
    setMode('loading', back !== 'idle'); show(0); reveal();
    try {
      const { stored, voices } = await call('load', { voice: pick.value }, show);
      info = voices;
      say(stored ? 'Giọng đọc đã sẵn sàng, lần sau không phải tải lại.' : 'Giọng đọc đã sẵn sàng. Trình duyệt không cho lưu nên lần sau phải tải lại.');
    } catch (err) { info = null; askInfo().catch(() => {}); throw err; // bộ đang mở có thể đã đóng: hỏi lại
    } finally { opening = null; showBar(null); setMode(back); }
  }

  /* ---------- 2. Phát tiếng ---------- */
  let audio = null, source = null;
  const ahead = new Map(); // số thứ tự câu → tiếng nói đang tạo hoặc đã tạo (made)
  function want(i) {
    if (i < segs.length && !ahead.has(i)) { const p = call('synth', { text: segs[i].say, speed: rate(), voice: pick.value }); p.id = lastId; p.then(() => { p.made = true; }, () => {}); ahead.set(i, p); }
    return ahead.get(i);
  }
  function forget(from = 0, to = -1) { // bỏ các câu tạo sẵn ngoài khoảng này; câu còn trong hàng chờ của worker thì khỏi tạo, để câu mới không phải đợi
    const ids = [];
    for (const [i, p] of ahead) if (i < from || i > to) { ahead.delete(i); if (!p.made) ids.push(p.id); }
    if (ids.length) worker?.postMessage({ op: 'drop', ids });
  }
  function playPcm(pcm, silence) {
    const buf = audio.createBuffer(1, pcm.length + Math.round(silence * 22050), 22050);
    buf.getChannelData(0).set(pcm);
    source = audio.createBufferSource(); source.buffer = buf; source.connect(audio.destination);
    return new Promise((done) => { source.onended = done; source.start(); });
  }
  async function playLoaded(me) {
    for (; at < segs.length; at++) {
      const i = at, pcm = want(i);
      want(i + 1); want(i + 2);
      mark(i);
      let ready = false;
      pcm.then(() => { ready = true; }, () => {});
      setTimeout(() => { if (!ready && run === me && mode === 'playing') say('Đang tạo tiếng nói…'); }, 400);
      const wave = await pcm;
      if (run !== me) return;
      ahead.delete(i);
      if (mode === 'playing') say(where(i));
      await playPcm(wave, pauseAfter(segs[i]));
      if (run !== me) return;
    }
    finish();
  }

  /* ---------- 3. Giọng có sẵn trên máy (Web Speech API) ---------- */
  const synth = window.speechSynthesis;
  const DEVICE = 'may:', group = $('dv-device');
  let voices = [], utterance = null; // giữ biến này: Chrome bỏ mất onend nếu câu đang đọc bị dọn khỏi bộ nhớ
  const deviceVoice = () => voices.find((v) => DEVICE + v.voiceURI === pick.value);
  function playDevice(me) {
    if (at >= segs.length) return finish();
    mark(at); say(where(at));
    utterance = new SpeechSynthesisUtterance(segs[at].say);
    utterance.voice = deviceVoice() || voices[0];
    utterance.lang = utterance.voice.lang; utterance.rate = rate();
    utterance.onend = () => { if (run === me) { at++; playDevice(me); } };
    utterance.onerror = (e) => { if (run === me && !['interrupted', 'canceled'].includes(e.error)) { stop(); toast('Giọng có sẵn trên máy không đọc được. Hãy chọn giọng khác.', 'error'); } };
    synth.speak(utterance);
  }
  function listVoices() { // danh sách của trình duyệt tới trễ và có thể đổi; giọng đã nhớ được chọn lại khi có mặt
    voices = synth ? synth.getVoices().filter((v) => /^vi([-_]|$)/i.test(v.lang)).sort((a, b) => b.localService - a.localService) : [];
    const old = pick.value;
    group.replaceChildren(...voices.map((v) => new Option(v.name + (v.localService ? '' : ' (đọc qua mạng)'), DEVICE + v.voiceURI)));
    if (voices.length) pick.append(group); else group.remove();
    choose(mode === 'idle' && recall('giong') || old);
    refresh();
  }
  function choose(id) { pick.value = id; if (pick.selectedIndex < 0) pick.value = 'vais'; }

  /* ---------- 4. Điều khiển ---------- */
  const useDevice = () => pick.value.startsWith(DEVICE);
  const where = (i) => `Đang đọc câu ${fmt(i + 1)}/${fmt(segs.length)}`;
  let viewing = false; // đang hiện văn bản có tô câu thay cho ô nhập
  let goOn = false; // đang nghe thì đổi giọng: chọn xong sẽ đọc tiếp, kể cả khi lướt qua nhiều giọng
  function setMode(m, midway = false) { mode = m; goOn = false; viewing = m === 'playing' || m === 'paused' || midway; refresh(); }
  const locked = () => mode === 'mp3' || (mode === 'loading' && viewing); // chữ đang được đọc hay ghi MP3 thì không đổi; chỉ đang tải giọng thì vẫn sửa được
  function refresh() {
    const busy = mode === 'loading' || mode === 'mp3', lock = locked(), reading = mode === 'playing' || mode === 'paused', device = useDevice(), v = info?.[pick.value];
    $('dv-play').classList.toggle('hidden', viewing); $('dv-play').disabled = lock;
    $('dv-pause').classList.toggle('hidden', !viewing); $('dv-pause').disabled = busy;
    $('dv-pause-label').textContent = mode === 'playing' ? 'Tạm dừng' : 'Đọc tiếp';
    $('dv-pause').classList.toggle('is-paused', mode !== 'playing');
    $('dv-stop').disabled = !reading;
    $('dv-mp3').disabled = lock;
    $('dv-cancel').classList.toggle('hidden', !busy);
    pick.disabled = mode === 'mp3'; $('dv-sample').disabled = $('dv-clear').disabled = $('dv-file').disabled = input.readOnly = lock;
    $('dv-note').textContent = device ? 'Nghe được ngay, không phải tải. Không lưu được MP3.' : !v ? '' : mode === 'loading' && v.mb ? `Đang tải ${v.mb} MB về máy này, chỉ một lần.` : v.mb ? `Chưa có trên máy này. Bấm Đọc là tự tải (${v.mb} MB), chỉ một lần, sau đó dùng được cả khi mất mạng.` : 'Đã có trên máy này.';
    $('dv-try').classList.toggle('hidden', device); $('dv-try').disabled = mode === 'mp3' || mode === 'playing';
    $('dv-remove').classList.toggle('hidden', device || !v || v.mb > 0); $('dv-remove').disabled = busy || mode === 'playing';
    $('dv-remove-label').textContent = `Xóa khỏi máy (${v?.size} MB)`;
    $('dv-net').classList.toggle('hidden', deviceVoice()?.localService !== false);
    view.classList.toggle('hidden', !viewing); input.classList.toggle('hidden', viewing);
    $('dv-hint').classList.toggle('hidden', !reading);
  }
  const reveal = () => status.parentElement.scrollIntoView({ block: 'nearest' }); // trên điện thoại, ô chọn giọng nằm dưới xa dòng tiến độ và nút Hủy
  function showBar(p) { bar.classList.toggle('hidden', p === null); if (p !== null) bar.value = p; }
  function take() { // chữ trong ô → các câu; '' thì nhắc
    input.value = input.value.normalize('NFC');
    segs = D.segments(input.value, D.dictionary(dict.value)); at = 0; ahead.clear();
    if (!segs.length) { toast(input.value.trim() ? 'Trong ô không có chữ nào đọc được' : 'Hãy dán chữ hoặc mở tệp trước', 'info'); input.focus(); }
    return segs.length > 0;
  }
  // mở giọng đang chọn, chưa có trên máy thì tải; đổi giọng trong lúc chờ thì mở giọng mới. next: việc làm ngay sau đó
  async function voiceReady(next = '') {
    const me = ++run; // bấm Dừng, Xóa hay bấm nút khác trong lúc chờ: lượt này bỏ
    then = next;
    while (run === me && !useDevice()) {
      try {
        if (opening) await opening.done;
        else if (!info?.[pick.value].open) await askInfo(); // hỏi lại mỗi lần: giọng có thể vừa bị xóa ở tab khác
        if (run !== me || useDevice() || info?.[pick.value].open) break;
        const done = loadVoice(); opening = { set: setOf(pick.value), done }; await done;
      } catch (err) {
        if (run !== me) break; // lượt mới hơn báo lỗi
        if (err.message !== SWITCHED) throw err;
        say('Sắp mở giọng vừa chọn…' + then); switching = true; await settled(); switching = false;
      }
    }
    if (run === me && useDevice()) say('');
    return run === me;
  }
  // chờ người dùng chọn xong: lướt danh sách bằng phím mũi tên thì không tải giọng nào ở giữa
  let picks = 0, switching = false;
  async function settled() { let seen; do { seen = picks; await new Promise((ok) => setTimeout(ok, 1000)); } while (seen !== picks); }
  function draw() { // chữ trong ô, mỗi câu một thẻ để tô sáng và bấm vào nghe từ đó
    const text = input.value, out = [];
    let from = 0;
    segs.forEach((s, i) => {
      const el = document.createElement('span');
      el.dataset.i = i; el.className = 'dv-s'; el.textContent = text.slice(s.start, s.end);
      out.push(text.slice(from, s.start), el); from = s.end;
    });
    view.replaceChildren(...out, text.slice(from));
  }
  function mark(i) {
    view.querySelector('.is-on')?.classList.remove('is-on');
    const el = view.querySelector(`[data-i="${i}"]`);
    el.classList.add('is-on');
    if (el.offsetTop < view.scrollTop || el.offsetTop + el.offsetHeight > view.scrollTop + view.clientHeight) view.scrollTop = el.offsetTop - view.clientHeight / 4;
  }
  function silence(next) { // ngắt tiếng của lượt đang đọc; next: câu sắp đọc, đã tạo sẵn thì giữ cùng hai câu sau
    run++;
    if (ahead.has(next)) forget(next, next + 2); else forget();
    if (source) { source.onended = null; try { source.stop(); } catch { /* chưa phát */ } source = null; }
    synth?.cancel();
  }
  function begin(from) {
    silence(from); hush(); at = from; moved = false;
    setMode('playing');
    const me = run;
    if (useDevice()) return playDevice(me);
    audio.resume();
    playLoaded(me).catch((err) => { if (run === me) { stop(); toast(err.message, 'error'); } });
  }
  async function readOn() { // đọc tiếp từ câu đang dở, bằng giọng đang chọn
    if (!useDevice() && !(wakeAudio(), await voiceReady(', xong sẽ đọc tiếp'))) return;
    begin(at);
  }
  function wakeAudio() { // gọi ngay trong cú bấm: Safari chỉ cho phát tiếng khi người dùng vừa bấm
    audio ||= new AudioContext();
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone đang gạt nút im lặng vẫn nghe được
    audio.resume();
  }
  function stop() { silence(); setMode('idle'); say(''); }
  const halt = () => { if (mode !== 'loading') stop(); }; // đang tải giọng thì cứ tải
  function finish() { stop(); say('Đã đọc xong.'); }
  const fail = (err) => { if (err.message === CANCELLED) return say(CANCELLED); say(''); toast(err.message, 'error'); };
  const guard = (fn) => async (...a) => { try { await fn(...a); } catch (err) { fail(err); } };

  // con trỏ không ở chỗ nào khác: trong lúc chờ tải giọng người dùng có thể đã sang gõ ở ô khác
  const atEase = () => [null, document.body, $('dv-play'), $('dv-pause')].includes(document.activeElement);
  $('dv-play').addEventListener('click', guard(async () => {
    if (!take()) return;
    if (!useDevice()) {
      wakeAudio();
      if (!await voiceReady(', xong sẽ đọc ngay') || !take()) return; // chữ có thể đã sửa trong lúc tải
    }
    const typing = document.activeElement === input, free = atEase();
    draw(); begin(0);
    if (free) $('dv-pause').focus(); else if (typing) view.focus(); // ô nhập vừa ẩn đi
  }));
  $('dv-pause').addEventListener('click', guard(async () => {
    hush();
    if (mode === 'paused') return moved ? readOn().then(() => { if (mode === 'playing' && atEase()) $('dv-pause').focus(); }) : useDevice() ? begin(at) : (audio.resume(), setMode('playing'), say(where(at)));
    // speechSynthesis.pause() không chạy trên Android: dừng hẳn, đọc tiếp thì đọc lại từ đầu câu
    if (useDevice()) silence(); else audio.suspend();
    setMode('paused'); say(`Tạm dừng ở câu ${fmt(at + 1)}/${fmt(segs.length)}`);
  }));
  $('dv-stop').addEventListener('click', () => { stop(); $('dv-play').focus(); });
  $('dv-cancel').addEventListener('click', () => { if (mode === 'loading') { dropWorker(CANCELLED); askInfo().catch(() => {}); } else { run++; say('Đang hủy…'); } });
  view.addEventListener('click', (e) => { const el = e.target.closest('.dv-s'); if (!el || String(getSelection()) || mode === 'loading') return; if (moved) { at = +el.dataset.i; mark(at); readOn().catch(fail); } else begin(+el.dataset.i); });
  // đoạn nghe thử thu theo nhịp gốc của mô hình: phát nhanh, chậm chừng này thì đúng nhịp giọng đang đọc (VOICES trong worker); trình duyệt giữ nguyên cao độ
  const SAMPLE_PACE = { 'ngoc-lan': 0.94, 'minh-anh': 0.81, 'quang-huy': 0.86, 'thu-ha': 0.88, 'yen-nhi': 1.13 };
  let sample = null; // đoạn nghe thử đang phát
  const samplePace = () => rate() * (SAMPLE_PACE[pick.value] || 1);
  const showSpeed = () => { if (sample) sample.playbackRate = samplePace(); $('dv-speed-out').textContent = `${fmt(rate())}×`; };
  speed.addEventListener('input', showSpeed);
  speed.addEventListener('change', () => { forget(at, at); keep('nhip-doc', speed.value); }); // câu đang phát giữ nguyên, câu sau theo tốc độ mới
  pick.addEventListener('change', guard(async () => {
    keep('giong', pick.value); hush();
    const mine = ++picks;
    if (mode === 'loading' || switching) { if (opening && setOf(pick.value) !== opening.set) dropWorker(SWITCHED); return refresh(); } // lượt đang chờ (voiceReady) mở giọng mới
    const on = mode === 'playing' || goOn;
    if (on || mode === 'paused') { silence(); moved = true; setMode('paused'); goOn = on; } else refresh();
    const now = mode;
    if (!useDevice()) {
      if (!info) await askInfo();
      if (info[pick.value]?.mb) {
        if (on) say('Sắp tải giọng này rồi đọc tiếp…');
        await settled();
      }
    }
    if (mine !== picks || mode !== now) return; // đã chọn giọng khác, hoặc đã bấm Đọc, Dừng
    if (on) return readOn();
    if (!useDevice() && info?.[pick.value].mb && !await voiceReady()) return;
    if (mode === 'paused') say(`Đã đổi giọng. Bấm Đọc tiếp để nghe từ câu ${fmt(at + 1)}.`);
  }));

  // Nghe thử: đoạn thu sẵn trong mau/, nghe được trước khi tải giọng
  function hush() { sample?.pause(); sample = null; $('dv-try-label').textContent = 'Nghe thử'; }
  $('dv-try').addEventListener('click', () => {
    if (sample) return hush();
    const mine = sample = new Audio(`mau/${pick.value}.mp3`);
    mine.playbackRate = samplePace();
    $('dv-try-label').textContent = 'Dừng nghe thử';
    mine.onended = hush;
    mine.play().catch(() => { if (sample === mine) { hush(); toast('Không phát được đoạn nghe thử. Kiểm tra kết nối mạng.', 'error'); } });
  });
  $('dv-remove').addEventListener('click', guard(async () => {
    const five = pick.value !== 'vais';
    if (!confirm(five ? 'Xóa bộ năm giọng Ngọc Lan, Minh Anh, Thu Hà, Yến Nhi, Quang Huy khỏi máy này? Muốn dùng lại thì phải tải lại.' : 'Xóa giọng VAIS khỏi máy này? Muốn dùng lại thì phải tải lại.')) return;
    if (mode === 'paused') stop();
    info = await call('remove', { voice: pick.value }); refresh();
    say('Đã xóa giọng khỏi máy này.'); pick.focus();
  }));

  const NO_MP3 = 'Giọng có sẵn trên máy không lưu được MP3. Hãy chọn một giọng khác trong danh sách.';
  $('dv-mp3').addEventListener('click', guard(async () => {
    if (useDevice()) return toast(NO_MP3, 'info');
    halt(); hush();
    if (!take() || !await voiceReady(', xong sẽ tạo MP3') || !take()) return;
    if (useDevice()) return toast(NO_MP3, 'info'); // đổi sang giọng của máy trong lúc tải
    const me = ++run, pace = rate();
    setMode('mp3'); showBar(0);
    try {
      await call('mp3Start');
      for (const [i, s] of segs.entries()) {
        say(`Đang tạo MP3: câu ${fmt(i + 1)}/${fmt(segs.length)}`);
        await call('mp3Add', { text: s.say, speed: pace, pause: pauseAfter(s), voice: pick.value });
        if (run !== me) return say('Đã hủy tạo MP3.');
        showBar((i + 1) / segs.length);
      }
      const name = window.MNT.slugifyVN(segs[0].text).slice(0, 50).replace(/^-+|-+$/g, '') || 'doc-van-ban', blob = await call('mp3End');
      window.MNT.downloadBlob(blob, name + '.mp3');
      say(`Đã tạo ${name}.mp3 (${(blob.size / 1048576).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB).`);
    } finally { showBar(null); setMode('idle'); }
  }));

  /* ---------- 5. Đưa chữ vào ---------- */
  function count() {
    const words = input.value.match(/\S+/g)?.length || 0, min = Math.round(words / 200); // khoảng 200 tiếng một phút ở tốc độ 1×
    $('dv-count').textContent = words ? `${fmt(words)} tiếng, đọc ${min < 1 ? 'dưới 1 phút' : `khoảng ${fmt(min)} phút`}` : '';
  }
  // chữ người dùng tự gõ hoặc dán (khác chữ mẫu, chữ của tệp vừa mở): thay hay rời trang là mất, phải hỏi trước
  let given = '';
  const typed = () => input.value.trim() !== '' && input.value !== given;
  const keepText = () => typed() && !confirm('Chữ đang có trong ô sẽ bị bỏ. Tiếp tục?');
  const fill = (text) => { halt(); input.value = given = text; given = input.value; count(); }; // đọc lại: ô chữ đổi \r\n thành \n
  window.addEventListener('beforeunload', (e) => { if (typed() && !window.MNT.leaveOk) e.preventDefault(); }); // leaveOk: js/home.js đã hỏi rồi
  // tải lại hay quay lại trang: chữ tự gõ còn nguyên. sessionStorage chỉ sống trong thẻ này
  window.addEventListener('pagehide', () => {
    try {
      sessionStorage.removeItem(SAVED + 'chu');
      if (typed() && !window.MNT.leaveOk) sessionStorage.setItem(SAVED + 'chu', input.value);
    } catch { /* bị chặn hoặc quá dài: trang đã hỏi trước khi rời */ }
  });
  async function openFile(file) {
    if (!file || keepText()) return;
    if (file.size > 20 * 1048576) throw new Error('Tệp lớn quá 20 MB. Hãy chép riêng phần cần đọc rồi dán vào.');
    const ext = file.name.toLowerCase().match(/\.[^.]*$/)?.[0];
    if (ext !== '.txt' && ext !== '.docx') throw new Error('Chỉ mở được tệp .txt và .docx. Tệp khác: mở ra, chép chữ rồi dán vào ô.');
    const buf = await file.arrayBuffer(), text = ext === '.docx' ? await D.docxText(buf) : D.decodeText(buf);
    if (!text.trim()) throw new Error('Tệp không có chữ nào (có thể là ảnh chụp).');
    if (locked()) throw new Error('Đang mở giọng hoặc tạo MP3. Chờ xong rồi mở lại tệp.');
    fill(text); say(`Đã mở ${file.name}.`);
  }
  $('dv-file').addEventListener('change', guard(async (e) => { const f = e.target.files[0]; e.target.value = ''; await openFile(f); }));
  input.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); input.classList.add('is-over'); } });
  input.addEventListener('dragleave', () => input.classList.remove('is-over'));
  input.addEventListener('drop', guard(async (e) => { input.classList.remove('is-over'); if (!e.dataTransfer.files.length) return; e.preventDefault(); if (mode === 'idle' || mode === 'loading') await openFile(e.dataTransfer.files[0]); }));
  input.addEventListener('input', count);
  $('dv-sample').addEventListener('click', () => {
    if (keepText()) return;
    fill('Kính gửi: Các phòng, ban, đơn vị.\nCăn cứ Quyết định số 15/QĐ-UBND ngày 05/3/2026 của UBND thành phố, Văn phòng thông báo: 8h30 thứ 6, ngày 13/3/2026, tổ chức họp giao ban quý I.\nKinh phí chuẩn bị là 1.250.000đ, bằng 85% dự toán. Mọi thắc mắc xin gọi 0225 3842 117.\nTrân trọng cảm ơn!');
    input.focus();
  });
  $('dv-clear').addEventListener('click', () => { if (keepText()) return; fill(''); input.focus(); });

  function checkDict() {
    const { size, bad } = D.dictionary(dict.value);
    $('dv-dict-note').textContent = bad.length ? `Dòng ${bad.slice(0, 5).map(fmt).join(', ')}${bad.length > 5 ? '…' : ''} chưa đúng mẫu "chữ viết = cách đọc" nên bị bỏ qua.` : size ? `Có ${fmt(size)} từ đọc riêng, áp dụng từ lần bấm Đọc hoặc Tải MP3 kế tiếp.` : '';
  }
  dict.addEventListener('input', () => { checkDict(); if (!keep('cach-doc', dict.value)) $('dv-dict-note').textContent += ' Trình duyệt không cho lưu, danh sách mất khi đóng trang.'; });

  /* ---------- 6. Khởi động ---------- */
  try { input.value = sessionStorage.getItem(SAVED + 'chu') || input.value; } catch { /* bị chặn: ô trống */ }
  try { // nút Nghe bài ở trang tin (js/tin.js): chữ của bài, không phải chữ tự gõ nên rời trang không hỏi
    const bai = sessionStorage.getItem(SAVED + 'bai');
    if (bai) { sessionStorage.removeItem(SAVED + 'bai'); input.value = bai; given = input.value; }
  } catch { /* bị chặn */ }
  if (recall('nhip-doc')) speed.value = recall('nhip-doc');
  dict.value = recall('cach-doc') || '';
  showSpeed(); checkDict(); listVoices(); synth?.addEventListener?.('voiceschanged', listVoices);
  count();
  // lần đầu chưa chọn giọng nào: dùng giọng đã tải; chưa có mà máy có giọng Việt chạy tại chỗ thì chọn giọng đó để nghe được ngay
  askInfo().then(() => {
    if (recall('giong') || mode !== 'idle') return;
    const id = Object.keys(info).find((k) => !info[k].mb) || (voices[0]?.localService && DEVICE + voices[0].voiceURI);
    if (id) { choose(id); refresh(); }
  }, () => {});
  window.MNT.keepOffline('giong-doc.worker.js'); // mở được khi mất mạng
})();
