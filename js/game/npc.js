// Кого видно и кого слышно. Коты стоят только за прилавками да у верстака в гараже.
// Остальные отвечают из-за двери: щёлка, цепочка, тёплый свет и голос. И Пельмень.
import { THREE, M } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { Person, Dog, seen } from './people.js';
import { clamp, damp, dampAngle, wrapAngle } from '../util.js';
import { circleHit } from '../world/colliders.js';

const ROOM_NPC = { post: 'nina', shop: 'lusya', canteen: 'gosha', apteka: 'emma', svyaz: 'tolik', zoo: 'inga', hoz: 'palych', cvety: 'rita', nyura: 'nyura', meteo: 'zoya', mayak: 'tikhon' };
export const roomNpc = id => ROOM_NPC[id];
const STEP = { post: .26, shop: .26, canteen: .26, apteka: .26, svyaz: .30, zoo: .26, hoz: .26, cvety: .28 }; // приступка за прилавком: иначе видно одни уши
const OPEN = ['nyura', 'zoya', 'tikhon', 'lida', 'osip', 'alla', 'vadim']; // у этих цепочки нет

// голос: место, куда смотрит камера, и ничего больше
class Voice {
  constructor(id) { this.id = id; this.voice = 1; this.h = 1; this.talk = this.emo = this.wave = this.speed = this.sit = 0; this.carry = false; this.look2 = null; this.D = null; this.root = { parent: null, visible: true, position: new THREE.Vector3(), rotation: { y: 0 }, removeFromParent() { this.parent = null; } }; }
  place(x, y, z, a) { this.root.position.set(x, y, z); if (a !== undefined) this.root.rotation.y = a; }
  update(dt) { this.talk = Math.max(0, this.talk - dt); if (this.D) this.D.say = damp(this.D.say || 0, this.talk > 0 ? 1 : 0, 7, dt); }
}

export class NPCs {
  constructor(G) { this.G = G; this.p = {}; this.door = null; this.act = {}; this.sum = null; this.inRoom = null; this.left = []; }
  person(id) { return this.p[id] || (this.p[id] = seen(id) ? new Person(id) : new Voice(id)); }
  add(id, scene, x, y, z, a) { const p = this.person(id); if (p.voice) p.root.parent = scene; else if (p.root.parent !== scene) scene.add(p.root); p.place(x, y, z, a); p.root.visible = true; return p; }
  drop(id) { const p = this.p[id]; if (p) p.root.removeFromParent(); }
  // к кому стучать не надо: сам на виду
  out(id) { return id === 'rustam' || id === 'lyova'; }

  /* ---------- двери ---------- */
  // встать голосом у щёлки: дверь открывается внутрь, щель — у свободного края
  atDoor(D, npc) { const c = Math.cos(D.a), s = Math.sin(D.a), k = D.w * .30, p = this.add(npc, this.G.scene, D.x + c * k - D.nx * .12, D.y, D.z - s * k - D.nz * .12, D.a); p.D = D; return p; }
  openDoor(D, npc) {
    if (this.door && this.door.D === D) { this.door.t = 0; return this.door.p; } this.closeDoor(true); const G = this.G, free = OPEN.includes(npc) || G.st.story.done; D.want = free ? .44 : .33; G.sfx.door(true, D.x, D.y + 1, D.z); G.way.hall(D); const p = this.atDoor(D, npc); if (!free) this.hang(D); this.door = { D, p, npc, t: 0 }; return p;
  }
  closeDoor(now) { const d = this.door; if (!d) return; this.door = null; d.D.want = 0; d.D.say = 0; d.p.root.removeFromParent(); if (now) d.D.open = Math.min(d.D.open, .2); else this.G.sfx.door(false, d.D.x, d.D.y + 1, d.D.z); }
  // дверная цепочка: от косяка до края полотна
  hang(D) { if (!this.chain) { const g = new Geo(); for (let i = 0; i < 7; i++) { const z = (i + .5) / 7, y = -Math.sin(z * Math.PI) * .035; g.box(0, y - .012, z, i & 1 ? .026 : .010, i & 1 ? .010 : .026, .15, { t: 'metal', c: 0xb0a890 }); } this.chain = new THREE.Mesh(g.build(), M.world); } this.chain.userData.D = D; D.group.add(this.chain); }
  links() { const m = this.chain, D = m && m.userData.D; if (!D) return; m.visible = D.open > .1; if (D.open < .02 && !(this.door && this.door.D === D)) { m.removeFromParent(); m.userData.D = null; return; } const th = D.open * 1.72, w = D.w, x0 = w / 2 + .02, y = 1.18, x1 = -w / 2 + w * Math.cos(th) - .03, z1 = -w * Math.sin(th) + .05, dx = x1 - x0, dz = z1 - .03; m.position.set(x0, y, .03); m.rotation.set(0, Math.atan2(dx, dz), 0); m.scale.set(1, 1, Math.hypot(dx, dz)); }
  // посылка остаётся у порога. Отойдёшь — её уже забрали
  leave(D, x) { const G = this.G, m = x.mesh.clone(), c = Math.cos(D.a), s = Math.sin(D.a), px = D.x + D.nx * .62 - c * .38, pz = D.z + D.nz * .62 + s * .38; m.position.set(px, G.floorAt(px, pz, D.y + .5) + x.hy, pz); m.rotation.set(0, D.a + .25, 0); G.scene.add(m); this.left.push({ m, x: px, z: pz, t: 0 }); G.sfx.thud(.35); }
  sweep(dt, me, all) { for (const q of [...this.left]) { q.t += dt; const d = Math.hypot(me.x - q.x, me.z - q.z); if (all || d > 34 || (q.t > 45 && d > 17)) { q.m.removeFromParent(); this.left.splice(this.left.indexOf(q), 1); } } }

