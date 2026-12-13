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

  // SPS H.264 в данных: true — чересстрочное (frame_mbs_only_flag = 0), false — обычное, null — SPS не найден
  function spsInterlaced(b) {
    for (let i = 0; i + 4 < b.length; i++) {
      if (b[i] !== 0 || b[i + 1] !== 0 || b[i + 2] !== 1 || (b[i + 3] & 0x1f) !== 7) continue;
      const r = [];
      for (let k = i + 4; k < Math.min(b.length, i + 120); k++) { if (k >= i + 6 && b[k] === 3 && b[k - 1] === 0 && b[k - 2] === 0) continue; r.push(b[k]); }
      let bit = 0;
      const b1 = () => { const v = (r[bit >> 3] >> (7 - (bit & 7))) & 1; bit++; return v; };
      const bits = n => { let v = 0; for (let j = 0; j < n; j++) v = v * 2 + b1(); return v; };
      const ue = () => { let z = 0; while (!b1()) { if (++z > 31) throw 0; } return (1 << z) - 1 + bits(z); };
      const se = () => { const v = ue(); return v & 1 ? (v + 1) >> 1 : -(v >> 1); };
      try {
        const prof = bits(8); bits(16); ue();
        if ([100, 110, 122, 244, 44, 83, 86, 118, 128, 138, 139, 134, 135].indexOf(prof) >= 0) {
          const cf = ue(); if (cf === 3) b1(); ue(); ue(); b1();
          if (b1()) for (let j = 0; j < (cf !== 3 ? 8 : 12); j++) if (b1()) { let last = 8, next = 8; const n = j < 6 ? 16 : 64; for (let k = 0; k < n; k++) { if (next) next = (last + se() + 256) % 256; last = next || last; } }
        }
        ue(); const poc = ue();
        if (poc === 0) ue(); else if (poc === 1) { b1(); se(); se(); const n = ue(); for (let j = 0; j < n; j++) se(); }
        ue(); b1(); ue(); ue();
        return b1() === 0;
      } catch (e) { return null; }
    }
    return null;
  }

  // Показ кадров своего расшифровщика поверх элемента <video> (на том же месте и того же размера), в такт со звуком
  const VS = 'attribute vec2 p;varying vec2 t;void main(){t=vec2((p.x+1.)/2.,(1.-p.y)/2.);gl_Position=vec4(p,0.,1.);}';
  const FS = 'precision mediump float;varying vec2 t;uniform sampler2D Y,U,V;uniform float il,dy;' +
    'float s(sampler2D x,vec2 c){return il>.5?(texture2D(x,c-vec2(0.,dy))+2.*texture2D(x,c)+texture2D(x,c+vec2(0.,dy))).r*.25:texture2D(x,c).r;}' +
    'void main(){float y=1.1643*(s(Y,t)-.0625),u=texture2D(U,t).r-.5,v=texture2D(V,t).r-.5;' +
    'gl_FragColor=vec4(y+1.7927*v,y-.2132*u-.5329*v,y+2.1124*u,1.);}';
  class Vid {
    constructor(ctl) {
      this.ctl = ctl; this.frames = []; this.w = 0; this.h = 0; this.dead = false; this.lastSent = 0; this.cc = 0; this.shown = null;
      // Расшифровщик берём уже готовый (с прошлого канала): не тратим время на его запуск при переключении
      const spare = Vid.spare.pop();
      this.worker = spare || new Worker(new URL('../h264/h264-worker.js', location.href).href);
      this.worker.onmessage = ev => this.msg(ev.data);
      this.worker.onerror = ev => { try { (window.__lupoEv = window.__lupoEv || []).push('h264: ' + (ev && ev.message)); } catch (e) { } };
      if (!spare) this.worker.postMessage({ t: 'init' });
      // свой номер: кадры прошлого канала, если ещё в пути, не показываем
      this.gen = ++Vid.gen;
      this.worker.postMessage({ t: 'flush', gen: this.gen });
      const cv = this.cv = document.createElement('canvas');
      cv.className = 'lupo-vid';
      cv.style.cssText = 'position:absolute;pointer-events:none;background:#000;display:none';
      const gl = this.gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: false });
      const sh = (ty, src) => { const o = gl.createShader(ty); gl.shaderSource(o, src); gl.compileShader(o); return o; };
      const pr = this.pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
      const bf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const pl = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(pl); gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
      this.tx = ['Y', 'U', 'V'].map((n, i) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(gl.getUniformLocation(pr, n), i);
        return t;
      });
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      this.uIl = gl.getUniformLocation(pr, 'il'); this.uDy = gl.getUniformLocation(pr, 'dy');
      const loop = () => { if (this.dead) return; try { this.tick(); } catch (e) { } this.raf = requestAnimationFrame(loop); };
      this.raf = requestAnimationFrame(loop);
    }
    msg(m) {
      if (this.dead) return;
      this.nmsg = (this.nmsg || 0) + 1; this.lastMsg = m.t;
      if (m.t === 'frame') {
        if (m.gen !== this.gen) { this.ret([m]); return; }
        this.frames.push(m);
        if (this.frames.length > 60) this.ret(this.frames.splice(0, this.frames.length - 60));
      } else if (m.t === 'error') { try { (window.__lupoEv = window.__lupoEv || []).push('h264:' + m.msg); } catch (e) { } }
    }
    // Отыгранные кадры — память обратно расшифровщику
    ret(list) { for (const f of list) { if (f.buf && f.buf.byteLength) { try { this.worker.postMessage({ t: 'ret', buf: f.buf }, [f.buf]); } catch (e) { } } } }
    au(pts, cc, data) {
      this.cc = cc; this.nau = (this.nau || 0) + 1;
      this.worker.postMessage({ t: 'au', pts, cc, data: data.buffer }, [data.buffer]);
    }
    mt(f) { const o = this.ctl.off[f.cc]; if (typeof o !== 'number') return null; let t = f.pts / 90000 - o; if (t < -3600) t += 8589934592 / 90000; return t; }
    tick() {
      const v = this.ctl.hls.media, cv = this.cv;
      if (!v || !v.parentNode) { cv.style.display = 'none'; return; }
      const ct = v.currentTime, now = performance.now();
      // расшифровщику: на сколько вперёд готовить кадры (и когда видео сейчас не на экране — чтобы при показе всё было готово)
      const o = this.ctl.off[this.cc];
      if (typeof o === 'number' && now - this.lastSent > 100) { this.lastSent = now; this.worker.postMessage({ t: 'time', pts: Math.round((ct + o + 0.6) * 90000) }); }
      // 13.12: «рядом» на 4 окна — окна без звука расшифровываются облегчённо
      const quiet = !!(v.muted && document.documentElement.classList.contains('split-quad'));
      if (quiet !== this.quiet) { this.quiet = quiet; this.worker.postMessage({ t: 'quiet', on: quiet }); }
      if (cv.parentNode !== v.parentNode || cv.previousSibling !== v) v.parentNode.insertBefore(cv, v.nextSibling);
      // место и размер — как у самого <video>
      const st = getComputedStyle(v);
      const show = st.display !== 'none' && st.visibility !== 'hidden' && v.offsetWidth > 0;
      if (!show) {
        cv.style.display = 'none';
        // не на экране: отыгранные кадры просто убираем
        const old = this.frames.filter(f => { const t = this.mt(f); return t !== null && t < ct - 0.1; });
        if (old.length) { this.frames = this.frames.filter(f => old.indexOf(f) < 0); this.ret(old); }
        return;
      }
      const L = v.offsetLeft + 'px', T = v.offsetTop + 'px', W = v.offsetWidth + 'px', H = v.offsetHeight + 'px';
      if (cv.style.left !== L) cv.style.left = L; if (cv.style.top !== T) cv.style.top = T;
      if (cv.style.width !== W) cv.style.width = W; if (cv.style.height !== H) cv.style.height = H;
      if (cv.style.zIndex !== st.zIndex) cv.style.zIndex = st.zIndex;
      let pick = null;
      for (const f of this.frames) { const t = this.mt(f); if (t !== null && t <= ct + 0.01 && (!pick || t >= pick.T)) { pick = f; pick.T = t; } }
      // 12.12 (Марк): в начале канала расшифровщик ещё догоняет экран — его старые кадры не показываем,
      // иначе первые секунды картинка шла «ускоренно». Ждём кадр, который совпадает с тем, что звучит сейчас
      if (pick && pick.T < ct - 0.12 && !v.paused) {
        const old = this.frames.filter(f => { const t = this.mt(f); return t !== null && t <= pick.T; });
        this.frames = this.frames.filter(f => old.indexOf(f) < 0); this.ret(old);
        pick = null;
      }
      if (pick) {
        const old = [];
        this.frames = this.frames.filter(f => { const t = this.mt(f); const keep = t === null || t > pick.T; if (!keep && f !== pick) old.push(f); return keep; });
        this.draw(pick);
        if (this.prev && this.prev !== pick) old.push(this.prev);
        this.prev = pick;
        this.ret(old);
      }
      if (this.shown) cv.style.display = '';
    }
    draw(f) {
      const gl = this.gl, cv = this.cv, w = f.w, h = f.h, cw = w >> 1, ch = h >> 1, b = new Uint8Array(f.buf);
      this.w = w; this.h = h;
      const dw = Math.max(2, Math.round(this.cv.clientWidth * (window.devicePixelRatio || 1))), dh = Math.max(2, Math.round(this.cv.clientHeight * (window.devicePixelRatio || 1)));
      if (cv.width !== dw) cv.width = dw; if (cv.height !== dh) cv.height = dh;
      const planes = [[b.subarray(0, w * h), w, h], [b.subarray(w * h, w * h + cw * ch), cw, ch], [b.subarray(w * h + cw * ch), cw, ch]];
      planes.forEach((pl, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tx[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, pl[1], pl[2], 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, pl[0]); });
      // картинка целиком внутри окна, с полями (как object-fit: contain), с учётом формы пикселя (SAR)
      const ar = (w * (f.sar || 1)) / h, war = dw / dh;
      let vw = dw, vh = dh;
      if (war > ar) vw = Math.round(dh * ar); else vh = Math.round(dw / ar);
      gl.viewport(0, 0, dw, dh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.viewport((dw - vw) >> 1, (dh - vh) >> 1, vw, vh);
      gl.uniform1f(this.uIl, f.il ? 1 : 0); gl.uniform1f(this.uDy, 1 / h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!this.shown && this.ctl.hls.media && this.ctl.hls.media.id === 'video') {
        // Картинка есть — это не радио: убираем экран радио и забываем «только звук» для этого канала
        // (раньше, без своего расшифровщика, такой канал мог запомниться как радио — звук без картинки)
        try {
          const k = window.__lupoCurUrl, a = JSON.parse(localStorage.getItem('lupo.win.audio') || '[]');
          if (k && a.indexOf(k) >= 0) localStorage.setItem('lupo.win.audio', JSON.stringify(a.filter(x => x !== k)));
          if (typeof Radio !== 'undefined' && Radio.isOn && Radio.isOn()) Radio.hide();
        } catch (e) { }
      }
      this.shown = f;
    }
    destroy() {
      this.dead = true; cancelAnimationFrame(this.raf);
      // Расшифровщик не выключаем, а очищаем и оставляем про запас (до двух) — следующий канал 1080i начнётся быстрее
      try {
        this.worker.onmessage = null;
        if (Vid.spare.length < 2) { this.worker.postMessage({ t: 'flush', gen: -1 }); Vid.spare.push(this.worker); } else this.worker.terminate();
      } catch (e) { }
      try { this.cv.remove(); } catch (e) { }
      try { const x = this.gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); } catch (e) { }
    }
  }

  Vid.spare = []; Vid.gen = 0;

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
      hls.on(Hls.Events.MEDIA_ATTACHED, () => { this.attach(); if (hls.media && hls.media.id === 'video') window.__lupoMainHls = hls; });
      hls.on(Hls.Events.FRAG_BUFFERED, () => { this.appended = true; });
      this.atr = []; this.asel = 0; this.appended = false; this.Hls = Hls;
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
    // Звуковые дорожки внутри потока MPEG-TS (несколько PID звука: английский, русский…). Движок Chrome берёт только
    // первую. Выбранную дорожку программа подставляет на место первой (меняет номера PID в пакетах) — тогда
    // играет она. Список дорожек отдаётся в меню «Звуковая дорожка», язык из настроек выбирается сам
    tracks(u) {
      let pmt = -1;
      for (let p = 0; p + 188 <= u.length && p < 188 * 400; p += 188) {
        if (u[p] !== 0x47) return;
        const pusi = u[p + 1] & 0x40, pid = ((u[p + 1] & 0x1f) << 8) | u[p + 2], afc = (u[p + 3] >> 4) & 3;
        let o = p + 4;
        if (afc & 2) o += 1 + u[p + 4];
        if (!(afc & 1) || !pusi || o >= p + 188) continue;
        if (pid === 0) { const q = o + 1 + u[o]; pmt = ((u[q + 10] & 0x1f) << 8) | u[q + 11]; continue; }
        if (pid !== pmt) continue;
        const q = o + 1 + u[o];
        if (u[q] !== 2) return;
        const sl = ((u[q + 1] & 0x0f) << 8) | u[q + 2], end = Math.min(q + 3 + sl - 4, p + 188);
        let i = q + 12 + (((u[q + 10] & 0x0f) << 8) | u[q + 11]);
        const aud = [];
        while (i + 5 <= end) {
          const st = u[i], ep = ((u[i + 1] & 0x1f) << 8) | u[i + 2], il = ((u[i + 3] & 0x0f) << 8) | u[i + 4];
          let lang = '', kind = null;
          if (st === 0x0f || st === 0x11 || st === 0x03 || st === 0x04 || st === 0x81 || st === 0x87) kind = st === 0x04 ? 0x03 : st;
          for (let k = i + 5; k + 2 <= i + 5 + il && k + 2 <= end; k += 2 + u[k + 1]) {
            if (u[k] === 0x0a && u[k + 1] >= 3) lang = String.fromCharCode(u[k + 2], u[k + 3], u[k + 4]).replace(/[^a-z]/gi, '').toLowerCase();
            if (st === 0x06 && (u[k] === 0x6a || u[k] === 0x7a)) kind = 0x81;
          }
          if (kind !== null) aud.push({ pid: ep, kind, lang });
          i += 5 + il;
        }
        // Подставлять можно только дорожку того же вида, что и первая (AAC на место AAC и т. п.)
        const same = aud.filter(a => aud.length && a.kind === aud[0].kind);
        const key = same.map(a => a.pid + a.lang).join('|');
        if (same.length > 1 && key !== this.atrKey) {
          this.atrKey = key; this.atr = same;
          if (this.asel >= same.length) this.asel = 0;
          // Сразу сообщаем программе: она выберет язык из настроек или запомненную дорожку ещё до показа
          try { if (this.hls.media && this.hls.media.id === 'video' && typeof Player !== 'undefined' && Player.emitTracks) Player.emitTracks(); } catch (e) { }
        } else if (same.length < 2) { this.atr = []; this.atrKey = ''; this.asel = 0; }
        return;
      }
    }
    swap(u) {
      if (!this.asel || this.atr.length < 2) return;
      const a = this.atr[0].pid, b = this.atr[this.asel] && this.atr[this.asel].pid;
      if (b === undefined || a === b) return;
      for (let p = 0; p + 188 <= u.length; p += 188) {
        if (u[p] !== 0x47) break;
        const pid = ((u[p + 1] & 0x1f) << 8) | u[p + 2];
        const to = pid === b ? a : pid === a ? b : -1;
        if (to < 0) continue;
        u[p + 1] = (u[p + 1] & 0xe0) | (to >> 8); u[p + 2] = to & 0xff;
      }
    }
    select(i) {
      if (!(i >= 0 && i < this.atr.length) || i === this.asel) return;
      this.asel = i;
      if (!this.appended) return;
      // Уже накоплен эфир со старой дорожкой — перечитываем его заново с новой (короткая пауза)
      const h = this.hls;
      try {
        const auto = h.autoLevelEnabled, lvl = h.currentLevel;
        h.currentLevel = lvl >= 0 ? lvl : 0;
        if (auto) setTimeout(() => { try { if (!h.__lupoDead) h.nextLevel = -1; } catch (e) { } }, 4000);
      } catch (e) { }
    }
    // Чересстрочное видео H.264 (1080i, поле за полем): движок Chrome его не показывает (звук есть, экран чёрный).
    // Такой канал программа показывает сама: видео из кусочка эфира уходит в свой расшифровщик (h264/), а плееру HLS
    // остаётся только звук (видео в таблице PMT помечается как «не видео»). Обычные каналы это не трогает
    video(u, f) {
      if (this.vidOff) return;
      const cc = f ? f.cc : 0;
      let pmtPid = -1, vpid = this.vpid === undefined ? -1 : this.vpid;
      const pes = [];
      let cur = this.vpes || null;
      for (let p = 0; p + 188 <= u.length; p += 188) {
        if (u[p] !== 0x47) break;
        const pusi = u[p + 1] & 0x40, pid = ((u[p + 1] & 0x1f) << 8) | u[p + 2], afc = (u[p + 3] >> 4) & 3;
        let o = p + 4;
        if (afc & 2) o += 1 + u[p + 4];
        if (!(afc & 1) || o >= p + 188) continue;
        if (pid === 0 && pusi) { const q = o + 1 + u[o]; pmtPid = ((u[q + 10] & 0x1f) << 8) | u[q + 11]; continue; }
        if (pid === pmtPid && pusi) {
          const q = o + 1 + u[o];
          if (u[q] !== 2) continue;
          const sl = ((u[q + 1] & 0x0f) << 8) | u[q + 2], end = Math.min(q + 3 + sl - 4, p + 188);
          let i = q + 12 + (((u[q + 10] & 0x0f) << 8) | u[q + 11]);
          while (i + 5 <= end) {
            if (u[i] === 0x1b) { vpid = ((u[i + 1] & 0x1f) << 8) | u[i + 2]; this.vpid = vpid; if (this.vid) u[i] = 0x05; }
            i += 5 + (((u[i + 3] & 0x0f) << 8) | u[i + 4]);
          }
          continue;
        }
        if (pid !== vpid || vpid < 0) continue;
        if (pusi && u[o] === 0 && u[o + 1] === 0 && u[o + 2] === 1) {
          if (cur) pes.push(cur);
          let pts = cur ? cur.pts : -1;
          if (u[o + 7] & 0x80) pts = (u[o + 9] & 0x0e) * 536870912 + u[o + 10] * 4194304 + (u[o + 11] & 0xfe) * 16384 + u[o + 12] * 128 + (u[o + 13] >> 1);
          cur = { pts, parts: [u.slice(o + 9 + u[o + 8], p + 188)] };
        } else if (cur) cur.parts.push(u.slice(o, p + 188));
      }
      if (cur) { pes.push(cur); cur = null; }
      this.vpes = null;
      const join = x => { let n = 0; x.parts.forEach(a => n += a.length); const b = new Uint8Array(n); n = 0; x.parts.forEach(a => { b.set(a, n); n += a.length; }); return b; };
      if (!this.vid) {
        if (this.vidChecked) return;
        // Ищем SPS: frame_mbs_only_flag = 0 — видео чересстрочное
        for (const x of pes) {
          const b = join(x), il = spsInterlaced(b);
          if (il === null) continue;
          this.vidChecked = true;
          if (!il) { this.vidOff = true; return; }
          if (typeof Worker !== 'function') { this.vidOff = true; return; }
          this.vid = new Vid(this);
          // этот же кусочек: видео в PMT уже помечаем, чтобы плеер HLS его не брал
          this.video(u, f);
          return;
        }
        return;
      }
      for (const x of pes) if (x.pts >= 0) this.vid.au(x.pts, cc, join(x));
    }
    frag(buf, f) {
      const u = new Uint8Array(buf);
      if (u[0] !== 0x47) return;
      try { this.tracks(u); this.swap(u); } catch (e) { }
      // Субтитры-картинки DVB: тот же кусок эфира отдаём программе (она их рисует сама, см. app.js dvbBeginDesk)
      try { if (this.hls.media && this.hls.media.id === 'video' && window.__lupoDvbSeg) window.__lupoDvbSeg(u, f ? f.cc : 0, this); } catch (e) { }
      try { this.video(u, f); } catch (e) { }
      if (native()) return;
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
      try { this.vid && this.vid.destroy(); } catch (e) { } this.vid = null;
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
        {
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
      destroy() { try { this.__lupoAc3Ctl && this.__lupoAc3Ctl.destroy(); } catch (e) { } if (window.__lupoMainHls === this) window.__lupoMainHls = null; return super.destroy(); }
    }
    LHls.__lupoAc3 = true;
    return LHls;
  };
})();
