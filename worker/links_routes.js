// ===== Именные ссылки на плейлист (3.12) =====
// /p/<код> — плейлист для одного человека; учёт открытий в KV (LINKS); /f/<путь> — логотипы и телепрограмма;
// /admin — страница управления Марка (пароль ADMIN_PASS). Плейлист берётся из хранилища tv-lists (ключ GH_TOKEN).
const GH_REPO = 'Marik4elove4ek/tv-lists';
const GH_RAW = 'https://raw.githubusercontent.com/' + GH_REPO + '/main/';
let PL_CACHE = { t: 0, body: '' };
async function ghFile(env, path) {
  if (env.GH_TOKEN) {
    return fetch('https://api.github.com/repos/' + GH_REPO + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=main', {
      headers: { 'Authorization': 'Bearer ' + env.GH_TOKEN, 'Accept': 'application/vnd.github.raw', 'User-Agent': 'lupo-links' },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
  }
  return fetch(GH_RAW + path, { cf: { cacheTtl: 300, cacheEverything: true } });
}
function clientInfo(request) {
  const cf = request.cf || {};
  return {
    ip: request.headers.get('CF-Connecting-IP') || '?',
    place: [cf.city, cf.country].filter(Boolean).join(', '),
    ua: (request.headers.get('User-Agent') || '').slice(0, 120)
  };
}
const TRANSLIT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
function makeSlug(name) {
  let s = (name || '').toLowerCase().split('').map(c => TRANSLIT[c] !== undefined ? TRANSLIT[c] : c).join('')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'user';
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let r = ''; const b = new Uint8Array(4); crypto.getRandomValues(b);
  for (const x of b) r += abc[x % abc.length];
  return s + '-' + r;
}
// ===== Вход по коду (4.12): 6 цифр логин + 6 цифр пароль → ссылка на плейлист человека =====
function rnd6() { const b = new Uint32Array(1); crypto.getRandomValues(b); return String(100000 + (b[0] % 900000)); }
async function newCode(env, slug) {
  for (let i = 0; i < 20; i++) {
    const l = rnd6();
    if (await env.LINKS.get('c:' + l)) continue;
    await env.LINKS.put('c:' + l, slug);
    return { l, p: rnd6() };
  }
  return null;
}
const JSON_H = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
async function codeLogin(request, env, u, LINK_HOST) {
  if (!env.LINKS) return new Response(JSON.stringify({ ok: false, error: 'bad' }), { status: 500, headers: JSON_H });
  const l = (u.searchParams.get('l') || '').trim(), p = (u.searchParams.get('p') || '').trim();
  const ip = request.headers.get('CF-Connecting-IP') || '?';
  const kIp = 'rl:i:' + ip, kLg = 'rl:l:' + l.slice(0, 6);
  const rIp = (await env.LINKS.get(kIp, 'json')) || { n: 0 }, rLg = (await env.LINKS.get(kLg, 'json')) || { n: 0 };
  if (rIp.n >= 8 || rLg.n >= 10) return new Response(JSON.stringify({ ok: false, error: 'limit' }), { headers: JSON_H });
  const fail = async (err) => {
    await env.LINKS.put(kIp, JSON.stringify({ n: rIp.n + 1 }), { expirationTtl: 900 });
    if (/^\d{6}$/.test(l)) await env.LINKS.put(kLg, JSON.stringify({ n: rLg.n + 1 }), { expirationTtl: 3600 });
    return new Response(JSON.stringify({ ok: false, error: err }), { headers: JSON_H });
  };
  if (!/^\d{6}$/.test(l) || !/^\d{6}$/.test(p)) return fail('bad');
  const slug = await env.LINKS.get('c:' + l);
  const rec = slug ? await env.LINKS.get('u:' + slug, 'json') : null;
  if (!rec || !rec.code || rec.code.p !== p) return fail('bad');
  if (rec.off) return new Response(JSON.stringify({ ok: false, error: 'off' }), { headers: JSON_H });
  if (rec.exp && Date.now() > rec.exp) return new Response(JSON.stringify({ ok: false, error: 'expired' }), { headers: JSON_H });
  const ci = clientInfo(request), now = Date.now();
  // Не больше rec.maxDev (по умолчанию 2) разных устройств на один код; старые приложения без номера устройства пропускаем
  const d = (u.searchParams.get('d') || '').trim();
  if (/^[\w-]{8,40}$/.test(d)) {
    rec.dev = rec.dev || {};
    if (!rec.dev[d]) {
      if (Object.keys(rec.dev).length >= (rec.maxDev || 2)) return new Response(JSON.stringify({ ok: false, error: 'devices' }), { headers: JSON_H });
      rec.dev[d] = { first: now };
    }
    rec.dev[d].last = now; rec.dev[d].place = ci.place; rec.dev[d].ua = ci.ua;
  }
  rec.codeIn = (rec.codeIn || 0) + 1; rec.codeLast = now; rec.codePlace = ci.place;
  await env.LINKS.put('u:' + slug, JSON.stringify(rec));
  return new Response(JSON.stringify({ ok: true, url: LINK_HOST + '/p/' + slug + '.m3u', name: rec.name }), { headers: JSON_H });
}
// ===== Папки для человека (4.12): rec.hide = список скрытых папок =====
async function plBody(env, now) {
  if (now - PL_CACHE.t > 120000 || !PL_CACHE.body) {
    const r = await ghFile(env, 'all.m3u');
    if (r.status !== 200) return null;
    PL_CACHE = { t: now, body: await r.text() };
  }
  return PL_CACHE.body;
}
function groupOf(line) { const g = /group-title="([^"]*)"/.exec(line); return g ? g[1] : ''; }
function plGroups(body) {
  const out = [], seen = {};
  for (const ln of body.split('\n')) if (ln.startsWith('#EXTINF')) { const g = groupOf(ln); if (!(g in seen)) { seen[g] = out.length; out.push({ g, n: 0 }); } out[seen[g]].n++; }
  return out;
}
function plFilter(body, hide) {
  if (!hide || !hide.length) return body;
  const bad = new Set(hide), keep = [];
  let skip = false;
  for (const ln of body.split('\n')) {
    if (ln.startsWith('#EXTINF')) skip = bad.has(groupOf(ln));
    else if (ln.startsWith('#EXTM3U') || ln.trim() === '') { skip = false; }
    if (!skip) keep.push(ln);
    else if (!ln.startsWith('#') && ln.trim() !== '') skip = false;
  }
  return keep.join('\n');
}
// ===== Источники: купленные плейлисты, отдельно от общего списка (4.12) =====
// У каждого человека свои купленные плейлисты: rec.src = {<id>: {name, pre, url, n, hide:[папки]}}; rec.own === false — мой плейлист ему не виден.
// sc:<slug>~<id> = {t, body} — копия списка поставщика (обновляется раз в 30 минут).
// Xtream-код (сервер + логин + пароль) → ссылка на список каналов
function xtBuild(s, u, p) {
  s = String(s || '').trim().replace(/\/+$/, ''); u = String(u || '').trim(); p = String(p || '').trim();
  if (!s && !u && !p) return null;
  if (s && !/^https?:\/\//i.test(s)) s = 'http://' + s;
  if (!/^https?:\/\/[^\s\/?#]+$/.test(s) || !u || !p || /[\s&#"]/.test(u + p)) return { error: 'Для Xtream-кода впишите сервер (например http://адрес:порт), логин и пароль' };
  return { xt: { s, u, p }, url: s + '/get.php?username=' + encodeURIComponent(u) + '&password=' + encodeURIComponent(p) + '&type=m3u_plus&output=ts' };
}
async function srcFetch(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Lupo)' } });
    if (!r.ok) return { ok: false, status: r.status };
    const body = await r.text();
    if (body.indexOf('#EXTINF') < 0) return { ok: false, status: 0 };
    return { ok: true, body };
  } catch (e) { return { ok: false, status: 0 }; }
}
async function srcBody(env, id, rec, now) {
  const ck = 'sc:' + id, c = await env.LINKS.get(ck, 'json');
  if (c && now - c.t < 1800000) return c.body;
  const r = await srcFetch(rec.url);
  if (r.ok) { await env.LINKS.put(ck, JSON.stringify({ t: now, body: r.body })); return r.body; }
  return c ? c.body : null;
}
function plPrefix(body, pre) {
  const out = [];
  for (const ln of body.split('\n')) {
    if (ln.startsWith('#EXTINF')) {
      const g = /group-title="([^"]*)"/.exec(ln), name = (pre || '') + (g && g[1] ? g[1] : 'Без папки');
      out.push(g ? ln.replace(g[0], 'group-title="' + name.replace(/"/g, ' ') + '"') : ln.replace(/^(#EXTINF:-?\d+(?:\.\d+)?)/, '$1 group-title="' + name.replace(/"/g, ' ') + '"'));
    } else out.push(ln);
  }
  return out.join('\n');
}
// Порядок плейлистов у клиента: rec.ord (список id; 'own' — мой плейлист), недостающие — в конец
function plOrder(rec) {
  const all = ['own'].concat(Object.keys(rec.src || {}));
  const ord = (Array.isArray(rec.ord) ? rec.ord : []).filter(x => all.includes(x));
  return ord.concat(all.filter(x => !ord.includes(x)));
}
function plStrip(body) { return body.split('\n').filter(l => !l.startsWith('#EXTM3U')).join('\n'); }

