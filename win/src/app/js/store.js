// Хранение: плейлисты, избранное, последний канал, настройки (в памяти телевизора/браузера)
const Store = (() => {
  const NOTE = /→ hls\.js|\(one variant\)|→ AVPlay|session stream|media sequence|update [\d.]+ downloaded|MB → mode|— EPG: |\(\w+\)\n[{[]/;
  const K = 'lupo.';
  function get(k, def) {
    try { const v = localStorage.getItem(K + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  // Старые версии держали каналы плейлистов в этой же памяти (всего ~5 МБ). Когда она переполнена, телевизор
  // молча отказывается записывать что-либо ещё: избранное, последний канал, восстановленную копию.
  // Каналы теперь в IndexedDB, поэтому старые записи убираем
  function purge() {
    try {
      const del = [];
      for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.startsWith(K + 'ch.')) del.push(key); }
      del.forEach(key => localStorage.removeItem(key));
    } catch (e) { }
  }
  purge();
  function set(k, v) {
    const text = JSON.stringify(v);
    try { localStorage.setItem(K + k, text); } catch (e) {
      // Память переполнена: освобождаем место (журнал, отчёты о программе) и записываем ещё раз
      purge();
      try { localStorage.removeItem(K + 'log'); Object.keys(localStorage).filter(x => x.startsWith('epgrep.')).forEach(x => localStorage.removeItem(x)); } catch (e2) { }
      try { localStorage.setItem(K + k, text); } catch (e2) { }
    }
    // Плейлисты, избранное, настройки изменились — автокопия в памяти телевизора (см. app.js)
    if (!/^(ch\.|log$|last$)/.test(k) && window.LupoAutosave) window.LupoAutosave();
  }
  const chMem = new Map();
  let dbp = null;
  function openDb() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open('lupo-channels', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('ch');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function idb(mode, fn) {
    return openDb().then(d => new Promise(res => {
      const tx = d.transaction('ch', mode);
      const out = fn(tx.objectStore('ch'));
      tx.oncomplete = () => res(out && out.result);
      tx.onerror = tx.onabort = () => res(null);
    })).catch(() => null);
  }
  // Все сохранённые каналы — в память (вызывается один раз при запуске)
  async function ready() {
    try {
      const d = await openDb();
      await new Promise(res => {
        const r = d.transaction('ch').objectStore('ch').openCursor();
        r.onsuccess = () => { const c = r.result; if (!c) return res(); chMem.set(c.key, c.value); c.continue(); };
        r.onerror = () => res();
      });
    } catch (e) { }
  }
  // Журнал не хранит логин и пароль подписки: в адресах они заменяются звёздочками
  function hideSecrets(line) {
    try {
      return String(line)
        .replace(/(lupoplayer\.com\/p\/)[^\s?|"']+/gi, '$1***')   // личная ссылка клиента
        .replace(/(\/\/)[^\/\s:@]+:[^\/\s@]+@/g, '$1***:***@')
        .replace(/(\/(?:live|movie|series|timeshift)\/)[^\/\s]+\/[^\/\s]+\//gi, '$1***/***/')
        .replace(/([?&](?:username|user|login|password|pass|pwd|token|key|auth)=)[^&\s|]+/gi, '$1***')
        .replace(/(https?:\/\/[^\/\s]+\/)([^\/\s.]{3,})\/([^\/\s.]{3,})\/(\d+(?:\.ts|\.m3u8)?)(?=$|[\s?|])/gm, '$1***/***/$4');
    } catch (e) { return line; }
  }
  function psfx() { const id = get('profile', '') || ''; return id ? '@' + id : ''; }
  function isKids() { const id = get('profile', '') || ''; if (!id) return false; const l = get('profiles', []); const p = Array.isArray(l) && l.find(x => x && x.id === id); return !!(p && p.kids); }
  return {
    playlists: () => get('playlists', []),
    savePlaylists: l => set('playlists', l),
    // Каналы плейлистов — в IndexedDB (в обычной памяти страницы всего ~5 МБ: несколько больших плейлистов
    // туда не помещались, и общее избранное не видело каналы других плейлистов). Читаются в память при запуске (ready)
    channels: id => chMem.has(id) ? chMem.get(id) : get('ch.' + id, null),
    // memOnly — только в память на время работы (когда места в телевизоре мало; см. «сторож памяти» в app.js)
    saveChannels: (id, data, memOnly) => { chMem.set(id, data); if (memOnly) return; idb('readwrite', st => st.put(data, id)); try { localStorage.removeItem(K + 'ch.' + id); } catch (e) { } },
    dropChannels: id => { chMem.delete(id); idb('readwrite', st => st.delete(id)); try { localStorage.removeItem(K + 'ch.' + id); } catch (e) { } },
    // Каналы плейлистов, которых больше нет, из памяти убираются
    // keepMem — убрать только сохранённую копию: до выхода из программы каналы остаются в памяти
    pruneChannels: (ids, keepMem) => { [...chMem.keys()].forEach(k => { if (!ids.includes(k)) { if (!keepMem) chMem.delete(k); idb('readwrite', st => st.delete(k)); } }); },
    ready,
    // 13.12: профили — у каждого своё избранное и последний канал. Основной профиль (id '') — прежние ключи
    favorites: () => get('fav' + psfx(), []),
    saveFavorites: l => set('fav' + psfx(), l),
    last: () => get('last' + psfx(), null),
    saveLast: v => set('last' + psfx(), v),
    profiles: () => { const l = get('profiles', []); return Array.isArray(l) ? l : []; },
    saveProfiles: l => set('profiles', l),
    profileId: () => get('profile', '') || '',
    saveProfileId: v => set('profile', v || ''),
    mainProfile: () => get('profileMain', { name: '', pin: null }),
    saveMainProfile: v => set('profileMain', v),
    kids: () => isKids(),
    lang: () => get('lang', null),
    saveLang: v => set('lang', v),
    // Язык звука на всех каналах (null — как задаёт канал) и субтитров (null — выключены)
    audio: () => get('audio', null),
    saveAudio: v => set('audio', v),
    subs: () => get('subs', null),
    saveSubs: v => set('subs', v),
    // Вид списка каналов (rows/tiles), время показа плашки, прозрачность окон (0–3), буфер
    view: () => get('view', 'rows'),
    saveView: v => set('view', v),
    barSec: () => get('barSec', 5),
    saveBarSec: v => set('barSec', v),
    // Плашка «Сейчас начинается» и напоминания о передачах (добавки 10.12)
    nextBanner: () => get('nextBanner', true),
    saveNextBanner: v => set('nextBanner', !!v),
    reminders: () => { const l = get('reminders', []); return Array.isArray(l) ? l : []; },
    saveReminders: v => set('reminders', v),
    transp: () => get('transp', 1),
    saveTransp: v => set('transp', v),
    // Свои названия каналов, каналы под PIN-кодом и сам PIN (родительский контроль)
    renames: () => get('renames', {}),
    saveRenames: v => set('renames', v),
    locked: () => get('locked', []),
    saveLocked: v => set('locked', v),
    pin: () => get('pin', null),
    savePin: v => set('pin', v),
    // Родительский контроль 18+, папки под PIN-кодом, PIN на вход в программу, часы на экране
    parental: () => get('parental', false) || isKids(),
    saveParental: v => set('parental', v),
    lockedGroups: () => get('lockedGroups', []),
    saveLockedGroups: v => set('lockedGroups', v),
    appPin: () => get('appPin', null),
    saveAppPin: v => set('appPin', v),
    clock: () => get('clock', 'off'),
    saveClock: v => set('clock', v),
    clockRainbow: () => get('clockRainbow', false),
    saveClockRainbow: v => set('clockRainbow', v),
    leveler: () => get('leveler', false),
    saveLeveler: v => set('leveler', v),
    buffer: () => get('buffer', 'medium'),
    saveBuffer: v => set('buffer', v),
    // Журнал ошибок просмотра (последние 100) — только настоящие ошибки. Служебные заметки (Лупо сам переключил
    // плеер, скачал обновление, перешёл в режим экономии памяти…) ошибками не являются: они пишутся отдельно
    // (addNote) и в журнале не показываются. Старые такие записи, сделанные раньше, журнал тоже не показывает
    log: () => get('log', []).filter(x => !NOTE.test(x)),
    // одна и та же ошибка подряд (повторные попытки того же канала в ту же минуту) пишется один раз
    addLog: line => { const l = get('log', []), x = hideSecrets(line); if (l[0] === x) return; l.unshift(x); set('log', l.slice(0, 100)); },
    addNote: line => { const l = get('note', []); l.unshift(hideSecrets(line)); set('note', l.slice(0, 100)); },
    clearLog: () => set('log', [])
  };
})();
