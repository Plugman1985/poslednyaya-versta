// Карта: рельеф, дороги, поверхности. x — восток, z — юг, метры.
import { clamp, lerp, smooth, fbm, noise2, hash2, rng } from '../util.js';

export const HALF = 1024, CELL = 2, N = HALF * 2 / CELL + 1;
export const S = { SNOW: 0, TRACT: 1, ROAD: 2, ICE: 3, ICEROAD: 4, TRAIL: 5, YARD: 6, BLACKICE: 7, ROCK: 8, GRASS: 9 };

// Посёлки и точки: ровная площадка радиусом r на высоте y (blend — ширина склона)
export const PLACES = {
  kromka: { name: 'Кромка', x: -330, z: 262, r: 128, y: 15, blend: 70, yard: 0 },
  pristan: { name: 'Пристань', x: -128, z: -436, r: 52, y: 5, blend: 45 },
  mayak: { name: 'Маяк', x: -412, z: -806, r: 20, y: 6.5, blend: 46 },
  mill: { name: 'Лесопилка', x: 62, z: 640, r: 56, y: 17, blend: 45 },
  halt: { name: 'Полустанок «Км 31»', x: 330, z: 800, r: 40, y: 18, blend: 40 },
  dachi: { name: 'Дачи «Подснежник»', x: 612, z: 70, r: 82, y: 21, blend: 55 },
  lake: { name: 'Озеро Тихое', x: 455, z: 335, r: 0, y: 9, blend: 0 },
  meteo: { name: 'Метеостанция', x: -772, z: -128, r: 30, y: 92, blend: 40 },
  kordon: { name: 'Кордон', x: 196, z: -352, r: 30, y: 19, blend: 35 },
  object: { name: 'Объект «Камертон»', x: 862, z: -128, r: 54, y: 26, blend: 45 },
  end: { name: 'Верста 47', x: 716, z: -560, r: 14, y: 24, blend: 30 },
  zavet: { name: 'Заветная', x: 872, z: -838, r: 62, y: 28, blend: 45 },
};

export const ROADS = {
  tract: { w: 4.2, surf: S.TRACT, tex: 'road_tract', tile: 9, pts: [[-985, 722], [-900, 668], [-800, 612], [-700, 540], [-620, 440], [-530, 352], [-430, 288], [-330, 262], [-240, 244], [-150, 214], [-50, 172], [45, 142], [150, 108], [240, 52], [306, -20], [336, -100], [358, -190], [384, -280], [450, -372], [530, -440], [620, -496], [700, -548], [716, -560]] },
  coast: { w: 3.2, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[-330, 262], [-326, 190], [-312, 110], [-270, 20], [-222, -70], [-206, -170], [-180, -270], [-150, -350], [-132, -410], [-126, -446]] },
  factory: { w: 3, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[-240, 244], [-226, 300], [-244, 352], [-300, 378], [-372, 370], [-420, 334], [-430, 288]] },
  ice: { w: 3.6, surf: S.ICEROAD, tex: 'road_ice', tile: 8, pts: [[-126, -446], [-140, -490], [-190, -552], [-268, -640], [-350, -716], [-404, -768], [-412, -786]] },
  serp: { w: 3, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[-530, 352], [-590, 290], [-660, 240], [-730, 200], [-752, 158], [-712, 124], [-640, 112], [-582, 84], [-574, 40], [-620, 8], [-694, 4], [-770, -8], [-832, -40], [-846, -90], [-812, -122], [-776, -126]] },
  forest: { w: 3, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[45, 142], [66, 220], [44, 310], [22, 400], [52, 490], [76, 560], [62, 640]] },
  rail: { w: 3, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[62, 640], [110, 700], [190, 742], [270, 768], [330, 788]] },
  dacha: { w: 3, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [[306, -20], [390, -28], [470, -2], [540, 40], [612, 70], [664, 60]] },
  lake: { w: 2.8, surf: S.TRAIL, tex: 'road_trail', tile: 8, pts: [[612, 70], [628, 150], [612, 230], [590, 310], [592, 400], [560, 490], [500, 570], [430, 650], [370, 730], [330, 788]] },
  object: { w: 2.8, surf: S.TRAIL, tex: 'road_trail', tile: 8, pts: [[664, 60], [730, 40], [790, 0], [826, -60], [858, -112]] },
  kordon: { w: 2.8, surf: S.TRAIL, tex: 'road_trail', tile: 8, pts: [[384, -280], [320, -306], [256, -336], [196, -352]] },
  cut: { w: 2.6, surf: S.TRAIL, tex: 'road_trail', tile: 8, pts: [[196, -352], [120, -374], [40, -372], [-40, -404], [-90, -432], [-126, -446]] },
  // просёлки: чтобы от Кромки до лесопилки, озера и метео не ехать в объезд. Точка [дорога, s] — съезд с готовой дороги
  south: { w: 3, link: 1, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [['factory', 58], [-182, 372], [-112, 442], [-32, 486], ['forest', 363]] },
  lakeway: { w: 3, link: 1, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [['forest', 363], [150, 490], [250, 486], [350, 480], [450, 472], [530, 446], ['lake', 337]] },
  ridge: { w: 3, link: 1, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [['dacha', 169], [464, -60], [432, -120], [396, -162], ['tract', 1704]] },
  down: { w: 3, link: 1, surf: S.ROAD, tex: 'road_small', tile: 8, pts: [['serp', 495], [-520, 100], [-450, 122], [-380, 104], ['coast', 218]] },
  last: { w: 3.4, surf: S.TRAIL, tex: 'road_trail', tile: 8, hidden: true, pts: [[716, -560], [772, -612], [806, -676], [812, -744], [836, -800], [872, -838]] },
};
// железная дорога (насыпь)
export const RAILWAY = { w: 2.6, pts: [[-1040, 960], [-700, 935], [-300, 890], [0, 850], [200, 826], [330, 816], [480, 812], [700, 830], [1040, 880]] };

