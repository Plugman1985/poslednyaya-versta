// Время суток, полярная ночь, погода → цвета неба, тумана и освещения.
import { U } from '../gfx/psx.js';
import { skyU, snowU } from '../gfx/sky.js';
import { clamp, lerp, smooth, damp, noise2, sat } from '../util.js';

const hx = c => [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255];
// час, верх, середина, горизонт (север), горизонт (юг, сумерки), свет неба, свет снизу, направленный
const KEYS = [
  [0, 0x08090b, 0x101215, 0x1a1c20, 0x1c1c1f, [.215, .23, .265], [.13, .135, .155], [.08, .09, .115]],
  [6.5, 0x0a0b0e, 0x131519, 0x1f2226, 0x232326, [.24, .255, .29], [.145, .15, .17], [.07, .08, .10]],
  [9, 0x282a2e, 0x3d4045, 0x565a5e, 0x6a6661, [.42, .43, .46], [.26, .26, .28], [.09, .08, .08]],
  [11, 0x484b4f, 0x66696d, 0x838689, 0x979088, [.57, .575, .59], [.375, .37, .375], [.15, .13, .11]],
  [12.5, 0x525559, 0x717477, 0x8e9092, 0xa59c90, [.62, .625, .635], [.415, .405, .41], [.18, .155, .13]],
  [14.2, 0x3f4146, 0x5b5d62, 0x77787c, 0x8e827a, [.51, .51, .535], [.325, .32, .33], [.14, .11, .10]],
  [16, 0x191b1f, 0x2b2d32, 0x404247, 0x4d4846, [.34, .35, .38], [.20, .205, .22], [.08, .075, .08]],
  [18, 0x0a0b0e, 0x131519, 0x1f2226, 0x232326, [.24, .255, .29], [.145, .15, .17], [.07, .08, .10]],
  [24, 0x08090b, 0x101215, 0x1a1c20, 0x1c1c1f, [.215, .23, .265], [.13, .135, .155], [.08, .09, .115]],
].map(k => [k[0], hx(k[1]), hx(k[2]), hx(k[3]), hx(k[4]), k[5], k[6], k[7]]);

export const WEATHER = {
  clear: { name: 'облачно', near: 26, far: 207, snow: .05, wind: .10, cloud: .5, aur: .8, cold: 0, grey: 0.45 },
  light: { name: 'снег', near: 11, far: 145, snow: .30, wind: .16, cloud: .85, aur: .2, cold: -1, grey: 0.65 },
  snow: { name: 'снегопад', near: 6, far: 104, snow: .8, wind: .3, cloud: 1, aur: 0, cold: 0, grey: 0.85 },
  fog: { name: 'туман', near: 2, far: 74, snow: .06, wind: .04, cloud: 1, aur: 0, cold: 2, grey: 0.95 },
  storm: { name: 'метель', near: 1, far: 46, snow: 1, wind: 1.1, cloud: 1, aur: 0, cold: 5, grey: 1 },
};

