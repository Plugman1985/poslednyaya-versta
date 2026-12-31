// Дороги как граф, заказы, предметы, улучшения, тепло и бодрость.
import { rng, clamp, damp, hashStr, plural, fmt } from '../util.js';
import { ADDR } from '../world/layout.js';
import { PLACES } from '../world/map.js';
import { KINDS } from './parcels.js';
import { GOODS, RETURNS } from './texts.js';
import { warmPlaces } from './shops.js';

/* ---------- маршрут по дорогам (Дейкстра по точкам полотна) ---------- */
export class Roads {
  constructor(map) {
    this.map = map; const P = this.P = [], ofs = {}; for (const id in map.roads) { if (map.roads[id].hidden) continue; ofs[id] = P.length; map.roads[id].pts.forEach((p, i) => P.push({ x: p.x, z: p.z, id, i, e: [] })); } this.ofs = ofs;
    for (const id in ofs) { const n = map.roads[id].pts.length, o = ofs[id]; for (let i = 0; i < n - 1; i++) this.link(o + i, o + i + 1); for (const k of [0, n - 1]) { const a = P[o + k]; const B = {}; P.forEach((q, j) => { if (q.id === id) return; const d = Math.hypot(q.x - a.x, q.z - a.z); if (d < (B[q.id] ? B[q.id][1] : 9)) B[q.id] = [j, d]; }); for (const i in B) this.link(o + k, B[i][0]); } }
  }
  link(a, b) { const d = Math.hypot(this.P[a].x - this.P[b].x, this.P[a].z - this.P[b].z); this.P[a].e.push([b, d]); this.P[b].e.push([a, d]); }
  near(x, z) { let b = 0, bd = 1e9; this.P.forEach((q, j) => { const d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < bd) { bd = d; b = j; } }); return [b, Math.sqrt(bd)]; }
  route(ax, az, bx, bz) {
    const [s, ds] = this.near(ax, az), [t, dt] = this.near(bx, bz), n = this.P.length, D = new Float64Array(n).fill(1e9), pv = new Int32Array(n).fill(-1), H = [[0, s]]; D[s] = 0; const up = i => { while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, down = () => { let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < H.length && H[c][0] < H[m][0]) m = c; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } };
    while (H.length) { const [d, u] = H[0], l = H.pop(); if (H.length) { H[0] = l; down(); } if (u === t) break; if (d > D[u]) continue; for (const [v, w] of this.P[u].e) if (d + w < D[v]) { D[v] = d + w; pv[v] = u; H.push([D[v], v]); up(H.length - 1); } }
    const path = []; for (let u = t; u >= 0; u = pv[u]) path.push([this.P[u].x, this.P[u].z, this.P[u].id]); path.reverse(); return { len: D[t] + ds + dt, path };
  }
}