// Сплайн Катмулла—Рома, шаг ~step м
export function spline(pts, step = 3) {
  const out = [], n = pts.length;
  const P = i => pts[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(2, Math.round(L / step));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; const f = a => .5 * (2 * p1[a] + (p2[a] - p0[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (3 * p1[a] - p0[a] - 3 * p2[a] + p3[a]) * t3); out.push({ x: f(0), z: f(1) }); }
  }
  out.push({ x: pts[n - 1][0], z: pts[n - 1][1] });
  let s = 0; out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; });
  out.forEach((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.dx = (b.x - a.x) / l; p.dz = (b.z - a.z) / l; });
  return out;
}

const coast = x => (x < 200 ? -505 : -505 - (x - 200) * 1.25) + (fbm(x / 130, 3.3, 3, 5) - .5) * 60;
export const LAKE = { x: 455, z: 335, r: 112, y: 9 };
export const lakeR = (x, z) => { const a = Math.atan2(z - LAKE.z, x - LAKE.x); return LAKE.r * (1 + .16 * Math.sin(a * 2 + 1) + .09 * Math.sin(a * 5) + .05 * Math.sin(a * 9 + 2)); };

function baseHeight(x, z) {
  let h = 20 + (fbm(x / 330, z / 330, 4, 1) - .5) * 58 + (fbm(x / 80, z / 80, 3, 9) - .5) * 11 + (noise2(x / 17, z / 17, 4) - .5) * 1.1;
  h = Math.max(h, 6 + (h - 6) * .3);
  const md = ((x + 785) ** 2 + (z + 105) ** 2) / (2 * 185 * 185); h += 84 * Math.exp(-md) * (1 + (fbm(x / 60, z / 60, 3, 22) - .5) * .24);
  // кольцо холмов по краю суши
  const e = Math.max(Math.abs(x), Math.abs(z)); h += smooth(880, 1010, e) * (34 + 30 * fbm(x / 90, z / 90, 3, 31));
  // залив
  const c = coast(x), t = smooth(-6, 58, z - c); h = lerp(0, h, t);
  if (z < c + 6) h = Math.min(h, .0);
  // озеро
  const ld = Math.hypot(x - LAKE.x, z - LAKE.z), lr = lakeR(x, z); if (ld < lr + 60) h = lerp(LAKE.y, h, smooth(lr, lr + 60, ld));
  return h;
}

