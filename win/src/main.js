'use strict';
const { app, BrowserWindow, Menu, shell, session, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');
const upd = require('./update');

// Открытый ключ проверки подписи обновлений (тот же, что у версии для телевизоров)
const PUBKEY = '2fad02aeff31c7a2452af0657b2b0c44aa5f71a672be7560a54ffdb166475204';
const LINUX = process.platform === 'linux';
// 19.12: у версии для Linux своё описание обновления (linux/version.json), подписанное тем же ключом
const FEED = 'https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/' + (LINUX ? 'linux' : 'win') + '/version.json';
const updDir = () => path.join(app.getPath('userData'), 'update');
// Скачанное обновление ставится при запуске: установщик тихо заменяет программу и сам её открывает
let installedOnQuit = false;
function applyPending(norun) {
  const f = upd.pending({ dir: updDir(), current: app.getVersion() });
  if (!f) return false;
  // norun — программу закрыли: обновление ставится тихо, но Lupo заново не открывается
  // 13.12 (Марк): установщик запускаем один раз. Раньше при «Установить сейчас» программа закрывалась, и при закрытии
  // запускался второй установщик — два сразу меняли файлы, и после обновления Лупо стоял на чёрном экране
  if (installedOnQuit) return false;
  // 24.12: установка не удалась дважды (антивирус, занятый файл) — это обновление больше не пробуем и открываем Лупо
  // как обычно. Раньше программа при каждом запуске запускала установщик и закрывалась
  if (!upd.takeAttempt({ dir: updDir(), max: 2 })) return false;
  installedOnQuit = true;
  if (LINUX) {
    // Linux: программа — один файл .AppImage; новый файл встаёт на место старого, и Lupo открывается заново
    const target = process.env.APPIMAGE;
    if (!target) { installedOnQuit = false; return false; }
    try {
      fs.copyFileSync(f, target + '.new');
      fs.chmodSync(target + '.new', 0o755);
      fs.renameSync(target + '.new', target);
      try { fs.rmSync(updDir(), { recursive: true, force: true }); } catch (e) { }
      if (!norun) { spawn(target, [], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }
      return true;
    } catch (e) { installedOnQuit = false; return false; }
  }
  try { spawn(f, norun ? ['/S', '/norun'] : ['/S'], { detached: true, stdio: 'ignore' }).unref(); if (!norun) app.quit(); return true; } catch (e) { return false; }
}
// 12.12 (Марк): обновление — по кнопке «Проверить обновление» или при закрытии программы, без проверок каждый час.
// При запуске новая версия только тихо скачивается; ставится, когда Lupo закрывают
// 24.12: второй экземпляр (Лупо уже открыт, человек щёлкнул по значку ещё раз) ничего не ставит: установщик закрывал
// работающую программу посреди просмотра
app.on('will-quit', () => { if (gotLock) applyPending(true); });
function checkUpdate() {
  upd.checkAndDownload({ feed: FEED, pubHex: PUBKEY, current: app.getVersion(), dir: updDir(), quiet: true }).catch(() => { });
}
// Номер версии для экрана настроек: 1.19.0 → 1.19
const shortVer = () => app.getVersion().replace(/\.0$/, '');
ipcMain.on('lupo:version', e => { e.returnValue = shortVer(); });
// Кнопка «Проверить обновление»: есть ли новее (подпись проверяется), скачать, установить сейчас
ipcMain.handle('lupo:upd-check', async () => {
  try { const v = await upd.latest({ feed: FEED, pubHex: PUBKEY, current: app.getVersion() }); return { v: v ? v.replace(/\.0$/, '') : null }; }
  catch (e) { return { err: String(e && e.message || e) }; }
});
ipcMain.handle('lupo:upd-download', async () => {
  try {
    if (!upd.pending({ dir: updDir(), current: app.getVersion() })) await upd.checkAndDownload({ feed: FEED, pubHex: PUBKEY, current: app.getVersion(), dir: updDir() });
    return upd.pending({ dir: updDir(), current: app.getVersion() }) ? { ok: true } : { err: 'not downloaded' };
  } catch (e) { return { err: String(e && e.message || e) }; }
});
ipcMain.on('lupo:upd-install', () => { applyPending(); });

// Видео H.265 (HEVC) на Windows — через видеокарту, если она умеет
app.commandLine.appendSwitch('enable-features', 'PlatformHEVCDecoderSupport');
// Звук и видео стартуют без нажатия кнопки
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) app.quit();

let win;
function fit() {
  if (!win || win.isDestroyed()) return;
  const [, h] = win.getContentSize();
  // Лупо нарисован под высоту 1080: подгоняем масштаб под окно
  const [w2] = win.getContentSize();
  win.webContents.setZoomFactor(Math.max(0.4, Math.min(w2 / 1920, h / 1080)));
}

function create() {
  win = new BrowserWindow({
    width: 1280, height: 720, minWidth: 640, minHeight: 360,
    backgroundColor: '#0B0E13', title: 'Lupo Player', autoHideMenuBar: true,
    icon: path.join(__dirname, 'app', 'icon.png'),
    webPreferences: {
      // Лупо сам читает плейлисты и потоки с любых адресов (на телевизоре это разрешено); без этого окно запрещало бы
      webSecurity: false,
      preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true,
      backgroundThrottling: false,
    },
  });
  Menu.setApplicationMenu(null);
  // 14.12: каналы Одноклассников и VK — адрес эфира и само видео сервер отдаёт только тому же «браузеру», поэтому запросы
  // к ним идут с одним User-Agent и Referer сайта (как в Android 2.93)
  const OK_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
  win.webContents.session.webRequest.onBeforeSendHeaders(
    { urls: ['*://ok.ru/*', '*://*.ok.ru/*', '*://*.okcdn.ru/*', '*://vkvideo.ru/*', '*://*.vkvideo.ru/*', '*://*.vkuser.net/*', '*://*.vk.com/*'] },
    (d, cb) => {
      const h = d.requestHeaders, vk = /vkvideo\.ru|vkuser|vk\.com|\/\/vk[\w-]*\.okcdn\.ru/.test(d.url);
      h['User-Agent'] = OK_UA;
      if (/(^|\.)(ok\.ru|vkvideo\.ru)\//.test(d.url.replace(/^https?:\/\//, ''))) { h.Referer = vk ? 'https://vkvideo.ru/' : 'https://ok.ru/'; h.Origin = vk ? 'https://vkvideo.ru' : 'https://ok.ru'; }
      else { h.Referer = vk ? 'https://vkvideo.ru/' : 'https://ok.ru/'; h.Origin = vk ? 'https://vkvideo.ru' : 'https://ok.ru'; }
      cb({ requestHeaders: h });
    });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // Терпеливый HLS для каналов с медленным стартом (вставляется в страницу до загрузки плеера)
  // ac3.js — звук Dolby (AC-3), идёт перед основной вставкой: та подключает его к плееру HLS
  const patch = fs.readFileSync(path.join(__dirname, 'ac3.js'), 'utf8') + '\n' + fs.readFileSync(path.join(__dirname, 'patch-main.js'), 'utf8');
  win.webContents.on('dom-ready', () => { win.webContents.executeJavaScript(patch).catch(() => { }); fit(); });
  win.webContents.on('did-finish-load', fit);
  win.on('resize', fit);
  win.on('enter-full-screen', fit);
  win.on('leave-full-screen', fit);
  // Внешние ссылки открываются в браузере, а не внутри Лупо
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
  // F11 или F — на весь экран; в полном экране Esc остаётся «Назад» внутри Лупо
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (i.key === 'F12' && i.control && i.shift) win.webContents.toggleDevTools();
  });
  win.on('closed', () => { win = null; });
}