  /* ---------- комната ---------- */
  room(room) { const id = ROOM_NPC[room.id]; this.inRoom = null; if (!id) return null; const s = room.spots.npc, p = this.add(id, room.scene, s.x, STEP[room.id] || 0, s.z, s.a); p.D = null; this.inRoom = { id, p, a: s.a, s }; return p; }
  // в сенях: посылка ложится на пол у внутренней двери
  leaveIn(x) { const R = this.G.player.room, r = this.inRoom; if (!R || !r) return; const m = x.mesh.clone(); m.position.set(r.s.x - .55, x.hy, r.s.z + .45); m.rotation.set(0, .3, 0); R.scene.add(m); if (this.laid) this.laid.removeFromParent(); this.laid = m; this.G.sfx.thud(.35); }
  leaveRoom() { if (this.laid) { this.laid.removeFromParent(); this.laid = null; } if (this.inRoom) { this.inRoom.p.root.removeFromParent(); this.inRoom = null; } }

  /* ---------- вечер тридцать первого: никто не вышел, но у каждой двери горит лампа ---------- */
  farewell(on) { const v = this.G.W.vigil; if (v) v.setOn(!!on); }

  /* ---------- лето в Заветной: двери приоткрыты, за ними ждут ---------- */
  summer(on) {
    const W = this.G.W; if (this.sum) for (const k in this.sum) this.sum[k].root.removeFromParent(); this.sum = null; for (const n of ['lida', 'osip', 'alla', 'vadim']) { const D = W.doors['zs_' + n]; if (D) { D.want = 0; D.say = 0; } } if (!on) return; const o = this.sum = {};
    for (const n of ['lida', 'osip', 'alla', 'vadim']) { const D = W.doors['zs_' + n]; if (!D) continue; D.want = .40; D.open = .40; o[n] = this.atDoor(D, n); } this.cab('semyon', o);
  }
  // голос из кабины второй машины
  cab(id, o) { const G = this.G, T = G.v2; if (!T) return null; const q = T.toWorld(.72, 0, .55); const p = this.add(id, G.scene, q.x, q.y - .72, q.z, T.yaw + Math.PI / 2); p.D = null; if (o) o[id] = p; return p; }
  // полночь: все двери настежь
  gather() { const W = this.G.W; for (const n of ['lida', 'osip', 'alla', 'vadim']) { const D = W.doors['zs_' + n]; if (D) D.want = .98; } }

  /* ---------- с кем можно говорить на улице ---------- */
  near(x, y, z) {
    const out = [], add = (id, p, addr, r = 2.1) => { const q = p.root.position, d = Math.hypot(q.x - x, q.z - z); if (d < r && Math.abs(q.y - y) < 1.8) out.push({ id, p, addr, d }); }; if (this.door) add(this.door.npc, this.door.p, null, 2.5); for (const id in this.act) add(id, this.act[id].p, this.act[id].addr, this.act[id].r); if (this.sum) for (const id in this.sum) add(id, this.sum[id], id === 'semyon' ? null : 'z_' + id, 2.6); return out.sort((a, b) => a.d - b.d);
  }

