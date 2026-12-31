// Режиссёр ночной смены. Страх копится: сначала странности, потом силуэты, потом шаги — и только потом лица.
// Правило всей ночи одно: пока на него смотришь, оно стоит.
import { THREE } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { M } from '../gfx/psx.js';
import { ADDR } from '../world/layout.js';
import { Long } from './monster.js';
import { Person } from './people.js';
import { Parcel } from './parcels.js';
import { NIGHTS, DEAD, CAUGHT, HOSTS } from './hstory.js';
import { h } from '../ui/dom.js';
import { Jolts } from './jolts.js';
import { clamp, damp, lerp, smooth, hash2, wrapAngle } from '../util.js';

const V3 = THREE.Vector3, v1 = new V3(), v2 = new V3(), PI = Math.PI, R = Math.random;

export class Horror {
  constructor(G) { this.G = G; this.m = null; this.pack = []; this.jolt = new Jolts(this); this.reset(); }
  get on() { return !this.G.title && !this.G.credits && this.G.st.mode === 'horror'; }
  get night() { return this.G.st.story.ch; }
  get soft() { return this.G.set.scare === 0; }
  // опасно ли сейчас: в такие минуты игра не записывается, чтобы не вернуться прямо в лапы
  get danger() { return !!(this.act && this.act.kind !== 'sight') || this.pack.length > 0 || this.caughtOn; }
  reset() {
    this.jolt.reset();
    if (this.m) this.m.root.removeFromParent(); for (const q of this.pack) q.m.root.removeFromParent(); this.pack = []; this.act = null; this.v = {}; this.fear = 0; this.base = 0; this.heartT = 0; this.fl = 0; this.lit = 0; this.dim = 1; this.torchK = 1; this.dead = false; this.press = 0; this.caughtOn = false; this.whT = 9; this.mute = false; this.frameM = null; if (this.dropNina) this.dropNina(); const G = this.G; if (G.W) { G.W.dark = 0; G.env.lit = null; } if (this.kid) { this.kid.root.removeFromParent(); this.kid = null; } this.uniforms(0, false);
    if (G.events && G.events.plow) { const on = G.st.mode !== 'horror'; G.events.snow.c.on = on; G.events.plow.c.on = on; }
  }
  uniforms(f, on = true) { const G = this.G, p = G.R && G.R.post; if (!p) return; p.uVig.value = on ? .86 + f * .1 : .86; p.uGrain.value = on ? .05 + f * .05 : .05; if (this.sat0 === undefined) this.sat0 = 1; p.uSat.value = this.sat0 * (on ? 1 - f * .45 : 1); }

  /* ================= записи ================= */
  mark() { const G = this.G; if (this.danger || G.player.mode === 'room' && !G.W.doors[G.player.room.id]) return; this.cp = JSON.parse(JSON.stringify(G.snapshot())); }
  save() { this.mark(); if (this.cp) this.G.hstore.save(this.cp); }

