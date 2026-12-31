// Инструменты, маленький нотный язык и собственные мелодии игры. Все звучат из автомобильного радио.
import { rng } from '../util.js';

/* ---------- ноты и аккорды ---------- */
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = s => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
export const hz = m => 440 * Math.pow(2, (m - 69) / 12);
const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], 9: [0, 4, 7, 10, 14], 13: [0, 4, 10, 14, 21], m7b5: [0, 3, 6, 10], sus4: [0, 5, 7], 6: [0, 4, 7, 9], add9: [0, 4, 7, 14], m6: [0, 3, 7, 9], dim7: [0, 3, 6, 9] };
export function chord(s) { const m = /^([A-G])([#b]?)(.*)$/.exec(s), r = PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); return { root: (r + 12) % 12, iv: Q[m[3]] || Q[''], s }; }
// голосоведение: тона аккорда в диапазоне рядом с предыдущими
export function voicing(ch, lo, n = 4, skipRoot) { const out = []; const iv = skipRoot && ch.iv.length > 3 ? ch.iv.slice(1) : ch.iv; for (const i of iv) { let m = ch.root + i % 12; while (m < lo) m += 12; out.push(m); } out.sort((a, b) => a - b); while (out.length > n) out.pop(); return out; }
export const bassOf = (ch, lo = 31) => { let m = ch.root; while (m < lo) m += 12; return m; };
// «A4:2 B4:1 | C5:3» → такты с нотами [доля, длительность, midi]
export function mel(src) { return src.trim().split('|').map(b => { let t = 0; const o = []; for (const w of b.trim().split(/\s+/)) { if (!w) continue; const [n, d] = w.split(':'), L = +d || 1; if (n !== '-') o.push([t, L, midi(n)]); t += L; } return o; }); }
export const chords = src => src.trim().split('|').map(b => b.trim().split(/\s+/).map(chord));

/* ---------- микшер дорожек ---------- */
export class Mix {
  // wow — насколько «плывёт» плёнка: вся запись идёт через линию задержки с медленным качанием
  constructor(A, out, rev, wow = 0) { this.A = A; const c = A.ctx; this.src = []; this.tail = []; if (wow) { const w = c.createDelay(.06); w.delayTime.value = .014; w.connect(out); this.g = A.gain(1, w); for (const [f, d] of [[.42, .0034], [.17, .0040], [5.6, .00010]]) { const l = c.createOscillator(), lg = A.gain(d * wow); l.frequency.value = f * (.9 + Math.random() * .2); l.connect(lg); lg.connect(w.delayTime); l.start(); this.src.push(l); this.tail.push(lg); } this.tail.push(w); } else this.g = A.gain(1, out); this.rev = rev; this.chs = {}; this.echo = A.gain(.0); const d = c.createDelay(1.2); d.delayTime.value = .38; const fb = A.gain(.34), lp = A.filter('lowpass', 2300, .5); this.dl = d; this.echo.gain.value = 1; this.echo.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(this.g); this.revIn = A.gain(1, rev); this.nodes = [this.echo, d, lp, fb, this.revIn, this.g, ...this.tail]; }
  ch(name, o = {}) { const e = this.chs[name]; if (e) return e; const A = this.A, inp = A.gain(o.v === undefined ? 1 : o.v); let n = inp; if (o.hp) { const f = A.filter('highpass', o.hp, .6); n.connect(f); n = f; this.nodes.push(f); } if (o.lp) { const f = A.filter('lowpass', o.lp, o.q || .6); n.connect(f); n = f; this.nodes.push(f); inp.lp = f; } if (o.trem) { const g = A.gain(1 - o.trem / 2), l = A.ctx.createOscillator(), lg = A.gain(o.trem / 2); l.frequency.value = o.tr || 4.6; l.connect(lg); lg.connect(g.gain); l.start(); this.src.push(l); n.connect(g); n = g; } if (o.pan && A.ctx.createStereoPanner) { const p = A.ctx.createStereoPanner(); p.pan.value = o.pan; n.connect(p); n = p; } n.connect(this.g); if (o.rev) { const r = A.gain(o.rev, this.revIn); n.connect(r); } if (o.echo) { const r = A.gain(o.echo, this.echo); n.connect(r); } this.nodes.push(inp, n); return this.chs[name] = inp; }
  loop(name, v, f, type = 'highpass', rate = 1) { if (this.chs['_' + name]) return; const g = this.A.gain(v, this.g), b = this.A.filter(type, f, .6, g); this.src.push(this.A.loop(name, b, rate)); this.chs['_' + name] = g; }
  kill(fade = .6) { const A = this.A, t = A.t; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { for (const s of this.src) try { s.stop(); } catch (e) { /* уже остановлен */ } for (const n of this.nodes) try { n.disconnect(); } catch (e) { /* уже отключён */ } }, fade * 1000 + 2600); }
}

/* ---------- инструменты ---------- */
export class Band {
  constructor(A) { this.A = A; this.ks = {}; }
  env(o, t, a, peak, d, rel) { const g = this.A.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setTargetAtTime(peak * .0001, t + d, rel); g.connect(o); return g; }
  osc(w, f, t, end, to, det) { const o = this.A.ctx.createOscillator(); if (typeof w === 'string') o.type = w; else o.setPeriodicWave(w); o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(to); o.start(t); o.stop(end); return o; }
  // электропиано
  keys(o, t, m, d, v = .2) { const c = this.A.ctx, f = hz(m), g = c.createGain(), end = t + d + 1.1; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .005); g.gain.setTargetAtTime(v * .32, t + .02, .34); g.gain.setTargetAtTime(0, t + d, .16); g.connect(o); const car = this.osc('sine', f, t, end, g); const mg = c.createGain(); mg.gain.setValueAtTime(f * (1.5 + v * 2), t); mg.gain.setTargetAtTime(f * .22, t, .22); mg.connect(car.frequency); this.osc('sine', f, t, end, mg); const tg = c.createGain(); tg.gain.setValueAtTime(v * .22, t); tg.gain.setTargetAtTime(0, t, .06); tg.connect(o); this.osc('sine', f * 7.02, t, t + .5, tg); }
  // пианино под войлоком: глухой молоточек, долгий хвост
  piano(o, t, m, d, v = .2) {
    const c = this.A.ctx; if (!this.pw) { const re = new Float32Array(12), im = new Float32Array(12);[0, 1, .44, .28, .15, .11, .06, .045, .03, .02, .012, .008].forEach((x, i) => { im[i] = x; }); this.pw = c.createPeriodicWave(re, im); }
    const f = hz(m), lp = c.createBiquadFilter(), g = c.createGain(), tail = Math.max(.32, 1.45 - (m - 45) * .021), end = t + d + 1.5; lp.type = 'lowpass'; lp.Q.value = .3; lp.frequency.setValueAtTime(Math.min(4800, f * (2.6 + v * 12)), t); lp.frequency.setTargetAtTime(Math.max(200, f * 1.25), t + .012, .30); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .62, t + .007); g.gain.setTargetAtTime(v * .0001, t + .012, tail); g.gain.setTargetAtTime(0, t + d + .1, .20); lp.connect(g); g.connect(o); this.osc(this.pw, f, t, end, lp, -2.6); this.osc(this.pw, f, t, end, lp, 2.4); this.nz(o, t, .04, 'lowpass', 240, v * .55);
  }
  // протяжный голос, похожий на виолончель
  cello(o, t, m, d, v = .1) { const c = this.A.ctx, f = hz(m), g = c.createGain(), lp = c.createBiquadFilter(), a = Math.min(.24, d * .32); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.linearRampToValueAtTime(v * .7, t + Math.max(a + .02, d * .82)); g.gain.setTargetAtTime(0, t + d, .15); lp.type = 'lowpass'; lp.Q.value = .9; lp.frequency.setValueAtTime(420, t); lp.frequency.linearRampToValueAtTime(1150, t + a + .12); lp.connect(g); g.connect(o); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.0; lg.gain.setValueAtTime(0, t); lg.gain.setValueAtTime(0, t + .18); lg.gain.linearRampToValueAtTime(f * .0062, t + Math.max(.45, d * .6)); l.connect(lg); l.start(t); l.stop(t + d + .9); for (const x of [-4, 5]) { const q = this.osc('sawtooth', f, t, t + d + .9, lp, x); lg.connect(q.frequency); } }
  // музыкальная шкатулка
  box(o, t, m, v = .2, det = 0) { const f = hz(m) * Math.pow(2, det / 1200);[[1, 1, .75], [3.01, .22, .28], [6.27, .10, .10]].forEach(([k, a, d]) => { if (f * k > 15000) return; const g = this.A.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .002); g.gain.setTargetAtTime(0, t + .004, d); g.connect(o); this.osc('sine', f * k, t, t + d * 6, g); }); }
  pad(o, t, ms, d, v = .05, w = 'sawtooth', a = 1.1) { for (const m of ms) { const g = this.env(o, t, a, v, d, .55); for (const x of [-7, 6]) this.osc(w, hz(m), t, t + d + 2.4, g, x); } }
  bass(o, t, m, d, v = .32) { const f = hz(m), g = this.env(o, t, .008, v, d, .05); this.osc('triangle', f, t, t + d + .4, g); const g2 = this.env(o, t, .004, v * .5, .05, .05); this.osc('sine', f * 2, t, t + .4, g2); }
  lead(o, t, m, d, v = .1, from) { const c = this.A.ctx, f = hz(m), g = this.env(o, t, .02, v, d, .10), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.5; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(3200, t + .08); lp.frequency.setTargetAtTime(1500, t + .1, .3); lp.connect(g); const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.4; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .007, t + Math.min(d, .5)); l.connect(lg); l.start(t); l.stop(t + d + .6); for (const x of [-9, 9]) { const q = this.osc('sawtooth', from ? hz(from) : f, t, t + d + .6, lp, x); if (from) q.frequency.exponentialRampToValueAtTime(f, t + .07); lg.connect(q.frequency); } }
  // гармонь: два язычка с расстройкой
  acc(o, t, m, d, v = .12, low) { const c = this.A.ctx; if (!this.reed) { const n = 14, re = new Float32Array(n), im = new Float32Array(n);[0, 1, .62, .48, .5, .30, .22, .20, .12, .10, .08, .05, .04, .03].forEach((x, i) => { im[i] = x; }); this.reed = c.createPeriodicWave(re, im); } const f = hz(m), g = c.createGain(), a = .035, R = .05; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.linearRampToValueAtTime(v * .84, t + Math.max(a + .01, d * .7)); g.gain.setTargetAtTime(0, t + d, R); g.connect(o); for (const x of low ? [0] : [-8, 7]) this.osc(this.reed, f, t, t + d + .35, g, x); }
  // щипковые струны (Карплус — Стронг), буферы считаются один раз
  str(o, t, m, v = .3, dur = 1.6, bright = .5) { const A = this.A, k = m + '_' + bright, c = A.ctx; if (!this.ks[k]) { const f = hz(m), sr = c.sampleRate; this.ks[k] = A.buf(1.9, (d, n) => { const N = Math.max(2, Math.round(sr / f - .5)), r = rng(m * 31 + 7), ring = new Float32Array(N); let y = 0; for (let i = 0; i < N; i++) { y += (.25 + bright * .7) * ((r() * 2 - 1) - y); ring[i] = y; } let i = 0, p = 0; const dec = Math.pow(.001, 1 / (f * (m < 55 ? 2.6 : 1.7))); for (let q = 0; q < n; q++) { const nx = (i + 1) % N, s = (ring[i] + ring[nx]) * .5 * dec; d[q] = ring[i]; ring[i] = s; i = nx; p++; } let mx = 0; for (let q = 0; q < n; q++) mx = Math.max(mx, Math.abs(d[q])); for (let q = 0; q < n; q++) d[q] *= .9 / mx * Math.min(1, (n - q) / 2000); }); } const s = c.createBufferSource(); s.buffer = this.ks[k]; const g = c.createGain(); g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + dur, .06); s.connect(g); g.connect(o); s.start(t); s.stop(t + Math.min(1.9, dur + .4)); }
  // ударные
  kick(o, t, v = .7, soft) { const g = this.env(o, t, .002, v, .03, soft ? .06 : .09), s = this.osc('sine', soft ? 105 : 150, t, t + .5, g); s.frequency.exponentialRampToValueAtTime(soft ? 46 : 42, t + .09); if (!soft) this.nz(o, t, .012, 'highpass', 2500, v * .18); }
  nz(o, t, d, type, f, v, q = .7) { const A = this.A, s = A.ctx.createBufferSource(); s.buffer = A.noise.white; const b = A.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = A.ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0004, t + d); s.connect(b); b.connect(g); g.connect(o); s.start(t, Math.random() * 1.4); s.stop(t + d + .01); }
  brush(o, t, v = .1, L = .16) { this.nz(o, t, L, 'bandpass', 3600, v, .4); }
}

