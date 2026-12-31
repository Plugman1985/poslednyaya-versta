// Полночь в Заветной или на последней версте, первое солнце над Кромкой, титры — и свободная почта.
// Никого не видно и здесь: только двери, огни, следы на снегу и два «Сизаря».
import { THREE } from '../gfx/psx.js';
import { EPILOGUE, CREDITS } from './story.js';
import { Pilot, aim } from './cine.js';
import { h } from '../ui/dom.js';
import { smooth, lerp } from '../util.js';

const V3 = THREE.Vector3, p1 = new V3(), two = n => String(n).padStart(2, '0');

export async function runFinale(G) {
  const st = G.st, P = G.player, T = G.truck, W = G.W, S = W.spots, C = G.cam, Z = G.places.zavet, home = st.story.end === 'home', lights = st.lights, H = (x, z) => G.map.height(x, z), day = Math.floor(st.time / 1440) + 1; let cars = [];
  // пока идёт кино: одни машины ведёт автопилот, другие стоят
  const drive = dt => { for (const c of cars) c.update(dt); if (!cars.some(c => c.T === T)) T.update(dt, { t: 0, s: 0, b: 1, h: true }, []); if (cars.some(c => c.T === G.v2)) G.tm2.sync(G.v2, dt, G.t); };
  const clk = h('div.sh', { id: 'bigclk' }); let shown = ''; const tick = () => { const m = Math.floor(st.time), s = two(Math.floor(m / 60) % 24) + ':' + two(m % 60); if (s !== shown) { shown = s; clk.textContent = s; if (clk.isConnected) G.sfx.tick(); } };
  const shot = f => { let t = 0; G.cine = dt => { t += dt; f(t, dt); tick(); }; f(0, .016); G.env.update(.001, C.position); if (!G.cineRoom) G.stream(C.position.x, C.position.z); };
  const cut = async (f, a = .35, b = .6) => { await G.fade(1, a); shot(f); await G.fade(0, b); }, cards = (l, o) => G.ui.cards(l, { hold: 2.2, ...o });
  const midnight = async () => { st.time = day * 1440; tick(); G.clockSp = 0; clk.classList.add('full'); G.sfx.chime(12); };
  const night = async (to, sec) => { const a = G.env.sumNight, t0 = G.t; while (G.t - t0 < sec) { G.env.sumNight = lerp(a, to, smooth(0, 1, (G.t - t0) / sec)); await G.rwait(.04); } G.env.sumNight = to; };
  const put2 = (x, z, a) => { G.v2.place(x, z, a); G.tm2.root.visible = true; G.tm2.sync(G.v2, .016, G.t); };

  G.hold(1); G.acting++; G.hush(1); await G.fade(1, 1); G.ui.hideHud = true; G.boxed = true; G.credits = false; G.ui.sync(); if (P.held) P.setHeld(null); G.radio.on = false; G.radio.hush(); st.time = (day - 1) * 1440 + 1428; G.sumClock = true; G.auto = drive; G.dog.want = null;

  /* ---------- вечер кончается ---------- */
  if (!home) {
    // «Сизари» стоят борт о борт, стол накрыт, из-за дверей светит
    if (P.mode === 'drive') { P.exitTruck(); G.dog.unride(); } const v = S.zs_truck, rx = -Math.cos(v.a), rz = Math.sin(v.a), tx = Z.x - 4.5, tz = Z.z - 11, ty = H(tx, tz); T.place(v.x + rx * 3.1, v.z + rz * 3.1, v.a + .05); T.engine = false; const mx = (T.pos.x + v.x) / 2, mz = (T.pos.z + v.z) / 2, dx = mx - tx, dz = mz - tz, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l; const hx = tx + ux * 1.9 + uz * 1.5, hz = tz + uz * 1.9 - ux * 1.5; P.warp(hx, hz, Math.atan2(mx - hx, mz - hz)); P.body.look2 = null;
    if (G.dog.on) { const q = S.zs_semyon, a = Math.atan2(v.x - q.x, v.z - q.z); G.dog.want = null; G.dog.st = 'follow'; G.dog.set(q.x - ux * .5, G.floorAt(q.x, q.z, q.y + .5), q.z - uz * .5, a); G.dog.want = { x: q.x, y: q.y, z: q.z }; G.dog.st = 'run'; }
    shot(t => { const k = smooth(0, 24, t); aim(C, tx - ux * (5.4 - k * 1.5) - uz * 1.2, ty + 1.75 + k * .25, tz - uz * (5.4 - k * 1.5) + ux * 1.2, tx + ux * 9, ty + 1.35, tz + uz * 9, 50); });
    G.ui.root.append(clk); tick(); await G.fade(0, 1.8); await G.rwait(1.4); G.sfx.scribble(); await G.rwait(1); G.sfx.hum48(.6); G.post.glitch = .5; await G.rwait(1.2); G.clockSp = .92; await night(1, 13); await midnight(); if (G.dog.on) G.after(2.2, () => G.dog.doBark(2)); await G.rwait(5.2); clk.classList.add('off'); st.lights = false;
    // камера у колодца обходит посёлок: двери распахиваются одна за другой
    { const ox = Z.x - 2.5, oz = Z.z + 5, y = H(ox, oz) + 2.5, L = ['vadim', 'osip', 'lida', 'alla'].map(n => ({ n, D: W.doors['zs_' + n] })).filter(q => q.D), ang = D => Math.atan2(D.x - ox, D.z - oz), y0 = ang(L[0].D) + .12, y1 = ang(L[2].D) - .1; let sp = y1 - y0; while (sp < 0) sp += 6.283; await cut(t => { const k = smooth(0, 1, t / 9.5), a = y0 + sp * k; aim(C, ox, y, oz, ox + Math.sin(a) * 20, y - 1.0, oz + Math.cos(a) * 20, 50); L.forEach((q, i) => { if (t > .5 + i * 2.5 && q.D.want < .9) { q.D.want = .98; G.sfx.door(true, q.D.x, q.D.y + 1, q.D.z); } }); }); await cards(EPILOGUE.stay.slice(0, 1), { hold: 4.6 }); }
    // стол: лампы, стаканы, первый снег
    P.warp(Z.x + 2, Z.z + 3, 0); await cut(t => { const a = 3.45 + t * .022; aim(C, tx + Math.sin(a) * 3.5, ty + 1.62 - t * .01, tz + Math.cos(a) * 3.5, tx, ty + .98, tz, 40); }); await cards(EPILOGUE.stay.slice(1, 2), { hold: 3 });
    // борт о борт. Радио включилось само
    G.radio.force('title', { v: .34, lp: 1500 }); P.warp(Z.x - 30, Z.z + 4, 0); await cut(t => { const f = Math.sin(v.a), g = Math.cos(v.a), k = smooth(0, 14, t); aim(C, mx + f * (7.2 + k) + g * 2.4, H(mx, mz) + 1.25 + k * .7, mz + g * (7.2 + k) - f * 2.4, mx, H(mx, mz) + 1.05 + k * .4, mz, 46); }); await cards(EPILOGUE.stay.slice(2), { hold: 3.4 });
  } else {
    // две машины уходят из вечера в ночь
    if (P.mode === 'foot') P.enterTruck(); G.dog.ride(); const L = G.map.roads.last.len; cars = [new Pilot(G, 'last', L - 26, -1, 5.6), new Pilot(G, 'last', L - 13, -1, 5.4, G.v2)]; G.tm2.lights(true, false); G.v2.engine = true; if (G.v2c) G.v2c.on = false; if (G.npc.sum && G.npc.sum.semyon) { G.npc.drop('semyon'); delete G.npc.sum.semyon; }
    { const q = G.map.at('last', L - 62), x = q.x - q.dz * 4.4, z = q.z + q.dx * 4.4, y = G.floorAt(x, z, H(x, z) + .5) + 1.5; shot(t => { const m = p1.copy(T.pos).lerp(G.v2.pos, smooth(6, 12, t)); aim(C, x, y + t * .05, z, m.x, m.y + .7, m.z, 48); }); }
    G.ui.root.append(clk); tick(); await G.fade(0, 1.6); await G.rwait(1.2); G.sfx.scribble(); await G.rwait(1); G.sfx.hum48(.6); G.post.glitch = .5; await G.rwait(1); G.clockSp = .8; await night(.8, 8); await G.fade(1, .8);
    // снова зима. В зеркалах одно за другим загораются окна
    G.leaveSummer(); G.openLast(true); G.winterVillage(true); G.env.setWeather('light', true); G.env.auroraBoost = .1; G.tm2.root.visible = true; cars = [new Pilot(G, 'last', L - 112, -1, 6.4), new Pilot(G, 'last', L - 99, -1, 6.2, G.v2)]; st.time = day * 1440 - 4.2; G.clockSp = .3; G.env.time = 23.93; G.env.lit = .08;
    { const o = new V3(); let first = true; shot((t, dt) => { G.env.lit = lerp(.08, 1, smooth(1.5, 11, t)); const q = T.pos, k = smooth(0, 14, t), f = T.fwd; p1.set(q.x + f.x * (9 + k * 3) - f.z * 2.8, q.y + 2 + k * 3.2, q.z + f.z * (9 + k * 3) + f.x * 2.8); if (first) { o.copy(p1); first = false; } else o.lerp(p1, 1 - Math.exp(-3 * dt)); aim(C, o.x, Math.max(o.y, H(o.x, o.z) + 1), o.z, lerp(q.x, Z.x, .3), q.y + 1.9, lerp(q.z, Z.z, .3), 50); }); }
    await G.fade(0, 1); await cards(EPILOGUE.home.slice(0, 1), { hold: 3 }); while (st.time < day * 1440 - .05) await G.rwait(.05); await midnight(); G.after(1.2, () => { G.sfx.horn(true); G.after(.8, () => G.sfx.horn(false)); G.after(2.1, () => { G.sfx.horn(true); G.after(.55, () => G.sfx.horn(false)); }); if (G.dog.on) G.dog.doBark(2); }); await G.rwait(4.8); clk.classList.add('off'); await cards(EPILOGUE.home.slice(1, 2));
    // пустая рама шлагбаума и самый обычный снег
    G.env.lit = null; G.env.setWeather('snow', true); G.radio.force('title', { v: .34, lp: 1500 }); cars = [new Pilot(G, 'last', 74, -1, 7), new Pilot(G, 'last', 89, -1, 6.8, G.v2)]; { const q = G.map.at('last', 22), x = q.x + q.dz * 5.2, z = q.z - q.dx * 5.2, y = H(x, z) + 1.5; await cut(t => aim(C, x, y + t * .06, z, lerp(T.pos.x, G.v2.pos.x, smooth(5, 10, t)), T.pos.y + .8, lerp(T.pos.z, G.v2.pos.z, smooth(5, 10, t)), 46)); } await cards(EPILOGUE.home.slice(2), { hold: 3 });
  }
  await G.fade(1, 1.8); G.radio.force(null); await G.rwait(.8); clk.remove(); st.lights = false;

  /* ---------- первое солнце ---------- */
  G.leaveSummer(); st.story.done = true; st.free0 = day; G.applyDone(); G.env.lit = null; G.env.auroraBoost = 0; G.st.hold = null; st.wx = 'clear'; st.wxNext = day * 1440 + 1200; G.env.setWeather('clear', true); cars = []; st.time = day * 1440 + 640; G.clockSp = 1.9; G.sumClock = true; G.radio.on = false; if (P.mode === 'foot') P.enterTruck(); G.dog.ride();
  const say = async (i, f, sec = 1.8) => { shot(f); await G.fade(0, .9); await cards([EPILOGUE.sun[i]], { hold: sec }); }, K = G.places.kromka, D0 = W.doors;
  // у почты теперь две машины
  { const s = S.truckstart, rx = -Math.cos(s.a), rz = Math.sin(s.a); T.place(s.x, s.z, s.a); T.engine = false; put2(s.x + rx * 3.0, s.z + rz * 3.0, s.a - .04); G.tm2.lights(false, false); }
  await say(0, t => aim(C, -250 - t * .5, H(-250, 120) + 17 + t * .3, 118, K.x + 22, H(K.x, K.z) + 5, K.z + 40, 56), 2.6); await cards([EPILOGUE.sun[1]]); await G.fade(1, .7);
  { const m = p1.copy(T.pos).lerp(G.v2.pos, .5).clone(), f = T.fwd.clone(), l = T.left.clone(); shot(t => aim(C, m.x + f.x * (8.4 - t * .1) + l.x * 3.6, m.y + 1.3 + t * .05, m.z + f.z * (8.4 - t * .1) + l.z * 3.6, m.x, m.y + .7, m.z, 44)); await G.fade(0, .8); await G.rwait(2.6); await G.fade(1, .5); }
  // чай на двоих
  { const D = D0.post; G.intoRoom('post', D); P.body.root.visible = false; G.cineRoom = true; if (G.dog.on) G.dog.hide(); let e = 0; shot((t, dt) => { e -= dt; if (e < 0) { e = .22; for (const x of [-.62, -.40]) G.fx.emit({ x: x + (Math.random() - .5) * .03, y: 1.18, z: -.85, vx: (Math.random() - .5) * .05, vy: .16, vz: 0, life: 1.5, s0: .04, s1: .17, a: .22, dr: .4, r: .9, g: .86, b: .8 }); } aim(C, .34 - t * .03, 1.56 + t * .004, .42, -.72, 1.27, -1.05, 41); }); G.npc.update(.016); await G.fade(0, .8); await cards([EPILOGUE.sun[2]], { hold: 2.6 }); await G.fade(1, .7); G.cineRoom = false; G.npc.leaveRoom(); P.exitRoom(); G.toScene(G.scene); G.fx.p.length = 0; G.roomDoor = null; P.body.root.visible = true; if (G.dog.on) { G.dog.st = 'follow'; G.dog.show(G.scene); } P.enterTruck(); G.dog.ride(); T.engine = false; }
  // дверь открыта раньше, чем постучали
  { const D = D0.nyura, sx = Math.cos(D.a), sz = -Math.sin(D.a), y = D.y; D.want = 1; D.open = .9; await say(3, t => aim(C, D.x + D.nx * (3.9 - t * .06) + sx * 1.9, y + 1.05, D.z + D.nz * (3.9 - t * .06) + sz * 1.9, D.x + sx * .62, y + .50, D.z + sz * .62, 47), 2.2); await G.fade(1, .6); D.want = 0; }
  // следы от крыльца к крыльцу
  { const R = W.after.roads, L = R.nyura_post || R.nyura_b5 || Object.values(R)[0], n = L.length, at = k => { const q = Math.min(n - 1.001, Math.max(0, k * (n - 1))), i = Math.floor(q), f = q - i; return [lerp(L[i][0], L[i + 1][0], f), lerp(L[i][1], L[i + 1][1], f)]; }; await say(4, t => { const k = .26 + t * .011, a = at(k), b = at(k + .10); aim(C, a[0], H(...a) + 1.25, a[1], b[0], H(...b) - .1, b[1], 52); }, 2.6); await G.fade(1, .6); }
  // на сорок восьмую версту
  { st.lights = lights; cars = [new Pilot(G, 'last', 60, 1, 9)]; await say(5, t => { const q = T.pos, f = T.fwd; aim(C, q.x - f.x * 13 - f.z * 5, Math.max(q.y + 6.5 + t * .1, H(q.x - f.x * 13, q.z - f.z * 13) + 4), q.z - f.z * 13 + f.x * 5, q.x + f.x * 12, q.y + 1.5, q.z + f.z * 12, 54); }, 3.4); await G.fade(1, .9); }

  /* ---------- титры: играет только приёмник в кабине ---------- */
  G.hush(0); G.truck2('z_truck', false); G.credits = true; G.boxed = false; G.ui.sync(); G.clockSp = 0; st.time = day * 1440 + 725; G.radio.on = true; G.radio.force('full', { v: .8, lp: 5200, near: .55 }); cars = [new Pilot(G, 'tract', 300, 1, 12.5)]; T.engine = true;
  { const o = new V3(); let k0 = -1; shot((t, dt) => { const q = T.pos, k = Math.floor(t / 12) % 4, c = k !== k0, f = T.fwd, l = T.left; k0 = k; if (k === 0) p1.set(q.x + f.x * 9 + l.x * 3.6, q.y + 1.5, q.z + f.z * 9 + l.z * 3.6); else if (k === 1) p1.set(q.x - f.x * 12 - l.x * 2, q.y + 6, q.z - f.z * 12 - l.z * 2); else if (k === 2) p1.set(q.x + l.x * 7.5 + f.x, q.y + .9, q.z + l.z * 7.5 + f.z); else p1.set(q.x - l.x * 9 + f.x * 14, q.y + 9, q.z - l.z * 9 + f.z * 14); if (c) o.copy(p1); else o.lerp(p1, 1 - Math.exp(-4 * dt)); aim(C, o.x, Math.max(o.y, H(o.x, o.z) + .8), o.z, q.x + f.x * 1.5, q.y + .7, q.z + f.z * 1.5, 50); }); }
  await G.fade(0, 1.4); await G.ui.creditsRoll(CREDITS, 50); await G.fade(1, 1.6);

  /* ---------- свободная почта ---------- */
  G.radio.force(null); G.radio.on = false; G.auto = null; G.cine = null; G.credits = false; G.sumClock = false; cars = []; st.time = day * 1440 + 630; st.warm = 100; st.energy = 100; st.day = { done: 0, earned: 0, km: 0 }; const s = S.truckstart; T.place(s.x, s.z, s.a); T.engine = false; if (P.mode === 'drive') { P.exitTruck(); G.dog.unride(); } const d = S.door_post; P.warp(d.x, d.z + 1.2, d.a); if (G.dog.on) { G.dog.st = 'follow'; G.dog.want = null; G.dog.set(P.pos.x + 1.1, P.pos.y, P.pos.z + .4, P.a); }
  G.env.time = G.hour(); G.env.setWeather('clear', true); G.stream(P.pos.x, P.pos.z); P.snap = true; G.orders.refresh(true); G.openView(); await G.ui.chapter('1 января', 'Свободная почта', 'Дорога открыта. Посылки не кончаются', 2.6);
  G.ui.hideHud = false; G.acting--; G.ui.sync(); G.goalChanged(true); G.fade(0, 1.4); G.hold(-1); G.note('end'); G.autosave();
}
