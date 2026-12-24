function lupoPatch(src) {
  const rep = [], R = (a, b, n) => { const c = src.split(a).length - 1; rep.push([a.slice(0, 40), c]); if (n ? !n.includes(c) : c !== 1) throw new Error('count ' + c + ': ' + a.slice(0, 60)); src = src.split(a).join(b); };
  // 1. личные ссылки: 8 знаков, маленькие и большие буквы и цифры (старые ссылки работают)
  R("const abc = 'abcdefghjkmnpqrstuvwxyz23456789';\n  let r = ''; const b = new Uint8Array(4);", "const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 24.12: 8 знаков вместо 4\n  let r = ''; const b = new Uint8Array(8);");
  R("/^\\/p\\/([a-z0-9-]{3,40})(?:\\.m3u8?)?\\/?$/", "/^\\/p\\/([A-Za-z0-9-]{3,40})(?:\\.m3u8?)?\\/?$/");
  R("    if (!rec) return new Response('Ссылка не найдена', { status: 404,", "    if (!rec) memHit('p:' + pIp, 600);\n    if (!rec) return new Response('Ссылка не найдена', { status: 404,");
  R("    const key = 'u:' + m[1];\n", "    const pIp = request.headers.get('CF-Connecting-IP') || '?';\n    if (memOver('p:' + pIp, 20)) return new Response('Слишком много попыток', { status: 429, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });\n    const key = 'u:' + m[1];\n");
  // 2. счёт открытий не чаще раза в 10 минут и никогда не мешает отдать плейлист
  R("    rec.n = (rec.n || 0) + 1; rec.last = now;\n", "    const isNew = !(rec.seen || {})[ci.ip] || now - (rec.last || 0) > 600000;\n    rec.n = (rec.n || 0) + 1; rec.last = now;\n");
  R("delete rec.seen[ips[0]]; }\n    await env.LINKS.put(key, JSON.stringify(rec));", "delete rec.seen[ips[0]]; }\n    if (isNew) { try { await env.LINKS.put(key, JSON.stringify(rec)); } catch (e) { } }");
  R("    if (r.status !== 200) return null;\n    PL_CACHE =", "    if (r.status !== 200) return PL_CACHE.body || null; // 24.12: GitHub не ответил — отдаём прошлый список\n    PL_CACHE =");
  // 3. вход по коду: счёт попыток в памяти сразу, до обращения к хранилищу
  R("  const kIp = 'rl:i:' + ip, kLg = 'rl:l:' + l.slice(0, 6);\n", "  const kIp = 'rl:i:' + ip, kLg = 'rl:l:' + l.slice(0, 6);\n  if (memOver(kIp, 8) || memOver(kLg, 10)) return new Response(JSON.stringify({ ok: false, error: 'limit' }), { headers: JSON_H });\n  memHit(kIp, 900); memHit(kLg, 3600);\n");
  R("  if (!rec || !rec.code || rec.code.p !== p) return fail('bad');\n", "  if (!rec || !rec.code || rec.code.p !== p) return fail('bad');\n  memBack(kIp); memBack(kLg);\n");
  // 4. логотипы: копия у Cloudflare и предел на несуществующие имена
  R("    const r = await ghFile(env, path);\n    const h = new Headers({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' });", "    const fIp = 'f:' + (request.headers.get('CF-Connecting-IP') || '?');\n    if (memOver(fIp, 60)) return new Response('Слишком много попыток', { status: 429 });\n    const r = await ghFile(env, path);\n    if (r.status === 404) memHit(fIp, 600);\n    const h = new Headers({ 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' });");
  // 5. админка: защитные заголовки, вход через закрытую cookie вместо пароля в памяти браузера
  R("  const HTML_H = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' };", "  const HTML_H = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': \"default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src * data: blob:; media-src * blob: data:; connect-src *; worker-src blob:; font-src * data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'\" };");
  R("    if (!env.ADMIN_PASS || q.pass !== env.ADMIN_PASS) {", "    const ckOk = await adminCookieOk(request, env);\n    if (!ckOk) {\n      if (memOver(aKey, 5) || memOver('rl:a:all', 100)) return Response.json({ error: 'Слишком много неверных попыток. Подождите 15 минут.' }, { status: 429 });\n      if (q.pass && q.pass !== 'cookie' && q.pass !== env.ADMIN_PASS) { memHit(aKey, 900); memHit('rl:a:all', 3600); }\n      else if (env.ADMIN_PASS && q.pass === env.ADMIN_PASS) auth.set = true;\n    }\n    if (!env.ADMIN_PASS || (!ckOk && q.pass !== env.ADMIN_PASS)) {");
  R("      if (env.LINKS) await env.LINKS.put(aKey,", "      if (env.LINKS && q.pass && q.pass !== 'cookie') await env.LINKS.put(aKey,");
  for (const v of ["localStorage.setItem('lupoPass',P)", "localStorage.setItem('lupoPass', P)"]) R(v, "localStorage.setItem('lupoPass','cookie')", [1, 2, 3]);
  R("localStorage.getItem('lupoPass')", "((v)=>{if(v&&v!=='cookie')setTimeout(()=>localStorage.setItem('lupoPass','cookie'),6000);return v})(localStorage.getItem('lupoPass'))", [3, 4]);
  R("async function linksRoutes(request, env) {", `// ===== 24.12: защита от перебора и вход в админку =====
// Счёт попыток в памяти: увеличивается сразу, поэтому много одновременных попыток его не обходят (в KV счёт отстаёт)
const MEM_RL = new Map();
function memOver(k, max) { const r = MEM_RL.get(k); return !!r && r.t > Date.now() && r.n >= max; }
function memHit(k, sec) {
  const now = Date.now();
  if (MEM_RL.size > 5000) for (const [a, b] of MEM_RL) if (b.t < now) MEM_RL.delete(a);
  const r = MEM_RL.get(k);
  if (r && r.t > now) r.n++; else MEM_RL.set(k, { n: 1, t: now + sec * 1000 });
}
function memBack(k) { const r = MEM_RL.get(k); if (r && r.n > 0) r.n--; }
async function adminSign(env, exp) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.ADMIN_PASS), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode('lupo-admin|' + exp)));
  return [...s].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function adminCookieOk(request, env) {
  const m = /(?:^|;\\s*)lupo_adm=(\\d+)\\.([0-9a-f]{64})/.exec(request.headers.get('Cookie') || '');
  if (!m || !env.ADMIN_PASS || +m[1] < Date.now()) return false;
  const s = await adminSign(env, m[1]);
  let d = 0; for (let i = 0; i < 64; i++) d |= s.charCodeAt(i) ^ m[2].charCodeAt(i);
  return d === 0;
}
async function linksRoutes(request, env) {
  const auth = {}, r = await linksRoutes0(request, env, auth);
  if (!auth.set || !r) return r;
  const exp = Date.now() + 30 * 86400000, out = new Response(r.body, r);
  out.headers.append('Set-Cookie', 'lupo_adm=' + exp + '.' + (await adminSign(env, exp)) + '; Path=/admin; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict');
  return out;
}
async function linksRoutes0(request, env, auth) {`);
  return { src, rep };
}
if (typeof module !== 'undefined') module.exports = lupoPatch;
