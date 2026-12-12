// Лупо для компьютера: браузерный плеер HLS терпеливо ждёт каналы с медленным стартом.
// На телевизоре Samsung такие каналы играет родной плеер, который ждёт сам; здесь ждёт эта вставка:
// пока канал ни разу не заиграл, ошибка загрузки списка (404, пустой ответ, не разобрался) не показывается,
// а загрузка повторяется каждые 2,5 с до минуты. Заиграл — всё как раньше.
(function () {
  if (window.__lupoPatch) return;
  window.__lupoPatch = 1;
  let real;
  Object.defineProperty(window, 'Hls', { configurable: true, get() { return real; }, set(v) { real = wrap(v); } });
  function wrap(Hls) {
    try {
      if (!Hls || !Hls.prototype || typeof Hls.prototype.trigger !== 'function' || Hls.__lupoWrapped) return Hls;
      const E = Hls.Events, T = Hls.ErrorTypes;
      const RETRY = ['manifestLoadError', 'manifestLoadTimeOut', 'manifestParsingError', 'levelLoadError', 'levelLoadTimeOut', 'levelParsingError'];
      const BUDGET = 60000, GAP = 2500;
      // Ждать терпеливо — только для настоящих списков HLS (в адресе «m3u8» или уже проверено, что там список).
      // Адрес без «m3u8» может оказаться сплошным потоком MPEG-TS: его ошибку не прячем, программа включит TS-плеер
      const knownHls = u => { u = String(u || ''); if (/m3u8/i.test(u)) return true; try { return JSON.parse(localStorage.getItem('lupo.win.lists') || '[]').indexOf(u.split('#')[0]) >= 0; } catch (e) { return false; } };
      const trig = Hls.prototype.trigger, destroy = Hls.prototype.destroy;
      Hls.prototype.trigger = function (ev, data) {
        try {
          (window.__lupoEv = window.__lupoEv || []).push(String(ev).replace('hls', '') + (data && typeof data.details === 'string' ? ':' + data.details : '') + (data && data.fatal ? '!' : ''));
          if (window.__lupoEv.length > 12) window.__lupoEv.shift();
          if (ev === E.FRAG_LOADED || ev === E.FRAG_BUFFERED) this.__lupoPlayed = true;
          if (ev === E.MANIFEST_LOADING) { this.__lupoT0 = this.__lupoT0 || Date.now(); }
          if (ev === E.ERROR && data && data.fatal && data.type === T.NETWORK_ERROR && RETRY.indexOf(data.details) >= 0 && knownHls(this.url) && !this.__lupoPlayed && !this.__lupoDead) {
            this.__lupoT0 = this.__lupoT0 || Date.now();
            if (Date.now() - this.__lupoT0 < BUDGET) {
              if (!this.__lupoTimer) {
                this.__lupoTimer = setTimeout(() => {
                  this.__lupoTimer = null;
                  if (this.__lupoDead) return;
                  try { this.stopLoad(); this.loadSource(this.url); } catch (e) { }
                }, GAP);
              }
              return true;   // ошибку не показываем — ждём ещё
            }
          }
        } catch (e) { }
        return trig.apply(this, arguments);
      };
      Hls.prototype.destroy = function () {
        this.__lupoDead = true;
        if (this.__lupoTimer) { clearTimeout(this.__lupoTimer); this.__lupoTimer = null; }
        return destroy.apply(this, arguments);
      };
      // Радио и другие потоки без «.m3u8» в адресе (icecast.live/up2dance и т.п.): программа сперва считает их HLS.
      // Смотрим первые байты: не список (#EXTM3U) — это обычный звуковой поток, отдаём его <video> напрямую.
      const load = Hls.prototype.loadSource;
      Hls.prototype.loadSource = function (url) {
        const self = this, args = arguments;
        if (self.__lupoSniffed || !/^https?:/i.test(String(url)) || /m3u8/i.test(String(url))) return load.apply(self, args);
        self.__lupoSniffed = true;
        self.__lupoDead = false;
        // Уже знаем, что это обычный звуковой поток — сразу отдаём его <video>, без проверки (быстрый старт)
        const plainKey = String(url).split('#')[0];
        let plain = []; try { plain = JSON.parse(localStorage.getItem('lupo.win.plain') || '[]'); } catch (e) { }
        const direct = () => {
          const media = self.media;
          if (!media) return false;
          self.__lupoDead = true;
          try { self.stopLoad(); } catch (e) { }
          try { self.detachMedia(); } catch (e) { }
          media.src = url;
          // Не заиграло (ошибка формата) — забываем «обычный поток», чтобы в следующий раз проверить заново
          media.addEventListener('error', function forget() { media.removeEventListener('error', forget); try { const l = JSON.parse(localStorage.getItem('lupo.win.plain') || '[]').filter(x => x !== plainKey); localStorage.setItem('lupo.win.plain', JSON.stringify(l)); } catch (e) { } });
          try { media.play().catch(() => { }); } catch (e) { }
          return true;
        };
        let lists = []; try { lists = JSON.parse(localStorage.getItem('lupo.win.lists') || '[]'); } catch (e) { }
        if (lists.indexOf(plainKey) >= 0) return load.apply(self, args);   // уже знаем: это список HLS — без лишней проверки
        if (plain.indexOf(plainKey) >= 0) { setTimeout(() => { if (!direct()) load.apply(self, args); }, 0); return; }
        const ac = new AbortController();
        let done = false;
        const go = () => { if (done) return; done = true; try { ac.abort(); } catch (e) { } try { load.apply(self, args); } catch (e) { } };
        const timer = setTimeout(go, 8000);   // сервер молчит — пусть решает обычный путь (с терпеливым ожиданием)
        fetch(url, { signal: ac.signal, headers: { 'Icy-MetaData': '0' }, cache: 'no-store' }).then(async r => {
          if (done) return;
          if (!r.ok) { clearTimeout(timer); return go(); }
          const rd = r.body.getReader();
          let got = new Uint8Array(0);
          while (got.length < 16) { const x = await rd.read(); if (x.done) break; const n = new Uint8Array(got.length + x.value.length); n.set(got); n.set(x.value, got.length); got = n; }
          clearTimeout(timer);
          if (done) return;
          const head = new TextDecoder('latin1').decode(got.subarray(0, 16)).replace(/^\uFEFF|^ï»¿/, '').trimStart();
          const isList = head.indexOf('#EXTM3U') === 0 || head.charAt(0) === '#' || head.charAt(0) === '<';
          // MPEG-TS (видео без «.ts» в адресе) обычному <video> не по зубам — пусть идёт прежним путём (HLS → TS)
          const isTs = got[0] === 0x47;
          if (isList) { try { if (lists.indexOf(plainKey) < 0) { lists.push(plainKey); localStorage.setItem('lupo.win.lists', JSON.stringify(lists.slice(-500))); } } catch (e) { } }
          if (isList) return go();
          if (isTs) {
            // Сплошной поток MPEG-TS (сервер отдаёт его без конца): сразу говорим программе «это не список» —
            // она запомнит формат и включит TS-плеер (раньше список HLS ждал конца потока и канал не поднимался)
            done = true; try { ac.abort(); } catch (e) { }
            try { self.url = url; } catch (e) { }
            setTimeout(() => { try { self.trigger(Hls.Events.ERROR, { type: Hls.ErrorTypes.NETWORK_ERROR, details: 'manifestParsingError', fatal: true, url: url, reason: 'MPEG-TS stream' }); } catch (e) { } }, 0);
            return;
          }
          // Обычным <video> играем только то, что точно звук/видеофайл (MP3, AAC, OGG, FLAC, MP4…).
          // Пустой ответ или непонятные байты — не запоминаем, пусть решает обычный путь
          const b = got;
          const isAudio = b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0) ||
            (b[0] === 0x4F && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) || (b[0] === 0x66 && b[1] === 0x4C && b[2] === 0x61 && b[3] === 0x43) ||
            (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) || (b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) ||
            (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3));
          if (!isAudio) return go();
          done = true;
          try { ac.abort(); } catch (e) { }
          try { if (plain.indexOf(plainKey) < 0) { plain.push(plainKey); localStorage.setItem('lupo.win.plain', JSON.stringify(plain.slice(-500))); } } catch (e) { }
          if (!direct()) load.apply(self, args);
        }).catch(() => { clearTimeout(timer); go(); });
      };
      Hls.__lupoWrapped = true;
    } catch (e) { }
    // Звук Dolby (AC-3): см. ac3.js
    try { if (window.__lupoAc3) return window.__lupoAc3(Hls); } catch (e) { }
    return Hls;
  }
})();