// ===== Добавленные плейлисты (12.12): убрать лишние каналы у поставщика сразу у всех клиентов =====
// ax:<хэш адреса> = {rm:[ключи каналов]}; ключ канала = «папка|название» (повтор — «|#2», «|#3»…), папка как у поставщика.
function adHash(s) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 'h' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
function adName(ln) { return ln.slice(ln.lastIndexOf(',') + 1).trim(); }
function adChans(body) {
  const out = [], cnt = {};
  for (const ln of body.split('\n')) {
    if (!ln.startsWith('#EXTINF')) continue;
    const g = groupOf(ln), n = adName(ln), base = g + '|' + n;
    cnt[base] = (cnt[base] || 0) + 1;
    const lg = /tvg-logo="([^"]*)"/.exec(ln);
    out.push({ k: cnt[base] > 1 ? base + '|#' + cnt[base] : base, g: g || 'Без папки', n, l: lg ? lg[1] : '' });
  }
  return out;
}
function adDrop(body, rm) {
  if (!rm || !rm.size) return body;
  const keep = [], cnt = {};
  let skip = false;
  for (const ln of body.split('\n')) {
    if (ln.startsWith('#EXTINF')) {
      const base = groupOf(ln) + '|' + adName(ln);
      cnt[base] = (cnt[base] || 0) + 1;
      skip = rm.has(cnt[base] > 1 ? base + '|#' + cnt[base] : base);
    } else if (ln.startsWith('#EXTM3U') || ln.trim() === '') skip = false;
    if (!skip) keep.push(ln);
    else if (!ln.startsWith('#') && ln.trim() !== '') skip = false;
  }
  return keep.join('\n');
}
async function adRm(env, url) {
  const j = await env.LINKS.get('ax:' + adHash(String(url || '')), 'json');
  return new Set(j && Array.isArray(j.rm) ? j.rm : []);
}
async function adFind(env, h) {
  let cursor;
  do {
    const l = await env.LINKS.list({ prefix: 'u:', cursor });
    for (const k of l.keys) {
      const rec = await env.LINKS.get(k.name, 'json'); if (!rec) continue;
      for (const id of Object.keys(rec.src || {})) if (adHash(rec.src[id].url) === h) return { slug: k.name.slice(2), id, sr: rec.src[id] };
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  return null;
}
async function linksRoutes(request, env) {
  const u = new URL(request.url);
  const host = 'https://' + u.hostname;
  const LINK_HOST = 'https://lupoplayer.com'; // короткий адрес для раздачи ссылок
  // Короткая ссылка на скачивание приложения: всегда последняя версия
  if (u.pathname === '/app' || u.pathname === '/app/') return Response.redirect('https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/lupo.apk', 302);
  // Вход по коду
  if (u.pathname === '/code') {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': '*' } });
    return codeLogin(request, env, u, LINK_HOST);
  }
  // Плейлист по именной ссылке
  let m = /^\/p\/([a-z0-9-]{3,40})(?:\.m3u8?)?\/?$/.exec(u.pathname);
  if (m) {
    if (!env.LINKS) return new Response('not configured', { status: 500 });
    const key = 'u:' + m[1];
    const rec = await env.LINKS.get(key, 'json');
    if (!rec) return new Response('Ссылка не найдена', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (rec.off) return new Response('Ссылка отключена', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (rec.exp && Date.now() > rec.exp) return new Response('Срок доступа вышел', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    // Учёт: сколько раз, когда, откуда (последние 30 разных адресов)
    const ci = clientInfo(request); const now = Date.now();
    rec.n = (rec.n || 0) + 1; rec.last = now;
    rec.seen = rec.seen || {};
    const s = rec.seen[ci.ip] || { n: 0, first: now };
    s.n++; s.last = now; s.place = ci.place; s.ua = ci.ua; rec.seen[ci.ip] = s;
    const ips = Object.keys(rec.seen);
    if (ips.length > 30) { ips.sort((a, b) => rec.seen[a].last - rec.seen[b].last); delete rec.seen[ips[0]]; }
    await env.LINKS.put(key, JSON.stringify(rec));
    const full = await plBody(env, now);
    if (full === null) return new Response('Плейлист временно недоступен', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    const ownBody = rec.own === false ? null : plFilter(full, rec.hide).split(GH_RAW).join(host + '/f/');
    const hm = ownBody ? /^#EXTM3U[^\n]*/.exec(ownBody) : null;
    const parts = [];
    for (const id of plOrder(rec)) {
      if (id === 'own') { if (ownBody !== null) parts.push(plStrip(ownBody)); continue; }
      const sr = rec.src[id];
      const sb = await srcBody(env, m[1] + '~' + id, sr, now);
      if (sb === null) continue;
      parts.push(plStrip(plFilter(plPrefix(adDrop(sb, await adRm(env, sr.url)), sr.pre), sr.hide)));
    }
    const body = (hm ? hm[0] : '#EXTM3U') + '\n' + parts.map(p => p.replace(/^\s+|\s+$/g, '')).filter(Boolean).join('\n') + '\n';
    return new Response(body, { headers: { 'Content-Type': 'audio/x-mpegurl; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' } });
  }
  // Логотипы и телепрограмма из хранилища
  m = /^\/f\/((?:logos\/[^?#]+)|epg[\w.-]*\.(?:xml|gz))$/.exec(u.pathname);
  if (m) {
    const path = decodeURIComponent(m[1]);
    if (path.includes('..')) return new Response('bad', { status: 400 });
    const r = await ghFile(env, path);
    const h = new Headers({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' });
    const ext = path.split('.').pop().toLowerCase();
    h.set('Content-Type', { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml', gz: 'application/gzip', xml: 'application/xml' }[ext] || 'application/octet-stream');
    return new Response(r.body, { status: r.status, headers: h });
  }
  // Страница управления
  const HTML_H = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };
  if (u.pathname === '/admin' || u.pathname === '/admin/') return new Response(MENU_HTML, { headers: HTML_H });
  if (u.pathname === '/admin/links') return new Response(ADMIN_HTML, { headers: HTML_H });
  if (u.pathname === '/admin/channels') return new Response(CHANNELS_HTML, { headers: HTML_H });
  if (u.pathname === '/admin/added') return new Response(ADDED_HTML, { headers: HTML_H });
  if (u.pathname === '/admin/api' && request.method === 'POST') {
    let q; try { q = await request.json(); } catch (e) { return new Response('{}', { status: 400 }); }
    // Подбор пароля: после 5 неверных попыток с одного адреса вход с него закрыт на 15 минут
    const aKey = 'rl:a:' + (request.headers.get('CF-Connecting-IP') || '?');
    const aRec = env.LINKS ? ((await env.LINKS.get(aKey, 'json')) || { n: 0 }) : { n: 0 };
    if (aRec.n >= 5) return Response.json({ error: 'Слишком много неверных попыток. Подождите 15 минут.' }, { status: 429 });
    if (!env.ADMIN_PASS || q.pass !== env.ADMIN_PASS) {
      if (env.LINKS) await env.LINKS.put(aKey, JSON.stringify({ n: aRec.n + 1 }), { expirationTtl: 900 });
      return Response.json({ error: 'Неверный пароль' }, { status: 401 });
    }
    if (String(q.act || '').startsWith('chan_')) return chanApi(q, env);
    if (!env.LINKS) return Response.json({ error: 'Хранилище не подключено' }, { status: 500 });
    if (q.act === 'create') {
      const name = String(q.name || '').trim().slice(0, 40);
      if (!name) return Response.json({ error: 'Впишите имя' });
      const slug = makeSlug(name);
      const rec = { name, created: Date.now(), n: 0, seen: {} };
      const days = parseInt(q.days, 10); if (days > 0 && days < 3660) rec.exp = Date.now() + days * 86400000;
      if (q.code) { const c = await newCode(env, slug); if (c) rec.code = c; }
      await env.LINKS.put('u:' + slug, JSON.stringify(rec));
      return Response.json({ ok: true, link: LINK_HOST + '/p/' + slug + '.m3u', code: rec.code || null });
    }
    if (q.act === 'toggle' || q.act === 'delete') {
      const key = 'u:' + String(q.slug || '');
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      if (q.act === 'delete') { if (rec.code) await env.LINKS.delete('c:' + rec.code.l); for (const id of Object.keys(rec.src || {})) await env.LINKS.delete('sc:' + String(q.slug) + '~' + id); await env.LINKS.delete(key); }
      else { rec.off = !rec.off; await env.LINKS.put(key, JSON.stringify(rec)); }
      return Response.json({ ok: true });
    }
    if (q.act === 'groups') {
      const rec = await env.LINKS.get('u:' + String(q.slug || ''), 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const full = await plBody(env, Date.now());
      if (full === null) return Response.json({ error: 'Плейлист временно недоступен' });
      return Response.json({ ok: true, groups: plGroups(full), hide: rec.hide || [] });
    }
    if (q.act === 'sethide') {
      const key = 'u:' + String(q.slug || '');
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const full = await plBody(env, Date.now());
      if (full === null) return Response.json({ error: 'Плейлист временно недоступен' });
      const known = new Set(plGroups(full).map(x => x.g));
      const hide = (Array.isArray(q.hide) ? q.hide : []).map(String).filter(g => known.has(g));
      if (hide.length >= known.size) return Response.json({ error: 'Нельзя скрыть все папки' });
      if (hide.length) rec.hide = hide; else delete rec.hide;
      await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true });
    }
    if (q.act === 'pk_addsrc') {
      const slug = String(q.slug || ''), key = 'u:' + slug;
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const name = String(q.name || '').trim().slice(0, 40), url = String(q.url || '').trim(), pre = String(q.pre || '').replace(/[\r\n"]/g, ' ').replace(/^\s+/, '').slice(0, 30);
      if (!name) return Response.json({ error: 'Впишите название' });
      if (!/^https?:\/\/\S+$/.test(url)) return Response.json({ error: 'Нужна ссылка, которая начинается с http' });
      if (Object.keys(rec.src || {}).length >= 5) return Response.json({ error: 'Больше пяти плейлистов одному клиенту нельзя' });
      const r = await srcFetch(url);
      if (!r.ok) return Response.json({ error: r.status ? 'Поставщик не отдал список (ответ ' + r.status + '). Попробуйте через несколько минут.' : 'Не удалось получить список каналов по этой ссылке.' });
      const id = 'x' + Date.now().toString(36), n = (r.body.match(/#EXTINF/g) || []).length;
      rec.src = rec.src || {};
      rec.src[id] = { name, pre, url, n, hide: [] };
      await env.LINKS.put('sc:' + slug + '~' + id, JSON.stringify({ t: Date.now(), body: r.body }));
      await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true, n, groups: plGroups(plPrefix(r.body, pre)).length });
    }
    if (q.act === 'pk_setxt') {
      const key = 'u:' + String(q.slug || ''), rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      if (q.clear) { delete rec.xt; await env.LINKS.put(key, JSON.stringify(rec)); return Response.json({ ok: true }); }
      const xb = xtBuild(q.xs, q.xu, q.xp);
      if (!xb || xb.error) return Response.json({ error: xb ? xb.error : 'Впишите сервер, логин и пароль' });
      try {
        const r = await fetch(xb.xt.s + '/player_api.php?username=' + encodeURIComponent(xb.xt.u) + '&password=' + encodeURIComponent(xb.xt.p), { headers: { 'User-Agent': 'Mozilla/5.0 (Lupo)' } });
        if (!r.ok) return Response.json({ error: 'Сервер ответил кодом ' + r.status + (r.status === 429 ? ' (слишком много запросов, подождите несколько минут)' : '') });
        const j = await r.json().catch(() => null);
        if (!j || !j.user_info || String(j.user_info.auth) !== '1') return Response.json({ error: 'Сервер не принял этот логин и пароль' });
      } catch (e) { return Response.json({ error: 'Не удалось связаться с сервером Xtream' }); }
      rec.xt = xb.xt; await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true, xt: { s: xb.xt.s, u: xb.xt.u } });
    }
    if (q.act === 'pk_get') {
      const slug = String(q.slug || ''), rec = await env.LINKS.get('u:' + slug, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const full = await plBody(env, Date.now());
      if (full === null) return Response.json({ error: 'Плейлист временно недоступен' });
      const sources = [];
      for (const id of Object.keys(rec.src || {})) {
        const sr = rec.src[id], b = await srcBody(env, slug + '~' + id, sr, Date.now());
        sources.push({ id, name: sr.name, on: true, hide: sr.hide || [], groups: b === null ? [] : plGroups(plPrefix(b, sr.pre)) });
      }
      return Response.json({ ok: true, own: { on: rec.own !== false, hide: rec.hide || [], groups: plGroups(full) }, sources, order: plOrder(rec), xt: rec.xt ? { s: rec.xt.s, u: rec.xt.u } : null });
    }
    if (q.act === 'pk_set') {
      const slug = String(q.slug || ''), key = 'u:' + slug;
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const full = await plBody(env, Date.now());
      if (full === null) return Response.json({ error: 'Плейлист временно недоступен' });
      const clean = (hide, groups) => {
        const known = new Set(groups.map(x => x.g)), h = (Array.isArray(hide) ? hide : []).map(String).filter(g => known.has(g));
        return h.length >= known.size ? null : h;
      };
      const own = q.own || {}, oh = clean(own.hide, plGroups(full));
      if (own.on !== false && oh === null) return Response.json({ error: 'В вашем плейлисте нельзя скрыть все папки' });
      const src = {}, drop = [];
      for (const id of Object.keys(rec.src || {})) {
        const sr = rec.src[id], w = (q.src || {})[id];
        if (!w || w.on === false) { drop.push(id); continue; }
        const b = await srcBody(env, slug + '~' + id, sr, Date.now());
        if (b === null) return Response.json({ error: 'Плейлист «' + sr.name + '» сейчас недоступен' });
        const h = clean(w.hide, plGroups(plPrefix(b, sr.pre)));
        if (h === null) return Response.json({ error: 'В «' + sr.name + '» нельзя скрыть все папки' });
        src[id] = Object.assign({}, sr, { hide: h });
      }
      for (const id of drop) await env.LINKS.delete('sc:' + slug + '~' + id);
      if (own.on === false) rec.own = false; else delete rec.own;
      if (own.on !== false && oh.length) rec.hide = oh; else delete rec.hide;
      if (Object.keys(src).length) rec.src = src; else delete rec.src;
      const ordIn = (Array.isArray(q.ord) ? q.ord : []).map(String).filter((x, i, a) => (x === 'own' || src[x]) && a.indexOf(x) === i);
      rec.ord = ordIn; if (!ordIn.length || ordIn.join() === plOrder(Object.assign({}, rec, { ord: [] })).join()) delete rec.ord;
      await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true });
    }
    if (q.act === 'ad_list') {
      const map = {}; let cursor;
      do {
        const l = await env.LINKS.list({ prefix: 'u:', cursor });
        for (const k of l.keys) {
          const rec = await env.LINKS.get(k.name, 'json'); if (!rec) continue;
          for (const id of Object.keys(rec.src || {})) {
            const sr = rec.src[id], h = adHash(sr.url);
            const m = map[h] || (map[h] = { h, name: sr.name, n: sr.n || 0, clients: [] });
            m.clients.push(rec.name);
          }
        }
        cursor = l.list_complete ? null : l.cursor;
      } while (cursor);
      const out = [];
      for (const h of Object.keys(map)) { const j = await env.LINKS.get('ax:' + h, 'json'); map[h].removed = j && j.rm ? j.rm.length : 0; out.push(map[h]); }
      return Response.json({ ok: true, lists: out });
    }
    if (q.act === 'ad_get') {
      const f = await adFind(env, String(q.h || ''));
      if (!f) return Response.json({ error: 'Такого плейлиста уже нет у клиентов' });
      const b = await srcBody(env, f.slug + '~' + f.id, f.sr, Date.now());
      if (b === null) return Response.json({ error: 'Поставщик сейчас не отдал список. Попробуйте через несколько минут.' });
      const j = await env.LINKS.get('ax:' + String(q.h), 'json');
      return Response.json({ ok: true, name: f.sr.name, chans: adChans(b), rm: j && Array.isArray(j.rm) ? j.rm : [] });
    }
    if (q.act === 'ad_set') {
      const h = String(q.h || ''), f = await adFind(env, h);
      if (!f) return Response.json({ error: 'Такого плейлиста уже нет у клиентов' });
      const b = await srcBody(env, f.slug + '~' + f.id, f.sr, Date.now());
      if (b === null) return Response.json({ error: 'Поставщик сейчас не отдал список. Попробуйте через несколько минут.' });
      const known = new Set(adChans(b).map(x => x.k));
      const rm = (Array.isArray(q.rm) ? q.rm : []).map(String).filter((x, i, a) => known.has(x) && a.indexOf(x) === i);
      if (rm.length >= known.size) return Response.json({ error: 'Нельзя убрать все каналы плейлиста' });
      await env.LINKS.put('ax:' + h, JSON.stringify({ rm, t: Date.now() }));
      return Response.json({ ok: true, removed: rm.length });
    }
    if (q.act === 'devlist') {
      const rec = await env.LINKS.get('u:' + String(q.slug || ''), 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      const devs = Object.keys(rec.dev || {}).map(id => ({ id, first: rec.dev[id].first || 0, last: rec.dev[id].last || 0, place: rec.dev[id].place || '', ua: rec.dev[id].ua || '' })).sort((a, b) => b.last - a.last);
      return Response.json({ ok: true, devs, max: rec.maxDev || 2 });
    }
    if (q.act === 'setdev') {
      const key = 'u:' + String(q.slug || ''), rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      if (q.reset) rec.dev = {};
      if (q.del && rec.dev) delete rec.dev[String(q.del)];
      const n = parseInt(q.max, 10);
      if (n >= 1 && n <= 20) { if (n === 2) delete rec.maxDev; else rec.maxDev = n; }
      await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true });
    }
    if (q.act === 'makecode' || q.act === 'setdays') {
      const key = 'u:' + String(q.slug || '');
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      if (q.act === 'makecode') {
        if (rec.code) return Response.json({ error: 'Код уже есть' });
        const c = await newCode(env, String(q.slug)); if (!c) return Response.json({ error: 'Не удалось создать код' });
        rec.code = c;
      } else {
        const days = parseInt(q.days, 10);
        if (days > 0 && days < 3660) rec.exp = Date.now() + days * 86400000; else delete rec.exp;
      }
      await env.LINKS.put(key, JSON.stringify(rec));
      return Response.json({ ok: true });
    }
    // Список
    const out = []; let cursor;
    do {
      const l = await env.LINKS.list({ prefix: 'u:', cursor });
      for (const k of l.keys) {
        const rec = await env.LINKS.get(k.name, 'json'); if (!rec) continue;
        const seen = Object.values(rec.seen || {});
        const day = Date.now() - 86400000;
        out.push({
          slug: k.name.slice(2), name: rec.name, link: LINK_HOST + '/p/' + k.name.slice(2) + '.m3u', off: !!rec.off,
          created: rec.created, n: rec.n || 0, last: rec.last || 0,
          code: rec.code || null, hide: (rec.hide || []).length, own: rec.own !== false, src: Object.values(rec.src || {}).map(x => x.name), exp: rec.exp || 0, maxDev: rec.maxDev || 2, devN: Object.keys(rec.dev || {}).length, codeIn: rec.codeIn || 0, codeLast: rec.codeLast || 0,
          addrs: seen.length, addrsDay: seen.filter(x => x.last > day).length,
          places: [...new Set(seen.map(x => x.place).filter(Boolean))].slice(0, 8)
        });
      }
      cursor = l.list_complete ? null : l.cursor;
    } while (cursor);
    out.sort((a, b) => (b.created || 0) - (a.created || 0));
    return Response.json({ ok: true, links: out });
  }
  return null;
}
const ADMIN_HTML = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lupo — ссылки на плейлист</title><style>
body{font-family:Arial,sans-serif;font-size:22px;background:#111;color:#eee;margin:0;padding:20px;line-height:1.4}
h1{font-size:30px;margin:0 0 16px}input{font-size:24px;padding:12px;border-radius:10px;border:2px solid #555;background:#222;color:#fff;width:min(420px,90%)}
button{font-size:22px;padding:12px 20px;border-radius:10px;border:0;background:#2f6fec;color:#fff;cursor:pointer;margin:6px 6px 6px 0}
button.gray{background:#555}button.red{background:#b33}button.green{background:#2a8a3e}
.box{background:#1c1c1c;border-radius:14px;padding:16px;margin:14px 0}.link{word-break:break-all;color:#8cf;font-size:20px}
.warn{color:#ffb347}.off{opacity:.55}.msg{margin:10px 0;color:#7f7}.err{color:#f77}</style></head><body>
<a href="/admin" style="color:#8cf;font-size:22px">← Меню</a><h1>Ссылки на плейлист</h1>
<div id="login" class="box">Пароль:<br><input id="pass" type="password" autocomplete="current-password"> <button onclick="login()">Войти</button><div id="lerr" class="err"></div></div>
<div id="main" style="display:none">
<div class="box">Имя человека:<br><input id="name" placeholder="Например, Миша"> <button onclick="create()">Создать ссылку</button><br><label style="font-size:20px"><input id="wcode" type="checkbox" checked style="width:auto"> с кодом входа (6 цифр логин + 6 цифр пароль)</label> &nbsp; Срок, дней (пусто — без срока): <input id="days" style="width:90px" inputmode="numeric">
<div id="made"></div></div>
<div id="list"></div></div>
<script>
let P=localStorage.getItem('lupoPass')||'';
async function api(o){o.pass=P;const r=await fetch('/admin/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)});return r.json();}
function t(ms){if(!ms)return 'ещё не открывали';const d=new Date(ms);return d.toLocaleDateString('ru-RU')+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
async function login(){P=document.getElementById('pass').value.trim();const j=await api({act:'list'});if(j.error){document.getElementById('lerr').textContent=j.error;return;}localStorage.setItem('lupoPass',P);show(j);}
function copy(s,b){navigator.clipboard.writeText(s).then(()=>{b.textContent='Скопировано';setTimeout(()=>b.textContent='Скопировать',2000)});}
async function create(){const n=document.getElementById('name').value.trim();const j=await api({act:'create',name:n,code:document.getElementById('wcode').checked,days:document.getElementById('days').value.trim()});const m=document.getElementById('made');
if(j.error){m.innerHTML='<div class="err">'+j.error+'</div>';return;}
m.innerHTML='<div class="msg">Готово. Ссылка для «'+esc(n)+'»:</div><div class="link">'+j.link+'</div><button onclick="copy(\\''+j.link+'\\',this)">Скопировать</button>'+(j.code?'<div class="msg">Вход по коду: логин <b>'+j.code.l+'</b>, пароль <b>'+j.code.p+'</b></div>':'');
document.getElementById('name').value='';load();}
async function act(a,b){if(a==='delete'&&!confirm('Удалить ссылку «'+b.dataset.n+'» навсегда? Человек больше не сможет её открыть.'))return;await api({act:a,slug:b.dataset.s});load();}
async function setHide(b){const j=await api({act:'pk_get',slug:b.dataset.s});if(j.error){alert(j.error);return;}
const box=document.createElement('div');box.style.cssText='position:fixed;inset:0;background:#000c;overflow:auto;z-index:9;padding:20px';
function block(id,title,on,groups,hide){const sel=new Set(hide);let h='<div class="pk" data-id="'+id+'" style="border-top:2px solid #345;margin-top:14px;padding-top:10px"><span style="float:right"><button type="button" class="gray" onclick="mv(this,-1)">▲ выше</button> <button type="button" class="gray" onclick="mv(this,1)">▼ ниже</button></span><label style="display:block;font-size:24px"><input type="checkbox" class="pkon" '+(on?'checked':'')+' style="width:auto"> <b>'+esc(title)+'</b></label><div class="pkg" style="margin-left:28px">';
groups.forEach(x=>{h+='<label style="display:block;font-size:20px;padding:4px 0"><input type="checkbox" data-g="'+esc(x.g)+'" '+(sel.has(x.g)?'':'checked')+' style="width:auto"> '+esc(x.g||'(без папки)')+' ('+x.n+')</label>';});
return h+'</div></div>';}
let h='<div style="background:#1a2230;border-radius:12px;padding:20px;max-width:600px;margin:auto"><h2 style="margin-top:0">Клиент «'+esc(b.dataset.n)+'»: что он получает</h2><div style="font-size:18px">Галочка на названии — плейлист выдаётся человеку. Галочки на папках — какие папки видны. Если снять галочку с купленного плейлиста и сохранить, он у клиента удалится.</div>';
const bl={own:block('own','Мой плейлист',j.own.on,j.own.groups,j.own.hide)};
j.sources.forEach(x=>{bl[x.id]=block(x.id,x.name,x.on,x.groups,x.hide);});
h+='<div id="pkl">'+j.order.map(i=>bl[i]).join('')+'</div>';
h+='<div style="border-top:2px solid #345;margin-top:18px;padding-top:10px"><b style="font-size:22px">Добавить плейлист этому клиенту</b><br>Название: <input id="an" placeholder="Например, Антифриз" style="width:min(240px,90%)"> Приставка к папкам: <input id="ap" placeholder="Антифриз · " style="width:min(180px,90%)"><br>Ссылка: <input id="au" placeholder="https://…" style="width:min(520px,95%)"><button id="aa">Добавить</button><div id="am"></div></div>';
h+='<div style="border-top:2px solid #345;margin-top:18px;padding-top:10px"><b style="font-size:22px">Xtream-код этого клиента (видеотека)</b><br><span id="xcur">'+(j.xt?'Сейчас: сервер '+esc(j.xt.s)+', логин '+esc(j.xt.u)+' <button type="button" class="gray" id="xdel">Убрать</button>':'Пока не добавлен.')+'</span><br>Сервер: <input id="axs" placeholder="http://адрес:порт" style="width:min(260px,90%)"> Логин: <input id="axu" style="width:min(160px,90%)"> Пароль: <input id="axp" style="width:min(160px,90%)"> <button id="xs">Сохранить Xtream-код</button><div id="xm"></div></div>';
h+='<br><button id="hs">Сохранить</button> <button class="gray" id="hc">Отмена</button></div>';box.innerHTML=h;document.body.appendChild(box);
document.getElementById('hc').onclick=()=>box.remove();let bd=null;box.onmousedown=e=>{bd=e.target;};box.onclick=e=>{if(e.target===box&&bd===box)box.remove();};
window.mv=function(btn,d){const p=btn.closest('.pk'),l=p.parentNode;if(d<0&&p.previousElementSibling)l.insertBefore(p,p.previousElementSibling);if(d>0&&p.nextElementSibling)l.insertBefore(p.nextElementSibling,p);};
document.getElementById('aa').onclick=async()=>{const m=document.getElementById('am');m.innerHTML='Загружаю…';const r=await api({act:'pk_addsrc',slug:b.dataset.s,name:document.getElementById('an').value,pre:document.getElementById('ap').value,url:document.getElementById('au').value});if(r.error){m.innerHTML='<span class="err">'+esc(r.error)+'</span>';return;}box.remove();setHide(b);};
document.getElementById('xs').onclick=async()=>{const m=document.getElementById('xm');m.innerHTML='Проверяю…';const r=await api({act:'pk_setxt',slug:b.dataset.s,xs:document.getElementById('axs').value,xu:document.getElementById('axu').value,xp:document.getElementById('axp').value});if(r.error){m.innerHTML='<span class="err">'+esc(r.error)+'</span>';return;}m.innerHTML='<span class="ok">Xtream-код сохранён.</span>';document.getElementById('xcur').textContent='Сейчас: сервер '+r.xt.s+', логин '+r.xt.u;};
const xd=document.getElementById('xdel');if(xd)xd.onclick=async()=>{if(!confirm('Убрать Xtream-код у этого клиента?'))return;const r=await api({act:'pk_setxt',slug:b.dataset.s,clear:true});if(r.error){alert(r.error);return;}document.getElementById('xcur').textContent='Пока не добавлен.';};
document.getElementById('hs').onclick=async()=>{const o={act:'pk_set',slug:b.dataset.s,own:{},src:{},ord:[]};
box.querySelectorAll('.pk').forEach(p=>{o.ord.push(p.dataset.id);const v={on:p.querySelector('.pkon').checked,hide:[...p.querySelectorAll('.pkg input')].filter(i=>!i.checked).map(i=>i.dataset.g)};if(p.dataset.id==='own')o.own=v;else o.src[p.dataset.id]=v;});
const r=await api(o);if(r.error){alert(r.error);return;}box.remove();load();};}
async function setDev(b){
const j=await api({act:'devlist',slug:b.dataset.s});if(j.error){alert(j.error);return;}
let o=document.getElementById('devbox');if(o)o.remove();
o=document.createElement('div');o.id='devbox';o.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;background:#000d;z-index:9;overflow:auto;padding:20px';
const rows=j.devs.map(d=>'<div class="box"><b>'+esc(d.ua||'устройство')+'</b><br>'+esc(d.place||'место неизвестно')+' · последний вход: '+t(d.last)+'<br><button class="red" data-id="'+esc(d.id)+'">Убрать это устройство</button></div>').join('')||'<div class="box">Устройств по коду пока нет.</div>';
o.innerHTML='<div style="max-width:760px;margin:auto"><h1>'+esc(b.dataset.n||'')+': устройства '+j.devs.length+' из '+j.max+'</h1>'+rows+'<button class="gray" id="devmax">Изменить, сколько устройств можно</button><button class="gray" id="devclose">Закрыть</button></div>';
document.body.appendChild(o);
document.getElementById('devclose').onclick=()=>{o.remove();load();};
document.getElementById('devmax').onclick=async()=>{const m=prompt('Сколько устройств могут войти по коду этого клиента? (сейчас '+j.max+')',j.max);if(m===null)return;const r=await api({act:'setdev',slug:b.dataset.s,max:m.trim()});if(r.error){alert(r.error);return;}o.remove();load();};
o.querySelectorAll('button[data-id]').forEach(x=>x.onclick=async()=>{if(!confirm('Убрать это устройство? Освободится одно место.'))return;const r=await api({act:'setdev',slug:b.dataset.s,del:x.dataset.id});if(r.error){alert(r.error);return;}o.remove();setDev(b);});
}
async function setDays(b){const d=prompt('На сколько дней дать доступ? (пусто — без срока)','30');if(d===null)return;await api({act:'setdays',slug:b.dataset.s,days:d.trim()});load();}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function load(){const j=await api({act:'list'});if(j.error){document.getElementById('main').style.display='none';document.getElementById('login').style.display='';return;}show(j);}
function show(j){document.getElementById('login').style.display='none';document.getElementById('main').style.display='';
const L=j.links;document.getElementById('list').innerHTML=L.length?L.map(x=>'<div class="box'+(x.off?' off':'')+'"><b>'+esc(x.name)+'</b>'+(x.off?' — <span class="err">отключена</span>':'')+
'<div class="link">'+x.link+'</div>'+'Получает: '+[x.own?'мой плейлист':''].concat((x.src||[])).filter(Boolean).join(' + ')+'<br>'+(x.code?'Вход по коду: логин <b>'+x.code.l+'</b>, пароль <b>'+x.code.p+'</b> (входили по коду: '+x.codeIn+')<br>':'')+(x.exp?'<span class="'+(x.exp<Date.now()?'err':'warn')+'">Срок до '+new Date(x.exp).toLocaleDateString('ru-RU')+(x.exp<Date.now()?' — вышел':'')+'</span><br>':'')+'Открывали: '+x.n+' раз. Последний раз: '+t(x.last)+'<br>Разных интернет-адресов: '+x.addrs+(x.addrsDay>2?' <span class="warn">(за сутки '+x.addrsDay+' — возможно, ссылку передали)</span>':'')+
(x.places.length?'<br>Откуда: '+esc(x.places.join('; ')):'')+'<br><button data-l="'+x.link+'" onclick="copy(this.dataset.l,this)">Скопировать</button>'+
'<button class="'+(x.off?'green':'gray')+'" data-s="'+x.slug+'" onclick="act(\\'toggle\\',this)">'+(x.off?'Включить':'Отключить')+'</button>'+
(x.code?'':'<button data-s="'+x.slug+'" onclick="act(\\'makecode\\',this)">Создать код входа</button>')+'<button class="gray" data-s="'+x.slug+'" onclick="setDays(this)">Срок</button>'+(x.code?'<button class="gray" data-s="'+x.slug+'" data-m="'+x.maxDev+'" data-k="'+x.devN+'" data-n="'+esc(x.name)+'" onclick="setDev(this)">Устройства: '+x.devN+' из '+x.maxDev+'</button>':'')+'<button class="gray" data-s="'+x.slug+'" data-n="'+esc(x.name)+'" onclick="setHide(this)">Зайти в клиента</button>'+'<button class="red" data-s="'+x.slug+'" data-n="'+esc(x.name)+'" onclick="act(\\'delete\\',this)">Удалить</button></div>').join(''):'<div class="box">Ссылок пока нет.</div>';}
if(P)load();
</script></body></html>`;
// ===== Список каналов (3.12): Марк сам двигает, переименовывает и удаляет каналы =====
// Страница читает admin_view.json (итог последней сборки с ключами каналов) и пишет admin_order.json в tv-lists
// ключом GH_WRITE, затем запускает сборку плейлиста. Сборка применяет порядок (tools/apply_admin.py).
function b64enc(str) {
  const bytes = new TextEncoder().encode(str); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function b64dec(b) {
  const bin = atob(String(b || '').replace(/\s/g, '')); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
async function ghApi(env, method, path, body) {
  const tok = env.GH_WRITE || env.GH_TOKEN;
  const r = await fetch('https://api.github.com/repos/' + GH_REPO + path, {
    method, headers: { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'User-Agent': 'lupo-admin', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch (e) { }
  return { status: r.status, j, txt };
}
async function lastRun(env) {
  const r = await ghApi(env, 'GET', '/actions/workflows/playlists.yml/runs?per_page=1');
  const x = r.j && r.j.workflow_runs && r.j.workflow_runs[0];
  return x ? { status: x.status, conclusion: x.conclusion, created: x.created_at, updated: x.updated_at } : null;
}
async function chanApi(q, env) {
  if (q.act === 'chan_get') {
    const rawGet = async (path) => {
      const r = await fetch('https://api.github.com/repos/' + GH_REPO + '/contents/' + path + '?ref=main', {
        headers: { 'Authorization': 'Bearer ' + (env.GH_WRITE || env.GH_TOKEN), 'Accept': 'application/vnd.github.raw', 'User-Agent': 'lupo-admin', 'Cache-Control': 'no-cache' }
      });
      return r.status === 200 ? r.json() : null;
    };
    const viewObj = await rawGet('admin_view.json');
    if (!viewObj) return Response.json({ error: 'Список каналов ещё не готов: нужна одна сборка плейлиста.' });
    const order = await rawGet('admin_order.json');
    // ver — «версия» сохранённого списка: страница присылает её при сохранении, чтобы не затереть чужое сохранение
    const meta = await ghApi(env, 'GET', '/contents/admin_order.json?ref=main');
    const ver = meta.status === 200 ? meta.j.sha : '';
    return Response.json({ ok: true, view: viewObj, order, ver, run: await lastRun(env), canSave: !!env.GH_WRITE });
  }
  if (q.act === 'chan_status') return Response.json({ ok: true, run: await lastRun(env) });
  // Плейлист по ссылке для «Добавить плейлист»: сервер скачивает текст (у браузера страницы чужие сайты закрыты)
  if (q.act === 'chan_fetch') {
    const xb = xtBuild(q.xs, q.xu, q.xp);
    if (xb && xb.error) return Response.json({ error: xb.error });
    const url = xb ? xb.url : String(q.url || '').trim();
    if (!/^https?:\/\/\S+$/.test(url)) return Response.json({ error: 'Ссылка должна начинаться с http:// или https://' });
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36' }, redirect: 'follow' });
      if (!r.ok) return Response.json({ error: 'Сервер плейлиста ответил кодом ' + r.status });
      const text = await r.text();
      if (text.length > 15000000) return Response.json({ error: 'Плейлист слишком большой' });
      return Response.json({ ok: true, text });
    } catch (e) { return Response.json({ error: 'Не удалось скачать плейлист: ' + String(e).slice(0, 80) }); }
  }
  // Свой логотип: картинка (уже уменьшенная страницей) кладётся в tv-lists/logos/m/ и сразу доступна плейлисту
  if (q.act === 'chan_logo') {
    if (!env.GH_WRITE) return Response.json({ error: 'Нет ключа для записи (GH_WRITE)' });
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[q.type];
    const data = String(q.data || '');
    if (!ext || !data || data.length > 1400000) return Response.json({ error: 'Картинка не подходит (нужен PNG или JPG до 1 МБ)' });
    const name = 'logos/m/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6) + '.' + ext;
    const put = await ghApi(env, 'PUT', '/contents/' + name, { message: 'Логотип со страницы Марка', content: data, branch: 'main' });
    if (put.status !== 201 && put.status !== 200) return Response.json({ error: 'Не удалось загрузить (код ' + put.status + ')' });
    return Response.json({ ok: true, url: GH_RAW + name });
  }
  if (q.act === 'chan_save') {
    if (!env.GH_WRITE) return Response.json({ error: 'Нет ключа для записи (GH_WRITE)' });
    const ord = q.order;
    if (!ord || typeof ord !== 'object' || typeof ord.folders !== 'object' || !Array.isArray(ord.deleted)) return Response.json({ error: 'Неверные данные' });
    const clean = { saved: new Date().toISOString(), folders: {}, deleted: ord.deleted.filter(k => typeof k === 'string').slice(0, 5000) };
    let n = 0;
    for (const [f, lst] of Object.entries(ord.folders)) {
      if (!Array.isArray(lst)) continue;
      clean.folders[String(f).slice(0, 80)] = lst.filter(e => e && typeof e.k === 'string').map(e => { const o = { k: e.k.slice(0, 300), n: String(e.n || '').replace(/[\r\n"]/g, ' ').trim().slice(0, 120) }; if (typeof e.l === 'string' && /^https:\/\/[^\s"]+$/.test(e.l)) o.l = e.l.slice(0, 400); return o; });
      n += lst.length;
    }
    if (n > 12000) return Response.json({ error: 'Слишком много каналов' });
    // Порядок папок, который Марк выставил на странице
    if (Array.isArray(ord.folder_order)) clean.folder_order = ord.folder_order.filter(f => typeof f === 'string').map(f => f.slice(0, 80)).slice(0, 300);
    // Каналы, добавленные Марком на странице
    clean.added = (Array.isArray(ord.added) ? ord.added : []).slice(0, 6000).filter(x => x && /^[a-z0-9]{1,24}$/.test(String(x.id || '')) &&
      /^(https?|ok|vk):\/\/[^\s|"]+(\|[^\r\n"]*)?$/.test(String(x.u || '')) && String(x.n || '').trim() && String(x.f || '').trim()).map(x => {
      const o = { id: String(x.id), n: String(x.n).replace(/[\r\n"]/g, ' ').trim().slice(0, 120), u: String(x.u).slice(0, 1000), f: String(x.f).replace(/[\r\n"]/g, ' ').trim().slice(0, 80) };
      if (typeof x.l === 'string' && /^https:\/\/[^\s"]+$/.test(x.l)) o.l = x.l.slice(0, 400);
      return o;
    });
    const text = JSON.stringify(clean, null, 1) + '\n';
    const cur = await ghApi(env, 'GET', '/contents/admin_order.json?ref=main');
    // Защита: если список сохранили в другом месте (телефон, другая вкладка, Claude) после открытия этой страницы — не сохраняем
    const curVer = cur.status === 200 ? cur.j.sha : '';
    if (String(q.base || '') !== curVer) return Response.json({ stale: true, error: 'Список уже изменили в другом месте (на другом устройстве, в другой вкладке или Claude). Чтобы ничего не затереть, это сохранение не выполнено. Нажмите «Загрузить свежий список» и повторите свои изменения.' });
    const put = await ghApi(env, 'PUT', '/contents/admin_order.json', {
      message: 'Порядок каналов со страницы Марка', content: b64enc(text), branch: 'main', ...(cur.status === 200 ? { sha: cur.j.sha } : {})
    });
    if (put.status !== 200 && put.status !== 201) return Response.json({ error: 'Не удалось сохранить (код ' + put.status + ')' });
    const d = await ghApi(env, 'POST', '/actions/workflows/playlists.yml/dispatches', { ref: 'main' });
    PL_CACHE.t = 0;
    const newVer = put.j && put.j.content ? put.j.content.sha : '';
    if (d.status !== 204) return Response.json({ ok: true, ver: newVer, warn: 'Сохранено, но сборка не запустилась (код ' + d.status + '). Она пройдёт ночью сама.' });
    return Response.json({ ok: true, ver: newVer });
  }
  return Response.json({ error: 'Неизвестное действие' });
}
const ADDED_HTML = String.raw`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lupo — добавленные плейлисты</title><style>
body{font-family:Arial,sans-serif;font-size:22px;background:#111;color:#eee;margin:0;padding:20px;line-height:1.4}
h1{font-size:30px;margin:0 0 16px}input[type=text],input[type=password]{font-size:24px;padding:12px;border-radius:10px;border:2px solid #555;background:#222;color:#fff;width:min(420px,90%)}
button{font-size:20px;padding:10px 18px;border-radius:10px;border:0;background:#2f6fec;color:#fff;cursor:pointer;margin:6px 6px 6px 0}
button.gray{background:#555}button.red{background:#b33}button.green{background:#2a8a3e}
.box{background:#1c1c1c;border-radius:14px;padding:16px;margin:14px 0}.err{color:#f77}.ok{color:#7f7}
details{background:#1c1c1c;border-radius:12px;margin:10px 0;padding:8px 14px}summary{cursor:pointer;font-size:24px;padding:6px 0}
.row{display:flex;align-items:center;gap:12px;padding:6px 0;border-top:1px solid #2a2a2a}.row img{width:64px;height:40px;object-fit:contain;background:#333;border-radius:6px}
.row .nm{word-break:break-word}.row .dl{margin-left:4px}.row.gone .nm{text-decoration:line-through;opacity:.5}.row.gone img{opacity:.4}
.row input{width:26px;height:26px}.dl{color:#8cf;font-size:18px;cursor:pointer;text-decoration:underline}
#bar{position:sticky;top:0;background:#111;padding:8px 0;z-index:5}</style></head><body>
<a href="/admin" style="color:#8cf;font-size:22px">← Меню</a><h1>Добавленные плейлисты</h1>
<div id="login" class="box">Пароль:<br><input id="pass" type="password" autocomplete="current-password"> <button onclick="login()">Войти</button><div id="lerr" class="err"></div></div>
<div id="main" style="display:none"><div id="lists"></div><div id="view"></div></div>
<script>
let P=localStorage.getItem('lupoPass')||'',H='',CH=[],GONE=new Set();
async function api(o){o.pass=P;const r=await fetch('/admin/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)});return r.json();}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
async function login(){P=document.getElementById('pass').value.trim();const j=await api({act:'ad_list'});if(j.error){document.getElementById('lerr').textContent=j.error;return;}localStorage.setItem('lupoPass',P);show(j);}
function show(j){document.getElementById('login').style.display='none';document.getElementById('main').style.display='block';
document.getElementById('lists').innerHTML=j.lists.length?j.lists.map(x=>'<div class="box"><b>'+esc(x.name)+'</b> — каналов: '+x.n+(x.removed?', убрано вами: '+x.removed:'')+'<br>У клиентов: '+esc(x.clients.join(', '))+'<br><button data-h="'+x.h+'">Открыть список каналов</button></div>').join(''):'<div class="box">Купленных плейлистов у клиентов пока нет.</div>';
document.querySelectorAll('#lists button[data-h]').forEach(b=>b.onclick=()=>openList(b.dataset.h));}
async function openList(h){const v=document.getElementById('view');v.innerHTML='Загружаю…';const j=await api({act:'ad_get',h});if(j.error){v.innerHTML='<div class="err">'+esc(j.error)+'</div>';return;}
H=h;CH=j.chans;GONE=new Set(j.rm);draw(j.name);}
function draw(name,q){const v=document.getElementById('view');q=(q||'').toLowerCase();const groups={};CH.forEach((c,i)=>{if(q&&c.n.toLowerCase().indexOf(q)<0)return;(groups[c.g]=groups[c.g]||[]).push(i);});
let html='<div id="bar" class="box"><b>'+esc(name)+'</b> — каналов: '+CH.length+', отмечено «убрать»: <span id="cnt">'+GONE.size+'</span><br><input type="text" id="q" placeholder="Поиск по всем папкам" value="'+esc(q)+'"> <button id="sv" class="green">Сохранить — убрать у всех клиентов</button><span id="msg"></span></div>';
for(const g of Object.keys(groups)){html+='<details'+(q?' open':'')+'><summary>'+esc(g)+' ('+groups[g].length+')</summary><button class="gray" data-all="'+esc(g)+'">Отметить все в папке</button><button class="gray" data-none="'+esc(g)+'">Снять отметки в папке</button>';
groups[g].forEach(i=>{const c=CH[i];html+='<div class="row'+(GONE.has(c.k)?' gone':'')+'" data-i="'+i+'"><input type="checkbox" '+(GONE.has(c.k)?'checked':'')+'><img loading="lazy" referrerpolicy="no-referrer" src="'+esc(c.l)+'" alt=""><span class="nm">'+esc(c.n)+'</span>'+(c.l?'<span class="dl" data-l="'+esc(c.l)+'" data-n="'+esc(c.n)+'">скачать логотип</span>':'')+'</div>';});html+='</details>';}
v.innerHTML=html;
v.querySelectorAll('.row input').forEach(cb=>cb.onchange=()=>{const r=cb.parentNode,c=CH[r.dataset.i];if(cb.checked){GONE.add(c.k);r.classList.add('gone');}else{GONE.delete(c.k);r.classList.remove('gone');}document.getElementById('cnt').textContent=GONE.size;});
v.querySelectorAll('[data-all]').forEach(b=>b.onclick=()=>{CH.forEach(c=>{if(c.g===b.dataset.all)GONE.add(c.k);});draw(name,document.getElementById('q').value);});
v.querySelectorAll('[data-none]').forEach(b=>b.onclick=()=>{CH.forEach(c=>{if(c.g===b.dataset.none)GONE.delete(c.k);});draw(name,document.getElementById('q').value);});
v.querySelectorAll('.dl').forEach(b=>b.onclick=()=>dl(b.dataset.l,b.dataset.n));
document.getElementById('q').onchange=e=>draw(name,e.target.value);
document.getElementById('sv').onclick=async()=>{const m=document.getElementById('msg');if(!confirm('Убрать отмеченные каналы ('+GONE.size+') из этого плейлиста у всех клиентов?'))return;m.textContent=' Сохраняю…';const r=await api({act:'ad_set',h:H,rm:[...GONE]});m.innerHTML=r.error?' <span class="err">'+esc(r.error)+'</span>':' <span class="ok">Сохранено. Убрано каналов: '+r.removed+'. У клиентов исчезнут при следующем обновлении плейлиста.</span>';};}
async function dl(u,n){try{const r=await fetch(u);const b=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=(n||'logo').replace(/[^\wЀ-ӿ.-]+/g,'_')+'.png';document.body.appendChild(a);a.click();a.remove();}catch(e){window.open(u,'_blank');}}
if(P)api({act:'ad_list'}).then(j=>{if(!j.error)show(j);});
</script></body></html>`;
const MENU_HTML = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lupo — управление</title><style>
body{font-family:Arial,sans-serif;font-size:24px;background:#111;color:#eee;margin:0;padding:30px;line-height:1.4}
h1{font-size:34px;margin:0 0 24px}a.big{display:block;max-width:560px;font-size:30px;padding:26px 30px;margin:0 0 20px;border-radius:16px;background:#2f6fec;color:#fff;text-decoration:none}
a.big small{display:block;font-size:20px;opacity:.85;margin-top:6px}</style></head><body>
<h1>Lupo Player — управление</h1>
<a class="big" href="/admin/channels">Список каналов<small>Двигать, переименовывать и удалять каналы, переносить их между папками</small></a>
<a class="big" href="/admin/links">Плейлисты<small>Личные ссылки для людей: создать, отключить, кто сколько открывал</small></a>
<a class="big" href="/admin/added">Добавленные плейлисты<small>Плейлисты поставщиков: посмотреть каналы и логотипы, убрать ненужные</small></a>
</body></html>`;
const CHANNELS_HTML = String.raw`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lupo — список каналов</title><style>
body{font-family:Arial,sans-serif;font-size:22px;background:#111;color:#eee;margin:0;line-height:1.35}
a{color:#8cf}
#top{position:sticky;top:0;z-index:5;background:#181818;border-bottom:2px solid #333;padding:12px 20px}
#top h1{font-size:28px;margin:4px 0 8px;display:inline-block;margin-right:20px}
button{font-size:21px;padding:10px 16px;border-radius:10px;border:0;background:#2f6fec;color:#fff;cursor:pointer;margin:4px 6px 4px 0}
button:disabled{opacity:.4;cursor:default}
button.gray{background:#4a4a4a}button.red{background:#b33}button.green{background:#2a8a3e}button.small{font-size:19px;padding:8px 12px}
#status{font-size:20px;margin-top:6px}.warn{color:#ffb347}.ok{color:#7f7}.err{color:#f77}
#wrap{padding:14px 20px}
#folders button{background:#2a2a2a;border:2px solid #444;margin:4px 8px 4px 0}
#folders button.sel{background:#2f6fec;border-color:#8cf}
#search{font-size:22px;padding:10px;border-radius:10px;border:2px solid #8cf;background:#222;color:#fff;width:min(420px,90%);margin:8px 0}
.row{display:flex;align-items:center;gap:12px;width:fit-content;max-width:100%;background:#1c1c1c;border:2px solid #2a2a2a;border-radius:12px;padding:8px 10px;margin:6px 0}
.row:hover{background:#1d3352;border-color:#8cf;box-shadow:0 0 0 2px #8cf inset}.row.drag{opacity:.4}.row.over{border-color:#8cf}.row.changed{border-color:#7a6a20}.row.hit{border-color:#2a8a3e}
.row.picked,.row.picked:hover{background:#1f4fb8;border-color:#9cf}.row .name{cursor:pointer}
.num{min-width:52px;text-align:right;font-size:26px;font-weight:bold;color:#8cf}
.logo{width:72px;height:44px;object-fit:contain;background:#000;border-radius:6px;flex:none}
.name{flex:0 0 380px;max-width:380px;font-size:24px;word-break:break-word}.name small{display:block;color:#aaa;font-size:17px}
.grip{cursor:grab;font-size:30px;color:#777;padding:0 6px;user-select:none}
.btns{display:flex;flex-wrap:wrap;justify-content:flex-start}
#modal{position:fixed;inset:0;background:rgba(0,0,0,.7);display:none;align-items:center;justify-content:center;z-index:10}
#modal .box{background:#1c1c1c;border-radius:16px;padding:22px;max-width:640px;width:92%;max-height:85vh;overflow:auto}
.forow{display:flex;align-items:center;gap:8px;background:#262626;border-radius:10px;padding:6px 10px;margin:6px 0}.forow span{flex:1;font-size:22px}.forow button{margin:0;min-width:52px}
#modal input{font-size:24px;padding:10px;border-radius:10px;border:2px solid #555;background:#222;color:#fff;width:90%;margin:10px 0}
#login{padding:30px}#login input{font-size:24px;padding:12px;border-radius:10px;border:2px solid #555;background:#222;color:#fff}
h2{font-size:24px;margin:20px 0 6px;color:#aaa}
/* Телефон: компактная шапка, строка канала — название сверху, кнопки под ним во всю ширину */
@media (max-width:700px){
body{font-size:18px}
#top{padding:8px 10px}
#top h1{font-size:21px;margin:2px 8px 4px 0}
#top button{font-size:15px;padding:7px 9px;margin:3px 4px 3px 0}
#status{font-size:15px}
#wrap{padding:8px 8px}
#folders button{font-size:16px;padding:7px 9px;margin:3px 4px 3px 0}
#search{font-size:18px;width:100%;box-sizing:border-box}
#selbar button{font-size:15px;padding:7px 9px}
.row{width:100%;box-sizing:border-box;flex-wrap:wrap;gap:8px;padding:8px}
.num{min-width:30px;font-size:20px}
.logo{width:56px;height:36px}
.name{flex:1 1 0;max-width:none;font-size:19px;min-width:0}
.grip{display:none}
.btns{flex-basis:100%;justify-content:flex-start;gap:4px}
.btns button{font-size:15px;padding:7px 9px;margin:0}
}
</style></head><body>
<div id="login" style="display:none"><a href="/admin">← Меню</a><h1>Список каналов</h1>Пароль:<br><input id="pass" type="password"> <button onclick="login()">Войти</button><div id="lerr" class="err"></div></div>
<div id="app" style="display:none">
<div id="top"><a href="/admin">← Меню</a> &nbsp; <h1>Список каналов</h1>
<button id="save" class="green" onclick="save()" disabled>Сохранить и обновить плейлист</button>
<button id="undo" class="gray" onclick="undoAll()" disabled>Отменить изменения</button>
<button onclick="addDlg()">＋ Добавить канал</button>
<button onclick="plDlg()">＋ Добавить плейлист</button>
<button onclick="foDlg()">⇅ Порядок папок</button>
<button onclick="newFolder()">＋ Создать папку</button>
<div id="status"></div>
<div id="selbar" style="margin:8px 0 0"><button class="gray small" onclick="selAll()">Отметить все в папке</button> <button class="gray small" onclick="selNone()">Снять отметки</button> <button class="small" id="selmv" onclick="mvSel()" disabled>Перенести отмеченные в папку</button> <button class="red small" id="seldel" onclick="delSel()" disabled>Удалить отмеченные</button></div></div>
<div id="wrap">
<input id="search" type="search" placeholder="🔍 Поиск канала во всех папках" oninput="draw()">
<div id="folders"></div>

<div id="list"></div>
<h2 id="delh"></h2><div id="dels"></div>
</div></div>
<div id="modal"><div class="box" id="mbox"></div></div>
<script>
var P = localStorage.getItem('lupoPass') || '';
var SEL = {}, ADD0 = {}, VIEW = null, ORDER = null, F = [], DEL = [], cur = 0, dirty = false, dragFrom = -1, polling = null, canSave = false, VER = '';
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function logoUrl(l) { return (l || '').replace('https://raw.githubusercontent.com/Marik4elove4ek/tv-lists/main/', '/f/'); }
async function api(o) { o.pass = P; var r = await fetch('/admin/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(o) }); return r.json(); }
async function login() {
  P = $('pass').value.trim(); var j = await api({ act: 'chan_status' });
  if (j.error) { $('lerr').textContent = j.error; return; }
  localStorage.setItem('lupoPass', P); load();
}
async function load() {
  $('status').innerHTML = 'Загружаю список…';
  var j = await api({ act: 'chan_get' });
  if (j.error === 'Неверный пароль') { $('app').style.display = 'none'; $('login').style.display = ''; return; }
  $('login').style.display = 'none'; $('app').style.display = '';
  if (j.error) { $('status').innerHTML = '<span class="err">' + esc(j.error) + '</span>'; return; }
  VIEW = j.view; ORDER = j.order; canSave = j.canSave; VER = j.ver || '';
  var keep = F[cur] ? F[cur].f : null;
  var CL = {}; if (ORDER && ORDER.folders) Object.keys(ORDER.folders).forEach(function (f) { ORDER.folders[f].forEach(function (e) { if (e.l) CL[e.k] = e.l; }); });
  F = VIEW.folders.map(function (x) { return { f: x.f, ch: x.ch.map(function (c) { return { k: c.k, n: c.n, l: c.l, l0: c.l, lc: CL[c.k] || '', n0: c.n, f0: x.f }; }) }; });
  ADD0 = {}; ((ORDER && ORDER.added) || []).forEach(function (a) { ADD0[a.id] = a; });
  F.forEach(function (x) { x.ch.forEach(function (c) { if (c.k.indexOf('add|') === 0) { var a = ADD0[c.k.slice(4)]; c.added = true; if (a) { c.url = a.u; c.lc = a.l || c.lc; } } }); });
  DEL = ((ORDER && ORDER.deleted) || []).map(function (k) { var p = k.split('|'); return { k: k, n: p[1] || k, l: '', f0: p[0] }; });
  cur = Math.max(0, F.findIndex(function (x) { return x.f === keep; }));
  setDirty(false); showRun(j.run); draw();
}
function setDirty(d) { dirty = d; $('save').disabled = !d || !canSave; $('undo').disabled = !d; }
window.onbeforeunload = function () { return dirty ? 'Есть несохранённые изменения' : undefined; };
function undoAll() { if (confirm('Отменить все несохранённые изменения?')) { dirty = false; load(); } }
function draw() {
  $('folders').innerHTML = F.map(function (x, i) { return '<button class="' + (i === cur ? 'sel' : '') + '" onclick="cur=' + i + ';SEL={};$(\'search\').value=\'\';draw();window.scrollTo(0,0)">' + esc(x.f) + ' (' + x.ch.length + ')</button>'; }).join('');
  var q = $('search').value.trim().toLowerCase(), html = '';
  if (q) {
    F.forEach(function (x, fi) { x.ch.forEach(function (c, i) { if (c.n.toLowerCase().indexOf(q) >= 0) html += row(fi, i, true); }); });
    $('list').innerHTML = html || '<p>Ничего не найдено.</p>';
  } else {
    F[cur].ch.forEach(function (c, i) { html += row(cur, i, false); });
    $('list').innerHTML = html || '<p>В этой папке нет каналов.</p>';
  }
  selCount();
  var dels = DEL.filter(function (d) { return q ? d.n.toLowerCase().indexOf(q) >= 0 : d.f0 === F[cur].f; });
  $('delh').textContent = dels.length ? 'Удалённые каналы' + (q ? '' : ' этой папки') + ' (' + dels.length + ')' : '';
  $('dels').innerHTML = dels.map(function (d) { return '<div class="row"><div class="name">' + esc(d.n) + '<small>папка: ' + esc(d.f0) + '</small></div><button class="green small" data-k="' + esc(d.k) + '" onclick="restore(this.dataset.k)">Вернуть</button></div>'; }).join('');
}
function row(fi, i, search) {
  var c = F[fi].ch[i], ch = c.n !== c.n0 || c.f0 !== F[fi].f || c.l !== c.l0;
  return '<div class="row' + (ch ? ' changed' : '') + (SEL[c.k] ? ' picked' : '') + '" draggable="' + (!search) + '" data-i="' + i + '" ondragstart="ds(event)" ondragover="dov(event)" ondragleave="dl(event)" ondrop="dp(event)" ondragend="de(event)">' +
    '<input type="checkbox" class="selbox" title="Отметить" style="width:30px;height:30px;flex:none;cursor:pointer" data-k="' + esc(c.k) + '"' + (SEL[c.k] ? ' checked' : '') + ' onchange="selTog(this)">' +
    (search ? '' : '<span class="grip" title="Тянуть мышкой">⠿</span>') +
    '<span class="num">' + (i + 1) + '</span>' +
    '<span title="Сменить логотип" style="cursor:pointer" onclick="logoDlg(' + fi + ',' + i + ')">' + (c.l ? '<img class="logo" loading="lazy" src="' + esc(logoUrl(c.l)) + '" onerror="this.style.visibility=\'hidden\'">' : '<span class="logo" style="display:inline-block;color:#777;font-size:14px;text-align:center;line-height:44px">нет</span>') + '</span>' +
    '<div class="name" onclick="nameTog(this)">' + esc(c.n) + (c.added ? '<small>добавлен вами</small>' : '') + (c.n !== c.n0 ? '<small>было: ' + esc(c.n0) + '</small>' : '') + (search || c.f0 !== F[fi].f ? '<small>папка: ' + esc(F[fi].f) + (c.f0 !== F[fi].f ? ' (была: ' + esc(c.f0) + ')' : '') + '</small>' : '') + '</div>' +
    '<div class="btns">' +
    '<button class="gray small" onclick="mv(' + fi + ',' + i + ',-1)" title="Выше">▲</button>' +
    '<button class="gray small" onclick="mv(' + fi + ',' + i + ',1)" title="Ниже">▼</button>' +
    '<button class="small" onclick="toPlace(' + fi + ',' + i + ')">На место №</button>' +
    '<button class="small" onclick="toFolder(' + fi + ',' + i + ')">В папку</button>' +
    '<button class="small" onclick="ren(' + fi + ',' + i + ')">Переименовать</button>' +
    '<button class="small" onclick="logoDlg(' + fi + ',' + i + ')">Логотип</button>' +
    '<button class="red small" onclick="del(' + fi + ',' + i + ')">Удалить</button></div></div>';
}
function changed() { setDirty(true); draw(); }
// Новая папка: ставится перед «♥18+» (если она последняя), иначе в конец
function newFolder() {
  var n = prompt('Название новой папки:', ''); if (n === null) return;
  n = n.replace(/["\r\n|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80); if (!n) return;
  if (F.some(function (x) { return x.f.toLowerCase() === n.toLowerCase(); })) { alert('Папка «' + n + '» уже есть.'); return; }
  var at = F.length && F[F.length - 1].f === '♥18+' ? F.length - 1 : F.length;
  F.splice(at, 0, { f: n, ch: [] }); cur = at; $('search').value = ''; changed();
  $('status').innerHTML = '<span class="ok">Папка «' + esc(n) + '» создана. Перенесите в неё каналы кнопкой «В папку» и нажмите «Сохранить». Пустая папка в плеере не видна.</span>';
}
// Порядок папок: ▲▼ двигают папку, в плеере папки идут в этом порядке
function foDlg() {
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">Порядок папок</h2><p style="font-size:18px;color:#aaa;margin:0 0 8px">▲ — выше, ▼ — ниже. Потом нажмите «Сохранить и обновить плейлист».</p>' +
    F.map(function (x, k) { return '<div class="forow"><b style="min-width:34px;color:#8cf">' + (k + 1) + '</b><span>' + esc(x.f) + '</span><button class="small" onclick="foMv(' + k + ',-1)"' + (k ? '' : ' disabled') + '>▲</button><button class="small" onclick="foMv(' + k + ',1)"' + (k < F.length - 1 ? '' : ' disabled') + '>▼</button></div>'; }).join('') +
    '<br><button class="green" onclick="closeM()">Готово</button>';
  $('modal').style.display = 'flex';
}
function foMv(k, d) {
  var j = k + d; if (j < 0 || j >= F.length) return;
  var curF = F[cur], x = F.splice(k, 1)[0]; F.splice(j, 0, x); cur = F.indexOf(curF);
  changed(); var y = $('mbox').scrollTop; foDlg(); $('mbox').scrollTop = y;
}
function mv(fi, i, d) { var a = F[fi].ch, j = i + d; if (j < 0 || j >= a.length) return; var x = a.splice(i, 1)[0]; a.splice(j, 0, x); changed(); }
function toPlace(fi, i) {
  var a = F[fi].ch, v = prompt('«' + a[i].n + '» — на какое место поставить? (1–' + a.length + ')', String(i + 1));
  if (v === null) return; var n = parseInt(v, 10); if (!(n >= 1)) return; n = Math.min(n, a.length);
  var x = a.splice(i, 1)[0]; a.splice(n - 1, 0, x); changed();
}
function toFolder(fi, i) {
  var c = F[fi].ch[i];
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">«' + esc(c.n) + '» — в какую папку?</h2>' + F.map(function (x, k) { return k === fi ? '' : '<button style="display:block;width:100%;text-align:left" onclick="doFolder(' + fi + ',' + i + ',' + k + ')">' + esc(x.f) + '</button>'; }).join('') + '<br><button class="gray" onclick="closeM()">Отмена</button>';
  $('modal').style.display = 'flex';
}
function doFolder(fi, i, k) {
  var x = F[fi].ch.splice(i, 1)[0]; F[k].ch.push(x); closeM(); changed();
  $('status').innerHTML = '<span class="ok">«' + esc(x.n) + '» перенесён в «' + esc(F[k].f) + '» — в конец папки (место ' + F[k].ch.length + ').</span>';
}
function closeM() { $('modal').style.display = 'none'; }
function ren(fi, i) {
  var c = F[fi].ch[i], v = prompt('Новое название канала:', c.n);
  if (v === null) return; v = v.replace(/[\r\n"]/g, ' ').trim(); if (!v) return; c.n = v; changed();
}
function del(fi, i) {
  var c = F[fi].ch[i]; if (!confirm('Удалить «' + c.n + '» из плейлиста? Его можно будет вернуть внизу страницы.')) return;
  F[fi].ch.splice(i, 1); DEL.push({ k: c.k, n: c.n0, l: c.l, f0: c.f0, back: c }); changed();
}
function restore(k) {
  var j = DEL.findIndex(function (d) { return d.k === k; }); if (j < 0) return; var d = DEL.splice(j, 1)[0];
  var fi = Math.max(0, F.findIndex(function (x) { return x.f === d.f0; }));
  F[fi].ch.push(d.back || { k: d.k, n: d.n, l: d.l, n0: d.n, f0: d.f0 }); changed();
}
// «Добавить канал»: название, ссылка, папка, логотип (необязательно). Канал встаёт в конец выбранной папки.
function addDlg() {
  LG = { add: true, data: null };
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">Новый канал</h2>' +
    'Название канала:<br><input id="adname" placeholder="Например, HOT Drama">' +
    '<br>Ссылка на канал:<br><input id="adurl" placeholder="http://… или https://…">' +
    '<br>Папка:<br><select id="adfold" style="font-size:22px;padding:8px;border-radius:10px;background:#222;color:#fff;border:2px solid #555;margin:10px 0">' +
    F.map(function (x, k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(x.f) + '</option>'; }).join('') + '</select>' +
    '<br>Логотип (можно не ставить):<br><img id="lgprev" style="max-height:80px;max-width:200px;background:#000;border-radius:8px;margin:6px 0"> ' +
    '<input type="file" id="lgfile" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="lgPick(this)">' +
    '<button class="small" onclick="$(\'lgfile\').click()">Выбрать картинку</button>' +
    '<input id="lgurl" placeholder="или адрес картинки https://…" oninput="$(\'lgprev\').src=this.value">' +
    '<div id="lgmsg" style="margin:8px 0"></div>' +
    '<button class="green" id="lgok" onclick="addSave()">Добавить</button> <button class="gray" onclick="closeM()">Отмена</button>';
  $('modal').style.display = 'flex';
}
async function addSave() {
  var n = $('adname').value.replace(/[\r\n"]/g, ' ').trim(), u = $('adurl').value.trim(), k = +$('adfold').value, l = $('lgurl').value.trim();
  if (!n) { $('lgmsg').innerHTML = '<span class="err">Впишите название канала.</span>'; return; }
  if (!/^https?:\/\/[^\s|]+(\|[^\r\n]*)?$/.test(u)) { $('lgmsg').innerHTML = '<span class="err">Ссылка должна начинаться с http:// или https://</span>'; return; }
  if (LG.data) {
    $('lgok').disabled = true; $('lgmsg').innerHTML = 'Загружаю логотип…';
    var j = await api({ act: 'chan_logo', type: LG.data.type, data: LG.data.data });
    $('lgok').disabled = false;
    if (j.error) { $('lgmsg').innerHTML = '<span class="err">' + esc(j.error) + '</span>'; return; }
    l = j.url;
  } else if (l && !/^https:\/\//.test(l)) l = '';
  var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  F[k].ch.push({ k: 'add|' + id, n: n, n0: n, l: l, l0: '', lc: l, f0: F[k].f, url: u, added: true });
  closeM(); cur = k; $('search').value = ''; changed(); window.scrollTo(0, document.body.scrollHeight);
  $('status').innerHTML = '<span class="ok">«' + esc(n) + '» добавлен в конец папки «' + esc(F[k].f) + '». Нажмите «Сохранить и обновить плейлист».</span>';
}
// «Добавить плейлист»: все каналы из чужого плейлиста (ссылка или файл) — в одну папку, дальше Марк раскладывает сам
var PL = null;
function plDlg() {
  PL = null;
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">Добавить плейлист</h2>' +
    'Ссылка на плейлист:<br><input id="plurl" placeholder="http://… или https://…"> <button class="small" onclick="plFetch()">Загрузить</button>' +
    '<br>или Xtream-код: сервер <input id="plxs" placeholder="http://адрес:порт" style="width:min(260px,90%)"> логин <input id="plxu" style="width:min(160px,90%)"> пароль <input id="plxp" style="width:min(160px,90%)"> <button class="small" onclick="plFetch()">Загрузить</button>' +
    '<br>или файл с компьютера: <input type="file" id="plfile" accept=".m3u,.m3u8,.txt" style="display:none" onchange="plFile(this)"><button class="small" onclick="$(\'plfile\').click()">Выбрать файл</button>' +
    '<div id="plmsg" style="margin:10px 0"></div>' +
    '<div id="plfold" style="display:none">Куда положить каналы:<br><select id="plsel" onchange="$(\'plnew\').style.display=this.value===\'new\'?\'\':\'none\'" style="font-size:22px;padding:8px;border-radius:10px;background:#222;color:#fff;border:2px solid #555;margin:10px 0">' +
    '<option value="new">Новая папка…</option>' + F.map(function (x, k) { return '<option value="' + k + '">' + esc(x.f) + '</option>'; }).join('') + '</select>' +
    '<input id="plnew" placeholder="Название новой папки, например «Проверка»"><br>' +
    '<button class="green" id="plok" onclick="plAdd()">Добавить</button></div> <button class="gray" onclick="closeM()">Отмена</button>';
  $('modal').style.display = 'flex';
}
function plParse(text) {
  var lines = String(text || '').split(/\r?\n/), out = [], cur = null, opt = {};
  for (var i = 0; i < lines.length; i++) {
    var l = lines[i].trim();
    if (!l) continue;
    if (l.indexOf('#EXTINF') === 0) {
      var q = l.lastIndexOf('"'), c = l.indexOf(',', q >= 0 ? q : 0);
      var m = /tvg-logo="([^"]*)"/.exec(l), g = /group-title="([^"]*)"/.exec(l);
      cur = { n: c >= 0 ? l.slice(c + 1).replace(/"/g, '').trim() : '', l: m ? m[1] : '', g: g ? g[1] : '' }; opt = {};
    } else if (l.indexOf('#EXTVLCOPT:') === 0) {
      var o = l.slice(11), e = o.indexOf('=');
      if (e > 0) { var k = o.slice(0, e).trim().toLowerCase(), v = o.slice(e + 1).trim(); if (k === 'http-referrer' || k === 'http-referer') opt.Referer = v; if (k === 'http-user-agent') opt['User-Agent'] = v; }
    } else if (l.charAt(0) !== '#' && cur) {
      var u = l, extra = Object.keys(opt).map(function (k) { return k + '=' + opt[k]; }).join('&');
      if (extra && u.indexOf('|') < 0) u += '|' + extra;
      if (/^https?:\/\/[^\s|]+(\|[^\r\n]*)?$/.test(u) && cur.n) out.push({ n: cur.n, u: u, l: /^https:\/\//.test(cur.l) ? cur.l : '', g: cur.g });
      cur = null;
    }
  }
  return out;
}
function plShow(list) {
  PL = list;
  if (!list.length) { $('plmsg').innerHTML = '<span class="err">В этом плейлисте не найдено ни одного канала.</span>'; $('plfold').style.display = 'none'; return; }
  var groups = {}; list.forEach(function (x) { if (x.g) groups[x.g] = 1; });
  $('plmsg').innerHTML = '<span class="ok">Найдено каналов: ' + list.length + (Object.keys(groups).length ? ' (папок в плейлисте: ' + Object.keys(groups).length + ')' : '') + '.</span>';
  $('plfold').style.display = '';
}
async function plFetch() {
  var u = $('plurl').value.trim(); $('plmsg').innerHTML = 'Загружаю…';
  var j = await api({ act: 'chan_fetch', url: u, xs: $('plxs').value, xu: $('plxu').value, xp: $('plxp').value });
  if (j.error) { $('plmsg').innerHTML = '<span class="err">' + esc(j.error) + '</span>'; return; }
  plShow(plParse(j.text));
}
function plFile(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  var rd = new FileReader(); rd.onload = function () { plShow(plParse(rd.result)); }; rd.readAsText(f);
}
function plAdd() {
  if (!PL || !PL.length) return;
  var k = $('plsel').value, fi;
  if (k === 'new') {
    var name = $('plnew').value.replace(/[\r\n"]/g, ' ').trim();
    if (!name) { $('plmsg').innerHTML = '<span class="err">Впишите название новой папки.</span>'; return; }
    fi = F.findIndex(function (x) { return x.f === name; });
    if (fi < 0) { F.push({ f: name, ch: [] }); fi = F.length - 1; }
  } else fi = +k;
  var base = Date.now().toString(36);
  PL.forEach(function (x, i) { F[fi].ch.push({ k: 'add|' + base + i.toString(36), n: x.n, n0: x.n, l: x.l, l0: '', lc: x.l, f0: F[fi].f, url: x.u, added: true }); });
  var n = PL.length; closeM(); cur = fi; $('search').value = ''; changed(); window.scrollTo(0, 0);
  $('status').innerHTML = '<span class="ok">Добавлено каналов: ' + n + ' в папку «' + esc(F[fi].f) + '». Разложите их по папкам и нажмите «Сохранить и обновить плейлист».</span>';
}
// Свой логотип: картинка с компьютера (уменьшается до 600 точек, чтобы была чёткой и не тяжёлой) или адрес картинки
var LG = null;
function logoDlg(fi, i) {
  LG = { fi: fi, i: i }; var c = F[fi].ch[i];
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">Логотип: «' + esc(c.n) + '»</h2>' +
    '<div style="background:#000;border-radius:10px;padding:10px;text-align:center;margin-bottom:12px"><img id="lgprev" style="max-width:100%;max-height:200px" src="' + esc(logoUrl(c.l)) + '"></div>' +
    '<input type="file" id="lgfile" accept="image/png,image/jpeg,image/webp" style="display:none" onchange="lgPick(this)">' +
    '<button onclick="$(\'lgfile\').click()">Выбрать картинку с компьютера</button>' +
    '<div style="margin-top:14px">или адрес картинки из интернета:</div><input id="lgurl" placeholder="https://…" oninput="$(\'lgprev\').src=this.value">' +
    '<div id="lgmsg" style="margin:8px 0"></div>' +
    '<button class="green" id="lgok" onclick="lgSave()">Поставить этот логотип</button> <button class="gray" onclick="closeM()">Отмена</button>' +
    (c.lc ? ' <button class="red small" onclick="lgReset()">Вернуть прежний</button>' : '');
  $('modal').style.display = 'flex'; LG.data = null;
}
function lgPick(inp) {
  var f = inp.files && inp.files[0]; if (!f) return;
  var rd = new FileReader();
  rd.onload = function () {
    var img = new Image();
    img.onload = function () {
      var k = Math.min(1, 600 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
      var type = f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
      var url = cv.toDataURL(type, 0.92); LG.data = { type: type, data: url.split(',')[1] };
      $('lgprev').src = url; $('lgurl').value = ''; $('lgmsg').innerHTML = '<span class="ok">Картинка готова: ' + w + '×' + h + '. Нажмите «Поставить этот логотип».</span>';
    };
    img.onerror = function () { $('lgmsg').innerHTML = '<span class="err">Это не картинка.</span>'; };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
}
async function lgSave() {
  var c = F[LG.fi].ch[LG.i], u = $('lgurl').value.trim();
  if (LG.data) {
    $('lgok').disabled = true; $('lgmsg').innerHTML = 'Загружаю…';
    var j = await api({ act: 'chan_logo', type: LG.data.type, data: LG.data.data });
    $('lgok').disabled = false;
    if (j.error) { $('lgmsg').innerHTML = '<span class="err">' + esc(j.error) + '</span>'; return; }
    u = j.url;
  } else if (!/^https:\/\//.test(u)) { $('lgmsg').innerHTML = '<span class="err">Выберите картинку или вставьте адрес, который начинается с https://</span>'; return; }
  c.l = u; c.lc = u; closeM(); changed();
  $('status').innerHTML = '<span class="ok">Логотип «' + esc(c.n) + '» заменён. Не забудьте нажать «Сохранить и обновить плейлист».</span>';
}
function lgReset() { var c = F[LG.fi].ch[LG.i]; c.lc = ''; c.l = c.l0; closeM(); changed(); $('status').innerHTML = '<span class="warn">Прежний логотип вернётся после сохранения.</span>'; }
// Отметки: отметить несколько каналов (или все в папке) и удалить разом
function visibleKeys() {
  var q = $('search').value.trim().toLowerCase(), ks = [];
  if (q) F.forEach(function (x) { x.ch.forEach(function (c) { if (c.n.toLowerCase().indexOf(q) >= 0) ks.push(c.k); }); });
  else F[cur].ch.forEach(function (c) { ks.push(c.k); });
  return ks;
}
function selCount() { var n = Object.keys(SEL).length; $('seldel').disabled = !n; $('seldel').textContent = 'Удалить отмеченные' + (n ? ' (' + n + ')' : ''); $('selmv').disabled = !n; $('selmv').textContent = 'Перенести отмеченные в папку' + (n ? ' (' + n + ')' : ''); }
// Перенос всех отмеченных каналов (из любых папок и из поиска) в одну папку — в её конец, в прежнем порядке
function mvSel() {
  var n = Object.keys(SEL).length; if (!n) return;
  $('mbox').innerHTML = '<h2 style="color:#eee;margin-top:0">Отмечено каналов: ' + n + '. В какую папку перенести?</h2>' + F.map(function (x, k) { return '<button style="display:block;width:100%;text-align:left" onclick="doMvSel(' + k + ')">' + esc(x.f) + '</button>'; }).join('') + '<br><button class="gray" onclick="closeM()">Отмена</button>';
  $('modal').style.display = 'flex';
}
function doMvSel(k) {
  var to = F[k], moved = [];
  F.forEach(function (x) { if (x === to) return; x.ch = x.ch.filter(function (c) { if (!SEL[c.k]) return true; moved.push(c); return false; }); });
  moved.forEach(function (c) { to.ch.push(c); });
  SEL = {}; closeM(); changed();
  $('status').innerHTML = '<span class="ok">Перенесено в «' + esc(to.f) + '»: ' + moved.length + ' (в конец папки). Не забудьте нажать «Сохранить».</span>';
}
function selTog(cb) { if (cb.checked) SEL[cb.dataset.k] = 1; else delete SEL[cb.dataset.k]; cb.parentNode.classList.toggle('picked', cb.checked); selCount(); }
function nameTog(el) { var cb = el.parentNode.querySelector('.selbox'); if (!cb) return; cb.checked = !cb.checked; selTog(cb); }
function selAll() { visibleKeys().forEach(function (k) { SEL[k] = 1; }); draw(); }
function selNone() { SEL = {}; draw(); }
function delSel() {
  var n = Object.keys(SEL).length; if (!n) return;
  if (!confirm('Удалить отмеченные каналы: ' + n + '? Их можно будет вернуть внизу страницы, пока вы не сохранили.')) return;
  F.forEach(function (x) {
    x.ch = x.ch.filter(function (c) {
      if (!SEL[c.k]) return true;
      DEL.push({ k: c.k, n: c.n0, l: c.l, f0: c.f0, back: c });
      return false;
    });
  });
  SEL = {}; changed();
  $('status').innerHTML = '<span class="warn">Удалено каналов: ' + n + '. Чтобы это вступило в силу, нажмите «Сохранить и обновить плейлист».</span>';
}
// Перетаскивание мышкой внутри папки
function ds(e) { dragFrom = +e.currentTarget.dataset.i; e.currentTarget.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(dragFrom)); } catch (x) { } }
function dov(e) { e.preventDefault(); e.currentTarget.classList.add('over'); }
function dl(e) { e.currentTarget.classList.remove('over'); }
function de(e) { e.currentTarget.classList.remove('drag'); }
function dp(e) {
  e.preventDefault(); var to = +e.currentTarget.dataset.i; if (dragFrom < 0 || to === dragFrom) { draw(); return; }
  var a = F[cur].ch, x = a.splice(dragFrom, 1)[0]; a.splice(to, 0, x); dragFrom = -1; changed();
}
async function save() {
  if (!dirty) return;
  $('save').disabled = true; $('status').innerHTML = 'Сохраняю…';
  var order = { folder_order: F.map(function (x) { return x.f; }), folders: {}, deleted: DEL.filter(function (d) { return d.k.indexOf('add|') !== 0; }).map(function (d) { return d.k; }), added: [] };
  F.forEach(function (x) { x.ch.forEach(function (c) { if (c.added && c.url) { var a = { id: c.k.slice(4), n: c.n, u: c.url, f: x.f }; if (c.lc) a.l = c.lc; order.added.push(a); } }); });
  F.forEach(function (x) { order.folders[x.f] = x.ch.map(function (c) { var e = { k: c.k, n: c.n }; if (c.lc) e.l = c.lc; return e; }); });
  var j = await api({ act: 'chan_save', order: order, base: VER });
  if (j.stale) { $('status').innerHTML = '<span class="err">' + esc(j.error) + '</span> <button onclick="if (confirm(\'Загрузить свежий список? Несохранённые изменения на этой странице пропадут.\')) load()">Загрузить свежий список</button>'; $('save').disabled = false; return; }
  if (j.error) { $('status').innerHTML = '<span class="err">' + esc(j.error) + '</span>'; $('save').disabled = false; return; }
  if (j.ver) VER = j.ver;
  dirty = false; $('undo').disabled = true;
  $('status').innerHTML = j.warn ? '<span class="warn">' + esc(j.warn) + '</span>' : '<span class="warn">Сохранено. Плейлист обновляется — обычно 3–4 минуты…</span>';
  startPoll(Date.now());
}
function startPoll() { if (!polling) polling = setInterval(tick, 8000); tick(); }
var wasRunning = false, lastDone = '', tickBusy = false;
async function tick() {
  if (tickBusy) return; tickBusy = true;
  try {
    var j = await api({ act: 'chan_status' }); var r = j && j.run; if (!r) return;
    if (r.status !== 'completed') {
      if (new Date().getTime() - new Date(r.created).getTime() > 20 * 60000) return;
      wasRunning = true; $('status').innerHTML = '<span class="warn">Плейлист обновляется — обычно 3–4 минуты. Список обновится сам, когда закончится…</span>'; return;
    }
    var fresh = wasRunning || (lastDone && r.updated !== lastDone);
    lastDone = r.updated; wasRunning = false;
    if (!fresh) return;
    if (r.conclusion === 'success') {
      if (!dirty) { await load(); $('status').innerHTML = '<span class="ok">Готово: плейлист обновлён в ' + new Date(r.updated).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + '. Список обновлён.</span>'; }
      else $('status').innerHTML = '<span class="ok">Готово: плейлист обновлён в ' + new Date(r.updated).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) + '.</span> <span class="warn">У вас есть несохранённые изменения, поэтому список не перезагружен.</span>';
    } else $('status').innerHTML = '<span class="err">Сборка плейлиста не прошла. Напишите Claude.</span>';
  } catch (e) { } finally { tickBusy = false; }
}
function showRun(r) {
  if (!canSave) { $('status').innerHTML = '<span class="err">Сохранение пока не подключено (нет ключа записи).</span>'; return; }
  if (r && r.status !== 'completed') { $('status').innerHTML = '<span class="warn">Сейчас идёт обновление плейлиста. Список обновится сам, когда закончится…</span>'; wasRunning = true; }
  else { if (r) lastDone = r.updated; $('status').innerHTML = r ? 'Плейлист последний раз обновлён: ' + new Date(r.updated).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''; }
  startPoll();
}
if (P) load(); else $('login').style.display = '';
</script></body></html>`;
// ===== конец именных ссылок =====
