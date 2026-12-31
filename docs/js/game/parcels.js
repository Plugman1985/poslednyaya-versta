// Посылки: виды, модели и физика — в кузове (в системе грузовика), на земле и в руках.
import { THREE, M } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { clamp, damp, rng } from '../util.js';
import { BED } from './truckmodel.js';
import { circleHit } from '../world/colliders.js';

// w,h,d — метры; m — кг; pay — множитель оплаты; frag — хрупкость; hot — остывает
export const KINDS = {
  small: { n: 'бандероль', w: .38, h: .18, d: .28, m: 2, pay: 1, t: 'parcel_blue', ic: 'small' }, box: { n: 'посылка', w: .46, h: .36, d: .40, m: 6, pay: 1.1, t: 'cardboard', side: 'cardboard_side', ic: 'box' }, big: { n: 'большая посылка', w: .74, h: .54, d: .58, m: 16, pay: 1.45, t: 'cardboard', side: 'cardboard_side', ic: 'big' },
  tube: { n: 'тубус', w: .17, h: .17, d: 1.0, m: 2, pay: 1.15, t: 'cardboard', c: 0xe8d8b8, ic: 'tube' }, fragile: { n: 'хрупкая посылка', w: .44, h: .40, d: .44, m: 5, pay: 1.7, frag: 1, t: 'parcel_fragile', ic: 'fragile' }, hot: { n: 'горячий обед', w: .40, h: .34, d: .34, m: 4, pay: 1.55, hot: 1, t: 'icebox', c: 0xffa860, ic: 'hot' },
  heavy: { n: 'ящик с железом', w: .62, h: .42, d: .46, m: 40, pay: 1.8, heavy: 1, t: 'crate', ic: 'heavy' }, live: { n: 'живая посылка', w: .56, h: .42, d: .42, m: 7, pay: 1.9, frag: .55, live: 1, t: 'crate', ic: 'live' }, sack: { n: 'мешок писем', w: .46, h: .50, d: .40, m: 9, pay: 1.2, t: 'sack', ic: 'sack' }, odd: { n: 'посылка на 48-ю', w: .44, h: .34, d: .38, m: 4, pay: 1.5, t: 'parcel_48', ic: 'odd' }, med: { n: 'лекарства', w: .40, h: .28, d: .30, m: 3, pay: 1.8, frag: .6, t: 'white', c: 0xf4f4f0, ic: 'med' },
};
const geos = {}; function geo(kind) {
  if (geos[kind]) return geos[kind]; const K = KINDS[kind], g = new Geo(), { w, h, d } = K, y = -h / 2;
  if (kind === 'tube') { g.save().move(0, 0, -d / 2).rotX(Math.PI / 2); g.cyl(0, 0, 0, w / 2, w / 2, d, 8, { t: K.t, c: K.c, s: .8 }); for (const z of [0, d - .05]) g.cyl(0, z, 0, w / 2 + .01, w / 2 + .01, .05, 8, { t: 'white', c: 0xc8402f, cap: 'white', cap0: 'white' }); g.restore(); } else if (kind === 'sack') { g.box(0, y, 0, w, h * .78, d, { t: 'sack', fit: true }); g.box(0, y + h * .78, 0, w * .6, h * .22, d * .6, { t: 'sack', fit: true }); g.box(0, y + h * .74, 0, w * .5, .04, d * .5, { t: 'white', c: 0x8a5a3a }); } else { g.box(0, y, 0, w, h, d, { t: K.side || K.t, c: K.c, fit: true, f: { top: { t: K.t, c: K.c, fit: true }, front: { t: K.t, c: K.c, fit: true } } }); if (kind === 'hot') { g.box(0, h / 2, 0, w * .5, .03, .05, { t: 'leather' }); g.wall(0, -.09, d / 2 + .003, .2, .18, { t: 'fire', fit: true }); } if (kind === 'med') { for (const a of [0, Math.PI]) g.at(0, 0, 0, a, g => { g.wall(0, -.09, d / 2 + .004, .06, .18, { t: 'white', c: 0xd8322c }); g.wall(0, -.03, d / 2 + .005, .18, .06, { t: 'white', c: 0xd8322c }); }); } if (kind === 'live') for (let i = 0; i < 4; i++) g.wall(-.18 + i * .12, .02, d / 2 + .004, .05, .08, { t: 'white', c: 0x1a1410 }); if (['box', 'big'].includes(kind)) { g.wall(w * .18, -h * .1, d / 2 + .004, w * .4, h * .36, { t: 'paper', fit: true }); } }
  return geos[kind] = g.build();
}
let pid = 1;
export class Parcel {
  constructor(o) { this.id = o.id || 'p' + pid++; if (/^p\d+$/.test(this.id)) pid = Math.max(pid, +this.id.slice(1) + 1); this.kind = o.kind; this.order = o.order || null; this.to = o.to; this.cond = o.cond === undefined ? 100 : o.cond; this.heat = o.heat === undefined ? 100 : o.heat; this.state = 'ground'; const K = this.K = KINDS[o.kind]; this.hx = K.w / 2; this.hy = K.h / 2; this.hz = K.d / 2; this.m = K.m; this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.w = new THREE.Vector3(); this.l = new THREE.Vector3(); this.lv = new THREE.Vector3(); this.rot = 0; this.sleep = 0; this.mesh = new THREE.Mesh(geo(o.kind), M.world); this.hurtT = 0; this.name = o.name; }
  save() { return { id: this.id, kind: this.kind, order: this.order, to: this.to, name: this.name, cond: Math.round(this.cond * 10) / 10, heat: Math.round(this.heat), state: this.state === 'hands' ? 'ground' : this.state, p: this.state === 'bed' ? this.l.toArray() : this.pos.toArray(), rot: this.rot, q: this.q.toArray() }; }
}
const V = () => new THREE.Vector3(), a1 = V(), a2 = V(), a3 = V(), qt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);