// Радио без «радио» в названии и без картинки: программа узнаёт «только звук» по числу звуковых каналов,
// а у обычного потока (без HLS) их не видно — экран оставался чёрным. Если кадра нет, а звук идёт — считаем звук стерео.
(function () {
  let n = 0;
  const t = setInterval(() => {
    try {
      if (typeof Player !== 'undefined' && Player && typeof Player.info === 'function') {
        clearInterval(t);
        const key = u => String(u || '').split('|')[0].split('#')[0];
        const store = () => { try { return JSON.parse(localStorage.getItem('lupo.win.audio') || '[]'); } catch (e) { return []; } };
        // Звуковые дорожки внутри потока MPEG-TS (см. ac3.js): меню «Звуковая дорожка» и язык звука из настроек
        const ctlNow = () => { const h = window.__lupoMainHls; const c = h && !h.__lupoDead && h.__lupoAc3Ctl; return c && c.atr && c.atr.length > 1 ? c : null; };
        const origTracks = Player.audioTracks, origSetAudio = Player.setAudio;
        Player.audioTracks = function () {
          const c = ctlNow();
          if (c) return c.atr.map((a, i) => ({ lang: a.lang, name: '', on: i === c.asel }));
          return origTracks.apply(this, arguments);
        };
        Player.setAudio = function (i) {
          const c = ctlNow();
          if (c) return c.select(i);
          return origSetAudio.apply(this, arguments);
        };
        const origStart = Player.start;
        Player.start = function (url) {
          window.__lupoCurUrl = key(url); window.__lupoEv = [];
          const me = window.__lupoCurUrl, t0 = Date.now();
          setTimeout(() => {
            try {
              const v = document.getElementById('video');
              if (window.__lupoCurUrl !== me) return;
              if (v && v.currentTime > 0) return;
              window.postMessage({ lupoProbe: { url: me, rs: v ? v.readyState : -1, ns: v ? v.networkState : -1, err: v && v.error ? v.error.code + ' ' + v.error.message : '', ev: (window.__lupoEv || []).join(' ') } }, '*');
            } catch (e) { }
          }, 15000);
          return origStart.apply(this, arguments);
        };
        const orig = Player.info;
        Player.info = function () {
          const r = orig.apply(this, arguments);
          // Чересстрочный канал показывает свой расшифровщик (ac3.js, Vid): размер кадра — от него
          try { const h = window.__lupoMainHls, vd = h && !h.__lupoDead && h.__lupoAc3Ctl && h.__lupoAc3Ctl.vid; if (r && vd && vd.w) { r.w = vd.w; r.h = vd.h; } } catch (e) { }
          try {
            const v = document.getElementById('video');
            // 12.12: только звук — лишь если картинки нет и через 12 секунд показа (у многих видеоканалов картинка
            // приходит позже звука — раньше на них включался экран радио, например «Наука 2.0»)
            if (r && !r.w && !r.h && !r.ch && v && !v.videoWidth && v.readyState >= 2 && !v.paused && v.currentTime > 12) {
              r.ch = 2;
              // Запоминаем: эта станция — только звук, в следующий раз экран радио откроется сразу
              const u = window.__lupoCurUrl;
              if (u && /^https?:/i.test(u)) { const a = store(); if (a.indexOf(u) < 0) { a.push(u); localStorage.setItem('lupo.win.audio', JSON.stringify(a.slice(-500))); } }
            }
          } catch (e) { }
          return r;
        };
      } else if (++n > 200) clearInterval(t);
    } catch (e) { }
  }, 100);
})();