/* ---------- главная тема: вальс сорок восьмой версты ---------- */
const TH_A = mel(`A4:2 B4:1 | C5:2 E5:1 | D5:2 C5:.5 B4:.5 | A4:3 | B4:2 C5:1 | D5:2 G5:1 | E5:3 | -:1 G4:1 A4:1 |
 A4:2 C5:1 | F5:2 E5:1 | E5:2 D5:.5 C5:.5 | G4:3 | A4:1 D5:1 F5:1 | E5:2 B4:1 | A4:3 | -:3`);
const TH_Ac = chords('Am|Am|Dm|Dm|G|G|C|C|F|F|C|C|Dm|E7|Am|Am');
const TH_B = mel(`C5:1.5 D5:.5 C5:1 | A4:2 F4:1 | B4:1.5 C5:.5 B4:1 | G4:3 | G4:1 B4:1 E5:1 | D5:2 B4:1 | C5:3 | -:2 A4:1 |
 F5:2 E5:1 | D5:2 A4:1 | E5:2 C5:1 | A4:2 C5:1 | B4:2 C5:1 | D5:1 E5:1 G#5:1 | A5:3 | -:3`);
const TH_Bc = chords('F|F|G|G|Em|Em|Am|Am|Dm|Dm|Am|Am|E7|E7|Am|Am');
// светлая сторона той же темы: мелодия помнит лето, гармония — нет
const TH_C = mel(`C5:2 D5:1 | E5:2 G5:1 | F5:2 E5:.5 D5:.5 | C5:3 | D5:2 E5:1 | F5:2 B5:1 | G5:3 | -:1 E5:1 F5:1 |
 A5:2 G5:1 | F5:2 E5:1 | G5:2 F5:.5 E5:.5 | C5:3 | D5:1 F5:1 A5:1 | G5:2 B4:1 | C5:3 | -:3`);
