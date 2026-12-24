'use strict';
// Кнопка «Выход» в Лупо вызывает tizen...exit() — здесь она закрывает окно
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tizen', {
  application: { getCurrentApplication: () => ({ exit: () => ipcRenderer.send('lupo:quit') }) },
});
// Программа для компьютера: один номер версии и одно обновление (проверить, скачать, установить) — кнопка «Проверить обновление»
const deskVer = (() => { try { return ipcRenderer.sendSync('lupo:version'); } catch (e) { return ''; } })();
contextBridge.exposeInMainWorld('lupoDesktop', {
  version: deskVer,
  check: () => ipcRenderer.invoke('lupo:upd-check'),
  download: () => ipcRenderer.invoke('lupo:upd-download'),
  install: () => ipcRenderer.send('lupo:upd-install'),
  // 13.12: загрузки фильмов и серий, картинка в картинке
  dl: (url, title) => ipcRenderer.invoke('lupo:dl', { url, title }),
  dls: () => ipcRenderer.invoke('lupo:dls'),
  dlDel: id => ipcRenderer.invoke('lupo:dl-del', id),
  pip: () => ipcRenderer.send('lupo:pip'),
  onPip: cb => ipcRenderer.on('lupo:pip-state', (_e, on) => { try { cb(!!on); } catch (x) { } }),
});

// Windows: поля кода (логин и пароль из 6 цифр) на телевизоре закрыты для клавиатуры (цифры идут с пульта).
// На компьютере их можно и печатать, и вставлять (Ctrl+V), и щёлкать мышью
window.addEventListener('DOMContentLoaded', () => {
  const ids = ['code-login', 'code-pass'];
  const fix = () => ids.forEach(id => { const el = document.getElementById(id); if (el && el.readOnly) el.readOnly = false; });
  new MutationObserver(fix).observe(document.documentElement, { childList: true, subtree: true });
  fix();
  document.addEventListener('paste', e => {
    const a = document.activeElement;
    const input = a && (a.id && ids.includes(a.id) ? a : a.classList && a.classList.contains('fbox') ? a.querySelector('input') : null);
    if (!input || !ids.includes(input.id)) return;
    e.preventDefault();
    input.value = ((e.clipboardData && e.clipboardData.getData('text')) || '').replace(/\D/g, '').slice(0, 6);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  // Клик мышью по строке — курсор в поле
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.fbox');
    const i = b && b.querySelector('input');
    if (i && ids.includes(i.id)) i.focus();
  }, true);
});

// Масштаб окна делает сама программа для компьютера; собственное сжатие Лупо (для телевизоров) отключаем,
// иначе страница сжимается дважды и справа остаётся чёрная полоса
window.addEventListener('DOMContentLoaded', () => {
  const clear = () => { const b = document.body.style; if (b.transform) { b.transform = ''; b.width = ''; b.height = ''; b.transformOrigin = ''; } };
  new MutationObserver(clear).observe(document.body, { attributes: true, attributeFilter: ['style'] });
  clear();
});