ipcMain.on('lupo:quit', () => app.quit());
// Щелчок мышью в сетке передач = те же нажатия клавиш, что делают стрелки и OK (список прокручивается и показывается как обычно)
ipcMain.on('lupo:fs', e => { const w = BrowserWindow.fromWebContents(e.sender); if (w) w.setFullScreen(!w.isFullScreen()); });
ipcMain.on('lupo:keys', async (e, keys) => {
  if (!Array.isArray(keys) || keys.length > 40) return;
  const c = e.sender;
  for (const k of keys) {
    if (!['Up', 'Down', 'Return'].includes(k)) continue;
    c.sendInputEvent({ type: 'keyDown', keyCode: k });
    c.sendInputEvent({ type: 'keyUp', keyCode: k });
    await new Promise(r => setTimeout(r, 60));
  }
});
// Диагностика: поток не заиграл — смотрим, что отвечает сервер (и с «именем» Chrome, и с «именем» Electron), результат в журнал
function probeOnce(url, ua) {
  return new Promise(resolve => {
    const t0 = Date.now(); const lib = url.startsWith('https:') ? require('https') : require('http');
    let done = false; const end = r => { if (!done) { done = true; resolve(r); } };
    try {
      const req = lib.get(url, { headers: { 'User-Agent': ua, 'Icy-MetaData': '0' }, timeout: 10000 }, res => {
        const first = Date.now();
        let got = 0;
        res.on('data', c => { got += c.length; if (got > 4000) { req.destroy(); end('HTTP ' + res.statusCode + ' ' + (res.headers['content-type'] || '?') + (res.headers.location ? ' -> ' + res.headers.location : '') + ' ' + (first - t0) + ' ms, ' + got + ' B'); } });
        res.on('end', () => end('HTTP ' + res.statusCode + ' ' + (res.headers['content-type'] || '?') + (res.headers.location ? ' -> ' + res.headers.location : '') + ' ' + (first - t0) + ' ms, ' + got + ' B (end)'));
        res.on('error', e => end('read error ' + e.code));
        setTimeout(() => { req.destroy(); end('HTTP ' + res.statusCode + ' ' + (res.headers['content-type'] || '?') + ' ' + (first - t0) + ' ms, ' + got + ' B (slow)'); }, 8000);
      });
      req.on('timeout', () => { req.destroy(); end('timeout 10 s (no answer)'); });
      req.on('error', e => end('error ' + (e.code || e.message)));
    } catch (e) { end('exception ' + e.message); }
  });
}
ipcMain.on('lupo:probe', async (e, o) => {
  try {
    if (!o || !/^https?:\/\//i.test(String(o.url))) return;
    const chrome = session.defaultSession.getUserAgent();
    const a = await probeOnce(o.url, chrome);
    const b = await probeOnce(o.url, 'Electron/' + process.versions.electron.split('.')[0]);
    const line = 'no sound in 15 s\n' + String(o.url) + '\nplayer: readyState ' + o.rs + ', network ' + o.ns + (o.err ? ', error ' + o.err : '') + '\nserver (Chrome): ' + a + '\nserver (Electron): ' + b;
    if (!e.sender.isDestroyed()) e.sender.send('lupo:log', line);
  } catch (x) { }
});
// ---------- 13.12: загрузки фильмов и серий (папка «Видео/Lupo Player») ----------
const dlFile = () => path.join(app.getPath('userData'), 'downloads.json');
let dlList = null;
function dlLoad() { if (!dlList) { try { dlList = JSON.parse(fs.readFileSync(dlFile(), 'utf8')); } catch (e) { dlList = []; } if (!Array.isArray(dlList)) dlList = []; } return dlList; }
let dlSaveT = null;
function dlSave() { clearTimeout(dlSaveT); dlSaveT = setTimeout(() => { try { fs.writeFileSync(dlFile(), JSON.stringify(dlList)); } catch (e) { } }, 500); }
const dlWant = new Map();   // адрес → название (ждёт начала загрузки)
const dlItems = new Map();  // номер → идущая загрузка
function dlDir() { const d = path.join(app.getPath('videos'), 'Lupo Player'); try { fs.mkdirSync(d, { recursive: true }); } catch (e) { } return d; }
function dlHook(ses) {
  ses.on('will-download', (e, item) => {
    const chain = item.getURLChain ? item.getURLChain() : [item.getURL()];
    const src = chain.find(u => dlWant.has(u));
    if (!src) return;   // чужая загрузка (не из «Скачать») — как обычно
    const title = dlWant.get(src); dlWant.delete(src);
    // 24.12: расширение — только видео; чужое (например, .exe) заменяется на .mp4
    const ext0 = path.extname(new URL(src).pathname).toLowerCase();
    const ext = ['.mp4', '.mkv', '.avi', '.ts', '.m4v', '.mov', '.webm', '.mpg', '.mpeg', '.wmv', '.flv', '.3gp'].includes(ext0) ? ext0 : '.mp4';
    const safe = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim().slice(0, 80) || 'video';
    let f = path.join(dlDir(), safe + ext), n = 2;
    while (fs.existsSync(f)) f = path.join(dlDir(), safe + ' (' + (n++) + ')' + ext);
    item.setSavePath(f);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const rec = { id, title, file: f, src, state: 'run', got: 0, total: item.getTotalBytes(), time: Date.now() };
    dlLoad().push(rec); dlSave(); dlItems.set(id, item);
    item.on('updated', () => { rec.got = item.getReceivedBytes(); rec.total = item.getTotalBytes(); dlSave(); });
    item.once('done', (_e, st) => { dlItems.delete(id); rec.state = st === 'completed' ? 'done' : 'failed'; rec.got = item.getReceivedBytes(); dlSave(); });
  });
}
ipcMain.handle('lupo:dl', async (e, o) => {
  if (!o || !/^https?:\/\//i.test(String(o.url))) return 'bad';
  const title = String(o.title || 'video');
  if (dlLoad().some(d => d.title === title && d.state !== 'failed' && (d.state === 'run' || fs.existsSync(d.file)))) return 'exists';
  dlWant.set(String(o.url), title);
  e.sender.downloadURL(String(o.url));
  return 'ok';
});
ipcMain.handle('lupo:dls', async () => {
  const { pathToFileURL } = require('url');
  return dlLoad().slice().reverse().map(d => {
    let state = d.state;
    if (state === 'run' && !dlItems.has(d.id)) state = 'failed';   // программу закрывали во время загрузки
    if (state === 'done' && !fs.existsSync(d.file)) state = 'failed';
    return { id: d.id, title: d.title, state, got: d.got, total: d.total, url: pathToFileURL(d.file).href };
  });
});
ipcMain.handle('lupo:dl-del', async (e, id) => {
  const d = dlLoad().find(x => x.id === id);
  if (!d) return false;
  const it = dlItems.get(id); if (it) { try { it.cancel(); } catch (x) { } }
  try { fs.unlinkSync(d.file); } catch (x) { }
  dlList = dlLoad().filter(x => x.id !== id); dlSave();
  return true;
});
// ---------- 13.12: картинка в картинке — маленькое окно поверх всех окон ----------
let pipBack = null, pipBusy = false;
// 13.12 (Марк): из полного экрана окно выходит не сразу — ждём, пока выйдет, и только потом делаем его маленьким;
// при возврате — снова полный экран, если он был
function pipLeaveFs(w) {
  return new Promise(res => {
    if (!w.isFullScreen()) return res();
    let done = false; const fin = () => { if (!done) { done = true; setTimeout(res, 150); } };
    w.once('leave-full-screen', fin); setTimeout(fin, 1500);
    w.setFullScreen(false);
  });
}
ipcMain.on('lupo:pip', async e => {
  const w = BrowserWindow.fromWebContents(e.sender); if (!w || pipBusy) return;
  pipBusy = true;
  try {
    const { screen } = require('electron');
    if (!pipBack) {
      const fs = w.isFullScreen();
      await pipLeaveFs(w);
      pipBack = { bounds: w.getNormalBounds ? w.getNormalBounds() : w.getBounds(), max: w.isMaximized(), fs };
      if (w.isMaximized()) w.unmaximize();
      const wa = screen.getDisplayMatching(w.getBounds()).workArea;
      const W = 480, H = 270;
      w.setMinimumSize(320, 180);
      w.setBounds({ x: wa.x + wa.width - W - 24, y: wa.y + wa.height - H - 24, width: W, height: H });
      w.setAlwaysOnTop(true, 'floating');
      w.webContents.send('lupo:pip-state', true);
    } else {
      const b = pipBack; pipBack = null;
      w.setAlwaysOnTop(false);
      w.setMinimumSize(640, 360);
      w.setBounds(b.bounds);
      if (b.max) w.maximize();
      if (b.fs) w.setFullScreen(true);
      w.focus(); w.webContents.focus();
      w.webContents.send('lupo:pip-state', false);
    }
  } finally { setTimeout(() => { pipBusy = false; }, 300); }
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  if (gotLock && applyPending()) return;
  // Разрешения (звук, полный экран) — без вопросов
  // Серверы отказывают «чужим» программам: представляемся обычным браузером Chrome (как на телевизоре — обычным браузером)
  session.defaultSession.setUserAgent(app.userAgentFallback.replace(/\s*Electron\/\S+/g, '').replace(/\s*lupo[-\w]*\/\S+/gi, ''));
  // 24.12: только то, что нужно просмотру; камера, микрофон, местоположение и прочее — нет, кто бы ни просил
  const ALLOW = ['fullscreen', 'mediaKeySystem', 'screen-wake-lock', 'speaker-selection', 'clipboard-sanitized-write',
    // Новый Chromium спрашивает разрешение на адреса домашней сети (приставка-раздатчик каналов, свой сервер)
    'local-network-access', 'local-network', 'loopback-network'];
  session.defaultSession.setPermissionRequestHandler((_w, p, cb) => cb(ALLOW.includes(p)));
  // Запрос — это ещё не всё: на вопрос «уже разрешено?» без этой проверки ответ был «да» для камеры, микрофона и прочего
  const DENY = ['media', 'geolocation', 'geolocation-approximate', 'notifications', 'midi', 'midiSysex', 'hid', 'serial', 'usb',
    'display-capture', 'clipboard-read', 'deprecated-sync-clipboard-read', 'idle-detection', 'local-fonts', 'sensors', 'nfc', 'fileSystem', 'openExternal'];
  session.defaultSession.setPermissionCheckHandler((_w, p) => !DENY.includes(p));
  session.defaultSession.setDevicePermissionHandler(() => false);
  dlHook(session.defaultSession);
  create();
  setTimeout(checkUpdate, 20000);
});
app.on('window-all-closed', () => app.quit());