const TH_Cc = chords('Am7|Am7|Fmaj7|Fmaj7|Dm7|G7|Em7|Am7|Fmaj7|Dm7|Em7|Am7|Dm7|G7|Am|Am');
const TH = [[TH_A, TH_Ac], [TH_B, TH_Bc], [TH_C, TH_Cc]];
// подголосок: ближайший тон аккорда под мелодией
const under = (x, c) => { for (let m = x - 3; m > x - 12; m--) if (c.iv.some(i => (c.root + i) % 12 === m % 12)) return m; return x - 12; };

export const SONGS = {
  // старая пластинка: одно пианино
  title: { n: 'Последняя верста', bpm: 66, beats: 3, bars: 52, wow: 1.2, play(B, m, b, t, s) {
    m.loop('dust', .7, 1000, 'highpass', .7); const k = b - 4, [M, C] = TH[k < 0 ? 0 : [0, 1, 0][k >> 4]], i = (k + 16) % 16, c = C[i][0], r = rng(b * 31 + 5), h = () => (r() - .5) * .024, sec = k < 0 ? -1 : k >> 4; const pn = m.ch('pn', { v: 1, rev: .5, lp: 2300 }), pd = m.ch('pd', { v: .7, rev: .6, lp: 760 }), v = voicing(c, 52, 3);
    B.piano(pn, t + h(), bassOf(c, 38), s * 2.8, .15); B.piano(pn, t + s + h(), v[1], s * 1.7, .065); B.piano(pn, t + s * 2 + h(), v[2] || v[0] + 12, s, .055); if (sec > 0 && b % 2 === 0) B.pad(pd, t, voicing(c, 55, 3), s * 5.9, .022, 'triangle', 1.6); if (sec >= 0) for (const [q, d, n] of M[i]) { B.piano(pn, t + q * s + h(), n, d * s, .17); if (sec === 2 && d >= 2) B.piano(pn, t + q * s + .03, n + 12, d * s, .05); }
  } },
  // «Для Нюры»: та же тема, которую играют втроём и негромко
  full: { n: 'Вальс последней версты', bpm: 80, beats: 3, bars: 82, wow: .8, play(B, m, b, t, s) {
    m.loop('dust', .45, 1100, 'highpass', .7); const k = b - 2, sec = k < 0 ? -1 : k >> 4, [M, C] = TH[k < 0 ? 0 : [0, 0, 1, 2, 0][sec]], i = (k + 16) % 16, c = C[i][0], r = rng(b * 17 + 3), h = () => (r() - .5) * .02; const pn = m.ch('pn', { v: 1, rev: .4, lp: 2600, pan: -.1 }), ac = m.ch('acc', { v: 1.1, rev: .35, lp: 2700, pan: .16 }), st = m.ch('str', { v: 1.3, rev: .3, pan: .3 }), ce = m.ch('ce', { v: 1, rev: .5, pan: -.2 }), bs = m.ch('bass', { v: .7, lp: 520 }), pd = m.ch('pd', { v: .7, rev: .5, lp: 900 }), v = voicing(c, 52, 3), alone = sec === -1 || sec === 0 || sec === 4;
    B.piano(pn, t + h(), bassOf(c, 38), s * 2.7, .13); for (const q of [1, 2]) { if (alone) B.piano(pn, t + q * s + h(), v[q], s * 1.3, .06); else v.forEach((n, j) => B.str(st, t + q * s + j * .02, n, .10, s * .9, .35)); } if (!alone) B.bass(bs, t, bassOf(c, 33), s * 2.2, .20); if (sec > 1 && sec < 4 && b % 2 === 0) B.pad(pd, t, voicing(c, 55, 3), s * 5.9, .024, 'triangle', 1.5);
    if (sec >= 0) for (const [q, d, n] of M[i]) { if (sec === 0 || sec === 4) B.piano(pn, t + q * s + h(), n, d * s, .17); if (sec === 1 || sec === 2) B.acc(ac, t + q * s, n, d * s * .95, .085); if (sec === 2 && d >= 1.5) B.cello(ce, t + q * s, under(n, c) - 12, d * s, .06); if (sec === 3) { B.cello(ce, t + q * s, n - 12, d * s * .96, .085); B.acc(ac, t + q * s, n, d * s * .95, .045); if (d >= 2) B.piano(pn, t + q * s, n + 12, d * s, .05); } }
  } },
  // кассета «Дорога домой»: две гитары в пустой комнате
  home: { n: 'Дорога домой', bpm: 74, beats: 3, bars: 48, wow: 1.2, play(B, m, b, t, s) {
    m.loop('pink', .010, 1800, 'highpass', 1); const sec = b >> 4, [M, C] = TH[[0, 1, 0][sec]], c = C[b % 16][0], a = m.ch('a', { v: 1.9, rev: .4, lp: 3000, pan: -.25 }), g = m.ch('b', { v: 1.9, rev: .45, lp: 3200, pan: .25 }); const v = voicing(c, 50, 4);[bassOf(c, 40), v[1], v[2], v[3] || v[0] + 12, v[2], v[1]].forEach((n, i) => B.str(a, t + i * s * .5, n, i ? .13 : .24, s * 1.6, .32)); for (const [q, d, n] of M[b % 16]) { B.str(g, t + q * s, n, .28, Math.max(.4, d * s * 1.3), .45); if (sec === 2 && d >= 2) B.str(g, t + q * s + .02, under(n, c), .12, d * s, .35); }
  } },
  // частота 48.0: шкатулка, которую заводили слишком давно
  box48: { n: '48.0', bpm: 62, beats: 3, bars: 32, wow: 2.6, play(B, m, b, t, s) {
    const M = TH_C[b % 16], c = TH_Cc[b % 16][0], bx = m.ch('box', { v: .85, rev: .9, echo: .3, lp: 3800 }), ac = m.ch('acc', { v: .4, rev: 1, lp: 1000 }); const w = Math.sin(b * .9) * 18, late = q => Math.sin(b * 1.7 + q) * .05 + (b % 16 > 12 ? (b % 16 - 12) * .05 * q : 0); for (const [q, d, n] of M) B.box(bx, t + q * s + late(q), n + 12, .18, w); voicing(c, 60, 3).forEach((n, i) => { B.box(bx, t + (1 + i * .5) * s + late(1), n, .06, w); if (b > 15) B.acc(ac, t + s * (i ? 1 : 2), n, s * .5, .045); }); if (b > 15) B.acc(ac, t, bassOf(c, 45), s * .8, .06, 1);
  } },
};

