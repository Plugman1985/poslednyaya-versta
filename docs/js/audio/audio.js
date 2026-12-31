// Звуковое ядро: шины, шумы, реверберация, постоянные звуки (мотор, ветер, шины, помещения).
import { clamp, damp, lerp, sat, smooth, rng } from '../util.js';
import { S as SF } from '../world/map.js';

const FALL = { value: 0 };
export class AudioSys {
  constructor(set) { this.set = set; this.ctx = null; this.L = { x: 0, y: 0, z: 0, yaw: 0 }; this.loops = {}; this.k = {}; }
  get on() { return !!this.ctx && this.ctx.state !== 'closed'; }
  get t() { return this.ctx ? this.ctx.currentTime : 0; }
  // вызывается только из обработчика нажатия
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return;
    try { this.ctx = new C({ latencyHint: 'interactive' }); } catch (e) { this.ctx = null; return; }
    this.build(this.ctx); if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); this.onStart && this.onStart();
  }
  // узкая полоса телефона и рации для голосов
  phoneBus() { if (!this.on) return undefined; if (!this._ph) { const lp = this.filter('lowpass', 2500, .9, this.voice), hp = this.filter('highpass', 520, .9, lp); this._ph = this.gain(1.5, hp); } return this._ph; }
  pause(v) { if (!this.ctx) return; if (v) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {}); }
  gain(v, to) { const g = this.ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }
  filter(type, f, q, to) { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || .7; if (to) b.connect(to); return b; }
  build(ctx) {
    this.ctx = ctx; const cmp = ctx.createDynamicsCompressor(); cmp.threshold.value = -13; cmp.ratio.value = 5; cmp.knee.value = 12; cmp.attack.value = .004; cmp.release.value = .2; cmp.connect(ctx.destination);
    this.master = this.gain(0, cmp); this.sfx = this.gain(0, this.master); this.amb = this.gain(0, this.master); this.voice = this.gain(0, this.master);
    this.noise = { white: this.mkNoise(2, 0), pink: this.mkNoise(4, 1), brown: this.mkNoise(4, 2), dust: this.mkDust(5), crunch: this.mkCrunch(3) };
    this.rev = ctx.createConvolver(); this.rev.buffer = this.mkImpulse(2.6, 2.4, 4200); this.revG = this.gain(.9, this.master); this.rev.connect(this.revG);
    this.room = ctx.createConvolver(); this.room.buffer = this.mkImpulse(.55, 5, 5200); this.roomG = this.gain(.7, this.master); this.room.connect(this.roomG);
    // радио: полоса «динамика», лёгкое насыщение, помехи
    this.radIn = this.gain(1); const hp = this.filter('highpass', 170, .6), lp = this.radLP = this.filter('lowpass', 5200, .7), ws = ctx.createWaveShaper(); const cv = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; cv[i] = Math.tanh(x * 1.5) / Math.tanh(1.5); } ws.curve = cv; this.radOut = this.gain(0, this.master); this.radPan = ctx.createStereoPanner ? ctx.createStereoPanner() : this.gain(1); this.radIn.connect(hp); hp.connect(ws); ws.connect(lp); lp.connect(this.radPan); this.radPan.connect(this.radOut);
    this.statG = this.gain(0, this.radIn); const sb = this.filter('bandpass', 2400, .5, this.statG); this.loop('white', sb, 1); const s2 = this.gain(.35, this.statG), s3 = this.filter('bandpass', 900, 3, s2); this.loop('dust', s3, 1.6);
    this.volumes(true); this.buildLoops();
  }
  volumes(now) { if (!this.ctx) return; const s = this.set, f = (g, v) => now ? g.gain.setValueAtTime(v, this.t) : g.gain.setTargetAtTime(v, this.t, .05), q = v => v * v; f(this.master, q(s.vol === undefined ? .8 : s.vol) * 1.15); f(this.sfx, q(s.sfx === undefined ? .8 : s.sfx) * 1.7); f(this.amb, q(s.sfx === undefined ? .8 : s.sfx)); f(this.voice, q(s.voice === undefined ? .7 : s.voice) * .8); this.radK = q(s.music === undefined ? .8 : s.music); }
  /* ---------- буферы ---------- */
  buf(sec, fn) { const sr = this.ctx.sampleRate, n = Math.floor(sr * sec), b = this.ctx.createBuffer(1, n, sr); fn(b.getChannelData(0), n, sr); return b; }
  mkNoise(sec, kind) { return this.buf(sec, (d, n) => { let b0 = 0, b1 = 0, b2 = 0, br = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 0) d[i] = w * .8; else if (kind === 1) { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .16; } else { br = (br + .02 * w) / 1.02; d[i] = br * 3.2; } } const m = Math.floor(n * .06); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + d[n - m + i] * Math.sqrt(1 - k); } this.trim = m; }); }
  mkDust(sec) { return this.buf(sec, (d, n) => { for (let k = 0; k < sec * 26; k++) { const p = Math.floor(Math.random() * (n - 200)), a = Math.pow(Math.random(), 3) * .9 + .06, s = Math.random() < .5 ? -1 : 1; for (let i = 0; i < 90; i++) d[p + i] += s * a * Math.exp(-i / (4 + Math.random() * 6)) * (i & 1 ? -.5 : 1); } }); }
  mkCrunch(sec) { return this.buf(sec, (d, n, sr) => { for (let k = 0; k < sec * 190; k++) { const p = Math.floor(Math.random() * n), a = .12 + Math.random() * Math.random() * .7, L = Math.floor(sr * (.002 + Math.random() * .012)); let y = 0; const c = .15 + Math.random() * .5; for (let i = 0; i < L; i++) { y += c * ((Math.random() * 2 - 1) - y); d[(p + i) % n] += y * a * (1 - i / L); } } let mx = .01; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .95 / mx; }); }
  mkImpulse(sec, pow, lp) { const sr = this.ctx.sampleRate, n = Math.floor(sr * sec), b = this.ctx.createBuffer(2, n, sr), c = 1 - Math.exp(-6.283 * lp / sr); let e = 0; for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const t = i / n; y += c * (1 - t * .7) * ((Math.random() * 2 - 1) - y); d[i] = y * Math.pow(1 - t, pow) * Math.min(1, i / 90); e += d[i] * d[i]; } } const k = 1 / Math.sqrt(e / 2) * .9; for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] *= k; } return b; }
  // мотор: импульсы вспышек с резонансами, 1200 об/мин = 40 Гц
  mkEngine(load) { const r = rng(load ? 7 : 3); return this.buf(1.6, (d, n, sr) => { const fires = 64, gap = n / fires; const R = load ? [[78, .022, .9], [156, .016, .7], [310, .010, .5], [620, .006, .35], [1150, .004, .2]] : [[62, .030, 1], [118, .022, .55], [205, .013, .28], [420, .007, .10]]; for (let k = 0; k < fires; k++) { const p = Math.floor(k * gap + (r() - .5) * gap * .05), a = (.82 + r() * .3) * (k % 4 === 2 ? .86 : k % 4 === 0 ? 1.08 : 1); const L = Math.floor(sr * .12); for (let i = 0; i < L; i++) { const t = i / sr; let v = 0; for (const [f, dc, g] of R) v += Math.sin(6.2832 * f * t) * Math.exp(-t / dc) * g; v += (r() * 2 - 1) * Math.exp(-t / (load ? .006 : .003)) * (load ? .35 : .12); d[(p + i + n) % n] += v * a * .34; } } }); }
  loop(name, to, rate = 1, off) { const s = this.ctx.createBufferSource(), b = typeof name === 'string' ? this.noise[name] : name; s.buffer = b; s.loop = true; if (['white', 'pink', 'brown'].includes(name)) { s.loopStart = 0; s.loopEnd = b.duration * .94; } s.playbackRate.value = rate; s.connect(to); s.start(0, off === undefined ? Math.random() * b.duration * .9 : off); return s; }
  buildLoops() {
    const L = this.loops, A = this.amb, mk = (name, type, f, q, rate = 1) => { const g = this.gain(0, A), b = this.filter(type, f, q, g); this.loop(name, b, rate); return { g: g.gain, f: b.frequency, q: b.Q, node: b }; };
    L.wind = mk('pink', 'bandpass', 420, .8); L.howl = mk('white', 'bandpass', 1000, 9); L.hiss = mk('white', 'highpass', 4200, .5); L.roll = mk('brown', 'lowpass', 300, .6, 1.3); L.crunch = mk('crunch', 'lowpass', 2600, .6); L.skid = mk('white', 'bandpass', 1300, 1.4); L.scrape = mk('crunch', 'bandpass', 3200, 1, 1.7);
    // мотор
    const eg = this.gain(0, this.sfx), ef = this.filter('lowpass', 900, .7, eg); const lo = this.gain(1, ef), hi = this.gain(0, ef); const s1 = this.loop(this.mkEngine(0), lo, .66, 0), s2 = this.loop(this.mkEngine(1), hi, .66, 0); const tap = this.gain(0, eg), tf = this.filter('bandpass', 2100, 1.2, tap); const s3 = this.loop('crunch', tf, 1.4); const wh = this.ctx.createOscillator(); wh.type = 'triangle'; wh.frequency.value = 60; const wg = this.gain(0, eg); wh.connect(wg); wh.start(); L.eng = { g: eg.gain, f: ef.frequency, lo: lo.gain, hi: hi.gain, r1: s1.playbackRate, r2: s2.playbackRate, tap: tap.gain, wh: wh.frequency, wg: wg.gain, r3: s3.playbackRate };
    // помещение: гул холодильника, огонь
    const hg = this.gain(0, A), h1 = this.ctx.createOscillator(); h1.type = 'sawtooth'; h1.frequency.value = 50; const hf = this.filter('lowpass', 240, 2, hg); h1.connect(hf); h1.start(); L.hum = { g: hg.gain, f: h1.frequency };
    L.fire = mk('dust', 'bandpass', 1500, .7, .8); L.fireLow = mk('brown', 'lowpass', 240, .5, 1); L.crick = mk('white', 'bandpass', 4300, 24); L.gen = mk('brown', 'bandpass', 95, 3, 1);
    const drG = this.gain(0, A), drF = this.filter('lowpass', 420, 2, drG); L.drone = { g: drG.gain, f: drF.frequency }; for (const [f, d] of [[55, 0], [55, 7], [82.4, -5], [110, 4]]) { const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const g = this.gain(.22, drF); o.connect(g); o.start(); }
  }
  to(p, v, tc = .08) { if (Math.abs((p._v === undefined ? 1e9 : p._v) - v) < Math.max(1e-4, Math.abs(v) * .004)) return; p._v = v; p.setTargetAtTime(v, this.t, tc); }
  /* ---------- каждый кадр ---------- */
  frame(G, dt) {
    if (!this.on) return; const c = G.cam.position, L = this.loops, P = G.player, room = P.mode === 'room' && !G.title ? P.room : null, T = G.truck, cab = P.mode === 'drive' && P.cab; this.L.x = c.x; this.L.y = c.y; this.L.z = c.z; this.L.yaw = G.cam.rotation.y; const pause = G.paused ? 0 : 1;
    // ветер
    const still = 1 - (G.quiet || 0) * .88, g = G.summer ? .03 : G.env.gust, out = still * (room ? .12 : P.mode === 'drive' ? (cab ? .3 : .55) : 1), sp = Math.abs(T.speed), rush = P.mode === 'drive' ? sat(sp / 26) * .10 : 0; this.to(L.wind.g, (.035 + g * .34) * out * pause + rush, .3); this.to(L.wind.f, 260 + g * 520, .5); this.to(L.howl.g, Math.max(0, g - .42) * .11 * out * pause, .5); this.to(L.howl.f, 760 + g * 520 + Math.sin(G.t * .7) * 120, .4); this.to(L.hiss.g, (G.env.w.snow > .7 ? .016 : 0) * out * pause * (.5 + g), .5);
    // мотор и шины
    const d = room ? 99 : Math.hypot(T.pos.x - c.x, T.pos.y - c.y, T.pos.z - c.z), near = room ? 0 : P.mode === 'drive' ? 1 : 1 / (1 + Math.max(0, d - 3) * .16), e = L.eng, rp = T.rpm, run = sat(rp / 500); this.to(e.g, run * near * (cab ? .40 : .33) * pause * (d > 90 ? 0 : 1), .06); const k = Math.max(.3, rp / 1200); this.to(e.r1, k, .05); this.to(e.r2, k, .05); const ld = T.throttle; this.to(e.lo, .85 - ld * .25, .08); this.to(e.hi, .10 + ld * .75 + sat((rp - 2400) / 2400) * .2, .08); this.to(e.f, (cab ? 520 : 900) + ld * 900 + rp * .22, .08); this.to(e.tap, .05 + sat(rp / 4000) * .16, .1); this.to(e.r3, .7 + rp / 2600, .1); this.to(e.wh, 40 + sp * (T.gear === -1 ? 62 : 24), .06); this.to(e.wg, run * (T.gear === -1 ? .045 : sat(sp / 20) * .014), .1);
    let snow = 0, ice = 0, air = 0; for (const w of T.wheels) { if (!w.ground) { air++; continue; } if (w.surf === SF.SNOW || w.surf === SF.TRAIL || w.surf === SF.YARD) snow += .25; else if (w.surf === SF.ICE || w.surf === SF.BLACKICE) ice += .25; } const mv = sat(sp / 15) * near * pause * (1 - air * .25), ck = cab ? .55 : 1; this.to(L.roll.g, mv * .5 * ck, .1); this.to(L.roll.f, 150 + sp * 26, .1); this.to(L.crunch.g, sat(sp / 5) * near * pause * (.10 + snow * .32) * (1 - ice) * ck, .08); this.to(L.crunch.f, 1300 + sp * 70 + snow * 700, .1); const sl = sat((T.slipAvg - .12) * 2.2) * sat((sp + T.throttle * 4) / 4); this.to(L.skid.g, sl * near * pause * (ice > .4 ? .05 : .13) * ck, .05); this.to(L.skid.f, ice > .4 ? 2300 : 900 + sp * 26, .1); this.to(L.scrape.g, ice * sat(sp / 9) * near * pause * .10 * ck, .1);
    // огонь, помещения, лето
    let fire = 0; if (room) fire = ['home', 'nyura', 'meteo', 'mayak'].includes(room.id) ? .5 : 0; else for (const f of G.world.fires) if (!f.off) { const q = Math.hypot(f.x - c.x, f.z - c.z); if (q < 16) fire = Math.max(fire, 1 - q / 16); } this.to(L.fire.g, fire * .5 * pause, .2); this.to(L.fireLow.g, fire * .22 * pause, .2); const gen = room && room.id === 'object' && G.st.story.flags.gen; this.to(L.hum.g, room ? (room.id === 'shop' ? .035 : room.id === 'object' ? (gen ? .05 : .012) : .006) * pause : 0, .3); this.to(L.gen.g, gen ? .4 : 0, .5); this.to(L.crick.g, G.summer ? (.03 + .03 * Math.max(0, Math.sin(G.t * 19)) * (Math.sin(G.t * 1.3) > -.2 ? 1 : 0)) * pause : 0, .02); this.to(L.drone.g, (G.drone || 0) * .12 * pause, .8); this.to(L.drone.f, 200 + (G.drone || 0) * 420 + Math.sin(G.t * .2) * 80, .8);
  }
  // громкость и панорама точки относительно камеры
  spatial(x, y, z, ref = 5, max = 90) { const L = this.L; if (!(x === x && y === y && z === z) || x === undefined) return { v: 1, pan: 0, d: 0 }; const dx = x - L.x, dy = y - L.y, dz = z - L.z, d = Math.hypot(dx, dy, dz); if (d > max) return null; const r = Math.cos(L.yaw) * dx - Math.sin(L.yaw) * dz; return { v: ref / (ref + Math.max(0, d - 1.5)) * (1 - smooth(max * .7, max, d)), pan: clamp(r / (Math.abs(d) + 1.2), -1, 1) * .75, d }; }
}