// Экран радио открывается сразу, а не через несколько секунд после начала звука:
// станции узнаём по адресу (типичные радио-серверы) и по памяти «эта станция — только звук».
(function () {
  let n = 0;
  const t = setInterval(() => {
    try {
      if (typeof Radio !== 'undefined' && Radio && typeof Radio.looks === 'function') {
        clearInterval(t);
        const orig = Radio.looks;
        const PAT = /live_audio|icecast|\/;$|mediacast\.co\.il|streamgates\.net\/(stream|radios-audio)|liveradio\.co\.il|ecast\.co\.il|glzwizzlv|livecdn\.biz|radio-beat|mizrahit\.fm|asurahosting|myradio24|streamingpulse|yesstreaming|radioking|streamerr|sweb\.co\.il|ereznet|eshelnet|kolnesher|menta-fm|runi\.ac\.il/i;
        Radio.looks = function (c) {
          try {
            if (orig.apply(this, arguments)) return true;
            const u = String((c && c.url) || '').split('|')[0].split('#')[0];
            if (!/^https?:/i.test(u)) return false;
            if (/\/video\//i.test(u) || /\.m3u8.*video/i.test(u)) return false;
            if (PAT.test(u.split('?')[0])) return true;
            let a = []; try { a = JSON.parse(localStorage.getItem('lupo.win.audio') || '[]'); } catch (e) { }
            return a.indexOf(u) >= 0;
          } catch (e) { return false; }
        };
      } else if (++n > 200) clearInterval(t);
    } catch (e) { }
  }, 100);
})();


// 12.12: у канала появилась картинка — это не радио: экран радио убираем в любой момент (не только в первые 8 секунд)
// и забываем, если адрес по ошибке был записан как «только звук»
(function () {
  const hook = () => {
    const v = document.getElementById('video');
    if (!v) return setTimeout(hook, 200);
    v.addEventListener('resize', () => {
      try {
        if (!v.videoWidth) return;
        const u = window.__lupoCurUrl;
        if (u) {
          let a = []; try { a = JSON.parse(localStorage.getItem('lupo.win.audio') || '[]'); } catch (e) { }
          const i = a.indexOf(u);
          if (i >= 0) { a.splice(i, 1); localStorage.setItem('lupo.win.audio', JSON.stringify(a)); }
        }
        if (typeof Radio !== 'undefined' && Radio.isOn && Radio.isOn()) Radio.hide();
      } catch (e) { }
    });
  };
  hook();
})();
// 12.12: страховка — пока на экране заставка радио, раз в секунду смотрим: появилась картинка — заставку убираем
setInterval(() => {
  try {
    if (typeof Radio === 'undefined' || !Radio.isOn || !Radio.isOn()) return;
    const v = document.getElementById('video');
    if (v && v.videoWidth > 0 && v.videoHeight > 0 && v.readyState >= 2) Radio.hide();
  } catch (e) { }
}, 1000);