/* ---------- «Кромка»: пианино, виолончель, треск пластинки ---------- */
function sad(n, bpm, beats, ch, tune, seed, o = {}) {
  const C = chords(ch), M = mel(tune), L = M.length; return { n, bpm, beats, bars: L * 4 + 2, wow: o.wow || 1.1, play(B, m, b, t, s) {
    m.loop('dust', .7, 1000, 'highpass', .7); m.loop('pink', .008, 2200, 'highpass', 1); const k = b - 2, sec = k < 0 ? -1 : k / L | 0, i = ((k % L) + L) % L, c = C[i % C.length][0], r = rng(seed * 97 + b), h = () => (r() - .5) * .024; const pn = m.ch('pn', { v: 1, rev: .45, lp: 2400, pan: -.08 }), pd = m.ch('pd', { v: .8, rev: .55, lp: 820 }), ce = m.ch('ce', { v: 1, rev: .5, pan: .18 }), dr = m.ch('dr', { v: .7, lp: 2600 }), v = voicing(c, 52, 4);
    B.piano(pn, t + h(), bassOf(c, 37), beats * s * .95, .15); (beats === 3 ? [1, 2] : [1, 2, 3]).forEach((q, j) => { if (r.chance(.88)) B.piano(pn, t + q * s + h(), v[(j + 1 + (b & 1)) % v.length], s * 1.6, .062); if (sec === 1 && r.chance(.55)) B.piano(pn, t + (q + .5) * s + h(), v[(j + 2) % v.length], s, .042); });
    if (sec > 0 && (beats === 4 || b % 2 === 0)) B.pad(pd, t, voicing(c, 55, 3), s * (beats === 4 ? 3.9 : 5.9), .022, 'triangle', 1.4); if (o.br && sec > 0 && sec !== 2) for (let q = 1; q < beats; q += beats === 3 ? 1 : 2) B.brush(dr, t + q * s, .045, .26);
    if (sec === 0 || sec === 3) for (const [q, d, x] of M[i]) { B.piano(pn, t + q * s + h(), x, d * s, .165 + r() * .03); if (sec === 3 && d >= 1.5) B.cello(ce, t + q * s, under(x, c) - 12, d * s, .05); }
    if (sec === 1) for (const [q, d, x] of M[i]) B.cello(ce, t + q * s, x - 12, d * s * .97, .085); if (sec === 2 && r.chance(.7)) B.piano(pn, t + r.pick([0, 1, 1.5, 2]) * s, r.pick(voicing(c, 69, 4)), s * 1.6, .075);
  } };
}
SONGS.l1 = sad('Окно на кухне', 56, 4, 'Am9|Fmaj7|Dm9|E7|Am9|Cmaj7|Bm7b5|E7', 'E5:1.5 D5:.5 C5:1 B4:1 | A4:3 -:1 | -:1 F5:1 E5:1 D5:1 | E5:1 B4:3 | E5:1.5 G5:.5 A5:1 G5:1 | E5:3 -:1 | -:1 D5:1 F5:1 E5:1 | D5:1 B4:1 G#4:2', 1);
SONGS.l2 = sad('Снег на проводах', 60, 4, 'Em9|Cmaj7|Am9|B7|Em9|G|F#m7b5|B7', 'G5:2 F#5:1 E5:1 | B4:3 -:1 | C5:1 E5:1 G5:1 F#5:1 | D#5:2 B4:2 | G5:1.5 A5:.5 B5:2 | A5:1 G5:1 D5:2 | -:1 C5:1 E5:1 A5:1 | F#5:2 D#5:2', 2, { br: 1 });
SONGS.l3 = sad('Последний автобус', 54, 4, 'Fm9|Dbmaj7|Bbm9|C7|Fm9|Eb|Dbmaj7|C7', 'C5:1 Ab4:1 F4:2 | -:1 F5:1 Eb5:1 C5:1 | Db5:2 C5:1 Bb4:1 | G4:3 -:1 | C5:1 Eb5:1 Ab5:2 | G5:1.5 F5:.5 Eb5:2 | F5:1 Db5:1 C5:1 Ab4:1 | Bb4:1 G4:1 E4:2', 3, { wow: 1.5 });
SONGS.l4 = sad('Чай остыл', 70, 3, 'Dm|Dm|Gm7|Gm7|Bbmaj7|Bbmaj7|A7|A7|Dm|F|Gm7|Bbmaj7|Gm7|A7|Dm|Dm', 'D5:2 E5:1 | F5:2 D5:1 | Bb4:2 C5:1 | D5:3 | F5:2 G5:1 | A5:2 F5:1 | E5:3 | C#5:2 A4:1 | A5:2 F5:1 | C5:2 A4:1 | Bb4:1 D5:1 G5:1 | F5:3 | Bb5:2 A5:1 | G5:1 E5:1 C#5:1 | D5:3 | -:3', 4, { br: 1 });