export class GameMap {
  async generate(progress) {
    const n = N, H = this.H = new Float32Array(n * n), surf = this.surf = new Uint8Array(n * n), rd = this.rd = new Float32Array(n * n).fill(99), rw = this.rw = new Uint8Array(n * n), rid = this.rid = new Uint8Array(n * n), yard = this.yard = new Uint8Array(n * n);
    let t0 = performance.now(); const breathe = async p => { if (performance.now() - t0 > 28) { progress && progress(p); await new Promise(r => setTimeout(r)); t0 = performance.now(); } };
    for (let j = 0; j < n; j++) { const z = j * CELL - HALF; for (let i = 0; i < n; i++) H[j * n + i] = baseHeight(i * CELL - HALF, z); if ((j & 7) === 0) await breathe(j / n * .7); }
    // площадки
    for (const id in PLACES) {
      const p = PLACES[id]; if (!p.r) continue; const R = p.r + p.blend;
      this.cells(p.x, p.z, R, (k, x, z, d) => { const w = 1 - smooth(p.r, R, d + (noise2(x / 14, z / 14, 3) - .5) * 10); if (w > 0) H[k] = lerp(H[k], p.y + (noise2(x / 23, z / 23, 8) - .5) * .5, w); });
    }
    // дороги: профиль сглаживаем, концы привязываем к уже готовым дорогам
    this.roads = {};
    const done = [];
    const order = ['tract', 'coast', 'factory', 'serp', 'forest', 'rail', 'dacha', 'lake', 'object', 'kordon', 'cut', 'ice', 'south', 'lakeway', 'ridge', 'down', 'last'];
    for (const id of order) {
      this.rindex = order.indexOf(id) + 1; const def = ROADS[id], P = spline(def.pts.map(p => { if (typeof p[0] !== 'string') return p; const q = this.at(p[0], p[1]), o = p[2] || 0; return [q.x + q.dz * o, q.z - q.dx * o]; }), 3);
      let y = P.map(p => this.height(p.x, p.z)); const R = id === 'serp' ? 15 : id === 'ice' ? 7 : 18;
      const pin = p => { for (const o of done) for (const q of o.pts) if (Math.hypot(q.x - p.x, q.z - p.z) < 3) return q.y; return null; };
      const y0 = pin(P[0]), y1 = pin(P[P.length - 1]);
      for (let it = 0; it < 3; it++) { const o = y.slice(); for (let i = 0; i < y.length; i++) { let s = 0, c = 0; for (let k = -R; k <= R; k++) { const q = clamp(i + k, 0, y.length - 1); s += o[q]; c++; } y[i] = s / c; } }
      const m = y.length; if (y0 !== null) { const d = y0 - y[0]; for (let i = 0; i < Math.min(m, 24); i++) y[i] += d * (1 - smooth(0, 24, i)); } if (y1 !== null) { const d = y1 - y[m - 1]; for (let i = 0; i < Math.min(m, 24); i++) y[m - 1 - i] += d * (1 - smooth(0, 24, i)); }
      if (id === 'serp' || id === 'down') { const a = y[0], b = y[m - 1]; for (let i = 0; i < m; i++) y[i] = lerp(y[i], lerp(a, b, i / (m - 1)), id === 'down' ? .9 * smooth(0, 5, Math.min(i, m - 1 - i)) : .62 * smooth(0, 30, Math.min(i, m - 1 - i))); }
      if (id === 'ice') for (let i = 0; i < m; i++) if (this.height(P[i].x, P[i].z) < .3) y[i] = Math.min(y[i], .06);
      P.forEach((p, i) => p.y = y[i]);
      const road = this.roads[id] = { id, index: this.rindex, ...def, pts: P, len: P[P.length - 1].s }; done.push(road);
      this.carve(road, H, rd, rw, surf); await breathe(.75);
    }
    // насыпь железной дороги
    const rp = spline(RAILWAY.pts, 4); let ry = rp.map(p => this.height(clamp(p.x, -1020, 1020), clamp(p.z, -1020, 1020))); for (let it = 0; it < 4; it++) { const o = ry.slice(); ry = ry.map((_, i) => { let s = 0; for (let k = -16; k <= 16; k++) s += o[clamp(i + k, 0, o.length - 1)]; return s / 33; }); }
    rp.forEach((p, i) => p.y = ry[i]); const hy = 18.4, near = p => 1 - smooth(60, 190, Math.hypot(p.x - 330, p.z - 816)); rp.forEach(p => p.y = lerp(p.y, hy, near(p))); this.railway = { ...RAILWAY, pts: rp };
    for (const p of rp) this.cells(p.x, p.z, 12, (k, x, z, d) => { const w = 1 - smooth(3.2, 11, d); if (rd[k] > 5) H[k] = lerp(H[k], p.y - .25, w * .6); });
    // лёд, скалы, голый лёд на дорогах
    for (let j = 0; j < n; j++) { const z = j * CELL - HALF; for (let i = 0; i < n; i++) { const k = j * n + i, x = i * CELL - HALF; if (surf[k]) continue; if (H[k] < .12 && z < coast(x) + 8) surf[k] = S.ICE; else if (Math.hypot(x - LAKE.x, z - LAKE.z) < lakeR(x, z) - 1 && H[k] < LAKE.y + .35) { surf[k] = S.ICE; H[k] = LAKE.y; } } if ((j & 15) === 0) await breathe(.8 + j / n * .15); }
    const r = rng(77); this.ice = [];
    for (const id of ['tract', 'coast', 'serp', 'forest', 'dacha', 'rail', 'factory']) { const R = this.roads[id]; for (let s = 60; s < R.len - 40; s += r.range(70, 190)) { const p = this.at(id, s), o = r.range(-1.6, 1.6), rad = r.range(1.9, 3.4), x = p.x - p.dz * o, z = p.z + p.dx * o; this.ice.push({ x, z, r: rad, a: r.range(0, 6.28), y: p.y, road: id }); this.cells(x, z, rad + 1, (k, cx, cz, d) => { if (d < rad * .9 && rd[k] < R.w) surf[k] = S.BLACKICE; }); } }
    progress && progress(1);
    return this;
  }
  cells(x, z, R, fn) {
    const i0 = Math.max(0, Math.floor((x - R + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((x + R + HALF) / CELL)), j0 = Math.max(0, Math.floor((z - R + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((z + R + HALF) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const cx = i * CELL - HALF, cz = j * CELL - HALF, d = Math.hypot(cx - x, cz - z); if (d <= R) fn(j * N + i, cx, cz, d); }
  }
  carve(road, H, rd, rw, surf) {
    const w = road.w, R = w + (road.id === 'serp' ? 20 : 13), P = road.pts, best = new Map();
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz;
      this.cells((a.x + b.x) / 2, (a.z + b.z) / 2, R + 2, (k, x, z) => { const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / L2, 0, 1), d = Math.hypot(x - a.x - vx * t, z - a.z - vz * t); const o = best.get(k); if (!o || d < o[0]) best.set(k, [d, a.y + (b.y - a.y) * t]); });
    }
    for (const [k, [d, y]] of best) {
      if (d > R) continue; const prev = rd[k], k1 = 1 - smooth(w + 1.2, R, d);
      if (prev > w + 1) { H[k] = lerp(H[k], y, k1 * (prev < 20 ? smooth(2, road.link ? 5.5 : 12, prev) : 1)); if (d > w + .2 && d < w + 1.8 && prev > w + 6 && road.surf !== S.ICEROAD) H[k] += .2; }
      if (d < prev) { rd[k] = d; this.rid[k] = this.rindex; }
      if (d < w + .3 && (surf[k] === 0 || surf[k] === S.TRAIL)) { surf[k] = road.surf; rw[k] = Math.round(w * 10); }
    }
  }
  // подъезд к двери или точке: прокладывается после построек, рельеф почти не трогает
  addDrive(id, line) {
    const P = spline(line, 2.5), w = 1.8; let y = P.map(p => this.height(p.x, p.z)); const raw = P.map(p => this.surface(p.x, p.z) === S.ICE), i0 = raw.indexOf(true), ic = raw.map((v, i) => v && (P[i].s > P[P.length - 1].s - 7 || P[i].s > P[i0].s + 60)), steep = () => { let g = 0; for (let i = 1; i < y.length; i++) g = Math.max(g, Math.abs(y[i] - y[i - 1]) / Math.max(.5, P[i].s - P[i - 1].s)); return g; }; for (let it = 0; it < 240 && (it < 2 || steep() > .17); it++) { const o = y.slice(); y = y.map((v, i) => { if (i === 0 || ic[i]) return v; let s = 0, c = 0; for (let k = -2; k <= 2; k++) { s += o[clamp(i + k, 0, o.length - 1)]; c++; } return s / c; }); } P.forEach((p, i) => { p.y = y[i]; });
    const n = Object.keys(this.roads).length + 1, road = this.roads[id] = { id, index: n, w, surf: S.TRAIL, tex: 'road_trail', tile: 8, drive: true, pts: P, len: P[P.length - 1].s }, best = new Map();
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], vx = b.x - a.x, vz = b.z - a.z, L2 = vx * vx + vz * vz || 1; this.cells((a.x + b.x) / 2, (a.z + b.z) / 2, 13, (k, x, z) => { const t = clamp(((x - a.x) * vx + (z - a.z) * vz) / L2, 0, 1), d = Math.hypot(x - a.x - vx * t, z - a.z - vz * t), o = best.get(k); if (!o || d < o[0]) best.set(k, [d, a.y + (b.y - a.y) * t]); }); }
    for (const [k, [d, yy]] of best) { const ice = this.surf[k] === S.ICE, prev = this.rd[k]; if ((!ice || yy > this.H[k] + .12) && prev > w + 1) { const q = (1 - smooth(w + 1, w + 3.4 + Math.min(7, 2.4 * Math.max(0, Math.abs(yy - this.H[k]) - .3)), d)) * smooth(1.8, 4.2, prev); if (q > 0) this.H[k] = lerp(this.H[k], yy, q); } if (d < prev) { this.rd[k] = d; this.rid[k] = n; } if (d < w + .4 && (this.surf[k] === S.SNOW || this.surf[k] === S.YARD || (ice && yy > LAKE.y + .3))) this.surf[k] = S.TRAIL; }
    return road;
  }
  driveAt(k) { if (!this.rid[k]) return false; const L = this.byI || (this.byI = []); let r = L[this.rid[k]]; if (!r) { for (const i in this.roads) L[this.roads[i].index] = this.roads[i]; r = L[this.rid[k]]; } return !!(r && r.drive); }
  get main() { return Object.keys(this.roads).filter(i => !this.roads[i].drive); }
  // ровная площадка под постройку (дороги не трогаем)
  flatten(x, z, r, blend = 10, y) { const H = this.H, h = y === undefined ? this.height(x, z) : y; this.cells(x, z, r + blend, (k, cx, cz, d) => { const w = (1 - smooth(r, r + blend, d)) * smooth(3.5, 9, this.rd[k]); if (w > 0 && this.surf[k] !== S.ICE) H[k] = lerp(H[k], h, w); }); return h; }
  idx(x, z) { return [clamp((x + HALF) / CELL, 0, N - 1.001), clamp((z + HALF) / CELL, 0, N - 1.001)]; }
  sample(A, x, z) { const [u, v] = this.idx(x, z), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + N] * (1 - a) + A[k + N + 1] * a) * b; }
  height(x, z) { return this.sample(this.H, x, z); }
  normal(x, z, out = [0, 1, 0], e = 1.2) { const a = this.height(x - e, z) - this.height(x + e, z), b = this.height(x, z - e) - this.height(x, z + e), l = Math.hypot(a, 2 * e, b); out[0] = a / l; out[1] = 2 * e / l; out[2] = b / l; return out; }
  surface(x, z) { if (this.summer) return S.GRASS; const [u, v] = this.idx(x, z); return this.surf[Math.round(v) * N + Math.round(u)]; }
  roadDist(x, z) { return this.sample(this.rd, x, z); }
  // точка на дороге по расстоянию от начала
  at(id, s) { const P = this.roads[id].pts; s = clamp(s, 0, P[P.length - 1].s); let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].s <= s) a = m; else b = m; } const t = (s - P[a].s) / ((P[b].s - P[a].s) || 1), p = P[a], q = P[b]; const dx = lerp(p.dx, q.dx, t), dz = lerp(p.dz, q.dz, t), l = Math.hypot(dx, dz) || 1; return { x: lerp(p.x, q.x, t), z: lerp(p.z, q.z, t), y: lerp(p.y, q.y, t), dx: dx / l, dz: dz / l, s }; }
  nearestRoad(x, z, ids) { let best = null; for (const id of ids || this.main) { for (const p of this.roads[id].pts) { const d = Math.hypot(p.x - x, p.z - z); if (!best || d < best.d) best = { id, d, p }; } } return best; }
}
