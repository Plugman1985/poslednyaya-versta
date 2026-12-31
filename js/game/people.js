// Коты за прилавками, кот за рулём и пёс: угловатые низкополигональные тела, морды из четырёх кадров, процедурная анимация.
// Остальных жителей не видно: только голоса за дверью, в телефоне и в эфире.
import { THREE, M } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';
import { CATS } from '../gfx/cats.js';
import { clamp, damp, wrapAngle, lerp } from '../util.js';
const PI = Math.PI;

// те, кого можно увидеть. hat: toque|knit
export const LOOK = {
  hero: { n: 'Вы', coat: ['quilted', 0x6d695d], legs: 0x45444a, boots: 0x5d5a55, scarf: 0x7d5648, bag: 1 },
  nina: { n: 'Нина Аркадьевна', coat: ['knit', 0x5d6168], skirt: 0x3f4147, shawl: 0xa69e90, fluff: 1.25, h: .95 },
  gosha: { n: 'Гоша', coat: ['cloth', 0xb7b1a4], legs: 0x4a4a4c, hat: 'toque', fat: 1.34, apron: 0xa9a294, h: 1.04 },
  lusya: { n: 'Люся', coat: ['cloth', 0x6e787e], skirt: 0x6e787e, apron: 0xbdb7aa, fat: 1.12, kerchief: 0x8b7a66 },
  kid: { n: 'Маленький серый кот', coat: ['knit', 0x55565a], legs: 0x3c3d42, scarf: 0x6b6a68, h: .66 },
  emma: { n: 'Эмма', coat: ['cloth', 0xc4c7c6], skirt: 0xaeb2b2, h: .98 },
  tolik: { n: 'Толик', coat: ['cloth', 0x3c3f45], legs: 0x2f3136, h: .94 },
  inga: { n: 'Инга', coat: ['knit', 0x646a5c], skirt: 0x4c5048, apron: 0x8c8878, fat: 1.18 },
  palych: { n: 'Палыч', coat: ['cloth', 0x4e555c], legs: 0x3c4147, hat: 'knit', hc: 0x44464a, fat: 1.22, h: 1.03 },
  rita: { n: 'Рита', coat: ['knit', 0x5c4f57], skirt: 0x3d3a3e, apron: 0x6f6a6c, h: .96 },
  rustam: { n: 'Рустам', coat: ['cloth', 0x4a5056], legs: 0x41464b, hat: 'knit', hc: 0x55504b, fat: 1.12, strap: 0x3a3f44 },
};
// те, кого слышно
export const VOICE = {
  nyura: 'Баба Нюра', stepan: 'Степан Ильич', vera: 'Вера', tikhon: 'Тихон', zoya: 'Зоя', mishka: 'Мишка', lyova: 'Лёва', ermolin: 'Профессор Ермолин', marfa: 'Марфа', medic: 'Фельдшер', semyon: 'Семён', lida: 'Лида', osip: 'Осип', alla: 'Алла', vadim: 'Вадим',
  res_a: 'Пётр Кузьмич', res_a2: 'Анатолий', res_a3: 'Глеб', res_b: 'Тамара Львовна', res_b2: 'Валентина', res_b3: 'Зинаида', res_c: 'Игнат', res_c2: 'Дед Фрол', res_d: 'Раиса', res_d2: 'Клава', res_e: 'Данила', res_e2: 'Бригадир', res_e3: 'Захар',
};
export const seen = id => !!LOOK[id];
export const nameOf = id => id === 'dog' ? 'Пельмень' : id === 'radio' ? 'Аркадий Полночный' : id === 'voice' ? 'Голос' : id === 'tape' ? 'Плёнка' : (LOOK[id] || {}).n || VOICE[id] || id;