/* ---------- «Ночной экспресс»: стук колёс и далёкий синтезатор ---------- */
function rail(n, bpm, ch, tune, seed) {
  const C = chords(ch), M = mel(tune); return { n, bpm, beats: 4, bars: 34, wow: .7, play(B, m, b, t, s) {
    m.loop('dust', .4, 1400, 'highpass', .8); const k = b - 2, sec = k < 0 ? -1 : k >> 3, i = (k + 8) % 8, c = C[i % C.length][0], r = rng(seed + b); m.dl.delayTime.value = Math.min(1.1, s * .75); const bs = m.ch('bass', { v: .6, lp: 560 }), pd = m.ch('pad', { v: .8, rev: .5, lp: 1000 }), ar = m.ch('arp', { v: .7, echo: .4, rev: .35, lp: 1700, pan: .25 }), ld = m.ch('lead', { v: .85, rev: .55, echo: .3, lp: 1500, pan: -.12 }), dr = m.ch('dr', { v: .7, lp: 900 }), bn = bassOf(c, 33), v = voicing(c, 55, 4);
    B.pad(pd, t, v, s * 3.95, .032, 'sawtooth', 1.0); if (sec >= 0) { B.bass(bs, t, bn, s * 3.2, .24); if (i & 1) B.bass(bs, t + 3 * s, bn + 7, s * .8, .13); } for (const q of [0, .3, 2, 2.3]) B.kick(dr, t + q * s, q % 1 ? .15 : .26, 1); if (sec > 0) [0, 2, 1, 3, 2, 1, 3, 2].forEach((x, q) => { if (r.chance(.72)) B.keys(ar, t + q * s * .5, v[x % v.length] + 12, s * .5, .040); }); if (sec === 0 || sec === 1 || sec === 3) for (const [q, d, x] of M[i]) { B.lead(ld, t + q * s, x, d * s * .96, .052); if (sec === 3) B.lead(ld, t + q * s, under(x, c), d * s * .96, .024); }
  } };
}
SONGS.w1 = rail('Последний вагон', 66, 'Am|Am|F|F|Dm|Dm|Em|E7', 'A4:2 C5:1 B4:1 | A4:3 E4:1 | F4:1 A4:1 C5:1.5 E5:.5 | D5:1 C5:3 | D5:1.5 E5:.5 F5:1 A5:1 | F5:3 D5:1 | E5:2 G5:1 E5:1 | D5:1 B4:1 G#4:2', 11);
SONGS.w2 = rail('Встречные фары', 60, 'Em|C|G|D|Em|C|Am|B7', 'B4:1 E5:1 G5:1.5 F#5:.5 | E5:3 -:1 | D5:1 G5:1 B5:1.5 A5:.5 | F#5:3 -:1 | G5:1 F#5:.5 E5:.5 B4:2 | C5:1 E5:1 G5:2 | A5:1 G5:.5 E5:.5 C5:1 A4:1 | B4:1 D#5:1 F#5:2', 23);

