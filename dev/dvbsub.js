// Субтитры-картинки DVB (ETSI EN 300 743) из потока MPEG-TS — свой разбор для телевизоров, плеер которых
// такие субтитры в потоке HLS не показывает (Samsung: каналы yes — иврит идёт картинками внутри кусков эфира).
// Здесь только разбор: поток → куски PES нужной дорожки → готовые картинки с временем показа (PTS).
// Показ поверх видео и подгонка по времени — в app.js.
const DvbSub = (() => {
  // ---------- MPEG-TS ----------
  // Описание потока (PMT): дорожки субтитров DVB { pid, lang, page } и номер дорожки картинки (video)
  function pmt(u) {
    let pmtPid = -1;
    for (let p = 0; p + 188 <= u.length; p += 188) {
      if (u[p] !== 0x47) return null;
      const pid = ((u[p + 1] & 0x1f) << 8) | u[p + 2], afc = (u[p + 3] >> 4) & 3;
      let o = p + 4;
      if (afc & 2) o += 1 + u[o];
      if (!(afc & 1) || !(u[p + 1] & 0x40) || o >= p + 180) continue;
      o += 1 + u[o];
      const sl = ((u[o + 1] & 0x0f) << 8) | u[o + 2], end = Math.min(o + 3 + sl - 4, p + 188);
      if (pid === 0 && pmtPid < 0) {
        for (let k = o + 8; k + 4 <= end; k += 4) if ((u[k] << 8) | u[k + 1]) { pmtPid = ((u[k + 2] & 0x1f) << 8) | u[k + 3]; break; }
      } else if (pid === pmtPid && u[o] === 2) {
        const r = { video: -1, subs: [] };
        let k = o + 12 + (((u[o + 10] & 0x0f) << 8) | u[o + 11]);
        while (k + 5 <= end) {
          const st = u[k], epid = ((u[k + 1] & 0x1f) << 8) | u[k + 2], il = ((u[k + 3] & 0x0f) << 8) | u[k + 4];
          if ((st === 0x1b || st === 0x24 || st === 2) && r.video < 0) r.video = epid;
          for (let d = k + 5; d + 2 <= Math.min(k + 5 + il, end); d += 2 + u[d + 1]) {
            if (st === 6 && u[d] === 0x59 && u[d + 1] >= 8)
              r.subs.push({ pid: epid, lang: String.fromCharCode(u[d + 2], u[d + 3], u[d + 4]), page: (u[d + 6] << 8) | u[d + 7] });
          }
          k += 5 + il;
        }
        return r;
      }
    }
    return null;
  }
  function ptsOf(u, o) {   // 33 бита → число в единицах 1/90000 с
    return (u[o] & 0x0e) * 536870912 + ((u[o + 1] << 22) | ((u[o + 2] & 0xfe) << 14) | (u[o + 3] << 7) | (u[o + 4] >> 1));
  }
  // Время показа первого кадра нужной дорожки в куске (для привязки куска ко времени плеера)
  function firstPts(u, pid) {
    for (let p = 0; p + 188 <= u.length; p += 188) {
      if (u[p] !== 0x47 || (((u[p + 1] & 0x1f) << 8) | u[p + 2]) !== pid || !(u[p + 1] & 0x40)) continue;
      const afc = (u[p + 3] >> 4) & 3;
      let o = p + 4;
      if (afc & 2) o += 1 + u[o];
      if (!(afc & 1) || o + 14 > p + 188) continue;
      if (u[o] === 0 && u[o + 1] === 0 && u[o + 2] === 1 && (u[o + 7] & 0x80)) return ptsOf(u, o + 9);
    }
    return -1;
  }
  // Сборщик кусков PES одной дорожки; кусок может переходить из одного куска эфира в следующий
  function demuxer(pid) {
    let cur = null;   // { pts, parts, n, need }
    const done = (out) => {
      if (!cur || !cur.n) { cur = null; return; }
      const d = new Uint8Array(cur.n);
      let o = 0;
      cur.parts.forEach(x => { d.set(x, o); o += x.length; });
      out.push({ pts: cur.pts, data: d });
      cur = null;
    };
    return {
      push(u) {
        const out = [];
        for (let p = 0; p + 188 <= u.length; p += 188) {
          if (u[p] !== 0x47 || (((u[p + 1] & 0x1f) << 8) | u[p + 2]) !== pid) continue;
          const afc = (u[p + 3] >> 4) & 3;
          let o = p + 4;
          if (afc & 2) o += 1 + u[o];
          if (!(afc & 1) || o >= p + 188) continue;
          if (u[p + 1] & 0x40) {
            done(out);
            if (u[o] !== 0 || u[o + 1] !== 0 || u[o + 2] !== 1) continue;
            const len = (u[o + 4] << 8) | u[o + 5], hl = u[o + 8];
            cur = { pts: (u[o + 7] & 0x80) ? ptsOf(u, o + 9) : -1, parts: [], n: 0, need: len ? len - 3 - hl : 0 };
            o += 9 + hl;
          }
          if (!cur || o >= p + 188) continue;
          const part = u.subarray(o, p + 188);
          cur.parts.push(part);
          cur.n += part.length;
          if (cur.need && cur.n >= cur.need) done(out);
        }
        return out;
      },
    };
  }

  // ---------- Разбор субтитров ----------
  function bits(u, o, end) {
    let bit = 0;
    return {
      read(n) {
        let v = 0;
        while (n-- > 0) {
          if (o >= end) return v << (n + 1);
          v = (v << 1) | ((u[o] >> (7 - bit)) & 1);
          if (++bit === 8) { bit = 0; o++; }
        }
        return v;
      },
      align() { if (bit) { bit = 0; o++; } return o; },
      pos() { return o; },
    };
  }
  // Цвет из Y, Cr, Cb и прозрачности T (0 — непрозрачный). Y = 0 — совсем прозрачный
  function colour(y, cr, cb, t) {
    if (!y) return [0, 0, 0, 0];
    const c = 1.164 * (y - 16), r = c + 1.596 * (cr - 128), g = c - 0.813 * (cr - 128) - 0.392 * (cb - 128), b = c + 2.017 * (cb - 128);
    const k = x => (x < 0 ? 0 : x > 255 ? 255 : Math.round(x));
    return [k(r), k(g), k(b), 255 - t];
  }
  // Цвета по умолчанию (если поток свою таблицу не прислал): 0 — прозрачный, дальше оттенки
  function defaultClut() {
    const c = { 2: [], 4: [], 8: [] };
    for (let i = 0; i < 256; i++) {
      const v = i ? [(i & 1) ? 255 : 0, (i & 2) ? 255 : 0, (i & 4) ? 255 : 0, 255] : [0, 0, 0, 0];
      if (i < 4) c[2][i] = i ? [[255, 255, 255, 255], [0, 0, 0, 255], [127, 127, 127, 255]][i - 1] : v;
      if (i < 16) c[4][i] = (i & 8) && i !== 8 ? [v[0] >> 1, v[1] >> 1, v[2] >> 1, 255] : v;
      c[8][i] = v;
    }
    return c;
  }
  function decoder() {
    let regions = {}, cluts = {}, objects = {}, page = null, disp = { w: 720, h: 576 }, pagePts = -1;
    // Одна строка точек: 2, 4 или 8 бит на точку, сжатие повторами. Пишет в строку области, возвращает новое место в данных
    function line(u, o, end, type, reg, x, y, map, skip0) {
      const b = bits(u, o, end), row = y * reg.w;
      const put = (n, c) => {
        if (map) c = map[c];
        if (y >= 0 && y < reg.h && !(skip0 && c === 1)) for (let i = 0; i < n && x + i < reg.w; i++) if (x + i >= 0) reg.px[row + x + i] = c;
        x += n;
      };
      if (type === 0x10) {
        for (;;) {
          const v = b.read(2);
          if (v) { put(1, v); continue; }
          if (b.read(1)) { const n = b.read(3) + 3; put(n, b.read(2)); continue; }
          if (b.read(1)) { put(1, 0); continue; }
          const s = b.read(2);
          if (s === 0) break;
          if (s === 1) put(2, 0);
          else if (s === 2) { const n = b.read(4) + 12; put(n, b.read(2)); }
          else { const n = b.read(8) + 29; put(n, b.read(2)); }
          if (b.pos() >= end) break;
        }
      } else if (type === 0x11) {
        for (;;) {
          const v = b.read(4);
          if (v) { put(1, v); continue; }
          if (!b.read(1)) { const n = b.read(3); if (!n) break; put(n + 2, 0); }
          else if (!b.read(1)) { const n = b.read(2) + 4; put(n, b.read(4)); }
          else {
            const s = b.read(2);
            if (s === 0) put(1, 0);
            else if (s === 1) put(2, 0);
            else if (s === 2) { const n = b.read(4) + 9; put(n, b.read(4)); }
            else { const n = b.read(8) + 25; put(n, b.read(4)); }
          }
          if (b.pos() >= end) break;
        }
      } else {
        for (;;) {
          const v = b.read(8);
          if (v) { put(1, v); continue; }
          if (!b.read(1)) { const n = b.read(7); if (!n) break; put(n, 0); }
          else { const n = b.read(7); put(n, b.read(8)); }
          if (b.pos() >= end) break;
        }
      }
      return { o: b.align(), x };
    }
    // Одно поле объекта (чётные или нечётные строки) рисуется в область
    function field(u, o, end, reg, x0, y, skip0) {
      let x = x0, map2to4 = null, map2to8 = null, map4to8 = null;
      while (o < end) {
        const type = u[o++];
        if (type === 0x10 || type === 0x11 || type === 0x12) {
          const map = type === 0x10 ? (reg.depth === 8 ? map2to8 : reg.depth === 4 ? map2to4 : null) : type === 0x11 ? (reg.depth === 8 ? map4to8 : null) : null;
          const r = line(u, o, end, type, reg, x, y, map, skip0);
          o = r.o; x = r.x;
        } else if (type === 0x20) { map2to4 = [u[o] >> 4, u[o] & 15, u[o + 1] >> 4, u[o + 1] & 15]; o += 2; }
        else if (type === 0x21) { map2to8 = [u[o], u[o + 1], u[o + 2], u[o + 3]]; o += 4; }
        else if (type === 0x22) { map4to8 = Array.from(u.subarray(o, o + 16)); o += 16; }
        else if (type === 0xf0) { x = x0; y += 2; }
        else break;
      }
    }
    function drawObject(obj) {
      Object.keys(regions).forEach(id => {
        const reg = regions[id];
        reg.objs.forEach(ref => {
          if (ref.id !== obj.id) return;
          const u = obj.data;
          field(u, obj.top, obj.top + obj.topLen, reg, ref.x, ref.y, obj.skip0);
          if (obj.botLen) field(u, obj.top + obj.topLen, obj.top + obj.topLen + obj.botLen, reg, ref.x, ref.y + 1, obj.skip0);
          else field(u, obj.top, obj.top + obj.topLen, reg, ref.x, ref.y + 1, obj.skip0);
        });
      });
    }
    // Готовая картинка: области страницы с цветами. Пустой список — «стереть»
    function compose() {
      if (!page) return null;
      const rects = [];
      page.regions.forEach(pr => {
        const reg = regions[pr.id];
        if (!reg) return;
        const cl = (cluts[reg.clut] || defaultClut())[reg.depth] || [], data = new Uint8ClampedArray(reg.w * reg.h * 4);
        let any = false;
        for (let i = 0, n = reg.w * reg.h; i < n; i++) {
          const c = cl[reg.px[i]];
          if (!c || !c[3]) continue;
          data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = c[3];
          any = true;
        }
        if (any) rects.push({ x: pr.x, y: pr.y, w: reg.w, h: reg.h, data });
      });
      return { pts: pagePts, timeout: page.timeout, w: disp.w, h: disp.h, rects };
    }
    return {
      // Кусок PES целиком (data) и его время показа → готовые картинки (обычно одна или ни одной)
      feed(u, pts) {
        const out = [];
        if (u.length < 3 || u[0] !== 0x20) return out;
        let o = 2, got = false;
        while (o + 6 <= u.length && u[o] === 0x0f) {
          const type = u[o + 1], len = (u[o + 4] << 8) | u[o + 5], s = o + 6, e = Math.min(s + len, u.length);
          o = s + len;
          if (type === 0x10) {            // страница: какие области и где
            const state = (u[s + 1] >> 2) & 3;
            if (state) { regions = {}; cluts = {}; objects = {}; }
            page = { timeout: u[s], regions: [] };
            pagePts = pts;
            for (let k = s + 2; k + 6 <= e; k += 6) page.regions.push({ id: u[k], x: (u[k + 2] << 8) | u[k + 3], y: (u[k + 4] << 8) | u[k + 5] });
            got = true;
          } else if (type === 0x11) {     // область: размер, глубина цвета, объекты в ней
            const id = u[s], fill = u[s + 1] & 8, w = (u[s + 2] << 8) | u[s + 3], h = (u[s + 4] << 8) | u[s + 5];
            const depth = [0, 2, 4, 8][(u[s + 6] >> 2) & 7] || 4;
            let reg = regions[id];
            if (!reg || reg.w !== w || reg.h !== h) reg = regions[id] = { w, h, px: new Uint8Array(w * h) };
            reg.depth = depth; reg.clut = u[s + 7];
            if (fill) reg.px.fill(depth === 8 ? u[s + 8] : depth === 4 ? u[s + 9] >> 4 : (u[s + 9] >> 2) & 3);
            reg.objs = [];
            for (let k = s + 10; k + 6 <= e;) {
              const ot = u[k + 2] >> 6;
              reg.objs.push({ id: (u[k] << 8) | u[k + 1], x: ((u[k + 2] & 15) << 8) | u[k + 3], y: ((u[k + 4] & 15) << 8) | u[k + 5] });
              k += ot === 1 || ot === 2 ? 8 : 6;
            }
          } else if (type === 0x12) {     // таблица цветов
            const id = u[s], c = cluts[id] || (cluts[id] = defaultClut());
            for (let k = s + 2; k + 4 <= e;) {
              const n = u[k], f = u[k + 1];
              let col;
              if (f & 1) { col = colour(u[k + 2], u[k + 3], u[k + 4], u[k + 5]); k += 6; }
              else { const a = u[k + 2], b = u[k + 3]; col = colour(a & 0xfc, (((a & 3) << 2) | (b >> 6)) << 4, ((b >> 2) & 15) << 4, (b & 3) << 6); k += 4; }
              if (f & 0x80 && n < 4) c[2][n] = col;
              if (f & 0x40 && n < 16) c[4][n] = col;
              if (f & 0x20) c[8][n] = col;
            }
          } else if (type === 0x13) {     // объект: сами точки
            const id = (u[s] << 8) | u[s + 1], coding = (u[s + 2] >> 2) & 3;
            if (coding === 0) {
              const obj = { id, data: u, topLen: (u[s + 3] << 8) | u[s + 4], botLen: (u[s + 5] << 8) | u[s + 6], top: s + 7, skip0: !!(u[s + 2] & 2) };
              if (obj.top + obj.topLen + obj.botLen <= e + 1) { objects[id] = obj; drawObject(obj); }
            }
          } else if (type === 0x14) {     // размер экрана, на который рассчитаны субтитры
            disp = { w: ((u[s + 1] << 8) | u[s + 2]) + 1, h: ((u[s + 3] << 8) | u[s + 4]) + 1 };
          } else if (type === 0x80) {     // конец набора — картинка готова
            if (got) { const f = compose(); if (f) out.push(f); got = false; }
          }
        }
        if (got) { const f = compose(); if (f) out.push(f); }
        return out;
      },
    };
  }
  return { pmt, firstPts, demuxer, decoder };
})();
if (typeof module !== 'undefined') module.exports = DvbSub;