/* голова: три восьмиугольных кольца, перед — морда из текстуры */
const HW = .225, HH = .345, CX = .095, CY = .085;
const ring = (k, z, dy = 0) => [[-HW + CX, 0], [HW - CX, 0], [HW, CY], [HW, HH - CY], [HW - CX, HH], [-HW + CX, HH], [-HW, HH - CY], [-HW, CY]].map(([x, y]) => [x * k, (y - HH / 2) * k + HH / 2 + dy, z]);
const faceCache = {}; const faceGeo = (id, k) => faceCache[id + k] || (faceCache[id + k] = (() => {
  const g = new Geo(); g.raw = 1; const t = 'cat_face_' + id, u0 = (k & 1) * .5, v0 = (k >> 1) * .5, R = ring(.93, .165), uv = p => [u0 + (p[0] / (HW * 2 * .93) + .5) * .5, v0 + (1 - ((p[1] - HH / 2) / .93 + HH / 2) / HH) * .5]; g.poly(R.map(p => [p[0], p[1], p[2], ...uv(p)]), { t });
  // мордочка выступает: тот же кусок картинки, но ближе
  const x0 = 9 / 32, x1 = 23 / 32, y0 = 18 / 32, y1 = 29 / 32, X = q => (q - .5) * HW * 2 * .93, Y = q => ((1 - q) * HH - HH / 2) * .93 + HH / 2, z = .222, a = [X(x0) * .9, Y(y1) + .006, z - .012], b = [X(x1) * .9, Y(y1) + .006, z - .012], c = [X(x1) * .86, Y(y0), z], d = [X(x0) * .86, Y(y0), z], U = q => u0 + q * .5, V = q => v0 + q * .5;
  g.poly([[...a, U(x0), V(y1)], [...b, U(x1), V(y1)], [...c, U(x1), V(y0)], [...d, U(x0), V(y0)]], { t }); const A = [X(x0), Y(y1), .165], B = [X(x1), Y(y1), .165], C = [X(x1), Y(y0) + .012, .165], D = [X(x0), Y(y0) + .012, .165], L = { t: 'cat_fur_' + id, c: 0xffffff }, m = CATS[id].light, side = (p, q, r, s, f) => g.quad(p, q, r, s, { t: 'white', c: m, ao: f });
  side(A, B, b, a, .7); side(d, c, C, D, 1); side(A, a, d, D, .86); side(b, B, C, c, .86);
  g.box(0, Y(21 / 32), z + .002, .052, .024, .014, { t: 'white', c: CATS[id].nose }); return g.build(); })());