// ---- Громкость самой программы (не всего компьютера) ----
// Как в VLC и Kodi: Ctrl+▲/▼ или + / − (в т. ч. цифровой блок) — громкость, M — без звука, колесо мыши над видео — громкость.
// Обычные ▲▼ по-прежнему переключают каналы. Значок и проценты без слов — понятны на любом языке
window.addEventListener('DOMContentLoaded', () => {
  const KEY = 'lupo.win.vol';
  let vol = 1, muted = false;
  try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) { vol = Math.min(1, Math.max(0, +s.v)); muted = !!s.m; } } catch (e) { }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: vol, m: muted })); } catch (e) { } };
  // Без звука по нашей кнопке — помечаем; снимаем только свои пометки. Какую половину «Смотреть рядом» слышно, решает сама программа
  const apply = el => {
    try {
      el.volume = vol;
      if (muted) { if (!el.muted) { el.muted = true; el.dataset.lupoForced = '1'; } }
      else if (el.dataset.lupoForced === '1') { el.muted = false; delete el.dataset.lupoForced; }
    } catch (e) { }
  };
  const all = () => document.querySelectorAll('video, audio');
  const applyAll = () => all().forEach(apply);
  // Новое воспроизведение (смена канала) — громкость остаётся прежней
  ['loadstart', 'playing', 'loadedmetadata'].forEach(ev => document.addEventListener(ev, e => {
    const el = e.target; if (!el || !el.tagName || !/^(VIDEO|AUDIO)$/.test(el.tagName)) return;
    apply(el);
  }, true));

  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:28px;right:36px;z-index:99999;padding:14px 22px;border-radius:16px;background:rgba(11,14,19,.92);border:1px solid #2A3340;color:#F3F6FA;font:700 34px Roboto,"Segoe UI",Arial,sans-serif;display:none;align-items:center;gap:16px;direction:ltr';
  const ico = document.createElement('span'), bar = document.createElement('span'), fill = document.createElement('span'), num = document.createElement('span');
  bar.style.cssText = 'display:inline-block;width:240px;height:12px;border-radius:6px;background:#2A3340;overflow:hidden';
  fill.style.cssText = 'display:block;height:100%;background:linear-gradient(90deg,#4C8DFF,#7B5CFF)';
  num.style.cssText = 'min-width:84px;text-align:right';
  bar.appendChild(fill); box.append(ico, bar, num);
  document.body.appendChild(box);
  let timer;
  function show() {
    const p = Math.round(vol * 100);
    ico.textContent = muted || p === 0 ? '🔇' : p < 50 ? '🔉' : '🔊';
    fill.style.width = (muted ? 0 : p) + '%';
    num.textContent = muted ? '0%' : p + '%';
    box.style.display = 'flex';
    clearTimeout(timer); timer = setTimeout(() => { box.style.display = 'none'; }, 1800);
  }
  function change(d) {
    if (muted) muted = false;
    vol = Math.min(1, Math.max(0, Math.round((vol + d) * 100) / 100));
    save(); applyAll(); show();
  }
  function toggleMute() { muted = !muted; save(); applyAll(); show(); }
  const typing = () => { const a = document.activeElement; return a && a.tagName === 'INPUT' && !a.readOnly; };

  window.addEventListener('keydown', e => {
    if (typing()) return;
    const k = e.key;
    let used = true;
    if (e.ctrlKey && k === 'ArrowUp') change(0.05);
    else if (e.ctrlKey && k === 'ArrowDown') change(-0.05);
    else if (!e.ctrlKey && !e.altKey && (k === '+' || k === '=' || e.code === 'NumpadAdd')) change(0.05);
    else if (!e.ctrlKey && !e.altKey && (k === '-' || k === '_' || e.code === 'NumpadSubtract')) change(-0.05);
    else if (!e.ctrlKey && !e.altKey && (k === 'm' || k === 'M' || k === 'ь' || k === 'Ь' || k === 'צ')) { if (!e.repeat) toggleMute(); }
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // Колесо мыши над видео (не над прокручиваемыми списками)
  window.addEventListener('wheel', e => {
    const t = e.target;
    const pl = document.getElementById('scr-player');
    if (!pl || pl.classList.contains('hidden') || !t.closest || !t.closest('#scr-player')) return;
    for (let p = t; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowY;
      if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight + 2) return;
    }
    e.preventDefault();
    // 12.12: поверх видео открыта программа передач, меню, список или окно — колесо листает его (как стрелки ▲▼),
    // а громкость меняется колесом только над чистым видео
    const open = ['guide', 'sched', 'pick', 'drawer', 'doc', 'speed', 'input', 'side', 'search'].some(id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });
    if (open) {
      const now = Date.now();
      if (now - lastWheel < 90) return;   // тачпад шлёт много мелких толчков — не больше ~10 шагов в секунду
      lastWheel = now;
      ipcRenderer.send('lupo:keys', [e.deltaY < 0 ? 'Up' : 'Down']);
      return;
    }
    change(e.deltaY < 0 ? 0.05 : -0.05);
  }, { capture: true, passive: false });
  let lastWheel = 0;
  applyAll();
});

