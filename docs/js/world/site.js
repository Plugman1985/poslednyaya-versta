// Площадка: собирает геометрию посёлка, препятствия, лампы, дымы, двери и точки взаимодействия.
import { THREE, M } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { hash2 } from '../util.js';
import { HALF, S as SF } from './map.js';

export const SODIUM = [.84, .55, .29], WARM = [.88, .59, .32], COOL = [.62, .70, .70], RED = [.8, .22, .15];
let seedN = 1;
export class Site {
  constructor(W, id) { this.W = W; this.id = id; this.g = new Geo(); this.d = new Geo(); if (W.noSnow) { this.g.noSnow = this.d.noSnow = true; this.nosnow = true; } this.yaw = 0; this.lamps = []; this.smokes = []; this.doors = []; this.cols = []; this.movers = []; this.spots = {}; this.ys = []; this.on = true; }
  at(x, z, a, fn, y) { const w = this.g.pt(x, 0, z), root = this.ys.length === 0; if (y === undefined) y = root ? this.W.map.height(w[0], w[2]) : 0; this.ys.push(y); for (const q of [this.g, this.d]) { q.save().move(x, y, z); if (a) q.rotY(a); } this.yaw += a || 0; fn(this); this.yaw -= a || 0; this.g.restore(); this.d.restore(); this.ys.pop(); return this; }
  wp(x, y, z) { return this.g.pt(x, y, z); }
  // высота земли в локальной точке относительно текущей системы
  gy(x, z) { const p = this.wp(x, 0, z); return this.W.map.height(p[0], p[2]) - p[1]; }
  col(x, z, w, d, y0 = -1, y1 = 5, a = 0, o) { const p = this.wp(x, 0, z); if (w * d > 14) this.W.terrain.addClear(p[0], p[2], Math.hypot(w, d) / 2 + 1.5); const c = this.W.cols.box(p[0], p[2], w / 2, d / 2, this.yaw + a, p[1] + y0, p[1] + y1, o); this.cols.push(c); return c; }
  cyl(x, z, r, y0 = -1, y1 = 4, o) { const p = this.wp(x, 0, z), c = this.W.cols.cyl(p[0], p[2], r, p[1] + y0, p[1] + y1, o); this.cols.push(c); return c; }
  // kind: lamp — уличная (ночью), win — окно (по времени), on — всегда, red — мигающий маяк
  lamp(x, y, z, o = {}) { const p = this.wp(x, y, z), l = { x: p[0], y: p[1], z: p[2], r: o.r || 17, c: o.c || SODIUM, halo: o.halo === undefined ? 1.5 : o.halo, kind: o.kind || 'lamp', seed: hash2(seedN++, 5, 9), flick: o.flick || 0, site: this, id: o.id }; this.lamps.push(l); return l; }
  // крыша, под которую не сыплет снег
  roof(x, z, w, d, h = 3.2) { const p = this.wp(x, 0, z); this.W.roofs.push({ x: p[0], z: p[2], hx: w / 2, hz: d / 2, c: Math.cos(this.yaw), s: Math.sin(this.yaw), y: p[1] + h }); }
  smoke(x, y, z, k = 1) { const p = this.wp(x, y, z); this.smokes.push({ x: p[0], y: p[1], z: p[2], k, t: Math.random() }); }
  spot(name, x, z, a = 0, y) { const p = this.wp(x, y || 0, z); return this.spots[name] = this.W.spots[name] = { x: p[0], z: p[2], y: y === undefined ? this.W.map.height(p[0], p[2]) : p[1], a: this.yaw + a }; }
  yard(x, z, r) { const p = this.wp(x, 0, z), m = this.W.map; m.cells(p[0], p[2], r + 5, (k, cx, cz, d) => { const v = Math.max(0, Math.min(1, (r + 4 - d - hash2(cx, cz, 3) * 3) / 6)); m.yard[k] = Math.max(m.yard[k], v * 255); if (v > .4 && m.surf[k] === SF.SNOW) m.surf[k] = SF.YARD; }); this.W.terrain.addClear(p[0], p[2], r + 2); }
  // dead — доля окон, которые не загорятся никогда: почти все уехали
  win(t, x, y, z, w, h, o = {}) { const r = hash2(seedN++, 7, 3), dead = this.dead === undefined ? .45 : this.dead, g = o.g !== undefined ? o.g : r < dead ? 0 : .06 + (r - dead) / (1 - dead) * .9; this.g.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { t, fit: true, g }); }
  sign(t, x, y, z, w, h, o = {}) { this.g.box(x, y, z, w, h, .1, { t: 'metal_dark', f: { front: { t, fit: true, vh: o.vh || .25, g: o.g === undefined ? 1 : o.g, c: 0xffffff } } }); }
  // дверь: отдельный подвижный предмет; сени за ней подсвечиваются при открытии
  door(id, x, y, z, o = {}) {
    const w = o.w || 1, h = o.h || 2.02, p = this.wp(x, y, z), D = { id, x: p[0], y: p[1], z: p[2], a: this.yaw, w, h, open: 0, want: 0, lit: o.lit !== false, site: this, ...o.data }; const g = new Geo(); g.box(w / 2, 0, 0, w, h, .07, { t: o.t || 'door_blue', fit: true, g: .2, f: { px: { t: 'boards_wood' }, nx: { t: 'boards_wood' }, py: { t: 'boards_wood' }, ny: { t: 'boards_wood' } } });
    D.group = new THREE.Group(); D.group.position.set(p[0], p[1], p[2]); D.group.rotation.y = this.yaw; D.hinge = new THREE.Group(); D.hinge.position.x = -w / 2; D.hinge.add(new THREE.Mesh(g.build(), M.double)); D.group.add(D.hinge); this.doors.push(D); this.W.doors[id] = D;
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)]; D.nx = f[0]; D.nz = f[1]; this.W.terrain.addClear(p[0] + f[0] * 3, p[2] + f[1] * 3, 4); return D;
  }
  // стена с проёмом: за открытой дверью должно быть помещение, а не штукатурка
  front(x, y, z, w, h, hx, hy, hw, hh, o) {
    const g = this.g, s = o.s || 2, ao = o.ao || 1, x0 = x - w / 2, Y = y + h, a = hx - hw / 2, b = hx + hw / 2, top = hy + hh; const part = (l, r, lo, hi) => { if (r - l < .01 || hi - lo < .01) return; g.quad([l, lo, z], [r, lo, z], [r, hi, z], [l, hi, z], { ...o, u0: (l - x0) / s, v0: (Y - hi) / s, ao: ao + (1 - ao) * (lo - y) / h }); };
    part(x0, a, y, Y); part(b, x + w / 2, y, Y); part(a, b, Math.max(y, top), Y); part(a, b, y, Math.min(Y, hy));
  }
  // тамбур за проёмом: пол, стены, потолок и вид в комнату
  niche(x, y, z, w, h, d, o) {
    const g = this.g, l = x - w / 2, r = x + w / 2, W = { t: o.wall, c: o.wc, ao: .7 }; g.quad([l, y, z], [l, y, z - d], [l, y + h, z - d], [l, y + h, z], W); g.quad([r, y, z - d], [r, y, z], [r, y + h, z], [r, y + h, z - d], W); g.quad([l, y, z], [l, y + h, z], [l + .35, y + h, z - .02], [l + .35, y, z - .02], W);
    g.floor(x, y + .01, z - d / 2, w, d, { t: o.floor || 'floor_wood' }); g.quad([l, y + h, z - d], [r, y + h, z - d], [r, y + h, z], [l, y + h, z], { t: o.ceil || 'ceiling' }); g.wall(x, y, z - d, w, h, { t: o.view, fit: true, g: 1 });
  }
  // следы на снегу: лента отпечатков вдоль ломаной, точки в мировых координатах
  trail(pts, w = .44) {
    const k = this.k || (this.k = new Geo()), m = this.W.map, H = (x, z) => { const s = m.surface(x, z); return m.height(x, z) + (s === SF.TRACT ? .14 : s === SF.SNOW || s === SF.YARD ? .045 : .105); }; k.noSnow = true; let v = 0; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < .02) continue; const n = Math.max(1, Math.round(L / .9)), dx = (bx - ax) / L, dz = (bz - az) / L, ox = dz * w / 2, oz = -dx * w / 2; for (let j = 0; j < n; j++) { const a = j / n * L, b = (j + 1) / n * L, x0 = ax + dx * a, z0 = az + dz * a, x1 = ax + dx * b, z1 = az + dz * b, v0 = v - a / 1.3, v1 = v - b / 1.3; k.poly([[x0 + ox, H(x0 + ox, z0 + oz), z0 + oz, 0, v0], [x1 + ox, H(x1 + ox, z1 + oz), z1 + oz, 0, v1], [x1 - ox, H(x1 - ox, z1 - oz), z1 - oz, 1, v1], [x0 - ox, H(x0 - ox, z0 - oz), z0 - oz, 1, v0]], { t: 'steps' }, [0, 1, 0]); } v -= L / 1.3; } return this;
  }
  // подвижная деталь: качели, сорванный лист железа
  mover(x, y, z, fn, upd) { const p = this.wp(x, y, z), g = new Geo(); if (this.nosnow) g.noSnow = true; fn(g); const G = new THREE.Group(); G.position.set(p[0], p[1], p[2]); G.rotation.order = 'YXZ'; G.rotation.y = this.yaw; G.add(new THREE.Mesh(g.build(), M.double)); this.movers.push({ G, upd }); return G; }
  finish(scene) {
    const G = this.group = new THREE.Group(); if (!this.g.empty) G.add(new THREE.Mesh(this.g.build(), M.world)); if (!this.d.empty) G.add(new THREE.Mesh(this.d.build(), M.double)); if (this.k && !this.k.empty) { const q = new THREE.Mesh(this.k.build(), M.decal); q.renderOrder = 1; G.add(q); } for (const D of this.doors) G.add(D.group); for (const q of this.movers) G.add(q.G); scene.add(G); const b = new THREE.Box3().setFromObject(G), s = b.getBoundingSphere(new THREE.Sphere()); this.cx = s.center.x; this.cz = s.center.z; this.rad = s.radius; this.g = this.d = this.k = null; return this;
  }
  setOn(v) { this.on = v; this.group.visible = v; for (const c of this.cols) c.on = v; }
}
