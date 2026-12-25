// ===== 26.12 (Марк): резервная копия на другое устройство по коду =====
// /bk/put — зашифрованная копия ложится на 10 минут под кодом из 8 цифр; /bk/get — отдаётся один раз и стирается
async function bkRoutes(request, env) {
  const act = new URL(request.url).pathname;
  if (act !== '/bk/put' && act !== '/bk/get') return null;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: QR_CORS });
  if (request.method !== 'POST') return qrJson({ error: 'method' }, 405);
  const ip = request.headers.get('CF-Connecting-IP') || '?', MAX = 4000000;
  if (act === '/bk/put') {
    if (memOver('bkp:' + ip, 20) || !(await qrLimit(env, 'bkp:' + ip, 20, 3600))) return qrJson({ error: 'many' }, 429);
    memHit('bkp:' + ip, 3600);
    if (+request.headers.get('Content-Length') > MAX) return qrJson({ error: 'big' }, 413);
    const text = await request.text();
    if (text.length > MAX) return qrJson({ error: 'big' }, 413);
    let f = null;
    try { f = JSON.parse(text); } catch (e) { }
    if (!f || f.app !== 'TVPlayer' || typeof f.data !== 'string') return qrJson({ error: 'format' }, 400);
    const a = new Uint32Array(2);
    crypto.getRandomValues(a);
    const code = String(a[0] % 10000).padStart(4, '0') + String(a[1] % 10000).padStart(4, '0');
    await env.LINKS.put('bk:' + code, text, { expirationTtl: 600 });
    return qrJson({ ok: true, code });
  }
  // Подбор кода: 10 ошибок за 10 минут или 30 за час с одного адреса — отказ
  if (memOver('bkg:' + ip, 10) || parseInt(await env.LINKS.get('qrl:bkg:' + ip) || '0', 10) >= 30) return qrJson({ error: 'many' }, 429);
  const code = (await request.text()).trim();
  const data = /^[0-9]{8}$/.test(code) ? await env.LINKS.get('bk:' + code) : null;
  if (!data) {
    memHit('bkg:' + ip, 600);
    await qrLimit(env, 'bkg:' + ip, 30, 3600);
    return qrJson({ error: 'bad' }, 404);
  }
  await env.LINKS.delete('bk:' + code);
  return qrJson({ ok: true, data });
}
// ВСТАВКА: в начале linksRoutes(request, env) { — строка:
//   const bk = await bkRoutes(request, env); if (bk) return bk;
