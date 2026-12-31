// Построитель геометрии: примитивы со слоем текстуры, оттенком и свечением.
import * as THREE from '../../vendor/three.module.min.js';
import { tex, uvScale, mute } from './textures.js';
// оттенки тоже выцветают; raw — оставить как есть (коты, грузовик)
const FADED = new Map(), faded = c => { let v = FADED.get(c); if (v === undefined) { const m = mute(c >> 16 & 255, c >> 8 & 255, c & 255, .3); v = c === 0xffffff ? c : (Math.round(Math.min(255, m[0])) << 16) | (Math.round(Math.min(255, m[1])) << 8) | Math.round(Math.min(255, m[2])); FADED.set(c, v); } return v; };

const FACE = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
const NAMED = { side: ['px', 'nx', 'pz', 'nz'], top: ['py'], bottom: ['ny'], front: ['pz'], back: ['nz'], left: ['nx'], right: ['px'] };

export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.a = []; this.i = []; this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; this.st = []; this.tint = 0xffffff; }
  save() { this.st.push(this.m.slice()); return this; }
  restore() { this.m = this.st.pop(); return this; }
  mulm(r) { const m = this.m, o = new Array(12); for (let i = 0; i < 3; i++) { const a = m[i * 4], b = m[i * 4 + 1], c = m[i * 4 + 2], d = m[i * 4 + 3]; for (let j = 0; j < 4; j++) o[i * 4 + j] = a * r[j] + b * r[4 + j] + c * r[8 + j] + (j === 3 ? d : 0); } this.m = o; return this; }
  move(x, y, z) { return this.mulm([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]); }
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return this.mulm([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]); }
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return this.mulm([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]); }
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return this.mulm([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]); }
  size(x, y = x, z = x) { return this.mulm([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]); }
  at(x, y, z, ry, fn) { this.save().move(x, y, z); if (ry) this.rotY(ry); fn(this); return this.restore(); }
  pt(x, y, z) { const m = this.m; return [m[0] * x + m[1] * y + m[2] * z + m[3], m[4] * x + m[5] * y + m[6] * z + m[7], m[8] * x + m[9] * y + m[10] * z + m[11]]; }

  // v — массив вершин [x,y,z,u,v]; порядок против часовой стрелки
  poly(v, o = {}, nrm = null) {
    const m = this.m, name = o.t || 'white'; if (this.noSnow && name === 'roof_snow') return this; const L = tex(name), k = uvScale(name), col0 = o.c === undefined ? this.tint : o.c, col = this.raw || o.raw || (o.g || 0) > .9 ? col0 : faded(col0), g = o.g === undefined ? 0 : Math.round(o.g * 255), sw = o.sway || 0;
    const base = this.p.length / 3; let nx, ny, nz;
    const w = v.map(q => this.pt(q[0], q[1], q[2]));
    if (nrm) { nx = m[0] * nrm[0] + m[1] * nrm[1] + m[2] * nrm[2]; ny = m[4] * nrm[0] + m[5] * nrm[1] + m[6] * nrm[2]; nz = m[8] * nrm[0] + m[9] * nrm[1] + m[10] * nrm[2]; }
    else { const a = w[0], b = w[1], c = w[2]; const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    v.forEach((q, i) => {
      this.p.push(w[i][0], w[i][1], w[i][2]);
      const vn = q[6]; if (vn) { const a = m[0] * vn[0] + m[1] * vn[1] + m[2] * vn[2], b = m[4] * vn[0] + m[5] * vn[1] + m[6] * vn[2], c = m[8] * vn[0] + m[9] * vn[1] + m[10] * vn[2], q2 = Math.hypot(a, b, c) || 1; this.n.push(a / q2, b / q2, c / q2); } else this.n.push(nx, ny, nz);
      this.t.push(q[3] * k, q[4] * k);
      const f = q[5] === undefined ? 1 : q[5];
      this.c.push((col >> 16 & 255) * f, (col >> 8 & 255) * f, (col & 255) * f, g);
      this.a.push(L, typeof sw === 'function' ? sw(q[1]) : sw);
    });
    for (let i = 1; i < v.length - 1; i++) this.i.push(base, base + i, base + i + 1);
    return this;
  }
  // четырёхугольник a(лево-низ) b(право-низ) c(право-верх) d(лево-верх)
  quad(a, b, c, d, o = {}) {
    const s = o.s || 2, W = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), H = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const u0 = o.u0 || 0, v0 = o.v0 || 0, uw = o.fit ? (o.uw || 1) : W / s, vh = o.fit ? (o.vh || 1) : H / s, ao = o.ao || 1;
    const nu = o.div || Math.max(1, Math.min(10, Math.ceil(W / 4.2))), nv = o.div || Math.max(1, Math.min(10, Math.ceil(H / 4.2)));
    if (nu === 1 && nv === 1) return this.poly([[...a, u0, v0 + vh, ao], [...b, u0 + uw, v0 + vh, ao], [...c, u0 + uw, v0], [...d, u0, v0]], o);
    const P = (i, j) => { const s1 = i / nu, t1 = j / nv, r = [0, 1, 2].map(k => (a[k] * (1 - s1) + b[k] * s1) * (1 - t1) + (d[k] * (1 - s1) + c[k] * s1) * t1); return [r[0], r[1], r[2], u0 + uw * s1, v0 + vh * (1 - t1), ao + (1 - ao) * t1]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) this.poly([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], o);
    return this;
  }
  // коробка: центр по x,z; основание на y
  box(x, y, z, w, h, d, o = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h, skip = o.skip || '';
    const f = {}; for (const k of FACE) f[k] = o; const fo = o.f; if (fo) for (const key in fo) for (const k of (NAMED[key] || [key])) f[k] = { ...o, ...(typeof fo[key] === 'string' ? { t: fo[key] } : fo[key]) };
    if (this.noSnow && o.t !== 'roof_snow') for (const k of FACE) if (f[k].t === 'roof_snow') f[k] = o; const has = k => !skip.includes(k);
    if (has('px')) this.quad([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], f.px);
    if (has('nx')) this.quad([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], f.nx);
    if (has('pz')) this.quad([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], f.pz);
    if (has('nz')) this.quad([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], f.nz);
    if (has('py')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], { ...f.py, ao: 1 });
    if (has('ny')) this.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], { ...f.ny, ao: 1 });
    return this;
  }
  // прямоугольник на вертикальной стене (смотрит в +z)
  wall(x, y, z, w, h, o = {}) { return this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], o); }
  floor(x, y, z, w, d, o = {}) { return this.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], o); }
  // цилиндр/конус вдоль y
  cyl(x, y, z, r0, r1, h, seg = 6, o = {}) {
    const s = o.s || 2, per = Math.PI * 2, uN = o.uw || Math.max(1, Math.round(per * Math.max(r0, r1) / s)), vh = o.fit ? 1 : h / s, ph = o.ph || 0, ao = o.ao || 1, sl = (r0 - r1) / h;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * per + ph, a1 = (i + 1) / seg * per + ph, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), u0 = i / seg * uN, u1 = (i + 1) / seg * uN;
      const n0 = o.flat ? undefined : [c0, sl, s0], n1 = o.flat ? undefined : [c1, sl, s1];
      const A = [x + c1 * r0, y, z + s1 * r0, u1, vh, ao, n1], B = [x + c0 * r0, y, z + s0 * r0, u0, vh, ao, n0], C = [x + c0 * r1, y + h, z + s0 * r1, u0, 0, 1, n0], D = [x + c1 * r1, y + h, z + s1 * r1, u1, 0, 1, n1];
      if (r1 < 1e-4) this.poly([A, B, [x, y + h, z, (u0 + u1) / 2, 0, 1, undefined]], o); else if (r0 < 1e-4) this.poly([[x, y, z, (u0 + u1) / 2, vh, ao, undefined], C, D], o); else this.poly([A, B, C, D], o);
    }
    if (o.cap && r1 > 1e-4) { const v = []; for (let i = 0; i < seg; i++) { const a = -i / seg * per + ph; v.push([x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1, .5 + Math.cos(a) * .48, .5 + Math.sin(a) * .48]); } this.poly(v, { ...o, t: o.cap }); }
    if (o.cap0 && r0 > 1e-4) { const v = []; for (let i = 0; i < seg; i++) { const a = i / seg * per + ph; v.push([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0, .5 + Math.cos(a) * .48, .5 + Math.sin(a) * .48]); } this.poly(v, { ...o, t: o.cap0 }); }
    return this;
  }
  // балка между двумя точками
  beam(a, b, w, h, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), yaw = Math.atan2(dx, dz), pitch = -Math.asin(dy / L);
    this.save().move(...a).rotY(yaw).rotX(pitch); this.box(0, -h / 2, L / 2, w, h, L, o); return this.restore();
  }
  // двускатная крыша: конёк вдоль x; w — длина, d — глубина, h — подъём
  gable(x, y, z, w, d, h, o = {}) {
    const ov = o.over === undefined ? .45 : o.over, X = w / 2 + ov, dz = d / 2, k = h / dz, Z = dz + ov, yl = y - ov * k, th = o.th || .16, sn = o.snow === undefined ? .22 : o.snow;
    const side = o.gable || o.t, rt = { t: o.t, c: o.c, s: o.s }, sh = { t: o.under || 'boards_wood', c: 0x8a8a8a };
    // фронтоны
    for (const sx of [1, -1]) { const xx = x + sx * w / 2; const v = sx > 0 ? [[xx, y, z + dz, 0, h / 2], [xx, y, z - dz, d / 2, h / 2], [xx, y + h, z, d / 4, 0]] : [[xx, y, z - dz, 0, h / 2], [xx, y, z + dz, d / 2, h / 2], [xx, y + h, z, d / 4, 0]]; this.poly(v, { t: side, c: o.gc === undefined ? o.c : o.gc }); }
    for (const sz of [1, -1]) {
      const e = (px, py, off) => [px, py + off, 0];
      const a = [x - X * sz, yl, z + Z * sz], b = [x + X * sz, yl, z + Z * sz], c = [x + X * sz, y + h, z], d1 = [x - X * sz, y + h, z];
      const up = (p, q) => [p[0], p[1] + q, p[2]];
      this.quad(up(a, th), up(b, th), up(c, th), up(d1, th), rt);
      this.quad(b, a, d1, c, sh);
      this.quad(a, b, up(b, th), up(a, th), { t: 'boards', c: o.trim || 0xc8c4b8 });
      for (const sx of [1, -1]) { const p = sx > 0 ? [b, c] : [d1, a]; this.quad(p[0], p[1], up(p[1], th), up(p[0], th), { t: 'boards', c: o.trim || 0xc8c4b8 }); }
      if (sn) { // снежная шапка
        const i = .12, s0 = [x - (X - i) * sz, yl + i * k, z + (Z - i) * sz], s1 = [x + (X - i) * sz, yl + i * k, z + (Z - i) * sz], s2 = [x + (X - i) * sz, y + h, z], s3 = [x - (X - i) * sz, y + h, z], T0 = th + .01, T1 = th + sn;
        const so = { t: 'roof_snow' };
        this.quad(up(s0, T1), up(s1, T1), up(s2, T1 + .06), up(s3, T1 + .06), so); this.quad(up(s0, T0), up(s1, T0), up(s1, T1), up(s0, T1), { ...so, c: 0xd3dcec });
        this.quad(up(s1, T0), up(s2, T0), up(s2, T1 + .06), up(s1, T1), { ...so, c: 0xdde5f2 }); this.quad(up(s3, T0), up(s0, T0), up(s0, T1), up(s3, T1 + .06), { ...so, c: 0xdde5f2 });
      }
    }
    return this;
  }
  // крестовой билборд
  cross(x, y, z, w, h, o = {}, n = 2) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI + (o.ph || .4), c = Math.cos(a) * w / 2, s = Math.sin(a) * w / 2; this.poly([[x - c, y, z - s, 0, 1], [x + c, y, z + s, 1, 1], [x + c, y + h, z + s, 1, 0], [x - c, y + h, z - s, 0, 0]], o, [0, 1, 0]); } return this; }
  // низкополигональный шар/купол
  ball(x, y, z, rx, ry, rz, o = {}, su = 8, sv = 5, vmin = 0) {
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) {
      const V = (a, b) => { const th = a / su * Math.PI * 2, ph = (vmin + (1 - vmin) * b / sv) * Math.PI - Math.PI / 2, cp = Math.cos(ph), nx = Math.cos(th) * cp, ny = Math.sin(ph), nz = Math.sin(th) * cp; return [x + nx * rx, y + ny * ry, z + nz * rz, a / su * (o.uw || 2), (1 - b / sv) * (o.vh || 1), 1, [nx / rx, ny / ry, nz / rz]]; };
      const a = V(i + 1, j), b = V(i, j), c = V(i, j + 1), d = V(i + 1, j + 1);
      if (j === 0 && vmin === 0) this.poly([a, c, d], o); else if (j === sv - 1) this.poly([a, b, c], o); else this.poly([a, b, c, d], o);
    }
    return this;
  }
  add(g) { const b = this.p.length / 3; for (let i = 0; i < g.p.length; i += 3) { const q = this.pt(g.p[i], g.p[i + 1], g.p[i + 2]); this.p.push(...q); const m = this.m, nx = g.n[i], ny = g.n[i + 1], nz = g.n[i + 2]; this.n.push(m[0] * nx + m[1] * ny + m[2] * nz, m[4] * nx + m[5] * ny + m[6] * nz, m[8] * nx + m[9] * ny + m[10] * nz); } for (const v of g.t) this.t.push(v); for (const v of g.c) this.c.push(v); for (const v of g.a) this.a.push(v); for (const v of g.i) this.i.push(v + b); return this; }
  get empty() { return this.i.length === 0; }
  build() {
    const g = new THREE.BufferGeometry(), nv = this.p.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    const n = new Int8Array(nv * 4); for (let i = 0; i < nv; i++) { n[i * 4] = Math.round(this.n[i * 3] * 127); n[i * 4 + 1] = Math.round(this.n[i * 3 + 1] * 127); n[i * 4 + 2] = Math.round(this.n[i * 3 + 2] * 127); }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c.map(v => v > 255 ? 255 : v < 0 ? 0 : v)), 4, true));
    g.setAttribute('aux', new THREE.BufferAttribute(new Uint16Array(this.a), 2, false));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    g.computeBoundingSphere(); return g;
  }
}
