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
async function linksRoutes(request, env) {
  const u = new URL(request.url);
  const host = 'https://' + u.hostname;
  const LINK_HOST = 'https://lupoplayer.com'; // короткий адрес для раздачи ссылок
  // Короткая ссылка на скачивание приложения: всегда последняя версия
  if (u.pathname === '/app' || u.pathname === '/app/') return Response.redirect('https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/lupo.apk', 302);
  // Плейлист по именной ссылке
  let m = /^\/p\/([a-z0-9-]{3,40})(?:\.m3u8?)?\/?$/.exec(u.pathname);
  if (m) {
    if (!env.LINKS) return new Response('not configured', { status: 500 });
    const key = 'u:' + m[1];
    const rec = await env.LINKS.get(key, 'json');
    if (!rec) return new Response('Ссылка не найдена', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    if (rec.off) return new Response('Ссылка отключена', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    // Учёт: сколько раз, когда, откуда (последние 30 разных адресов)
    const ci = clientInfo(request); const now = Date.now();
    rec.n = (rec.n || 0) + 1; rec.last = now;
    rec.seen = rec.seen || {};
    const s = rec.seen[ci.ip] || { n: 0, first: now };
    s.n++; s.last = now; s.place = ci.place; s.ua = ci.ua; rec.seen[ci.ip] = s;
    const ips = Object.keys(rec.seen);
    if (ips.length > 30) { ips.sort((a, b) => rec.seen[a].last - rec.seen[b].last); delete rec.seen[ips[0]]; }
    await env.LINKS.put(key, JSON.stringify(rec));
    if (now - PL_CACHE.t > 120000 || !PL_CACHE.body) {
      const r = await ghFile(env, 'all.m3u');
      if (r.status !== 200) return new Response('Плейлист временно недоступен', { status: 502, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      PL_CACHE = { t: now, body: await r.text() };
    }
    const body = PL_CACHE.body.split(GH_RAW).join(host + '/f/');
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
  if (u.pathname === '/admin') return new Response(ADMIN_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  if (u.pathname === '/admin/api' && request.method === 'POST') {
    let q; try { q = await request.json(); } catch (e) { return new Response('{}', { status: 400 }); }
    if (!env.ADMIN_PASS || q.pass !== env.ADMIN_PASS) return Response.json({ error: 'Неверный пароль' }, { status: 401 });
    if (!env.LINKS) return Response.json({ error: 'Хранилище не подключено' }, { status: 500 });
    if (q.act === 'create') {
      const name = String(q.name || '').trim().slice(0, 40);
      if (!name) return Response.json({ error: 'Впишите имя' });
      const slug = makeSlug(name);
      await env.LINKS.put('u:' + slug, JSON.stringify({ name, created: Date.now(), n: 0, seen: {} }));
      return Response.json({ ok: true, link: LINK_HOST + '/p/' + slug + '.m3u' });
    }
    if (q.act === 'toggle' || q.act === 'delete') {
      const key = 'u:' + String(q.slug || '');
      const rec = await env.LINKS.get(key, 'json');
      if (!rec) return Response.json({ error: 'Нет такой ссылки' });
      if (q.act === 'delete') await env.LINKS.delete(key);
      else { rec.off = !rec.off; await env.LINKS.put(key, JSON.stringify(rec)); }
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
<h1>Ссылки на плейлист</h1>
<div id="login" class="box">Пароль:<br><input id="pass" type="password" autocomplete="current-password"> <button onclick="login()">Войти</button><div id="lerr" class="err"></div></div>
<div id="main" style="display:none">
<div class="box">Имя человека:<br><input id="name" placeholder="Например, Миша"> <button onclick="create()">Создать ссылку</button>
<div id="made"></div></div>
<div id="list"></div></div>
<script>
let P=localStorage.getItem('lupoPass')||'';
async function api(o){o.pass=P;const r=await fetch('/admin/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(o)});return r.json();}
function t(ms){if(!ms)return 'ещё не открывали';const d=new Date(ms);return d.toLocaleDateString('ru-RU')+' '+d.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});}
async function login(){P=document.getElementById('pass').value.trim();const j=await api({act:'list'});if(j.error){document.getElementById('lerr').textContent=j.error;return;}localStorage.setItem('lupoPass',P);show(j);}
function copy(s,b){navigator.clipboard.writeText(s).then(()=>{b.textContent='Скопировано';setTimeout(()=>b.textContent='Скопировать',2000)});}
async function create(){const n=document.getElementById('name').value.trim();const j=await api({act:'create',name:n});const m=document.getElementById('made');
if(j.error){m.innerHTML='<div class="err">'+j.error+'</div>';return;}
m.innerHTML='<div class="msg">Готово. Ссылка для «'+esc(n)+'»:</div><div class="link">'+j.link+'</div><button onclick="copy(\\''+j.link+'\\',this)">Скопировать</button>';
document.getElementById('name').value='';load();}
async function act(a,b){if(a==='delete'&&!confirm('Удалить ссылку «'+b.dataset.n+'» навсегда? Человек больше не сможет её открыть.'))return;await api({act:a,slug:b.dataset.s});load();}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
async function load(){const j=await api({act:'list'});if(j.error){document.getElementById('main').style.display='none';document.getElementById('login').style.display='';return;}show(j);}
function show(j){document.getElementById('login').style.display='none';document.getElementById('main').style.display='';
const L=j.links;document.getElementById('list').innerHTML=L.length?L.map(x=>'<div class="box'+(x.off?' off':'')+'"><b>'+esc(x.name)+'</b>'+(x.off?' — <span class="err">отключена</span>':'')+
'<div class="link">'+x.link+'</div>Открывали: '+x.n+' раз. Последний раз: '+t(x.last)+'<br>Разных интернет-адресов: '+x.addrs+(x.addrsDay>2?' <span class="warn">(за сутки '+x.addrsDay+' — возможно, ссылку передали)</span>':'')+
(x.places.length?'<br>Откуда: '+esc(x.places.join('; ')):'')+'<br><button data-l="'+x.link+'" onclick="copy(this.dataset.l,this)">Скопировать</button>'+
'<button class="'+(x.off?'green':'gray')+'" data-s="'+x.slug+'" onclick="act(\\'toggle\\',this)">'+(x.off?'Включить':'Отключить')+'</button>'+
'<button class="red" data-s="'+x.slug+'" data-n="'+esc(x.name)+'" onclick="act(\\'delete\\',this)">Удалить</button></div>').join(''):'<div class="box">Ссылок пока нет.</div>';}
if(P)load();
</script></body></html>`;
// ===== конец именных ссылок =====