export class Person {
  constructor(id) {
    if (!LOOK[id]) id = 'hero'; const L = this.look = LOOK[id], K = CATS[id], F = { t: 'cat_fur_' + id, s: .55, c: 0xffffff }; this.id = id; this.root = new THREE.Group(); this.h = L.h || 1; const fat = L.fat || 1, [ct, cc] = L.coat, CO = { t: ct, c: cc, s: .8 }; this.root.scale.setScalar(this.h);
    const part = (parent, x, y, z, fn) => { const p = new THREE.Group(); p.position.set(x, y, z); const g = new Geo(); g.raw = 1; fn(g); if (!g.empty) p.add(new THREE.Mesh(g.build(), M.double)); parent.add(p); return p; };
    this.by = .60; // высота таза
    this.body = part(this.root, 0, this.by, 0, g => {
      g.save().size(1, 1, .84); g.cyl(0, -.17, 0, .245 * fat, .228 * fat, .2, 8, { ...CO, ao: .78, ph: .39 }); g.cyl(0, .03, 0, .228 * fat, .205 * fat, .24, 8, { ...CO, ph: .39 }); g.cyl(0, .27, 0, .205 * fat, .135 * fat, .21, 8, { ...CO, ph: .39, cap: ct });
      if (L.skirt !== undefined) g.cyl(0, -.40, 0, .27 * fat, .2 * fat, .3, 8, { t: 'cloth', c: L.skirt, s: .8, ph: .39, ao: .7 }); g.restore();
      if (id === 'hero') { g.box(0, -.16, .192, .03, .60, .02, { t: 'white', c: 0x4b483f }); for (const y of [-.02, .13, .28]) g.box(.022, y, .200, .025, .025, .012, { t: 'white', c: 0x2e2c28 }); for (const s of [1, -1]) g.box(s * .11, -.09, .178, .1, .1, .02, { t: ct, c: 0x605c51, s: .5 }); }
      if (L.apron) { g.quad([-.17 * fat, -.36, .215 * fat], [.17 * fat, -.36, .215 * fat], [.15 * fat, .08, .200 * fat], [-.15 * fat, .08, .200 * fat], { t: 'cloth', c: L.apron, s: .7, ao: .8 }); g.quad([-.10 * fat, .08, .200 * fat], [.10 * fat, .08, .200 * fat], [.085 * fat, .33, .158 * fat], [-.085 * fat, .33, .158 * fat], { t: 'cloth', c: L.apron, s: .7 }); }
      if (L.strap) for (const s of [1, -1]) g.beam([s * .1, .1, .2 * fat], [s * .085, .45, .12], .045, .015, { t: 'cloth', c: L.strap }); if (L.strap) g.box(0, -.05, .198 * fat, .22, .24, .015, { t: 'cloth', c: L.strap });
      if (L.scarf) { g.save().size(1, 1, .9); g.cyl(0, .40, .01, .185, .165, .10, 8, { t: 'knit', c: L.scarf, s: .35, ph: .39 }); g.restore(); g.box(.085, .14, .185, .10, .30, .035, { t: 'knit', c: L.scarf, s: .35 }); g.box(.085, .10, .187, .10, .04, .03, { t: 'knit', c: 0x7c4638, s: .2 }); }
      if (L.shawl) { g.save().size(1, 1, .9); g.cyl(0, .17, 0, .27, .15, .31, 8, { t: 'knit', c: L.shawl, s: .4, ph: .39 }); g.restore(); g.poly([[-.12, .30, .2, 0, 0], [.12, .30, .2, 1, 0], [0, .04, .225, .5, 1]], { t: 'knit', c: L.shawl }); }
      if (L.bag) { g.box(-.245, -.24, .02, .1, .23, .29, { t: 'leather', c: 0x5e4a38, s: .5 }); g.box(-.30, -.09, .02, .02, .09, .29, { t: 'leather', c: 0x6f583f, s: .5 }); g.box(-.312, -.07, .02, .01, .035, .04, { t: 'metal', c: 0xa08a58 }); g.beam([-.225, -.02, .15], [.13, .47, .115], .04, .012, { t: 'leather', c: 0x57442f }); g.beam([-.225, -.02, -.13], [.13, .47, -.10], .04, .012, { t: 'leather', c: 0x57442f }); }
    });
    const arm = s => part(this.body, s * (.165 * fat + .035), .41, 0, g => { g.box(0, -.40, 0, .125, .44, .135, { ...CO, ao: .85 }); g.box(0, -.41, 0, .135, .055, .145, { t: ct, c: cc, s: .5 }); g.box(0, -.52, .012, .105, .12, .125, { ...F }); g.box(0, -.53, .05, .108, .05, .06, { t: 'white', c: K.light }); });
    this.armL = arm(1); this.armR = arm(-1);
    const leg = s => part(this.root, s * .098 * fat, this.by + .01, 0, g => { if (L.boots) { g.box(0, -.36, 0, .145, .38, .155, { t: 'cloth', c: L.legs, s: .8 }); g.box(0, -.60, .0, .165, .30, .18, { t: 'coat', c: L.boots, s: .6 }); g.box(0, -.61, .045, .17, .13, .27, { t: 'coat', c: L.boots, s: .6 }); g.box(0, -.615, .05, .175, .03, .28, { t: 'white', c: 0x34322f }); } else { g.box(0, -.48, 0, .15 * fat, .5, .16, { t: 'cloth', c: L.legs === undefined ? L.skirt : L.legs, s: .8 }); g.box(0, -.61, .04, .15, .14, .25, { ...F }); } }); this.legL = leg(1); this.legR = leg(-1);
    // хвост: четыре звена, последнее тёмное
    this.tail = []; let par = this.body, len = .17; for (let i = 0; i < 5; i++) { const r = [.052, .05, .046, .042, .034][i], q = part(par, 0, i ? 0 : -.09, i ? -len : -.17 * fat, g => g.box(0, -r, -len / 2 - .01, r * 2, r * 2, len + .02, i > 3 ? { t: 'white', c: K.dark } : { ...F, s: .35 })); this.tail.push(q); par = q; }
    this.neck = part(this.body, 0, .455, 0, g => {
      const R1 = ring(.93, .165), R2 = ring(1.05, .015, .004), R3 = ring(.84, -.155, .01), band = (A, B) => { for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; g.quad(A[j], A[i], B[i], B[j], { ...F, ao: i === 0 ? .8 : 1 }); } }; band(R1, R2); band(R2, R3); g.poly([...R3].reverse().map(p => [p[0], p[1], p[2], p[0] + .5, .5 - p[1]]), { ...F });
      for (const s of [1, -1]) { const x = s * .215; for (const [y, l, z] of L.fluff ? [[.15, .115, .06], [.09, .13, .04], [.03, .11, .02]] : [[.12, .075, .06], [.05, .07, .04]]) g.poly([[x, y + .05, z, 0, 0], [x * .97, y - .035, z, 0, .2], [x + s * l, y - .02 - l * .3, z - .06, .2, .2]], { ...F }); }
      if (L.fluff) for (let i = 0; i < 7; i++) { const a = -1.25 + i * .417, x = Math.sin(a) * .16, z = Math.cos(a) * .13 + .02; g.poly([[x * .8, .02, z * .8, 0, 0], [x * 1.25 + .05 * Math.cos(a), .0, z * 1.2, .2, 0], [x * 1.55, -.13, z * 1.55, .1, .3]], { t: 'white', c: K.light }); }
      if (id === 'nina') { g.beam([-.215, .222, .165], [-.225, .20, -.02], .012, .012, { t: 'white', c: K.glasses }); g.beam([.215, .222, .165], [.225, .20, -.02], .012, .012, { t: 'white', c: K.glasses }); }
      if (L.hat === 'toque') { g.cyl(0, .315, -.02, .15, .15, .08, 8, { t: 'cloth', c: 0xb9b3a4, s: .4, ph: .39 }); g.cyl(0, .39, -.02, .15, .19, .1, 8, { t: 'cloth', c: 0xc8c2b4, s: .4, ph: .39 }); g.cyl(0, .49, -.02, .19, .13, .07, 8, { t: 'cloth', c: 0xd2ccbe, s: .4, ph: .39, cap: 'cloth' }); }
      if (L.hat === 'knit') { g.cyl(0, .29, -.03, .185, .175, .08, 8, { t: 'knit', c: 0x5e5853, s: .3, ph: .39 }); g.cyl(0, .37, -.03, .17, .09, .09, 8, { t: 'knit', c: L.hc, s: .3, ph: .39, cap: 'knit' }); }
      if (L.kerchief) { g.cyl(0, .285, -.03, .20, .15, .09, 8, { t: 'cloth', c: L.kerchief, s: .4, ph: .39, cap: 'cloth' }); g.box(0, .24, -.17, .12, .09, .05, { t: 'cloth', c: L.kerchief, s: .4 }); }
    });
    const ear = s => { const q = part(this.neck, s * .138, .305, -.005, g => { const w = .078, z = .035, b = -.045, y = .185, ax = s * .022, torn = K.scar && s > 0, C = K.pat === 'calico' ? { t: 'white', c: s < 0 ? K.c2 : K.dark } : { ...F, s: .4 }; const T1 = torn ? [[ax * .2, y * .78, 0], [ax + s * .03, y * .55, 0]] : null; if (!torn) { g.poly([[-w, 0, z, 0, .2], [w, 0, z, .3, .2], [ax, y, -.005, .15, 0]], C); g.poly([[w, 0, z, 0, .2], [0, 0, b, .2, .2], [ax, y, -.005, .1, 0]], C); g.poly([[0, 0, b, 0, .2], [-w, 0, z, .2, .2], [ax, y, -.005, .1, 0]], C); } else { g.poly([[-w, 0, z, 0, .2], [w, 0, z, .3, .2], [T1[1][0], T1[1][1], 0, .2, .1], [T1[0][0], T1[0][1], -.005, .1, 0]], C); g.poly([[w, 0, z, 0, .2], [0, 0, b, .2, .2], [T1[1][0], T1[1][1], 0, .1, 0]], C); g.poly([[0, 0, b, 0, .2], [-w, 0, z, .2, .2], [T1[0][0], T1[0][1], -.005, .1, 0]], C); } g.poly([[-w * .56, .012, z + .006, 0, .2], [w * .56, .012, z + .006, .3, .2], [ax * .7, y * .70, z * .4 + .004, .15, 0]], { t: 'white', c: 0x5e4640 }); }); q.rotation.z = -s * .22; return q; }; this.earL = ear(1); this.earR = ear(-1);
    this.face = new THREE.Mesh(faceGeo(id, 0), M.double); this.neck.add(this.face); this.hold = new THREE.Group(); this.hold.position.set(0, .10, .38); this.body.add(this.hold);
    this.ph = 0; this.speed = 0; this.t = Math.random() * 10; this.blink = 2; this.talk = 0; this.emo = 0; this.carry = false; this.sit = 0; this.wave = 0; this.cold = 0; this.hy = 0; this.hp = 0; this.look2 = null; this.k = { al: 0, ar: 0, az: .06 }; this.pose = null; this.ew = 3; this.es = 1; this.tl = .3; this.id0 = id;
  }
  setFace(k) { if (this.fk !== k) { this.fk = k; this.face.geometry = faceGeo(this.id, k); } }
  place(x, y, z, a) { this.root.position.set(x, y, z); this.root.rotation.y = a; }
  // speed — м/с, talk — сколько секунд ещё говорить
  update(dt, t) {
    this.t += dt; const T = this.t, sp = this.speed, run = clamp((sp - 2.4) / 2.2, 0, 1), am = clamp(sp / 1.6, 0, 1) * lerp(.55, .95, run); this.ph += sp * dt * lerp(4.0, 3.1, run);
    const s = Math.sin(this.ph), c = Math.cos(this.ph), sit = this.sit; this.legL.rotation.x = lerp(s * am, -1.45, sit); this.legR.rotation.x = lerp(-s * am, -1.45, sit); this.legL.rotation.z = sit * .08; this.legR.rotation.z = -sit * .08;
    const sh = this.cold ? Math.sin(T * 38) * .012 * this.cold : 0; this.body.position.y = this.by + Math.abs(c) * am * .045 + Math.sin(T * 1.6) * .006; this.body.rotation.x = run * .24 + am * .05 + (this.carry ? -.05 : 0); this.body.rotation.y = s * am * .10 + sh; this.body.rotation.z = sh + s * am * .03;
    let al = -s * am * .8, ar = s * am * .8, az = .10 + this.cold * .02; if (this.carry) { al = ar = -1.12; az = -.12; } else if (this.cold > .5 && sp < .4) { al = ar = -1.4; az = -.5; }
    if (this.talk > 0) { this.talk -= dt; if (!this.carry) ar += -.35 - Math.sin(T * 3.8) * .18; } if (sit && !this.carry) { al = ar = lerp(al, -.75, sit); } if (this.pose) { al = this.pose[0]; ar = this.pose[1]; az = this.pose[2] === undefined ? az : this.pose[2]; }
    this.k.al = damp(this.k.al, al, 12, dt); this.k.ar = damp(this.k.ar, ar, 12, dt); this.k.az = damp(this.k.az, az, 12, dt); this.armL.rotation.set(this.k.al, 0, this.k.az); this.armR.rotation.set(this.k.ar, 0, -this.k.az);
    let hy = Math.sin(T * .37) * .14, hp = Math.sin(T * .53) * .04 + .03; if (this.bored) { hy = Math.sin(T * .21) * .3; hp = .3 + Math.sin(T * .17) * .1; if (this.emo > 0) this.emo = 0; } if (this.look2) { const p = this.root.position, dx = this.look2.x - p.x, dz = this.look2.z - p.z, d = Math.hypot(dx, dz); hy = clamp(wrapAngle(Math.atan2(dx, dz) - this.root.rotation.y), -1.1, 1.1); hp = clamp(-Math.atan2((this.look2.y || 0) - (p.y + 1.2 * this.h), d), -.6, .6); } if (this.talk > 0) hp += Math.sin(T * 6) * .04; this.hy = damp(this.hy, hy, 5, dt); this.hp = damp(this.hp, hp, 5, dt); this.neck.rotation.set(this.hp - this.body.rotation.x * .7, this.hy, 0);
    // уши: вздрагивают сами по себе, на бегу прижаты
    this.ew -= dt; if (this.ew < -.22) { this.ew = 1.8 + Math.random() * 5; this.es = Math.random() < .5 ? 1 : -1; } const tw = this.ew < 0 ? Math.sin(this.ew * 28) * .35 : 0, back = run * .5 + this.cold * .35; this.earL.rotation.x = this.earR.rotation.x = -back; this.earL.rotation.z = -.22 - back * .4 + (this.es > 0 ? tw : 0); this.earR.rotation.z = .22 + back * .4 + (this.es < 0 ? tw : 0);
    // хвост: лениво покачивается, на ходу поднят
    this.tl = damp(this.tl, sit ? 0 : sp > .4 ? .62 : .12, 3, dt); for (let i = 0; i < 5; i++) { const q = this.tail[i]; q.rotation.y = Math.sin(T * (1.3 + run) - i * .75) * (.12 + i * .035); q.rotation.x = i === 0 ? lerp(-1.02, .5, this.tl) + sit * .5 : i < 3 ? lerp(.30, .24, this.tl) : lerp(.42, -.16, this.tl); }
    this.blink -= dt; if (this.blink < (this.bored ? -.9 : -.14)) this.blink = 2 + Math.random() * 4; if (this.emo > 0) this.emo -= dt; this.setFace(this.talk > 0 && Math.sin(T * 15) > -.1 ? 1 : this.bored && !this.talk && T % 23 < 1.3 ? 1 : this.blink < 0 ? 2 : this.emo > 0 ? 3 : 0);
  }
}