// Иврит и другие языки справа налево: слова с «Lupo» внутри строки в списках настроек стояли в обратном порядке
window.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = '.ri-name,.ri-sub{unicode-bidi:plaintext}'
    // Видео на весь экран окна (плеер ставит его в рамку 1920 точек, как на телевизоре — на компьютере справа оставалась чёрная полоса)
    // 12.12: окошко плеера телевизора Samsung (<object id="av">) на компьютере не нужно — без картинки канала
    // сквозь видео было видно надпись «Не удалось загрузить плагин»
    + '#av{display:none!important}'
    // 12.12 (Марк): «рядом» — при переключении звука или канала картинка одной половины на миг мелькала в другой.
    // Windows показывает видео без рамки особым быстрым способом («наложение»), а рамка звука переходит с половины
    // на половину — и видео перескакивали между способами. В режиме «рядом» обе половины рисуются одинаково
    // 12.12 (Марк): то же «наложение» ставило видео в сетке программы не в своё окошко (мимо рамки, в угол окна):
    // Windows считала место видео без учёта масштаба страницы. Видео всегда рисуется обычным способом, вместе со страницей
    + '#video,#video2{opacity:.999}'
    // «Рядом» в широком окне: каждая половина — ровно половина ширины, по середине высоты
    + 'html.split-web #video,html.split-web #video2{width:calc(var(--lupo-w,1920px) / 2)!important;height:min(1080px,calc(var(--lupo-w,1920px) * 9 / 32))!important;top:max(0px,calc(540px - var(--lupo-w,1920px) * 9 / 64))!important}'
    + 'html.split-web #video{left:0!important}html.split-web #video2{left:calc(var(--lupo-w,1920px) / 2)!important}'
    // 13.12: 3–4 окна — сетка 2×2
    + 'html.split-web.split-quad #video,html.split-web.split-quad #video2,html.split-quad #video3,html.split-quad #video4{position:absolute!important;width:calc(var(--lupo-w,1920px) / 2)!important;height:540px!important;object-fit:contain!important;background:#000;opacity:.999}'
    + 'html.split-web.split-quad #video{left:0!important;top:0!important}html.split-web.split-quad #video2{left:calc(var(--lupo-w,1920px) / 2)!important;top:0!important}'
    + 'html.split-quad #video3{left:0!important;top:540px!important}html.split-quad #video4{left:calc(var(--lupo-w,1920px) / 2)!important;top:540px!important}'
    + 'html:not(.split-web) body:has(#guide.hidden) #video:not([style*="cover"]){position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;object-fit:contain!important}'
    // 12.12: сцена всегда 1920×1080, как на телевизоре, посередине окна (поля по краям чёрные). Раньше в окне другой формы
    // страница становилась шире 1920: программа передач обрезалась, а видео в сетке и с меню слева стояло не в своей рамке
    + 'html{background:#000!important;width:100%;height:100%;overflow:hidden!important}'
    // 12.12 (Марк): в широком окне сцена растягивается по ширине (высота 1080 как на телевизоре) — программа передач
    // и списки идут до краёв окна, без чёрных полос по бокам
    + 'body{position:absolute!important;left:50%!important;top:50%!important;width:var(--lupo-w,1920px)!important;height:1080px!important;margin:0!important;'
    + 'transform:translate(-50%,-50%)!important;transform-origin:50% 50%!important;overflow:hidden!important}';
  document.head.appendChild(st);
  const fitW = () => { try { document.documentElement.style.setProperty('--lupo-w', Math.max(1920, Math.round(window.innerWidth * 1080 / Math.max(1, window.innerHeight))) + 'px'); } catch (e) { } };
  fitW();
  window.addEventListener('resize', fitW);
});

