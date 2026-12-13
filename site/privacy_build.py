# Страницы политики конфиденциальности на сайте: из PRIVACY.md — отдельная страница на каждом языке (13.12, Марк)
import re, html, hashlib, base64, json, os
HERE = os.path.dirname(os.path.abspath(__file__))
md = open(os.path.join(HERE, '..', 'PRIVACY.md'), encoding='utf-8').read()
NAMES = {'English':'en','Русский':'ru','עברית':'he','Français':'fr','العربية':'ar','Italiano':'it','日本語':'ja','한국어':'ko','中文':'zh',
         'Українська':'uk','Български':'bg','Čeština':'cs','Polski':'pl','Қазақша':'kk','Oʻzbekcha':'uz'}
TITLE = {'en':'Privacy Policy','ru':'Политика конфиденциальности','he':'מדיניות פרטיות','fr':'Politique de confidentialité','ar':'سياسة الخصوصية',
         'it':'Informativa sulla privacy','ja':'プライバシーポリシー','ko':'개인정보 처리방침','zh':'隐私政策','uk':'Політика конфіденційності',
         'bg':'Политика за поверителност','cs':'Zásady ochrany osobních údajů','pl':'Polityka prywatności','kk':'Құпиялылық саясаты','uz':'Maxfiylik siyosati'}
BACK = {'en':'Back to the site','ru':'Вернуться на сайт','he':'חזרה לאתר','fr':'Retour au site','ar':'العودة إلى الموقع','it':'Torna al sito',
        'ja':'サイトに戻る','ko':'사이트로 돌아가기','zh':'返回网站','uk':'Повернутися на сайт','bg':'Обратно към сайта','cs':'Zpět na web',
        'pl':'Powrót do strony','kk':'Сайтқа оралу','uz':'Saytga qaytish'}
CSS = ("body{margin:0;background:#04051A;color:#F4F5FF;font:400 18px/1.65 system-ui,-apple-system,'Segoe UI',Roboto,Arial,'Noto Sans',sans-serif}"
       "main{max-width:860px;margin:0 auto;padding:28px 22px 60px}a{color:#22E6FF}a:focus-visible{outline:3px solid #22E6FF;outline-offset:3px}"
       "h1{font-size:clamp(26px,4vw,36px);line-height:1.15;margin:18px 0 8px}h2{font-size:20px;margin:26px 0 6px}p{margin:0 0 12px;color:#D7DAF2}"
       ".top{display:flex;align-items:center;justify-content:space-between;gap:12px}.top img{height:36px;width:auto}.ed{color:#BCC0DE;font-size:15px}")
def main():
    parts = re.split(r'^## (.+)$', md, flags=re.M)
    meta = {}
    for i in range(1, len(parts), 2):
        name = parts[i].strip(); l = NAMES.get(name)
        if not l: continue
        body = re.sub(r'<a id="[a-z]+"></a>\s*', '', parts[i + 1]).strip().strip('-').strip()
        blocks = [b.strip() for b in re.split(r'\n\s*\n', body) if b.strip() and b.strip() != '---']
        out = []
        for k, b in enumerate(blocks):
            lines = [x.rstrip() for x in b.split('\n')]
            if k == 0: out.append('<p class="ed">' + html.escape(lines[0].strip()) + '</p>'); lines = lines[1:]
            if not lines: continue
            if re.match(r'^(\d+|[A-Z]\d*)\.\s', lines[0].strip()) and len(lines[0]) < 120:
                out.append('<h2>' + html.escape(lines[0].strip()) + '</h2>'); lines = lines[1:]
            if lines: out.append('<p>' + '<br>'.join(html.escape(x.strip()) for x in lines) + '</p>')
        d = 'rtl' if l in ('he', 'ar') else 'ltr'
        page = ('<!DOCTYPE html>\n<html lang="%s" dir="%s">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
                '<title>%s — Lupo Player</title>\n<meta name="robots" content="index,follow">\n<link rel="icon" type="image/png" href="/s/favicon.png">\n<style>%s</style>\n</head>\n<body>\n<main>\n'
                '<div class="top"><a href="/"><img src="/s/logo.png" alt="Lupo Player" width="96" height="36"></a><a href="/">%s</a></div>\n<h1>%s</h1>\n%s\n</main>\n</body>\n</html>\n') % (
            l, d, html.escape(TITLE[l]), CSS, html.escape(BACK[l]), html.escape(TITLE[l]), '\n'.join(out))
        open(os.path.join(HERE, 'privacy', l + '.html'), 'w', encoding='utf-8').write(page)
        meta[l] = hashlib.sha256(page.encode()).hexdigest()
    csp = "default-src 'none'; img-src 'self'; style-src 'sha256-" + base64.b64encode(hashlib.sha256(CSS.encode()).digest()).decode() + "'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    json.dump({'csp': csp, 'sha': meta}, open(os.path.join(HERE, 'privacy', 'meta.json'), 'w'), indent=1)
    print(len(meta), csp)

if __name__ == '__main__':
    main()