  /* ---------- каждый кадр ---------- */
  update(dt) {
    const G = this.G, t = G.t, P = G.player, me = { x: P.pos.x, y: P.pos.y + 1.3, z: P.pos.z }; if (P.mode === 'drive') { me.x = G.truck.pos.x; me.y = G.truck.pos.y + 1; me.z = G.truck.pos.z; } const cam = G.cam.position; if (this.left.length) this.sweep(dt, me, false);
    if (P.mode === 'room' && !G.title) { const r = this.inRoom; if (r) { const p = r.p; if (!p.voice) { const q = p.root.position, d = Math.hypot(me.x - q.x, me.z - q.z); const see = G.dialog && Math.sin(t * .55) > .72; p.bored = 1; p.look2 = d < 5 && see ? { x: me.x, y: 1.42, z: me.z } : null; let a = r.a + (G.dialog ? 0 : .3); if (d < 3.4 && see) a = r.a + clamp(wrapAngle(Math.atan2(me.x - q.x, me.z - q.z) - r.a), -.7, .7); p.root.rotation.y = dampAngle(p.root.rotation.y, a, 4, dt); } p.update(dt, t); } return; }
    this.links(); if (this.door) { const d = this.door; d.p.update(dt, t); if (!G.dialog && !G.busy) { d.t += dt; const q = Math.hypot(me.x - d.D.x, me.z - d.D.z); if (q > 4.4 || (d.t > 7 && q > 2.7)) this.closeDoor(); } }
    // Рустам в гараже, Лёва в палатке, Семён в кабине
    const A = this.act, W = G.W.spots, want = !G.summer && !G.horror.on; for (const [id, sp, addr, r] of [['rustam', 'rustam', 'garage', 2.3], ['lyova', 'lyova', 'lyova', 2.7], ['semyon', 'z_semyon', null, 2.8]]) {
      const s = W[sp]; if (!s) continue; const on = want && (id !== 'semyon' || (G.st.story.done && G.tm2 && G.tm2.root.visible)) && Math.hypot(s.x - cam.x, s.z - cam.z) < 130; if (on && !A[id]) A[id] = { p: id === 'semyon' ? this.cab(id) : this.add(id, G.scene, s.x, s.y === undefined ? G.map.height(s.x, s.z) : s.y, s.z, s.a), addr, r, s }; else if (!on && A[id]) { A[id].p.root.removeFromParent(); delete A[id]; continue; } if (!A[id]) continue;
      const p = A[id].p; if (p.voice) { p.update(dt, t); continue; } const q = p.root.position, d = Math.hypot(me.x - q.x, me.z - q.z), see = d < 3.8 && !G.title && (id !== 'rustam' || (G.dialog && Math.sin(t * .55) > .4)); p.speed = 0; p.bored = id === 'rustam' ? 1 : 0; p.look2 = (p.bored ? G.dialog && d < 4 && Math.sin(t * .55) > .72 : d < 11) && !G.title ? me : null; p.root.rotation.y = dampAngle(p.root.rotation.y, see && (P.mode === 'foot' || G.dialog) ? Math.atan2(me.x - q.x, me.z - q.z) : s.a, 4, dt); if (P.mode === 'drive' && d < 18 && d > 6 && Math.random() < dt * .12) p.wave = 1.4; if (Math.hypot(q.x - cam.x, q.z - cam.z) < 80) p.update(dt, t);
    }
    if (this.sum) for (const id in this.sum) this.sum[id].update(dt, t);
  }
}