export class Dog {
  constructor() {
    this.root = new THREE.Group(); const F = { t: 'dog_fur', s: .9 }; const part = (parent, x, y, z, fn) => { const p = new THREE.Group(); p.position.set(x, y, z); const g = new Geo(); fn(g); p.add(new THREE.Mesh(g.build(), M.double)); parent.add(p); return p; };
    this.body = part(this.root, 0, .36, 0, g => { g.box(0, -.10, 0, .25, .27, .62, { ...F, fit: true }); g.box(0, -.07, .22, .28, .29, .24, { ...F, fit: true }); g.box(0, .14, .31, .18, .07, .1, { t: 'cloth', c: 0x9a5a48, s: .4 }); g.box(.0, .08, .37, .05, .05, .02, { t: 'metal', c: 0xc8a860, raw: 1 }); });
    this.neck = part(this.body, 0, .16, .32, g => { g.box(0, -.09, .06, .25, .25, .23, { ...F, fit: true }); g.box(0, -.08, .22, .13, .11, .13, { t: 'white', c: 0xf0e4d0 }); g.box(0, .0, .29, .06, .045, .03, { t: 'white', c: 0x241a18 }); for (const s of [1, -1]) g.poly([[s * .12, .15, .05, 0, 1], [s * .03, .15, .05, 1, 1], [s * .09, .29, .04, .5, 0]], { t: 'dog_fur', c: 0xc08850 }); });
    this.faces = [0, 1, 2, 3].map(k => { const g = new Geo(); g.quad([-.122, -.085, .178], [.122, -.085, .178], [.122, .155, .178], [-.122, .155, .178], { t: 'dog_face', fit: true, u0: (k & 1) * .5, v0: (k >> 1) * .5, uw: .5, vh: .5 }); const m = new THREE.Mesh(g.build(), M.double); this.neck.add(m); return m; });
    this.tongue = part(this.neck, 0, -.075, .27, g => g.box(0, -.07, 0, .05, .08, .015, { t: 'white', c: 0xe07a78 }));
    this.tail = part(this.body, 0, .15, -.3, g => { const P = [[0, 0, 0], [0, .1, -.09], [0, .21, -.07], [0, .25, .03], [0, .19, .1]]; for (let i = 0; i < 4; i++) g.beam(P[i], P[i + 1], .1 - i * .012, .1 - i * .012, { t: 'dog_fur', c: i > 2 ? 0xffffff : 0xe0b080, s: .4 }); });
    this.legs = [[.09, .22], [-.09, .22], [.09, -.24], [-.09, -.24]].map(([x, z]) => part(this.root, x, .28, z, g => g.box(0, -.28, 0, .075, .3, .085, { t: 'dog_fur', c: 0xf0e0c8, s: .5 })));
    this.t = 0; this.ph = 0; this.speed = 0; this.sit = 0; this.lie = 0; this.wantSit = 0; this.wantLie = 0; this.bark = 0; this.wag = .5; this.blink = 2; this.hy = 0; this.hp = 0; this.look2 = null; this.pant = 0; this.air = 0;
  }
  place(x, y, z, a) { this.root.position.set(x, y, z); this.root.rotation.y = a; }
  update(dt) {
    this.t += dt; const T = this.t, sp = this.speed, am = clamp(sp / 2, 0, 1) * lerp(.55, .9, clamp((sp - 2) / 4, 0, 1)); this.ph += sp * dt * 5.2; this.sit = damp(this.sit, sp > .3 ? 0 : this.wantSit, 7, dt); this.lie = damp(this.lie, sp > .3 ? 0 : this.wantLie, 6, dt); const S = this.sit * (1 - this.lie), L = this.lie, s = Math.sin(this.ph), c = Math.cos(this.ph), g = clamp((sp - 3) / 2, 0, 1);
    this.body.rotation.x = -S * .62 + (sp > 3 ? c * .10 * g : 0); this.body.position.set(0, .36 - S * .07 - L * .21 + Math.abs(s) * am * .03, -S * .02); const A = [s, lerp(-s, s, g * .7), lerp(-s, -s, g), lerp(s, -s, g * .7)]; this.legs.forEach((l, i) => { l.rotation.x = A[i] * am; if (i > 1) { l.rotation.x = lerp(l.rotation.x, -1.35, S); l.position.y = lerp(.28, .1, S); l.position.z = lerp(-.24, -.16, S); } if (L > .02) { l.rotation.x = lerp(l.rotation.x, i < 2 ? -1.5 : 1.45, L); l.position.y = lerp(l.position.y, .07, L); } });
    this.tail.rotation.z = Math.sin(T * (6 + this.wag * 12)) * .5 * this.wag * (1 - L * .6); let hy = Math.sin(T * .5) * .25, hp = S * .5 + L * .25; if (this.look2) { const p = this.root.position, dx = this.look2.x - p.x, dz = this.look2.z - p.z; hy = clamp(wrapAngle(Math.atan2(dx, dz) - this.root.rotation.y), -1.2, 1.2); hp += clamp(-Math.atan2((this.look2.y || 0) - (p.y + .5), Math.hypot(dx, dz)), -.7, .3); }
    if (this.bark > 0) { this.bark -= dt; hp -= .25 * Math.abs(Math.sin(this.bark * 13)); } this.hy = damp(this.hy, hy, 7, dt); this.hp = damp(this.hp, hp, 7, dt); this.neck.rotation.set(this.hp + (sp > .5 ? Math.sin(this.ph * 2) * .05 : 0), this.hy, 0); this.blink -= dt; if (this.blink < -.14) this.blink = 1.5 + Math.random() * 4; const k = this.bark > 0 && Math.sin(this.bark * 26) > 0 ? 1 : this.asleep || this.blink < 0 ? 2 : this.pant ? 3 : 0; this.faces.forEach((f, i) => f.visible = i === k); this.tongue.visible = !!this.pant && k === 3; this.tongue.scale.y = 1 + Math.sin(T * 14) * .2;
  }
}
