// Посёлок две тысячи семнадцатого: силикатный кирпич, пластиковые окна, тарелки, ларьки, машины под снегом.
import { WARM, COOL, SODIUM } from './site.js';
import { hash2 } from '../util.js';
import * as B from './buildings.js';
const PI = Math.PI, PV = ['win_pvc', 'win_pvc_b', 'win_pvc_c'];
const rnd = (S, k) => { const p = S.wp(0, 0, 0); return hash2(p[0] * 3 | 0, p[2] * 3 | 0, k); };
const quiet = (S, k, fn) => { const q = S.dead; S.dead = k; fn(); S.dead = q; };

/* ---------- что навешано на стены ---------- */
export function cond(S, x, y, z) { const g = S.g; g.box(x, y, z + .16, .82, .56, .3, { t: 'metal', c: 0xc9ccce, f: { front: { t: 'cond', fit: true }, top: 'roof_snow' } }); for (const s of [-.3, .3]) g.box(x + s, y - .06, z + .14, .04, .06, .32, { t: 'metal_dark' }); g.beam([x + .36, y + .1, z + .03], [x + .36, y - .9, z + .03], .03, .03, { t: 'metal', c: 0xb0b3b5 }); }
export function dish(S, x, y, z, a = .4, r = .34) { const g = S.g; g.beam([x, y - .1, z], [x, y, z + .28], .04, .04, { t: 'metal_dark' }); g.save().move(x, y, z + .3).rotY(a).rotX(PI / 2 - .35); g.cyl(0, 0, 0, .06, r, .08, 9, { t: 'white', c: 0xc6c9cb, cap: 'white' }); g.restore(); g.save().move(x, y, z + .3).rotY(a); g.beam([0, -r * .7, .04], [0, .02, .36], .02, .02, { t: 'metal_dark' }); g.box(0, 0, .36, .07, .07, .07, { t: 'metal_dark' }); g.restore(); }
// газовая труба по фасаду
function gas(S, w, y, z) { const g = S.g, c = 0x8d8a74, o = { t: 'metal', c }; g.beam([-w / 2, y, z + .07], [w / 2, y, z + .07], .06, .06, o); for (const x of [-w / 2 + .15, w / 2 - .15]) g.beam([x, .2, z + .07], [x, y, z + .07], .06, .06, o); g.box(w / 2 - .42, 1.05, z + .1, .34, .46, .2, { t: 'metal', c: 0xa3a5a6 }); }

