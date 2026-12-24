# Сборка сайта lupoplayer.com. ЕДИНСТВЕННЫЙ источник: template.html (вид) + texts.json (все тексты, 15 языков).
# 24.12 (Марк): старый дизайн (волк на луне) удалён совсем; у каждого языка своя готовая страница и свой адрес:
#   pages/en.html -> /   pages/ru.html -> /ru   pages/he.html -> /he  и т.д.
# После сборки: коммит, пуш, в воркере lupo-ritsa заменить SITE_REV, SITE_SHA, SITE_CSP (и ACC_SHA) из meta.json.
import json, re, html, hashlib, base64, os
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
X = json.load(open('texts.json', encoding='utf-8')); ORDER, FL, T = X['order'], X['flags'], X['T']
TPL = open('template.html', encoding='utf-8').read()
VER = json.load(open('../version.json'))['name']   # на сервере подменяется свежей версией
DATE = X.get('date', '2026-12-24')
esc = lambda s: html.escape(s, quote=True)
path = lambda l: '/' if l == 'en' else '/' + l
url = lambda l: 'https://lupoplayer.com' + path(l)
# слова для поиска в английском заголовке (12.12, Марк)
HEAD = {'en': ('Lupo Player — IPTV and OTT player for M3U playlists | Android TV',
               'Free IPTV and OTT player for your own M3U playlists and Xtream Codes, with TV guide (EPG). Android TV, Android phones and tablets. No channels included.')}
IC = json.load(open('icons.json', encoding='utf-8'))
HREF = '\n'.join('<link rel="alternate" hreflang="%s" href="%s">' % (l, url(l)) for l in ORDER) + '\n<link rel="alternate" hreflang="x-default" href="https://lupoplayer.com/">'
# На главном адресе: выбранный раньше язык или язык браузера открывает свою страницу
# 24.12 (Марк): новогодняя ёлка наверху — сама исчезает после 8 января 2027. Убрать совсем: куски «елка» в template.html и эта строка
XMAS = "if(Date.now()<Date.UTC(2027,0,8,22))document.documentElement.classList.add('xm');"
HEADJS = (XMAS + "(function(){if(location.pathname!=='/'||location.hash==='#en')return;var o=" + json.dumps(ORDER) +
          ",l='';try{l=localStorage.getItem('lupo-site-lang')||'';}catch(e){}if(o.indexOf(l)<0){l=(navigator.language||'en').toLowerCase().slice(0,2);if(l==='iw')l='he';}"
          "if(l!=='en'&&o.indexOf(l)>=0)location.replace('/'+l+location.hash);})();")
JSK = ['DV', 'dl', 'dlw', 'dev_soon', 'dev_tv', 'dev_box', 'dev_ph', 'dev_tab', 'dev_pc', 'dev_sam', 'dev_lg', 'rv_of', 'rv_ok', 'rv_err']  # тексты, нужные скрипту
def page(l):
    t = T[l]; p = TPL
    title, desc = HEAD.get(l, (t['title'], t['lead']))
    def fill(m):
        assert m.group(2) in t, (l, m.group(2)); return m.group(1) + html.escape(t[m.group(2)], quote=False) + '</'
    p = re.sub(r'(<[a-z0-9]+[^<>]*\bdata-k="(\w+)"[^<>]*>)</', fill, p)
    p = re.sub(r'data-altk="(\w+)" alt=""', lambda m: 'alt="%s"' % esc(t[m.group(1)]), p)
    p = re.sub(r'data-alt="(\d)" alt=""', lambda m: 'alt="%s"' % esc(t['alt' + m.group(1)]), p)
    cards = ''.join('<div class="card rv"><span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">%s</svg></span><h3>%s</h3>%s</div>' % (
        IC[i % len(IC)], html.escape(f[0], quote=False), '<p>%s</p>' % html.escape(f[1], quote=False) if f[1] else '') for i, f in enumerate(t['F']))
    def one(a, b):
        nonlocal p; assert p.count(a) == 1, (l, a, p.count(a)); p = p.replace(a, b)
    one('<div class="grid" id="fg"></div>', '<div class="grid" id="fg">' + cards + '</div>')
    one('<img id="lf" alt="" width="24" height="18"><span id="ln"></span>', '<img id="lf" src="/s/flags/%s.svg" alt="" width="24" height="18"><span id="ln">%s</span>' % (FL[l], T[l]['n']))
    one('aria-label="Language"', 'aria-label="Language: %s"' % T[l]['n'])
    one('tabindex="-1" hidden></ul>', 'tabindex="-1" hidden>' + ''.join('<li role="option" tabindex="-1" data-l="%s" aria-selected="%s"><img src="/s/flags/%s.svg" alt="" width="24" height="18"><span lang="%s">%s</span></li>' % (
        k, 'true' if k == l else 'false', FL[k], k, T[k]['n']) for k in ORDER) + '</ul>')
    one('href="/privacy"', 'href="/privacy/%s"' % l); one('href="/accessibility/en"', 'href="/accessibility/%s"' % l)
    data = json.dumps({'l': l, 't': {k: t[k] for k in JSK}}, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    for a, b in (('__HREFLANG__', HREF), ('__HEADJS__', HEADJS), ('__TITLE__', esc(title)), ('__DESC__', esc(desc)), ('__URL__', url(l)), ('__PATH__', path(l)),
                 ('__LANG__', l), ('__DIR__', t['d']), ('__VER__', VER), ('__DATA__', data)):
        assert a in p, a; p = p.replace(a, b)
    assert not re.search(r'__[A-Z]+__', p) and not re.search(r'data-k="\w+"[^>]*></', p)
    return p
H = lambda s: "'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
os.makedirs('pages', exist_ok=True); sha = {}; csp = set()
for l in ORDER:
    p = page(l); open('pages/%s.html' % l, 'w', encoding='utf-8', newline='\n').write(p)
    sha[l] = hashlib.sha256(p.encode()).hexdigest()
    st = re.findall(r'<style>(.*?)</style>', p, re.S); sc = re.findall(r'<script>(.*?)</script>', p, re.S); assert len(st) == 1 and len(sc) == 2
    csp.add("default-src 'none'; img-src 'self'; style-src " + H(st[0]) + "; script-src " + ' '.join(map(H, sc)) + "; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
assert len(csp) == 1
json.dump({'csp': csp.pop(), 'sha': sha}, open('meta.json', 'w'), indent=1)
alt = ''.join('<xhtml:link rel="alternate" hreflang="%s" href="%s"/>' % (k, url(k)) for k in ORDER) + '<xhtml:link rel="alternate" hreflang="x-default" href="https://lupoplayer.com/"/>'
open('sitemap.xml', 'w').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    ''.join('<url><loc>%s</loc><lastmod>%s</lastmod>%s</url>\n' % (url(l), DATE, alt) for l in ORDER) + '</urlset>\n')
print(len(sha), 'страниц')
