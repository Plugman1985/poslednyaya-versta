// Магазинчики, из которых развозят заказы: что отправляют, куда и почём.
import { ADDR } from '../world/layout.js';
import { KINDS } from './parcels.js';

// где: id двери или точки; ic — значок в телефоне
export const SHOPS = {
  shop: { n: 'Продукты', cat: 'еда', ic: 'pie', npc: 'lusya' }, canteen: { n: 'Северянка', cat: 'горячее', ic: 'hot', npc: 'gosha' }, apteka: { n: 'Аптека', cat: 'лекарства', ic: 'med', npc: 'emma' }, svyaz: { n: 'Связь', cat: 'телефоны', ic: 'phone', npc: 'tolik' }, zoo: { n: 'Зоотовары', cat: 'для зверей', ic: 'paw', npc: 'inga' }, hoz: { n: 'Хозтовары', cat: 'для дома', ic: 'kit', npc: 'palych' }, cvety: { n: 'Цветы 24', cat: 'цветы', ic: 'leaf', npc: 'rita' },
  garage: { n: 'Гараж', cat: 'запчасти', ic: 'wrench', npc: 'rustam' }, post: { n: 'Почта', cat: 'посылки', ic: 'letter', npc: 'nina' }, marfa: { n: 'Коптильня', cat: 'рыба', ic: 'fish', npc: 'marfa', far: 1 }, mill: { n: 'Лесопилка', cat: 'доски и дрова', ic: 'heavy', npc: 'stepan', far: 1 }, halt: { n: 'Км 31', cat: 'груз с поезда', ic: 'box', npc: 'vera', far: 1 },
};
// [вид, что, пояснение]
const CAT = {
  shop: [['box', 'Продукты на неделю', 'Список на полтора листа. Последняя строчка: «и хлеба».'], ['heavy', 'Вода, шесть бутылей', 'В кране третий день ржавая.'], ['fragile', 'Яйца, два десятка', 'Одно уже треснуло. Это не вы.'], ['small', 'Молоко и батон', 'Заказ на сорок рублей. Доставка дороже.'], ['box', 'Пельмени, четыре пачки', 'Не таять. Хотя куда им.'], ['big', 'Картошка, мешок', 'Земля с огорода в комплекте.'], ['small', 'Сгущёнка и чай', 'Подпись: «срочно, грустно».']],
  canteen: [['hot', 'Борщ и котлеты', 'Крышка держится на честном слове.'], ['hot', 'Солянка на двоих', 'Приборов попросили один.'], ['hot', 'Плов', 'Гоша сказал: не нюхать.'], ['hot', 'Пирожки, десять штук', 'Посчитаны. Гоша пересчитает.'], ['hot', 'Суп дня', 'Какого дня — не уточняется.']],
  apteka: [['med', 'Лекарства по рецепту', 'Почерк не разобрал никто.'], ['fragile', 'Тонометр', 'Покажет, что и так понятно.'], ['small', 'Капли и пластырь', 'Адрес дописан дрожащей лапой.'], ['small', 'Витамины', 'Вместо солнца. По одной.'], ['fragile', 'Термометр ртутный', 'Последний на складе.']],
  svyaz: [['small', 'Телефон с кнопками', 'Чтобы звонить. Просто звонить.'], ['small', 'Чехол и стекло', 'Экран уже разбит.'], ['box', 'Роутер', 'Одна полоска лучше, чем ни одной.'], ['fragile', 'Экран для ноутбука', 'Ноутбука, говорят, тоже нет.'], ['tube', 'Антенна', 'Ловит два канала. Оба про погоду.']],
  zoo: [['heavy', 'Корм, пятнадцать кило', 'На пачке довольная морда.'], ['live', 'Хомяк', 'Имени пока нет. Не привыкайте.'], ['fragile', 'Аквариум', 'Рыбок обещали завезти весной.'], ['live', 'Попугай', 'Знает одно слово. Плохое.'], ['sack', 'Наполнитель', 'Древесный. Себе такого же возьмите.']],
  hoz: [['tube', 'Обои, шесть рулонов', 'Серые. Других не завезли.'], ['big', 'Унитаз', 'Осторожно: лицом к лицу не ставить.'], ['fragile', 'Лампочки, коробка', 'В подъезде опять выкрутили.'], ['heavy', 'Цемент', 'Мешок схватился ещё на складе.'], ['tube', 'Карниз', 'Два метра. Лифта нет.'], ['big', 'Обогреватель', 'Батареи обещали дать в декабре. Декабрь.']],
  cvety: [['fragile', 'Букет', 'Записка без подписи.'], ['big', 'Фикус', 'Переезжает уже в третью квартиру.'], ['fragile', 'Тюльпаны в декабре', 'Откуда — Рита не говорит.'], ['box', 'Венок', 'Не спрашивайте. Просто довезите ровно.'], ['fragile', 'Кактус', 'Поздравление: «Он как ты».']],
  garage: [['heavy', 'Аккумулятор', 'Утром у всех минус тридцать.'], ['big', 'Колесо в сборе', 'Одно. Остальные три ещё едут.'], ['fragile', 'Фара', 'Левая. Правую уже нашли в сугробе.'], ['tube', 'Глушитель', 'Соседи скинулись.'], ['box', 'Масло и фильтр', 'Рустам расписался пальцем.']],
  post: [['box', 'Посылка с маркетплейса', 'Шла три недели. Осталось триста метров.'], ['small', 'Бандероль', 'Марки наклеены с запасом.'], ['sack', 'Мешок квитанций', 'За свет, за тепло, за вывоз снега.'], ['big', 'Телевизор', 'Вторая рука. Первая не жаловалась.'], ['odd', 'Коробка без подписи', 'Внутри что-то перекатывается. Вежливо.']],
  marfa: [['box', 'Копчёный омуль', 'Пахнуть будете вы оба.'], ['sack', 'Вяленая рыба, мешок', 'Твёрже досок с лесопилки.']],
  mill: [['heavy', 'Дрова, связка', 'Сухие. Степан Ильич проверял.'], ['tube', 'Доски строганые', 'На полку. На одну.'], ['sack', 'Опилки', 'Легче, чем кажется. Пыльнее, чем кажется.']],
  halt: [['big', 'Груз с поезда', 'Стоянка одна минута. Выгрузить успели.'], ['sack', 'Почта с поезда', 'Проводник её просто выбросил.'], ['heavy', 'Ящик с маркировкой', 'Маркировка: «верх». Со всех сторон.']],
};
const NEAR = ['nyura', 'med', 'club', 'boiler', 'pan1', 'pan2', 'barrack', 't3', 't7', 'b5', 'azs', 'garage', 'pan1', 'pan2', 'barrack'], FAR = ['marfa', 'p3', 'mayak', 'mill', 'mill2', 'halt', 'd3', 'd7', 'd12', 'lyova', 'meteo', 'kordon'];
// как везти: надбавка и условие
export const TARIFFS = {
  calm: { n: 'Спокойно', k: 1, ds: 'без срока' }, rush: { n: 'Срочно', k: 1.4, ds: 'успеть за' }, care: { n: 'Бережно', k: 1.25, ds: 'цело от 90%' },
};
export const MAXO = 8;
export const shopName = id => SHOPS[id] ? SHOPS[id].n : ADDR[id] ? ADDR[id].n : 'Почта';
export const price = (o, t) => Math.max(5, Math.round(o.base * TARIFFS[t].k / 5) * 5);
const pick = a => a[Math.floor(Math.random() * a.length)];