/* ---------- частный дом после ремонта ---------- */
export function house17(S, o = {}) {
  const w = o.w || 6.4, d = o.d || 7.2, h = o.h || 2.7, rh = o.rh || 1.9, g = S.g, sd = o.side || 1, r = rnd(S, 21), live = o.id || o.live;
  const T = r < .4 ? ['silicate', 0xffffff] : r < .7 ? ['siding', [0x9da2a5, 0x8a8f92, 0xb3b2ac][r * 40 % 3 | 0]] : ['brick_white', 0xc2c3c3], rc = [0x5d6266, 0x6e6a68, 0x4c5358][r * 77 % 3 | 0], pw = PV[r * 91 % 3 | 0], W = { t: T[0], c: T[1], s: 1.7 };
  g.box(0, -.7, 0, w + .16, 1.05, d + .16, { t: 'concrete', c: 0x8d9094, skip: 'ny' }); g.box(0, .35, 0, w, h, d, { ...W, ao: .7, skip: 'py,ny' }); if (T[0] === 'siding') for (const x of [-1, 1]) for (const z of [-1, 1]) g.box(x * w / 2, .35, z * d / 2, .16, h, .16, { t: 'white', c: 0xc9cccd });
  g.at(0, .35 + h, 0, PI / 2, g => g.gable(0, 0, 0, d, w, rh, { t: 'roof_metal', c: rc, gable: 'siding', gc: 0x8d9295, over: .5, snow: .24, trim: 0xb9bcbd })); g.beam([-w / 2 - .5, .3 + h, d / 2 + .5], [-w / 2 - .5, .3 + h, -d / 2 - .5], .1, .1, { t: 'metal', c: 0x7b8084 }); g.beam([-w / 2 - .06, .2, d / 2 - .1], [-w / 2 - .06, .3 + h, d / 2 - .1], .08, .08, { t: 'metal', c: 0x7b8084 });
  quiet(S, live ? .25 : o.shut ? 1 : .8, () => {
    if (o.shut) for (const [x, y] of [[-w * .26, 1.0], [w * .22, 1.0]]) { g.wall(x, y, d / 2 + .04, 1.5, 1.45, { t: 'corrug', c: 0x9a9fa2, fit: true, uw: .7 }); g.box(x, y + 1.42, d / 2 + .08, 1.6, .18, .16, { t: 'metal', c: 0xa9adaf }); }
    else { S.win(pw, -w * .26, 1.0, d / 2 + .03, 1.6, 1.45, live ? { g: .15 } : {}); S.win(pw, w * .22, 1.0, d / 2 + .03, 1.5, 1.45); } S.win('win_pvc_b', 0, .35 + h + rh * .16, d / 2 + .03, .8, .8);
    S.at(-sd * (w / 2 + .03), 0, -sd * PI / 2, S => { S.win(pw, -1.6, 1.0, 0, 1.4, 1.45); S.win(pw, 1.5, 1.0, 0, 1.4, 1.45); }); S.at(0, -d / 2 - .03, PI, S => S.win(pw, .6, 1.0, 0, 1.4, 1.45));
  });
  if (r > .25) cond(S, -w * .02, 2.35, d / 2); dish(S, w * .42, 2.55, d / 2, r - .3); if (r < .75) gas(S, w, .35 + h - .12, d / 2); g.box(-w * .44, 1.5, d / 2 + .08, .3, .42, .16, { t: 'metal', c: 0x9da1a4 });
  // труба: сэндвич из нержавейки у жилых, кирпичная у остальных
  if (live) { g.cyl(w * .16, .35 + h + rh * .3, -d * .12, .14, .14, rh * .75 + .7, 8, { t: 'metal', c: 0xbfc3c6 }); g.cyl(w * .16, .35 + h + rh * 1.05 + .7, -d * .12, .22, .05, .16, 8, { t: 'metal', c: 0xa9adb0 }); S.smoke(w * .16, .35 + h + rh * 1.05 + 1.0, -d * .12, 1); S.lamp(-w * .1, 1.4, d / 2 + 1.1, { r: 6, c: [.62, .40, .18], halo: 0, kind: 'on' }); } else { g.box(w * .16, .35 + h + rh * .3, -d * .12, .5, rh * .7 + .4, .5, { t: 'silicate' }); g.box(w * .16, .35 + h + rh + .4, -d * .12, .56, .07, .56, { t: 'roof_snow' }); }
  S.col(0, 0, w + .2, d + .2, -1, 6);
  if (o.id) B.porch(S, o.id, sd * (w / 2 + .85), d / 2 - .5, { wall: 'siding', c: 0xa9adaf, door: o.door17 || 'door_new', num: o.num, roof: 'roof_metal', rc, snow: .16, data: o.data, inner: o.inner });
}