/* ================= ПЕЛЬМЕНЬ ================= */
export class Companion {
  constructor(G) { this.G = G; this.on = false; this.wild = false; this.body = new Dog(); this.x = this.y = this.z = 0; this.a = 0; this.want = null; this.st = 'follow'; this.t = 0; this.sit = 0; this.pet = 0; this.sp = 0; this.barkT = 20; this.vy = 0; }
  show(scene) { if (this.body.root.parent !== scene) scene.add(this.body.root); this.body.root.visible = true; }
  hide() { this.body.root.removeFromParent(); }
  set(x, y, z, a) { this.x = x; this.y = y; this.z = z; if (a !== undefined) this.a = a; this.body.place(x, y, z, this.a); }
  // ждёт в лесу, пока не покажут бутерброд
  goWild(on) { const G = this.G; this.wild = on; if (!on) return; const s = G.W.spots.dogwild; this.on = false; this.want = null; this.st = 'wild'; this.set(s.x, G.map.height(s.x, s.z), s.z, s.a); this.show(G.scene); this.body.root.scale.setScalar(1); }
  join() { this.on = true; this.wild = false; this.want = null; this.st = 'follow'; this.show(this.G.scene); }
  ride() { const G = this.G; if (!this.on || this.st === 'ride') return; this.st = 'ride'; this.body.wantLie = 0; G.tm.root.add(this.body.root); this.body.root.scale.setScalar(.86); this.body.place(-.38, -.135, .24, 0); this.body.wantSit = 1; this.body.speed = 0; }
  unride() { const G = this.G; if (this.st !== 'ride') return; const T = G.truck, p = T.toWorld(-1.75, 0, .2); this.show(G.scene); this.body.root.scale.setScalar(1); this.st = 'follow'; this.body.wantSit = 0; this.set(p.x, G.floorAt(p.x, p.z, T.pos.y), p.z, T.yaw - Math.PI / 2); G.fx.burst(p.x, p.y - .3, p.z, 5, {}); }
  enterRoom(room) { if (!this.on) return; const e = room.spots.exit, b = room.spots.dogbed; this.st = 'room'; this.body.root.scale.setScalar(1); this.show(room.scene); this.rm = room; this.wait = 1; const s = Math.sin(e.a), c = Math.cos(e.a); this.set(e.x - s * .1, 0, e.z - c * .1, e.a); this.goal = b ? [b.x, b.z, 1] : [e.x + c * 1.0 - s * -.5, e.z - s * 1.0 - c * -.5, 0]; }
  leaveRoom() { if (!this.on || this.st !== 'room') return; const P = this.G.player; this.st = 'follow'; this.show(this.G.scene); this.body.wantLie = 0; this.body.asleep = 0; this.set(P.pos.x + .8, P.pos.y, P.pos.z + .3, P.a); }
  runTo(x, y, z) { if (this.st === 'ride') this.unride(); this.want = { x, y, z }; this.st = 'run'; }
  doBark(n = 2) { const G = this.G; this.body.bark = .28 * n; G.sfx.bark(G.player.mode === 'room' ? undefined : this.x, this.y + .4, this.z, n); }
  update(dt) {
    const G = this.G, B = this.body, P = G.player, t = G.t; if (!this.on && !this.wild) return; this.t += dt; B.look2 = null; B.pant = 0; if (this.pet > 0) { this.pet -= dt; B.wag = 1; } else B.wag = damp(B.wag, .45, 1.2, dt);
    if (this.st === 'ride') { const T = G.truck; B.wantSit = 1; B.speed = 0; B.pant = T.engine && Math.sin(t * .31) > .1 ? 1 : 0; const s = Math.sin(t * .17); B.look2 = null; B.hy = damp(B.hy, s > .3 ? -1.1 : s < -.6 ? .7 : T.steer * .6, 2, dt); B.root.position.set(-.38, -.135 + clamp(T.acc.y, -8, 8) * -.0016, .24); B.update(dt); this.x = T.pos.x; this.y = T.pos.y; this.z = T.pos.z; this.barkT -= dt; return; }
    if (this.wild) { const d = Math.hypot(P.pos.x - this.x, P.pos.z - this.z), seen = P.mode === 'foot' && d < 16; B.look2 = seen ? { x: P.pos.x, y: P.pos.y + 1.2, z: P.pos.z } : null; if (this.want === 'come') { B.wantSit = 0; this.go(P.pos.x, P.pos.z, 1.2, 1.5, dt); } else { B.wantSit = 1; B.wag = seen && d < 7 ? .5 : .05; this.a = dampAngle(this.a, seen ? Math.atan2(P.pos.x - this.x, P.pos.z - this.z) : G.W.spots.dogwild.a, 3, dt); this.sp = 0; } B.speed = this.sp; B.place(this.x, this.y, this.z, this.a); B.update(dt); return; }
    if (this.st === 'room') { const [gx, gz, bed] = this.goal, d = Math.hypot(gx - this.x, gz - this.z); if (d > .16) { const a = Math.atan2(gx - this.x, gz - this.z); this.a = dampAngle(this.a, a, 8, dt); this.sp = damp(this.sp, 1.3, 6, dt); this.x += Math.sin(this.a) * this.sp * dt; this.z += Math.cos(this.a) * this.sp * dt; B.wantSit = B.wantLie = 0; } else { this.sp = 0; this.sit += dt; if (bed && this.sit > 1.5) { B.wantLie = 1; B.asleep = this.sit > 7 && this.pet <= 0; } else B.wantSit = 1; const e = this.rm.spots.exit; if (!B.asleep) B.look2 = { x: P.pos.x, y: 1.4, z: P.pos.z }; this.a = dampAngle(this.a, bed ? 2.4 : Math.atan2(P.pos.x - this.x, P.pos.z - this.z), 3, dt); if (B.asleep && Math.sin(t * 1.4) > .995) G.fx.icon('zzz', this.x, .7, this.z); } this.y = 0; B.speed = this.sp; B.place(this.x, 0, this.z, this.a); B.update(dt); return; }
    // улица
    let gx = P.pos.x, gz = P.pos.z, stop = 1.9, max = 5.8; if (this.st === 'run' && this.want) { gx = this.want.x; gz = this.want.z; stop = 1.1; max = 6.5; } else if (P.mode === 'drive') { const p = G.truck.toWorld(-1.7, 0, .2); gx = p.x; gz = p.z; stop = .6; }
    const d = Math.hypot(gx - this.x, gz - this.z); if (this.st !== 'run' && d > 42) { const a = P.a + Math.PI + .5; this.set(P.pos.x + Math.sin(a) * 3, P.pos.y, P.pos.z + Math.cos(a) * 3, P.a); } if (d > stop + (this.sp > .3 ? 0 : .9)) { this.go(gx, gz, stop, clamp(d * .95, 1.3, max), dt); this.sit = 0; B.wantSit = B.wantLie = 0; B.pant = 1; } else { this.sp = damp(this.sp, 0, 9, dt); this.sit += dt; B.wantSit = this.sit > 1.6 && this.sit < 40 ? 1 : 0; B.wantLie = this.sit > 40 ? 1 : 0; const face = this.st === 'run' && this.want ? Math.atan2(gx - this.x, gz - this.z) : Math.atan2(P.pos.x - this.x, P.pos.z - this.z); if (Math.abs(wrapAngle(face - this.a)) > .8 || this.st === 'run') this.a = dampAngle(this.a, face, 4, dt); B.look2 = { x: P.pos.x, y: P.pos.y + 1.5, z: P.pos.z }; if (this.st === 'run') B.wag = 1; }
    const y = G.floorAt(this.x, this.z, this.y + .2); this.y = damp(this.y, y, 14, dt); B.speed = this.sp; B.place(this.x, this.y, this.z, this.a); B.update(dt); this.paw = (this.paw || 0) + this.sp * dt; if (this.paw > .42) { this.paw = 0; this.pl = !this.pl; const o = this.pl ? .07 : -.07; G.fx.foot(this.x + Math.cos(this.a) * o, this.z - Math.sin(this.a) * o, this.a, true); }
    this.barkT -= dt; if (this.barkT < 0 && !G.dialog && !G.busy) { this.barkT = 35 + Math.random() * 60; if (d < 12) this.doBark(1 + (Math.random() * 2 | 0)); }
  }
  go(gx, gz, stop, max, dt) {
    const G = this.G; let vx = gx - this.x, vz = gz - this.z; const l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l; const push = h => { if (!h) return; this.x += h.nx * h.d * .7; this.z += h.nz * h.d * .7; const side = Math.sign(h.nx * vz - h.nz * vx) || 1; vx += -h.nz * side * -.9 + h.nx * .4; vz += h.nx * side * -.9 + h.nz * .4; };
    for (const c of G.world.cols.near(this.x, this.z, .8)) { if (c.step && c.y1 <= this.y + .6) continue; if (c.y1 < this.y + .25 || c.y0 > this.y + .8 || c.soft) continue; push(circleHit(c, this.x, this.z, .3)); } for (const c of G.terr.treesNear(this.x, this.z, 1, [])) push(circleHit(c, this.x, this.z, .25)); const T = G.truck, ty = T.yaw; if (Math.abs(T.pos.y - this.y) < 2.4) push(circleHit({ box: true, x: T.pos.x, z: T.pos.z, hx: .95, hz: 2.2, c: Math.cos(ty), s: Math.sin(ty) }, this.x, this.z, .3));
    const a = Math.atan2(vx, vz); this.a = dampAngle(this.a, a, 8, dt); this.sp = damp(this.sp, max, 5, dt); this.x += Math.sin(this.a) * this.sp * dt; this.z += Math.cos(this.a) * this.sp * dt;
  }
}
