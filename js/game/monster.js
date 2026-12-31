// Те, кто ждал слишком долго. «Адресат» — вытянутый, серый, с пустым лицом; «Провожатые» — такие же, но на четырёх.
// Двигаются рывками, по семь поз в секунду: глаз ловит их уже на новом месте.
import { THREE, M } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { clamp, lerp, damp, hash2 } from '../util.js';

const FUR = { t: 'h_fur', s: .5, c: 0xc8c2be }, SKIN = { t: 'h_skin', s: .5, c: 0xb0a8a4 };
// клочья свалявшейся шерсти
const rags = (g, n, y0, y1, r, len, sd) => { for (let i = 0; i < n; i++) { const a = hash2(i, sd, 1) * 6.28, y = y0 + (y1 - y0) * hash2(i, sd, 2), l = len * (.5 + hash2(i, sd, 3) * .8), x = Math.sin(a) * r, z = Math.cos(a) * r, w = .035 + hash2(i, sd, 4) * .04, cx = Math.cos(a) * w, cz = -Math.sin(a) * w; g.poly([[x - cx, y, z - cz, 0, 0], [x + cx, y, z + cz, .2, 0], [x * 1.35, y - l, z * 1.35, .1, 1]], FUR); } };
const part = (parent, x, y, z, fn) => { const p = new THREE.Group(); p.position.set(x, y, z); if (fn) { const g = new Geo(); g.raw = 1; fn(g); if (!g.empty) p.add(new THREE.Mesh(g.build(), M.double)); } parent.add(p); return p; };
// кость: сужается к низу, с выпирающим суставом
const bone = (g, len, a, b, o = FUR) => { g.cyl(0, -len, 0, b, a, len, 6, { ...o, ao: .8 }); g.ball(0, -len, 0, b * 1.3, b * 1.3, b * 1.3, { ...o }, 6, 4); rags(g, 9, -.05, -len * .8, (a + b) * .5, .26, len * 100 | 0); };
const claws = (g, y, n, l, sp) => { g.box(0, y - .07, .02, sp * 1.7, .10, .07, SKIN); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * sp * .52; g.beam([x, y - .05, .03], [x * 1.5, y - l * .55, .10], .030, .026, SKIN); g.beam([x * 1.5, y - l * .55, .10], [x * 1.7, y - l, .05], .024, .010, { t: 'white', c: 0x4a4640, raw: 1 }); } };

const faces = {}; const faceGeo = k => faces[k] || (faces[k] = (() => { const g = new Geo(); g.raw = 1; const u = (k & 1) * .5, v = (k >> 1) * .5, q = (a, b, c, d, ua, va, ub, vb) => g.quad(a, b, c, d, { t: 'h_face', fit: true, u0: u + ua * .5, v0: v + va * .5, uw: (ub - ua) * .5, vh: (vb - va) * .5, g: .06 }); q([-.155, -.19, .15], [.155, -.19, .15], [.165, .19, .165], [-.165, .19, .165], 0, 0, 1, 1); return g.build(); })());

// голова: узкая, кошачья, но слишком длинная; уши обвисли
function head(parent) {
  const n = part(parent, 0, 0, 0, g => { const R = (w, h, z, y = 0) => [[-w * .55, -h], [w * .55, -h], [w, -h * .45], [w, h * .6], [w * .6, h], [-w * .6, h], [-w, h * .6], [-w, -h * .45]].map(p => [p[0], p[1] + y, z]); const A = R(.17, .205, .15), B = R(.185, .20, -.02, .02), C = R(.11, .12, -.20, .05), band = (P, Q) => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; g.quad(P[j], P[i], Q[i], Q[j], FUR); } }; band(A, B); band(B, C); g.poly([...C].reverse().map(p => [...p, p[0] * 2, p[1] * 2]), FUR); g.poly(A.map(p => [p[0], p[1], p[2] - .002, p[0] * 2, p[1] * 2]), FUR); });
  n.face = new THREE.Mesh(faceGeo(0), M.double); n.add(n.face); n.setFace = k => { if (n.fk !== k) { n.fk = k; n.face.geometry = faceGeo(k); } }; n.setFace(0);
  n.ears = [1, -1].map(s => { const e = part(n, s * .13, .17, -.02, g => { g.poly([[-.06, 0, .03, 0, .4], [.07, 0, .0, .3, .4], [s * .10, .30, -.05, .15, 0]], FUR); g.poly([[-.05, 0, -.03, 0, .4], [.07, 0, .0, .3, .4], [s * .10, .30, -.05, .15, 0]], { t: 'h_skin', s: .5 }); }); e.rotation.z = -s * .75; return e; });
  // нижняя челюсть: отвисает целиком
  n.jaw = part(n, 0, -.12, .10, g => { g.box(0, -.09, .02, .20, .05, .10, FUR); }); n.jaw.visible = false; n.maw = new THREE.Mesh((() => { const g = new Geo(); g.raw = 1; g.quad([-.10, -.52, .13], [.10, -.52, .13], [.12, -.06, .168], [-.12, -.06, .168], { t: 'h_maw', fit: true, g: .05 }); return g.build(); })(), M.double); n.maw.visible = false; n.add(n.maw); return n;
}