/* ---------- панельный и кирпичный дом ---------- */
export function block(S, o = {}) {
  const n = o.n || 8, fl = o.fl || 5, U = 3.2, H = 2.8, w = n * U, d = 9.4, h = fl * H + .8, g = S.g, q = rnd(S, 5), sil = o.wall === 'silicate', tint = o.c || [0xc6c7c5, 0xb5b8b9, 0xcfcdc6][q * 30 % 3 | 0];
  g.box(0, -1.6, 0, w + .1, 2.4, d + .1, { t: 'concrete', c: 0x8b8e91, skip: 'ny' }); g.box(0, .8, 0, w, h - .8, d, { t: sil ? 'silicate' : 'panel', c: tint, s: sil ? 2 : 3.2, ao: .74, skip: 'py,ny' });
  g.box(0, h, 0, w + .3, .4, d + .3, { t: 'concrete', c: 0xb4b7b9, f: { top: 'roof_snow' } }); g.box(0, h + .4, 0, w - .4, .12, d - .4, { t: 'roof_snow' });
  // межпанельные швы, промазанные заново
  if (!sil) for (let i = 1; i < n; i++) if (hash2(i, q * 99 | 0, 6) > .55) g.box((i - n / 2) * U, .8, d / 2 + .005, .14, h - .9, .02, { t: 'metal_dark', c: 0x6d7072 });
  const ent = i => i % 4 === 1;
  quiet(S, .84, () => { for (let f = 0; f < fl; f++) for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * U, y = 1.15 + f * H, r = hash2(i + (q * 50 | 0), f, 3), e = ent(i), pw = r > .3 ? PV[r * 71 % 3 | 0] : r > .15 ? 'win_panel' : 'win_panel_b', bal = !e && i % 4 !== 3 && f > 0;
    if (e) { if (f) S.win('win_barrack', x, y - 1.1, d / 2 + .02, 1.1, 1.1); } else if (!bal || r < .42) S.win(pw, x, y, d / 2 + .02, 1.7, 1.5);
    S.at(0, -d / 2 - .02, PI, S => S.win(hash2(i, f, 8) > .35 ? PV[(i + f) % 3] : 'win_panel', x, y, 0, 1.6, 1.5));
    if (bal) { const Y = y - .45, Z = d / 2; g.box(x, Y - .1, Z + .5, 2.6, .12, 1.05, { t: 'concrete', c: 0xa5a8aa });
      if (r < .42) { const c = [0x7b8287, 0x8d8a84, 0x6b6f72, 0x9a9b98][(i + f * 3) % 4]; g.box(x, Y, Z + .98, 2.5, .9, .05, { t: 'corrug', c }); for (const s of [-1, 1]) g.box(x + s * 1.22, Y, Z + .5, .05, .9, 1, { t: 'corrug', c }); g.box(x, Y + .88, Z + .98, 2.55, .06, .1, { t: 'roof_snow' }); if (r > .3) S.d.quad([x - .9, y - .1, Z + .8], [x + .3, y - .1, Z + .8], [x + .3, y + .55, Z + .8], [x - .9, y + .55, Z + .8], { t: 'cloth', c: [0x7d7a76, 0x6f767c, 0xa8a59c][(i + f) % 3], sway: 40 }); }
      else { const t = r > .62 ? 'balk_pvc' : 'balk_wood', gl = hash2(i, f, 44) > .9 ? .7 : .04, bh = H - .42; g.box(x, Y, Z + .5, 2.5, bh, 1, { t, fit: true, g: gl, skip: 'nz,ny', f: { top: { t: 'roof_snow', g: 0 }, side: { t, fit: true, uw: .5, g: gl }, front: { t, fit: true, g: gl } } }); g.box(x, Y + bh, Z + .55, 2.66, .07, 1.2, { t: 'corrug', c: 0x8d9295, f: { top: 'roof_snow' } }); }
      if (hash2(i, f, 51) > .8) dish(S, x + 1.05, Y + 1.0, Z + 1.0, hash2(i, f, 52) - .5, .3); }
    else if (!e && f && hash2(i, f, 53) > .55) cond(S, x + 1.25, y + .2, d / 2);
  } });
  for (let i = 0; i < n; i++) if (!ent(i)) g.wall((i - (n - 1) / 2) * U, .1, d / 2 + .06, .5, .3, { t: 'metal_dark' });
  for (let k = 0; k < Math.max(1, Math.floor(n / 4)); k++) {
    const x = ((k * 4 + 1) - (n - 1) / 2) * U, id = o.ids && o.ids[k];
    if (id) B.porch(S, id, x, d / 2 + 1.7, { wall: 'panel', c: tint, door: 'door_dom', num: k + 1, inner: 'wall_paint', roof: 'corrug', y: .2, w: 2 });
    else { g.box(x, 0, d / 2 + .1, 1.5, 2.6, .24, { t: 'concrete', c: 0x9ea1a3 }); g.wall(x, .2, d / 2 + .235, 1.06, 2.05, { t: 'door_dom', fit: true }); g.box(x, -.4, d / 2 + .8, 2.6, .6, 1.4, { t: 'concrete', c: 0xa8abad, f: { top: 'roof_snow' } }); g.box(x, 2.7, d / 2 + .9, 3, .16, 1.9, { t: 'concrete', c: 0xa8abad, f: { top: 'roof_snow' } }); for (const s of [-1.3, 1.3]) g.box(x + s, .1, d / 2 + 1.7, .08, 2.6, .08, { t: 'metal_dark' }); g.box(x, 2.5, d / 2 + .34, .3, .12, .14, { t: 'glow_white', g: .95 }); S.lamp(x, 2.35, d / 2 + 1.0, { r: 6.5, c: COOL, halo: .4, kind: 'porch', flick: hash2(k, q * 60 | 0, 9) > .6 ? .5 : 0 }); }
    g.wall(x - 1.5, 1.1, d / 2 + .05, .9, .9, { t: 'notice', fit: true }); S.at(x + 2.3, d / 2 + 2.7, 0, S => B.bench(S)); S.at(x + 3.5, d / 2 + 2.7, 0, S => { S.g.cyl(0, 0, 0, .16, .2, .5, 7, { t: 'concrete' }); S.cyl(0, 0, .2); });
  }
  if (fl > 6) { g.box(0, h + .4, -1, 4.4, 2.3, 4, { t: 'silicate', c: tint, f: { top: 'roof_snow' } }); g.box(0, h + 2.7, -1, 4.6, .14, 4.2, { t: 'roof_snow' }); }
  for (const [x, z] of [[-w * .3, 0], [w * .32, 1]]) { g.beam([x, h + .5, z], [x, h + 3.2, z], .06, .06, { t: 'metal' }); for (const y of [2.2, 2.7, 3.1]) g.box(x, h + y, z, 1.1 - (y - 2) * .4, .04, .04, { t: 'metal' }); }
  S.col(0, 0, w + .3, d + .3, -1, h); S.lamp(-w * .3, 1.6, d / 2 + 1.6, { r: 7, c: [.55, .38, .2], halo: 0, kind: 'win' });
}

