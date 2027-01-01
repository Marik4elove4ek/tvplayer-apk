#!/usr/bin/env python3
"""Сам дополняет worker/series.json новыми роликами каналов YouTube (списки серий на lupoplayer.com/yt?s=<ключ>).
Марк, 31.12.2026: на всех каналах YouTube — выбор серий, и новые ролики добавляются сами.
Берёт официальные ленты YouTube (feeds/videos.xml, 15 последних роликов списка). Ничего не удаляет, только добавляет:
у шоу новые — сверху, у сериалов — по сезону и серии, в конец. Запуск: .github/workflows/series.yml"""
import html, json, os, re, sys, time, urllib.request
import xml.etree.ElementTree as ET

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'series.json')
NO_TNT = r'экстрасенс|ведьм|мистик|мистич|гадал|медиум|потусторон|м[её]ртв|призрак|колдун|магия|паранорм|идеальное ограбление|зв[её]зды в джунглях|хочу на тнт|все выпуски|все серии|все сезоны|марафон|часов подряд'
LM = 'PLMVdvEA7s'
# ключ → (списки YouTube [(номер, подпись)], что пропускать, сколько хранить)
SHOWS = {
    'ovr': ([('UULFE8VbbggYJ3GpGz6tbq1UWQ', '')], None, 0),
    'tnt': ([('UULFsUXpF0BjES0YUGSjgEIWkA', '')], NO_TNT, 0),
    'pognali': ([('UULFlqc_ZRyx7vYf_zfBFXQ4Lw', '')], None, 0),
    'ostwest': ([('UULF6IHSAUvmsSKlABloNBzoXQ', '')], None, 300),   # новости: старые не копим
    'standup': ([('PLYdP83Fh2cerAZgOPR4Y7KKG-VdVKXNnN', 'גיורא זינגר'), (LM + 'Ckl2McaOXJOpdCezaHghZEXc', 'אדיר מילר'),
                 ('PLNLDOZFbHrCMirhrwHTlGLcuuldbhKLER', 'שחר חסון'), (LM + 'Ckl76r3r5VIDYZy6hlotBjem', 'קובי מימון'),
                 (LM + 'CkmtiMP8yyVYlX6_mV3DHJiP', 'ישראל קטורזה'), (LM + 'CklKjVoGHRa5-HKlQpM59YbL', 'שלום אסייג'),
                 (LM + 'CklSpoC8bZCYO7zOUah5ERQe', 'גורי אלפי'), (LM + 'CknBWmpZ5q0saMC_mGCBB0nw', 'יובל סמו'),
                 (LM + 'Ckm84OCZInMG60l6iWZsU5Ee', 'אבי נוסבאום')], None, 0),
}
# сериалы — канал «ТНТ - сериалы»: «НАЗВАНИЕ: N сезон | M серия»
SERIALS = 'UULFIpLbOyn8xxGsMwTfacAaRw'
SERIES = {
    'univer-og': r'универ\.?\s*новая общага', 'sashatanya': r'саша\s*таня', 'polyarny': r'полярный', 'fizruk': r'физрук',
    'pacany': r'реальные пацаны', 'deffchonki': r'деффчонки', 'milicioner': r'милиционер с рубл[её]вки',
    'policeysky': r'полицейский с рубл[её]вки', 'etomy': r'это мы', 'zhuki': r'(?:новые )?жуки',
}
NS = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}


def feed(pl):
    """[(id, название)] — новые сверху."""
    u = 'https://www.youtube.com/feeds/videos.xml?playlist_id=' + pl
    for n in range(4):
        try:
            r = parse(urllib.request.urlopen(u, timeout=30).read())
            print('лента', pl, len(r))
            return r
        except Exception as e:
            err = e
            time.sleep(5 * (n + 1))
    print('ОШИБКА ленты', pl, err, file=sys.stderr)
    return None


def parse(raw):
    return [(e.findtext('yt:videoId', '', NS), e.findtext('a:title', '', NS)) for e in ET.fromstring(raw).findall('a:entry', NS)]


def clean(t):
    return re.sub(r'\s+', ' ', re.sub(r'\s*[@#][\w.]+(?:\s*-\s*сериалы)?', '', html.unescape(t))).strip(' |·')


def label(key, who, t):
    t = clean(t)
    if key == 'ovr':
        t = re.sub(r'^овр(?: шоу)?\s*:\s*', '', t, flags=re.I)
        t = t[:1].upper() + t[1:]
    if key == 'tnt':   # номер выпуска — ближе к началу, иначе на экране обрезается
        t = re.sub(r'^([^:|]+): ([^|]+?) \| (\d+ выпуск)', r'\1: \3 | \2', t)
    return who + ' · ' + t if who and who not in t else t


def add_shows(d, get):
    n = 0
    for key, (lists, skip, cap) in SHOWS.items():
        if key not in d: continue
        e = d[key]['e']; have = {x[0] for x in e}; new = []
        for pl, who in lists:
            for vid, t in get(pl) or []:
                if len(vid) != 11 or vid in have or not clean(t) or t in ('Private video', 'Deleted video'): continue
                if skip and re.search(skip, t, re.I): continue
                have.add(vid); new.append([vid, label(key, who, t)])
        d[key]['e'] = new + e
        if cap: d[key]['e'] = d[key]['e'][:cap]
        n += len(new)
        for x in new: print('+', key, *x)
    return n


def num(t):
    """(сезон, первая серия) из подписи «2 сезон · 5-6 серии»; финал без номера — в конце сезона."""
    s = re.match(r'(\d+) сезон', t); m = re.search(r'·\s*(\d+)', t)
    return int(s.group(1)) if s else 1, int(m.group(1)) if m else 999


def add_series(d, get):
    n = 0
    for vid, t in reversed(get(SERIALS) or []):
        m = re.match(r'\s*(.+?)\s*[:|]\s*(\d+)\s*сезон\s*[|:·]\s*(.+)$', clean(t), re.I)
        if not m or not re.search(r'сери|финал', m.group(3), re.I) or re.search(r'все серии', t, re.I): continue
        key = next((k for k, r in SERIES.items() if re.fullmatch(r, m.group(1), re.I)), None)
        if not key or key not in d: continue
        e = d[key]['e']; ep = re.sub(r'\s*\|\s*', ' · ', m.group(3)).lower()
        lab = '%d сезон · %s' % (int(m.group(2)), ep); k = num(lab)
        if any(x[0] == vid or x[1] == lab or (k[1] != 999 and num(x[1]) == k) for x in e): continue
        old = [num(x[1]) for x in e]
        # последняя серия сезона часто подписана просто «финал»: добор старых серий не нужен, берём только то, что новее
        if k <= max((s, 0 if p == 999 else p) for s, p in old) or any(s == k[0] and p == 999 for s, p in old): continue
        e.append([vid, lab]); n += 1
        print('+', key, vid, lab)
    return n


if __name__ == '__main__':
    d = json.load(open(FILE, encoding='utf-8')); was = {k: len(v['e']) for k, v in d.items()}
    n = add_shows(d, feed) + add_series(d, feed)
    assert all(len(d[k]['e']) >= min(was[k], (SHOWS.get(k) or (0, 0, 0))[2] or was[k]) for k in was)
    print('новых роликов:', n)
    if n: open(FILE, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