export class Long {
  constructor(o = {}) {
    this.root = new THREE.Group(); this.crawl = !!o.crawl; this.k = o.k || .86; this.stretch = o.stretch || 1; this.h = 1; this.voice = 0; this.t = Math.random() * 20; this.ph = 0; this.speed = 0; this.pose = 'stand'; this.acc = 0; this.look2 = null; this.near = 0; this.cur = {}; this.tilt = 0; this.jawK = 0; this.bow = 0; this.seed = o.seed || Math.random() * 99 | 0; this.L = {};
    const thigh = .82, shin = .92, up = .98, fore = 1.05; this.hipY = thigh + shin + .06;
    this.hip = part(this.root, 0, this.hipY, 0, g => { g.ball(0, .02, 0, .17, .13, .12, FUR, 7, 4); });
    // туловище: рёбра, а живота почти нет
    this.body = part(this.hip, 0, .04, 0, g => { g.save().size(1, 1, .72); g.cyl(0, 0, 0, .14, .105, .34, 7, { ...FUR, ao: .7 }); g.cyl(0, .34, 0, .105, .235, .34, 7, FUR); g.cyl(0, .68, 0, .235, .16, .30, 7, { ...FUR, cap: 'h_fur' }); g.restore(); for (let i = 0; i < 4; i++) for (const s of [1, -1]) g.beam([s * .03, .40 + i * .105, .185 + i * .004], [s * (.17 + i * .012), .47 + i * .105, .06], .026, .02, SKIN); rags(g, 26, .35, .98, .19, .42, 7); rags(g, 12, .02, .3, .12, .34, 8); for (let i = 0; i < 7; i++) g.box(0, .05 + i * .135, -.13 - Math.sin(i / 6 * 3.1) * .045, .045, .06, .06, SKIN);
      // остатки того, во что были одеты, когда ещё ждали: шарф и сумка на ремне
      if (!o.crawl) { g.box(0, .90, .02, .30, .09, .26, { t: 'cloth', c: 0x3c3a3a, s: .5 }); g.quad([.05, .28, .20], [.17, .30, .19], [.16, .92, .15], [.05, .92, .16], { t: 'cloth', c: 0x343233, s: .5 }); } });
    this.neck = []; let p = this.body; for (let i = 0; i < 4; i++) { const q = part(p, 0, i ? .20 : .92, i ? 0 : .02, g => { g.cyl(0, 0, 0, .075 - i * .006, .066 - i * .006, .215, 6, FUR); g.ball(0, .0, -.05, .035, .035, .04, SKIN, 5, 3); rags(g, 5, .2, .02, .06, .16, 20 + i); }); this.neck.push(q); p = q; }
    this.headP = part(p, 0, .24, .02); this.head = head(this.headP);
    const arm = s => { const a = part(this.body, s * .24, .90, 0, g => bone(g, up, .054, .034)), f = part(a, 0, -up, 0, g => { bone(g, fore, .040, .024); claws(g, -fore, 4, .34, .085); }); return [a, f]; }; [this.aL, this.fL] = arm(1); [this.aR, this.fR] = arm(-1);
    const leg = s => { const a = part(this.hip, s * .11, 0, 0, g => bone(g, thigh, .072, .040)), f = part(a, 0, -thigh, 0, g => { bone(g, shin, .044, .026); g.box(0, -shin - .05, .10, .12, .07, .30, SKIN); }); return [a, f]; }; [this.lL, this.sL] = leg(1); [this.lR, this.sR] = leg(-1);
    this.root.scale.setScalar(this.k); this.snapPose();
  }
  // высота головы над землёй: куда смотреть камере
  get top() { return this.crawl ? 1.5 * this.k : (3.72 + (this.stretch - 1) * .84) * this.k * (1 - this.bow * .42); }
  place(x, y, z, a) { this.root.position.set(x, y, z); if (a !== undefined) this.root.rotation.y = a; }
  setPose(p) { if (this.pose !== p) { this.pose = p; this.acc = 1; } }
  // целевые углы позы
  want() {
    const T = this.t, r = i => hash2(Math.floor(T * 7), i, this.seed) - .5, s = Math.sin(this.ph), c = Math.cos(this.ph), am = clamp(this.speed / 1.6, 0, 1), near = this.near, W = { by: 0, bx: .16, bz: 0, n: [.10, .10, .06, .02], hx: -.18, hz: this.tilt, hy: 0, aL: [.05, 0, .10], aR: [.05, 0, .10], fL: -.12, fR: -.12, lL: 0, lR: 0, sL: .04, sR: .04 };
    W.bz = Math.sin(T * .6) * .02; W.aL[0] += r(1) * .05; W.aR[0] += r(2) * .05;
    if (this.crawl) { // на четырёх: спина ниже плеч, шея вывернута вверх
      const run = clamp(this.speed / 6, 0, 1); W.by = -.62 + Math.abs(s) * .10 * run; W.bx = 1.34 + c * .10 * run; W.n = [-.32, -.34, -.34, -.24]; W.hx = -.10; W.hz = this.tilt + r(3) * .25; const g = am * lerp(.55, .95, run); W.aL = [-1.36 + s * g, 0, .16]; W.aR = [-1.36 - Math.sin(this.ph + .6) * g, 0, .16]; W.fL = -.24 - Math.max(0, c) * g * .8; W.fR = -.24 - Math.max(0, -c) * g * .8; W.lL = -.86 - s * g; W.lR = -.86 + s * g; W.sL = 1.42 + Math.max(0, -c) * g; W.sR = 1.42 + Math.max(0, c) * g; return W;
    }
    if (this.speed > .05) { W.bx = .30 + near * .15; W.lL = s * .62 * am; W.lR = -s * .62 * am; W.sL = .10 + Math.max(0, -c) * .75 * am; W.sR = .10 + Math.max(0, c) * .75 * am; W.aL = [-s * .4 - .15, 0, .09]; W.aR = [s * .4 - .15, 0, .09]; W.fL = W.fR = -.45; W.by = -Math.abs(s) * .07; W.hz += r(4) * .3; W.hx = -.32; }
    if (this.pose === 'reach') { W.aL = [-1.78 + r(5) * .10, 0, .06]; W.aR = [-1.70 + r(6) * .10, 0, .06]; W.fL = W.fR = -.18; W.bx = .42; W.hx = -.46; }
    if (this.pose === 'point') { W.aR = [-1.52, 0, .05]; W.fR = -.05; W.hz = .25; }
    if (this.pose === 'hands') { W.aL = [-1.10, 0, -.26]; W.aR = [-1.10, 0, -.26]; W.fL = W.fR = -.55; W.bx = .30; W.hx = -.30; } // руки сложены лодочкой: просит
    if (this.pose === 'door') { W.aL = [-2.5, 0, .32]; W.aR = [-2.5, 0, .32]; W.fL = W.fR = -.45; W.bx = .34; W.n = [.25, .20, .1, .05]; }
    const b = this.bow; if (b > 0) { W.bx += b * .85; W.n = W.n.map(v => v + b * .06); W.hx -= b * .72; W.lL -= b * .95; W.lR -= b * .95; W.sL += b * 1.55; W.sR += b * 1.55; W.by -= b * .62; }
    return W;
  }
  set(W, k) {
    const C = this.cur, m = (key, v) => { C[key] = k >= 1 || C[key] === undefined ? v : lerp(C[key], v, k); return C[key]; }; this.hip.position.y = this.hipY + m('by', W.by); this.body.rotation.set(m('bx', W.bx), 0, m('bz', W.bz)); W.n.forEach((v, i) => { this.neck[i].rotation.set(m('n' + i, v), m('ny' + i, W.hy * .22), m('nz' + i, W.hz * .16)); this.neck[i].scale.y = i < 4 ? this.stretch : 1; });
    this.head.rotation.set(m('hx', W.hx), m('hy', W.hy * .3), m('hz', W.hz)); this.headP.scale.set(1, 1 / this.stretch, 1); const A = (g, n, v, s) => g.rotation.set(m(n + 'x', v[0]), 0, s * m(n + 'z', v[2])); A(this.aL, 'aL', W.aL, 1); A(this.aR, 'aR', W.aR, -1); this.fL.rotation.x = m('fL', W.fL); this.fR.rotation.x = m('fR', W.fR); this.lL.rotation.x = m('lL', W.lL); this.lR.rotation.x = m('lR', W.lR); this.sL.rotation.x = m('sL', W.sL); this.sR.rotation.x = m('sR', W.sR);
  }
  snapPose() { this.set(this.want(), 1); }
  update(dt) {
    this.t += dt; this.ph += this.speed * dt * (this.crawl ? 1.7 : 2.0) / this.k; this.acc += dt * 7; if (this.acc >= 1) { this.acc = 0; const W = this.want(); if (this.look2) { const p = this.root.position, a = Math.atan2(this.look2.x - p.x, this.look2.z - p.z) - this.root.rotation.y, w = Math.atan2(Math.sin(a), Math.cos(a)); W.hy = clamp(w, this.back ? -3 : -1.5, this.back ? 3 : 1.5); } this.set(W, this.speed > .05 ? .85 : .6); }
    // рот раскрывается только вблизи
    const j = this.jawK; this.head.maw.visible = j > .02; if (j > .02) { this.head.maw.scale.set(1, clamp(j, .05, 1.4), 1); this.head.maw.position.y = -.03 * (1 - j); }
  }
  setFace(k) { this.head.setFace(k); }
}