/* ---------- двор ---------- */
// припаркованная машина десятых годов: кузов клином, снег на крыше и капоте
export function car(S, o = {}) {
  const g = S.g, r = rnd(S, 9), c = o.c || [0xaeb2b5, 0x3a3d41, 0x73787c, 0xd2d3d1, 0x57504c, 0x4c5660][r * 60 % 6 | 0], van = o.van, L = van ? 4.6 : 4.1, W = 1.68, P = { t: 'metal', c }, z1 = L / 2, z0 = -L / 2, hy = van ? 1.05 : .88, top = van ? 1.95 : 1.44;
  g.box(0, .28, 0, W, hy - .28, L, { ...P, ao: .7, skip: 'ny' }); g.box(0, .24, 0, W + .04, .16, L + .08, { t: 'metal_dark', c: 0x55585b });
  const a = van ? 1.7 : .75, b = van ? 1.15 : .1, e = van ? -2.2 : -1.15, f = van ? -2.25 : -1.85, hw = W / 2, tw = hw - .14, G = { t: 'glass', c: 0x565f68 };
  const q = (p1, p2, p3, p4, m) => g.quad(p1, p2, p3, p4, { ...m, s: 1.6 }); q([-hw + .05, hy, a], [hw - .05, hy, a], [tw, top, b], [-tw, top, b], G); q([hw - .05, hy, f], [-hw + .05, hy, f], [-tw, top, e], [tw, top, e], G); q([hw - .02, hy, a], [hw - .02, hy, f], [tw, top, e], [tw, top, b], G); q([-hw + .02, hy, f], [-hw + .02, hy, a], [-tw, top, b], [-tw, top, e], G); g.quad([-tw, top, b], [tw, top, b], [tw, top, e], [-tw, top, e], P);
  for (const s of [-1, 1]) { const m = (a + f) / 2 - .1; g.beam([s * (hw - .03), hy, m], [s * (tw + .02), top, m + .02], .05, .09, P); g.beam([s * (hw - .04), hy, a - .03], [s * tw, top, b], .05, .06, P); g.beam([s * (hw - .04), hy, f + .04], [s * tw, top, e], .05, .08, P); g.box(s * (hw + .1), hy - .02, a - .15, .16, .13, .1, P); g.box(s * (W / 2 - .24), .58, z1 + .01, .36, .17, .05, { t: 'white', c: 0xc9d0d5 }); g.box(s * (W / 2 - .2), .6, z0 - .01, .28, .2, .05, { t: 'rust', c: 0x9a4038 }); for (const z of [L * .31, -L * .31]) { g.save().move(s * (hw - .08), .3, z).rotZ(PI / 2); g.cyl(0, -.1, 0, .31, .31, .2, 9, { t: 'tire', cap: 'wheel_a', cap0: 'wheel_a' }); g.restore(); } }
  g.wall(0, .42, z1 + .012, .7, .3, { t: 'car_grill', fit: true }); g.wall(0, .32, z1 + .05, .46, .11, { t: 'plate', fit: true }); g.at(0, 0, 0, PI, g => g.wall(0, .5, -z0 + .02, .46, .11, { t: 'plate', fit: true }));
  // снег: шапка на крыше, капоте и багажнике; у давно стоящих — сугроб по колёса
  g.box(0, top, (b + e) / 2, tw * 2 - .08, .14, b - e - .06, { t: 'roof_snow' }); if (!van) { g.box(0, hy, (a + z1) / 2 + .1, W - .2, .09, z1 - a - .14, { t: 'roof_snow' }); if (f > z0 + .1) g.box(0, hy, (f + z0) / 2, W - .2, .08, f - z0 - .06, { t: 'roof_snow' }); }
  if (r > .55) for (const z of [-1.1, 1]) g.ball(z > 0 ? .5 : -.5, -.15, z * 1.5, 1.15, .52, 1.1, { t: 'roof_snow' }, 8, 4, .5); S.col(0, 0, W + .1, L + .1, -1, top);
}
export function shell(S, c = 0x7d8184) { const g = S.g; g.box(0, -.2, 0, 3, 2.2, 5.4, { t: 'corrug', c, ao: .7, f: { front: { t: 'door_garage', fit: true, c: 0xa9acae } } }); g.at(0, 2, 0, PI / 2, g => g.gable(0, 0, 0, 5.4, 3, .45, { t: 'rust', gable: 'corrug', gc: c, over: .08, snow: .16 })); S.col(0, 0, 3.1, 5.5, -1, 2.6); }
export function dumpster(S) { const g = S.g; for (const x of [-.9, .7]) { g.box(x, .12, 0, 1.3, 1.05, .95, { t: 'rust', c: x < 0 ? 0x6b7a72 : 0x7b7f82, ao: .7 }); g.box(x, 1.17, 0, 1.36, .06, 1, { t: 'metal_dark', f: { top: 'roof_snow' } }); } g.box(-.1, -.1, -.75, 3.6, 1.6, .06, { t: 'corrug', c: 0x7f8487 }); for (const s of [-1, 1]) g.box(-.1 + s * 1.8, -.1, 0, .06, 1.6, 1.5, { t: 'corrug', c: 0x7f8487 }); g.box(1.5, 0, .5, .4, .34, .36, { t: 'sack', c: 0x4a4c4e }); S.col(-.1, -.2, 3.7, 1.8, -1, 1.6); }
// теплотрасса: две трубы в рваной изоляции, над проездом поднимается аркой
export function heatpipe(S, pts, up = -1) { const g = S.g, o = { t: 'metal', c: 0xa4a7a8 }; pts.forEach(([x, z], i) => { if (i) { const [ax, az] = pts[i - 1], L = Math.hypot(x - ax, z - az), n = Math.max(1, Math.round(L / 4)); for (let k = 0; k <= n; k++) { const X = ax + (x - ax) * k / n, Z = az + (z - az) * k / n, y = S.gy(X, Z); g.box(X, y - .3, Z, .24, .3 + (i === up ? 4.2 : .75), .24, { t: 'concrete' }); } const ya = Math.max(S.gy(ax, az), S.gy(x, z)) + (i === up ? 4.2 : .75), dx = (x - ax) / L, dz = (z - az) / L; for (const s of [-.26, .26]) { g.beam([ax - dz * s, ya, az + dx * s], [x - dz * s, ya, z + dx * s], .34, .34, o); g.beam([ax - dz * s, ya + .2, az + dx * s], [x - dz * s, ya + .2, z + dx * s], .24, .06, { t: 'roof_snow' }); } if (i !== up) S.col((ax + x) / 2, (az + z) / 2, L, .9, -1, 1.2, -Math.atan2(z - az, x - ax)); } }); }
export function yardPlay(S) { S.at(-3.4, 0, .2, S => B.swing(S)); S.at(2.6, .6, 2.6, S => B.slide(S)); S.at(6.4, -.4, 0, S => { const g = S.g; for (let i = 0; i < 5; i++) for (const y of [.5, 1, 1.5, 2]) if (y === 2 || i % 2 === 0) g.beam([-1.2 + i * .6, y - .5, 0], [-1.2 + i * .6, y, 0], .05, .05, { t: 'metal', c: 0x7f868b }); for (const y of [.5, 1.2, 2]) g.beam([-1.2, y, 0], [1.2, y, 0], .05, .05, { t: 'metal', c: 0x8f867b }); S.col(0, 0, 2.5, .2, -1, 2); }); }