export class Parcels {
  constructor(G) { this.G = G; this.list = []; this.tHit = 0; }
  add(o) { const p = new Parcel(o); this.list.push(p); this.G.scene.add(p.mesh); return p; }
  remove(p) { const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1); p.mesh.removeFromParent(); p.state = 'done'; if (this.G.player && this.G.player.held === p) this.G.player.setHeld(null); }
  inBed() { return this.list.filter(p => p.state === 'bed'); }
  attach(p, parent) { p.mesh.removeFromParent(); parent.add(p.mesh); p.mesh.position.set(0, 0, 0); p.mesh.quaternion.identity(); }
  toGround(p, x, y, z, yaw = 0) { this.attach(p, this.G.scene); p.state = 'ground'; p.pos.set(x, y, z); p.q.setFromAxisAngle(UP, yaw); p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.sleep = 0; this.sync(p); }
  toHands(p, hold) { p.state = 'hands'; this.attach(p, hold); p.mesh.position.set(0, p.hy * .4, p.hz * .5); if (p.kind === 'tube') p.mesh.rotation.y = Math.PI / 2; }
  toCab(p) { p.state = 'cab'; this.attach(p, this.G.tm.root); p.mesh.position.set(-.02, .27 + p.hy, .36); }
  wallTop() { return BED.y + BED.h + (this.G.tm.up.sides ? .42 : 0); }
  // свободное место в кузове: ниже и ближе к кабине
  findSpot(p) {
    const others = this.inBed().filter(o => o !== p); let best = null; for (const rot of [0, 1]) { const hx = rot ? p.hz : p.hx, hz = rot ? p.hx : p.hz; if (hx > BED.x - .02) continue; for (let z = BED.z1 - hz - .02; z >= BED.z0 + hz + .01; z -= .09) for (let x = -(BED.x - hx - .02); x <= BED.x - hx - .01; x += .11) { let top = BED.y; for (const o of others) { const oh = o.rot ? [o.hz, o.hx] : [o.hx, o.hz]; if (Math.abs(o.l.x - x) < oh[0] + hx - .005 && Math.abs(o.l.z - z) < oh[1] + hz - .005) top = Math.max(top, o.l.y + o.hy); } const s = top * 3 - z * .3 + Math.abs(x) * .05 + (rot ? .02 : 0); if (top + p.hy * 2 < BED.y + 1.35 && (!best || s < best.s)) best = { x, y: top + p.hy, z, s, rot }; } } return best;
  }
  toBed(p, spot) { const s = spot || this.findSpot(p); if (!s) return false; p.state = 'bed'; p.rot = s.rot; p.l.set(s.x, s.y + .02, s.z); p.lv.set(0, 0, 0); p.jit = 0; this.attach(p, this.G.tm.root); this.syncBed(p); return true; }
  syncBed(p) { p.mesh.position.copy(p.l); p.mesh.rotation.set(0, p.rot ? Math.PI / 2 : 0, 0); }
  sync(p) { p.mesh.position.copy(p.pos); p.mesh.quaternion.copy(p.q); }
  hit(p, s, x, y, z) { // удар силой s м/с
    if (s < 1.1) return; if (this.tHit <= 0) { this.G.sfx && this.G.sfx.thud(clamp(s / 6, .15, 1), x, y, z, p.K.frag); this.tHit = .09; } if (this.G.st.relax && !p.K.frag) return; const f = p.K.frag ? 2.2 + p.K.frag * 3.4 : .8, d = Math.max(0, s - (p.K.frag ? 1.5 : 2.6)) * f * (this.G.st.up.net ? .5 : 1); if (d > .3) { p.cond = Math.max(5, p.cond - d); if (d > 4 && p.hurtT <= 0) { p.hurtT = 3; this.G.onParcelHurt && this.G.onParcelHurt(p, d); } } }
  update(dt) {
    this.tHit -= dt; const T = this.G.truck, bed = this.inBed(); for (const p of this.list) { p.hurtT -= dt; if (p.K.hot && p.state !== 'done') p.heat = Math.max(0, p.heat - dt * (p.state === 'cab' ? .10 : p.state === 'hands' ? .22 : .42)); }
    if (bed.length) { const n = Math.max(1, Math.ceil(dt * 90)); for (let i = 0; i < n; i++) this.stepBed(bed, dt / n, T); let m = 0; for (const p of bed) if (p.state === 'bed') { this.syncBed(p); m += p.m; } T.cargo = m; } else T.cargo = 0;
    for (const p of this.list) if (p.state === 'ground') { if (p.sleep > .7 && !this.nearTruck(p)) continue; const n = Math.max(1, Math.ceil(dt * 100)); for (let i = 0; i < n; i++) this.stepWorld(p, dt / n); this.sync(p); }
  }
  nearTruck(p) { const T = this.G.truck; return Math.abs(T.speed) > .4 && Math.hypot(T.pos.x - p.pos.x, T.pos.z - p.pos.z) < 5; }
  stepBed(bed, dt, T) {
    const net = this.G.st.up.net, still = T.sleep > .5, top = this.wallTop(), gx = -T.acc.x, gy = -T.acc.y - 9.81, gz = -T.acc.z; const ax = clamp(gx * T.left.x + gy * T.left.y + gz * T.left.z, -30, 30), ay = clamp(gx * T.up.x + gy * T.up.y + gz * T.up.z, -45, 14), az = clamp(gx * T.fwd.x + gy * T.fwd.y + gz * T.fwd.z, -30, 30), wy = T.w.dot(T.up); if (still && bed.every(p => p.lv.lengthSq() < .0004)) return; const mu = net ? .95 : .46;
    for (const p of bed) {
      const l = p.l, v = p.lv, hx = p.rot ? p.hz : p.hx, hz = p.rot ? p.hx : p.hz; v.x += (ax + wy * wy * l.x) * dt; v.y += ay * dt; v.z += (az + wy * wy * l.z) * dt; if (net) { v.y = Math.min(v.y, .4); }
      l.x += v.x * dt; l.y += v.y * dt; l.z += v.z * dt; const inside = l.y - p.hy < top;
      if (l.y - p.hy < BED.y && Math.abs(l.x) < BED.x + .2 && l.z > BED.z0 - .2 && l.z < BED.z1 + .2) { if (v.y < -1.1) this.hit(p, -v.y, 0, 0, 0); l.y = BED.y + p.hy; if (v.y < 0) v.y = v.y < -1.4 ? -v.y * .12 : 0; p.sup = true; } else p.sup = false;
      if (inside) { const X = BED.x - hx, Z0 = BED.z0 + hz, Z1 = BED.z1 - hz; if (l.x > X) { l.x = X; if (v.x > 0) { this.hit(p, v.x, 0, 0, 0); v.x *= -.18; } } else if (l.x < -X) { l.x = -X; if (v.x < 0) { this.hit(p, -v.x, 0, 0, 0); v.x *= -.18; } } if (l.z > Z1) { l.z = Z1; if (v.z > 0) { this.hit(p, v.z, 0, 0, 0); v.z *= -.18; } } else if (l.z < Z0) { l.z = Z0; if (v.z < 0) { this.hit(p, -v.z, 0, 0, 0); v.z *= -.18; } } }
      else if (l.z > BED.z1 - hz && l.y < 1.1) { l.z = BED.z1 - hz; if (v.z > 0) v.z *= -.2; }
    }
    for (let i = 0; i < bed.length; i++) for (let j = i + 1; j < bed.length; j++) { const a = bed[i], b = bed[j], ah = a.rot ? [a.hz, a.hx] : [a.hx, a.hz], bh = b.rot ? [b.hz, b.hx] : [b.hx, b.hz], ox = ah[0] + bh[0] - Math.abs(a.l.x - b.l.x), oy = a.hy + b.hy - Math.abs(a.l.y - b.l.y), oz = ah[1] + bh[1] - Math.abs(a.l.z - b.l.z); if (ox <= 0 || oy <= 0 || oz <= 0) continue;
      if (oy < ox * 1.2 && oy < oz * 1.2 || oy < .06) { const up = a.l.y > b.l.y ? a : b, dn = up === a ? b : a; up.l.y += oy; if (up.lv.y < dn.lv.y) { if (dn.lv.y - up.lv.y > 1.3) this.hit(up, dn.lv.y - up.lv.y, 0, 0, 0); up.lv.y = dn.lv.y; } up.sup = true; const k = Math.min(1, mu * 9.8 * dt / (Math.hypot(up.lv.x - dn.lv.x, up.lv.z - dn.lv.z) + 1e-5)); up.lv.x += (dn.lv.x - up.lv.x) * k; up.lv.z += (dn.lv.z - up.lv.z) * k; up.on = dn; }
      else { const kx = ox < oz ? 'x' : 'z', o = Math.min(ox, oz), s = a.l[kx] > b.l[kx] ? 1 : -1, ma = a.m / (a.m + b.m); a.l[kx] += s * o * (1 - ma); b.l[kx] -= s * o * ma; const rv = (a.lv[kx] - b.lv[kx]) * s; if (rv < 0) { if (rv < -1.4) { this.hit(a, -rv * (1 - ma), 0, 0, 0); this.hit(b, -rv * ma, 0, 0, 0); } const J = -rv * 1.08; a.lv[kx] += s * J * (1 - ma); b.lv[kx] -= s * J * ma; } } }
    for (const p of bed) { const l = p.l, v = p.lv; if (p.sup && !p.on) { const N = Math.max(0, -ay), s = Math.hypot(v.x, v.z), k = mu * N * dt; if (s <= k) v.x = v.z = 0; else { v.x -= v.x / s * k; v.z -= v.z / s * k; } } p.on = null; if (net) { v.x *= 1 - 3 * dt; v.z *= 1 - 3 * dt; } if (!net && l.y - p.hy > top - .02 && (Math.abs(l.x) > BED.x + .1 || l.z < BED.z0 - .1)) this.fallOut(p, T); else if (!isFinite(l.x + l.y + l.z)) { l.set(0, BED.y + p.hy, -1); v.set(0, 0, 0); } if (T.up.y < .25 && !net) this.fallOut(p, T); }
  }
  fallOut(p, T) { T.toWorld(p.l.x, p.l.y, p.l.z, a1); const vx = T.v.x + T.left.x * p.lv.x + T.fwd.x * p.lv.z, vy = T.v.y + p.lv.y, vz = T.v.z + T.left.z * p.lv.x + T.fwd.z * p.lv.z; this.attach(p, this.G.scene); p.state = 'ground'; p.pos.copy(a1); p.q.copy(T.q); if (p.rot) p.q.multiply(qt.setFromAxisAngle(UP, Math.PI / 2)); p.v.set(vx, vy, vz); p.w.set((Math.random() - .5) * 3, (Math.random() - .5) * 2, (Math.random() - .5) * 3); p.sleep = 0; this.G.onParcelLost && this.G.onParcelLost(p); }
  stepWorld(p, dt) {
    const G = this.G, W = G.world; p.v.y -= 9.81 * dt; p.pos.addScaledVector(p.v, dt); const w = p.w, q = p.q, hx = w.x * dt / 2, hy = w.y * dt / 2, hz = w.z * dt / 2, x = q.x, y = q.y, z = q.z, c = q.w; q.set(x + hx * c + hy * z - hz * y, y + hy * c + hz * x - hx * z, z + hz * c + hx * y - hy * x, c - hx * x - hy * y - hz * z).normalize();
    const im = 1 / p.m, k2 = (p.hx * p.hx + p.hy * p.hy + p.hz * p.hz) / 2.6, iI = 1 / (p.m * k2); let maxD = 0, cnt = 0; const imp = -p.v.y; const fl = G.floorAt(p.pos.x, p.pos.z, p.pos.y + .2);
    for (let i = 0; i < 8; i++) { a1.set(i & 1 ? p.hx : -p.hx, i & 2 ? p.hy : -p.hy, i & 4 ? p.hz : -p.hz).applyQuaternion(q); const wx = p.pos.x + a1.x, wy = p.pos.y + a1.y, wz = p.pos.z + a1.z, h = Math.abs(a1.x) + Math.abs(a1.z) > 1 ? G.floorAt(wx, wz, p.pos.y + .2) : fl + (W.map.height(wx, wz) - W.map.height(p.pos.x, p.pos.z)) * (fl > W.map.height(p.pos.x, p.pos.z) + .3 ? 0 : 1), d = h - wy; if (d <= 0) continue; cnt++; maxD = Math.max(maxD, d); const vx = p.v.x + w.y * a1.z - w.z * a1.y, vy = p.v.y + w.z * a1.x - w.x * a1.z, vz = p.v.z + w.x * a1.y - w.y * a1.x; if (vy < 0) { const rn = a1.x * a1.x + a1.z * a1.z, j = -vy * 1.12 / (im + rn * iI) * .5; const s = Math.hypot(vx, vz) || 1, f = Math.min(j * .5, s / (im + (a1.y * a1.y + rn) * iI) * .4), fx = -vx / s * f, fz = -vz / s * f; p.v.x += fx * im; p.v.y += j * im; p.v.z += fz * im; w.x += (a1.y * fz - a1.z * j) * iI; w.y += (a1.z * fx - a1.x * fz) * iI; w.z += (a1.x * j - a1.y * fx) * iI; } }
    if (cnt) { p.pos.y += Math.min(maxD, .1) * .6; if (imp > 2.4) this.hit(p, imp * .8, p.pos.x, p.pos.y, p.pos.z); p.v.multiplyScalar(1 - 1.2 * dt); w.multiplyScalar(1 - 3.4 * dt); }
    const r = Math.max(p.hx, p.hz); for (const cl of W.cols.near(p.pos.x, p.pos.z, r + .3)) { if (cl.y1 < p.pos.y - p.hy + .1 || cl.y0 > p.pos.y + p.hy || cl.soft) continue; const h = circleHit(cl, p.pos.x, p.pos.z, r * .9); if (h) { p.pos.x += h.nx * h.d; p.pos.z += h.nz * h.d; const vn = p.v.x * h.nx + p.v.z * h.nz; if (vn < 0) { if (vn < -2) this.hit(p, -vn, p.pos.x, p.pos.y, p.pos.z); p.v.x -= h.nx * vn * 1.2; p.v.z -= h.nz * vn * 1.2; } } }
    const T = G.truck, L = T.toLocal(p.pos, a2); if (Math.abs(L.x) < .82 + r * .7 && Math.abs(L.z) < 1.76 + r * .7 && L.y < .35) { const ex = .82 + r * .7 - Math.abs(L.x), ez = 1.76 + r * .7 - Math.abs(L.z); T.velAt(p.pos, a3); const nx = ex < ez ? T.left : T.fwd, s = Math.sign(ex < ez ? L.x : L.z) || 1, e = Math.min(ex, ez); p.pos.addScaledVector(nx, s * e); const vn = (p.v.x - a3.x) * nx.x * s + (p.v.z - a3.z) * nx.z * s; if (vn < 0) { if (vn < -2) this.hit(p, -vn, p.pos.x, p.pos.y, p.pos.z); p.v.addScaledVector(nx, -s * vn * 1.1); p.v.y += Math.min(2, -vn * .2); p.w.set(Math.random() - .5, 0, Math.random() - .5).multiplyScalar(-vn); } p.sleep = 0; }
    if (p.v.lengthSq() < .03 && w.lengthSq() < .06 && cnt > 2) p.sleep += dt; else p.sleep = 0; if (p.pos.y < -20 || !isFinite(p.pos.y)) { p.pos.y = G.floorAt(p.pos.x, p.pos.z, 99) + p.hy; p.v.set(0, 0, 0); w.set(0, 0, 0); q.identity(); }
  }
  save() { return this.list.map(p => p.save()); }
  load(a) { for (const p of [...this.list]) this.remove(p); for (const o of a || []) { const p = this.add(o); if (o.state === 'bed') { this.toBed(p, { x: o.p[0], y: o.p[1] - .02, z: o.p[2], rot: o.rot }); } else if (o.state === 'cab') this.toCab(p); else { this.toGround(p, ...o.p); p.q.fromArray(o.q); this.sync(p); p.sleep = 1; } } }
}
