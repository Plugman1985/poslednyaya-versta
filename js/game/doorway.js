// Двери без затемнения. Комната живёт в отдельной сцене, но за открытой дверью видна по-настоящему:
// вторая камера смотрит из того же места в комнату (или из комнаты на улицу), картинка ложится в проём.
// Герой переступает порог сам, в этот миг меняется только сцена, а не вид.
import { THREE, U, SNAP } from '../gfx/psx.js';
import { interior } from '../world/interiors.js';
import { clamp, damp, smooth, wrapAngle, hash2 } from '../util.js';

const V3 = THREE.Vector3, PI = Math.PI, UP = new V3(0, 1, 0), v1 = new V3(), v2 = new V3(), q1 = new THREE.Quaternion();
const C = .34, IN = .14, RIN = C - IN; // толщина порога и линия, на которой меняется сцена: снаружи и из комнаты это одна и та же точка

export class Doorway {
  constructor(G) {
    this.G = G; this.L = null; this.k = 0; this.near = false; this.cam = new THREE.PerspectiveCamera(60, 1, .1, 1000); this.cam.matrixAutoUpdate = true;
    this.mat = new THREE.ShaderMaterial({ uniforms: { tP: { value: G.R.portal.texture }, uRes: U.uRes, uJit: U.uJit }, vertexShader: SNAP + 'void main(){ gl_Position=snap(projectionMatrix*modelViewMatrix*vec4(position,1.)); }', fragmentShader: 'uniform sampler2D tP; void main(){ gl_FragColor=vec4(texelFetch(tP,ivec2(gl_FragCoord.xy),0).rgb,1.); }', side: THREE.DoubleSide });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.quad.frustumCulled = false; this.quad.visible = false; this.quad.renderOrder = -1;
  }
  get open() { return this.L && this.L.kind === 'enter' ? this.L : null; }
  /* ---------- пересчёт точки: снаружи <-> внутри ---------- */
  frame(D, R, c) { const E = R.E, d = wrapAngle(E.b - D.a - PI); return { D, R, E, c, d, cs: Math.cos(d), sn: Math.sin(d), ln: [Math.cos(D.a), -Math.sin(D.a)], rn: [Math.sin(E.b), Math.cos(E.b)], rl: [Math.cos(E.b), -Math.sin(E.b)] }; }
  // u — вбок, w — от двери: снаружи на улицу, в комнате внутрь
  local(L, x, z, room) { if (room) { const a = x - L.E.x, b = z - L.E.z; return { u: a * L.rl[0] + b * L.rl[1], w: a * L.rn[0] + b * L.rn[1] }; } const a = x - L.D.x, b = z - L.D.z; return { u: a * L.ln[0] + b * L.ln[1], w: a * L.D.nx + b * L.D.nz }; }
  toRoom(L, p, o) { const q = this.local(L, p.x, p.z, false), u = -q.u, w = L.c - q.w, y = p.y - L.D.y; return o.set(L.E.x + L.rn[0] * w + L.rl[0] * u, y, L.E.z + L.rn[1] * w + L.rl[1] * u); }
  toOut(L, p, o) { const q = this.local(L, p.x, p.z, true), u = -q.u, w = L.c - q.w, y = p.y + L.D.y; return o.set(L.D.x + L.D.nx * w + L.ln[0] * u, y, L.D.z + L.D.nz * w + L.ln[1] * u); }
  /* ---------- открыть ---------- */
  link(D, R, kind) {
    this.drop(); const L = this.L = this.frame(D, R, kind === 'hall' ? -Math.min(.72, (D.dep || 1.7) - .07) : C); L.kind = kind; L.t = 0; L.id = R.id; return L;
  }
  // снаружи: дверь открыта, дальше — свои лапы
  enter(id, D) {
    const G = this.G; if (G.player.mode === 'room') return; if (this.L && this.L.kind === 'enter' && this.L.D === D) { D.want = 1; this.L.t = 0; return; } G.npc.closeDoor(true); D.open = 0; const R = interior(id); this.link(D, R, 'enter'); D.want = 1; D.out = 1; G.sfx.door(true, D.x, D.y + 1, D.z); G.npc.leaveRoom(); G.npc.room(R); G.dressRoom(id); if (!G.horror.on && id !== 'object' && id !== 'home') G.sfx.bell(D.x, D.y + 1, D.z); if (G.horror.on && id === 'home') G.horror.jolt.door(D, 1); G.tip('door', 'Дверь открыта. Заходите', 'house');
  }
  leave() { const G = this.G, P = G.player, D = G.roomDoor; if (P.mode !== 'room' || !D) return; if (this.L && this.L.D === D) { D.want = 1; this.L.t = 0; return; } this.link(D, P.room, 'enter'); D.open = 0; D.want = 1; D.out = 1; G.sfx.door(true); G.stream(D.x + D.nx * 2, D.z + D.nz * 2); G.horror.on && G.horror.jolt.door(D); }
  // приоткрытая дверь с голосом: за ней прихожая, а не картинка
  hall(D) { if (this.open || !D.alcove) return; const R = interior('hall' + Math.floor(hash2(D.x | 0, D.z | 0, 7) * 3)); if (R.scene.children.length) this.link(D, R, 'hall'); }
  drop() { const L = this.L; if (!L) return; this.L = null; this.quad.removeFromParent(); this.quad.visible = false; if (L.R.leafM) L.R.leafM.visible = true; const G = this.G; if (L.kind === 'enter') { L.D.want = 0; L.D.open = 0; L.D.out = 0; if (G.player.mode !== 'room') G.npc.leaveRoom(); } }
  reset() { this.drop(); this.k = 0; this.near = false; this.auto = null; }
  // пройти самому: для сцен, где вести должен сюжет
  go() { const L = this.open; if (!L) return Promise.resolve(false); return new Promise(res => { this.auto = { t: 0, res, from: this.G.player.mode }; }); }
  steer(I) { const A = this.auto, L = this.open, P = this.G.player; if (!A) return null; if (!L || A.t > 4.5) { this.auto = null; A.res(!L); return null; } const room = P.mode === 'room', q = this.local(L, P.pos.x, P.pos.z, room); if (room === (A.from !== 'room') && q.w > (room ? .95 : 1.35)) { this.auto = null; A.res(true); return null; } let dir; if (room === (A.from !== 'room')) dir = room ? [L.rn[0], L.rn[1]] : [L.D.nx, L.D.nz]; else { const n = room ? L.rn : [L.D.nx, L.D.nz], l = room ? L.rl : L.ln, near = q.w > .9 && Math.abs(q.u) > .2 ? .7 : -.4; const du = -q.u, dw = near - q.w; dir = [l[0] * du + n[0] * dw, l[1] * du + n[1] * dw]; } const yaw = Math.atan2(dir[0], dir[1]) + PI, e = wrapAngle(yaw - P.yaw); if (P.fixed) { const l = Math.hypot(dir[0], dir[1]) || 1, x = dir[0] / l, z = dir[1] / l, s = Math.sin(P.yaw), c = Math.cos(P.yaw), v = L.D.open > .6 ? .8 : 0; return { ...I, dx: 0, dy: 0, x: (c * x - s * z) * v, y: (-s * x - c * z) * v, run: false }; } return { ...I, dx: -clamp(e, -.09, .09), dy: P.pitch * .05, x: 0, y: L.D.open > .6 ? Math.max(0, Math.cos(e)) * .8 : 0, run: false }; }
  // проход: внутри проёма стены не толкают, только косяки
  pass(P) { const L = this.open; if (!L || L.D.open < .5) return false; const room = P.mode === 'room', q = this.local(L, P.pos.x, P.pos.z, room), lim = Math.min(L.D.w, L.R.E.w) / 2 - .19; if (q.w > .52 || q.w < -.8 || Math.abs(q.u) > lim + .14) return false; const l = room ? L.rl : L.ln, d = clamp(q.u, -lim, lim) - q.u; P.pos.x += l[0] * d; P.pos.z += l[1] * d; return true; }
  // насколько камера уже «в глазах»: у порога вид сам переходит к первому лицу
  eye(dt) { const L = this.open, P = this.G.player; let k = 0; const top = P.roomTop; if (L && !P.fixed && (P.mode === 'foot' || top) && L.D.open > .3) { const q = this.local(L, P.pos.x, P.pos.z, top); k = (1 - smooth(.7, 2.0, q.w)) * (1 - smooth(.55, 1.1, Math.abs(q.u))); } this.k = P.mode === 'room' && !top ? 1 : P.snap && !L ? 0 : damp(this.k, k, k > this.k ? 12 : 5, dt); if (this.k < .002) this.k = 0; const n = this.k > .55; if (n !== this.near) { this.near = n; if (P.mode !== 'drive') P.rehold(); } return smooth(0, 1, this.k); }
  /* ---------- каждый кадр, после шага героя ---------- */
  update(dt) {
    const G = this.G, L = this.L, P = G.player; if (this.auto) this.auto.t += dt; if (!L) return; L.t += dt; const D = L.D;
    if (L.kind === 'hall') { if (D.open < .02 && D.want < .02) this.drop(); return; }
    if (L.peek) { D.open = damp(D.open, D.want, 6, dt); return; }
    const room = P.mode === 'room', q = this.local(L, P.pos.x, P.pos.z, room); if (P.mode === 'drive') D.want = 0; else if (Math.abs(q.u) < L.D.w && D.open > .5) { if (!room && q.w < IN && q.w > -1.2) return this.swapIn(L); if (room && q.w < RIN && q.w > -1.2) return this.swapOut(L); }
    const d = Math.hypot(q.u, q.w); if (D.want && !this.auto && (d > (L.done ? 1.7 : 3.4) || (L.t > 14 && d > 1.6))) { D.want = 0; G.sfx.door(false, room ? undefined : D.x, D.y + 1, D.z); } if (!D.want && d < .75) D.want = 1; if (room) D.open = damp(D.open, D.want, 6, dt); if (!D.want && D.open < .02) this.drop();
  }
  turn(L, k) { const G = this.G, P = G.player, a = L.d * k, c = Math.cos(a), s = Math.sin(a), x = P.vel.x, z = P.vel.z; P.yaw = wrapAngle(P.yaw + a); P.a = wrapAngle(P.a + a); P.vel.x = x * c + z * s; P.vel.z = -x * s + z * c; }
  camTo(L, k) { const c = this.G.cam; k > 0 ? this.toRoom(L, c.position, v1) : this.toOut(L, c.position, v1); c.position.copy(v1); c.quaternion.premultiply(q1.setFromAxisAngle(UP, L.d * k)); c.updateMatrixWorld(); U.uCam.value.copy(c.position); c.getWorldDirection(this.G.camDir); }
  swapIn(L) {
    const G = this.G, P = G.player, p = this.toRoom(L, P.pos, v2).clone(), cy = P.cy - L.D.y, yaw = P.yaw, vx = P.vel.x, vz = P.vel.z, pit = P.pitch; this.camTo(L, 1); P.enterRoom(L.R, { x: p.x, z: p.z, a: 0 }); P.yaw = yaw; P.vel.x = vx; P.vel.z = vz; P.pitch = pit; P.cy = cy; P.snap = false; this.turn(L, 1); this.k = 1; this.near = true; P.rehold(); G.roomDoor = L.D; if (G.dog.on && G.dog.st !== 'ride') G.dog.enterRoom(L.R); G.toScene(L.R.scene); G.fx.p.length = 0; L.done = 1; L.t = 0; G.retarget(); G.computeMarks(); G.emit('room', L.R.id);
  }
  swapOut(L) {
    const G = this.G, P = G.player, p = this.toOut(L, P.pos, v2).clone(), cy = P.cy + L.D.y, vx = P.vel.x, vz = P.vel.z; this.camTo(L, -1); G.npc.leaveRoom(); P.exitRoom(); G.toScene(G.scene); G.fx.p.length = 0; P.pos.copy(p); P.vel.x = vx; P.vel.z = vz; P.cy = cy; P.ground = true; P.snap = false; this.turn(L, -1); this.k = 1; this.near = false; G.roomDoor = null; G.dog.leaveRoom(); L.done = 1; L.t = 0; G.stream(P.pos.x, P.pos.z); G.retarget();
  }
  /* ---------- картинка в проёме ---------- */
  view(cam) { // какая сцена нужна и откуда на неё смотреть
    const L = this.L, G = this.G; if (!L || G.title || G.cine && !G.cineRoom) return null; const room = G.player.mode === 'room', D = L.D; if (room && L.R !== G.player.room) return null; const on = D.open > .015 || room && L.kind === 'enter'; if (L.R.leafM) L.R.leafM.visible = !on; if (!on) { this.quad.visible = false; return null; }
    const q = this.quad, E = L.E; if (room) { L.R.scene.add(q); q.position.set(E.x + L.rn[0] * E.f, E.h / 2 + .01, E.z + L.rn[1] * E.f); q.rotation.y = E.b; q.scale.set(E.w, E.h, 1); if ((cam.position.x - q.position.x) * L.rn[0] + (cam.position.z - q.position.z) * L.rn[1] < .02) { q.visible = false; return null; } } else { const hall = L.kind === 'hall', z = hall ? L.c : -.06, w = hall ? (D.iw || 1.5) : D.w + .06, h = hall ? (D.ih || 2.3) : D.h + .04; G.scene.add(q); q.position.set(D.x + D.nx * z, D.y + h / 2, D.z + D.nz * z); q.rotation.y = D.a; q.scale.set(w, h, 1); if ((cam.position.x - q.position.x) * D.nx + (cam.position.z - q.position.z) * D.nz < 0 || cam.position.distanceTo(q.position) > 70) { q.visible = false; return null; } } q.visible = true;
    const c = this.cam; room ? this.toOut(L, cam.position, c.position) : this.toRoom(L, cam.position, c.position); c.quaternion.copy(cam.quaternion).premultiply(q1.setFromAxisAngle(UP, L.d * (room ? -1 : 1))); c.fov = cam.fov; c.aspect = cam.aspect; c.near = cam.near; c.far = cam.far; c.updateProjectionMatrix(); c.updateMatrixWorld();
    // всё, что ближе проёма, отрезается: иначе в кадр попадёт изнанка стены
    const n = room ? [D.nx, D.nz] : L.rn, o = room ? [D.x - D.nx * .05, D.z - D.nz * .05] : [E.x + n[0] * (L.kind === 'hall' ? .01 : .065), E.z + n[1] * (L.kind === 'hall' ? .01 : .065)], dist = (o[0] - c.position.x) * n[0] + (o[1] - c.position.z) * n[1]; if (dist > .06) this.oblique(c, n, o); return { L, room, cam: c, scene: room ? G.scene : L.R.scene };
  }
  oblique(c, n, o) { const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(v1.set(n[0], 0, n[1]), v2.set(o[0], 0, o[1])).applyMatrix4(c.matrixWorldInverse), P = c.projectionMatrix.elements, k = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), q = new THREE.Vector4((Math.sign(k.x) + P[8]) / P[0], (Math.sign(k.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); k.multiplyScalar(2 / k.dot(q)); P[2] = k.x; P[6] = k.y; P[10] = k.z + 1; P[14] = k.w; }
}
