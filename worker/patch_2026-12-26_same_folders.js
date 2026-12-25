// 26.12 (Марк: папка «4K» есть и у него, и в «Успехе» — каналы смешались в одну): если у добавленного плейлиста папка
// называется так же, как уже занятая, к её названию добавляется имя плейлиста: «4K · Успех». Папки Марка не меняются.
function plUniq(body, used, name) {
  const map = new Map(), nm = String(name || '2').replace(/["\r\n]/g, ' ').trim();
  const out = body.split('\n').map(ln => {
    if (!ln.startsWith('#EXTINF')) return ln;
    const g = groupOf(ln);
    if (!map.has(g)) {
      let t = g;
      if (used.has(t)) { t = g + ' · ' + nm; for (let i = 2; used.has(t); i++) t = g + ' · ' + nm + ' ' + i; }
      map.set(g, t);
    }
    const t = map.get(g);
    return t === g ? ln : ln.replace('group-title="' + g + '"', () => 'group-title="' + t + '"');
  }).join('\n');
  for (const t of map.values()) used.add(t);
  return out;
}
// Вставки: функция — перед «async function linksRoutes(request, env) {»;
// «const parts = [], heads = [];» → + «const used = new Set(ownBody === null ? [] : plGroups(ownBody).map(x => x.g));»
// plFilter(plPrefix(adDrop(sb, await adRm(env, sr.url)), sr.pre), sr.hide) → plUniq(<это же>, used, sr.name)
