// 24.12 (Марк): новый дизайн сайта и отдельный адрес для каждого языка. Точные замены по живому коду воркера.
function lupoSitePatch(src, rev, meta, acc) {
  const R = (a, b) => { const c = src.split(a).length - 1; if (c !== 1) throw new Error('count ' + c + ': ' + a.slice(0, 60)); src = src.split(a).join(b); };
  const line = (re, b) => { const m = src.match(new RegExp(re, 'gm')); if (!m || m.length !== 1) throw new Error('line ' + (m && m.length) + ': ' + re); src = src.replace(m[0], () => b); };
  line("^const SITE_REV = '[0-9a-f]{40}';", "const SITE_REV = '" + rev + "';");
  line("^const SITE_SHA = '[0-9a-f]{64}';", 'const SITE_SHA = ' + JSON.stringify(meta.sha) + ';');
  line('^const SITE_CSP = "[^"]*";', 'const SITE_CSP = ' + JSON.stringify(meta.csp) + ';');
  line('^const ACC_SHA = \\{[^}]*\\};', 'const ACC_SHA = ' + JSON.stringify(acc) + ';');
  R('let siteBytes = null;', `const siteText = {}; let siteVer = { v: '', t: 0 };
// номер версии на сайте — всегда из version.json (последняя выложенная версия Android)
async function siteVersion() {
  if (Date.now() - siteVer.t < 600000) return siteVer.v;
  siteVer.t = Date.now();
  try {
    const r = await fetch('https://raw.githubusercontent.com/Marik4elove4ek/tvplayer-apk/main/version.json', { cf: { cacheTtl: 300, cacheEverything: true } });
    const n = r.ok ? String((await r.json()).name) : '';
    if (/^\\d+(\\.\\d+){1,2}$/.test(n)) siteVer.v = n;
  } catch (e) { }
  return siteVer.v;
}`);
  const a = src.indexOf("  if (u.pathname === '/') {\n    if (!siteBytes) {"), b = src.indexOf('  const m = /^\\/s\\/(wolf');
  if (a < 0 || b < a || b - a > 1200) throw new Error('siteRoute');
  src = src.slice(0, a) + `  // 24.12 (Марк): «/» — английская страница, /ru, /he, /uk… — остальные языки
  if (/^\\/en\\/?$/.test(u.pathname)) return Response.redirect('https://lupoplayer.com/', 301);
  { const lm = /^\\/([a-z]{2})(\\/?)$/.exec(u.pathname), sl = u.pathname === '/' ? 'en' : lm && SITE_SHA[lm[1]] ? lm[1] : '';
    if (sl) {
      if (lm && lm[2]) return Response.redirect('https://lupoplayer.com/' + sl, 301);
      if (!siteText[sl]) {
        const r = await siteRaw('pages/' + sl + '.html'); if (!r.ok) return new Response('Service unavailable', { status: 503 });
        const b = await r.arrayBuffer();
        const hex = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
        if (hex !== SITE_SHA[sl]) return new Response('Service unavailable', { status: 503 });
        siteText[sl] = new TextDecoder().decode(b);
      }
      const v = await siteVersion();
      const page = v ? siteText[sl].replace(/(<b id="appver">)[^<]*/, '$1' + v).replace(/("softwareVersion":")[^"]*/, '$1' + v) : siteText[sl];
      return new Response(page, { headers: Object.assign({}, SITE_SEC, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Language': sl, 'Cache-Control': 'public, max-age=300', 'Content-Security-Policy': SITE_CSP }) });
    } }
` + src.slice(b);
  R('shot[123]\\.jpg|', '');
  return src;
}
if (typeof module !== 'undefined') module.exports = lupoSitePatch;