// ---- Двойной щелчок по видео — на весь экран и обратно (как в обычных плеерах). Меню, списки и кнопки не трогаем ----
window.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('dblclick', e => {
    const t = e.target;
    if (!t || !t.closest || !t.closest('#scr-player')) return;
    if (t.closest('button, input, select, textarea, .focusable, #guide:not(.hidden), #sched:not(.hidden), #pick:not(.hidden)')) return;
    const g = document.getElementById('guide');
    if (g && !g.classList.contains('hidden')) return;
    e.preventDefault();
    ipcRenderer.send('lupo:fs');
  });
});

window.addEventListener('message', e => {
  const d = e.data && e.data.lupoProbe;
  if (d && e.source === window && /^https?:/i.test(String(d.url))) ipcRenderer.send('lupo:probe', { url: d.url, rs: d.rs, ns: d.ns, err: (d.err || '') + (d.ev ? ' | hls: ' + d.ev : '') });
});

// Запись диагностики в «Журнал ошибок» (данные сервера передаются как текст, а не как код)
// 24.12: логины, пароли и личные ссылки в журнал не попадают (то же правило, что в js/store.js, hideSecrets)
const hideSecrets = s => String(s)
  .replace(/(lupoplayer\.com\/p\/)[^\s?|"']+/gi, '$1***')
  .replace(/(\/\/)[^\/\s:@]+:[^\/\s@]+@/g, '$1***:***@')
  .replace(/(\/(?:live|movie|series|timeshift)\/)[^\/\s]+\/[^\/\s]+\//gi, '$1***/***/')
  .replace(/([?&](?:username|user|login|password|pass|pwd|token|key|auth)=)[^&\s|]+/gi, '$1***')
  .replace(/(https?:\/\/[^\/\s]+\/)([^\/\s.]{3,})\/([^\/\s.]{3,})\/(\d+(?:\.\w+)?)(?=$|[\s?|])/gm, '$1***/***/$4');
ipcRenderer.on('lupo:log', (e, line) => {
  try {
    line = hideSecrets(line);
    const l = JSON.parse(localStorage.getItem('lupo.log') || '[]');
    l.unshift(new Date().toLocaleString() + ' — ' + String(line).slice(0, 2000));
    localStorage.setItem('lupo.log', JSON.stringify(l.slice(0, 100)));
  } catch (x) { }
});

// ---- Курсор мыши прячется над идущим видео через 3 секунды без движения (как в обычных плеерах); шевельнули мышь — снова виден ----
window.addEventListener('DOMContentLoaded', () => {
  const st = document.createElement('style');
  st.textContent = 'html.lupo-nocursor, html.lupo-nocursor * { cursor: none !important; }';
  document.head.appendChild(st);
  let tm = null;
  const vis = id => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
  // 12.12 (Марк): мышь не двигалась 3 секунды — курсор прячется везде (на видео, в меню, в списках); клавиатура его не показывает
  const hide = () => { document.documentElement.classList.add('lupo-nocursor'); };
  const arm = () => { clearTimeout(tm); tm = setTimeout(hide, 3000); };
  const wake = () => { document.documentElement.classList.remove('lupo-nocursor'); arm(); };
  // Только настоящее движение: Chromium сам шлёт «пустые» mousemove, когда под курсором меняется экран (переключили канал клавишей)
  let lx = -1, ly = -1;
  document.addEventListener('mousemove', e => { if (e.screenX === lx && e.screenY === ly) return; lx = e.screenX; ly = e.screenY; wake(); }, true);
  document.addEventListener('mousedown', wake, true);
  document.addEventListener('wheel', wake, { capture: true, passive: true });
  arm();
});
