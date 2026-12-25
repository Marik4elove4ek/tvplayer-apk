// 25.12 (Марк: снял галочку с Антифриза — он удалился вместе с адресом): в «Зайти в клиента» снятая галочка только
// выключает плейлист (rec.src[id].off), адрес сохраняется; удаляет отдельная кнопка с подтверждением.
function lupoPatch(src) {
  const R = (a, b) => { const c = src.split(a).length - 1; if (c !== 1) throw new Error('count ' + c + ': ' + a); src = src.split(a).join(b); };
  R("sources.push({ id, name: sr.name, on: true,", "sources.push({ id, name: sr.name, on: !sr.off,");
  R("        if (!w || w.on === false) { drop.push(id); continue; }", "        if (!w) { src[id] = sr; continue; }\n        if (w.del) { drop.push(id); continue; }\n        if (w.on === false) { src[id] = Object.assign({}, sr, { off: true }); continue; }");
  R("src[id] = Object.assign({}, sr, { hide: h });", "src[id] = Object.assign({}, sr, { hide: h }); delete src[id].off;");
  R("      const sb = await srcBody(env, m[1] + '~' + id, sr, now);", "      if (sr.off) continue; // выключен в админке, адрес сохранён\n      const sb = await srcBody(env, m[1] + '~' + id, sr, now);");
  R("src: Object.values(rec.src || {}).map(x => x.name)", "src: Object.values(rec.src || {}).map(x => x.name + (x.off ? ' (выключен)' : ''))");
  R("Если снять галочку с купленного плейлиста и сохранить, он у клиента удалится.", "Снятая галочка только выключает плейлист: адрес сохранится, и его можно включить снова.");
  R("esc(title)+'</b></label><div class=\"pkg\"", "esc(title)+'</b></label>'+(id==='own'?'':'<button type=\"button\" class=\"red\" onclick=\"delPl(this)\">Удалить этот плейлист</button>')+'<div class=\"pkg\"");
  R("window.mv=function(btn,d){", "window.delPl=function(b){if(!confirm('Удалить этот плейлист совсем? Его адрес тоже сотрётся.'))return;const p=b.closest('.pk');p.dataset.del='1';p.style.display='none';};\nwindow.mv=function(btn,d){");
  R("const v={on:p.querySelector('.pkon').checked,", "const v={del:p.dataset.del==='1',on:p.querySelector('.pkon').checked,");
  return src;
}
if (typeof module !== 'undefined') module.exports = lupoPatch;
