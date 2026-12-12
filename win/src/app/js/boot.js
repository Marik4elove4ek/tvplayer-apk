// Запуск Лупо и обновления через интернет.
// В самой программе лежит её версия (LOCAL). При запуске Лупо спрашивает в интернете, нет ли новее
// (tv/version.json в открытом хранилище Лупо). Если есть — скачивает разметку, оформление и программу,
// запоминает их в памяти телевизора и запускается уже новой версией. Нет интернета или что-то не скачалось —
// запускается то, что уже есть (последняя скачанная версия или своя). Переустанавливать ничего не нужно.
(function () {
  window.LUPO_T0 = Date.now();
  const LOCAL = '0.53';
  const REMOTE = 'https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/tv/';
  // Библиотеки не меняются — всегда свои; остальное может прийти новой версией
  const LIBS = ['js/hls.min.js', 'js/mpegts.min.js', 'js/pako_inflate.min.js'];
  // Открытый ключ проверки подписи обновлений. Секретная половина хранится только у владельца и в интернет не попадает:
  // версию, которую не подписал владелец, телевизор не принимает
  const PUBKEY = '2fad02aeff31c7a2452af0657b2b0c44aa5f71a672be7560a54ffdb166475204';
  const OWN = ['body.html', 'css/app.css', 'js/i18n.js', 'js/m3u.js', 'js/catchup.js', 'js/epg.js', 'js/store.js',
    'js/nav.js', 'js/player.js', 'js/radio.js', 'js/foreign.js', 'js/backup.js', 'js/app.js'];

  // 0.13 < 0.14 < 0.14.1 < 1.0
  function newer(a, b) {
    const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0;
    }
    return false;
  }

  // Скачанная версия хранится в IndexedDB (в обычной памяти страницы ей тесно)
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('lupo-update', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function readSaved() {
    try {
      const d = await db();
      return await new Promise(res => {
        const r = d.transaction('files').objectStore('files').get('current');
        r.onsuccess = () => res(r.result || null);
        r.onerror = () => res(null);
      });
    } catch (e) { return null; }
  }
  // list — какие файлы входят в версию (в новой версии может появиться новый файл)
  async function save(v, files, bad, list) {
    const d = await db();
    await new Promise((res, rej) => {
      const tx = d.transaction('files', 'readwrite');
      tx.objectStore('files').put({ v, files, list: list || null, bad: bad || null, at: Date.now() }, 'current');
      tx.oncomplete = res;
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }

  // Запись в «Журнал ошибок» Лупо (тот же, что в настройках)
  function log(line) {
    try {
      const l = JSON.parse(localStorage.getItem('lupo.log') || '[]');
      l.unshift(new Date().toLocaleString() + ' — ' + line);
      localStorage.setItem('lupo.log', JSON.stringify(l.slice(0, 100)));
    } catch (e) { }
  }
  async function usage() {
    try { const u = await navigator.storage.estimate(); return ' [' + Math.round(u.usage / 1e6) + ' / ' + Math.round(u.quota / 1e6) + ' MB]'; } catch (e) { return ''; }
  }
  function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]); }
  async function text(url, ms) {
    const r = await withTimeout(fetch(url, { cache: 'no-store' }), ms);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  }
  // Свой файл из папки программы. На части телевизоров (LG) программа открыта как файл, и fetch свои файлы
  // не читает — тогда читаем по-старому
  function localText(path) {
    return text(path, 10000).catch(() => new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open('GET', path);
      x.onload = () => (x.responseText ? res(x.responseText) : rej(new Error('empty ' + path)));
      x.onerror = () => rej(new Error('cannot read ' + path));
      x.send();
    }));
  }
  // Ошибки при запуске — в «Журнал ошибок» (первые пять за первые полминуты): видно, почему версия не запустилась
  let errs = 0;
  const t0 = Date.now();
  window.addEventListener('error', e => {
    if (errs >= 5 || Date.now() - t0 > 30000) return;
    errs++;
    log('start error: ' + (e.message || '') + ' @ ' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0));
  });

  // Подпись обновления: version.json содержит manifest (строка с версией, списком файлов и отпечатком SHA-512 каждого
  // файла) и sig (подпись Ed25519 этой строки). Файлы принимаются, только если подпись верна и отпечатки совпадают
  function utf8(str) {
    const b = unescape(encodeURIComponent(str)), a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function unhex(h) {
    if (typeof h !== 'string' || h.length % 2 || /[^0-9a-f]/i.test(h)) throw new Error('bad hex');
    const a = new Uint8Array(h.length / 2);
    for (let i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16);
    return a;
  }
  function hex(a) {
    let r = '';
    for (let i = 0; i < a.length; i++) r += (a[i] < 16 ? '0' : '') + a[i].toString(16);
    return r;
  }
  function loadNacl() {
    if (window.nacl) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'js/nacl-fast.min.js';
      s.onload = () => (window.nacl ? res() : rej(new Error('no nacl')));
      s.onerror = () => rej(new Error('cannot load nacl'));
      document.body.appendChild(s);
    });
  }
  // Номер версии — только вида 1.2 или 1.2.3 (чужая «бесконечная» версия не должна прибить телевизор к себе)
  const VER_RE = /^\d{1,3}(\.\d{1,3}){1,2}$/;
  const FILE_RE = /^(body\.html|css\/[A-Za-z0-9_.-]+|js\/[A-Za-z0-9_.-]+)$/;

  // Есть ли в интернете версия новее той, что будет запущена; если есть — скачать все файлы
  async function fetchUpdate(have, bad) {
    const info = JSON.parse(await text(REMOTE + 'version.json?t=' + Date.now(), 8000));
    if (!info || typeof info.manifest !== 'string' || typeof info.sig !== 'string') throw new Error('update is not signed');
    await loadNacl();
    if (!nacl.sign.detached.verify(utf8(info.manifest), unhex(info.sig), unhex(PUBKEY))) throw new Error('bad update signature');
    const m = JSON.parse(info.manifest);
    if (!m || !VER_RE.test(String(m.v)) || !/^\d[\d.]*\/$/.test(String(m.base)) || !Array.isArray(m.files) || !m.files.length || !m.h) throw new Error('bad manifest');
    // Версию, которая уже не запустилась, второй раз не берём (ждём следующую)
    if (!newer(m.v, have) || m.v === bad) return null;
    const list = m.files;
    for (const f of list) if (!FILE_RE.test(f) || !/^[0-9a-f]{128}$/.test(m.h[f] || '')) throw new Error('bad manifest entry');
    // Своя папка у каждой версии (tv/0.18/…): интернет-хранилище не перепутает файлы разных версий
    const base = REMOTE + m.base;
    const files = {};
    for (const f of list) {
      files[f] = await text(base + f, 30000);
      if (hex(nacl.hash(utf8(files[f]))) !== m.h[f]) throw new Error('file does not match signature: ' + f);
    }
    if (!files['js/app.js'] || !files['body.html'] || !files['css/app.css'] || !files['js/app.js'].includes("VERSION = '" + m.v + "'") || files['body.html'].indexOf('id="scr-player"') < 0) throw new Error('files of another version');
    // Память телевизора может отказать в записи (переполнена) — новая версия всё равно запускается,
    // просто в следующий раз скачается снова; причина — в «Журнале ошибок»
    try { await save(m.v, files, null, list); } catch (e) { log('update save: ' + (e && (e.message || e.name) || e) + await usage()); }
    return { v: m.v, files, list };
  }

  function addScript(src, code) {
    return new Promise(res => {
      const s = document.createElement('script');
      if (code != null) { s.text = code + '\n//# sourceURL=' + src; document.body.appendChild(s); res(); return; }
      s.src = src;
      s.onload = s.onerror = () => res();
      document.body.appendChild(s);
    });
  }

  async function start(pack) {
    const files = pack ? pack.files : null;
    window.LUPO_BUILD = pack ? pack.v : LOCAL;
    if (files) {
      const st = document.createElement('style');
      st.textContent = files['css/app.css'];
      document.head.appendChild(st);
    } else {
      // Оформление сначала загружается, потом появляется разметка — иначе на миг видна страница без оформления
      await new Promise(res => {
        const l = document.createElement('link');
        l.rel = 'stylesheet';
        l.href = 'css/app.css';
        l.onload = l.onerror = res;
        document.head.appendChild(l);
        setTimeout(res, 5000);
      });
    }
    const holder = document.createElement('div');
    holder.innerHTML = files ? files['body.html'] : await localText('body.html');
    while (holder.firstChild) document.body.appendChild(holder.firstChild);
    for (const l of LIBS) await addScript(l);
    for (const f of (pack && pack.list) || OWN) if (f.startsWith('js/')) await addScript(f, files ? files[f] : null);
    cover.remove();   // программа собрана — дальше её собственная заставка (без пустого экрана между ними)
  }

  // Пока Лупо проверяет обновление и собирается — тёмный экран с логотипом (без него виден чёрный экран
  // или страница без оформления)
  const cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:30;background:#0B0E13;display:flex;align-items:center;justify-content:center';
  cover.innerHTML = '<img src="img/logo.png" alt="" style="width:260px;height:260px;filter:drop-shadow(0 0 30px rgba(76,141,255,.6))">';
  document.documentElement.style.background = '#0B0E13';
  document.body.style.margin = '0';
  document.body.appendChild(cover);

  (async () => {
    // Программа для компьютера (Windows) обновляется целиком своим установщиком — части отдельно не скачиваются
    const desk = !!window.lupoDesktop;
    let saved = desk ? null : await readSaved();
    // Версия, которая не запустилась, 12 часов не скачивается заново; потом пробуем ещё раз (сбой мог быть разовым)
    const bad = saved && saved.bad && Date.now() - (saved.at || 0) < 12 * 3600000 ? saved.bad : null;
    if (saved && !newer(saved.v, LOCAL)) saved = null;   // своя версия уже новее скачанной
    let pack = saved;
    if (!desk) try {
      const up = await fetchUpdate(saved ? saved.v : LOCAL, bad);
      if (up) pack = up;
    } catch (e) {
      // Нет интернета или сайт не ответил — запускаем то, что есть; причина — в «Журнале ошибок»
      log('update: ' + (e && (e.message || e.name) || e));
    }
    // Скачанная версия не запустилась: один раз пробуем её ещё раз (сбой мог быть случайным), потом забываем
    // её и запускаем свою
    const fallback = async why => {
      let again = false;
      try { again = sessionStorage.getItem('lupo.retry') !== pack.v; sessionStorage.setItem('lupo.retry', pack.v); } catch (x) { }
      log('version ' + pack.v + ' did not start' + (why ? ': ' + why : '') + (again ? ' (retry)' : '') + await usage());
      if (!again) { try { localStorage.setItem('lupo.badVersion', pack.v); localStorage.setItem('lupo.badAt', String(Date.now())); } catch (x) { } try { await save('0', {}, pack.v); } catch (x) { } }
      location.reload();
    };
    try { await start(pack); }
    catch (e) {
      const why = (e && (e.message || e.name)) || String(e);
      if (pack) return fallback(why);
      // Своя версия не собралась — не оставляем человека перед логотипом без объяснения
      log('start: ' + why);
      const m = document.createElement('div');
      m.style.cssText = 'position:absolute;bottom:120px;left:0;right:0;text-align:center;color:#C9D3E3;font:32px sans-serif';
      m.textContent = 'Lupo Player: ' + why;
      cover.appendChild(m);
      return;
    }
    // Скачанная версия выполняется сразу при сборке: к этой строке она уже либо запустилась, либо нет.
    // (Раньше ждали 8 секунд по таймеру — на занятом телевизоре это давало ложное «не запустилась».)
    if (pack && !window.LUPO_OK) setTimeout(() => { if (!window.LUPO_OK) fallback('no LUPO_OK'); }, 1500);
  })();
})();