export class Env {
  constructor() {
    this.time = 8; this.day = 1; this.sun = false; this.w = { ...WEATHER.light }; this.weather = 'light'; this.aurora = .7; this.wx = .8; this.wz = .5; this.gust = 0; this.t = 0; this.inside = null; this.flash = 0; this.hueT = 0; this.hue = 0; this.auroraBoost = 0; this.sunUp = 0; this.summer = false; this.sumNight = 0; this.farK = 1; this.lit = null;
  }
  // ближайшая крыша: под ней снежинки не рисуются
  under(c) { const R = this.roofs; if (!R || !R.length) return; let b = null, bd = 1e9; for (const r of R) { const d = Math.hypot(r.x - c.x, r.z - c.z) - Math.max(r.hx, r.hz); if (d < bd) { bd = d; b = r; } } if (!b) return; snowU.uRoof.value.set(b.x, b.z, bd < 40 ? b.hx : 0, bd < 40 ? b.hz : 0); snowU.uRoofR.value.set(b.c, b.s, b.y); }
  setWeather(id, now) { this.weather = id; if (now) this.w = { ...WEATHER[id] }; }
  get id() { return this.weather; }
  get temp() { const h = this.time; return Math.round(-24 - 6 * Math.cos((h - 14) / 24 * 6.283) * -1 - 8 * (1 - this.w.cloud) - this.w.cold); }
  get night() { if (this.summer) return this.sumNight; const h = this.time; return h < 8 || h > 16.5 ? 1 : h < 10 ? 1 - (h - 8) / 2 : h > 14.5 ? (h - 14.5) / 2 : 0; }
  get view() { return this.summer ? 135 : Math.max(60, this.w.far * this.farK) * (this.hor || 1); }
  update(dt, cam) {
    if (this.summer) return this.summerUpdate(dt);
    this.t += dt; const T = WEATHER[this.weather], w = this.w; for (const k of ['near', 'far', 'snow', 'wind', 'cloud', 'aur', 'cold', 'grey']) w[k] = damp(w[k], T[k], .22, dt);
    this.gust = w.wind * (.65 + .7 * noise2(this.t * .35, 3, 9)); const ang = .5 + noise2(this.t * .03, 7, 2) * 1.6; this.wx = Math.cos(ang); this.wz = Math.sin(ang);
    const h = this.time % 24; let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] <= h) i++; const a = KEYS[i], b = KEYS[i + 1], t = clamp((h - a[0]) / (b[0] - a[0]), 0, 1), mx = k => [0, 1, 2].map(q => lerp(a[k][q], b[k][q], t));
    let top = mx(1), mid = mx(2), hc = mx(3), hw = mx(4), as = mx(5), ag = mx(6), dc = mx(7);
    // солнце после финала: короткий золотой полдень
    const sunUp = this.sun ? smooth(10.4, 11.6, h) * (1 - smooth(13.2, 14.4, h)) : 0; this.sunUp = sunUp;
    if (sunUp > 0) { const m = (p, q, k) => p.map((v, j) => lerp(v, q[j], k)); hw = m(hw, [.93, .80, .60], sunUp * .8); mid = m(mid, [.60, .62, .66], sunUp * .5); dc = [dc[0] + sunUp * .48, dc[1] + sunUp * .36, dc[2] + sunUp * .22]; as = m(as, [.72, .71, .74], sunUp * .5); }
    const g = w.grey, lum = c => c[0] * .3 + c[1] * .55 + c[2] * .15, gr = (c, k) => { const l = lum(c); return [lerp(c[0], l * 1.01 + .016, k), lerp(c[1], l + .016, k), lerp(c[2], l * 1.0 + .019, k)]; };
    hc = gr(hc, g); hw = gr(hw, g * 1.3 > 1 ? 1 : g * 1.3); mid = gr(mid, g); top = gr(top, g * .8); dc = dc.map(v => v * (1 - g * .8));
    const S = U; S.uFogA.value.set(...hc); S.uFogB.value.set(...hw); const az = (12.4 - h) / 12 * 1.5, sx = Math.sin(clamp(az, -1.6, 1.6)), sz = Math.cos(clamp(az, -1.6, 1.6)); const hk = this.hor || 1; S.uFogP.value.set(Math.min(w.near, w.near * this.farK) * (hk > 1 ? hk * 1.6 : 1), Math.max(60, w.far * this.farK) * hk, sx, sz);
    S.uAmbS.value.set(...as); S.uAmbG.value.set(...ag); S.uDirC.value.set(...dc);
    const day = 1 - this.night; if (day > .3) S.uDir.value.set(sx * .8, .35, sz * .8).normalize(); else S.uDir.value.set(-.45, .72, -.5).normalize();
    this.hue = damp(this.hue, this.hueT, .5, dt);
    const au = this.aurora * w.aur * smooth(.35, 1, this.night) * (.75 + .5 * noise2(this.t * .05, 1, 4)) + this.auroraBoost; this.auNow = au;
    skyU.uTop.value.set(...top); skyU.uMid.value.set(...mid); skyU.uStar.value = this.night * .6; skyU.uAurora.value = au; skyU.uAurHue.value = this.hue; skyU.uCloud.value = w.cloud * .95; skyU.uMoon.value.set(-.45, .42 + .1 * Math.sin(h / 24 * 6.28), -.62, this.night * (1 - w.cloud * .8)); skyU.uSun.value.set(sx, -.03 + sunUp * .10, sz, sunUp * (1 - w.cloud * .7));
    S.uAur.value.set(.08 * au, .15 * au, .14 * au); S.uAmbS.value.x += .02 * au; S.uAmbS.value.y += .045 * au; S.uAmbS.value.z += .04 * au;
    S.uWind.value = .06 + this.gust * .55; S.uTime.value = this.t % 3600;
    const o = snowU.uOff.value, sp = 1.4 + this.gust * 13; o.x += this.wx * sp * dt; o.z += this.wz * sp * dt; o.y -= (1.5 + this.gust * 2.6) * dt; snowU.uAmt.value = w.snow; snowU.uBox.value = 34; this.under(U.uCam.value);
    // окна: вечером горят, глубокой ночью почти все гаснут
    U.uLit.value = h < 5.5 ? .16 : h < 8 ? .16 + (h - 5.5) / 2.5 * .6 : h < 10 ? .76 : h < 15 ? .52 : h < 21.5 ? .86 : .86 - (h - 21.5) / 2.5 * .7; U.uLit.value *= .72; if (this.lit !== null) U.uLit.value = this.lit;
  }
  // вечер 21 июня, который не кончается; sumNight 0…1 — как он всё-таки становится ночью
  summerUpdate(dt) {
    this.t += dt; const n = smooth(0, 1, this.sumNight), S = U, m3 = (a, b) => a.map((v, i) => lerp(v, b[i], n)); this.sunUp = 0; this.gust = lerp(.05, .14, n) * (.7 + .6 * noise2(this.t * .3, 3, 9)); this.wx = .8; this.wz = .5; this.hue = damp(this.hue, this.hueT, .5, dt);
    const pulse = 1 + .015 * Math.sin(this.t * .4); S.uFogA.value.set(...m3([.60, .545, .475], [.10, .11, .13])); S.uFogB.value.set(...m3([.80 * pulse, .68, .50], [.12, .125, .145])); const sx = .10, sz = -.995; S.uFogP.value.set(lerp(34, 26, n), lerp(132, 138, n), sx, sz);
    S.uAmbS.value.set(...m3([.62, .575, .53], [.24, .255, .29])); S.uAmbG.value.set(...m3([.42, .375, .32], [.145, .15, .17])); S.uDirC.value.set(...m3([.46, .345, .21], [.08, .09, .115])); S.uDir.value.set(sx, .42, sz * .9).normalize();
    const au = n * .5; this.auNow = au; skyU.uTop.value.set(...m3([.40, .385, .375], [.035, .038, .046])); skyU.uMid.value.set(...m3([.60, .54, .475], [.07, .075, .09])); skyU.uStar.value = n * .6; skyU.uAurora.value = au; skyU.uAurHue.value = this.hue; skyU.uCloud.value = lerp(.22, .1, n); skyU.uMoon.value.set(-.45, .46, -.62, n * .8); skyU.uSun.value.set(sx, .055 - n * .16, sz, 1 - n);
    S.uAur.value.set(.08 * au, .15 * au, .14 * au); S.uWind.value = .05 + this.gust * .4; S.uTime.value = this.t % 3600; const o = snowU.uOff.value; o.x += .5 * dt; o.y -= 1.1 * dt; snowU.uAmt.value = clamp(n * 1.4 - .35, 0, .62); snowU.uBox.value = 30; S.uLit.value = this.lit !== null ? this.lit : lerp(.62, 1, n);
  }
  // освещение в помещении
  interior(o) {
    const S = U; S.uFogA.value.set(...(o.fog || [.02, .02, .03])); S.uFogB.value.set(...(o.fog || [.02, .02, .03])); S.uFogP.value.set(o.near || 12, o.far || 40, 0, 1); S.uAmbS.value.set(...o.amb); S.uAmbG.value.set(...(o.ambG || o.amb.map(v => v * .7))); S.uDirC.value.set(0, 0, 0); S.uAur.value.set(0, 0, 0); S.uLit.value = 1; S.uWind.value = 0;
  }
}