  /* ================= что видно ================= */
  ray(a, b) { // свободен ли взгляд из a в b
    const G = this.G, room = G.player.mode === 'room', cols = room ? G.player.room.cols : G.world.cols, l = a.distanceTo(b), n = Math.ceil(l / .4); for (let i = 1; i < n - 1; i++) { const k = i / n, x = lerp(a.x, b.x, k), y = lerp(a.y, b.y, k), z = lerp(a.z, b.z, k); if (!room && y < G.map.height(x, z)) return false; for (const c of cols.near(x, z, .05)) { if (c.soft || c.y1 < y || c.y0 > y || (c.box ? c.hx * c.hz < .3 : c.r < .5)) continue; if (c.box) { const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx && Math.abs(lz) < c.hz) return false; } else if (Math.hypot(x - c.x, z - c.z) < c.r) return false; } } return true;
  }
  sees(m) {
    const C = this.G.cam, p = m.root.position; for (const k of [.82, .45]) { v1.set(p.x, p.y + m.top * k, p.z); const d = v1.distanceTo(C.position); if (this.G.player.mode !== 'room' && d > this.G.env.view * .95) return false; v2.copy(v1).project(C); if (v2.z > -1 && v2.z < 1 && Math.abs(v2.x) < 1.02 && Math.abs(v2.y) < 1.15 && this.ray(C.position, v1)) return true; } return false;
  }
  me() { const G = this.G, P = G.player; return P.mode === 'drive' ? G.truck.pos : P.pos; }

  /* ================= выход на сцену ================= */
  body(o = {}) { const G = this.G; if (this.m) this.m.root.removeFromParent(); const m = this.m = new Long({ k: o.k, stretch: o.stretch, crawl: o.crawl, seed: 3 }), room = G.player.mode === 'room'; (room ? G.player.room.scene : G.scene).add(m.root); m.pose = o.pose || 'stand'; m.setFace(o.face || 0); m.tilt = o.tilt || 0; m.bow = o.bow || 0; const y = o.y !== undefined ? o.y : room ? 0 : G.floorAt(o.x, o.z, G.map.height(o.x, o.z) + .3); const me = this.me(); m.place(o.x, y, o.z, o.a === undefined ? Math.atan2(me.x - o.x, me.z - o.z) : o.a); m.snapPose(); return m; }
  // стоит вдалеке. Подойдёшь или насмотришься — погаснет свет, и там уже никого
  sight(o) { this.body(o); this.act = { kind: 'sight', near: 26, seen: 3, seenT: 0, t: 0, life: 40, ...o }; return this.m; }
  // идёт, пока не смотришь
  stalk(o) { this.body(o); this.act = { kind: 'stalk', speed: 2, reach: 1.25, t: 0, seenT: 0, wasSeen: true, ...o }; return this.m; }
  // стоит на обочине. Главное — не останавливаться
  roadside(o) { this.body(o); this.act = { kind: 'road', stop: 0, t: 0, ...o }; return this.m; }
  // просто стоит там, где поставили: сценой управляет сюжет
  still(o) { this.body(o); this.act = { kind: 'still', t: 0, ...o }; return this.m; }
  gone() { if (this.m) this.m.root.removeFromParent(); this.m = null; this.act = null; }
  // провожатые бегут вдоль машины на краю света
  hunt(n) { const G = this.G, T = G.truck; for (const q of this.pack) q.m.root.removeFromParent(); this.pack = []; this.press = 0; this.grace = 3; for (let i = 0; i < n; i++) { const m = new Long({ crawl: 1, k: .8 + i * .07, seed: 11 + i }); m.setFace(i % 2 ? 3 : 1); G.scene.add(m.root); const s = i % 2 ? 1 : -1, x = T.pos.x + T.left.x * s * 24 - T.fwd.x * 14, z = T.pos.z + T.left.z * s * 24 - T.fwd.z * 14; m.place(x, G.map.height(x, z), z, T.yaw); this.pack.push({ m, s, off: i * 3.4 - 2, x, z, ph: i * 2.1, sp: 0 }); } }
  callOff() { this.leaving = this.pack.length ? 1 : 0; }
  // свет мигнул
  flick(sec = .7) { this.fl = Math.max(this.fl, sec); this.G.sfx.wire && this.G.sfx.hBuzz(); }
  scare(v = .6) { this.G.sfx.hSting(this.soft ? v * .35 : v, this.soft); if (!this.soft) this.G.shake(v * .5); this.G.post.glitch = Math.max(this.G.post.glitch, this.soft ? .2 : v * .8); this.fear = Math.max(this.fear, v); }

  /* ================= каждый кадр ================= */
  update(dt) {
    const G = this.G; if (!this.on) return; const P = G.player, flow = G.flow && !G.acting, me = this.me(); let want = this.base; G.env.auroraBoost = 0;
    // часы ночью идут медленно, а после трёх почти стоят
    if (this.fl > 0) { this.fl -= dt; this.dim = hash2(Math.floor(G.t * 17), 3, 8) > .45 ? 1 : .18; } else this.dim = damp(this.dim, 1, 9, dt);
    const A = this.act, m = this.m; this.torchK = 1;
    if (m && A) {
      A.t += dt; const p = m.root.position, d = Math.hypot(p.x - me.x, p.z - me.z), saw = this.sees(m); m.near = 1 - smooth(2, 12, d); m.look2 = A.blind ? null : me; this.d = d;
      if (A.kind === 'sight') { if (saw) A.seenT += dt; m.speed = 0; const nr = d < A.near; if ((nr && (saw || A.t > .5)) || A.seenT > A.seen || (A.t > A.life && !saw)) { if (saw) { this.flick(.55); const n = this.m; G.after(.18, () => { if (this.m === n) this.gone(); }); this.act = { kind: 'still', t: 0 }; } else this.gone(); if (A.then) A.then(saw); } want = Math.max(want, saw ? .34 : .16); }
      else if (A.kind === 'stalk') {
        if (flow && !saw) { // отвернулись
          const to = this.path(p, me, A); let dx = to.x - p.x, dz = to.z - p.z; const l = Math.hypot(dx, dz) || 1, sp = A.speed * (A.t < 1.2 ? .4 : 1) * (1 + Math.min(.35, A.t * .004)); if (d > A.reach * .8) { p.x += dx / l * sp * dt; p.z += dz / l * sp * dt; } m.root.rotation.y = Math.atan2(dx, dz); m.speed = sp; m.setPose(d < 4.5 ? 'reach' : 'walk'); A.wasSeen = false; A.seenT = 0; A.stT = (A.stT || 0) - dt; if (A.stT < 0) { A.stT = .52; G.sfx.hStep(p.x, p.y + .2, p.z, d); }
        } else { m.speed = 0; A.seenT += dt; if (!A.wasSeen && saw) { A.wasSeen = true; G.sfx.hCreak(p.x, p.y + 2, p.z); if (d < 6) { this.fear = Math.max(this.fear, .75); G.post.glitch = Math.max(G.post.glitch, .25); } } m.setFace(d < 7 ? 2 : 1); if (d < 5) m.setPose('reach'); }
        if (P.mode !== 'room') p.y = G.floorAt(p.x, p.z, G.map.height(p.x, p.z) + .3); want = Math.max(want, .25 + .75 * (1 - smooth(2, 26, d))); if (d < 8 && saw) this.torchK = hash2(Math.floor(G.t * 13), 5, 2) > .22 ? 1 : .35; if (flow && d < A.reach && !A.safe) return void this.caught(A.line);
      } else if (A.kind === 'road') {
        m.speed = 0; const slow = P.mode !== 'drive' || Math.abs(G.truck.speed) < 1.4; if (flow && d < 17 && slow) { A.stop += dt; if (A.stop > .9 && !A.turned) { A.turned = 1; m.back = 1; m.setFace(2); G.sfx.hCreak(p.x, p.y + 2.5, p.z); } if (A.stop > 2.6) return void this.caught(CAUGHT.road); } else A.stop = Math.max(0, A.stop - dt * .5); want = Math.max(want, .55 * (1 - smooth(8, 46, d))); if (d < 26) A.close = 1; if (A.close && d > 34) { const f = A.then; this.gone(); if (f) f(); } if (d < 34) G.radioGlitch = Math.max(G.radioGlitch || 0, 1 - d / 34);
      } else { m.speed = A.sp || 0; want = Math.max(want, A.fear || 0); }
      if (this.m) this.m.update(dt);
    }
    if (this.pack.length) want = Math.max(want, this.runPack(dt, flow)); if (!(A && A.kind === 'road')) G.radioGlitch = damp(G.radioGlitch || 0, this.rad || 0, 2, dt);
    this.fear = damp(this.fear, want, want > this.fear ? 2.2 : .55, dt); this.uniforms(this.fear); const f = this.fear;
    if (!this.mute) { G.quietTo = Math.max(this.v.hush || 0, f > .3 ? Math.min(1, f * 1.4) : 0); } G.drone = damp(G.drone || 0, .10 + this.night * .03 + f * .55, 1, dt);
    if (f > .3) { this.heartT -= dt; if (this.heartT < 0) { this.heartT = lerp(1.25, .42, clamp((f - .3) / .7, 0, 1)); G.sfx.hHeart((f - .22) * .9); } } if (flow && f < .5 && this.night > 1) { this.whT -= dt; if (this.whT < 0) { this.whT = 26 + R() * 40; const a = R() * 6.28, r = 9 + R() * 10; if (P.mode !== 'drive') G.sfx.hWhisper(me.x + Math.sin(a) * r, me.y + 1.5, me.z + Math.cos(a) * r); } }
    this.jolt.update(dt); if (this.nina) this.ninaTick(dt); if (this.kid) this.kid.update(dt, G.t); if (this.shutT) { this.shutT.t += dt; const k = clamp(this.shutT.t / this.shutT.d, 0, 1); G.W.dark = k * 1.02; G.env.lit = this.shutT.from * (1 - k); }
  }
  runPack(dt, flow) {
    const G = this.G, T = G.truck, P = G.player, sp = Math.abs(T.speed), on = P.mode === 'drive', lit = on && G.st.lights; if (flow && !this.leaving) { const bad = !on ? .55 : (sp < 3.2 ? .17 : sp < 6 ? .06 : -.16) + (lit ? 0 : .22); this.grace -= dt; if (this.grace < 0) this.press = clamp(this.press + bad * dt, 0, 1); } if (this.leaving) { this.leaving += dt; if (this.leaving > 7) { for (const q of this.pack) q.m.root.removeFromParent(); this.pack = []; this.leaving = 0; return 0; } }
    const pr = this.press; for (const q of this.pack) {
      const sw = Math.sin(G.t * .55 + q.ph), side = lerp(8.4 + sw * 2.4, 2.0, pr) + (this.leaving ? this.leaving * 9 : 0), fw = lerp(5.5 + Math.sin(G.t * .33 + q.ph * 2) * 7 + q.off, q.off * .5, pr) - (this.leaving ? this.leaving * 5 : 0), gx = T.pos.x + T.left.x * q.s * side + T.fwd.x * fw, gz = T.pos.z + T.left.z * q.s * side + T.fwd.z * fw, ox = q.x, oz = q.z, k = 1 - Math.exp(-3.2 * dt); q.x += (gx - q.x) * k + T.v.x * dt * (1 - k) * .9; q.z += (gz - q.z) * k + T.v.z * dt * (1 - k) * .9; const v = Math.hypot(q.x - ox, q.z - oz) / Math.max(dt, .001); q.sp = damp(q.sp, v, 6, dt); const face = v > 1.2 ? Math.atan2(q.x - ox, q.z - oz) : Math.atan2(T.pos.x - q.x, T.pos.z - q.z); q.m.root.rotation.y += wrapAngle(face - q.m.root.rotation.y) * Math.min(1, dt * 7); q.m.root.position.set(q.x, G.map.height(q.x, q.z) - .04, q.z); q.m.speed = q.sp; q.m.look2 = on ? T.pos : P.pos; q.m.near = pr; q.m.update(dt); q.st = (q.st || 0) - dt; if (q.st < 0) { q.st = .34 + R() * .1; G.sfx.hStep(q.x, T.pos.y, q.z, 6); }
    }
    if (pr > .45 && flow) { this.thT = (this.thT || 0) - dt; if (this.thT < 0) { this.thT = lerp(1.6, .5, pr); G.sfx.thud(.9); G.shake(.25 + pr * .35); } } if (pr >= 1 && flow) this.caught(CAUGHT.pack); return .40 + pr * .6;
  }
  // путь к игроку в доме: напрямую или через угол
  path(p, me, A) { if (!A.nodes) return me; const a = v1.set(p.x, 1.2, p.z).clone(), b = v2.set(me.x, 1.2, me.z).clone(); if (this.ray(a, b)) return me; const N = A.nodes.map(n => new V3(n[0], 1.2, n[1])), D = (x, y) => Math.hypot(x.x - y.x, x.z - y.z); let best = me, bd = 1e9; const cost = N.map(n => this.ray(n, b) ? D(n, b) : 1e9); for (let k = 0; k < N.length; k++) for (let i = 0; i < N.length; i++) for (let j = 0; j < N.length; j++) if (i !== j && cost[j] + D(N[i], N[j]) < cost[i] && this.ray(N[i], N[j])) cost[i] = cost[j] + D(N[i], N[j]); N.forEach((n, i) => { if (D(a, n) > .35 && this.ray(a, n) && cost[i] + D(a, n) < bd) { bd = cost[i] + D(a, n); best = n; } }); return best; }

  // слабый холодный свет вокруг: силуэт должен читаться на фоне ночи
  glow(L, cam = this.G.cam, scene) {
    this.G.env.hor = this.on && this.night !== 3 ? 1.55 : 1;
    if (!this.on) return; this.jolt.glow(L, cam.position, scene || this.G.scene); const c = cam.position, one = (m, k, r = 5) => { if (scene && m.root.parent !== scene) return; const p = m.root.position, dx = c.x - p.x, dz = c.z - p.z, l = Math.hypot(dx, dz) || 1; if (l < 70) L.add(p.x + dx / l * 1.9, p.y + m.top * .78, p.z + dz / l * 1.9, r, k * .92, k, k * 1.12); };
    if (this.m && this.act) { const d = this.d || 20, T = this.G.truck, inBeam = this.G.player.mode === 'drive' && this.G.st.lights && T.engine; one(this.m, this.lit || (this.G.player.mode === 'room' ? .30 : inBeam ? 1.9 : clamp(.62 - d * .005, .3, .6)) * this.dim); } for (const q of this.pack.slice(0, 2)) one(q.m, .5, 4);
    if (this.kid && (!scene || this.kid.root.parent === scene)) { const p = this.kid.root.position, dx = c.x - p.x, dz = c.z - p.z, l = Math.hypot(dx, dz) || 1; L.add(p.x + dx / l * .8 + .3, p.y + 1.35, p.z + dz / l * .8, 4.6, 1.25, .86, .50); }
  }

  /* ================= поймали ================= */
  async caught(line) {
    const G = this.G; if (this.caughtOn || G.busy) return; this.caughtOn = true; G.hold(1); G.acting++; G.ui.closeAll(); const P = G.player, C = G.cam, room = P.mode === 'room'; if (this.pack.length && !this.m) this.body({ ...G.truck.toWorld(0, 0, 4), k: .86 });
    const m = this.m, fx = G.camDir.x, fz = G.camDir.z, l = Math.hypot(fx, fz) || 1, o = P.fixed && P.mode !== 'drive' ? { x: P.pos.x, y: P.pos.y + 1.45, z: P.pos.z } /* камера сверху: пугаем глазами героя */ : { x: C.position.x, y: C.position.y, z: C.position.z }; if (m && !this.soft) { this.act = { kind: 'still', t: 0, fear: 1 }; m.setFace(2); m.pose = 'reach'; m.jawK = 0; m.near = 1; m.speed = 0; m.bow = room ? .3 : 0; m.root.position.set(o.x + fx / l * 1.5, 0, o.z + fz / l * 1.5); m.root.rotation.y = Math.atan2(-fx, -fz); m.snapPose(); m.root.position.y = 0; m.root.updateMatrixWorld(true); m.head.getWorldPosition(v1); m.root.position.y = o.y - v1.y - .02; let t = 0; G.bl = null; P.cutCam = dt => { t += dt; m.jawK = Math.min(1.35, t * 5); m.root.updateMatrixWorld(true); m.head.getWorldPosition(v1); C.position.set(lerp(o.x, v1.x - fx / l * .62, Math.min(1, t * 2.4)) + (R() - .5) * .03, o.y + (R() - .5) * .03, lerp(o.z, v1.z - fz / l * .62, Math.min(1, t * 2.4))); C.lookAt(v1.x, v1.y - .06, v1.z); P.tfov = 58; }; this.faceLit = 1; }
    this.scare(1); await G.rwait(this.soft ? .25 : .8); this.faceLit = 0; await G.fade(1, this.soft ? .6 : .06); G.sfx.hStop && G.sfx.hStop(); await G.rwait(.7); await G.ui.cards([line || CAUGHT.any[Math.floor(R() * CAUGHT.any.length)]], { hold: 1.7 }); if (!this.cp) this.cp = G.hstore.load(); await this.restore(this.cp);
  }
  async restore(s) { const G = this.G; G.resetWorld(); this.reset(); G.applyState(JSON.parse(JSON.stringify(s))); const c = G.camPos(); G.env.update(.001, G.cam.position); G.stream(c.x, c.z); G.player.snap = true; G.story.enter(true); G.ui.sync(); await G.fade(0, 1.3); }

  /* ================= двери ================= */
  open(id) { const p = this.G.story.step; if (id === 'home') return true; if (p && p.open && p.open.includes(id)) return true; return id === 'post' && this.night < 4; }
  async knock(D, id) {
    const G = this.G, S = G.story, p = S.step, P = G.player, f = p && p.door && p.door[id]; P.a = Math.atan2(D.x - P.pos.x, D.z - P.pos.z); if (f) { S.run = true; try { const r = await f(G, D); if (r === true && S.step === p) S.next(); else G.goalChanged(true); } finally { S.run = false; } return; }
    if (P.held && P.held.to === id) return G.inter.knock(D, id); if (D.enter && !ADDR[id]) { G.sfx.no(); await G.say(null, 'Заперто.'); return; }
    this.kn = this.kn || {}; const n = this.kn[id] = (this.kn[id] || 0) + 1, L = DEAD[Math.min(this.night, DEAD.length) - 1]; G.sfx.knock(D.x, D.y + 1.2, D.z); await G.wait(1.5); if (n === 2 && this.night > 1) { G.sfx.hKnock(3, D.x, D.y + 1.2, D.z); await G.wait(1.6); await G.say(null, 'С той стороны постучали в ответ. Ровно столько же раз.'); return; } await G.say(null, L[(n - 1 + id.length) % L.length]);
  }
  // отдать посылку вне обычной накладной
  give(key, addr) { const G = this.G, o = G.orderKey(key); if (!o) return; const x = G.orders.parcelOf(o); if (x) { if (G.player.held === x) G.inter.hand(addr, x, G.npc.door ? G.npc.door.p : null); else G.parcels.remove(x); } G.orders.done(o); G.st.stats.done++; G.st.day.done++; G.set1(key); G.sfx.item(); }
  holds(key) { return this.G.hasStory(key); }

  /* ================= бумаги ================= */
  read(title, lines, o = {}) { const G = this.G, el = h('div.pan.paper.dlgp', { id: 'hread' }, h('h2', null, title), ...lines.map(t => h('p', { css: 'margin:.5rem 0' }, t))); if (o.sign && G.st.sign && G.st.sign.length) { const cv = h('canvas', { width: 160, height: 52, css: 'width:16rem;height:5.2rem;image-rendering:pixelated;display:block;margin:.6rem 0' }); G.ui.drawSign(cv, G.st.sign); el.append(cv); } el.append(h('div.bs', null, h('button.btn.cut', { f: () => G.ui.close() }, 'Сложить лист'))); G.sfx.paper(); return G.ui.open(el, { id: 'hread' }); }

  /* ================= сон и новая ночь ================= */
  async sleep() { const G = this.G, p = G.story.step; if (!p || !p.sleep) { await G.say(null, 'Смена не кончилась. Да и лечь здесь спиной к двери не получится.'); return; } if (p.night) await p.night(G); await this.nextNight(p.cards); }
  setNight(ch) { const G = this.G, st = G.st, N = NIGHTS[ch - 1], T = G.truck, h = G.W.spots.homepark; Object.assign(st.story, { ch, step: 0 }); st.time = (ch - 1) * 1440 + N.at; st.torch = false; st.lights = true; st.fuel = 40; T.fuel = T.tank; T.cond = 100; st.warm = st.energy = 100; T.place(h.x, h.z, h.a); T.engine = false; G.parcels.load([]); G.orders.list = []; G.orders.offers = []; st.track = null; G.holdWeather(N.wx); G.env.setWeather(N.wx, true); G.env.time = G.hour(); }
  // сразу с выбранной ночи: у кровати, ключи на месте, памятка прочитана
  dropIn() { const G = this.G; G.set1('keys', 1); G.set1('keyhome', 1); G.note('h_memo'); const R = G.intoRoom('home', G.W.doors.home), b = R.spots.bed; G.player.pos.set(b.x + .9, 0, b.z); G.player.snap = true; }
  async nextNight(cards) {
    const G = this.G, P = G.player; G.hold(1); await G.fade(1, 1.4); if (P.mode === 'drive') P.exitTruck(); if (P.held) P.setHeld(null); G.npc.closeDoor(true); this.reset(); if (cards) await G.ui.cards(cards, { hold: 2 }); this.setNight(this.night + 1); if (P.mode !== 'room') G.intoRoom('home', G.W.doors.home); const b = P.room.spots.bed; P.pos.set(b.x + .9, 0, b.z); P.snap = true; await G.chapterCard(); G.radio.on = false; G.story.enter(false); this.mark(); this.save(); await G.fade(0, 1.6); G.hold(-1);
  }

  /* ================= помощь на дороге ================= */
  async tow() { const G = this.G, T = G.truck, P = G.player; G.hold(1); await G.fade(1, .6); const n = G.map.nearestRoad(T.pos.x, T.pos.z, G.map.main.filter(r => !G.map.roads[r].hidden)), p = G.map.at(n.id, clamp(n.p.s, 8, G.map.roads[n.id].len - 8)); let yaw = Math.atan2(p.dx, p.dz); if (Math.cos(yaw - T.yaw) < 0) yaw += PI; T.place(p.x, p.z, yaw); T.fuel = Math.max(T.fuel, 20); if (P.mode === 'foot') { const q = T.toWorld(2, 0, .5); P.warp(q.x, q.z, yaw + PI / 2); } P.snap = true; G.stream(p.x, p.z); G.sfx.hCreak(p.x, T.pos.y, p.z); await G.rwait(.9); await G.fade(0, .8); G.hold(-1); await G.say(null, 'Машина снова на дороге. На заднем борту, в инее, отпечатки двух ладоней. Очень длинных.'); }
  // сел за руль там, где мотор молчит
  async board() { const p = this.G.story.step; return p && p.board ? p.board(this.G) : false; }

  /* ================= фальшивая Нина ================= */
  falseNina() { const G = this.G, q = G.npc.inRoom; if (!q) return; const p = q.p; this.nina = { p, k: 0, to: 0, t: 0 }; const g = new Geo(); g.raw = 1; g.cyl(0, 0, 0, .075, .07, 1, 7, { t: 'h_fur', s: .5 }); this.nina.m = new THREE.Mesh(g.build(), M.double); this.nina.m.position.set(0, .40, 0); this.nina.m.scale.y = .01; p.body.add(this.nina.m); }
  ninaTick(dt) { const n = this.nina, p = n.p; n.t += dt; p.blink = 9; p.talk = Math.min(p.talk, 0); n.k = damp(n.k, n.to, .9, dt); p.h = .95 + n.k * .85; const y = .455 + n.k; p.neck.position.y = y; p.neck.rotation.z = Math.sin(n.t * .7) * .1 * Math.min(1, n.k * 3) + (n.to > .3 ? .35 * Math.min(1, n.k) : 0); n.m.scale.y = Math.max(.01, n.k + .05); }
  dropNina() { const n = this.nina; if (!n) return; n.p.h = .95; n.p.neck.position.y = .455; n.p.neck.rotation.z = 0; n.m.removeFromParent(); this.nina = null; }

  // тот, кто был «Адресатом»: маленький, серый, в шарфе
  littleOne(p, a) { const G = this.G, k = this.kid = new Person('kid'); G.scene.add(k.root); const P = G.player.pos, dx = p.x - P.x, dz = p.z - P.z, l = Math.hypot(dx, dz) || 1, x = P.x + dx / l * 1.7, z = P.z + dz / l * 1.7; k.place(x, G.floorAt(x, z, G.map.height(x, z) + .5), z, a); k.carry = true; k.look2 = { x: P.x, y: P.y + 1.3, z: P.z }; const m = new Parcel({ kind: 'small', to: 'd12' }); if (m.mesh) { m.mesh.position.set(0, 0, 0); k.hold.add(m.mesh); } }
  lookKid() { const G = this.G, P = G.player, q = this.kid.root.position; G.bl = null; let t = 0; P.cutCam = dt => { t += dt; const dx = q.x - P.pos.x, dz = q.z - P.pos.z, l = Math.hypot(dx, dz) || 1; G.cam.position.set(P.pos.x + dz / l * .55 + dx / l * .1, q.y + 1.02 - Math.min(.12, t * .02), P.pos.z - dx / l * .55 + dz / l * .1); G.cam.lookAt(q.x, q.y + .62, q.z); P.tfov = 44; P.body.root.visible = false; }; }
  // камера смотрит в лицо
  face(on) { const G = this.G, P = G.player; if (!on) { P.cutCam = null; G.blend(.5); P.snap = true; return; } const m = this.m; G.blend(.9); let t = 0; P.cutCam = dt => { t += dt; m.root.updateMatrixWorld(true); m.head.getWorldPosition(v1); const p = m.root.position, dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz) || 1; if (this.act && this.act.kind === 'still') { const hd = ((v1.x - P.pos.x) * dx + (v1.z - P.pos.z) * dz) / d, mv = 1.15 - hd; p.x += dx / d * mv; p.z += dz / d * mv; v1.x += dx / d * mv; v1.z += dz / d * mv; } G.cam.position.set(P.pos.x + dx / d * .1 + dz / d * .3, P.pos.y + 1.42 + Math.sin(t) * .01, P.pos.z + dz / d * .1 - dx / d * .3); G.cam.lookAt(v1.x, v1.y, v1.z); P.tfov = 50; P.body.root.visible = false; }; }
  hostLine() { const L = HOSTS[Math.min(this.night, HOSTS.length) - 1]; this.hl = (this.hl || 0) + 1; return L[this.hl % L.length]; }
}
