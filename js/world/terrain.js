// Участки мира 128×128 м: рельеф, полотно дорог, лес, столбы с проводами. Строятся по мере движения.
import { THREE, M, U, SNAP, FOG } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { tex } from '../gfx/textures.js';
import { clamp, lerp, smooth, fbm, noise2, hash2, rng, sat } from '../util.js';
import { S, HALF, PLACES, lakeR, LAKE } from './map.js';

export const CH = 128, NC = HALF * 2 / CH, Q = 32, STEP = CH / Q;
const SP = 7.2; // шаг посадки деревьев
export const TREE = { SPRUCE: 0, SPRUCE2: 1, SPRUCE3: 2, BIRCH: 3, BIRCH2: 4, BUSH: 5, ROCK: 6, STUMP: 7, PINE: 8 };
const TRUNK = [.32, .3, .36, .2, .18, 0, .9, .35, .3];

function treeGeos() {
  const out = [], sw = k => y => clamp(y * k, 0, 255);
  const spruce = (tx, n, r, h, seg) => { const g = new Geo(); g.cyl(0, -.4, 0, .2, .13, 1.9, 5, { t: 'bark', s: 1 }); for (let i = 0; i < n; i++) { const t = i / n, y = .75 + t * h * .86, rr = r * (1 - t * .8), hh = h / n * 1.75; g.cyl(0, y, 0, rr, 0, hh, seg, { t: tx, fit: true, uw: 2, ph: i * .5, flat: true, sway: sw(5) }); } return g.build(); };
  out[0] = spruce('spruce_a', 4, 1.9, 7.2, 7); out[1] = spruce('spruce_b', 5, 2.05, 9.6, 7); out[2] = spruce('spruce_c', 3, 1.35, 3.9, 6);
  const birch = (tx, h, w) => { const g = new Geo(); g.cyl(0, -.3, 0, .13, .05, h * .86, 5, { t: 'birch', s: 1 }); g.cross(0, h * .3, 0, w, h * .72, { t: tx, sway: sw(10) }, 3); return g.build(); };
  out[3] = birch('twigs', 7, 4.6); out[4] = birch('twigs_b', 8.6, 4.2);
  { const g = new Geo(); g.cross(0, -.1, 0, 1.9, 1.5, { t: 'bush', sway: sw(30) }, 2); out[5] = g.build(); }
  { const g = new Geo(); g.ball(0, -.1, 0, 1, .8, .85, { t: 'rock' }, 6, 4, .3); g.ball(0, .12, 0, .86, .64, .72, { t: 'roof_snow' }, 6, 3, .55); out[6] = g.build(); }
  { const g = new Geo(); g.cyl(0, -.2, 0, .34, .3, .7, 6, { t: 'bark', s: 1, cap: 'log_end' }); g.ball(0, .5, 0, .33, .16, .33, { t: 'roof_snow' }, 6, 3, .5); out[7] = g.build(); }
  { const g = new Geo(); g.cyl(0, -.3, 0, .24, .14, 7.4, 6, { t: 'bark', s: 1, c: 0xd8a080 }); for (const [x, y, z, s] of [[0, 7.6, 0, 3.4], [1, 6.2, .5, 2.4], [-1, 5.7, -.4, 2.2], [.2, 5, -1, 1.8]]) g.cross(x, y - s * .45, z, s, s * .8, { t: 'pine', sway: sw(8), ph: x }, 2); out[8] = g.build(); }
  return out;
}

export class Terrain {
  constructor(map, scene) {
    this.map = map; this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.chunks = new Map(); this.trees = new Map(); this.geos = treeGeos(); this.clear = []; this.extra = new Map();
    this.lineMat = new THREE.ShaderMaterial({ uniforms: { ...U }, vertexShader: `varying vec3 vWp; ${SNAP} void main(){ vWp=position; gl_Position=snap(projectionMatrix*viewMatrix*vec4(position,1.)); }`, fragmentShader: `varying vec3 vWp; ${FOG} void main(){ gl_FragColor=vec4(applyFog(vec3(.05,.06,.09),vWp),1.); }` });
    this.poles = this.planPoles();
  }
  key(cx, cz) { return cz * 64 + cx; }
  // круги, где деревья не растут: {x,z,r}
  addClear(x, z, r) { this.clear.push({ x, z, r }); }

