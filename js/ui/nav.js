// Навигатор: карта по ходу движения, маршрут, ближайший поворот, остаток пути.
import { eachTextPixel, textWidth } from '../font.js';
import { clamp, wrapAngle, damp } from '../util.js';

export const NW = 116, NH = 122, TOP = 25, BOT = 13;
export const STREET = { tract: 'Тракт', coast: 'Береговая', factory: 'Заводская', ice: 'Зимник', serp: 'Серпантин', forest: 'Лесная дорога', rail: 'К полустанку', dacha: 'Дачная дорога', lake: 'Озёрная тропа', object: 'К «Объекту»', kordon: 'К кордону', cut: 'Просека', south: 'Южный просёлок', lakeway: 'К озеру', ridge: 'Верхняя дорога', down: 'Спуск', last: 'Дальше 47-й' };
export const street = id => STREET[id] || 'Подъезд';
export const dist = m => m > 950 ? (m / 1000).toFixed(1).replace('.', ',') + ' км' : Math.max(0, m < 30 ? Math.round(m / 5) * 5 : Math.round(m / 10) * 10) + ' м';
export const px = (g, s, x, y, c, k = 1) => { g.fillStyle = c; eachTextPixel(s, Math.round(x), Math.round(y), (a, b) => g.fillRect(a, b, k, k), k); };
const fit = (s, w) => { if (textWidth(s) <= w) return s; while (s.length > 1 && textWidth(s + '…') > w) s = s.slice(0, -1); return s.trimEnd() + '…'; };
const line = (g, x0, y0, x1, y1, w) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0, h = w >> 1; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; g.fillRect(Math.round(x0 + (x1 - x0) * t) - h, Math.round(y0 + (y1 - y0) * t) - h, w, w); } };

// ближайший поворот и остаток: {left, turn: -1 вправо | 1 влево | 0 прямо | 2 разворот | 3 финиш | 4 вернуться на дорогу, at, name}
export function guide(G) {
  const r = G.route, m = G.mainMark, c = G.camPos(); if (!m) return null; const direct = Math.hypot(m.x - c.x, m.z - c.z), head = G.player.mode === 'drive' ? G.truck.yaw : wrapAngle(G.player.yaw + Math.PI);
  if (!r || !r.path || r.path.length < 3) return { left: direct, turn: 3, at: direct, name: m.n || 'Цель', b: 0 }; const P = r.path, n = P.length; let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = (P[i][0] - c.x) ** 2 + (P[i][1] - c.z) ** 2; if (d < bd) { bd = d; b = i; } } bd = Math.sqrt(bd);
  const D = [0]; for (let i = b + 1; i < n; i++) D.push(D[D.length - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const len = D[D.length - 1], tail = Math.hypot(m.x - P[n - 1][0], m.z - P[n - 1][1]), left = len + bd + tail; const back = (i, l) => { let j = i, s = 0; while (j > 0 && s < l) { s += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]); j--; } return j; }, fwd = (i, l) => { let j = i, s = 0; while (j < n - 1 && s < l) { s += Math.hypot(P[j][0] - P[j + 1][0], P[j][1] - P[j + 1][1]); j++; } return j; }, dir = (i, j) => Math.atan2(P[j][0] - P[i][0], P[j][1] - P[i][1]);
  if (bd > 26) return { left, turn: 4, at: bd, name: street(P[b][2]), b, to: P[b] };
  if (G.player.mode === 'drive' && len > 30) { const j = fwd(b, 16), a = Math.abs(wrapAngle(dir(b, j) - head)); if (a > 2.1) return { left, turn: 2, at: 0, name: street(P[b][2]), b }; }
  for (let i = b; i < n - 2; i++) { if (P[i][2] === P[i + 1][2]) continue; let e = i + 1; while (e < n - 2 && Math.hypot(P[e][0] - P[i][0], P[e][1] - P[i][1]) < 9) e++; const p = back(i, 13), q = fwd(e, 13); if (q === e) break; const a = wrapAngle(dir(e, q) - dir(p, Math.max(i, p + 1))); if (Math.abs(a) > .42) return { left, turn: a > 0 ? 1 : -1, sharp: Math.abs(a) > 2.1, at: D[Math.max(0, i - b)] + (i === b ? 0 : bd * .5), name: street(P[Math.min(n - 1, e + 1)][2]), b }; }
  return { left, turn: 3, at: left, name: m.n || 'Цель', b };
}