/* ---------- ларёк-павильон, в который можно зайти ---------- */
export const PAV = { w: 7.2, d: 5.6, h: 3.0 };
export function pavilion(S, id, sign, o = {}) {
  const { w, d, h } = PAV, g = S.g, c = o.c || 0xb4b8ba, m = { t: 'siding', c, s: 2 }; g.box(0, -.7, 0, w + .3, .95, d + .3, { t: 'concrete', skip: 'ny' }); g.box(0, .25, 0, w, h, d, { ...m, ao: .75, skip: 'py,ny,pz' }); S.front(0, .25, d / 2, w, h, 1.5, .25, 1.11, 2.12, { ...m, ao: .75 }); S.niche(1.5, .25, d / 2, 1.7, 2.3, 1.7, { wall: 'wall_paint', floor: 'floor_tile', view: 'view_shop' });
  g.box(0, .25 + h, 0, w + .4, .5, d + .4, { t: 'metal', c: 0x54585b, f: { top: 'roof_snow' } }); g.box(0, .75 + h, 0, w + .2, .16, d + .2, { t: 'roof_snow' }); S.sign('sign_' + sign, -.4, .25 + h - .36, d / 2 + .27, 5.2, .92);
  for (const x of [-2.4, -.55]) S.win('vitrina', x, .75, d / 2 + .03, 1.7, 1.85, { g: .55 }); g.wall(2.85, .85, d / 2 + .04, .95, 1.3, { t: 'ad_wall', fit: true }); S.at(-w / 2 - .02, .3, -PI / 2, S => { S.win('vitrina', 0, .85, .02, 1.7, 1.7, { g: .4 }); cond(S, 1.7, 1.9, 0); }); g.wall(-3.42, 1.2, d / 2 + .04, .28, .5, { t: 'paper', fit: true });
  S.door(id, 1.5, .25, d / 2 + .05, { t: 'door_white', w: 1.15, h: 2.15, data: { enter: id, light: S.wp(1.5, 2.0, d / 2 - .7) } }); S.spot('door_' + id, 1.5, d / 2 + 2, PI); g.box(1.5, -.3, d / 2 + .6, 2.4, .55, 1.2, { t: 'concrete', skip: 'ny', f: { top: 'grate' } }); S.col(1.5, d / 2 + .6, 2.4, 1.2, -1, .25, 0, { step: true, floor: true }); g.box(1.5, 2.72, d / 2 + .5, 1.7, .08, 1, { t: 'metal', c: 0x64686b, f: { top: 'roof_snow' } });
  S.lamp(1.5, 2.5, d / 2 + .9, { r: 8, c: [.72, .66, .54], halo: .3, kind: 'porch' }); S.lamp(-1.5, 1.5, d / 2 + 1.5, { r: 7.5, c: [.80, .70, .52], halo: 0, kind: 'win' }); S.lamp(-.4, 3.0, d / 2 + 1.0, { r: 6, c: [.5, .46, .4], halo: 0, kind: 'lamp', flick: o.flick || 0 }); S.col(0, 0, w + .2, d + .2, -1, 4); S.at(-3.1, d / 2 + .9, 0, S => { S.g.cyl(0, 0, 0, .15, .19, .55, 7, { t: 'metal_dark' }); S.cyl(0, 0, .2); });
}