/* ---------- предметы ---------- */
export const ITEMS = {
  pie: { n: 'Пирожок', ds: 'С капустой. Бодрость +18', price: 30, e: 18, w: 5, ic: 'pie', at: ['canteen', 'shop'] }, coffee: { n: 'Кофе в термосе', ds: 'Бодрость +34, тепло +15', price: 45, e: 34, w: 15, ic: 'coffee', at: ['canteen', 'shop', 'azs'] }, tea: { n: 'Чай с облепихой', ds: 'Тепло +45, бодрость +8', price: 35, e: 8, w: 45, ic: 'tea', at: ['canteen', 'shop', 'azs', 'apteka'] }, sausage: { n: 'Сосиска', ds: 'Для Пельменя. Или для вас', price: 40, e: 10, w: 0, ic: 'sausage', dog: 1, at: ['shop', 'azs', 'zoo'] },
  warmer: { n: 'Солевая грелка', ds: 'Держит тепло пять минут', price: 60, ic: 'warmer', at: ['shop', 'azs', 'apteka', 'hoz'] }, canister: { n: 'Канистра', ds: 'Десять литров бензина', price: 90, ic: 'canister', at: ['azs', 'shop', 'hoz'] }, kit: { n: 'Ремкомплект', ds: 'Состояние «Сизаря» +35', price: 140, ic: 'kit', at: ['azs', 'garage', 'hoz'] }, mandarin: { n: 'Мандарин', ds: 'Пахнет праздником. Бодрость +8', price: 12, e: 8, w: 2, ic: 'mandarin', at: ['shop'] }, fish: { n: 'Окунь', ds: 'Гоша берёт по 45 ₽', price: 0, sell: 45, ic: 'fish', at: [] }, salo: { n: 'Бутерброд с салом', ds: 'От Степана Ильича. Сила в простоте', price: 0, e: 25, w: 10, dog: 1, ic: 'salo', at: [] },
};
export const MEALS = [{ id: 'soup', n: 'Суп дня', ds: 'Бодрость +45, тепло +40', price: 60, e: 45, w: 40 }, { id: 'dumplings', n: 'Пельмени (не пёс)', ds: 'Бодрость +60, тепло +30', price: 85, e: 60, w: 30 }, { id: 'compot', n: 'Компот', ds: 'Бодрость +12', price: 15, e: 12, w: 5 }];
export const UPS = {
  studs: { n: 'Шипованная резина', ds: 'Держит на льду вдвое лучше', price: 900 }, chains: { n: 'Цепи', ds: 'Глубокий снег больше не страшен', price: 650 }, awd: { n: 'Полный привод', ds: 'Тянут все четыре колеса', price: 2400 }, winch: { n: 'Лебёдка', ds: 'Вытащит из сугроба. Удерживайте C', price: 1100 }, bar: { n: 'Люстра на крышу', ds: 'Свет достаёт вдвое дальше', price: 700 }, heater: { n: 'Печка от автобуса', ds: 'Кабина греет вдвое быстрее', price: 600 }, tank: { n: 'Второй бак', ds: 'Плюс 25 литров', price: 800 }, sides: { n: 'Высокие борта', ds: 'Посылки почти не вылетают', price: 550 }, net: { n: 'Сетка в кузов', ds: 'Груз не скачет и не бьётся', price: 750 }, power: { n: 'Мотор после капремонта', ds: 'Мощность +25%', price: 1600 }, garland: { n: 'Гирлянда в кабину', ds: 'Жёлтая. Просто чтобы горело', price: 200 },
};
export const PAINT_PRICE = 250;