const ARW = { // 13×13
  1: '....#......../...##......../..###......../.#########.../..#########../...##...###../....#....##../.........##../.........##../.........##../.........##../.........##../.............',
  0: '......#....../.....###...../....#####..../...#######.../..#########../.....###...../.....###...../.....###...../.....###...../.....###...../.....###...../.....###...../.............',
  2: '...######..../..########.../..##....##.../..##....##.../..##....##.../..##....##.../..##....##.../..##....##.../..##...######/..##....####./..##.....##../..##........./.............',
  3: '..##........./..########.../..#########../..########.../..#########../..########.../..##........./..##........./..##........./..##........./..##........./..##........./.............',
  4: '.....###...../.....###...../.....###...../............./.....###...../.....###...../.....###...../.....###...../............./............./#############/............./#############',
}; ARW[-1] = ARW[1].split('/').map(r => [...r].reverse().join('')).join('/');
export function arrow(g, t, x, y, c, k = 1) { g.fillStyle = c; (ARW[t] || ARW[0]).split('/').forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') g.fillRect(x + i * k, y + j * k, k, k); }); }

export class Nav {
  constructor(ui, cv) { this.ui = ui; this.cv = cv; this.g = cv.getContext('2d'); this.t = 0; this.z = 1.5; this.said = ''; }
  reset() { this.nodes = null; }
  prep() {
    const G = this.ui.G, m = G.map; this.nodes = Object.keys(m.roads).filter(i => !m.roads[i].hidden).map(id => { const R = m.roads[id], P = R.pts; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); } return { id, P, x0, x1, z0, z1, w: id === 'tract' ? 5 : R.drive ? 2 : 4 }; });
    this.box = G.cols.all.filter(c => c.box && c.hx * c.hz > 5 && c.y1 - c.y0 > 2.5 && !c.step); this.hid = m.roads.last.hidden;
  }
  update(dt) {
    const G = this.ui.G, mode = this.ui.set.nav === undefined ? 1 : this.ui.set.nav, P = G.player, m = G.mainMark, c = G.camPos(); const show = mode > 0 && !G.summer && !G.boxed && !G.acting && P.mode !== 'room' && (P.mode === 'drive' || (m && Math.hypot(m.x - c.x, m.z - c.z) > 25)); if (show !== this.on) { this.on = show; this.cv.parentNode.classList.toggle('off', !show); } if (!show) return; this.t -= dt; if (this.t > 0) return; this.t = .08; this.draw(G, mode, c);
  }
  draw(G, mode, c) {
    const g = this.g, W = NW, H = NH, drive = G.player.mode === 'drive', q = guide(G), T = G.truck, head = drive ? T.yaw : wrapAngle(G.player.yaw + Math.PI); if (!this.nodes || this.hid !== G.map.roads.last.hidden) this.prep();
    const far = mode === 2; this.z = damp(this.z, (far ? 3.6 : drive ? 1.15 + Math.min(1, Math.abs(T.speed) * .045) : .8), 2.2, .08); this.h = this.h === undefined ? head : this.h + wrapAngle(head - this.h) * .45; const z = this.z, my = TOP + (H - TOP - BOT) * .66, sn = Math.sin(this.h), cs = Math.cos(this.h), X = (x, y) => W / 2 - ((x - c.x) * cs - (y - c.z) * sn) / z, Y = (x, y) => my - ((x - c.x) * sn + (y - c.z) * cs) / z, R = 95 * z;
    g.globalAlpha = 1; g.fillStyle = '#1b1f24'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.rect(2, TOP, W - 4, H - TOP - BOT); g.clip();
    // вода и рельеф не нужны, нужны дома: по ним узнают место
    g.fillStyle = '#343a41'; for (const b of this.box) { if (!b.on || Math.abs(b.x - c.x) > R || Math.abs(b.z - c.z) > R) continue; const s = Math.max(2, Math.round(Math.min(b.hx, b.hz) * 1.7 / z)); g.fillRect(Math.round(X(b.x, b.z) - s / 2), Math.round(Y(b.x, b.z) - s / 2), s, s); }
    const L = this.nodes.filter(r => r.x1 > c.x - R && r.x0 < c.x + R && r.z1 > c.z - R && r.z0 < c.z + R); const st = far ? 4 : 1; for (const k of [0, 1]) for (const r of L) { const w = Math.max(1, Math.round(r.w / (far ? 2 : 1)) + (k ? 0 : 2)); if (far && r.w === 2) continue; g.fillStyle = k ? (r.id === 'tract' ? '#8d9499' : '#656c73') : '#121519'; let a = null; for (let i = 0; i < r.P.length; i += st) { const p = r.P[Math.min(i, r.P.length - 1)]; if (Math.abs(p.x - c.x) > R || Math.abs(p.z - c.z) > R) { a = null; continue; } const x = X(p.x, p.z), y = Y(p.x, p.z); if (a) line(g, a[0], a[1], x, y, w); a = [x, y]; } }
    const rt = G.route, m = G.mainMark; if (rt && rt.path && q) { g.fillStyle = '#e0a55a'; let a = [W / 2, my]; for (let i = q.b; i < rt.path.length; i++) { const p = rt.path[i]; if (Math.abs(p[0] - c.x) > R || Math.abs(p[1] - c.z) > R) { a = null; if (i > q.b + 200) break; continue; } const x = X(p[0], p[1]), y = Y(p[0], p[1]); if (a && (i > q.b || q.turn === 4)) line(g, a[0], a[1], x, y, far ? 2 : 3); a = [x, y]; } }
    for (const k of G.marks) { let x = X(k.x, k.z), y = Y(k.x, k.z); const out = x < 9 || x > W - 9 || y < TOP + 8 || y > H - BOT - 8; if (out && !k.main) continue; if (out) { const dx = x - W / 2, dy = y - my, s = Math.min(dx ? ((dx > 0 ? W - 9 : 9) - W / 2) / dx : 9, dy ? ((dy > 0 ? H - BOT - 8 : TOP + 8) - my) / dy : 9); x = W / 2 + dx * s; y = my + dy * s; } const im = this.ui.icImg(k.ic || 'target'); if (im) g.drawImage(im, Math.round(x) - 6, Math.round(y) - 6); }
    for (const [s, col] of [[7, '#0d0f12'], [5, '#f2efe6']]) { g.fillStyle = col; for (let i = 0; i < s; i++) { const w = i * 2 + 1 - (i > s - 2 ? 0 : 0); g.fillRect(Math.round(W / 2 - i * .8), Math.round(my) - s + i * 2 - (s === 7 ? 1 : 0), Math.round(w * .8) || 1, 2); } }
    { const a = this.h, x = W - 11, y = TOP + 9; g.fillStyle = '#12151a'; g.fillRect(x - 6, y - 6, 13, 13); g.fillStyle = '#c5635a'; line(g, x, y, x - Math.sin(Math.PI - a) * 5, y - Math.cos(Math.PI - a) * 5, 2); g.fillStyle = '#dedbd3'; g.fillRect(x, y, 1, 1); } g.restore();
    g.fillStyle = '#2b3037'; g.fillRect(2, 2, W - 4, TOP - 3); g.fillRect(2, H - BOT + 1, W - 4, BOT - 3);
    if (q) {
      const warn = q.turn !== 3 && q.at < 45, col = warn ? '#ffd08a' : '#f2efe6'; arrow(g, q.turn, 6, 6, col); if (q.turn === 4) { px(g, 'На дорогу', 25, 3, col); px(g, dist(q.at), 25, 13, '#a0a5a8'); } else if (q.turn === 2) { px(g, 'Разворот', 25, 3, col); px(g, fit(q.name, W - 30), 25, 13, '#a0a5a8'); } else { px(g, (q.turn === 3 ? '' : q.at < 12 ? 'Сейчас' : dist(q.at)) || dist(q.left), 25, 3, col); px(g, fit(q.name, W - 30), 25, 13, '#a0a5a8'); }
      const v = drive ? 9.5 : 2.4, mn = Math.max(1, Math.round(q.left / v / 60)); px(g, dist(q.left), 5, H - BOT + 1, '#dedbd3'); const s = '~' + mn + ' мин'; px(g, s, W - 5 - textWidth(s), H - BOT + 1, '#a0a5a8');
      const key = q.turn + q.name; if (drive && (q.turn === 1 || q.turn === -1) && q.at < 70 && this.said !== key) { this.said = key; G.sfx.nav && G.sfx.nav(q.turn); } if (q.at > 110) this.said = '';
    } else { px(g, 'Цели нет', 8, 3, '#dedbd3'); px(g, 'G: телефон', 8, 13, '#a0a5a8'); }
    g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, 1); g.fillRect(0, H - 1, W, 1); g.fillRect(0, 0, 1, H); g.fillRect(W - 1, 0, 1, H); g.fillStyle = '#4b525a'; g.fillRect(1, 1, W - 2, 1); g.fillRect(1, H - 2, W - 2, 1); g.fillRect(1, 1, 1, H - 2); g.fillRect(W - 2, 1, 1, H - 2);
  }
}
