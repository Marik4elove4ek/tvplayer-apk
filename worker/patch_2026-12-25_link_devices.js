// 25.12: ограничение устройств для именной ссылки /p/ в любом плеере. rec.linkMax — сколько устройств (нет — без ограничения), rec.ldev — кто открывал
function lupoPatchDev(src) {
  const R = (a, b) => { const c = src.split(a).length - 1; if (c !== 1) throw new Error('count ' + c + ': ' + a.slice(0, 70)); src = src.split(a).join(b); };
  R("async function linksRoutes(request, env) {", `// ===== 25.12: устройства по ссылке =====
// Плеер не сообщает номер устройства, поэтому устройство = плеер (без номера версии) + интернет-провайдер; если телефон
// или приставка называет свою модель — только модель (дома и вне дома это одно устройство). Место, которым не
// пользовались 3 дня, отдаётся новому устройству само
const LDEV_FREE = 3 * 86400000;
function linkDevKey(request, ci) {
  const raw = ci.ua || '-', model = /;\\s*([^;()]+?)\\s+Build\\//.exec(raw);
  const app = raw.replace(/Build\\/[^);]*/g, '').replace(/\\/[\\d._]+/g, '').replace(/Android [\\d.]+/g, 'Android').replace(/\\s+/g, ' ').trim();
  return adHash(app + '|' + (model ? '' : ((request.cf || {}).asn || ci.ip)));
}
function linkDevLive(rec, now) { return Object.keys(rec.ldev || {}).filter(k => now - (rec.ldev[k].last || 0) < LDEV_FREE); }
// true — пускаем; ch: запись надо сохранить
function linkDevPass(request, rec, ci, now) {
  if (!rec.linkMax) return { ok: true };
  // Мессенджеры сами открывают ссылку ради картинки в чате — место не занимают и список не получают
  if (/whatsapp|telegrambot|facebookexternalhit|facebot|viber|skype|twitterbot|slackbot|discordbot/i.test(ci.ua)) return { ok: false, bot: true };
  const k = linkDevKey(request, ci), live = linkDevLive(rec, now);
  rec.ldev = rec.ldev || {};
  const old = rec.ldev[k];
  if (!live.includes(k) && live.length >= rec.linkMax) return { ok: false };
  for (const x of Object.keys(rec.ldev)) if (x !== k && !live.includes(x)) delete rec.ldev[x];
  const ch = !old || now - (old.last || 0) > 3600000;
  if (ch) rec.ldev[k] = { first: old ? old.first : now, last: now, place: ci.place, ua: ci.ua };
  return { ok: true, ch };
}
async function linksRoutes(request, env) {`);
  R("    const isNew = !(rec.seen || {})[ci.ip]", `    const dp = linkDevPass(request, rec, ci, now);
    if (!dp.ok) return new Response(dp.bot ? '' : 'По этой ссылке уже смотрят на ' + rec.linkMax + ' устройствах. Больше устройств подключить нельзя.', { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    const isNew = dp.ch || !(rec.seen || {})[ci.ip]`);
  // админка: создание, список, окно устройств
  R("      if (q.code) { const c = await newCode(env, slug); if (c) rec.code = c; }\n", "      if (q.code) { const c = await newCode(env, slug); if (c) rec.code = c; }\n      const dv = parseInt(q.dev, 10); if (dv >= 1 && dv <= 20) { rec.linkMax = dv; if (dv !== 2) rec.maxDev = dv; }\n");
  R("      return Response.json({ ok: true, devs, max: rec.maxDev || 2 });", "      const nw = Date.now(), ldevs = linkDevLive(rec, nw).map(id => ({ id, last: rec.ldev[id].last || 0, place: rec.ldev[id].place || '', ua: rec.ldev[id].ua || '' })).sort((a, b) => b.last - a.last);\n      return Response.json({ ok: true, devs, max: rec.maxDev || 2, ldevs, lmax: rec.linkMax || 0, code: !!rec.code });");
  R("      if (q.del && rec.dev) delete rec.dev[String(q.del)];\n", "      if (q.del && rec.dev) delete rec.dev[String(q.del)];\n      if (q.ldel && rec.ldev) delete rec.ldev[String(q.ldel)];\n      if (String(q.max) === '0') { delete rec.linkMax; delete rec.ldev; }\n");
  R("if (n === 2) delete rec.maxDev; else rec.maxDev = n; }", "if (n === 2) delete rec.maxDev; else rec.maxDev = n; rec.linkMax = n; }");
  R("devN: Object.keys(rec.dev || {}).length,", "devN: Object.keys(rec.dev || {}).length, linkMax: rec.linkMax || 0, ldevN: linkDevLive(rec, Date.now()).length,");
  R('style="width:90px" inputmode="numeric">\n<div id="made">', 'style="width:90px" inputmode="numeric"><br><label style="font-size:20px">Сколько устройств: <input id="ndev" style="width:90px" inputmode="numeric" value="2"></label>\n<div id="made">');
  R("days:document.getElementById('days').value.trim()}", "days:document.getElementById('days').value.trim(),dev:document.getElementById('ndev').value.trim()}");
  R("(x.code?'<button class=\"gray\" data-s=\"'+x.slug+'\" data-m=\"'+x.maxDev+'\" data-k=\"'+x.devN+'\" data-n=\"'+esc(x.name)+'\" onclick=\"setDev(this)\">Устройства: '+x.devN+' из '+x.maxDev+'</button>':'')", "'<button class=\"gray\" data-s=\"'+x.slug+'\" data-n=\"'+esc(x.name)+'\" onclick=\"setDev(this)\">Устройства: '+(x.linkMax?x.ldevN+' из '+x.linkMax:'без ограничения по ссылке')+'</button>'");
  R("const rows=j.devs.map(d=>", "const row1=(d,a)=>'<div class=\"box\"><b>'+esc(d.ua||'устройство')+'</b><br>'+esc(d.place||'место неизвестно')+' · последний раз: '+t(d.last)+'<br><button class=\"red\" '+a+'=\"'+esc(d.id)+'\">Убрать это устройство</button></div>';\nconst lrows='<h2>По ссылке: '+(j.lmax?j.ldevs.length+' из '+j.lmax:'без ограничения')+'</h2>'+(j.lmax?(j.ldevs.map(d=>row1(d,'data-l')).join('')||'<div class=\"box\">По ссылке пока никто не заходил.</div>'):'')+(j.code?'<h2>По коду в Lupo: '+j.devs.length+' из '+j.max+'</h2>':'');\nconst rows=j.devs.map(d=>");
  R("||'<div class=\"box\">Устройств по коду пока нет.</div>';", "||(j.code?'<div class=\"box\">Устройств по коду пока нет.</div>':'');");
  R("+': устройства '+j.devs.length+' из '+j.max+'</h1>'+rows+", "+': устройства</h1>'+lrows+rows+");
  R("prompt('Сколько устройств могут войти по коду этого клиента? (сейчас '+j.max+')',j.max)", "prompt('Сколько устройств можно этому человеку, по ссылке и по коду? От 1 до 20. Ноль: по ссылке без ограничения.',j.lmax||j.max)");
  R("o.querySelectorAll('button[data-id]').forEach(", "o.querySelectorAll('button[data-l]').forEach(x=>x.onclick=async()=>{if(!confirm('Убрать это устройство? Освободится одно место.'))return;const r=await api({act:'setdev',slug:b.dataset.s,ldel:x.dataset.l});if(r.error){alert(r.error);return;}o.remove();setDev(b);});\no.querySelectorAll('button[data-id]').forEach(");
  return src;
}
if (typeof module !== 'undefined') module.exports = lupoPatchDev;
