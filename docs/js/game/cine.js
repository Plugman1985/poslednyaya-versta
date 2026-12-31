// Операторская работа: автопилот для проездов и живая заставка.
import { THREE } from '../gfx/psx.js';
import { clamp, smooth, lerp, wrapAngle } from '../util.js';

const V3 = THREE.Vector3, a1 = new V3(), a2 = new V3();
export const setFov = (C, f) => { const k = C.aspect < 1 ? Math.min(92, f * (1 + (1 - C.aspect) * .55)) : f; if (Math.abs(C.fov - k) > .05) { C.fov = k; C.updateProjectionMatrix(); } };
export const aim = (C, x, y, z, tx, ty, tz, f = 50) => { C.position.set(x, y, z); C.lookAt(tx, ty, tz); setFov(C, f); };

// Ведёт машину вдоль дороги с заданной скоростью
export class Pilot {
  constructor(G, road, s, dir = 1, v = 12, T = G.truck) { this.G = G; this.T = T; this.road = road; this.R = G.map.roads[road]; this.s = s; this.dir = dir; this.v = v; this.near = []; const p = G.map.at(road, s); T.place(p.x, p.z, Math.atan2(p.dx * dir, p.dz * dir)); T.engine = true; T.v.copy(T.fwd).multiplyScalar(v * .85); T.fuel = Math.max(T.fuel, 20); }
  at(d) { return this.G.map.at(this.road, clamp(this.s + this.dir * d, 0, this.R.len)); }
  get left() { return this.dir > 0 ? this.R.len - this.s : this.s; }
  update(dt, slow = 0) {
    const T = this.T, m = this.G.map; let best = 1e9, bs = this.s; for (let k = -12; k <= 12; k++) { const s = this.s + k; if (s < 0 || s > this.R.len) continue; const c = m.at(this.road, s), d = Math.hypot(c.x - T.pos.x, c.z - T.pos.z); if (d < best) { best = d; bs = s; } } this.s = bs;
    const sp = Math.abs(T.speed), l = this.at(6 + sp * .75), l2 = this.at(12 + sp * 1.6), e = wrapAngle(Math.atan2(l.x - T.pos.x, l.z - T.pos.z) - T.yaw), cv = Math.abs(wrapAngle(Math.atan2(l2.dx, l2.dz) - Math.atan2(l.dx, l.dz))), end = this.left < 14, tv = end ? 0 : this.v * (1 - Math.min(.6, cv * 1.1)) * (1 - slow); T.update(dt, { t: T.speed < tv ? clamp((tv - T.speed) * .8, .12, 1) : 0, b: T.speed > tv + 1.6 ? .5 : end ? .6 : 0, s: clamp(e * 2.6, -1, 1) }, this.near);
  }
}

// Заставка: несколько живых видов, сменяют друг друга через затемнение
export function titleCine(G) {
  const C = G.cam, S = G.W.spots, T = G.truck, H = (x, z) => G.map.height(x, z), still = Math.max(0, G.set.shake === 0 ? 1 : 0); void still; let pil = null; const park = () => { pil = null; const s = S.truckstart; if (Math.hypot(T.pos.x - s.x, T.pos.z - s.z) > .5) T.place(s.x, s.z, s.a); T.engine = true; };
  const shots = [
    // тракт: машина выезжает из темноты и проходит мимо
    () => { pil = new Pilot(G, 'tract', 1040, 1, 11.5); const p = G.map.at('tract', 1118), x = p.x - p.dz * 4.6, z = p.z + p.dx * 4.6, y = H(x, z) + 1.25; return { d: 13, f: t => { const q = T.pos, k = smooth(0, 1, t / 13); aim(C, x, y + k * .5, z, q.x, q.y + .5, q.z, 46 - 8 * Math.abs(k - .5)); } }; },
    // площадь с ёлкой
    () => { park(); const cx = -281, cz = 227, y = H(cx, cz); return { d: 14, f: t => { const a = -.75 + t * .035, r = 27 - t * .35; aim(C, cx + Math.sin(a) * r, y + 5.4 + t * .06, cz + Math.cos(a) * r, cx, y + 5.2, cz, 52); } }; },
    // с птичьего полёта за машиной
    () => { pil = new Pilot(G, 'tract', 1300, 1, 13); const o = new V3(); let first = true; return { d: 14, f: (t, dt) => { const q = T.pos; a1.set(q.x - Math.sin(T.yaw + .5) * 15, q.y + 9.5 - t * .28, q.z - Math.cos(T.yaw + .5) * 15); if (first) { o.copy(a1); first = false; } else o.lerp(a1, 1 - Math.exp(-1.6 * dt)); const gy = H(o.x, o.z) + 2; aim(C, o.x, Math.max(o.y, gy), o.z, q.x + T.fwd.x * 5, q.y + 1.2, q.z + T.fwd.z * 5, 52); } }; },
    // маяк через лёд
    () => { park(); const y = H(-412, -806); return { d: 13, f: t => { aim(C, -372 + t * .6, .5 + 2.2 + t * .12, -752 - t * .4, -412, y + 9, -806, 50); } }; },
    // у почты: «Сизарь» прогревается
    () => { park(); const q = T.pos; return { d: 13, f: t => { const a = T.yaw + .62 + t * .022; aim(C, q.x + Math.sin(a) * 6.1, q.y + .35 + t * .045, q.z + Math.cos(a) * 6.1, q.x, q.y + .75, q.z, 44); } }; },
    // лунка и сияние
    () => { park(); const s = S.lyova, y = H(s.x, s.z); G.env.auroraBoost = .25; return { d: 13, f: t => { aim(C, s.x + 10.5 - t * .16, y + 1.5 + t * .05, s.z + 13, s.x - 3, y + 5.4, s.z - 4, 60); } }; },
    // за рулём
    () => { pil = new Pilot(G, 'forest', 70, 1, 10); return { d: 14, f: t => { T.toWorld(-.02, .98, -.02, C.position); C.quaternion.copy(T.q); a2.copy(C.position).addScaledVector(T.fwd, 10).addScaledVector(T.up, -1.35).addScaledVector(T.left, .35 * Math.sin(t * .3)); C.lookAt(a2); setFov(C, 62); G.cabShot = true; } }; },
  ];
  let i = -1, t = 0, cur = null, out = false; const next = () => { i = (i + 1) % shots.length; t = 0; G.env.auroraBoost = 0; G.cabShot = false; cur = shots[i](); cur.f(0, .016); G.env.update(.001, C.position); G.stream(C.position.x, C.position.z); }; G.auto = dt => { if (pil) pil.update(dt); else T.update(dt, { t: 0, s: 0, b: 1, h: true }, []); }; next(); G.titleShot = n => { i = n - 1; out = false; next(); };
  return dt => { t += dt; if (!out && t > cur.d - .8) { out = true; G.fade(1, .75).then(() => { if (!G.title || G.going) return; next(); out = false; G.fade(0, .9); }); } cur.f(t, dt); };
}
export { smooth, lerp };
