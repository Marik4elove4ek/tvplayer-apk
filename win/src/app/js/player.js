// Проигрыватель Лупо для телевизоров и браузера.
// Samsung: родной плеер телевизора AVPlay (HLS, .ts, 4K, звуковые дорожки и субтитры — без ограничений браузера).
// Остальные (LG, браузер): <video> + hls.js для HLS, mpegts.js для потоков .ts.
const Player = (() => {
  const video = document.getElementById('video');
  const subBox = document.getElementById('subs');
  const av = (() => { try { return window.webapis && webapis.avplay ? webapis.avplay : null; } catch (e) { return null; } })();
  // LG (webOS): телевизор сам играет эфир HLS и потоки .ts прямо в <video> — это его «родной» плеер (легче для
  // телевизора, чем hls.js). Не справился с каналом — программа включает запасной (hls.js / mpegts.js), как на Samsung
  const lg = !av && /Web0S|webOS/i.test(navigator.userAgent);
  const handlers = {};
  let avClosedAt = 0, avClosedHost = '', avTry = 0;   // когда и с какого сервера родной плеер закрыл поток; сколько раз повторяли открытие этого канала
  function hostOf(u) { try { return new URL(String(u).split('|')[0]).host; } catch (e) { return ''; } }
  let hls = null, ts = null, token = 0, avSub = -1, buffer = 'medium', rect = null;
  let playing = false, avBuf = false, opening = false;   // opening: родной плеер Samsung ещё открывает поток (prepareAsync)

  // Окно видео: null — весь экран; иначе {x, y, w, h} в точках экрана 1920×1080 (видео в окне при телепрограмме)
  // Видео спрятано (открыто меню): окно запоминается, а показывается снова, когда вернулись к просмотру
  let videoHidden = false;
  function hideVideo(on) {
    on = !!on;
    if (on === videoHidden) return;
    videoHidden = on;
    video.style.visibility = on ? 'hidden' : '';
    if (av && playing) { if (on) { try { av.setDisplayRect(0, 0, 1, 1); } catch (e) { } } else avRect(); }
  }
  // Прямоугольник видео с учётом размера 16:9 / 4:3: рамка с этими сторонами посередине окна (поля по краям), как на Android
  function boxOf(r) {
    const b = r || { x: 0, y: 0, w: 1920, h: 1080 };
    // «Кино: убрать чёрные полосы» — картинка больше экрана в 4/3 раза, вшитые полосы уходят за край
    if (size === 'cinema') { const w = Math.round(b.w * 4 / 3), h = Math.round(b.h * 4 / 3); return { x: b.x - Math.round((w - b.w) / 2), y: b.y - Math.round((h - b.h) / 2), w, h }; }
    const k = { '16:9': 16 / 9, '4:3': 4 / 3, '16:10': 16 / 10, '21:9': 21 / 9 }[size] || 0;
    if (!k) return b;
    if (b.w / b.h > k) { const w = Math.round(b.h * k); return { x: b.x + Math.round((b.w - w) / 2), y: b.y, w, h: b.h }; }
    const h = Math.round(b.w / k); return { x: b.x, y: b.y + Math.round((b.h - h) / 2), w: b.w, h };
  }
  // Начало показа: пока канал не собрал первую целую картинку, у некоторых каналов видны рваные куски и «прыжки».
  // На это время (секунды после старта) родное окно видео прячем — виден чёрный экран, потом уже чистая картинка
  let introHide = false;
  const INTRO_MS = 2200;
  function avRect() {
    if (introHide) return;
    const b = boxOf(rect);
    try { av.setDisplayRect(b.x, b.y, b.w, b.h); }
    catch (e) { const f = rect || { x: 0, y: 0, w: 1920, h: 1080 }; try { av.setDisplayRect(f.x, f.y, f.w, f.h); } catch (e2) { } }   // телевизор не принял рамку больше экрана
  }
  let splitOn = false;
  function placeVideo() {
    if (splitOn) return;   // экран пополам (два браузерных плеера): место левой половины задаёт split()
    const s = video.style, b = boxOf(rect);
    if (rect || ['16:9', '4:3', '16:10', '21:9', 'cinema'].includes(size)) { s.position = 'absolute'; s.left = b.x + 'px'; s.top = b.y + 'px'; s.width = b.w + 'px'; s.height = b.h + 'px'; }
    else { s.position = ''; s.left = ''; s.top = ''; s.width = ''; s.height = ''; }
  }
  // Запасной плеер: при начале показа размер картинки ставим ещё раз (как при возврате из маленького окна)
  video.addEventListener('playing', () => { if (engineWeb) placeVideo(); });
  function setRect(r) {
    rect = r;
    placeVideo();
    if (av && playing && !videoHidden) avRect();
  }

  // Поток не открылся или оборвался с ошибкой: плеер больше не считается играющим
  function fail(msg) { playing = false; opening = false; mark(null); emit('error', msg); }
  function emit(name, arg) { (handlers[name] || []).forEach(f => { try { f(arg); } catch (e) { } }); }
  function on(name, f) { (handlers[name] = handlers[name] || []).push(f); }
  function showSub(text) { subBox.textContent = text || ''; subBox.classList.toggle('hidden', !text); }

  // Сторож вылетов (Samsung): телевизор иногда закрывает программу целиком, когда его плеер открывает поток
  // (в журнал при этом ничего не попадает — программа не успевает). Пока канал открывается и первые 30 секунд
  // показа, в памяти телевизора лежит отметка «открываю такой-то канал»; при обычной остановке, ошибке плеера
  // и когда программу спрятали, она стирается. Отметка осталась к следующему запуску — значит, программу закрыл
  // телевизор именно на этом канале: программа пишет это в журнал и больше не включает канал тем же способом
  const MARK = 'lupo.avOpen';
  let died = null, markCur = null, markT = null, nextTag = null;
  try { died = JSON.parse(localStorage.getItem(MARK) || 'null'); localStorage.removeItem(MARK); } catch (e) { died = null; }
  function markWrite() { try { if (markCur) localStorage.setItem(MARK, JSON.stringify(markCur)); else localStorage.removeItem(MARK); } catch (e) { } }
  function mark(o) { clearTimeout(markT); markCur = o || null; markWrite(); }
  // Смена звуковой дорожки или субтитров в родном плеере Samsung: телевизор может закрыть программу и на ней
  // (на HLS с отдельными звуковыми списками — закрывает). На 15 секунд отметка снова «открываю» (w: 'track'),
  // чтобы такой вылет попал в журнал и канал дальше шёл через запасной плеер
  function guard() {
    if (!markCur) return;
    clearTimeout(markT);
    markCur.ph = 'open'; markCur.w = 'track'; markCur.t = Date.now();
    markWrite();
    const my = token;
    markT = setTimeout(() => { if (my === token && markCur) { markCur.ph = 'play'; delete markCur.w; markWrite(); } }, 15000);
  }
  // Канал, который сейчас включат ({k — ключ канала, n — название}): для отметки сторожа
  function setTag(x) { nextTag = x || null; }
  on('playing', () => {
    if (!markCur || markCur.ph !== 'open') return;
    const my = token;
    clearTimeout(markT);
    markT = setTimeout(() => { if (my === token && markCur) { markCur.ph = 'play'; markWrite(); } }, 30000);
  });
  document.addEventListener('visibilitychange', () => {
    if (!markCur) return;
    if (document.hidden) { try { localStorage.removeItem(MARK); } catch (e) { } }
    else if (playing) { markCur.ph = 'play'; markWrite(); }
  });

  // Буфер из настроек: сколько секунд набрать до начала показа
  const BUF = { small: 2, medium: 4, large: 8 };
  const AV_GAP = 900;   // пауза между закрытием одного потока и открытием следующего, мс
  function setBuffer(b) { buffer = BUF[b] ? b : 'medium'; }

  function stop() {
    introHide = false;
    const wasAv = !!av && !engineWeb && (playing || opening);   // родной плеер был занят потоком
    token++;
    playing = false;
    opening = false;
    avBuf = false;
    mark(null);
    showSub('');
    splitStop();
    if (av) { try { av.stop(); } catch (e) { } try { av.close(); } catch (e) { } if (wasAv) { avClosedAt = Date.now(); avClosedHost = hostOf(curUrl); } }
    if (hls) { hls.destroy(); hls = null; }
    if (ts) { try { ts.destroy(); } catch (e) { } ts = null; }
    video.removeAttribute('src');
    try { video.load(); } catch (e) { }
    document.documentElement.classList.remove('av-on');
  }

  // web — играть через браузер (hls.js / mpegts.js) даже на Samsung: запасной движок для потоков,
  // с которыми родной плеер не справляется (часть радио HLS обрывается через 10–20 секунд)
  let engineWeb = false;
  // Формат потока без «m3u8» в адресе: догадка по адресу и память о том, что подошло (localStorage lupo.fmt)
  let guessedFmt = null, triedTs = null;
  function fmtGet(u) { try { const v = JSON.parse(localStorage.getItem('lupo.fmt') || '{}')[u]; return v === 'hls' || v === 'ts' ? v : null; } catch (e) { return null; } }
  function fmtSet(u, v) { try { const m = JSON.parse(localStorage.getItem('lupo.fmt') || '{}'); if (m[u] === v) return; m[u] = v; const k = Object.keys(m); if (k.length > 600) delete m[k[0]]; localStorage.setItem('lupo.fmt', JSON.stringify(m)); } catch (e) { } }
  function fmtGuessHls(u) {
    const path = String(u).split('|')[0].split('?')[0].split('#')[0].replace(/\/+$/, '');
    if (!/^https?:/i.test(path)) return false;
    if (/\.[A-Za-z0-9]{2,4}$/.test(path.split('/').pop())) return false;
    return !/\/(movie|series)\/|\/live\/[^/]+\/[^/]+\/\d+$/i.test(path);
  }
  // User-Agent канала (из адреса «…|User-Agent=…»): родной плеер Samsung передаёт его сайту
  let nextUa = '';
  function setUa(u) { nextUa = u || ''; }
  // Защита от бесконечных попыток: один и тот же адрес больше 6 раз за 90 секунд не открываем —
  // каждая попытка занимает память телевизора, и он выкидывает программу
  const tries = {};
  function tooMany(url) {
    const now = Date.now(), l = (tries[url] = (tries[url] || []).filter(x => now - x < 90000));
    if (l.length >= 6) return true;
    l.push(now);
    const k = Object.keys(tries);
    if (k.length > 50) delete tries[k[0]];
    return false;
  }
  // Адрес, который играет сейчас (для названий песен радио: их читают из того же списка, что и плеер,
  // не открывая на сайте станции ещё один сеанс)
  let curUrl = '';
  function mediaUrl() {
    try {
      if (hls && hls.levels && hls.levels.length) {
        const l = hls.levels[hls.currentLevel >= 0 ? hls.currentLevel : Math.max(0, hls.loadLevel)];
        const u = l && (l.uri || l.url);
        if (u) return Array.isArray(u) ? u[0] : u;
      }
    } catch (e) { }
    return playing ? curUrl : '';
  }
  let realKbps = 0;
  function start(url, opts) {
    const tag = nextTag;
    nextTag = null;
    if (tooMany(url)) { stop(); playing = false; emit('giveup', url); return; }
    stop();
    realKbps = 0;
    curUrl = String(url || '').split('|')[0];
    const my = ++token;
    paused = false;
    everPlayed = false;
    engineWeb = !!(opts && opts.web) || !(av || lg);
    if (av) mark({ u: curUrl, k: tag ? tag.k : '', n: tag ? tag.n : '', e: engineWeb ? 'web' : 'av', ph: 'open', t: Date.now() });
    avTry = 0;
    if (av && !engineWeb) {
      // Родной плеер Samsung закрывает соединение не мгновенно, а серверы с лимитом потоков (GoldLine и др.) отказывают,
      // пока старый поток ещё жив: «PLAYER_ERROR_CONNECTION_FAILED» при переключении каналов. Даём старому потоку закрыться
      const wait = hostOf(url) && hostOf(url) === avClosedHost ? AV_GAP - (Date.now() - avClosedAt) : 0;   // пауза только на тот же сервер
      if (wait > 0) { opening = true; setTimeout(() => { if (my === token) startAv(url, my); }, wait); return; }
      return startAv(url, my);
    }
    if (lg && !engineWeb) {
      video.src = url;
      playing = true;
      video.play().catch(() => { });
      // Эфир так и не пошёл (и ошибки нет) — сообщаем, программа включит запасной плеер. Фильмы ждём дольше — им можно
      if (!/\.(mp4|mkv|avi|mov|m4v|webm)(\?|$)|\/(movie|series)\//i.test(url)) setTimeout(() => { if (my === token && !everPlayed) fail('video: no picture in 12 s'); }, 12000);
      return;
    }
    // Адрес без «m3u8» и без расширения (ritsatv.ru/oklive2/…) — почти всегда HLS: пробуем сразу его, а не после ошибки.
    // Запомненный формат канала (что подошло раньше) — первым; не подошёл HLS — один раз пробуем как MPEG-TS
    // tryTs — один раз попробовать как MPEG-TS, не запоминая (HLS не открылся из-за сети — это ещё не значит, что канал TS)
    const mem = opts && opts.tryTs ? 'ts' : fmtGet(url);
    triedTs = opts && opts.tryTs ? url : null;
    guessedFmt = !/m3u8/i.test(url) && (mem === 'hls' || (!mem && fmtGuessHls(url))) ? url : null;
    const isHls = /m3u8/i.test(url) || mem === 'hls' || (!mem && fmtGuessHls(url));
    const isTs = !isHls && (mem === 'ts' || /\.ts(\?|$)/i.test(url) || /\/live\/[^/]+\/[^/]+\/\d+(\?|$)/i.test(url));
    const sec = BUF[buffer];
    // GoldLine (live.uspeh.my → brdgstealth, сервер Flussonic): в списке всего 4 куска по 6 с, и новые куски сервер выкладывает
    // с опозданием (по два сразу). Стоя у самого края эфира, плеер ждёт кусок, которого ещё нет: подвисание, повтор, прыжок.
    // Для таких каналов стоим на 3 куска (18 с) позади края. И ключ канала пускает только один просмотр: старый сеанс
    // освобождается секунд за 15 — повторять сразу бесполезно (сервер отвечает 403, «канал недоступен»)
    const slowEdge = /:\/\/(live\.uspeh\.my|[^/]*brdgstealth\.online)\//i.test(url);
    if (isHls && window.Hls && Hls.isSupported()) {
      hls = new Hls({ liveSyncDurationCount: slowEdge ? 3 : Math.max(2, Math.round(sec / 2)), maxBufferLength: sec * 6, enableWorker: true,
        startFragPrefetch: true, manifestLoadingMaxRetry: 4, levelLoadingMaxRetry: 6, fragLoadingMaxRetry: 8, nudgeMaxRetry: 10 });
      let netRetries = 0, mediaRetries = 0;
      hls.on(Hls.Events.FRAG_LOADED, (ev, d) => {
        netRetries = 0;
        // Настоящий битрейт, как в Android: байты скачанного кусочка / его длительность (а не то, что заявлено в списке)
        try {
          const f = d && d.frag, bytes = (f && f.stats && f.stats.loaded) || (d.payload && d.payload.byteLength) || 0;
          if (f && f.duration >= 0.5 && f.duration <= 60 && bytes) {
            const k = bytes * 8 / f.duration / 1000;
            if (k >= 8) realKbps = realKbps ? realKbps * 0.7 + k * 0.3 : k;
          }
        } catch (e) { }
      });
      hls.subtitleDisplay = true;
      hls.on(Hls.Events.ERROR, (ev, d) => {
        if (!d.fatal) return;
        // Браузер телевизора не принимает сам поток (звук MPEG-2 у TERRA, .sci-fi, 2x2…: bufferAppendError) — «починка»
        // тут не поможет, канал крутился бы без конца: сразу ошибка, программа вернёт канал родному плееру.
        // Остальные сбои показа чиним не больше двух раз за включение
        if (d.type === Hls.ErrorTypes.MEDIA_ERROR && !/bufferAppend|bufferAddCodec|IncompatibleCodecs/i.test(d.details || '') && mediaRetries++ < 2) hls.recoverMediaError();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) fail('HLS: ' + (d.details || d.type));
        // Сеть моргнула — продолжаем загрузку сами (до пяти раз подряд), а не показываем ошибку
        else if (d.type === Hls.ErrorTypes.NETWORK_ERROR && everPlayed && netRetries++ < 5) setTimeout(() => { if (my === token && hls) hls.startLoad(); }, slowEdge ? 15000 : 1000);
        else if (guessedFmt === url && !everPlayed) {
          // Список не разобрался (это не HLS) — запоминаем TS; сбой сети — пробуем TS только в этот раз, память не трогаем
          if (/ParsingError/i.test(d.details || '')) { fmtSet(url, 'ts'); start(url, opts); }
          else start(url, Object.assign({}, opts, { tryTs: true }));
        }
        else fail('HLS: ' + (d.details || d.type) + (d.response && d.response.code ? ' (' + d.response.code + ')' : ''));
      });
      // Радио «только звук» с несколькими качествами: сразу лучшее и без переключений. Качества у таких станций
      // разного вида (AAC, HE-AAC), и при переключении между ними звук на телевизоре на миг спотыкается
      hls.on(Hls.Events.MANIFEST_PARSED, (ev, d) => {
        const lv = (d && d.levels) || [];
        if (lv.length > 1 && lv.every(l => !l.width && !l.height && !l.videoCodec)) {
          let top = 0;
          lv.forEach((l, i) => { if ((l.bitrate || 0) > (lv[top].bitrate || 0)) top = i; });
          try { hls.currentLevel = top; } catch (e) { }
        }
      });
      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, () => emit('tracks'));
      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, () => emit('tracks'));
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (isTs && window.mpegts && mpegts.isSupported()) {
      ts = mpegts.createPlayer({ type: 'mpegts', isLive: true, url }, { enableWorker: true, liveBufferLatencyChasing: true });
      ts.on(mpegts.Events.ERROR, (type, detail) => fail('TS: ' + type + ' ' + (detail || '')));
      ts.attachMediaElement(video);
      ts.load();
    } else {
      video.src = url;
    }
    playing = true;
    video.play().catch(() => { });
  }
  video.addEventListener('error', () => { if ((!av || engineWeb) && !hls && !ts && video.error) fail('video: ' + (video.error.message || video.error.code)); });
  video.addEventListener('loadedmetadata', () => { if (!hls) emit('tracks'); });
  video.addEventListener('playing', () => { everPlayed = true; if (guessedFmt && hls) fmtSet(guessedFmt, 'hls'); if (triedTs && ts) { fmtSet(triedTs, 'ts'); triedTs = null; } if (lg && avBuf) { avBuf = false; emit('buffering', false); } emit('playing'); });
  video.addEventListener('waiting', () => { if (lg && !engineWeb && playing && everPlayed) { avBuf = true; emit('buffering', true); } });
  // Родной плеер Samsung «застыл» молча (так бывает на радио: звук пропал, а плеер ни о чём не сообщает):
  // время показа не идёт 8 секунд — сообщаем программе, она включит канал через запасной плеер
  let avT = -1, avStuck = 0;
  setInterval(() => {
    // Пока плеер сам сообщает «подгружаю», это не «замер»: за долгой подгрузкой следит программа (15 с)
    if (!(av || lg) || engineWeb || !playing || paused || sp.length || !everPlayed || avBuf) { avStuck = 0; avT = -1; return; }
    let t = -1, st = '';
    try { if (av) { t = av.getCurrentTime(); st = av.getState(); } else { t = video.currentTime; st = video.paused || video.ended ? 'PAUSED' : ''; } } catch (e) { return; }
    if (st === 'PAUSED') { avStuck = 0; return; }
    if (t !== avT) { avT = t; avStuck = 0; return; }
    avStuck += 2;
    if (avStuck >= 8) { avStuck = 0; avT = -1; emit('frozen'); }
  }, 2000);
  // Браузерный плеер «застыл» (время не идёт): сначала подталкиваем к живому краю эфира, не помогло — эфир открывается заново
  let everPlayed = false, lastT = -1, stuck = 0, webWeak = false;
  setInterval(() => {
    if (!playing || !engineWeb || paused || sp.length || !(hls || ts)) { if (webWeak) { webWeak = false; emit('buffering', false); } stuck = 0; lastT = -1; return; }
    const t = video.currentTime;
    if (t !== lastT) { lastT = t; stuck = 0; if (webWeak) { webWeak = false; emit('buffering', false); } return; }
    stuck += 2;
    // Слабый источник: 4 с без движения — сообщаем программе (кружок и надпись «Слабый сигнал»), но эфир не закрываем.
    // Заново открываем только через 40 с (было 14: на «просыпающемся» сервере это давало чёрный экран по кругу)
    if (stuck === 4 && everPlayed && !webWeak) { webWeak = true; emit('buffering', true); }
    if (stuck === 6 && hls) { try { hls.startLoad(); if (hls.liveSyncPosition) video.currentTime = hls.liveSyncPosition; video.play().catch(() => { }); } catch (e) { } }
    if (stuck >= 40) { stuck = 0; webWeak = false; emit('ended'); }
  }, 2000);
  video.addEventListener('ended', () => emit('ended'));

  // ---------- Samsung AVPlay ----------
  // Ошибка родного плеера. «Не удалось соединиться» — часто потому, что сервер ещё держит прежний поток: закрываем свой,
  // ждём пару секунд и открываем тот же канал ещё раз (до двух раз), и только потом сообщаем об ошибке
  function avFail(url, my, msg) {
    if (my !== token) return;
    if (/CONNECTION_FAILED/.test(String(msg)) && avTry < 2) {
      avTry++;
      try { av.stop(); } catch (e) { } try { av.close(); } catch (e) { }
      avClosedAt = Date.now(); avClosedHost = hostOf(url); opening = true;
      setTimeout(() => { if (my === token) startAv(url, my); }, /uspeh\.my|brdgstealth/i.test(url) ? 15000 : 2000);
      return;
    }
    fail('AVPlay: ' + msg);
  }
  // Каналы GoldLine и им подобные: адрес в списке сам переадресует на другой сервер с одноразовым ключом. Родной плеер Samsung
  // эту переадресацию проходит плохо («CONNECTION_FAILED», подвисания), а по конечному адресу тот же канал идёт ровно.
  // Поэтому программа сама проходит переадресацию (запрашивает адрес, читает куда он ведёт, обрывает) и отдаёт плееру конечный адрес
  function resolveRedirect(url, done) {
    let fin = false, got = false; const t0 = Date.now();
    const end = u => { if (fin) return; fin = true; done(u); };
    try {
      const x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.timeout = 4000;
      x.onreadystatechange = () => {
        if (x.readyState < 2 || fin || got) return;
        const r = x.responseURL, st = x.status;
        got = true;
        try { x.abort(); } catch (e) { }
        // Телевизор на этом этапе отдаёт HTTP 0, хотя адрес, куда ведёт переадресация, уже известен — по статусу не судим
        const ok = r && /^https?:\/\//i.test(r) && !/^(0|[45]\d\d)$/.test(String(st)) || (r && /^https?:\/\//i.test(r) && hostOf(r) && hostOf(r) !== hostOf(url));
        try { Store.addLog(new Date().toLocaleString() + ' — redirect\n' + hostOf(url) + ' → ' + (r ? hostOf(r) : '?') + ' (HTTP ' + st + (ok ? '' : ', не использован') + ') ' + (Date.now() - t0) + ' ms'); } catch (e) { }
        end(ok ? r : url);
      };
      x.onerror = x.ontimeout = () => { try { Store.addLog(new Date().toLocaleString() + ' — redirect\n' + hostOf(url) + ': запрос не прошёл (' + (Date.now() - t0) + ' ms)'); } catch (e) { } end(url); };
      x.send();
      setTimeout(() => end(url), 4500);
    } catch (e) { end(url); }
  }
  // Прогрев «холодного» эфирного канала (antenna-tv и др.): сервер отдаёт давно не запрошенный кусок через 4–9 с,
  // а плеер просит куски по очереди. Последние куски списка просим сразу несколько, параллельно с плеером.
  // Если сервер не пускает чтение списка из программы — ничего не происходит, плеер работает как раньше
  let warmUrl = '', warmAt = 0;
  function warmUp(url) {
    try {
      const u0 = String(url).split('|')[0];
      const path = u0.split('?')[0].split('#')[0];
      if (!/^https?:.*\.m3u8$/i.test(path) || /\/(movie|series)\//i.test(path)) return;
      const now = Date.now();
      if (u0 === warmUrl && now - warmAt < 20000) return;
      warmUrl = u0; warmAt = now;
      const get = (u, cb) => { const x = new XMLHttpRequest(); x.open('GET', u); x.timeout = 8000; x.onload = () => cb(x.status < 400 ? x.responseText : ''); x.onerror = x.ontimeout = () => cb(''); x.send(); };
      get(u0, t => {
        if (!t) return;
        const lines = t.split('\n').map(l => l.trim()).filter(l => l && l[0] !== '#');
        if (!lines.length) return;
        const one = (base, txt) => {
          if (/#EXT-X-ENDLIST/.test(txt)) return;
          lines.length = 0;
          txt.split('\n').map(l => l.trim()).filter(l => l && l[0] !== '#').slice(-3).forEach(s => {
            const sx = new XMLHttpRequest();
            try { sx.open('GET', new URL(s, base).href); sx.timeout = 15000; sx.send(); } catch (e) { }
          });
        };
        if (/\.m3u8(\?|$)/i.test(lines[0])) { const next = new URL(lines[0], u0).href; get(next, t2 => { if (t2) one(next, t2); }); }
        else one(u0, t);
      });
    } catch (e) { }
  }
  function startAv(url, my, resolved) {
    introHide = false;
    // Прогрев (warmUp) не вызывается: в выложенной на телевизоры версии 1.4 этого вызова нет (в репозиторий та правка не попала)
    // Предварительный проход переадресации (0.87–0.93) отключён: подвисания GoldLine он не убрал, а на каждом канале
    // давал лишний запрос (на серверах «один просмотр на ключ» — лишний сеанс) и строки «redirect» в журнале
    if (false && !resolved && /^https?:\/\/[^|]*\.m3u8(\?|$)/i.test(url)) {
      opening = true;
      resolveRedirect(url, u => { if (my === token) startAv(u, my, true); });
      return;
    }
    document.documentElement.classList.add('av-on');
    opening = true;
    let sized = false;   // размер после подгрузки ставим один раз за включение: частые вызовы на «дёрганых» каналах роняли телевизор
    try {
      av.open(url);
      if (nextUa) { try { av.setStreamingProperty('USER_AGENT', nextUa); } catch (e) { } }
      if (videoHidden) av.setDisplayRect(0, 0, 1, 1); else avRect();
      applySize();
      // Запас перед началом и после «подгрузки»: у Samsung по умолчанию после подгрузки всего ~4 с —
      // это один кусочек эфира, и поток снова встаёт. После подгрузки набираем вдвое больше
      // Эфир (не фильм/сериал): кусочки по 6 с, а запас перед началом всего 4 с — плеер стартует вплотную к «живому» краю,
      // первый же неровный кусок его останавливает (у Android запас 8–10 с). Для эфира берём не меньше 8 с перед началом и 12 с после подгрузки (Марк 13.12: 12 с слишком долго, каналы стартовали за 8–10 с)
      const live = !/\/(movie|series)\//i.test(url);
      try { av.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', live ? Math.max(8, BUF[buffer]) : BUF[buffer]); } catch (e) { }
      try { av.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', live ? Math.max(12, BUF[buffer] * 2) : Math.max(8, BUF[buffer] * 2)); } catch (e) { }
      av.setListener({
        onbufferingstart() { if (my === token) { avBuf = true; emit('buffering', true); } },
        onbufferingcomplete() { if (my === token) { avBuf = false; emit('buffering', false); if (playing && !sized) { sized = true; applySize(); if (!videoHidden) avRect(); } } },
        onstreamcompleted() { if (my === token) emit('ended'); },
        onerror(e) { avFail(url, my, e); },
        onsubtitlechange(duration, text) { if (my === token && avSub >= 0) showSub(text); },
        onevent() { }
      });
      av.prepareAsync(() => {
        if (my !== token) return;
        try { av.play(); playing = true; opening = false; everPlayed = true; } catch (e) { fail('AVPlay play: ' + (e.message || e.name || e)); return; }
        emit('playing');
        // Эфир (не фильм и не сериал): первые секунды картинку прячем, см. introHide
        if (!/\/(movie|series)\//i.test(url)) {
          introHide = true;
          try { av.setDisplayRect(0, 0, 1, 1); } catch (e) { }
          setTimeout(() => { if (my !== token) return; introHide = false; if (playing && !videoHidden) avRect(); }, INTRO_MS);
        }
        // Телевизор после начала показа (когда узнал размер кадра) может вернуть свой размер картинки —
        // выбранный размер ставим ещё раз сразу и через секунду
        const again = () => { if (my !== token || !playing) return; applySize(); if (!videoHidden) avRect(); };
        again(); setTimeout(again, 1000); setTimeout(again, 3000);
        // Дорожки доступны только во время показа
        setTimeout(() => { if (my === token) emit('tracks'); }, 600);
      }, e => { avFail(url, my, e && (e.message || e.name) || e); });
    } catch (e) {
      fail('AVPlay: ' + (e.message || e.name || e));
    }
  }
  function avInfo(x) {
    let o = {};
    try { o = JSON.parse(x.extra_info); } catch (e) {
      const m = /"?(?:track_lang|language)"?\s*:\s*"([^"]*)"/.exec(x.extra_info || '');
      if (m) o.language = m[1];
    }
    return { lang: o.language || o.track_lang || '', name: '' };
  }
  function avList(type) {
    try { return webapis.avplay.getTotalTrackInfo().filter(x => x.type === type); } catch (e) { return []; }
  }
  function avCurrent(type) {
    try { const c = av.getCurrentStreamInfo().find(x => x.type === type); return c ? c.index : -1; } catch (e) { return -1; }
  }

  // ---------- Дорожки: { lang, name, on } ----------
  function audioTracks() {
    if (av && !engineWeb) { const cur = avCurrent('AUDIO'); return avList('AUDIO').map(x => Object.assign(avInfo(x), { on: x.index === cur })); }
    if (hls) return hls.audioTracks.map((a, i) => ({ lang: a.lang, name: a.name, on: i === hls.audioTrack }));
    const at = video.audioTracks;
    if (!at) return [];
    return [...Array(at.length).keys()].map(i => ({ lang: at[i].language, name: at[i].label, on: at[i].enabled }));
  }
  function setAudio(i) {
    if (av && !engineWeb) { const x = avList('AUDIO')[i]; if (x) try { guard(); av.setSelectTrack('AUDIO', x.index); } catch (e) { emit('error', 'AVPlay audio: ' + (e.message || e)); } return; }
    if (hls) { hls.audioTrack = i; return; }
    const at = video.audioTracks;
    if (at) for (let j = 0; j < at.length; j++) at[j].enabled = j === i;
  }
  function textTracks() { return [...(video.textTracks || [])].filter(x => x.kind === 'subtitles' || x.kind === 'captions'); }
  function subTracks() {
    if (av && !engineWeb) return avList('TEXT').map(x => Object.assign(avInfo(x), { on: x.index === avSub }));
    if (hls) return hls.subtitleTracks.map((s, i) => ({ lang: s.lang, name: s.name, on: i === hls.subtitleTrack }));
    return textTracks().map(x => ({ lang: x.language, name: x.label, on: x.mode === 'showing' }));
  }
  function setSub(i) {   // −1 — выключить
    if (av && !engineWeb) {
      const x = avList('TEXT')[i];
      avSub = x ? x.index : -1;
      try { if (x) { guard(); av.setSelectTrack('TEXT', x.index); av.setSilentSubtitle(false); } else av.setSilentSubtitle(true); } catch (e) { }
      if (!x) showSub('');
      return;
    }
    if (hls) { hls.subtitleTrack = i; hls.subtitleDisplay = i >= 0; return; }
    textTracks().forEach((x, j) => { x.mode = j === i ? 'showing' : 'disabled'; });
  }

  // Настоящее качество показа для «пузырей» на плашке: размер кадра, скорость потока, каналы звука
  function info() {
    const r = { w: 0, h: 0, kbps: 0, ch: 0 };
    try {
      if (av && !engineWeb) {
        av.getCurrentStreamInfo().forEach(x => {
          let o = {};
          try { o = JSON.parse(x.extra_info); } catch (e) {
            (x.extra_info || '').replace(/"?(\w+)"?\s*:\s*"([^"]*)"/g, (m, k, v) => { o[k] = v; });
          }
          if (x.type === 'VIDEO') { r.w = +o.Width || 0; r.h = +o.Height || 0; r.kbps = Math.round((+o.Bit_rate || 0) / 1000); }
          if (x.type === 'AUDIO') {
            r.ch = +o.channels || 0;
            // Радио (кадра нет): битрейт звука, если телевизор его сообщает
            const ab = Math.round((+o.bit_rate || +o.Bit_rate || +o.bitrate || 0) / 1000);
            if (ab && !r.kbps) r.akbps = ab;
          }
        });
        if (!r.w && !r.h && r.akbps) r.kbps = r.akbps;
        delete r.akbps;
      } else {
        r.w = video.videoWidth; r.h = video.videoHeight;
        if (hls) {
          const l = hls.levels && hls.levels[hls.currentLevel];
          if (l && l.bitrate) r.kbps = Math.round(l.bitrate / 1000);
          // Радио (кадра нет): настоящий битрейт по скачанным кусочкам
          if (!r.w && !r.h && realKbps) r.kbps = Math.round(realKbps);
          const a = hls.audioTracks && hls.audioTracks[hls.audioTrack];
          if (a && a.channels) r.ch = parseInt(a.channels, 10) || 0;
        } else if (ts) {
          const m = ts.mediaInfo || {};
          r.ch = m.audioChannelCount || 0;
          const st = ts.statisticsInfo || {};
          if (st.speed) r.kbps = Math.round(st.speed * 8);
        }
      }
    } catch (e) { }
    return r;
  }

  // Выравнивание громкости каналов (LG, браузер): звук идёт через компрессор, тихие и громкие каналы звучат ровнее.
  // На Samsung звук выдаёт сам телевизор (AVPlay) — там это делает его собственная «Автогромкость»
  let ac = null, comp = null, src = null;
  function setLeveler(on) {
    if (av || lg) return;   // на телевизорах звук выдаёт сам телевизор — там его «Автогромкость»
    try {
      if (on && !ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        src = ac.createMediaElementSource(video);
        comp = ac.createDynamicsCompressor();
        comp.threshold.value = -30; comp.knee.value = 20; comp.ratio.value = 6; comp.attack.value = 0.01; comp.release.value = 0.4;
        const gain = ac.createGain(); gain.gain.value = 1.6;
        src.connect(comp); comp.connect(gain); gain.connect(ac.destination);
        comp._out = gain;
      } else if (ac) {
        src.disconnect();
        src.connect(on ? comp : ac.destination);
      }
      if (ac && ac.state === 'suspended') ac.resume();
    } catch (e) { }
  }

  // Пауза и продолжение (архив, фильмы)
  let paused = false;
  function pause(on) {
    paused = on === undefined ? !paused : on;
    try { if (av && !engineWeb) { paused ? av.pause() : av.play(); } else { paused ? video.pause() : video.play().catch(() => { }); } } catch (e) { }
    return paused;
  }
  // Сколько миллисекунд показано от начала потока; длина потока (фильм) — 0, если неизвестна
  function pos() { try { return av && !engineWeb ? av.getCurrentTime() : Math.round(video.currentTime * 1000); } catch (e) { return 0; } }
  function duration() { try { return av && !engineWeb ? av.getDuration() : (isFinite(video.duration) ? Math.round(video.duration * 1000) : 0); } catch (e) { return 0; } }
  function seekTo(ms) {
    try { if (av && !engineWeb) av.seekTo(Math.max(0, ms)); else video.currentTime = Math.max(0, ms / 1000); } catch (e) { }
  }
  // Размер картинки: по размеру, растянуть, увеличить (края обрезаны), 16:9, 4:3 (картинка растягивается в рамку этих сторон)
  let size = 'fit';
  function applySize() {
    // «По размеру»: телевизор сам берёт пропорции кадра из потока (DAR/PAR). Режим «в коробку» их не учитывал, и каналы SD 16:9 (720×576, Первый, Россия 1) шли с полосами по бокам и сверху
    const m = { fit: 'PLAYER_DISPLAY_MODE_AUTO_ASPECT_RATIO', stretch: 'PLAYER_DISPLAY_MODE_FULL_SCREEN', zoom: 'PLAYER_DISPLAY_MODE_CROPPED_FULL', '16:9': 'PLAYER_DISPLAY_MODE_FULL_SCREEN', '4:3': 'PLAYER_DISPLAY_MODE_FULL_SCREEN', '16:10': 'PLAYER_DISPLAY_MODE_FULL_SCREEN', '21:9': 'PLAYER_DISPLAY_MODE_FULL_SCREEN', cinema: 'PLAYER_DISPLAY_MODE_FULL_SCREEN' };
    if (av) {
      try { av.setDisplayMethod(m[size]); } catch (e) { try { av.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e2) { } }
    }
    video.style.objectFit = size === 'zoom' ? 'cover' : size === 'fit' ? 'contain' : 'fill';
    placeVideo();
  }
  function setSize(v) {
    size = ['fit', 'stretch', 'zoom', 'cinema', '16:9', '4:3', '16:10', '21:9'].includes(v) ? v : 'fit'; applySize();
    if (av && playing && !videoHidden) avRect();
  }

  // ---------- Смотреть рядом (Samsung) ----------
  // Два видео сразу на обычном (не рекламном) телевизоре Samsung: «видеомикшер» (USE_VIDEOMIXER) есть только
  // у рекламных экранов, поэтому так:
  //  1) 'multiview' — два родных плеера, второму отдаётся второй видеоресурс телевизора (IN_APP_MULTIVIEW, с Tizen 7);
  //  2) 'web' — левый канал в родном плеере, правый — в браузерном (hls.js, без звука).
  // Звук — только у левого канала
  const store = (() => { try { return window.webapis && webapis.avplaystore ? webapis.avplaystore : null; } catch (e) { return null; } })();
  let sp = [], splitWeb = null, video2 = null, quadEls = [];
  function splitStop() {
    sp.forEach(p => { try { p.stop(); } catch (e) { } try { p.close(); } catch (e) { } });
    sp = [];
    if (splitWeb) { try { splitWeb.destroy(); } catch (e) { } splitWeb = null; }
    if (video2) { try { video2.remove(); } catch (e) { } video2 = null; }
    quadEls.slice(2).forEach(el => { try { el.remove(); } catch (e) { } });
    quadEls.forEach(el => { try { el.classList.remove('qsel'); el.muted = false; } catch (e) { } });
    quadEls = [];
    video.style.visibility = '';
    document.documentElement.classList.remove('split-web', 'split-right-audio', 'split-quad');
    splitOn = false;
    video.muted = false;
    video.muted = false;
    // Место видео после «рядом»: если задано окошко (сетка программы) — оно остаётся, иначе весь экран
    const s = video.style, r = rect;
    if (r) { s.position = 'absolute'; s.left = r.x + 'px'; s.top = r.y + 'px'; s.width = r.w + 'px'; s.height = r.h + 'px'; }
    else { s.position = ''; s.left = ''; s.top = ''; s.width = ''; s.height = ''; }
  }
  function avSplitPlayer(p, u, i, my, res) {
    p.open(u);
    if (res) p.setStreamingProperty('IN_APP_MULTIVIEW', res);
    p.setDisplayRect(i ? 960 : 0, 270, 960, 540);
    try { p.setDisplayMethod('PLAYER_DISPLAY_MODE_LETTER_BOX'); } catch (e) { }
    try { p.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 6); } catch (e) { }
    p.setListener({
      onerror(e) { if (my === token) emit('splitError', { i, msg: 'AVPlay ' + (i + 1) + ': ' + e }); },
      onstreamcompleted() { }, onbufferingstart() { }, onbufferingcomplete() { }, onevent() { }
    });
    p.prepareAsync(() => {
      if (my !== token) return;
      try { p.play(); if (i === 0) emit('playing'); } catch (e) { emit('splitError', { i, msg: 'play ' + (i + 1) + ': ' + (e.message || e.name || e) }); }
    }, e => { if (my === token) emit('splitError', { i, msg: 'prepare ' + (i + 1) + ': ' + (e && (e.message || e.name) || e) }); });
  }
  // Что сейчас с двумя половинами (для журнала и проверки «правый экран чёрный»)
  // Звук в «Смотреть рядом»: 0 — левая половина, 1 — правая (браузерные плееры; у родного плеера Samsung звук всегда слева)
  function splitAudio(i) {
    if (!video2) return false;
    // 13.12 (Марк): в 4 окнах звук только у одного окна — сверху и снизу одновременно не бывает
    if (quadEls.length) return quadAudio(i);
    video.muted = i === 1; video2.muted = i !== 1;
    try { video.volume = video2.volume = Math.max(video.volume, video2.volume); } catch (e) { }
    document.documentElement.classList.toggle('split-right-audio', i === 1);
    return true;
  }
  // Сменить канал в одной половине «рядом» (только два браузерных плеера); false — так нельзя
  function splitReplace(i, u) {
    if (!video2 || !splitWeb || !splitWeb.replace) return false;
    if (i >= 2 && !quadEls[i]) return false;
    splitWeb.replace(i, u);
    return true;
  }
  // С какой половины сейчас звук: 0 — левая, 1 — правая
  function splitAudioSide() { return video2 && !video2.muted ? 1 : 0; }
  function splitState() {
    const out = [];
    sp.forEach((p, i) => { let st = '?', tm = -1; try { st = p.getState(); } catch (e) { } try { tm = p.getCurrentTime(); } catch (e) { } out.push({ i, state: st, time: tm }); });
    if (video2) [video, video2].forEach((v, i) => out.push({ i, state: 'video rs' + v.readyState + (v.error ? ' err' + v.error.code : '') + ' ' + v.videoWidth + 'x' + v.videoHeight, time: Math.round(v.currentTime * 1000), web: true, pic: v.videoWidth > 0 }));
    return out;
  }
  // 13.12: «Смотреть рядом» на 3–4 окна (программа для компьютера): каждое окно — свой браузерный плеер,
  // звук только у выбранного окна. Окна: 0 — слева вверху, 1 — справа вверху, 2 — слева внизу, 3 — справа внизу
  function quad(urls) {
    split(urls[0], urls[1], 'web2');
    if (!splitWeb || !video2) return;
    document.documentElement.classList.add('split-quad');
    quadEls = [video, video2];
    for (let i = 2; i < urls.length && i < 4; i++) {
      const el = document.createElement('video');
      el.id = 'video' + (i + 1);
      el.muted = true; el.playsInline = true;
      video.parentNode.insertBefore(el, quadEls[quadEls.length - 1].nextSibling);
      quadEls.push(el);
      splitWeb.add(el, urls[i], i);
      el.play().catch(() => { });
    }
    quadAudio(0);
  }
  function quadAudio(i) {
    if (!quadEls.length) return false;
    quadEls.forEach((el, k) => { el.muted = k !== i; el.classList.toggle('qsel', k === i); });
    try { const v = Math.max(...quadEls.map(e => e.volume)); quadEls.forEach(e => { e.volume = v; }); } catch (e) { }
    return true;
  }
  function quadCount() { return quadEls.length; }
  function split(url1, url2, mode) {
    stop();
    splitStop();
    const my = ++token;
    document.documentElement.classList.add('av-on');
    try {
      if (mode === 'web2') {
        // Оба канала в браузерных плеерах (hls.js): по правилам Samsung родной плеер и <video> вместе не играют,
        // а два <video> на части моделей могут. Звук — у левого
        document.documentElement.classList.remove('av-on');
        document.documentElement.classList.add('split-web');
        splitOn = true;
        const mk = (el, u, x, i) => {
          const st = el.style;
          st.position = 'absolute'; st.left = x + 'px'; st.top = '270px'; st.width = '960px'; st.height = '540px'; st.background = '#000';
          // 12.12: как и основной плеер — адрес без «m3u8» тоже может быть HLS, а поток .ts — через mpegts.js
          const tsLike = /\.ts(\?|$)/i.test(u) || /\/live\/[^/]+\/[^/]+\/\d+(\?|$)/i.test(u) || fmtGet(u) === 'ts';
          if (tsLike && window.mpegts && mpegts.isSupported()) {
            const m = mpegts.createPlayer({ type: 'mpegts', isLive: true, url: u }, { enableWorker: true, liveBufferLatencyChasing: true });
            // 12.12 (Марк): канал уже шёл и споткнулся (сеть, сбой потока) — поднимаем его заново, а не выключаем «рядом»
            let tries = 0;
            m.on(mpegts.Events.ERROR, (type, detail) => {
              if (my !== token) return;
              if (el.videoWidth > 0 && tries++ < 20) { setTimeout(() => { if (my !== token) return; try { m.unload(); m.load(); el.play().catch(() => { }); } catch (e) { } }, 1500); return; }
              emit('splitError', { i, msg: 'TS: ' + type + ' ' + (detail || '') });
            });
            m.attachMediaElement(el); m.load();
            return { destroy() { try { m.destroy(); } catch (e) { } } };
          }
          if ((/m3u8/i.test(u) || fmtGet(u) === 'hls' || fmtGuessHls(u)) && window.Hls && Hls.isSupported()) {
            // 12.12 (Марк): два канала 4K сразу то тут, то там подвисали — запас эфира больше (сеть успевает догнать)
            const h = new Hls({ enableWorker: true, liveSyncDurationCount: 4, maxBufferLength: 30, backBufferLength: 10, capLevelToPlayerSize: true });
            // 12.12 (Марк): канал уже шёл и споткнулся — поднимаем его заново, а не выключаем «рядом»
            let tries = 0;
            h.on(Hls.Events.ERROR, (ev, d) => {
              if (!d.fatal || my !== token) return;
              if (el.videoWidth > 0 && tries++ < 20) {
                setTimeout(() => {
                  if (my !== token) return;
                  try { if (d.type === Hls.ErrorTypes.MEDIA_ERROR) h.recoverMediaError(); else h.startLoad(-1); el.play().catch(() => { }); } catch (e) { }
                }, 1500);
                return;
              }
              emit('splitError', { i, msg: 'HLS: ' + (d.details || d.type) });
            });
            // Сбой прошёл, картинка снова идёт — счётчик попыток с нуля
            el.addEventListener('playing', () => { tries = 0; });
            h.loadSource(u); h.attachMedia(el);
            return h;
          }
          el.src = u;
          return { destroy() { el.removeAttribute('src'); try { el.load(); } catch (e) { } } };
        };
        video2 = document.createElement('video');
        video2.id = 'video2';
        video2.muted = true; video2.playsInline = true;
        video.muted = false;
        video.parentNode.insertBefore(video2, video.nextSibling);
        const hs = [mk(video, url1, 0, 0), mk(video2, url2, 960, 1)];
        const elOf = i => (i === 0 ? video : i === 1 ? video2 : quadEls[i]);
        splitWeb = {
          destroy() { hs.forEach(h => { try { h.destroy(); } catch (e) { } }); },
          add(el, u, i) { hs[i] = mk(el, u, i % 2 ? 960 : 0, i); },
          // 12.12 (Марк): сменить канал только в одной половине — вторая играет дальше, не гаснет и не начинается заново
          replace(i, u) {
            const el = elOf(i);
            // 12.12 (Марк): при смене канала в половине его картинка на долю секунды мелькала в другой половине.
            // Половина, где меняется канал, скрыта, пока новый канал не нарисует настоящие кадры
            el.style.visibility = 'hidden';
            const show = () => { el.style.visibility = ''; };
            const tmo = setTimeout(show, 15000);
            const onPlay = () => {
              el.removeEventListener('playing', onPlay);
              // 13.12 (Марк): чересстрочные каналы (11, 12, 13, 14, HOT) рисует свой расшифровщик поверх окна —
              // у самого <video> кадров нет, и окно ждало 15 секунд. Таким окнам картинку показываем сразу
              if (!el.videoWidth) { clearTimeout(tmo); show(); return; }
              let n = 0;
              const step = () => { if (++n >= 3) { clearTimeout(tmo); show(); } else if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(step); else setTimeout(step, 120); };
              if (el.requestVideoFrameCallback) el.requestVideoFrameCallback(step); else setTimeout(step, 120);
            };
            el.addEventListener('playing', onPlay);
            try { hs[i].destroy(); } catch (e) { }
            try { el.removeAttribute('src'); el.load(); } catch (e) { }
            hs[i] = mk(el, u, i % 2 ? 960 : 0, i);
            el.play().catch(() => { });
          }
        };
        video.play().catch(() => { });
        video2.play().catch(() => { });
        return;
      }
      [url1, url2].forEach((u, i) => {
        const p = store.getPlayer();
        sp.push(p);
        avSplitPlayer(p, u, i, my, i ? 'VIDEO_VIEW_RESOURCE_SUB' : 'VIDEO_VIEW_RESOURCE_MAIN');
      });
    } catch (e) {
      emit('splitError', { i: 1, msg: (e.message || e.name || String(e)) });
    }
  }

  // Часы плеера (мс) и окно эфира «начало|конец» — для показа субтитров-картинок в нужный момент (app.js, dvbNow)
  function liveInfo() {
    if (!av || engineWeb) return { ct: pos(), live: '' };
    let ct = 0, live = '';
    try { ct = av.getCurrentTime(); } catch (e) { }
    try { live = String(av.getStreamingProperty('GET_LIVE_DURATION') || ''); } catch (e) { }
    return { ct, live };
  }
  return { quad, quadAudio, quadCount, emitTracks: () => emit('tracks'), splitAudio, splitReplace, splitAudioSide, liveInfo, died: () => died, setTag, hideVideo, mediaUrl, av: !!av, lg, everPlayed: () => everPlayed, splitState, usingWeb: () => engineWeb, pause, pos, duration, seekTo, setSize, isPaused: () => paused, split, splitStop, setLeveler, info, start, setUa, stop, on, audioTracks, setAudio, subTracks, setSub, setBuffer, setRect, isPlaying: () => playing, isOpening: () => opening, native: !!av || lg };
})();
