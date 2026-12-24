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
               'Free IPTV and OTT player for your own M3U playlists and Xtream Codes, with TV guide (EPG). Android TV, Android phones and tablets. No channels included.'),
        'ru': ('Lupo Player — IPTV плеер и OTT плеер для плейлистов M3U | Android TV',
               'Бесплатный IPTV и OTT плеер, видеоплеер для ваших плейлистов M3U и Xtream Codes, с телепрограммой (EPG). Android TV, телефоны и планшеты. Без каналов в комплекте.'),
        'uk': ('Lupo Player — IPTV плеєр та OTT плеєр для плейлистів M3U | Android TV',
               'Безкоштовний IPTV та OTT плеєр, відеоплеєр для ваших плейлистів M3U і Xtream Codes, з телепрограмою (EPG). Android TV, телефони та планшети. Без каналів у комплекті.'),
        'bg': ('Lupo Player — IPTV плейър и OTT плейър за M3U плейлисти | Android TV',
               'Безплатен IPTV и OTT плейър, видео плейър за вашите M3U плейлисти и Xtream Codes, с телевизионна програма (EPG). Android TV, телефони и таблети. Не включва канали.'),
        'cs': ('Lupo Player — IPTV přehrávač a OTT přehrávač pro playlisty M3U | Android TV',
               'Bezplatný IPTV a OTT přehrávač, videopřehrávač pro vaše playlisty M3U a Xtream Codes, s televizním programem (EPG). Android TV, telefony a tablety. Neobsahuje žádné kanály.'),
        'pl': ('Lupo Player — odtwarzacz IPTV i OTT do playlist M3U | Android TV',
               'Bezpłatny odtwarzacz IPTV i OTT, odtwarzacz wideo do Twoich playlist M3U i Xtream Codes, z programem TV (EPG). Android TV, telefony i tablety. Nie zawiera kanałów.'),
        'kk': ('Lupo Player — M3U тізімдеріне арналған IPTV және OTT ойнатқыш | Android TV',
               'M3U ойнату тізімдері мен Xtream Codes үшін тегін IPTV және OTT ойнатқыш, бейне ойнатқыш, телебағдарламасы (EPG) бар. Android TV, телефондар мен планшеттер. Арналар қосылмаған.'),
        'uz': ('Lupo Player — M3U pleylistlari uchun IPTV pleyer va OTT pleyer | Android TV',
               'M3U pleylistlaringiz va Xtream Codes uchun bepul IPTV va OTT pleyer, video pleyer, teledastur (EPG) bilan. Android TV, telefon va planshetlar. Kanallar kiritilmagan.'),
        'fr': ('Lupo Player — lecteur IPTV et OTT pour listes M3U | Android TV',
               'Lecteur IPTV et OTT gratuit, lecteur vidéo pour vos listes M3U et Xtream Codes, avec guide TV (EPG). Android TV, téléphones et tablettes. Aucune chaîne incluse.'),
        'it': ('Lupo Player — lettore IPTV e OTT per liste M3U | Android TV',
               'Lettore IPTV e OTT gratuito, lettore video per le tue liste M3U e Xtream Codes, con guida TV (EPG). Android TV, telefoni e tablet. Nessun canale incluso.'),
        'ja': ('Lupo Player — M3Uプレイリスト用IPTVプレーヤー・OTTプレーヤー | Android TV',
               'M3UプレイリストとXtream Codesに対応した無料のIPTV・OTTプレーヤー、動画プレーヤー。番組表（EPG）付き。Android TV、スマートフォン、タブレット対応。チャンネルは含まれません。'),
        'ko': ('Lupo Player — M3U 재생목록용 IPTV 플레이어, OTT 플레이어 | Android TV',
               'M3U 재생목록과 Xtream Codes를 위한 무료 IPTV 및 OTT 플레이어, 동영상 플레이어. 방송 편성표(EPG) 제공. Android TV, 휴대전화, 태블릿 지원. 채널은 포함되어 있지 않습니다.'),
        'zh': ('Lupo Player — 适用于 M3U 播放列表的 IPTV 播放器和 OTT 播放器 | Android TV',
               '免费的 IPTV 和 OTT 播放器、视频播放器，支持您自己的 M3U 播放列表和 Xtream Codes，带电视节目指南 (EPG)。适用于 Android TV、手机和平板电脑。不包含任何频道。'),
        'ar': ('Lupo Player — مشغّل IPTV ومشغّل OTT لقوائم M3U | Android TV',
               'مشغّل IPTV وOTT ومشغّل فيديو مجاني لقوائم M3U وXtream Codes الخاصة بك، مع دليل البرامج (EPG). لأجهزة Android TV والهواتف والأجهزة اللوحية. لا يتضمن أي قنوات.'),
        'he': ('Lupo Player — נגן IPTV ונגן OTT לרשימות M3U | Android TV',
               'נגן IPTV ו-OTT חינמי, נגן וידאו לרשימות M3U ול-Xtream Codes שלכם, עם מדריך שידורים (EPG). ל-Android TV, לטלפונים ולטאבלטים. ללא ערוצים.')}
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
