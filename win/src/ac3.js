// Лупо для компьютера: звук Dolby Digital (AC-3 и E-AC-3) — его не умеет движок Chrome, на котором работает программа.
// 12.12 (Марк): такие каналы (Ultra HD Cinema и др.) не включались вовсе. Теперь картинку играет обычный плеер HLS
// (из списка качеств убирается «ac-3», поэтому он не отказывается от канала), а звук программа берёт из тех же
// кусочков эфира сама, расшифровывает встроенным расшифровщиком FFmpeg (файл ac3/decode-eac3.js) и играет его
// точно в такт с картинкой. Громкость, «без звука» и звук левой/правой половины «Смотреть рядом» — как у видео.
(function () {
  if (window.__lupoAc3) return;
  const native = () => { try { return !!(window.MediaSource && MediaSource.isTypeSupported('audio/mp4; codecs="ac-3"')); } catch (e) { return false; } };
  let mod = null;
  const loadMod = () => mod || (mod = import(new URL('../ac3/decode-eac3.js', location.href).href).catch(e => { mod = null; throw e; }));
  let actx = null;
  const audio = () => {
    if (!actx) actx = new AudioContext({ latencyHint: 'playback' });
    if (actx.state === 'suspended') actx.resume().catch(() => { });
    return actx;
  };
  const isDolby = c => /^(ac-3|ec-3)$/i.test(String(c).trim());

  class Ctl {
    constructor(hls, Hls) {
      this.hls = hls; this.on = false; this.dec = null; this.decP = null;
      this.chunks = []; this.off = {}; this.lastSn = null; this.lastCc = null; this.next = null;
      this.pmt = -1; this.apid = -1; this.pes = null; this.anchor = null; this.timer = 0; this.gain = null;
      hls.on(Hls.Events.INIT_PTS_FOUND, (e, d) => {
        try {
          let b = d.initPTS, ts = d.timescale;
          if (b && typeof b === 'object') { ts = b.timescale; b = b.baseTime; }
          if (d.frag && typeof b === 'number' && ts) this.off[d.frag.cc] = b / ts;
        } catch (er) { }
      });
      hls.on(Hls.Events.MEDIA_ATTACHED, () => this.attach());
      hls.on(Hls.Events.MEDIA_DETACHING, () => this.stopAll());
    }
    // Список качеств: «ac-3» в CODECS — плеер отказался бы от канала. Убираем, звук берём сами
    playlist(txt) {
      if (native() || !/CODECS="[^"]*\b(ac-3|ec-3)\b/i.test(txt)) return txt;
      this.start();
      return txt.replace(/CODECS="([^"]*)"/gi, (m, c) => {
        const l = c.split(',').filter(x => !isDolby(x));
        return l.length ? 'CODECS="' + l.join(',') + '"' : 'CODECS="avc1.640028"';
      });
    }
    start() {
      if (this.on) return;
      this.on = true;
      this.decP = loadMod().then(m => m.decoder()).then(d => { this.dec = d; }).catch(() => { });
      this.attach();
    }
    attach() {
      if (!this.on || !this.hls.media || this.media === this.hls.media) return;
      this.media = this.hls.media;
      const v = this.media, stop = () => this.stopAll(), go = () => this.tick();
      ['pause', 'seeking', 'waiting', 'emptied'].forEach(n => v.addEventListener(n, stop));
      ['playing', 'seeked', 'volumechange', 'ratechange'].forEach(n => v.addEventListener(n, go));
      clearInterval(this.timer);
      this.timer = setInterval(go, 250);
    }
    // Кусочек эфира (MPEG-TS): достаём из него звук Dolby
    frag(buf, f) {
      if (native()) return;
      const u = new Uint8Array(buf);
      if (u[0] !== 0x47) return;
      // Расшифровщик ещё загружается — кусочек подождёт его
      if (this.on && !this.dec) return this.later(buf, f);
      const sn = f && typeof f.sn === 'number' ? f.sn : null, cc = f ? f.cc : 0;
      if (sn !== null && this.lastSn !== null && (sn !== this.lastSn + 1 || cc !== this.lastCc)) { this.next = null; this.pes = null; try { this.dec && this.dec.flush(); } catch (e) { } }
      if (sn !== null && this.chunks.some(c => c.sn === sn && c.cc === cc)) { this.lastSn = sn; this.lastCc = cc; return; }   // этот кусочек уже есть (другое качество)
      this.lastSn = sn; this.lastCc = cc;
      this.cur = { sn, cc, parts: [] };
      for (let p = 0; p + 188 <= u.length; p += 188) {
        if (u[p] !== 0x47) break;
        const pusi = u[p + 1] & 0x40, pid = ((u[p + 1] & 0x1f) << 8) | u[p + 2], afc = (u[p + 3] >> 4) & 3;
        let o = p + 4;
        if (afc & 2) o += 1 + u[p + 4];
        if (!(afc & 1) || o >= p + 188) continue;
        if (pid === 0) {
          if (pusi) o += 1 + u[o];
          const sl = ((u[o + 1] & 0x0f) << 8) | u[o + 2];
          for (let i = o + 8; i + 4 <= Math.min(o + 3 + sl - 4, p + 188); i += 4) { const prog = (u[i] << 8) | u[i + 1]; if (prog) this.pmt = ((u[i + 2] & 0x1f) << 8) | u[i + 3]; }
          continue;
        }
        if (pid === this.pmt) {
          if (pusi) o += 1 + u[o];
          if (u[o] !== 2) continue;
          const sl = ((u[o + 1] & 0x0f) << 8) | u[o + 2], end = Math.min(o + 3 + sl - 4, p + 188);
          let i = o + 12 + (((u[o + 10] & 0x0f) << 8) | u[o + 11]), dolby = -1, other = false;
          while (i + 5 <= end) {
            const st = u[i], ep = ((u[i + 1] & 0x1f) << 8) | u[i + 2], il = ((u[i + 3] & 0x0f) << 8) | u[i + 4];
            let isD = st === 0x81 || st === 0x87;
            if (st === 0x06) for (let k = i + 5; k + 2 <= i + 5 + il && k + 2 <= end; k += 2 + u[k + 1]) if (u[k] === 0x6a || u[k] === 0x7a) isD = true;
            if (isD && dolby < 0) dolby = ep;
            if (st === 0x0f || st === 0x11 || st === 0x03 || st === 0x04) other = true;   // AAC/MP3 — их плеер играет сам
            i += 5 + il;
          }
          // Есть обычный звук — Dolby не нужен; нет — играем Dolby сами
          if (dolby >= 0 && !other) { if (this.apid !== dolby) { this.apid = dolby; this.pes = null; } this.start(); }
          else this.apid = -1;
          continue;
        }
        if (pid === this.apid && this.on) {
          if (pusi) {
            this.flushPes();
            if (u[o] === 0 && u[o + 1] === 0 && u[o + 2] === 1) {
              let pts = null;
              if (u[o + 7] & 0x80) pts = (u[o + 9] & 0x0e) * 536870912 + u[o + 10] * 4194304 + (u[o + 11] & 0xfe) * 16384 + u[o + 12] * 128 + (u[o + 13] >> 1);
              this.pes = { pts, data: [u.subarray(o + 9 + u[o + 8], p + 188)] };
            }
          } else if (this.pes) this.pes.data.push(u.subarray(o, p + 188));
        }
      }
      this.flushPes();
      if (this.on && !this.dec) { this.cur = null; this.lastSn = null; return this.later(buf, f); }
      this.store();
    }
    later(buf, f) {
      (this.pend = this.pend || []).push([buf.slice(0), f]);
      if (this.pendHook || !this.decP) return;
      this.pendHook = true;
      this.decP.then(() => { const l = this.pend || []; this.pend = []; if (this.dec) l.forEach(([b, ff]) => this.frag(b, ff)); });
    }
    flushPes() {
      const pe = this.pes; this.pes = null;
      if (!pe || !this.dec || !this.cur) return;
      let n = 0; pe.data.forEach(d => n += d.length);
      const all = new Uint8Array(n); n = 0; pe.data.forEach(d => { all.set(d, n); n += d.length; });
      let r;
      try { r = this.dec.decode(all); } catch (e) { return; }
      if (!r || !r.channelData || !r.channelData.length || !r.sampleRate) return;
      const len = r.channelData[0].length;
      // Время звука: по метке PES; если звук идёт подряд — продолжаем без щелчков
      let t = this.next;
      if (pe.pts !== null && (t === null || Math.abs(pe.pts - t) > 0.25 * 90000)) t = pe.pts;
      if (t === null) return;
      this.cur.parts.push({ t, sr: r.sampleRate, ch: r.channelData });
      this.next = t + len / r.sampleRate * 90000;
    }
    // Звук одного кусочка эфира — одним куском (меньше стыков)
    store() {
      const c = this.cur; this.cur = null;
      if (!c || !c.parts.length) return;
      const sr = c.parts[0].sr, nch = c.parts[0].ch.length;
      const same = c.parts.filter(x => x.sr === sr && x.ch.length === nch);
      let n = 0; same.forEach(x => n += x.ch[0].length);
      const ch = Array.from({ length: nch }, (_, k) => { const o = new Float32Array(n); let q = 0; same.forEach(x => { o.set(x.ch[k], q); q += x.ch[k].length; }); return o; });
      this.chunks.push({ sn: c.sn, cc: c.cc, pts: same[0].t, sr, ch, dur: n / sr, src: null, buf: null });
      this.chunks.sort((a, b) => (a.cc - b.cc) || (a.pts - b.pts));
      if (this.chunks.length > 40) this.chunks.splice(0, this.chunks.length - 40);
    }
    mt(c) { const o = this.off[c.cc]; if (typeof o !== 'number') return null; let t = c.pts / 90000 - o; if (t < -3600) t += 8589934592 / 90000; return t; }
    stopAll() {
      this.chunks.forEach(c => { if (c.src) { try { c.src.stop(); } catch (e) { } c.src = null; } });
      this.anchor = null;
    }
    tick() {
      const v = this.media;
      if (!this.on || !v) return;
      if (this.hls.__lupoDead || !document.contains(v)) return this.destroy();
      const a = audio();
      if (!this.gain) { this.gain = a.createGain(); this.gain.connect(a.destination); }
      this.gain.gain.value = v.muted ? 0 : v.volume;
      if (v.paused || v.seeking || v.readyState < 3 || v.playbackRate !== 1) return this.stopAll();
      const ct = v.currentTime, now = a.currentTime;
      // Часы видео и звука разошлись (видео подвисло) — заново выравниваем
      if (this.anchor && Math.abs(this.anchor.mt + (now - this.anchor.at) - ct) > 0.12) this.stopAll();
      if (!this.anchor) this.anchor = { mt: ct, at: now + 0.05 };
      const an = this.anchor;
      for (const c of this.chunks) {
        if (c.src) continue;
        const t = this.mt(c);
        if (t === null || t + c.dur < ct - 0.05 || t > ct + 4) continue;
        let when = an.at + (t - an.mt), offs = 0;
        if (when < now) { offs = now - when; when = now; }
        if (offs >= c.dur) continue;
        if (!c.buf) { c.buf = a.createBuffer(c.ch.length, c.ch[0].length, c.sr); c.ch.forEach((d, k) => c.buf.copyToChannel(d, k)); }
        const s = a.createBufferSource(); s.buffer = c.buf; s.connect(this.gain);
        s.onended = () => { if (c.src === s) c.src = null; c.done = true; };
        s.start(when, offs);
        c.src = s;
      }
      // Отыгранное убираем из памяти
      this.chunks = this.chunks.filter(c => { const t = this.mt(c); return c.src || t === null || t + c.dur > ct - 3; });
    }
    destroy() {
      this.stopAll(); clearInterval(this.timer); this.on = false; this.chunks = [];
      try { this.gain && this.gain.disconnect(); } catch (e) { }
      try { this.dec && this.dec.free(); } catch (e) { }
      this.dec = null;
    }
  }

  // Плеер HLS с этой вставкой: свои «загрузчики» списка и кусочков эфира смотрят, есть ли там Dolby
  window.__lupoAc3 = function (Hls) {
    if (!Hls || Hls.__lupoAc3) return Hls;
    const Base = Hls.DefaultConfig && Hls.DefaultConfig.loader;
    if (!Base) return Hls;
    const mk = (kind, ctl) => class extends Base {
      load(context, config, cb) {
        if (!native()) {
          const ok = cb.onSuccess;
          cb = Object.assign({}, cb, {
            onSuccess: (res, stats, ctx, nd) => {
              try {
                if (kind === 'p' && res && typeof res.data === 'string') res.data = ctl.playlist(res.data);
                else if (kind === 'f' && res && res.data instanceof ArrayBuffer) ctl.frag(res.data, ctx && ctx.frag);
              } catch (e) { }
              return ok(res, stats, ctx, nd);
            }
          });
        }
        return super.load(context, config, cb);
      }
    };
    class LHls extends Hls {
      constructor(cfg) {
        const box = {};
        cfg = Object.assign({}, cfg || {});
        // 12.12 (Марк): при быстром щёлканье канал иногда «не заходил», а туда-обратно — сразу шёл: первый запрос списка
        // к серверу повисал, и плеер ждал его 10 секунд. Ждём не больше 5 с и спрашиваем заново
        if (cfg.manifestLoadingTimeOut === undefined) cfg.manifestLoadingTimeOut = 5000;
        if (cfg.levelLoadingTimeOut === undefined) cfg.levelLoadingTimeOut = 5000;
        const ctlP = { playlist: t => box.c ? box.c.playlist(t) : t, frag: (b, f) => box.c && box.c.frag(b, f) };
        if (!cfg.pLoader) cfg.pLoader = mk('p', ctlP);
        if (!cfg.fLoader) cfg.fLoader = mk('f', ctlP);
        super(cfg);
        box.c = new Ctl(this, Hls);
        this.__lupoAc3Ctl = box.c;
      }
      destroy() { try { this.__lupoAc3Ctl && this.__lupoAc3Ctl.destroy(); } catch (e) { } return super.destroy(); }
    }
    LHls.__lupoAc3 = true;
    return LHls;
  };
})();
