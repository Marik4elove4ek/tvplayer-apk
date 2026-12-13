// Расшифровщик видео H.264 для чересстрочных каналов (1080i: HOT, yes и др.), которых не показывает движок Chrome.
// Внутри — декодер FFmpeg (libavcodec, LGPL), собранный в WebAssembly (glue.c). Работает в отдельном потоке:
// получает кадры потока в порядке передачи, расшифровывает не дальше чем на полсекунды вперёд от того,
// что сейчас на экране, и отдаёт готовые кадры (плоскости Y, U, V) с их меткой времени
'use strict';
let E = null, mem = null, inBuf = 0, inCap = 0;
const q = [];          // ещё не расшифрованные кадры: { pts, cc, data }
let target = -1, lastPts = -1, curCc = 0, busy = false, gen = 0, skipping = false, quiet = false;
const pool = [];
function wasi() {
  const dv = () => new DataView(mem.buffer);
  return new Proxy({
    fd_write(fd, iovs, n, nw) { const d = dv(); let s = 0; for (let i = 0; i < n; i++) s += d.getUint32(iovs + i * 8 + 4, true); d.setUint32(nw, s, true); return 0; },
    clock_time_get(id, prec, out) { dv().setBigUint64(out, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
    environ_sizes_get(c, b) { const d = dv(); d.setUint32(c, 0, true); d.setUint32(b, 0, true); return 0; },
    environ_get() { return 0; },
    fd_prestat_get() { return 8; },
    proc_exit(c) { throw new Error('exit ' + c); }
  }, { get: (t, k) => t[k] || (() => 52) });
}
function init() {
  const bin = Uint8Array.from(atob(WASM_B64), c => c.charCodeAt(0));
  const inst = new WebAssembly.Instance(new WebAssembly.Module(bin), { env: { clock: () => 0 }, wasi_snapshot_preview1: wasi() });
  E = inst.exports; mem = E.memory;
  if (E.h_create() !== 0) throw new Error('h264 init');
}
function pull() {
  while (E.h_recv()) {
    // Память расшифровщика могла вырасти — смотрим в неё заново после каждого кадра
    const info = new Float64Array(mem.buffer, E.h_info(), 12);
    const w = info[0], h = info[1], pts = info[2], y = info[3], u = info[4], v = info[5], ly = info[6], lc = info[7];
    const cw = w >> 1, ch = h >> 1, need = w * h + cw * ch * 2, m = new Uint8Array(mem.buffer);
    // Память под кадр берём из возвращённых экраном (меньше уборки мусора — ровнее картинка)
    let ab = null;
    while (pool.length && !ab) { const x = pool.pop(); if (x.byteLength === need) ab = x; }
    const out = new Uint8Array(ab || new ArrayBuffer(need));
    for (let r = 0; r < h; r++) out.set(m.subarray(y + r * ly, y + r * ly + w), r * w);
    let o = w * h;
    for (let r = 0; r < ch; r++) out.set(m.subarray(u + r * lc, u + r * lc + cw), o + r * cw);
    o += cw * ch;
    for (let r = 0; r < ch; r++) out.set(m.subarray(v + r * lc, v + r * lc + cw), o + r * cw);
    const il = info[8], sar = info[10] > 0 && info[11] > 0 ? info[10] / info[11] : 1;
    E.h_unref();
    lastPts = pts;
    postMessage({ t: 'frame', gen, pts, cc: curCc, w, h, il, sar, buf: out.buffer }, [out.buffer]);
  }
}
function work() {
  if (busy || !E) return;
  busy = true;
  try {
    // Расшифровываем по очереди, пока готовые кадры не ушли на полсекунды вперёд от экрана
    let n = 0;
    // Пока не известно, что сейчас на экране, ничего не расшифровываем (иначе расшифровали бы весь запас эфира сразу)
    while (q.length && target >= 0 && (lastPts < 0 || lastPts < target) && n < 8) {
      const a = q.shift();
      if (a.cc !== curCc) { E.h_flush(); curCc = a.cc; lastPts = -1; }
      if (a.data.length > inCap) { if (inBuf) E.h_free(inBuf); inCap = a.data.length + 65536; inBuf = E.h_malloc(inCap); }
      new Uint8Array(mem.buffer).set(a.data, inBuf);
      // Отстали от экрана (начало канала): кадры, на которые никто не ссылается, пропускаем — догоняем быстрее
      const behind = lastPts >= 0 && lastPts < target - 72000;
      // 13.12: маленькое окно без звука («рядом» на 4 окна) — тоже без таких кадров: процессору легче
      const want = behind || quiet;
      if (want !== skipping) { skipping = want; E.h_skip(want ? 1 : 0); }
      E.h_send(inBuf, a.data.length, a.pts);
      pull();
      n++;
    }
  } catch (e) { postMessage({ t: 'error', msg: String(e && e.message || e) }); }
  busy = false;
  if (q.length && target >= 0 && lastPts < target) setTimeout(work, 0);
}
onmessage = ev => {
  const m = ev.data;
  try {
    if (m.t === 'init') { init(); postMessage({ t: 'ready' }); }
    else if (m.t === 'au') { q.push({ pts: m.pts, cc: m.cc, data: new Uint8Array(m.data) }); if (q.length > 3000) q.splice(0, q.length - 3000); work(); }
    else if (m.t === 'time') { target = m.pts; work(); }
    else if (m.t === 'ret') { if (pool.length < 12) pool.push(m.buf); }
    else if (m.t === 'quiet') { quiet = !!m.on; }
    else if (m.t === 'flush') { q.length = 0; lastPts = -1; target = -1; curCc = 0; skipping = false; if (E) E.h_skip(0); if (m.gen !== undefined) gen = m.gen; if (E) E.h_flush(); }
  } catch (e) { postMessage({ t: 'error', msg: String(e && e.message || e) }); }
};
