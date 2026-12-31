// Собирает игру в один HTML-файл, который открывается двойным щелчком, без сервера и интернета.
// Запуск из папки игры: node tools/build-single.mjs [куда.html]
// Модули не склеиваются и не сжимаются: каждый кладётся в карту импорта целиком, как есть.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'Последняя верста.html'));
const read = p => readFileSync(join(root, p), 'utf8');
const id = abs => '~/' + relative(root, abs).split(sep).join('/');
const IMPORT = /((?:^|[\s;])(?:import|export)\s+(?:[\w*${}\s,]+?\s+from\s+)?)(['"])(\.{1,2}\/[^'"]+)\2/g;

const mods = new Map();
function take(abs) {
  const key = id(abs);
  if (mods.has(key)) return key;
  mods.set(key, null); // занято: модули ссылаются друг на друга по кругу
  const code = readFileSync(abs, 'utf8').replace(IMPORT, (m, head, q, spec) => head + q + take(resolve(dirname(abs), spec)) + q);
  mods.set(key, code);
  return key;
}
const entry = take(join(root, 'js/main.js'));

const imports = Object.fromEntries([...mods].map(([k, code]) => [k, 'data:text/javascript;base64,' + Buffer.from(code, 'utf8').toString('base64')]));
const put = (html, from, to) => { if (html.split(from).length !== 2) throw new Error('В index.html не нашлась строка: ' + from); return html.split(from).join(to); };

let html = read('index.html');
for (const css of ['css/font.css', 'css/style.css']) html = put(html, `<link rel="stylesheet" href="${css}">`, `<style>\n${read(css)}\n</style>`);
html = put(html, '<link rel="modulepreload" href="vendor/three.module.min.js">', `<!-- Three.js r170:\n${read('vendor/three.LICENSE.txt').replace(/--/g, '- -').trim()}\n-->`);
html = put(html, '<script type="module" src="js/main.js"></script>', `<script type="importmap">${JSON.stringify({ imports })}</script>\n<script type="module">import ${JSON.stringify(entry)};</script>`);

const left = [...mods].filter(([, c]) => /(?:from|import)\s*\(?\s*['"]\.{1,2}\//.test(c)).map(([k]) => k);
if (left.length) throw new Error('Остались относительные импорты: ' + left.join(', '));
writeFileSync(out, html);
console.log(`${out}\nмодулей: ${mods.size}, размер: ${(Buffer.byteLength(html) / 1048576).toFixed(1)} МБ`);
