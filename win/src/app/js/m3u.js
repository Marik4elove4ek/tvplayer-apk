// Разбор плейлистов M3U и загрузка Xtream Codes (то же, что в Android-версии, Data.kt)
// LG (webOS): программа открыта с телевизора как файл, и на части моделей fetch не читает адреса в интернете
// или свои файлы. Тогда тот же запрос повторяется по-старому (XMLHttpRequest) — остальной код этого не замечает
(function () {
  if (!/Web0S|webOS/i.test(navigator.userAgent) || !window.fetch || window._lupoFetch) return;
  const real = window._lupoFetch = window.fetch.bind(window);
  window.fetch = function (url, opts) {
    return real(url, opts).catch(err => {
      if (typeof url !== 'string' || (opts && opts.method && opts.method !== 'GET')) throw err;
      if (opts && opts.signal && opts.signal.aborted) throw err;
      return new Promise((res, rej) => {
        const x = new XMLHttpRequest();
        x.open('GET', url);
        x.responseType = 'arraybuffer';
        x.onload = () => {
          try {
            const r = new Response(x.response, { status: x.status >= 200 && x.status <= 599 ? x.status : 200 });
            try { Object.defineProperty(r, 'url', { value: x.responseURL || url }); } catch (e) { }
            res(r);
          } catch (e) { rej(err); }
        };
        x.onerror = x.ontimeout = () => rej(err);
        if (opts && opts.signal) opts.signal.addEventListener('abort', () => { try { x.abort(); } catch (e) { } rej(err); });
        x.send();
      });
    });
  };
})();
const M3U = (() => {
  const ATTR = /([\w-]+)="([^"]*)"/g;
  const STREAM = /^\s*[A-Za-z][A-Za-z0-9+.\-]*:\/\//;

  function attrs(line) {
    const m = {};
    let a;
    ATTR.lastIndex = 0;
    while ((a = ATTR.exec(line))) m[a[1].toLowerCase()] = a[2];
    return m;
  }

  // Запятая перед названием канала (запятые внутри кавычек пропускаем)
  function nameComma(line) {
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') q = !q;
      else if (c === ',' && !q) return i;
    }
    return -1;
  }

  function parse(text, noGroup, channelName) {
    const channels = [];
    const epg = [];
    let name = null, logo = null, group = null, tvgId = null, cu = null;
    let defCu = null;   // архив, заданный для всего плейлиста в строке #EXTM3U
    for (let raw of text.split(/\r?\n/)) {
      const line = raw.trim().replace(/^﻿/, '');
      if (!line) continue;
      if (/^#EXTM3U/i.test(line)) {
        const h = attrs(line);
        const hType = h.catchup || h['catchup-type'], hDays = cuDays(h);
        if (hType || h['catchup-source'] || hDays) defCu = { type: hType || null, src: h['catchup-source'] || null, days: hDays };
        for (const k of ['url-tvg', 'x-tvg-url', 'tvg-url']) {
          if (h[k]) h[k].split(',').map(s => s.trim()).filter(s => /^http/i.test(s)).forEach(s => { if (!epg.includes(s)) epg.push(s); });
        }
      } else if (/^#EXTINF/i.test(line)) {
        const a = attrs(line);
        logo = a['tvg-logo'] || null;
        group = a['group-title'] || null;
        tvgId = a['tvg-id'] || null;
        // Архив передач: catchup="…" catchup-source="…" catchup-days="…" (или timeshift / tvg-rec — дни)
        const days = cuDays(a), type = a.catchup || a['catchup-type'];
        cu = type || a['catchup-source'] || days ? { type: type || null, src: a['catchup-source'] || null, days } : null;
        if (cu && /^(disabled|none)$/i.test(cu.type || '')) cu = null;
        const c = nameComma(line);
        name = c >= 0 ? line.substring(c + 1).trim() : null;
        if (!name) name = a['tvg-name'] || null;
      } else if (/^#EXTGRP:/i.test(line)) {
        group = line.substring(line.indexOf(':') + 1).trim();
      } else if (line.startsWith('#')) {
        // прочие служебные строки
      } else if (STREAM.test(line)) {
        channels.push({
          name: name || channelName(channels.length + 1),
          url: fixUrl(line.split('|')[0].trim(), line),
          logo, group: group || noGroup, epgId: tvgId,
          ...catchupFields(cu || defCu),
          ...userAgentOf(line)
        });
        name = logo = group = tvgId = cu = null;
      }
    }
    return { channels, epg };
  }

  // Каналы сайта Ritsa: телевизор не умеет передавать сайту Referer, поэтому смотрим их
  // через посредника (воркер Cloudflare), который добавляет нужные заголовки сам
  const PROXY = 'https://lupo-ritsa.kobozevmark.workers.dev';
  const PROXY2 = 'https://lupo-proxy.vercel.app';
  // Через посредника идут только каналы этих сайтов (им нужен Referer, который телевизор передать не умеет).
  // Каналы с Referer других сайтов — из любых плейлистов пользователя — через посредника НЕ идут: в их адресах
  // бывают логин и пароль подписки, и им нечего делать на чужом сервере (проверка безопасности 23.11)
  const PROXY_REFS = ['ritsatv.ru', 'gtrkvainah.ru'];
  function fixUrl(u, line) {
    // oklive2 / vlive2 (Ritsa TV, Mafi2a TV, Europa Plus TV…): Ritsa режет адреса Cloudflare, поэтому их ведёт отдельный
    // посредник на Vercel (не Cloudflare): он ставит Referer сам и отдаёт список с полными адресами кусков (okcdn)
    if (/^https:\/\/ritsatv\.ru\/(oklive2|vlive2)\/[\w-]+\/\d+$/.test(u)) return PROXY2 + u.slice('https://ritsatv.ru'.length);
    // Официальный эфир Europa Plus TV (europaplustv.com): сайт отдаёт поток только с Referer сайта — телевизор его не передаёт,
    // поэтому список (но не куски видео) берётся через посредника на Vercel
    if (/^https:\/\/[\w-]+\.cdnvideo\.ru\/europaplus\//.test(u)) return PROXY2 + '/api/ritsa?u=' + encodeURIComponent(u);
    if (u.indexOf('https://ritsatv.ru') === 0) return PROXY + u.slice('https://ritsatv.ru'.length);
    const m = /\|.*?Referer=([^&|]+)/i.exec(line || '');
    if (!m) return u;
    try {
      const ref = new URL(decodeURIComponent(m[1])).host, x = /^https:\/\/([^/]+)(\/.*)?$/i.exec(u);
      if (ref && x && PROXY_REFS.includes(ref.replace(/^www\./i, '').toLowerCase())) return PROXY + '/h/' + ref + '/' + x[1] + (x[2] || '/');
    } catch (e) { }
    return u;
  }
  // Адрес вида «…|Referer=…&User-Agent=…»: родной плеер Samsung умеет передать сайту только User-Agent
  function userAgentOf(line) {
    const m = /\|.*?User-Agent=([^&|]+)/i.exec(line);
    if (!m) return {};
    try { return { ua: decodeURIComponent(m[1]) }; } catch (e) { return {}; }
  }
  // Дни архива, как в Android (Data.kt): catchup-days, timeshift, tvg-rec; tvg-rec="1" — «архив есть» (7 дней)
  function cuDays(a) {
    const n = v => { const x = parseInt(String(v || '').trim(), 10); return x > 0 ? x : 0; };
    return n(a['catchup-days']) || n(a.timeshift) || (n(a['tvg-rec']) > 1 ? n(a['tvg-rec']) : String(a['tvg-rec'] || '').trim() === '1' ? 7 : 0);
  }
  function catchupFields(c) {
    return c ? { catchup: c.type || '', catchupSource: c.src || null, catchupDays: c.days || 0 } : {};
  }

  function normalizeServer(input) {
    let s = input.trim().replace(/\s+/g, '').split('?')[0];
    for (const tail of ['/get.php', '/player_api.php', '/xmltv.php', '/panel_api.php', '/c/', '/live/']) {
      const i = s.toLowerCase().indexOf(tail);
      if (i > 0) s = s.substring(0, i);
    }
    s = s.replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    return s;
  }

  // 12.12 (Марк): сервер плейлиста, который не отвечает вовсе, держал загрузку бесконечно — остальные плейлисты
  // (они качаются по очереди) так и оставались пустыми. Ждём не больше минуты
  async function getText(url) {
    let r;
    const ac = typeof AbortController === 'function' ? new AbortController() : null;
    const tm = ac ? setTimeout(() => { try { ac.abort(); } catch (e) { } }, 60000) : 0;
    try {
      r = await fetch(url, ac ? { cache: 'no-store', signal: ac.signal } : { cache: 'no-store' });
      if (!r.ok) throw new LupoError('err_http', r.status);
      return await r.text();
    } catch (e) {
      if (e instanceof LupoError) throw e;
      throw new LupoError('err_no_connection');
    } finally { clearTimeout(tm); }
  }

  async function loadXtream(p, noGroup, channelName) {
    const base = normalizeServer(p.server);
    const u = encodeURIComponent(p.user), pw = encodeURIComponent(p.pass);
    const api = `${base}/player_api.php?username=${u}&password=${pw}`;
    let auth;
    try { auth = JSON.parse(await getText(api)); } catch (e) {
      if (e instanceof LupoError) throw e;
      throw new LupoError('err_not_xtream');
    }
    const info = auth && auth.user_info;
    if (!info || Number(info.auth) !== 1) throw new LupoError('err_bad_login');
    if (info.status && !/^active$/i.test(info.status)) throw new LupoError('err_inactive', info.status);
    // Часовой пояс сервера (для архива: время в адресе передачи — по часам сервера, как в Android)
    try {
      const tz = auth.server_info && auth.server_info.timezone;
      const host = new URL(base).host.toLowerCase();
      if (tz && host) {
        new Intl.DateTimeFormat('en-US', { timeZone: tz });   // неизвестный пояс — исключение, не сохраняем
        const all = JSON.parse(localStorage.getItem('lupo.xtz') || '{}');
        if (all[host] !== tz) { all[host] = tz; localStorage.setItem('lupo.xtz', JSON.stringify(all)); }
      }
    } catch (e) { }
    const cats = {};
    try { JSON.parse(await getText(api + '&action=get_live_categories')).forEach(c => { cats[c.category_id] = c.category_name; }); } catch (e) { }
    const list = JSON.parse(await getText(api + '&action=get_live_streams'));
    // В браузере и на телевизорах поток HLS (.m3u8) играет надёжнее, чем .ts
    const channels = list.filter(o => o.stream_id != null).map(o => ({
      name: o.name || channelName(o.stream_id),
      url: `${base}/live/${u}/${pw}/${o.stream_id}.m3u8`,
      logo: o.stream_icon || null,
      group: cats[o.category_id] || noGroup,
      epgId: o.epg_channel_id || null,
      // Архив у провайдера Xtream: tv_archive = 1, tv_archive_duration — дни
      ...(Number(o.tv_archive) === 1 ? { catchup: 'xc', catchupDays: +o.tv_archive_duration || 0 } : {})
    }));
    if (!channels.length) throw new LupoError('err_no_channels');
    return { channels, epg: [`${base}/xmltv.php?username=${u}&password=${pw}`] };
  }

  function guessEpg(url, channels) {
    try {
      const u = new URL(url);
      const user = u.searchParams.get('username'), pass = u.searchParams.get('password');
      if (/get\.php$/i.test(u.pathname) && user && pass)
        return u.origin + '/xmltv.php?username=' + encodeURIComponent(user) + '&password=' + encodeURIComponent(pass);
    } catch (e) { }
    // Каналы с одного сервера Xtream: http://сервер/live/логин/пароль/номер.ts (или без /live/)
    const counts = new Map();
    channels.slice(0, 300).forEach(c => {
      const m = /^(https?:\/\/[^/]+)\/(?:live\/)?([^/]+)\/([^/]+)\/\d+(\.\w+)?(\?|$)/.exec(c.url || '');
      if (m) { const k = m[1] + '|' + m[2] + '|' + m[3]; counts.set(k, (counts.get(k) || 0) + 1); }
    });
    let best = null, n = 0;
    counts.forEach((v, k) => { if (v > n) { n = v; best = k; } });
    if (!best || n < Math.min(5, channels.length)) return null;
    const [origin, user, pass] = best.split('|');
    return origin + '/xmltv.php?username=' + encodeURIComponent(decodeURIComponent(user)) + '&password=' + encodeURIComponent(decodeURIComponent(pass));
  }

  async function load(p, noGroup, channelName) {
    const own = (p.epg || '').split(/[,\n ;]/).map(s => s.trim()).filter(s => /^http/i.test(s));
    let res;
    if (p.type === 'xtream') res = await loadXtream(p, noGroup, channelName);
    else {
      res = parse(await getText(p.url.trim()), noGroup, channelName);
      if (!res.channels.length) throw new LupoError('err_empty_playlist');
      // В плейлисте нет ссылки на программу — ищем её сами: у провайдеров Xtream (ссылка get.php или каналы вида
      // /live/логин/пароль/номер) программа лежит на том же сервере в xmltv.php. Вписывать её вручную не нужно
      if (!res.epg.length) {
        const g = guessEpg(p.url.trim(), res.channels);
        if (g) res.epg.push(g);
      }
    }
    // Адрес программы, вписанный в сам плейлист, помним отдельно — он показывается серым в поле EPG
    res.epgPlaylist = res.epg.slice();
    if (own.length) res.epg = own;
    return res;
  }

  return { parse, load, normalizeServer };
})();

class LupoError extends Error {
  constructor(key, arg) { super(key); this.key = key; this.arg = arg; }
}
