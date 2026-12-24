# Страницы «Декларация доступности»: отдельная страница на каждом языке сайта (13.12, Марк).
# Текст берётся из texts.json (T[язык].ST); где перевода нет — английский текст, как было на сайте.
import json, html, hashlib, base64, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
X = json.load(open(os.path.join(HERE, 'texts.json'), encoding='utf-8'))['T']
D = {'en': X['en']['ST'], 'L': {l: {'st': t.get('ST'), 'd': t['d']} for l, t in X.items()}}
from privacy_build import CSS, BACK  # тот же вид, что у политики конфиденциальности
meta = {}
for l, v in D['L'].items():
    st = v['st'] or D['en']; lang = l if v['st'] else 'en'; d = v['d'] if v['st'] else 'ltr'
    body = '\n'.join('<h2>%s</h2>\n<p>%s</p>' % (html.escape(h), html.escape(p)) for h, p in st['items'])
    page = ('<!DOCTYPE html>\n<html lang="%s" dir="%s">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            '<title>%s — Lupo Player</title>\n<link rel="icon" type="image/png" href="/s/favicon.png">\n<style>%s</style>\n</head>\n<body>\n<main>\n'
            '<div class="top"><a href="/"><img src="/s/logo.png" alt="Lupo Player" width="96" height="36"></a><a href="/" lang="%s">%s</a></div>\n<h1>%s</h1>\n%s\n</main>\n</body>\n</html>\n') % (
        lang, d, html.escape(st['t']), CSS, l, html.escape(BACK[l]), html.escape(st['t']), body)
    open(os.path.join(HERE, 'accessibility', l + '.html'), 'w', encoding='utf-8').write(page)
    meta[l] = hashlib.sha256(page.encode()).hexdigest()
json.dump({'sha': meta}, open(os.path.join(HERE, 'accessibility', 'meta.json'), 'w'), indent=1)
print(len(meta))