export class Market {
  constructor(G) { this.G = G; this.t = 0; this.fresh = 0; }
  get on() { return this.G.st.mode === 'free'; }
  // одно предложение: магазин, товар, адрес, цена по дороге
  one() {
    const G = this.G, O = G.orders, d = G.st.stats.done, busy = new Set([...O.list, ...O.offers].map(o => o.to)), cnt = {}; for (const o of O.offers) cnt[o.shop] = (cnt[o.shop] || 0) + 1;
    for (let i = 0; i < 40; i++) {
      const far = d > 1 && Math.random() < Math.min(.42, .1 + d * .03), S = Object.keys(SHOPS).filter(id => (!SHOPS[id].far || d > 4 && Math.random() < .35) && (cnt[id] || 0) < 2), shop = pick(S), to = pick(far ? FAR : NEAR); if (!shop || to === shop || busy.has(to)) continue;
      const [kind, what, note] = pick(CAT[shop]); if (O.offers.some(o => o.what === what)) continue; const o = O.make({ kind, to, from: shop, shop, what, note, state: 'offer', pay: 0 }); if (o.dist < 60) continue;
      o.base = Math.max(60, Math.round((46 + o.dist * .125) * KINDS[kind].pay * (.93 + Math.random() * .2) / 5) * 5); if (G.st.rate && G.st.rate.n > 4 && this.rating() >= 4.6) o.base = Math.round(o.base * 1.1 / 5) * 5; o.pay = o.base; o.mins = Math.round((o.dist / 8 + 80) / 10) * 10; o.exp = G.now() + 240 + Math.random() * 420; if (Math.random() < .18) { o.hot = 1; o.base = Math.round(o.base * 1.25 / 5) * 5; o.pay = o.base; } return o;
    } return null;
  }
  fill(n = 7) { const O = this.G.orders; let g = 0; while (O.offers.length < n && g++ < 20) { const o = this.one(); if (!o) break; O.offers.push(o); } }
  update(dt) {
    if (!this.on) return; const G = this.G, O = G.orders, n = G.now(); O.offers = O.offers.filter(o => o.exp > n || o.keep); this.t -= dt; if (O.offers.length < 4) this.fill(5); if (this.t > 0) return; this.t = 55 + Math.random() * 45; if (O.offers.length >= 9) return;
    const o = this.one(); if (!o) return; O.offers.push(o); this.fresh++; if (!G.ui.stack.some(p => p.id === 'phone')) { G.sfx.light(); G.toast(shopName(o.shop) + ': ' + o.what.toLowerCase() + ', ' + o.pay + ' ₽', 'phone'); }
  }
  active() { return this.G.orders.list.filter(o => !o.story).length; }
  accept(o, t = 'calm') {
    const G = this.G, O = G.orders; if (this.active() >= MAXO) { G.sfx.no(); G.toast('Больше восьми заказов сразу нельзя', 'box'); return false; } const i = O.offers.indexOf(o); if (i < 0) return false; O.offers.splice(i, 1); o.tar = t; o.pay = price(o, t); delete o.exp; o.rush = t === 'rush'; o.state = 'wait'; O.list.push(o);
    if (o.shop === 'post') this.out(o); G.sfx.stamp(); G.emit('accept', o); if (!G.st.track) G.st.track = o.id; G.st.nav = null; G.retarget(); G.autosaveSoon(); return true;
  }
  // выдача: магазин отдал посылку, время пошло
  out(o, at) { const G = this.G; o.state = 'taken'; if (o.rush) o.due = G.now() + o.mins; return G.orders.spawn(o, at); }
  waiting(id) { return this.on ? this.G.orders.list.filter(o => o.state === 'wait' && o.shop === id) : []; }
  drop(o) { const G = this.G, w = o.state === 'wait'; G.orders.cancel(o); if (!w) { G.money(-Math.min(G.st.money, Math.round(o.pay * .2 / 5) * 5), 'Возврат'); this.star(1); } if (G.st.track === o.id) G.st.track = null; G.autoTrack(); G.retarget(); }
  star(n) { const s = this.G.st, r = s.rate || (s.rate = { sum: 0, n: 0 }); r.sum += n; r.n++; if (r.n > 30) { r.sum *= 30 / r.n; r.n = 30; } }
  rating() { const r = this.G.st.rate; return r && r.n ? r.sum / r.n : 5; }
}
// тёплые места: где отпускает мороз
export const WARM = { home: 'Вагончик', post: 'Почта', shop: 'Продукты', canteen: 'Северянка', apteka: 'Аптека', svyaz: 'Связь', zoo: 'Зоотовары', hoz: 'Хозтовары', cvety: 'Цветы', nyura: 'Сени бабы Нюры', meteo: 'Метеостанция', mayak: 'Маяк' };
export function warmPlaces(G) { const c = G.camPos(), L = []; for (const id in WARM) { const D = G.W.doors[id]; if (D) L.push({ id, n: WARM[id], x: D.x, z: D.z, ic: 'house' }); } for (const f of G.W.fires) if (!f.off) L.push({ n: f.big ? 'Костёр' : 'Горящая бочка', x: f.x, z: f.z, ic: 'fire' }); for (const q of L) q.d = Math.hypot(q.x - c.x, q.z - c.z); return L.sort((a, b) => a.d - b.d); }
export const newFree = s => ({ ...s, mode: 'free', free0: -11, time: 555, money: 180, fuel: 34, cond: 88, dog: true, rate: { sum: 0, n: 0 }, wx: 'light', wxNext: 900, tapes: ['t1'], items: { pie: 1, tea: 1, warmer: 1 }, story: { ch: 3, step: 0, flags: { keys: 1, board: 1, keyhome: 1 }, done: false, end: null } });
