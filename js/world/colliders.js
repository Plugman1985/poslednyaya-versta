// Препятствия: повёрнутые коробки и цилиндры в сетке 16 м.
const G = 16;
export class Colliders {
  constructor() { this.map = new Map(); this.all = []; }
  key(i, j) { return i * 4096 + j; }
  put(c, R) { const i0 = Math.floor((c.x - R) / G), i1 = Math.floor((c.x + R) / G), j0 = Math.floor((c.z - R) / G), j1 = Math.floor((c.z + R) / G); c.cells = []; for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.key(i, j); (this.map.get(k) || this.map.set(k, []).get(k)).push(c); c.cells.push(k); } this.all.push(c); return c; }
  // a — поворот вокруг y, как rotY
  box(x, z, hx, hz, a, y0, y1, o) { return this.put({ x, z, hx, hz, a, c: Math.cos(a), s: Math.sin(a), y0, y1, box: true, on: true, ...o }, Math.hypot(hx, hz)); }
  cyl(x, z, r, y0, y1, o) { return this.put({ x, z, r, y0, y1, on: true, ...o }, r); }
  remove(c) { for (const k of c.cells) { const a = this.map.get(k), i = a ? a.indexOf(c) : -1; if (i >= 0) a.splice(i, 1); } const i = this.all.indexOf(c); if (i >= 0) this.all.splice(i, 1); }
  near(x, z, R, out = []) { const i0 = Math.floor((x - R) / G), i1 = Math.floor((x + R) / G), j0 = Math.floor((z - R) / G), j1 = Math.floor((z + R) / G); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = this.map.get(this.key(i, j)); if (a) for (const c of a) if (c.on && !out.includes(c)) { const e = c.box ? Math.hypot(c.hx, c.hz) : c.r; if (Math.abs(c.x - x) < R + e && Math.abs(c.z - z) < R + e) out.push(c); } } return out; }
}
// локальные координаты точки относительно коробки
export const toLocal = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * c.c - dz * c.s, dx * c.s + dz * c.c]; };
export const toWorldDir = (c, x, z) => [x * c.c + z * c.s, -x * c.s + z * c.c];

// круг против препятствия: вектор выталкивания или null
export function circleHit(c, x, z, r) {
  if (!c.box) { const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), R = r + c.r; if (d >= R) return null; if (d < 1e-5) return { nx: 1, nz: 0, d: R }; return { nx: dx / d, nz: dz / d, d: R - d }; }
  const [lx, lz] = toLocal(c, x, z), qx = Math.max(-c.hx, Math.min(c.hx, lx)), qz = Math.max(-c.hz, Math.min(c.hz, lz)); let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz);
  if (d > r) return null;
  if (d < 1e-5) { const ex = c.hx - Math.abs(lx), ez = c.hz - Math.abs(lz); if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; d = -ex; } else { nx = 0; nz = Math.sign(lz) || 1; d = -ez; } } else { nx /= d; nz /= d; }
  const w = toWorldDir(c, nx, nz); return { nx: w[0], nz: w[1], d: r - d };
}
// прямоугольник T {x,z,c,s,hx,hz} против препятствия: нормаль (от препятствия к T), глубина, точка контакта
export function rectHit(T, c) {
  if (!c.box) {
    const [lx, lz] = toLocal(T, c.x, c.z), qx = Math.max(-T.hx, Math.min(T.hx, lx)), qz = Math.max(-T.hz, Math.min(T.hz, lz)); let dx = lx - qx, dz = lz - qz, d = Math.hypot(dx, dz); if (d >= c.r) return null;
    if (d < 1e-5) { const ex = T.hx - Math.abs(lx), ez = T.hz - Math.abs(lz); if (ex < ez) { dx = Math.sign(lx) || 1; dz = 0; d = -ex; } else { dx = 0; dz = Math.sign(lz) || 1; d = -ez; } } else { dx /= d; dz /= d; }
    const n = toWorldDir(T, -dx, -dz), p = toWorldDir(T, qx, qz); return { nx: n[0], nz: n[1], d: c.r - d, px: T.x + p[0], pz: T.z + p[1] };
  }
  const ax = [[T.c, -T.s], [T.s, T.c], [c.c, -c.s], [c.s, c.c]], dx = T.x - c.x, dz = T.z - c.z; let best = null;
  for (const [ux, uz] of ax) { const ra = Math.abs(ux * T.c - uz * T.s) * T.hx + Math.abs(ux * T.s + uz * T.c) * T.hz, rb = Math.abs(ux * c.c - uz * c.s) * c.hx + Math.abs(ux * c.s + uz * c.c) * c.hz, p = dx * ux + dz * uz, o = ra + rb - Math.abs(p); if (o <= 0) return null; if (!best || o < best.d) { const s = p < 0 ? -1 : 1; best = { nx: ux * s, nz: uz * s, d: o }; } }
  let sx = 0, sz = 0, n = 0; const add = (P, Q) => { for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const w = toWorldDir(P, i * P.hx, j * P.hz), X = P.x + w[0], Z = P.z + w[1], l = toLocal(Q, X, Z); if (Math.abs(l[0]) <= Q.hx + .02 && Math.abs(l[1]) <= Q.hz + .02) { sx += X; sz += Z; n++; } } }; add(T, c); add(c, T);
  if (n) { best.px = sx / n; best.pz = sz / n; } else { best.px = (T.x + c.x) / 2; best.pz = (T.z + c.z) / 2; } return best;
}
