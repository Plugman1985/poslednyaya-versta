// Физика «Сизаря»: твёрдое тело на четырёх пружинах. Перёд — +z, левый борт — +x.
import * as THREE from '../../vendor/three.module.min.js';
import { clamp, lerp, damp, sat, smooth } from '../util.js';
import { S } from '../world/map.js';
import { rectHit } from '../world/colliders.js';

const V = () => new THREE.Vector3();
const G = 9.81;
//            сцепление, сопротивление качению
const SURF = { [S.SNOW]: [.50, .125], [S.TRACT]: [.80, .014], [S.ROAD]: [.70, .018], [S.ICE]: [.17, .008], [S.ICEROAD]: [.46, .012], [S.TRAIL]: [.58, .040], [S.YARD]: [.70, .02], [S.BLACKICE]: [.13, .008], [S.ROCK]: [.7, .05], [S.GRASS]: [.72, .034] };
const GEARS = [3.7, 2.15, 1.42, 1.0], FINAL = 4.6, RW = .36, IDLE = 800, REDLINE = 4300;
const torque = r => 150 * clamp(.62 + .62 * Math.sin(clamp((r - 300) / 4300, 0, 1) * Math.PI), 0, 1.05);

export class Vehicle {
  constructor(map) {
    this.map = map; this.pos = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.v = V(); this.w = V(); this.m = 960; this.I = new THREE.Vector3(1250, 1180, 620);
    this.R = new THREE.Matrix4(); this.fwd = V(); this.up = V(); this.left = V(); this.acc = V(); this.pv = V();
    this.wheels = [[.72, 1.12], [-.72, 1.12], [.72, -1.12], [-.72, -1.12]].map(([x, z], i) => ({ x, z, y: -.02, front: i < 2, comp: .12, pc: .12, len: .30, spin: 0, om: 0, steer: 0, ground: false, slip: 0, surf: 0, n: V(), p: V() }));
    this.steer = 0; this.throttle = 0; this.brake = 0; this.hand = false; this.engine = false; this.rpm = 0; this.gear = 1; this.speed = 0; this.fuel = 32; this.tank = 40; this.cond = 100; this.up4 = false; this.studs = 0; this.chains = false; this.power = 1; this.cargo = 0; this.sleep = 0; this.near = []; this.onBump = null; this.shiftT = 0; this.stuck = 0; this.slipAvg = 0; this.air = 0; this.onLand = null;
  }
  place(x, z, yaw) { this.pos.set(x, this.map.height(x, z) + .70, z); this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.pv.set(0, 0, 0); this.sync(); this.sleep = 0; for (const w of this.wheels) { w.comp = w.pc = .12; w.om = 0; } for (let i = 0; i < 40; i++) this.step(1 / 120, { t: 0, b: 1, s: 0, h: true }); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.pv.set(0, 0, 0); this.acc.set(0, 0, 0); }
  sync() { this.R.makeRotationFromQuaternion(this.q); const e = this.R.elements; this.left.set(e[0], e[1], e[2]); this.up.set(e[4], e[5], e[6]); this.fwd.set(e[8], e[9], e[10]); }
  get yaw() { return Math.atan2(this.fwd.x, this.fwd.z); }
  toWorld(x, y, z, o = V()) { return o.set(this.pos.x + this.left.x * x + this.up.x * y + this.fwd.x * z, this.pos.y + this.left.y * x + this.up.y * y + this.fwd.y * z, this.pos.z + this.left.z * x + this.up.z * y + this.fwd.z * z); }
  toLocal(p, o = V()) { const x = p.x - this.pos.x, y = p.y - this.pos.y, z = p.z - this.pos.z; return o.set(x * this.left.x + y * this.left.y + z * this.left.z, x * this.up.x + y * this.up.y + z * this.up.z, x * this.fwd.x + y * this.fwd.y + z * this.fwd.z); }
  velAt(p, o = V()) { const rx = p.x - this.pos.x, ry = p.y - this.pos.y, rz = p.z - this.pos.z, w = this.w; return o.set(this.v.x + w.y * rz - w.z * ry, this.v.y + w.z * rx - w.x * rz, this.v.z + w.x * ry - w.y * rx); }
  // импульс J (вектор) в точке p
  impulse(p, jx, jy, jz) {
    const im = 1 / this.mass; this.v.x += jx * im; this.v.y += jy * im; this.v.z += jz * im;
    const rx = p.x - this.pos.x, ry = p.y - this.pos.y, rz = p.z - this.pos.z; this.torqueImp(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
  }
  torqueImp(tx, ty, tz) { const l = this.left, u = this.up, f = this.fwd, I = this.I, a = (tx * l.x + ty * l.y + tz * l.z) / I.x, b = (tx * u.x + ty * u.y + tz * u.z) / I.y, c = (tx * f.x + ty * f.y + tz * f.z) / I.z; this.w.x += l.x * a + u.x * b + f.x * c; this.w.y += l.y * a + u.y * b + f.y * c; this.w.z += l.z * a + u.z * b + f.z * c; }
  get mass() { return this.m + this.cargo; }
  grip(s) { let [mu, rr] = SURF[s] || SURF[0]; if (this.studs) { mu = s === S.ICE || s === S.BLACKICE ? .40 : mu * 1.14; } if (this.chains && (s === S.SNOW || s === S.TRAIL)) { mu *= 1.35; rr *= .62; } return [mu, rr]; }
  // input: t — газ (−1..1), s — руль, b — тормоз, h — ручник
  update(dt, inp, near) {
    this.near = near || []; const quiet = !this.engine && this.v.lengthSq() < .004 && this.w.lengthSq() < .004 && Math.abs(inp.t || 0) < .01;
    if (quiet) { this.sleep += dt; if (this.sleep > .6) { this.acc.set(0, 0, 0); this.speed = 0; this.rpm = damp(this.rpm, 0, 6, dt); return; } } else this.sleep = 0;
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) this.step(h, inp);
    this.acc.copy(this.v).sub(this.pv).divideScalar(Math.max(dt, .001)); this.pv.copy(this.v);
    if (!isFinite(this.pos.x + this.pos.y + this.v.x + this.w.y)) { console.warn('vehicle reset'); this.pos.set(0, 40, 0); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.q.set(0, 0, 0, 1); }
  }
  step(dt, inp) {
    const M = this.map, v = this.v, w = this.w; this.sync(); const sp = v.dot(this.fwd); this.speed = sp; const as = Math.abs(sp);
    // руль: на скорости меньше угол
    const maxA = lerp(.88, .22, sat(as / 24)); this.steer = damp(this.steer, (inp.s || 0) * maxA, inp.s ? 11 : 14, dt);
    // газ/тормоз/задний ход
    let thr = 0, brk = inp.b || 0, dir = this.gear === -1 ? -1 : 1; const t = inp.t || 0;
    if (t > .02) { if (sp < -.6) brk = Math.max(brk, t); else { thr = t; if (this.gear === -1) this.gear = 1; dir = 1; } } else if (t < -.02) { if (sp > .8) brk = Math.max(brk, -t); else { thr = -t; this.gear = -1; dir = -1; } }
    if (!this.engine || this.fuel <= 0) thr = 0; this.throttle = damp(this.throttle, thr, 9, dt); this.brake = brk;
    // обороты и передача
    const drv = (this.wheels[2].om + this.wheels[3].om) / 2, ratio = (this.gear === -1 ? 3.6 : GEARS[this.gear - 1]) * FINAL; let rp = Math.abs(drv) * ratio * 9.549;
    this.shiftT -= dt; if (this.gear > 0 && this.shiftT <= 0) { const vr = Math.abs(sp) / RW * ratio * 9.549; if (vr > 3500 && this.gear < 4 && this.throttle > .1) { this.gear++; this.shiftT = .5; } else if (vr < 1350 && this.gear > 1) { this.gear--; this.shiftT = .35; } }
    const clutch = this.shiftT > .28 ? .25 : 1; const target = this.engine ? Math.max(IDLE + this.throttle * 700, Math.min(rp, REDLINE + 200)) : 0; this.rpm = damp(this.rpm, target, this.engine ? 11 : 4, dt);
    const lim = rp > REDLINE ? 0 : 1; const cold = this.cond < 25 ? .75 : 1; const Fd = this.throttle * torque(Math.max(rp, 1100)) * ratio * .88 / RW * clutch * lim * this.power * cold * dir; const engBrake = this.engine && this.throttle < .04 ? clamp(sp * 240, -420, 420) : 0;
    v.y -= G * dt; let contacts = 0, slipSum = 0, muAll = 0; const im = this.mass;
    // пружины
    const P = this._p || (this._p = V()), vp = this._vp || (this._vp = V());
    for (const wh of this.wheels) {
      this.toWorld(wh.x, wh.y, wh.z, P); const h = M.height(P.x, P.z), d = (P.y - h) / Math.max(this.up.y, .35), max = .42 + RW; let c = max - d; wh.ground = c > 0 && this.up.y > .2; wh.pc = wh.comp;
      if (!wh.ground) { wh.comp = damp(wh.comp, 0, 14, dt); wh.N = 0; continue; } if (c > .36) c = .36 + (c - .36) * .5; wh.comp = c; contacts++;
      const n = M._n || (M._n = [0, 1, 0]); M.normal(P.x, P.z, n, .9); wh.n.set(n[0], n[1], n[2]); wh.p.set(P.x - this.up.x * d, h, P.z - this.up.z * d); wh.surf = M.surface(P.x, P.z);
      this.velAt(wh.p, vp); const cv = -(vp.x * n[0] + vp.y * n[1] + vp.z * n[2]); let F = 19200 * c + (cv > 0 ? 1750 : 2350) * cv; if (c > .27) F += (c - .27) * 145000; wh.N = clamp(F, 0, 20000);
    }
    // стабилизаторы
    for (const [a, b] of [[0, 1], [2, 3]]) { const A = this.wheels[a], B = this.wheels[b]; if (A.ground && B.ground) { const f = (A.comp - B.comp) * 8200; A.N = Math.max(0, A.N + f); B.N = Math.max(0, B.N - f); } }
    for (let i = 0; i < 4; i++) {
      const wh = this.wheels[i]; wh.steer = wh.front ? this.steer * (1 + (wh.x * this.steer > 0 ? .06 : 0)) : 0; const driven = !wh.front || this.up4;
      if (!wh.ground) { const tq = driven && this.throttle > .05 ? dir * 60 * this.throttle : 0; wh.om = clamp(wh.om + tq * dt, -95, 95) * (1 - dt * (brk > .1 || (inp.h && !wh.front) ? 9 : .5)); wh.spin += wh.om * dt; continue; }
      const n = wh.n, cs = Math.cos(wh.steer), sn = Math.sin(wh.steer); let fx = this.fwd.x * cs + this.left.x * sn, fy = this.fwd.y * cs + this.left.y * sn, fz = this.fwd.z * cs + this.left.z * sn; const k = fx * n.x + fy * n.y + fz * n.z; fx -= n.x * k; fy -= n.y * k; fz -= n.z * k; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
      const sx = n.y * fz - n.z * fy, sy = n.z * fx - n.x * fz, sz = n.x * fy - n.y * fx; this.velAt(wh.p, vp); const vl = vp.x * fx + vp.y * fy + vp.z * fz, vs = vp.x * sx + vp.y * sy + vp.z * sz;
      const [mu, rr] = this.grip(wh.surf), mq = im / 4 * .82, max = mu * wh.N * 1.52; muAll += mu / 4;
      let Fx = 0; if (driven) Fx += Fd / (this.up4 ? 4 : 2) - engBrake / 2;
      const lock = inp.h && !wh.front; const Bmax = brk * 3300 * (wh.front ? 1.15 : .8) + (lock ? 5200 : 0); const deep = wh.surf === S.SNOW ? (this.chains ? .55 : 1) * wh.N * .0135 * Math.abs(vl) : 0; const res = rr * wh.N + deep + Bmax; Fx -= clamp(vl * mq / dt, -res, res);
      let Fs = -vs * mq / dt * .55; const slipA = Math.abs(vs) / (Math.abs(vl) + 1.6); const muS = slipA > .22 ? lerp(1, .82, sat((slipA - .22) * 2.4)) : 1; Fs = clamp(Fs, -max * muS, max * muS); if (lock && as > 2) Fs *= .42;
      const tot = Math.hypot(Fx, Fs); let slip = 0; if (tot > max) { slip = sat((tot - max) / (max + 500)); const kx = max / tot; Fx *= kx; Fs *= kx; }
      // раскрутка колеса при пробуксовке
      const want = vl / RW; if (driven && Math.abs(Fd) > 200 && slip > .02) { wh.om = damp(wh.om, want + dir * slip * 34 * this.throttle, 6, dt); } else if ((brk > .3 || lock) && slip > .05) wh.om = damp(wh.om, want * .15, 14, dt); else wh.om = damp(wh.om, want, 24, dt);
      wh.spin += wh.om * dt; wh.slip = slip + sat(Math.abs(vs) / 5) * .8; slipSum += wh.slip; wh.vs = vs;
      const N = wh.N * dt, X = Fx * dt, Y = Fs * dt; this.impulse(wh.p, n.x * N + fx * X, n.y * N + fy * X, n.z * N + fz * X); wh.p.addScaledVector(this.up, .34); this.impulse(wh.p, sx * Y, sy * Y, sz * Y); wh.p.addScaledVector(this.up, -.34); // боковая сила выше земли: короткая машина не ложится набок
    }
    this.slipAvg = slipSum / 4;
    const land = this.air; if (contacts === 0) this.air += dt; else { if (land > .28 && this.onLand) this.onLand(land, Math.abs(this.pv.y)); this.air = 0; }
    // воздух, демпфирование
    const dr = 1.05 * v.length(); v.addScaledVector(v, -dr * dt / im); const wd = contacts ? .55 : .25; w.multiplyScalar(1 - wd * dt); if (contacts > 2) { const yw = w.dot(this.up); w.addScaledVector(this.up, -yw * .5 * dt); if (!inp.h && as > .6 && this.up.y > .6) { const lm = 2.1 * muAll * G / Math.max(as, 3), wy = clamp(sp * Math.tan(this.steer) / 2.24, -lm, lm); w.addScaledVector(this.up, (wy - yw) * Math.min(1, 4.2 * dt)); } }
    this.bodyGround(dt); this.collide(dt);
    // интегрирование
    this.pos.addScaledVector(v, dt); const q = this.q, hx = w.x * dt / 2, hy = w.y * dt / 2, hz = w.z * dt / 2, x = q.x, y = q.y, z = q.z, c = q.w; q.set(x + hx * c + hy * z - hz * y, y + hy * c + hz * x - hx * z, z + hz * c + hx * y - hy * x, c - hx * x - hy * y - hz * z).normalize();
    this.stuck = this.engine && this.throttle > .5 && as < .5 ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    this.pos.x = clamp(this.pos.x, -1006, 1006); this.pos.z = clamp(this.pos.z, -1006, 1006);
  }
  // углы кузова о землю (переворот, прыжки)
  bodyGround() {
    const P = this._q || (this._q = V()), vp = this._vq || (this._vq = V());
    for (const [x, y, z] of [[.74, -.16, 1.70], [-.74, -.16, 1.70], [.76, -.14, -1.70], [-.76, -.14, -1.70], [.70, 1.2, .9], [-.70, 1.2, .9], [.70, 1.2, .1], [-.70, 1.2, .1], [.80, .48, -1.66], [-.80, .48, -1.66]]) {
      this.toWorld(x, y, z, P); const h = this.map.height(P.x, P.z), d = h - P.y; if (d <= 0) continue; this.velAt(P, vp); const vn = vp.y; let j = 0; const me = this.mass * .22; if (vn < 0) j = -vn * me * 1.1; j += Math.min(d, .3) * me * 9 * .12; const f = .35 * j, l = Math.hypot(vp.x, vp.z) || 1, ff = Math.min(f, l * me * .5); this.impulse(P, -vp.x / l * ff, j, -vp.z / l * ff); if (vn < -2.2) this.bump(-vn * .8, P);
    }
  }
  collide() {
    if (!this.near.length) return; const T = this._t || (this._t = {}); const a = this.yaw; T.x = this.pos.x; T.z = this.pos.z; T.c = Math.cos(a); T.s = Math.sin(a); T.hx = .81; T.hz = 1.74; const y0 = this.pos.y - .5, y1 = this.pos.y + 1.2;
    for (const c of this.near) {
      if (!c.on || c.y1 < y0 + .12 || c.y0 > y1 || c.soft) continue; const h = rectHit(T, c); if (!h) continue; this.pos.x += h.nx * h.d * .8; this.pos.z += h.nz * h.d * .8; T.x = this.pos.x; T.z = this.pos.z;
      const p = this._c || (this._c = V()), vp = this._vc || (this._vc = V()); p.set(h.px, this.pos.y - .1, h.pz); this.velAt(p, vp); const vn = vp.x * h.nx + vp.z * h.nz; if (vn >= 0) continue; const rx = p.x - this.pos.x, rz = p.z - this.pos.z, rn = rx * h.nz - rz * h.nx, me = 1 / (1 / this.mass + rn * rn / this.I.y), j = -vn * me * 1.18; const tx = -h.nz, tz = h.nx, vt = vp.x * tx + vp.z * tz, jt = clamp(-vt * me * .3, -j * .3, j * .3); this.impulse(p, h.nx * j + tx * jt, 0, h.nz * j + tz * jt); if (vn < -1.1) this.bump(-vn, p, c);
    }
  }
  bump(s, p, c) { if (this.onBump) this.onBump(s, p, c); }
}