/* ---------- «Гармонь-FM»: одна гармонь, один стул, никого в зале ---------- */
function bayan(n, bpm, beats, ch, tune) {
  const C = chords(ch), M = mel(tune), L = M.length; return { n, bpm, beats, bars: L * 3, wow: .8, play(B, m, b, t, s) {
    m.loop('dust', .55, 1100, 'highpass', .75); const i = b % L, rep = b / L | 0, c = C[i % C.length][0], ac = m.ch('acc', { v: 1.5, rev: .34, lp: 2900 }), lo = m.ch('low', { v: 1.3, rev: .22, lp: 1000, pan: .12 }), st = m.ch('str', { v: 1.4, rev: .3, lp: 2600, pan: -.25 }), v = voicing(c, 52, 3); B.acc(lo, t, bassOf(c, 41), s * (beats - .15), .10, 1); for (let q = 1; q < beats; q++) { if (rep === 1) B.str(st, t + q * s, v[q % v.length], .16, s * 1.4, .32); else v.forEach(x => B.acc(lo, t + q * s, x, s * .6, .024, 1)); }
    for (const [q, d, x] of M[i]) { B.acc(ac, t + q * s, rep === 1 ? x - 12 : x, d * s * .97, .092); if (rep === 2 && d >= 1.5) B.acc(ac, t + q * s, under(x, c), d * s * .95, .036); }
  } };
}
SONGS.h1 = bayan('Печь прогорела', 80, 3, 'Am|Am|Dm|Am|E7|E7|Am|Am|F|C|Dm|Am|Bm7b5|E7|Am|Am', 'E5:2 D5:1 | C5:2 A4:1 | D5:2 F5:1 | E5:3 | E5:1 D5:1 B4:1 | G#4:2 B4:1 | A4:3 | -:2 A4:1 | A5:2 G5:1 | E5:2 C5:1 | F5:1 E5:1 D5:1 | C5:2 A4:1 | B4:2 D5:1 | C5:1 B4:1 G#4:1 | A4:3 | -:3');
SONGS.h2 = bayan('Вальс обходчика', 86, 3, 'Dm|Dm|Gm|Dm|A7|A7|Dm|Dm|Gm|C|F|Bb|Gm|A7|Dm|Dm', 'A4:1 D5:1 F5:1 | A5:2 F5:1 | G5:1 Bb5:1 A5:1 | F5:3 | E5:1 G5:1 C#5:1 | E5:2 A4:1 | D5:1 F5:1 E5:1 | D5:3 | Bb5:2 G5:1 | E5:1 G5:1 C6:1 | A5:2 F5:1 | D5:3 | G5:1 F5:1 E5:1 | C#5:1 E5:1 A5:1 | D5:3 | -:3');
SONGS.h3 = bayan('Паром не придёт', 58, 4, 'Gm|Eb|Cm|D7|Gm|Bb|Cm|D7', 'D5:1.5 C5:.5 Bb4:1 A4:1 | G4:3 -:1 | Eb5:1.5 D5:.5 C5:2 | D5:1 A4:1 F#4:2 | Bb4:1 D5:1 G5:2 | F5:1.5 Eb5:.5 D5:2 | C5:1 Eb5:1 G5:1 F5:1 | D5:2 F#4:2');