/* ---------- костёр ---------- */
export function bonfire(S, o = {}) {
  const g = S.g; for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; g.ball(Math.cos(a) * .62, .04, Math.sin(a) * .62, .17, .13, .15, { t: 'rock' }, 6, 3); } g.floor(0, .035, 0, 1.0, 1.0, { t: 'metal_dark', c: 0x2a2523 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; g.beam([Math.cos(a) * .46, .05, Math.sin(a) * .46], [-Math.cos(a) * .08, .5, -Math.sin(a) * .08], .1, .1, { t: 'bark', c: 0x6a5a50 }); } g.ball(0, .06, 0, .3, .12, .3, { t: 'fire', g: 1 }, 7, 3);
  for (const [x, z, a] of [[1.7, .3, PI / 2 + .1], [-1.2, 1.4, -.6]]) if (!o.bare) S.at(x, z, a, S => { const g = S.g; g.save().move(-.75, .22, 0).rotZ(-PI / 2); g.cyl(0, 0, 0, .2, .2, 1.5, 7, { t: 'bark', cap: 'log_end', cap0: 'log_end' }); g.restore(); g.box(0, .38, 0, 1.2, .05, .22, { t: 'roof_snow' }); S.col(0, 0, 1.5, .4, -1, .42); });
  if (!o.bare) S.at(-1.7, -.9, .8, S => { const g = S.g; for (let i = 0; i < 6; i++) { g.save().move((i % 3) * .2 - .2 + (i > 2 ? .1 : 0), .1 + (i > 2 ? .17 : 0), 0).rotX(PI / 2); g.cyl(0, -.35, 0, .09, .09, .7, 6, { t: 'bark', cap: 'log_end', cap0: 'log_end' }); g.restore(); } S.cyl(0, 0, .4, -1, .5, { soft: true }); });
  const l = S.lamp(0, .95, 0, { r: 12.5, c: [1.75, .84, .30], halo: 1.7, kind: 'fire', flick: .3 }); l.big = 1; l.heat = 1; S.cyl(0, 0, .55, -1, 1.2); S.smoke(0, 1.5, 0, .7); S.W.fires.push(l); S.yard(0, 0, 3.4); return l;
}
