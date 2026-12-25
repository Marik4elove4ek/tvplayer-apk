// 25.12 (Марк): страница «Список каналов» — цветные кнопки в одну строку; вместо списка папок кнопка с окном выбора
// (она в закреплённой шапке, всегда рядом); «Все каналы» — все папки сразу, отметить / перенести / удалить.
// Точные замены по живому коду lupo-ritsa: каждая старая строка должна встретиться ровно один раз.
function lupoPatch(src) {
  const R = (a, b) => { const c = src.split(a).length - 1; if (c !== 1) throw new Error('count ' + c + ': ' + a.slice(0, 70)); src = src.split(a).join(b); };
  // вид
  R("button.c1{background:#2f6fec}", "#acts{display:flex;flex-wrap:nowrap;gap:6px}#acts button{font-size:clamp(14px,1vw,21px);padding:.55em .6em;margin:4px 0;white-space:nowrap}@media (max-width:1350px){#acts{flex-wrap:wrap}}\n#fpick{background:#2f6fec;border:2px solid #8cf;font-weight:bold}#modal .box:has(.fgrid){max-width:1100px}.fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(420px,100%),1fr));gap:8px}.fgrid button{margin:0;text-align:left;background:#2a2a2a;border:2px solid #444}.fgrid button.sel{background:#2f6fec;border-color:#8cf}.fgrid .all{grid-column:1/-1;background:#2a8a3e}\nbutton.c1{background:#2f6fec}");
  R("<button id=\"save\" class=\"green\" onclick=\"save()\" disabled>", "<div id=\"acts\"><button id=\"save\" class=\"green\" onclick=\"save()\" disabled>");
  R("🩺 Проверить папку</button>\n<div id=\"status\"></div>", "🩺 Проверить папку</button></div>\n<div id=\"status\"></div>");
  R("<button class=\"gray small\" onclick=\"selAll()\">Отметить все в папке</button>", "<button class=\"small\" id=\"fpick\" onclick=\"fpDlg()\"></button> <button class=\"gray small\" id=\"selall\" onclick=\"selAll()\">Отметить все в папке</button>");
  R("<div id=\"folders\"></div>\n", "");
  // список папок сверху больше не рисуется — вместо него подпись на кнопке
  const re = /\n  \$\('folders'\)\.innerHTML = F\.map\([^\n]*/g, m = src.match(re) || [];
  if (m.length !== 1) throw new Error('folders ' + m.length);
  src = src.replace(re, () => "\n  $('fpick').textContent = '📂 ' + (ALL ? 'Все каналы (' + allCount() + ')' : F[cur].f + ' (' + F[cur].ch.length + ')') + ' ▾';\n  $('selall').textContent = ALL ? 'Отметить все каналы' : 'Отметить все в папке';");
  R("  } else {\n    F[cur].ch.forEach(function (c, i) { html += row(cur, i, false); });", "  } else if (ALL) {\n    F.forEach(function (x, fi) { if (x.ch.length) html += '<h2>' + esc(x.f) + ' (' + x.ch.length + ')</h2>'; x.ch.forEach(function (c, i) { html += row(fi, i, true); }); });\n    $('list').innerHTML = html;\n  } else {\n    F[cur].ch.forEach(function (c, i) { html += row(cur, i, false); });");
  R(": d.f0 === F[cur].f; });", ": ALL || d.f0 === F[cur].f; });");
  R("'Удалённые каналы' + (q ? '' : ' этой папки')", "'Удалённые каналы' + (q || ALL ? '' : ' этой папки')");
  R("  else F[cur].ch.forEach(function (c) { ks.push(c.k); });", "  else if (ALL) F.forEach(function (x) { x.ch.forEach(function (c) { ks.push(c.k); }); });\n  else F[cur].ch.forEach(function (c) { ks.push(c.k); });");
  R("function changed() { setDirty(true); draw(); }", "function changed() { setDirty(true); draw(); }\n// Окно выбора папки (25.12). ALL — показаны все каналы всех папок\nvar ALL = false;\nfunction allCount() { return F.reduce(function (s, x) { return s + x.ch.length; }, 0); }\nfunction fpDlg() {\n  $('mbox').innerHTML = '<h2 style=\"color:#eee;margin-top:0\">Какую папку открыть?</h2><div class=\"fgrid\"><button class=\"all' + (ALL ? ' sel' : '') + '\" onclick=\"fpGo(-1)\">Все каналы (' + allCount() + ')</button>' +\n    F.map(function (x, k) { return '<button class=\"' + (!ALL && k === cur ? 'sel' : '') + '\" onclick=\"fpGo(' + k + ')\">' + esc(x.f) + ' (' + x.ch.length + ')</button>'; }).join('') + '</div><br><button class=\"gray\" onclick=\"closeM()\">Отмена</button>';\n  $('modal').style.display = 'flex'; $('mbox').scrollTop = 0;\n}\nfunction fpGo(k) { ALL = k < 0; if (!ALL) cur = k; SEL = {}; $('search').value = ''; closeM(); draw(); window.scrollTo(0, 0); }");
  // новая папка / новый канал / новый плейлист открывают свою папку
  R("F.splice(at, 0, { f: n, ch: [] }); cur = at;", "F.splice(at, 0, { f: n, ch: [] }); cur = at; ALL = false;");
  R("closeM(); cur = k; $('search')", "closeM(); cur = k; ALL = false; $('search')");
  R("closeM(); cur = fi; $('search')", "closeM(); cur = fi; ALL = false; $('search')");
  // кнопки, которые работают с одной открытой папкой
  R("function delFolder() {\n", "function delFolder() {\n  if (ALL) { alert('Сначала выберите папку.'); return; }\n");
  R("async function checkFolder() {\n", "async function checkFolder() {\n  if (ALL && $('chkbtn').textContent.indexOf('Проверить') >= 0) { alert('Сначала выберите папку.'); return; }\n");
  return src;
}
if (typeof module !== 'undefined') module.exports = lupoPatch;