/* ---------- «Полярная волна»: бесконечные льдины ---------- */
SONGS.amb = { n: 'Льдина №…', bpm: 36, beats: 8, bars: 12, play(B, m, b, t, s) {
  const c = chords('Am9|Fmaj9|Dm9|Em7|Am9|Cmaj9|Dm9|Am9')[b % 8][0], r = rng(b * 7 + 3), pd = m.ch('pad', { v: .8, rev: 1, lp: 760 }), bx = m.ch('box', { v: .7, rev: 1, echo: .5, lp: 2600 }), bs = m.ch('bass', { v: .6, lp: 260, rev: .3 }); B.pad(pd, t, voicing(c, 48, 4), s * 8, .040, 'sawtooth', 3); B.pad(pd, t + s * 4, voicing(c, 60, 2), s * 5, .016, 'triangle', 3); B.bass(bs, t, bassOf(c, 28), s * 7, .22); for (let q = 0; q < 8; q++) if (r.chance(.32)) B.box(bx, t + (q + r() * .3) * s, r.pick(voicing(c, 69, 5)), .05 + r() * .07); if (r.chance(.4)) { const g = m.ch('wh', { v: .5, rev: 1 }), e = B.env(g, t + s * 3, 1.2, .05, 1.6, .6), o = B.osc('sine', 330 + r() * 130, t + s * 3, t + s * 3 + 5, e); o.frequency.exponentialRampToValueAtTime(170 + r() * 80, t + s * 3 + 3); }
} };