/* ---------- заказы ---------- */
let oid = 1;
export class Orders {
  constructor(G) { this.G = G; this.list = []; this.offers = []; this.dist = {}; this.genT = -1; }
  addrPos(id) { const a = ADDR[id], W = this.G.world, D = W.doors[id]; if (id === 'pan1' && this.G.npc && this.G.npc.out('mishka')) return W.spots.mishka; if (a && a.spot && W.spots[a.spot]) return W.spots[a.spot]; if (D) return D; return W.spots[id] || W.spots['door_' + id] || W.spots['z_' + id] || null; }
  distTo(id, from = 'post') { const k = from + '>' + id; if (this.dist[k]) return this.dist[k]; const a = from === 'post' ? this.G.world.spots.truckstart : this.addrPos(from), b = this.addrPos(id); if (!a || !b) return 800; return this.dist[k] = this.G.roads.route(a.x, a.z, b.x, b.z).len; }
  pay(kind, to, from, rush) { const d = this.distTo(to, from); return Math.round((38 + d * .115) * KINDS[kind].pay * (rush ? 1.35 : 1) / 5) * 5; }
  make(o) { const from = o.from || 'post', ord = { id: 'o' + oid++, kind: 'box', from, state: 'taken', born: this.G.now(), ...o }; if (ord.pay === undefined) ord.pay = this.pay(ord.kind, ord.to, from, ord.rush); ord.dist = Math.round(this.distTo(ord.to, from)); return ord; }
  // предложения на доске: 6 штук, обновляются каждые 6 часов
  refresh(force) {
    if (this.G.market && this.G.market.on) return this.G.market.fill(); const G = this.G, slot = Math.floor(G.now() / 360); if (!force && slot === this.genT) return; this.genT = slot; const r = rng(hashStr('d' + slot + G.st.seed)), ch = G.st.story.ch, busy = new Set([...this.list, ...this.offers.filter(o => o.keep)].map(o => o.to)); this.offers = this.offers.filter(o => o.keep);
    const open = Object.keys(ADDR).filter(id => { const a = ADDR[id]; if (busy.has(id) || (a.late && !G.st.story.done)) return false; if (ch === 1) return a.p === 'kromka'; return true; }); let guard = 0; const far = G.st.stats.done > 3; while (this.offers.length < 6 && guard++ < 80) { const g = r.pick(GOODS), to = r.pick(g.to.filter(t => open.includes(t))); if (!to || this.offers.some(o => o.to === to || o.what === g.n)) continue; if (!far && ADDR[to].p !== 'kromka' && this.offers.filter(o => ADDR[o.to].p !== 'kromka').length >= 3) continue; const rush = r.chance(.22) || g.k === 'hot'; const o = this.make({ kind: g.k, to, what: g.n, note: g.t, rush, state: 'offer' }); if (rush) o.mins = Math.round((o.dist / 9 + 110) / 10) * 10; this.offers.push(o); }
  }
  take(o) { const G = this.G, i = this.offers.indexOf(o); if (i >= 0) this.offers.splice(i, 1); o.state = 'taken'; if (o.mins) o.due = G.now() + o.mins; this.list.push(o); this.spawn(o); G.emit('take', o); return o; }
  spawn(o, at) { const G = this.G, p = G.parcels.add({ kind: o.kind, order: o.id, to: o.to, name: o.what }); o.parcel = p.id; if (at === 'hands' && !G.player.held) { G.player.setHeld(p); return p; } let S = at && at !== 'hands' ? at : G.world.spots.dock; if (at === 'hands') { const P = G.player; if (P.mode === 'room') S = G.world.spots['door_' + P.room.id] || S; else { const x = P.pos.x + Math.sin(P.a) * 1.1, z = P.pos.z + Math.cos(P.a) * 1.1; S = { x, z, y: G.floorAt(x, z, P.pos.y + .3), a: P.a }; } if (P.mode !== 'room') G.toast('Руки заняты: посылка стоит рядом', 'box'); } const n = G.parcels.list.filter(q => q !== p && q.state === 'ground' && Math.hypot(q.pos.x - S.x, q.pos.z - S.z) < 3.4).length; const c = Math.cos(S.a), s = Math.sin(S.a), u = ((n % 4) - 1.5) * .85, w = -.45 + Math.floor(n / 4) * .85; G.parcels.toGround(p, S.x + c * u + s * -w, S.y + p.hy + .02 + Math.floor(n / 8) * .6, S.z - s * u + c * -w, S.a + (Math.random() - .5) * .3); return p; }
  parcelOf(o) { return this.G.parcels.list.find(p => p.id === o.parcel); }
  forAddr(id) { return this.list.filter(o => o.to === id && o.state === 'taken'); }
  // сдача: оплата зависит от целости, тепла и срока
  settle(o, p) { const care = o.tar === 'care' && p.cond < 90 ? .7 : 1; const G = this.G, late = o.due && G.now() > o.due, q = p.cond / 100, h = p.K.hot ? .5 + .5 * clamp(p.heat / 60, 0, 1) : 1; const mul = (q > .9 ? 1 : q > .6 ? .85 : q > .3 ? .6 : .35) * h * (late ? .65 : 1) * care; let sum = Math.round(o.pay * mul / 5) * 5; const tip = q > .97 && !late && Math.random() < .35 ? Math.round((10 + Math.random() * o.pay * .15) / 5) * 5 : 0; return { sum, tip, late, q, h, stars: Math.max(1, Math.round((q * 2 + (late ? 0 : 2) + h) / 5 * 5)) }; }
  done(o) { const i = this.list.indexOf(o); if (i >= 0) this.list.splice(i, 1); }
  cancel(o) { const p = this.parcelOf(o); if (p) this.G.parcels.remove(p); this.done(o); }
  returnFor(id) { const a = RETURNS[id]; if (!a || this.list.length > 6) return null; const g = a[Math.floor(Math.random() * a.length)], to = g.to[Math.floor(Math.random() * g.to.length)]; if (this.list.some(o => o.to === to && o.from === id)) return null; return this.make({ kind: g.k, from: id, to, what: g.n, note: g.t, state: 'offer', rush: false, pay: to === 'post' ? Math.round((40 + this.distTo(id) * .09) / 5) * 5 : undefined }); }
  save() { return { list: this.list, offers: this.offers, genT: this.genT, oid }; }
  load(s) { if (!s) return; this.list = s.list || []; this.offers = s.offers || []; this.genT = s.genT; oid = s.oid || 1; }
}

