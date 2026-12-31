// Радио «Сизаря» — единственная музыка в игре: станции, ручка настройки, помехи, ведущий, кассеты.
import { Deck, SONGS } from './music.js';
import { clamp } from '../util.js';
import { HOST, TAPES } from '../game/texts.js';

export const STATIONS = [
  { f: 48.0, id: 'x48', n: '— — —', songs: ['box48'], hidden: 1 }, { f: 88.4, id: 'kromka', n: 'Кромка', songs: ['l1', 'l2', 'l3', 'l4', 'title'], host: 1 }, { f: 94.7, id: 'wave', n: 'Полярная волна', songs: ['amb'] }, { f: 101.2, id: 'night', n: 'Ночной экспресс', songs: ['w1', 'w2'] }, { f: 104.5, id: 'harm', n: 'Гармонь-FM', songs: ['h1', 'h2', 'h3'] },
];
const TAPE_SONG = { t1: 'home', t2: 'h2', t3: 'box48', t4: 'w1', t5: 'full' };
export const FMIN = 44, FMAX = 108;

export class Radio {
  constructor(G, A) { this.G = G; this.A = A; this.on = false; this.freq = 88.4; this.tape = null; this.cur = null; this.q = 0; this.mem = {}; this.talkT = 0; this.queue = []; this.said = []; this.vol = 0; this.forced = null; }
  ready() { const A = this.A; if (!A.on || this.deck) return !!this.deck; A.radRev = A.ctx.createConvolver(); A.radRev.buffer = A.mkImpulse(1.6, 2.6, 3800); const g = A.gain(.7, A.radIn); A.radRev.connect(g); this.deck = new Deck(A, A.radIn, A.radRev); this.talkG = A.gain(.95, A.radIn); return true; }
  station(f) { let b = null, bd = .55; for (const s of STATIONS) { const d = Math.abs(s.f - f); if (d < bd) { bd = d; b = s; } } return b ? [b, 1 - bd / .55] : [null, 0]; }
  /* --- управление --- */
  cycle() { // следующая станция → кассеты → выключено
    const list = STATIONS.filter(s => !s.hidden), tp = this.G.st.tapes; if (!this.on) { this.on = true; this.tape = null; this.freq = this.G.st.radio.f || 88.4; if (!list.some(s => Math.abs(s.f - this.freq) < .06)) this.freq = 88.4; } else if (this.tape) { const i = tp.indexOf(this.tape); if (i < tp.length - 1) this.tape = tp[i + 1]; else { this.tape = null; this.on = false; } } else { const i = list.findIndex(s => s.f > this.freq + .06); if (i >= 0) this.freq = list[i].f; else if (tp.length) this.tape = tp[0]; else this.on = false; }
    this.A.start(); this.save(); this.G.sfx[this.tape ? 'tape' : 'light'](true); this.cur = null; this.show();
  }
  tune(d) { this.tape = null; this.on = true; this.freq = clamp(Math.round((this.freq + d) * 10) / 10, FMIN, FMAX); this.save(); }
  save() { const r = this.G.st.radio; r.on = this.on; r.f = this.freq; r.tape = this.tape; }
  load() { const r = this.G.st.radio; this.on = !!r.on; this.freq = r.f || 88.4; this.tape = r.tape || null; this.cur = null; }
  // одна песня вместо эфира: заставка и титры. force(null) возвращает обычное радио
  force(song, o = {}) { this.forced = song ? { song, v: .5, lp: 2600, ...o } : null; if (!song) this.cur = null; }
  label() { if (!this.on) return 'Радио выключено'; if (this.tape) return TAPES.find(t => t.id === this.tape).n; const [s, q] = this.station(this.freq); return this.freq.toFixed(1) + ' ' + (s && q > .5 ? s.n : 'помехи'); }
  show() { this.G.ui && this.G.ui.radioInfo(this.label(), this.on && !this.tape && this.deck && this.deck.song ? this.deck.song.n : ''); }
  // фразы ведущего вне очереди; возвращает обещание
  say(lines, o = {}) { return new Promise(res => { this.queue.push(...lines.map((x, i) => ({ x, id: o.id || 'radio', st: o.st || 'kromka', last: i === lines.length - 1 ? res : null, force: o.force }))); if (o.force) this.talkT = Math.min(this.talkT, .3); }); }
  hostLine() { if (this.G.horror.on) return this.G.horror.hostLine(); const G = this.G, s = G.st.story, h = G.hour(), pool = s.done ? HOST.after : G.env.id === 'storm' ? [...HOST.storm, ...HOST.night.slice(0, 3)] : h > 7 && h < 16 ? [...HOST.day, ...HOST.night.slice(5)] : HOST.night, ch = HOST.ch[s.ch]; if (!s.done && ch && G.st.mode !== 'free') { const f = ch.find(x => !this.said.includes(x)); if (f) { this.said.push(f); return f; } } const l = pool.filter(x => !this.said.slice(-9).includes(x)), x = l[Math.floor(Math.random() * l.length)] || pool[0]; this.said.push(x); if (this.said.length > 40) this.said.shift(); return x; }
  /* --- откуда звучит: только из кабины, снаружи — глухо, сквозь стекло --- */
  source() {
    const G = this.G, P = G.player, c = G.cam.position, T = G.truck, drive = P.mode === 'drive'; if (this.forced) return this.heard(this.forced); if (G.title || G.credits || P.mode === 'room' || !this.on || !(T.engine || drive || this.keep)) return null;
    const d = Math.hypot(T.pos.x - c.x, T.pos.z - c.z), v = drive ? (P.cab ? .95 : .66) : .32 / (1 + Math.max(0, d - 2) * .24); return { f: this.freq, tape: this.tape, v, lp: drive ? (P.cab ? 5200 : 3400) : 1100, own: 1 };
  }
  // заставка и титры: музыку везёт машина. Близко — слышно, уехала — остаётся ветер. near — сколько громкости не пропадает вдали
  heard(F) {
    if (F.near === undefined) return F; const G = this.G, c = G.cam.position, T = G.truck.pos, d = Math.max(0, Math.hypot(T.x - c.x, T.y - c.y, T.z - c.z) - 5), k = 1 / (1 + d * d / 260);
    return { ...F, v: F.v * (F.near + (1 - F.near) * k), lp: G.cabShot ? 5200 : 650 + (F.lp - 650) * (.25 + .75 * k) };
  }
  /* --- каждый кадр --- */
  update(dt) {
    if (!this.ready()) return; const G = this.G, A = this.A, s = this.source(); let st = null, q = 0, tape = null; if (s) { if (s.song) q = 1; else if (s.tape) { tape = s.tape; q = 1; } else [st, q] = this.station(s.f); }
    let k48 = 1; if (st && st.id === 'x48') { k48 = G.quality48(); q *= k48; } const gl = G.radioGlitch || 0, key = s && s.song ? 'song' + s.song : tape ? 'tape' + tape : st ? st.id : null; if (key !== this.cur) { if (this.cur && this.deck.song) this.mem[this.cur] = { id: this.deck.id, bar: this.deck.bar, t: G.t }; this.cur = key; this.deck.stop(.25); if (this.talking) { this.talking = null; } if (key) this.startSong(key, st, tape, s.song); }
    const v = s ? s.v * A.radK : 0, talkDuck = this.talking ? .16 : 1; A.to(A.radOut.gain, (G.paused && !G.ui.quietPause ? 0 : 1) * v, s && s.near !== undefined ? .4 : .12); A.to(A.radLP.frequency, s ? s.lp : 3000, .2); const nz = !s ? 0 : s.song ? .016 : tape ? .014 : .06 + (1 - q) * .34 + (G.env.id === 'storm' ? .06 : 0) + gl * .5; A.to(A.statG.gain, nz, .07); if (this.deck.mix) A.to(this.deck.mix.g.gain, q * q * talkDuck * (1 - gl * .85), .1); this.q = q; this.vol = v;
    this.deck.tick(); this.srcNow = s; if (st && st.host) this.host(dt, v); else if (st && st.id === 'x48' && (this.queue.length || this.talking)) this.host(dt, v);
  }
  startSong(key, st, tape, song) { const m = this.mem[key], G = this.G; if (song) { this.deck.play(song, { fade: .2, in: 1.6 }); return; } if (tape) { this.deck.play(TAPE_SONG[tape], { fade: .2, bar: m ? Math.max(0, m.bar - 1) : 0 }); return; } const songs = st.songs; let id, bar = 0; if (m && m.id && G.t - m.t < 40) { id = m.id; bar = Math.max(0, m.bar); } else { id = songs[Math.floor(Math.random() * songs.length)]; const S = SONGS[id]; bar = Math.floor(Math.random() * S.bars / 8) * 8 % S.bars; } if (bar >= SONGS[id].bars) bar = 0; this.last = id; this.deck.play(id, { loop: false, bar, fade: .2, end: () => this.songEnd(st) }); this.talkT = 25 + Math.random() * 50; this.show2(); }
  show2() { if (this.srcNow && this.srcNow.own) this.show(); }
  songEnd(st) { if (this.cur !== st.id) return; if (st.host && !this.queue.length && Math.random() < .85) this.queue.push({ x: this.hostLine(), id: 'radio', st: 'kromka' }); const l = st.songs.filter(x => x !== this.last || st.songs.length === 1), id = l[Math.floor(Math.random() * l.length)]; this.last = id; this.deck.play(id, { loop: false, fade: 1.2, end: () => this.songEnd(st) }); if (this.srcNow && this.srcNow.own) setTimeout(() => this.show(), 800); }
  host(dt, v) { if (this.talking) { this.talking.t -= dt; if (this.talking.t <= 0) { const l = this.talking.last; this.talking = null; this.talkT = 1.1; if (l) l(); } return; } this.talkT -= dt; const G = this.G; if (G.dialog && !(this.queue[0] && this.queue[0].force)) return; if (this.queue.length && (this.talkT <= 0 || this.queue[0].force)) return this.speak(v); if (this.talkT <= 0 && !this.queue.length) { this.talkT = 70 + Math.random() * 90; this.queue.push({ x: this.hostLine(), id: 'radio', st: 'kromka' }); } }
  speak(v) { const l = this.queue.shift(); if (!l) return; const cps = 17, d = this.G.voices.phrase(l.id, l.x, this.talkG, .95, cps); this.talking = { t: d + .5, last: l.last }; if (v > .10 || l.force) this.G.ui.radioSub(l.x, d + 1.6, l.id); }
  hush() { for (const q of this.queue) q.last && q.last(); this.queue.length = 0; if (this.talking) { const l = this.talking.last; this.talking = null; l && l(); } }
}