/* ---------- проигрыватель ---------- */
export class Deck {
  constructor(A, out, rev) { this.A = A; this.out = out; this.rev = rev; this.B = A.band || (A.band = new Band(A)); this.song = null; this.mix = null; this.bar = 0; this.next = 0; }
  play(id, o = {}) { const S = typeof id === 'string' ? SONGS[id] : id; if (!S || !this.A.on) return; this.stop(o.fade === undefined ? .8 : o.fade); this.song = S; this.id = id; this.loopIt = o.loop !== false; this.end = o.end; this.bar = o.bar || 0; this.mix = new Mix(this.A, this.out, this.rev, S.wow || 0); const g = this.mix.g.gain; g.setValueAtTime(0, this.A.t); g.setTargetAtTime(o.v === undefined ? 1 : o.v, this.A.t, (o.in || .3) / 3); this.next = this.A.t + .1; this.tick(); }
  stop(fade = 1) { if (this.mix) this.mix.kill(fade); this.mix = null; this.song = null; this.id = null; }
  vol(v, tc = .3) { if (this.mix) this.mix.g.gain.setTargetAtTime(v, this.A.t, tc); }
  tick() { const S = this.song; if (!S || !this.A.on) return; const now = this.A.t; if (this.next < now - .2) this.next = now + .05; const s = 60 / S.bpm; while (this.song === S && this.next < now + .55) { S.play(this.B, this.mix, this.bar, this.next, s); this.next += s * S.beats; this.bar++; if (this.bar >= S.bars) { if (this.loopIt) this.bar = S.from || 0; else { this.song = null; const m = this.mix, e = this.end; this.mix = null; setTimeout(() => m.kill(1), (this.next - now) * 1000 + 1500); setTimeout(() => e && e(), (this.next - now) * 1000); break; } } } }
}