  /* --- лес --- */
  treeList(cx, cz) {
    const k = this.key(cx, cz); let L = this.trees.get(k); if (L) return L; L = []; this.trees.set(k, L);
    const x0 = cx * CH - HALF, z0 = cz * CH - HALF, n = Math.floor(CH / SP), m = this.map, near = this.clear.filter(c => c.x > x0 - c.r && c.x < x0 + CH + c.r && c.z > z0 - c.r && c.z < z0 + CH + c.r);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = cx * 100 + i, b = cz * 100 + j, x = x0 + (i + .1 + hash2(a, b, 1) * .8) * SP, z = z0 + (j + .1 + hash2(a, b, 2) * .8) * SP, h = m.height(x, z), sf = m.surface(x, z), rd = m.roadDist(x, z);
      if (sf === S.ICE || rd < 6.6 || Math.abs(x) > 1012 || Math.abs(z) > 1012) continue;
      let ok = true; for (const c of near) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) { ok = false; break; } if (!ok) continue;
      const f = fbm(x / 130, z / 130, 3, 41), nn = m.normal(x, z), alt = smooth(74, 58, h), u = hash2(a, b, 3); let p = (.07 + .9 * smooth(.40, .62, f)) * alt; if (h < 2) p *= .1; if (nn[1] < .78) p *= .3;
      if (rd < 11) p = Math.max(p * .5, .12 * alt);
      const t = hash2(a, b, 4), grove = noise2(x / 75, z / 75, 51); let type, s;
      if (u < p) { if (grove > .64) type = t < .55 ? 3 : t < .85 ? 4 : t < .93 ? 5 : 2; else if (grove < .2) type = t < .5 ? 8 : t < .8 ? 1 : 2; else type = t < .40 ? 0 : t < .68 ? 1 : t < .86 ? 2 : t < .92 ? 3 : t < .97 ? 5 : 7; s = type === 5 ? .7 + t : .74 + hash2(a, b, 5) * .62; }
      else if (u > .985 - (h > 60 ? .1 : 0)) { type = 6; s = .5 + hash2(a, b, 5) * 1.3; } else if (u > .955 && h > 1) { type = 5; s = .6 + t * .7; } else continue;
      L.push({ x, y: h, z, s, type, a: hash2(a, b, 6) * 6.283, r: TRUNK[type] * s, on: true, y0: h - 1, y1: h + 6 });
    }
    return L;
  }
  treesNear(x, z, R, out) {
    if (this.off) return out;
    const a0 = Math.floor((x - R + HALF) / CH), a1 = Math.floor((x + R + HALF) / CH), b0 = Math.floor((z - R + HALF) / CH), b1 = Math.floor((z + R + HALF) / CH);
    for (let cz = b0; cz <= b1; cz++) for (let cx = a0; cx <= a1; cx++) if (cx >= 0 && cz >= 0 && cx < NC && cz < NC) for (const t of this.treeList(cx, cz)) if (t.r > 0 && Math.abs(t.x - x) < R && Math.abs(t.z - z) < R) out.push(t);
    return out;
  }

  /* --- столбы с проводами вдоль дорог --- */
  planPoles() {
    const list = [], m = this.map;
    for (const [id, side, from, to] of [['tract', 1, 30, 2205], ['coast', -1, 40, 700], ['forest', 1, 26, 480], ['rail', 1, 30, 290], ['dacha', -1, 24, 330], ['serp', 1, 60, 930]]) {
      const R = m.roads[id]; let prev = null; for (let s = from; s < Math.min(to, R.len - 12); s += 44) { const p = m.at(id, s), o = (R.w + 3.4) * side, x = p.x - p.dz * o, z = p.z + p.dx * o; if (m.roadDist(x, z) < 3.4) { prev = null; continue; } const q = { x, z, y: m.height(x, z), a: Math.atan2(p.dx, p.dz), prev, h: 7.2 }; prev = q; list.push(q); this.addClear(x, z, 3.2); }
    }
    return list;
  }

  /* --- построение участка --- */
  build(cx, cz) {
    const k = this.key(cx, cz); if (this.chunks.has(k)) return this.chunks.get(k);
    const m = this.map, x0 = cx * CH - HALF, z0 = cz * CH - HALF, grp = new THREE.Group(), n = Q + 1, nv = n * n;
    // рельеф
    const pos = new Float32Array(nv * 3), nor = new Int8Array(nv * 4), uv = new Float32Array(nv * 2), col = new Uint8Array(nv * 4), aux = new Uint16Array(nv * 2), nn = [0, 1, 0];
    const Ls = tex('snow'), Lw = tex('snow_wind'), Ly = tex('yard'), Li = tex('ice'), Lr = tex('rock');
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = x0 + i * STEP, z = z0 + j * STEP, q = j * n + i; let y = m.height(x, z); const rd0 = m.roadDist(x, z), sf = m.surface(x, z), gi = Math.round((z + HALF) / 2) * 1025 + Math.round((x + HALF) / 2), yd = m.yard[gi] / 255, dv = m.driveAt(gi), rd = dv ? rd0 + 1.6 : rd0;
      if (sf !== S.ICE && sf !== S.SNOW && rd < 5) y -= .38;
      pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z; m.normal(x, z, nn, 2.4); nor[q * 4] = nn[0] * 127; nor[q * 4 + 1] = nn[1] * 127; nor[q * 4 + 2] = nn[2] * 127;
      const ts = sf === S.ICE ? 1 / 5 : 1 / 3; uv[q * 2] = x * ts * .5; uv[q * 2 + 1] = z * ts * .5;
      let c = .93 + (fbm(x / 26, z / 26, 2, 61) - .5) * .26; const near = 1 - smooth(4, 12, rd); let r = c, g = c, b = c * 1.01; r *= 1 - near * .07; g *= 1 - near * .05; if (yd > 0) { r *= 1 - yd * .13; g *= 1 - yd * .1; b *= 1 - yd * .06; }
      col[q * 4] = clamp(r * 255, 0, 255); col[q * 4 + 1] = clamp(g * 255, 0, 255); col[q * 4 + 2] = clamp(b * 255, 0, 255);
      const cxm = x + STEP / 2, czm = z + STEP / 2, sfm = m.surface(cxm, czm); m.normal(cxm, czm, nn, 2);
      aux[q * 2] = sfm === S.ICE && sf === S.ICE ? Li : nn[1] < .72 ? Lr : yd > .5 ? Ly : noise2(x / 21, z / 21, 71) > .6 ? Lw : Ls;
    }
    const idx = new Uint16Array(Q * Q * 6); let p = 0; for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[p++] = c; idx[p++] = d; idx[p++] = a; idx[p++] = d; idx[p++] = b; idx[p++] = a; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const tm = new THREE.Mesh(g, M.ground); grp.add(tm);
    // дороги и всё, что вдоль них
    const G = new Geo(), D = new Geo(), wires = []; this.buildRoads(G, x0, z0); this.buildPoles(G, wires, x0, z0); this.buildRail(G, x0, z0);
    for (const i of m.ice) if (i.x >= x0 && i.x < x0 + CH && i.z >= z0 && i.z < z0 + CH) this.icePatch(D, i);
    const ex = this.extra.get(k); if (ex) for (const f of ex) f(G);
    if (!G.empty) grp.add(new THREE.Mesh(G.build(), M.ground)); if (!D.empty) { const d = new THREE.Mesh(D.build(), M.decal); d.renderOrder = 1; grp.add(d); }
    if (wires.length) { const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wires), 3)); grp.add(new THREE.LineSegments(w, this.lineMat)); }
    // деревья
    const by = {}; for (const t of this.treeList(cx, cz)) (by[t.type] || (by[t.type] = [])).push(t);
    const mt = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3();
    for (const t in by) { const im = new THREE.InstancedMesh(this.geos[t], M.double, by[t].length); by[t].forEach((q, i) => { qt.setFromAxisAngle(up, q.a); im.setMatrixAt(i, mt.compose(v.set(q.x, q.y, q.z), qt, sc.set(q.s, q.s * (.92 + (q.a % 1) * .2), q.s))); }); im.computeBoundingSphere(); im.userData.shared = true; grp.add(im); }
    const c = { cx, cz, x: x0 + CH / 2, z: z0 + CH / 2, group: grp }; this.group.add(grp); this.chunks.set(k, c); return c;
  }
  buildRoads(G, x0, z0) {
    const m = this.map, x1 = x0 + CH, z1 = z0 + CH;
    for (const id in m.roads) {
      const R = m.roads[id]; if (R.hidden) continue; const P = R.pts, w = R.w, lift = id === 'tract' ? .1 : id === 'coast' || id === 'forest' || id === 'dacha' || id === 'serp' || id === 'ice' ? .07 : .045;
      const sec = i => { const p = P[i], ox = -p.dz, oz = p.dx, at = (o, dy) => [p.x + ox * o, m.height(p.x + ox * o, p.z + oz * o) + dy, p.z + oz * o]; const other = o => { const X = p.x + ox * o, Z = p.z + oz * o, gi = Math.round((Z + HALF) / 2) * 1025 + Math.round((X + HALF) / 2); return m.rid[gi] !== R.index && m.rd[gi] < 5; };
        const yd = o => { const X = p.x + ox * o, Z = p.z + oz * o, gi = Math.round((Z + HALF) / 2) * 1025 + Math.round((X + HALF) / 2); return m.yard[gi] > 90; }; const b = o => R.surf === S.ICEROAD || other(o) || other(o * 1.3) ? -.06 : yd(o) || yd(o * 1.25) ? .03 : .16 + noise2(p.s / 5, o, 7) * .34; const L = b(-(w + .8)), T = b(w + .8);
        return { s: p.s, l0: at(-(w + 2.3), -.12), l1: at(-(w + .8), L), l2: at(-w, lift), c: at(0, lift + .03), r2: at(w, lift), r1: at(w + .8, T), r0: at(w + 2.3, -.12) }; };
      for (let i = 0; i < P.length - 1; i++) {
        const mx = (P[i].x + P[i + 1].x) / 2, mz = (P[i].z + P[i + 1].z) / 2; if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
        const a = sec(i), b = sec(i + 1), v0 = a.s / R.tile, v1 = b.s / R.tile, o = { t: R.tex };
        // z вперёд по дороге: слева направо
        const strip = (A, B, C, E, u0, u1, opt) => G.poly([[...A, u0, v0], [...B, u1, v0], [...C, u1, v1], [...E, u0, v1]], opt, [0, 1, 0]);
        const face = (A, B, C, E, u0, u1, opt) => { const ux = B[0] - A[0], uz = B[2] - A[2], vx = E[0] - A[0], vz = E[2] - A[2]; (uz * vx - ux * vz) > 0 ? strip(A, B, C, E, u0, u1, opt) : G.poly([[...B, u1, v0], [...A, u0, v0], [...E, u0, v1], [...C, u1, v1]], opt, [0, 1, 0]); };
        face(a.l2, a.c, b.c, b.l2, 0, .5, o); face(a.c, a.r2, b.r2, b.c, .5, 1, o);
        const sn = { t: 'snow', c: 0xe9eef6 }, sd = { t: 'snow_dirty' };
        const berm = (A, B, C, E, op) => { const v = [[...A, 0, v0 * 3], [...B, .5, v0 * 3], [...C, .5, v1 * 3], [...E, 0, v1 * 3]]; const ux = B[0] - A[0], uz = B[2] - A[2], vx = E[0] - A[0], vz = E[2] - A[2]; G.poly((uz * vx - ux * vz) > 0 ? v : [v[1], v[0], v[3], v[2]], op); };
        berm(a.l0, a.l1, b.l1, b.l0, sn); berm(a.l1, a.l2, b.l2, b.l1, sd); berm(a.r2, a.r1, b.r1, b.r2, sd); berm(a.r1, a.r0, b.r0, b.r1, sn);
      }
      // верстовые столбы и световозвращатели
      if (id === 'tract') {
        const st = this.verstStep = R.len / 7.02;
        for (let v = 40; v <= 47; v++) { const p = m.at(id, clamp((v - 40) * st + 6, 3, R.len - 3)), o = w + 1.7, x = p.x - p.dz * o, z = p.z + p.dx * o; if (x < x0 || x >= x1 || z < z0 || z >= z1) continue; G.at(x, m.height(x, z), z, Math.atan2(p.dx, p.dz), g => { g.box(0, -.3, 0, .16, 2.5, .16, { t: 'verst', s: 1 }); g.box(0, 2.15, 0, .62, .62, .07, { t: 'km_' + v, fit: true, f: { side: 'km_' + v } }); g.box(0, 2.77, 0, .7, .1, .16, { t: 'roof_snow' }); }); }
      }
      if (id === 'tract' || id === 'coast' || id === 'serp') for (let s = 14; s < R.len; s += id === 'serp' ? 17 : 34) for (const sd of [-1, 1]) { const p = m.at(id, s), o = (w + 1.15) * sd, x = p.x - p.dz * o, z = p.z + p.dx * o; if (x < x0 || x >= x1 || z < z0 || z >= z1 || m.roadDist(x, z) < w + .6) continue; G.at(x, m.height(x, z), z, Math.atan2(p.dx, p.dz), g => { g.box(0, -.2, 0, .1, 1.05, .06, { t: 'metal', c: 0xf0f0ea }); g.box(0, .6, 0, .11, .13, .075, { t: 'white', c: sd > 0 ? 0xff5a3c : 0xffffff }); g.box(0, .85, 0, .12, .07, .08, { t: 'roof_snow' }); }); }
      if (id === 'ice') for (let s = 70; s < R.len - 26; s += 22) for (const sd of [-1, 1]) { const p = m.at(id, s), o = (w + 1) * sd, x = p.x - p.dz * o, z = p.z + p.dx * o; if (x < x0 || x >= x1 || z < z0 || z >= z1) continue; G.at(x, m.height(x, z), z, Math.atan2(p.dx, p.dz), g => { g.cyl(0, -.2, 0, .035, .03, 1.7, 4, { t: 'boards_wood' }); g.quad([0, 1.15, 0], [.34, 1.2, .02], [.34, 1.42, .02], [0, 1.46, 0], { t: 'white', c: 0xd2392e }); g.quad([.34, 1.2, .02], [0, 1.15, 0], [0, 1.46, 0], [.34, 1.42, .02], { t: 'white', c: 0xd2392e }); }); }
    }
  }
  icePatch(D, i) { const m = this.map, n = 5; for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) { const P = (u, v) => { const x = (u / n - .5) * 2 * i.r, z = (v / n - .5) * 2 * i.r, X = i.x + x * Math.cos(i.a) - z * Math.sin(i.a), Z = i.z + x * Math.sin(i.a) + z * Math.cos(i.a); return [X, m.height(X, Z) + .135, Z, u / n, v / n]; }; D.poly([P(a, b + 1), P(a + 1, b + 1), P(a + 1, b), P(a, b)], { t: 'ice_patch' }, [0, 1, 0]); } }
  buildPoles(G, W, x0, z0) {
    for (const q of this.poles) {
      if (q.x < x0 || q.x >= x0 + CH || q.z < z0 || q.z >= z0 + CH) continue;
      G.at(q.x, q.y, q.z, q.a, g => { g.cyl(0, -.5, 0, .15, .11, q.h + .5, 5, { t: 'bark', s: 1, c: 0xc8b8a8 }); g.box(0, q.h - .75, 0, 1.7, .13, .12, { t: 'boards_wood', c: 0xa09080 }); for (const x of [-.75, 0, .75]) g.cyl(x, q.h - .62, 0, .045, .035, .16, 4, { t: 'white', c: 0xe0ece8 }); g.box(0, q.h - .62, 0, 1.6, .05, .13, { t: 'roof_snow' }); });
      if (q.prev) { const a = q.prev; for (const o of [-.75, 0, .75]) { const A = [a.x + Math.cos(a.a) * o, a.y + a.h - .45, a.z - Math.sin(a.a) * o], B = [q.x + Math.cos(q.a) * o, q.y + q.h - .45, q.z - Math.sin(q.a) * o]; let pv = A; for (let k = 1; k <= 6; k++) { const t = k / 6, c = [lerp(A[0], B[0], t), lerp(A[1], B[1], t) - Math.sin(t * Math.PI) * 1.1, lerp(A[2], B[2], t)]; W.push(...pv, ...c); pv = c; } } }
    }
  }
  buildRail(G, x0, z0) {
    const P = this.map.railway.pts, x1 = x0 + CH, z1 = z0 + CH;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2; if (mx < x0 || mx >= x1 || mz < z0 || mz >= z1) continue;
      const q = (p, o, y) => [p.x - p.dz * o, p.y + y, p.z + p.dx * o], ya = .12;
      G.quad(q(a, 1.5, ya), q(b, 1.5, ya), q(b, -1.5, ya), q(a, -1.5, ya), { t: 'snow_dirty' }); G.quad(q(a, 3.2, -.7), q(b, 3.2, -.7), q(b, 1.5, ya), q(a, 1.5, ya), { t: 'snow' }); G.quad(q(b, -3.2, -.7), q(a, -3.2, -.7), q(a, -1.5, ya), q(b, -1.5, ya), { t: 'snow' });
      const L = b.s - a.s; for (let k = 0; k < 6; k++) { const t = (k + .5) / 6, c = { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), dx: a.dx, dz: a.dz }; G.at(c.x, c.y + ya - .02, c.z, Math.atan2(a.dx, a.dz), g => g.box(0, 0, 0, 2.3, .09, .24, { t: 'boards_wood', c: 0x8a7a70, skip: 'ny' })); }
      for (const o of [-.76, .76]) { const A = q(a, o, ya + .05), B = q(b, o, ya + .05); G.beam([A[0], A[1] + .06, A[2]], [B[0], B[1] + .06, B[2]], .08, .13, { t: 'metal', c: 0x9aa4b8 }); }
    }
  }
  dispose(c) { this.group.remove(c.group); c.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); this.chunks.delete(this.key(c.cx, c.cz)); }
  // подгрузка вокруг камеры; budget — сколько участков строить за кадр
  update(x, z, view, budget = 1) {
    const R = Math.ceil((view + 40) / CH), c0 = Math.floor((x + HALF) / CH), d0 = Math.floor((z + HALF) / CH), need = [];
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) { const cx = c0 + a, cz = d0 + b; if (cx < 0 || cz < 0 || cx >= NC || cz >= NC) continue; const mx = cx * CH - HALF + CH / 2, mz = cz * CH - HALF + CH / 2, d = Math.hypot(mx - x, mz - z); if (d > view + CH * .72) continue; const c = this.chunks.get(this.key(cx, cz)); if (c) c.t = 1; else need.push([d, cx, cz]); }
    need.sort((p, q) => p[0] - q[0]); let left = need.length; for (const q of need) { if (budget-- <= 0) break; this.build(q[1], q[2]).t = 1; left--; }
    for (const c of [...this.chunks.values()]) { const d = Math.hypot(c.x - x, c.z - z); c.group.visible = d < view + CH * .75; if (d > view + CH * 2.2) this.dispose(c); }
    return left;
  }
}