/* ---------- потребности ---------- */
export class Needs {
  constructor(G) { this.G = G; this.warn = {}; }
  update(dt) {
    const G = this.G, s = G.st, P = G.player, T = G.truck; if (G.paused || G.noNeeds) return; const k = s.relax ? .25 : 1; let dw; const cold = clamp((-G.env.temp - 12) / 22, .4, 1.6) + G.env.gust * .9;
    if (P.mode === 'room') dw = P.room.id === 'object' ? (s.story.flags.gen ? .5 : -.1) : 6.5; else if (P.mode === 'drive') dw = T.engine ? (s.up.heater ? 3.6 : 1.9) : -.2 * cold * k; else if (G.nearFire) dw = G.nearFire > 1 ? 7 : 5; else if (G.summer) dw = 5; else dw = -.6 * cold * k * (P.moveSp > 3 ? .7 : 1) * (s.story.flags.mittens ? .75 : 1); if (s.warmer > 0) { s.warmer -= dt; if (dw < 0) dw = .15; }
    s.warm = clamp(s.warm + dw * dt, 0, 100); if (!G.summer) s.energy = clamp(s.energy - dt * .078 * k * (P.moveSp > 3.4 && P.mode === 'foot' ? 1.5 : 1), 0, 100);
    if (T.engine) { T.fuel = Math.max(0, T.fuel - dt * (.0035 + T.throttle * .026) * (s.relax ? .6 : 1)); if (T.fuel <= 0) { T.engine = false; G.sfx.stall(); G.toast('Бензин кончился. Канистра или пешком до заправки', 'canister'); } } s.fuel = T.fuel; s.cond = T.cond;
    const w = (id, c, t, i) => { if (c && !this.warn[id]) { this.warn[id] = 1; G.toast(t, i); G.sfx.warn(); } else if (!c && this.warn[id] === 1) this.warn[id] = 0; }; this.cold(w, s, P);  w('energy', s.energy < 18, 'Глаза слипаются. Нужен кофе или сон', 'coffee'); w('fuel', T.fuel < 6, 'Горит лампочка: бензина мало', 'canister'); w('cond', T.cond < 25, '«Сизарь» еле дышит. Пора к Рустаму', 'kit');
    G.frozen = clamp((48 - s.warm) / 48, 0, 1); G.sleepy = clamp((16 - s.energy) / 16, 0, 1); if (s.warm <= 0 && !G.busy) G.passOut('cold'); else if (s.energy <= 0 && !G.busy) G.passOut('sleep');
  }
  // мороз: сначала предупреждает, потом ведёт к ближайшему огню
  cold(w, s, P) {
    const G = this.G, out = P.mode === 'foot'; w('chill', s.warm < 55 && out, 'Холодает. Греют костры, магазины и кабина с заведённым мотором', 'therm'); const low = s.warm < 32; if (low && !this.warn.warm) { const q = out ? warmPlaces(G)[0] : null; w('warm', true, q ? 'Вы замерзаете. Ближе всего: ' + q.n.toLowerCase() + ', ' + Math.round(q.d / 10) * 10 + ' м' : 'Вы замерзаете. Скорее в тепло', 'warmer'); G.retarget(); } else if (s.warm > 45) w('warm', false);
    if (out && s.warm < 45 && !G.dialog) { this.br = (this.br || 0) - 1; if (this.br < 0) { this.br = 260 + Math.random() * 200; if (G.sfx.shiver) G.sfx.shiver(); } }
  }
  use(id) { const G = this.G, s = G.st, it = ITEMS[id]; if (!s.items[id]) return false; const T = G.truck; if (id === 'canister') { if (Math.hypot(T.pos.x - G.player.pos.x, T.pos.z - G.player.pos.z) > 5 && G.player.mode !== 'drive') { G.toast('Канистра пригодится у грузовика', 'canister'); return false; } if (T.fuel > T.tank - 3) { G.toast('Бак и так почти полный', 'canister'); return false; } T.fuel = Math.min(T.tank, T.fuel + 10); G.sfx.pour(); } else if (id === 'kit') { if (Math.hypot(T.pos.x - G.player.pos.x, T.pos.z - G.player.pos.z) > 5 && G.player.mode !== 'drive') { G.toast('Чинить нужно у грузовика', 'kit'); return false; } if (T.cond > 95) { G.toast('Чинить пока нечего', 'kit'); return false; } T.cond = Math.min(100, T.cond + 35); G.sfx.wrench(); } else if (id === 'warmer') { s.warmer = 300; G.sfx.click(); } else if (id === 'fish') { G.toast('Окуня примет Гоша. По 45 ₽', 'fish'); return false; } else { s.energy = Math.min(100, s.energy + (it.e || 0)); s.warm = Math.min(100, s.warm + (it.w || 0)); G.sfx.eat(id === 'coffee' || id === 'tea'); } s.items[id]--; G.toast(it.n + (id === 'warmer' ? ' греет' : ''), it.ic); G.emit('use', id); return true; }
}
