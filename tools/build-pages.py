"""Собирает docs/ — сайт игры для GitHub Pages: ставится на телефон и работает без интернета.
Запуск из папки игры: python3 tools/build-pages.py"""
import hashlib, json, os, re, shutil
from PIL import Image
from make_icon import NIGHT, cat, snow

root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
out = os.path.join(root, 'docs')
os.makedirs(out, exist_ok=True)
for d in ('css', 'js', 'vendor'):
    shutil.copytree(os.path.join(root, d), os.path.join(out, d), dirs_exist_ok=True)
shutil.copy(os.path.join(root, 'web', 'pwa.js'), out)
shutil.copy(os.path.join(root, 'web', 'privacy.html'), out)

def icon(px, side, seed):
    """side — сторона холста в клетках; чем больше, тем шире поля вокруг кота."""
    I = Image.new('RGBA', (side, side), NIGHT); I.alpha_composite(snow(side, side * side // 60, seed))
    I.alpha_composite(cat(), ((side - 32) // 2, (side - 32) // 2)); return I.convert('RGB').resize((px, px), Image.NEAREST)
icon(192, 36, 7).save(os.path.join(out, 'icon-192.png'))
icon(512, 36, 7).save(os.path.join(out, 'icon-512.png'))
icon(512, 46, 3).save(os.path.join(out, 'icon-mask.png'))
icon(180, 36, 7).save(os.path.join(out, 'apple-touch-icon.png'))

manifest = {'id': './', 'name': 'Последняя верста', 'short_name': 'Верста', 'description': 'Зимняя игра про доставку', 'lang': 'ru',
            'start_url': './?app', 'scope': './', 'display': 'fullscreen', 'orientation': 'landscape', 'background_color': '#0b0c0e', 'theme_color': '#0b0c0e',
            'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'}, {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png'},
                      {'src': 'icon-mask.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'}]}
json.dump(manifest, open(os.path.join(out, 'manifest.webmanifest'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

html = open(os.path.join(root, 'index.html'), encoding='utf-8').read()
html, n = re.subn(r'<meta name="claude:search"[^>]*>\n', '', html); assert n == 1
def put(mark, text):
    global html
    assert html.count(mark) == 1, mark
    html = html.replace(mark, text + mark)
put('<link rel="stylesheet" href="css/font.css">', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n'
    '<link rel="apple-touch-icon" href="apple-touch-icon.png">\n<meta name="mobile-web-app-capable" content="yes">\n'
    '<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black">\n')
put('<script type="module" src="js/main.js"></script>', '<script src="pwa.js"></script>\n')
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
open(os.path.join(out, '.nojekyll'), 'w').close()

files = sorted(os.path.relpath(os.path.join(d, f), out).replace(os.sep, '/') for d, _, fs in os.walk(out) for f in fs if f not in ('sw.js', '.nojekyll'))
h = hashlib.sha256()
for f in files:
    h.update(f.encode()); h.update(open(os.path.join(out, f), 'rb').read())
listed = json.dumps(['./'] + [f for f in files if f != 'index.html'])
open(os.path.join(out, 'sw.js'), 'w', encoding='utf-8').write(f"""// Держит игру на телефоне: открывается сразу и без интернета.
const V = 'versta-{h.hexdigest()[:10]}', FILES = {listed};
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, {{ cache: 'reload' }})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('versta-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {{
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' && !u.pathname.endsWith('.html') ? './' : e.request, {{ ignoreSearch: true }})) || fetch(e.request)));
}});
""")
print(f'docs/: файлов {len(files) + 2}, {sum(os.path.getsize(os.path.join(out, f)) for f in files) / 1048576:.1f} МБ')
