// Карта маршрутника: рисуется один раз по рельефу и дорогам, поверх — метки.
import { Px } from '../gfx/px.js';
import { hash2, clamp, fbm } from '../util.js';
import { S, PLACES } from '../world/map.js';
import { eachTextPixel, textWidth } from '../font.js';
import { iconURL } from './icons.js';

export const MW = 260, MH = 234, MS = 8, X0 = -1040, Z0 = -936;
export const mx = x => (x - X0) / MS, mz = z => (z - Z0) / MS;
const TREE = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]];
export function baseMap(map, cols, opt = {}) {
  const p = new Px(MW, MH), H = (i, j) => map.height(clamp(X0 + i * MS + 4, -1020, 1020), clamp(Z0 + j * MS + 4, -1020, 1020));
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const x = X0 + i * MS + 4, z = Z0 + j * MS + 4, h = H(i, j), s = map.surface(clamp(x, -1020, 1020), clamp(z, -1020, 1020)); let c;
    if (s === S.ICE || s === S.ICEROAD || s === S.BLACKICE) c = (i * 3 + j * 2 + Math.round(Math.sin(i * .3) * 2)) % 13 < 1 ? 0x9db7c4 : 0xb4c9cd; else { const sh = (H(i + 1, j + 1) - h) * .9, k = (hash2(i, j, 4) - .5) * .5; c = sh + k > 1.6 ? 0xf8ecc8 : sh + k < -1.6 ? 0xd6c08a : 0xead9a8; if (Math.floor(h / 10) !== Math.floor(H(i + 1, j) / 10) || Math.floor(h / 10) !== Math.floor(H(i, j + 1) / 10)) c = sh < 0 ? 0xc0a368 : 0xcfb67c; } p.put(i, j, c); }
  // берег
  for (let j = 1; j < MH - 1; j++) for (let i = 1; i < MW - 1; i++) { const w = c => c === 0x9db7c4 || c === 0xb4c9cd; if (w(p.get(i, j)) && (!w(p.get(i + 1, j)) || !w(p.get(i, j + 1)) || !w(p.get(i - 1, j)) || !w(p.get(i, j - 1)))) p.put(i, j, 0x6d8da0); }
  for (let j = 2; j < MH - 4; j += 4) for (let i = 2; i < MW - 4; i += 4) { const a = i + (hash2(i, j, 1) * 3 | 0), b = j + (hash2(i, j, 2) * 3 | 0), x = X0 + a * MS, z = Z0 + b * MS; if (Math.abs(x) > 1000 || map.surface(x, z) !== S.SNOW || map.roadDist(x, z) < 26 || H(a, b) > 74 || fbm(x / 160, z / 160, 3, 5) < .43 || hash2(i, j, 9) < .3) continue; for (const [u, v] of TREE) p.put(a + u, b + v, v === 2 ? 0x7a5036 : 0x6f8f5c); }
  // дороги: тёмная подложка и светлое полотно
  const line = (pts, c, w) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4)); for (let k = 0; k < n; k++) { const x = Math.floor(mx(a.x + (b.x - a.x) * k / n)), y = Math.floor(mz(a.z + (b.z - a.z) * k / n)); p.rect(x - (w >> 1), y - (w >> 1), w, w, c); } } };
  const rl = map.railway.pts; for (let i = 0; i < rl.length; i++) { const x = Math.floor(mx(rl[i].x)), y = Math.floor(mz(rl[i].z)); p.put(x, y, 0x4a3a34); if (i % 5 === 0) { p.put(x, y - 1, 0x4a3a34); p.put(x, y + 1, 0x4a3a34); } }
  const R = Object.entries(map.roads).filter(([, r]) => !r.hidden); for (const [id, r] of R) line(r.pts, 0x8a5a34, id === 'tract' ? 4 : r.drive ? 1 : 3); for (const [id, r] of R) if (!r.drive) line(r.pts, id === 'tract' ? 0xfff6d8 : id === 'ice' ? 0xe8f4f6 : 0xf6e6b8, id === 'tract' ? 2 : 1);
  for (const c of cols.all) if (c.box && c.hx * c.hz > 5 && c.y1 - c.y0 > 2.5 && c.on) { const x = Math.floor(mx(c.x)), y = Math.floor(mz(c.z)); if (p.get(x, y) !== 0x7e2022) p.rect(x, y, 2, 2, c.hx * c.hz > 40 ? 0x4a3a34 : 0x8c3a2c); }
  const q = PLACES.zavet; if (!opt.zavet) { const a = mx(q.x), b = mz(q.z); for (let y = -13; y < 14; y++) for (let x = -14; x < 15; x++) { const d = Math.hypot(x, y) + (fbm(x / 4 + 9, y / 4, 2, 3) - .5) * 9; if (d < 11 && (x + y) % 2 === 0) p.put(a + x, b + y, 0xf4ead0); else if (d >= 11 && d < 12.2) p.put(a + x, b + y, 0xd9c594); } }
  p.frame(0, 0, MW, MH, 0x8a5a34); p.frame(2, 2, MW - 4, MH - 4, 0xc9a56a); return p.tone(.42).canvas();
}
const LAB = { kromka: [2, 12], pristan: [14, -8], mayak: [0, 6], mill: [-24, -4], halt: [-6, 10], dachi: [4, -20], lake: [-22, 4], meteo: [-4, -16], kordon: [2, 5], object: [6, 2], end: [-22, -6], zavet: [-4, -14] };
const NAME = { kromka: 'Кромка', pristan: 'Пристань', mayak: 'Маяк', mill: 'Лесопилка', halt: 'Км 31', dachi: 'Дачи', lake: 'оз. Тихое', meteo: 'Метео', kordon: 'Кордон', object: 'Объект', end: '47', zavet: 'Заветная' };
export function label(g, s, x, y, c = '#381e21', halo = '#ece5d7') { const w = textWidth(s); x = Math.round(clamp(x - w / 2, 4, MW - w - 4)); y = Math.round(y); g.fillStyle = halo; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) eachTextPixel(s, x + a, y + b, (u, v) => g.fillRect(u, v, 1, 1)); g.fillStyle = c; eachTextPixel(s, x, y, (u, v) => g.fillRect(u, v, 1, 1)); }
const imgs = {}; const img = id => { if (!imgs[id]) { const i = new Image(); i.src = iconURL(id); imgs[id] = i; } return imgs[id].complete && imgs[id].naturalWidth ? imgs[id] : null; };
export function drawMap(cv, G, t) {
  if (!G.mapBase || G.mapZ !== !!G.st.story.done) { G.mapZ = !!G.st.story.done; G.mapBase = baseMap(G.map, G.cols, { zavet: G.mapZ }); } const g = cv.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(G.mapBase, 0, 0);
  const ch = G.st.story.ch; for (const id in LAB) { if (id === 'object' && ch < 5) continue; if (id === 'zavet' && !G.mapZ) continue; const P = PLACES[id]; label(g, NAME[id], mx(P.x) + LAB[id][0], mz(P.z) + LAB[id][1], id === 'end' ? '#88474a' : '#381e21'); } label(g, 'ЗАЛИВ', 60, 14, '#4f6368', '#b8c1bf'); label(g, 'С', MW - 14, 6, '#88474a'); g.fillStyle = '#88474a'; g.fillRect(MW - 14, 18, 1, 8); g.fillRect(MW - 15, 19, 3, 1); g.fillRect(MW - 16, 20, 5, 1);
  const rt = G.route; if (rt && rt.path) { let acc = 0; g.fillStyle = '#914947'; for (let i = 1; i < rt.path.length; i++) { const [ax, az] = rt.path[i - 1], [bx, bz] = rt.path[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6)); for (let k = 0; k < n; k++) { acc++; if ((acc + Math.floor(t * 5)) % 5 < 3) g.fillRect(Math.floor(mx(ax + (bx - ax) * k / n)), Math.floor(mz(az + (bz - az) * k / n)), 1, 1); } } }
  const pin = (x, z, ic, dy = -6) => { const im = img(ic); if (im) g.drawImage(im, Math.round(mx(x)) - 6, Math.round(mz(z)) + dy - 5); };
  const T = G.truck; if (!G.summer) pin(T.pos.x, T.pos.z, 'truck', 0); for (const m of G.marks) if (m.ic !== 'truck') pin(m.x, m.z, m.main && Math.sin(t * 6) > .6 ? 'flag' : m.ic || 'target');
  const c = G.camPos(), a = G.player.mode === 'drive' ? T.yaw : G.player.a, X = mx(c.x), Y = mz(c.z), fx = Math.sin(a), fz = Math.cos(a); for (const [s, col] of [[1.45, '#0e1013'], [1, Math.sin(t * 7) > 0 ? '#c4917b' : '#ac6b66']]) { g.fillStyle = col; for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) { const f = (x * fx + y * fz) / s, r = Math.abs(x * fz - y * fx) / s; if (f < 5 && f > -3 && r < (5 - f) * .48) g.fillRect(Math.round(X + x), Math.round(Y + y), 1, 1); } }
}
