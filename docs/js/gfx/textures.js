// Все текстуры мира. Рисуются кодом при загрузке и складываются в один массив слоёв.
import * as THREE from '../../vendor/three.module.min.js';
import { Px, C, GLOW, mixc, mulc, bayer, mute } from './px.js';
export { mute };
import { CATS, catFur, catFace } from './cats.js';
import { hash2, noise2, rng, clamp, sat } from '../util.js';
import { textWidth } from '../font.js';

export const SIZE = 128;
const defs = [];            // [имя, функция]
const index = new Map();
const T = (name, fn) => { index.set(name, defs.length); defs.push([name, fn]); };
export const tex = name => { const i = index.get(name); if (i === undefined) throw new Error('нет текстуры: ' + name); return i; };
export const hasTex = name => index.has(name);

// приводит среднюю яркость к общей, чтобы стыки снежных слоёв не бросались в глаза
const level = (p, target) => { let s = [0, 0, 0], n = p.w * p.h; for (let i = 0; i < n * 4; i += 4) { s[0] += p.d[i]; s[1] += p.d[i + 1]; s[2] += p.d[i + 2]; } const k = target.map((t, i) => t - s[i] / n); for (let i = 0; i < n * 4; i += 4) for (let q = 0; q < 3; q++) p.d[i + q] += k[q]; return p; };
const SNOWMEAN = [219, 229, 242];
/* ---------- земля (первые слои — снег: шейдер добавляет искры) ---------- */
const snowBase = (p, a, b, c, seed) => p.fill(a).blotch(b, .42, 16, seed).blotch(c, .22, 8, seed + 3).speck(C.snow1, .02, seed + 5);
T('snow', p => level(snowBase(p, 0xdde7f4, 0xd3dfef, 0xe7eef8, 11), SNOWMEAN));
T('snow_wind', p => { snowBase(p, 0xdbe5f3, 0xd0dcee, 0xe5edf8, 21); for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x++) { const o = Math.round(Math.sin(x / 64 * Math.PI * 4 + y) * 2); if (hash2(x >> 2, y, 5) > .3) { p.set(x, y + o, 0xf1f6fd); p.set(x, y + o + 1, 0xc3d1e6); } } level(p, SNOWMEAN); });
T('yard', p => { p.fill(0xc6d1e2).blotch(0xb7c4d9, .5, 8, 31).blotch(0xd3deec, .3, 8, 35); const r = rng(4); for (let i = 0; i < 34; i++) { const x = r.int(0, 63), y = r.int(0, 63); p.set(x, y, 0xa3b2cb); p.set(x + 1, y, 0xa3b2cb); p.set(x, y + 1, 0xa9b7cf); p.set(x + 1, y + 1, 0xdfe8f3); } p.speck(0x98a3b5, .012, 9); level(p, [208, 219, 234]); });
T('snow_dirty', p => p.fill(0xbcc7d8).blotch(0xaab6ca, .5, 8, 41).blotch(0x98a0ae, .18, 6, 44).speck(0x7b8190, .02, 6).speck(0xdbe4f0, .05, 8));
export const SNOW_LAYERS = 4;

T('road_tract', p => { // 128×64: четыре накатанные колеи
  p.fill(0xb4c0d3).blotch(0xa6b3c9, .5, 12, 51).blotch(0xc6d1e1, .28, 10, 52);
  for (const cx of [22, 46, 82, 106]) for (let y = 0; y < 128; y++) { const o = Math.round(Math.sin(y / 128 * Math.PI * 2 + cx) * 1.2); for (let i = -6; i <= 6; i++) { const d = Math.abs(i) / 6; if (d + bayer(cx + i, y) * .5 < 1.05) p.put(cx + i + o, y, d < .75 ? ((y + (i & 1) * 2) % 4 < 2 ? 0x7f8ba3 : 0x8c98b0) : 0x9ba8bf); } }
  for (let y = 0; y < 128; y++) { if (hash2(1, y >> 3, 9) > .4) { p.put(63, y, 0xd9e2ee); p.put(64, y, 0xe4ebf5); p.put(65, y, 0xcdd8e7); } for (let k = 0; k < 6; k++) { if (hash2(k, y, 3) < .8 - k * .13) { p.put(k, y, 0xdfe8f3); p.put(127 - k, y, 0xdfe8f3); } } }
  p.speck(0x6e7687, .008, 71).speck(0xe4ebf5, .015, 77);
}, 128);
T('road_small', p => { // две колеи
  p.fill(0xbcc8da).blotch(0xaebbd0, .5, 12, 61).blotch(0xd0daea, .3, 10, 62);
  for (const cx of [40, 88]) for (let y = 0; y < 128; y++) { const o = Math.round(Math.sin(y / 128 * Math.PI * 4 + cx) * 1.6); for (let i = -8; i <= 8; i++) { const d = Math.abs(i) / 8; if (d + bayer(cx + i, y) * .5 < 1.05) p.put(cx + i + o, y, d < .7 ? ((y + (i & 1) * 2) % 4 < 2 ? 0x8390a9 : 0x909db5) : 0xa0adc4); } }
  for (let y = 0; y < 128; y++) for (let k = 0; k < 12; k++) if (hash2(k, y, 13) < .95 - k * .08) { p.put(k, y, 0xdfe8f3); p.put(127 - k, y, 0xdfe8f3); }
  p.speck(0x747b8b, .006, 73);
}, 128);
T('road_ice', p => { // зимник по морскому льду
  p.fill(0x7fa0c0).blotch(0x6f91b3, .5, 16, 81).blotch(0x9bb8d3, .3, 10, 83);
  for (const cx of [40, 88]) for (let y = 0; y < 128; y++) for (let i = -9; i <= 9; i++) if (Math.abs(i) / 9 + bayer(cx + i, y) * .5 < 1) p.put(cx + i, y, (y + i) % 5 === 0 ? 0xa9c4dc : 0x5f82a6);
  const r = rng(5); for (let i = 0; i < 9; i++) { let x = r.int(10, 118), y = r.int(0, 127); for (let k = 0; k < 22; k++) { p.set(x, y, 0xcfe0ef); x += r.int(-1, 1); y += r.int(0, 1); if (r.chance(.4)) x += r.pick([-1, 1]); } }
  for (let y = 0; y < 128; y++) for (let k = 0; k < 16; k++) if (hash2(k, y, 17) < 1 - k * .06) { p.put(k, y, 0xd9e4f1); p.put(127 - k, y, 0xd9e4f1); }
}, 128);
T('road_trail', p => { // лесная просека
  p.fill(0xd6e0ee).blotch(0xc8d4e6, .45, 12, 91);
  for (const cx of [40, 88]) for (let y = 0; y < 128; y++) { const o = Math.round(Math.sin(y / 128 * Math.PI * 4 + cx) * 2.5); for (let i = -7; i <= 7; i++) { const d = Math.abs(i) / 7; if (d + bayer(cx + i, y) * .6 < 1) p.put(cx + i + o, y, d < .6 ? 0x9caac2 : 0xafbcd1); } }
  p.speck(0x6d6656, .004, 93).speck(0xf0f5fc, .02, 94);
}, 128);
T('ice', p => { p.fill(0x6d90b4).blotch(0x5d80a6, .5, 16, 101).blotch(0x86a8c8, .3, 12, 103).blotch(0xdbe6f2, .16, 16, 105); const r = rng(9); for (let i = 0; i < 7; i++) { let x = r.int(0, 63), y = r.int(0, 63), dx = r.pick([-1, 1]), dy = r.pick([-1, 0, 1]); for (let k = 0; k < 26; k++) { p.set(x, y, 0xc3d8ea); if (r.chance(.3)) p.set(x + 1, y, 0x9dbcd6); if (r.chance(.8)) x += dx; if (r.chance(.5)) y += dy || r.pick([-1, 1]); } } });
T('ice_patch', p => { p.clear(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot(x - 32, y - 32) / 31 + (noise2(x / 9, y / 9, 7) - .5) * .5; if (d + bayer(x, y) * .16 < .92) p.put(x, y, d > .78 ? 0x9db9d3 : noise2(x / 5, y / 7, 3) > .62 ? 0x7d9fc2 : 0x587ba2); } for (let i = 14; i < 44; i++) { p.put(i, 24 + (i >> 3), 0xb9d2e8); if (i < 34) p.put(i + 6, 36 + (i >> 4), 0xa5c2dc); } });
T('water', p => { p.fill(0x14283c).blotch(0x1b3650, .5, 12, 111).blotch(0x0e1c2c, .3, 8, 113); for (let y = 4; y < 64; y += 9) for (let x = 0; x < 64; x++) if (hash2(x >> 3, y, 2) > .6) p.set(x, y + (x >> 4 & 1), 0x3a6080); });
T('rock', p => { p.fill(0x5b6172).blotch(0x4b5061, .5, 12, 121).blotch(0x737a8c, .3, 8, 123); const r = rng(3); for (let i = 0; i < 9; i++) { const x = r.int(0, 63), y = r.int(0, 63), l = r.int(8, 20); for (let k = 0; k < l; k++) { p.set(x + k, y + (k >> 1), 0x363a48); p.set(x + k, y + (k >> 1) - 1, 0x858da0); } } p.blotch(0xcdd9ea, .2, 10, 126); });
T('gravel', p => p.fill(0x6b6c74).blotch(0x5b5c65, .5, 8, 131).speck(0x8a8c95, .15, 132).speck(0x43444c, .1, 133).speck(0xcfd9e8, .1, 134));
T('concrete', p => { p.fill(0x9a9ea6).blotch(0x8c9099, .5, 12, 141).blotch(0xa9adb5, .3, 8, 143).grain(.05, 4); p.rect(0, 0, 64, 1, 0x72767f); p.rect(0, 0, 1, 64, 0x72767f); });

/* ---------- стены ---------- */
const logs = (base, moss) => p => { for (let r = 0; r < 8; r++) for (let x = 0; x < 64; x++) for (let j = 0; j < 8; j++) { const sh = [1.18, 1.12, 1.04, .98, .9, .8, .62, .38][j]; const g = 1 + (hash2(x >> 2, r * 8 + j, 7) - .5) * .16; p.put(x, r * 8 + j, j === 7 && hash2(x >> 1, r, 5) > .62 ? moss : mulc(base, sh * g)); } const r2 = rng(6); for (let i = 0; i < 7; i++) { const x = r2.int(0, 60), y = r2.int(0, 7) * 8 + 3; p.put(x, y, mulc(base, .5)); p.put(x + 1, y, mulc(base, .6)); p.put(x, y + 1, mulc(base, .6)); } };
T('logs', logs(0x9a6c45, 0x6b6f45));
T('logs_grey', logs(0x82807e, 0x5b6048));
T('logs_dark', logs(0x5e4634, 0x474a33));
T('siding', p => { for (let r = 0; r < 8; r++) for (let j = 0; j < 8; j++) for (let x = 0; x < 64; x++) p.put(x, r * 8 + j, mulc(0xe4e2dc, [1.06, 1.02, 1, .99, .97, .94, .86, .58][j] * (1 + (hash2(x >> 3, r * 8 + j, 9) - .5) * .07))); p.speck(0xb5b0a4, .01, 4); });
T('boards', p => { for (let c = 0; c < 8; c++) for (let i = 0; i < 8; i++) for (let y = 0; y < 64; y++) p.put(c * 8 + i, y, mulc(0xdedad0, [.55, .92, 1, 1.05, 1.03, 1, .96, .86][i] * (1 + (hash2(c * 8 + i, y >> 3, 13) - .5) * .12))); for (let c = 0; c < 8; c++) { p.put(c * 8 + 4, 5, 0x77736a); p.put(c * 8 + 4, 58, 0x77736a); } });
T('boards_wood', p => { for (let c = 0; c < 8; c++) { const t = .88 + hash2(c, 1, 3) * .24; for (let i = 0; i < 8; i++) for (let y = 0; y < 64; y++) p.put(c * 8 + i, y, mulc(0x9b7048, t * [.5, .92, 1, 1.06, 1.02, 1, .95, .84][i] * (1 + (hash2(c * 8 + i, y >> 2, 23) - .5) * .16))); } });
T('brick', p => { p.fill(0x8d8a88); for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) { const x = c * 8 - (r & 1) * 4, t = .85 + hash2(c, r, 5) * .3; p.rect(x, r * 4, 7, 3, mulc(0xa8543f, t)); p.rect(x, r * 4, 7, 1, mulc(0xbb6a50, t)); } p.speck(0xc9d3e2, .012, 3); });
T('brick_white', p => { p.fill(0xa9a8a6); for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) { const x = c * 8 - (r & 1) * 4, t = .92 + hash2(c, r, 8) * .14; p.rect(x, r * 4, 7, 3, mulc(0xd6d2c9, t)); } p.speck(0x8f8d88, .02, 3); });
T('panel', p => { p.fill(0xc4c2be).blotch(0xb7b5b2, .5, 16, 151).blotch(0xcfcdc9, .3, 8, 153).grain(.04, 8); p.rect(0, 0, 64, 2, 0x7d7c7b); p.rect(0, 2, 64, 1, 0xdcdad5); p.rect(0, 0, 2, 64, 0x86857f); p.rect(2, 0, 1, 64, 0xd9d6d0); for (let i = 0; i < 5; i++) { const x = 8 + i * 12; for (let y = 3; y < 16 + (i * 7 % 13); y++) if (hash2(x, y, 4) > .3) p.put(x, y, 0xa6a4a0); } });
T('plaster', p => { p.fill(0xe6e2d8).blotch(0xdad5ca, .45, 12, 161).blotch(0xefece4, .3, 8, 163).grain(.04, 5); p.blotch(0xc3bdb0, .08, 12, 168); });
T('corrug', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) p.put(x, y, mulc(0xc9ccd1, [.72, .86, .98, 1.06, 1.08, 1, .88, .76][x & 7] * (1 + (hash2(x >> 3, y >> 3, 3) - .5) * .06))); for (let i = 0; i < 26; i++) { const x = Math.floor(hash2(i, 1, 8) * 64), y = Math.floor(hash2(i, 2, 8) * 50); for (let k = 0; k < 3 + i % 9; k++) p.put(x, y + k, 0x9a6b4c); } });
T('rust', p => p.fill(0x8a5a40).blotch(0x6d4231, .5, 10, 171).blotch(0xa97550, .3, 8, 173).blotch(0x565059, .2, 8, 175).grain(.1, 3));
T('tile', p => { p.fill(0x8fa9b5); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const t = .94 + hash2(c, r, 6) * .12; p.rect(c * 8, r * 8, 7, 7, mulc(0xcfe0e4, t)); p.rect(c * 8, r * 8, 7, 1, mulc(0xe8f2f4, t)); } });
T('mosaic', p => { const cs = [0x2f6c9c, 0x3d86b4, 0x255580, 0xd9b04c, 0xd6e4ea, 0xb8463a]; for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const d = Math.hypot(c - 7.5, r - 9); let k = d < 3 ? 3 : d < 4.2 ? 5 : (Math.floor(Math.atan2(r - 9, c - 7.5) * 4 / Math.PI + 8) & 1) && d < 8 ? 4 : Math.floor(hash2(c, r, 4) * 3); p.rect(c * 4, r * 4, 3, 3, mulc(cs[k], .88 + hash2(c, r, 9) * .24)); p.rect(c * 4 + 3, r * 4, 1, 4, 0x59606a); p.rect(c * 4, r * 4 + 3, 4, 1, 0x59606a); } });

/* ---------- крыши ---------- */
T('roof_metal', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) { const m = x & 15; p.put(x, y, mulc(0xcdd0d4, (m === 0 ? .55 : m === 1 ? 1.12 : m === 15 ? .8 : 1) * (1 + (hash2(x >> 4, y >> 3, 3) - .5) * .1))); } p.blotch(0xa87b60, .1, 10, 6); });
T('slate', p => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.put(x, y, mulc(0x8b8f95, [.78, .92, 1.04, 1.1, 1.06, .98, .86, .74][x & 7] * ((y & 31) < 2 ? .6 : 1) * (1 + (hash2(x >> 3, y >> 4, 2) - .5) * .12))); p.blotch(0x6f7a5e, .1, 10, 5); });
T('roof_snow', p => snowBase(p, 0xe7eef8, 0xdce6f3, 0xf4f8fd, 181));

/* ---------- окна: стекло светится (альфа GLOW) ---------- */
const curtains = (p, x, y, w, h, c1, c2, style) => {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = j / h, glow = mixc(0xffd98a, 0xf2a04a, t); p.put(x + i, y + j, glow, GLOW); }
  if (style === 0) for (let j = 0; j < h; j++) { const s = Math.round(w * .5 - Math.sin(Math.min(1, j / h * 1.5) * 1.5) * w * .3); for (let i = 0; i < s; i++) { const c = (i + (j >> 2)) % 4 === 0 ? c2 : c1; p.put(x + i, y + j, c, GLOW); p.put(x + w - 1 - i, y + j, c, GLOW); } }
  if (style === 1) for (let j = 0; j < h * .45; j++) for (let i = 0; i < w; i++) p.put(x + i, y + h - 1 - j, (i % 4 === 0) ? c2 : c1, GLOW);
  if (style === 2) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if ((i + j) % 3 === 0) p.put(x + i, y + j, c1, GLOW);
};
const flower = (p, x, y) => { p.rect(x, y - 3, 5, 3, 0x9c4a30, GLOW); p.rect(x + 1, y - 7, 1, 4, 0x3c6338, GLOW); p.rect(x + 3, y - 8, 1, 5, 0x3c6338, GLOW); p.rect(x, y - 9, 2, 2, 0xc84848, GLOW); p.rect(x + 3, y - 10, 2, 2, 0xd45a50, GLOW); };
const izbaWin = (trim, trim2, c1, c2, style) => p => {
  p.clear();
  // резной наличник
  p.rect(8, 12, 48, 46, trim); p.rect(6, 56, 52, 4, trim2); p.rect(10, 60, 4, 2, trim); p.rect(50, 60, 4, 2, trim);
  for (let i = 0; i < 24; i++) { const h = Math.round(7 * Math.sin((i + .5) / 24 * Math.PI)) + 2; p.rect(8 + i * 2, 12 - h, 2, h, trim); }
  for (let i = 0; i < 12; i++) p.put(10 + i * 4, 9 + (i & 1), trim2); p.disc(32, 8, 2.5, trim2); p.rect(8, 12, 48, 1, trim2);
  for (let y = 16; y < 54; y += 5) { p.rect(10, y, 2, 2, trim2); p.rect(52, y, 2, 2, trim2); }
  p.rect(14, 15, 36, 39, 0x4b3526);
  curtains(p, 16, 17, 32, 35, c1, c2, style); flower(p, 19, 52); if (style) flower(p, 39, 52);
  p.rect(31, 17, 2, 35, 0xe9e4d8); p.rect(16, 27, 32, 2, 0xe9e4d8); p.frame(15, 16, 34, 37, 0xf3efe5);
  p.rect(6, 55, 52, 1, 0xf4f8fd); for (let x = 7; x < 57; x += 1) if (hash2(x, 1, 4) > .4) p.put(x, 54, 0xf4f8fd);
};
T('win_izba_blue', izbaWin(0xdfe8ee, 0x3f74a8, 0xf3e6d6, 0xd45a4a, 0));
T('win_izba_white', izbaWin(0xf1efe8, 0xb9b4a6, 0xe9d6e0, 0x8a6bb0, 1));
T('win_izba_green', izbaWin(0xe8ead8, 0x3d7a58, 0xf4e6b8, 0x4a8a5a, 0));
T('win_panel', p => { p.fill(0xdad7d0); p.frame(0, 0, 64, 64, 0x8d8a84); p.rect(4, 4, 56, 54, 0x5a4c40); curtains(p, 6, 6, 52, 50, 0xf0dcc0, 0xc97b5a, 0); p.rect(24, 6, 2, 50, 0xeeeae0); p.rect(42, 6, 2, 50, 0xeeeae0); p.rect(6, 18, 18, 2, 0xeeeae0); p.frame(5, 5, 54, 52, 0xf2eee4); flower(p, 30, 56); p.rect(2, 58, 60, 3, 0xf4f8fd); p.rect(2, 61, 60, 2, 0xa3a19b); });
T('win_panel_b', p => { p.fill(0xdad7d0); p.frame(0, 0, 64, 64, 0x8d8a84); p.rect(4, 4, 56, 54, 0x5a4c40); curtains(p, 6, 6, 52, 50, 0x8fb0c8, 0x587c9c, 1); p.rect(31, 6, 2, 50, 0xeeeae0); p.rect(6, 18, 25, 2, 0xeeeae0); p.frame(5, 5, 54, 52, 0xf2eee4); p.rect(2, 58, 60, 3, 0xf4f8fd); p.rect(2, 61, 60, 2, 0xa3a19b); });
T('win_barrack', p => { p.clear(); p.rect(8, 8, 48, 48, 0x6d8aa0); p.rect(12, 12, 40, 40, 0x3a2c22); curtains(p, 13, 13, 38, 38, 0xe8d9b8, 0xb09468, 1); p.rect(31, 13, 2, 38, 0x86a3b8); p.rect(13, 26, 38, 2, 0x86a3b8); p.rect(6, 55, 52, 3, 0xf4f8fd); });
T('win_shop', p => { p.fill(0x3b5a6e); for (let j = 0; j < 58; j++) for (let i = 0; i < 58; i++) p.put(3 + i, 3 + j, mixc(0xfff0bc, 0xf7bd62, j / 58), GLOW); p.rect(3, 40, 58, 2, 0x8a5b38, GLOW); p.rect(3, 22, 58, 2, 0x8a5b38, GLOW); const r = rng(8); for (const y of [39, 21]) for (let x = 6; x < 56; x += r.int(5, 8)) { const w = r.int(3, 5), h = r.int(5, 11); p.rect(x, y - h + 1, w, h, r.pick([0xc64636, 0x3f7f8f, 0x5d8a4a, 0xd8963a, 0x7b5a8e, 0xe6ded0]), GLOW); } p.rect(3, 50, 58, 11, 0xc98f58, GLOW); p.rect(31, 3, 2, 58, 0x4d7088); p.frame(2, 2, 60, 60, 0x5b8096); });
T('win_big', p => { p.fill(0x8b8f98); for (let j = 0; j < 56; j++) for (let i = 0; i < 26; i++) { const c = mixc(0xffe2a0, 0xef9e4c, j / 56); p.put(4 + i, 4 + j, c, GLOW); p.put(34 + i, 4 + j, c, GLOW); } p.rect(4, 24, 56, 2, 0xa5a9b2); p.rect(4, 42, 56, 2, 0xa5a9b2); for (let j = 0; j < 56; j++) if (j % 3) { p.put(6, 4 + j, 0xe0c090, GLOW); p.put(57, 4 + j, 0xe0c090, GLOW); } });
T('win_dark', p => { p.fill(0x55524e); p.rect(5, 5, 54, 54, 0x0d1522); for (let i = 0; i < 40; i++) p.put(8 + i, 50 - i, 0x22324a); for (let i = 0; i < 20; i++) p.put(32 + i, 54 - i, 0x1b2a40); p.rect(31, 5, 2, 54, 0x55524e); p.rect(5, 30, 54, 2, 0x55524e); p.rect(3, 58, 58, 3, 0xdde7f4); });
T('win_boarded', p => { p.fill(0x3a3029); p.rect(5, 5, 54, 54, 0x0b0f18); for (const [y, s] of [[10, 3], [27, -2], [44, 2]]) for (let x = 0; x < 64; x++) for (let j = 0; j < 9; j++) p.put(x, y + j + Math.round(x * s / 40), mulc(0x86684a, [.7, 1.05, 1, 1, .98, .95, .9, .8, .5][j])); });
T('win_round', p => { p.clear(); p.disc(32, 32, 28, 0xd9dde2); p.disc(32, 32, 23, 0x5b4a3a); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (Math.hypot(x - 31.5, y - 31.5) < 21) p.put(x, y, mixc(0xffe09a, 0xf0a24e, y / 64), GLOW); p.rect(31, 10, 2, 44, 0xd9dde2); p.rect(10, 31, 44, 2, 0xd9dde2); });
T('glass', p => { p.fill(0x2c4356); for (let i = 0; i < 60; i++) { p.put(i, 62 - i, 0x4b6a80); p.put(i + 3, 62 - i, 0x3d5a70); } p.frame(0, 0, 64, 64, 0x7e94a2); });

/* ---------- двери ---------- */
const doorWood = (c, c2, glass) => p => { p.fill(mulc(c, .5)); p.rect(3, 2, 58, 62, c); for (let x = 3; x < 61; x += 10) p.rect(x, 2, 1, 62, mulc(c, .72)); p.frame(3, 2, 58, 62, mulc(c, 1.25)); p.rect(10, 36, 44, 22, mulc(c, .85)); p.frame(10, 36, 44, 22, c2); if (glass) { for (let j = 0; j < 20; j++) for (let i = 0; i < 28; i++) p.put(18 + i, 8 + j, mixc(0xffdf9a, 0xf0a850, j / 20), GLOW); p.frame(17, 7, 30, 22, c2); p.rect(31, 8, 2, 20, c2); } else { p.rect(10, 8, 44, 22, mulc(c, .85)); p.frame(10, 8, 44, 22, c2); } p.rect(52, 32, 5, 2, 0xe8c36a); p.rect(52, 34, 2, 3, 0xb08c3e); };
T('door_blue', doorWood(0x3b6a94, 0x9fc0d8, true));
T('door_red', doorWood(0x9a3b30, 0xe0a070, true));
T('door_green', doorWood(0x3a6e52, 0xa6cc9a, false));
T('door_brown', doorWood(0x7a5036, 0xc09060, false));
T('door_white', doorWood(0xd9d6cc, 0x9a968a, true));
T('door_metal', p => { p.fill(0x3d4149); p.rect(3, 2, 58, 62, 0x6f7681); for (let y = 6; y < 62; y += 8) { p.put(6, y, 0x9aa1ad); p.put(57, y, 0x9aa1ad); } p.frame(3, 2, 58, 62, 0x8d95a1); p.rect(12, 14, 40, 1, 0x565c66); p.rect(12, 44, 40, 1, 0x565c66); p.rect(50, 30, 4, 8, 0x2a2d33); p.rect(44, 33, 8, 2, 0xb9c0ca); p.blotch(0x8a5f49, .08, 10, 9); });
T('door_garage', p => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.put(x, y, mulc(0xd8d5cd, [1.08, 1, 1, .98, .96, .93, .85, .55][y & 7])); p.frame(0, 0, 64, 64, 0x6e6c67); p.rect(28, 52, 8, 3, 0x3a3a3e); });
T('door_big', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) p.put(x, y, mulc(0x8a5f3e, [.6, 1, 1.04, 1, .98, 1, 1.02, .88][x & 7])); for (let i = 0; i < 64; i++) { for (let k = 0; k < 5; k++) { p.put(i, clamp(i + k - 2, 0, 63), 0x6b4730); } } p.rect(0, 4, 64, 5, 0x6b4730); p.rect(0, 55, 64, 5, 0x6b4730); p.rect(31, 0, 2, 64, 0x2c1d14); p.rect(24, 30, 16, 3, 0x3a3d45); });

/* ---------- те, кто ждал ---------- */
T('h_fur', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) { const n = noise2(x / 1.7, y / 11, 31) * .55 + noise2(x / 5, y / 7, 32) * .45, h = hash2(x, y >> 3, 33); p.put(x, y, mulc(0x77726c, .34 + n * .62 - (h > .82 ? .16 : 0))); } });
T('h_skin', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) { const n = noise2(x / 6, y / 6, 41); p.put(x, y, mulc(mixc(0xa8a096, 0x7d6f6c, noise2(x / 9, y / 14, 42)), .62 + n * .42 - (Math.abs(noise2(x / 5, y / 9, 43) - .5) < .02 ? .2 : 0))); } });
T('h_maw', p => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const dx = Math.abs(x - 31.5) / (31 - Math.abs(y - 30) * .22), e = dx > .86; if (dx > 1) { p.put(x, y, 0x5b514d); continue; } const d = Math.min(1, (1 - dx) * 2.2) * Math.min(1, y / 9) * Math.min(1, (64 - y) / 9); p.put(x, y, e ? 0x3a2b2a : mixc(0x2a1616, 0x020203, d)); } for (let i = 0; i < 9; i++) { const x = 10 + i * 5, l = 7 + (i * 5 % 4) * 2; for (let j = 0; j < l; j++) { p.rect(x + (j >> 2), 4 + j, Math.max(1, 3 - (j >> 2)), 1, mulc(0xb9ad98, 1 - j / l * .35)); } for (let j = 0; j < l - 2; j++) p.rect(x + 1 + (j >> 2), 60 - j, Math.max(1, 3 - (j >> 2)), 1, mulc(0x9a8f7c, 1 - j / l * .4)); } });
T('h_face', p => { // 0 — гладкое, 1 — провалы глаз, 2 — глаза открылись, 3 — кошачья улыбка
  for (let k = 0; k < 4; k++) { const X = (k & 1) * 32, Y = (k >> 1) * 32; for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const n = noise2((x + k * 40) / 5, y / 7, 51), d = Math.hypot((x - 15.5) / 17, (y - 15) / 19); let c = mulc(mixc(0xcfc7ba, 0x9b9088, n), 1.02 - d * .42 + (bayer(x, y) - .5) * .06); if (Math.abs(noise2((x + k * 40) / 4, y / 9, 52) - .5) < .025) c = mulc(c, .82); p.put(X + x, Y + y, c); }
    for (const s of [-1, 1]) { const ex = 15.5 + s * 6.6, ey = 12; for (let y = -6; y <= 6; y++) for (let x = -5; x <= 5; x++) { const d = Math.hypot(x / (k ? 4.0 : 4.6), y / (k ? 5.4 : 5.0)); if (d > 1) continue; const px = Math.round(X + ex + x), py = Y + ey + y; if (k === 0) p.put(px, py, mulc(p.get(px, py), .70 + d * .28)); else p.put(px, py, d > .8 ? 0x4a3c3a : mixc(0x030304, 0x1c1312, d)); } if (k === 2) { p.put(Math.round(X + ex), Y + ey, 0xf4efe2, GLOW); p.put(Math.round(X + ex), Y + ey + 1, 0xf4efe2, GLOW); } if (k >= 1) for (let j = 0; j < 10; j++) if (hash2(j, k, s + 5) > .3) p.put(Math.round(X + ex + s * (j > 5 ? 1 : 0)), Y + ey + 5 + j, mulc(0x3a2f2e, 1)); }
    // нос зарос, рот — шов
    p.rect(X + 14, Y + 18, 4, 2, mulc(0x9b9088, .72)); if (k < 3) { for (let x = 9; x < 23; x++) { p.put(X + x, Y + 24 + (Math.abs(x - 16) > 4 ? -1 : 0), 0x4d4340); if (x % 3 === 0) { p.put(X + x, Y + 22, 0x6b605a); p.put(X + x, Y + 23, 0x5b504b); p.put(X + x, Y + 25, 0x5b504b); } } } else { for (let x = 3; x < 29; x++) { const u = Math.abs(x - 15.5) / 12.5, y = Math.round(27 - u * u * 9); p.rect(X + x, Y + y - 2, 1, 4, 0x080607); if (x % 2) p.rect(X + x, Y + y - 2, 1, 2, 0xb5a892); } } } });

/* ---------- что видно за открытой дверью: комната в глубину ---------- */
const warmUp = (c, k) => (Math.min(255, (c >> 16 & 255) * k * 1.95) << 16) | (Math.min(255, (c >> 8 & 255) * k * 1.42) << 8) | Math.min(255, (c & 255) * k * .92);
const view = (wall, floor, kind) => p => {
  const g = GLOW, X0 = 17, X1 = 47, Y0 = 17, Y1 = 43, dim = kind === 'dark' ? .34 : 1;
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const l = X0 - x, r = x - X1 + 1, u = Y0 - y, d = y - Y1 + 1, q = Math.max(l / X0, r / (64 - X1), u / Y0, d / (64 - Y1), 0); let c;
    if (q <= 0) c = mulc(wall, .80); else if (d / (64 - Y1) >= q) { const v = 1 / (.32 + q), t = Math.floor((x - 32) * v / 5), z = Math.floor(v * 7); c = mulc(floor, (t + z) & 1 ? .66 : .56); } else if (u / Y0 >= q) c = mulc(0x8d8272, .62 - q * .3); else c = mulc(wall, .66 - q * .34 + ((Math.floor(8 / (.2 + q)) & 1) ? .03 : 0));
    const a = 1.2 - Math.hypot(x - 32, y - 20) / 54; p.put(x, y, kind === 'dark' ? mulc(c, clamp(a, .2, 1.1) * dim) : warmUp(c, clamp(a, .25, 1.15)), g);
  }
  const B = (x, y, w, h, c, k = 1) => p.rect(x, y, w, h, kind === 'dark' ? mulc(c, k * dim) : warmUp(c, k * .8), g);
  for (const [x, y] of [[X0, Y0], [X1 - 1, Y0]]) B(x, y, 1, Y1 - y, mulc(wall, .5)); B(X0, Y1 - 1, X1 - X0, 1, mulc(wall, .4));
  if (kind === 'home') { B(22, 24, 10, 10, 0x9a8a70); B(23, 25, 8, 8, 0x0d1016); B(26, 25, 1, 8, 0x9a8a70); B(37, 28, 8, 15, 0x3a322c); B(38, 35, 5, 4, 0xe08a3c); B(39, 36, 3, 2, 0xffc878); B(40, 17, 2, 11, 0x2c2622); B(20, 38, 14, 2, 0x7a5a3c); B(21, 40, 1, 5, 0x5a4230); B(32, 40, 1, 5, 0x5a4230); B(25, 36, 3, 2, 0xc8b48c); for (let i = 0; i < 9; i++) B(22 + i - (i >> 1), 48 + i, 18 + i, 1, i & 1 ? 0x6e3a30 : 0x7e4a38); }
  if (kind === 'post' || kind === 'shop' || kind === 'canteen') { if (kind !== 'canteen') for (let j = 0; j < 3; j++) { B(19, 24 + j * 6, 26, 1, 0x6a4c34); for (let i = 0; i < 6; i++) { const h = 3 + ((i * 7 + j * 5) % 3); B(20 + i * 4, 24 + j * 6 - h, 3, h, kind === 'post' ? [0xa8875a, 0x8f7048, 0xb89868][(i + j) % 3] : [0x9a4a3c, 0x4a7480, 0x6a8050, 0xb08a48][(i * 3 + j) % 4]); } } else { B(21, 23, 9, 8, 0x3a4440); B(22, 24, 7, 6, 0x55605a); B(35, 22, 8, 10, 0x7a5a3c); } B(17, 38, 30, 2, 0xc0a47c); B(17, 40, 30, 6, 0x7c5c40); B(22, 35, 3, 3, 0xd0c4a8); }
  if (kind === 'med') { B(20, 22, 9, 17, 0xb8c0bc); B(24, 22, 1, 17, 0x707a78); B(34, 36, 12, 3, 0xd0d4cc); B(35, 39, 1, 5, 0x808884); B(44, 39, 1, 5, 0x808884); B(37, 23, 6, 2, 0xa85046); B(39, 21, 2, 6, 0xa85046); }
  if (kind === 'hall') { for (const x of [3, 53]) { B(x, 18, 8, 34, 0x4c4038); B(x + 1, 20, 6, 30, 0x5e5046); } for (let i = 0; i < 6; i++) B(24 + i, 41 - i * 3, 16 - i, 2, i & 1 ? 0x84807a : 0x6c6862); B(38, 20, 1, 22, 0x4a4844); }
  if (kind === 'dark') { B(27, 24, 10, 19, 0x08090b); B(30, 18, 4, 2, 0xff5a3a, 2.6); } else { B(31, 8, 2, 4, 0x2c2622); p.disc(31.5, 14, 3, 0xffe2a4, g); p.disc(31.5, 14, 5, 0xf0b868, g); p.disc(31.5, 14, 3, 0xfff0c8, g); }
};
T('view_home', view(0xb39a72, 0x7a5a40, 'home')); T('view_post', view(0xa89c7c, 0x6a6458, 'post')); T('view_shop', view(0x98a494, 0x7c807c, 'shop')); T('view_canteen', view(0xb0a27e, 0x74746e, 'canteen')); T('view_med', view(0xb4bab4, 0x808680, 'med')); T('view_hall', view(0x8c9484, 0x6c6a64, 'hall')); T('view_boiler', view(0x6a4a3a, 0x4a4440, 'home')); T('view_dark', view(0x5a6068, 0x44484e, 'dark'));

/* ---------- природа ---------- */
const spruce = (heavy, seed, green = 0x24493a) => p => {
  p.clear();
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const jag = 56 - Math.abs(((x * 1.0) % 8) - 4) * 2.2 - hash2(x >> 1, 3, seed) * 6; if (y > jag) continue;
    const t = y / jag, st = hash2(x, y >> 2, seed), n = noise2(x / 5, y / 7, seed + 2);
    let c = mulc(green, .55 + st * .6 + (1 - t) * .2);
    const sn = heavy * (1.15 - t) + (n - .5) * .7 + ((x % 8 > 2 && x % 8 < 6) ? .1 : -.1) - (t > .85 ? .4 : 0);
    if (sn > .42 + (bayer(x, y) - .5) * .25) c = sn > .72 ? 0xeef4fc : sn > .55 ? 0xcfdcee : 0x9fb2cf;
    p.put(x, y, c);
  }
};
T('spruce_a', spruce(1.0, 3));
T('spruce_b', spruce(.62, 7, 0x1f4438));
T('spruce_c', spruce(1.35, 13, 0x2b4f42));
T('pine', p => { p.clear(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot((x - 32) / 31, (y - 32) / 30) + (noise2(x / 4, y / 4, 8) - .5) * .7; if (d > .95) continue; const n = hash2(x >> 1, y, 4); p.put(x, y, y < 34 + noise2(x / 4, 1, 3) * 10 - 14 && n > .25 ? (n > .7 ? 0xeaf1fa : 0xbccbe1) : mulc(0x2c5442, .5 + n * .7)); } });
T('bark', p => { p.fill(0x4e3a30); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const n = noise2(x / 2, y / 9, 5); p.put(x, y, mulc(0x5a4438, .55 + n * .9)); } p.blotch(0xb9c7dc, .12, 10, 9); });
T('birch', p => { p.fill(0xdcdad2); p.grain(.06, 4); for (let i = 0; i < 26; i++) { const x = Math.floor(hash2(i, 1, 6) * 64), y = Math.floor(hash2(i, 2, 6) * 64), w = 3 + Math.floor(hash2(i, 3, 6) * 9); for (let k = 0; k < w; k++) { p.set(x + k, y, 0x2a2626); if (k > 1 && k < w - 1) p.set(x + k, y + 1, 0x4a4442); } } });
const twigs = (c1, c2, seed, n = 9) => p => { p.clear(); const r = rng(seed); const go = (x, y, a, l, w) => { for (let i = 0; i < l; i++) { x += Math.cos(a); y += Math.sin(a); if (y < 0 || x < 0 || x > 63) return; p.put(Math.round(x), Math.round(y), w > 1 ? c2 : r.chance(.72) ? c1 : c2); if (w > 2) p.put(Math.round(x) + 1, Math.round(y), c2); } if (w <= 0) return; const k = w > 2 ? 3 : r.int(2, 3); for (let i = 0; i < k; i++) go(x, y, a + r.range(-.75, .75), l * r.range(.55, .85), w - 1); }; for (let i = 0; i < n; i++) go(32, 63 - i * 4, -Math.PI / 2 + r.range(-.9, .9) * (i ? 1 : .1), r.range(10, 17), 3); };
T('twigs', twigs(0xd5e2f3, 0x7f7f8c, 5));
T('twigs_b', twigs(0xc3d3ea, 0x5d5a64, 17));
T('bush', twigs(0xb4a68e, 0x5e4b3c, 29, 5));
T('grass_dry', p => { p.clear(); const r = rng(7); for (let i = 0; i < 26; i++) { let x = r.int(8, 55), h = r.int(18, 48); const dx = r.range(-.25, .25); for (let k = 0; k < h; k++) p.put(Math.round(x + dx * k + (k > h * .7 ? dx * (k - h * .7) * 3 : 0)), 63 - k, k > h - 7 ? 0xcab58a : 0x8f7a58); } });
T('log_end', p => { p.clear(); for (let r = 28; r > 0; r--) p.disc(32, 32, r, r > 25 ? 0x5a4334 : (r & 3) < 2 ? 0xd0a878 : 0xb98e5e); });
T('firewood', p => { p.fill(0x2a1d16); for (let r = 0; r < 8; r++) for (let c = 0; c < 9; c++) { const x = c * 8 - (r & 1) * 4 + 3, y = r * 8 + 3; p.disc(x + .5, y + .5, 3.6, 0x6d4e38); p.disc(x + .5, y + .5, 2.6, hash2(c, r, 2) > .5 ? 0xc79c6b : 0xb3885a); p.put(x, y, 0x8e673f); } });

/* ---------- материалы и предметы ---------- */
T('white', p => p.fill(0xffffff));
T('metal', p => { p.fill(0xd4d6da).blotch(0xc8cacf, .5, 16, 201).grain(.03, 5); });
T('metal_dark', p => p.fill(0x4b4f58).blotch(0x424650, .5, 12, 205).grain(.06, 6));
T('hazard', p => p.fill(0).each((x, y) => ((x + y) & 31) < 16 ? 0xe8b23a : 0x24242a));
T('stripes', p => p.fill(0).each((x, y) => (y & 31) < 16 ? 0xd2392e : 0xf0f0ea));
T('verst', p => { p.fill(0xf0efe8); p.grain(.04, 3); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (((x + y * 2) & 63) < 26) p.put(x, y, 0x23252d); });
T('tire', p => { p.fill(0x1b1c21); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if ((y + (x < 32 ? x : 63 - x) >> 1) % 6 < 2) p.put(x, y, 0x34363d); p.speck(0xbcc8da, .03, 3); });
T('wheel_a', p => { p.fill(0x1c1d20); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const dx = x - 31.5, dy = y - 31.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx); if (r > 31) p.put(x, y, 0x26272b); else if (r > 23) p.put(x, y, r > 29 ? 0x2c2d31 : 0x1e1f22); else if (r > 20.5) p.put(x, y, 0xa9adb2); else { const k = Math.abs(((a / 6.2832 * 5 + 5) % 1) - .5), w = .13 + (20 - r) * .006; p.put(x, y, r < 5 ? (r < 2.5 ? 0x5a5d62 : 0xb4b8bd) : k < w ? (k < w * .35 ? 0xc4c8cc : 0x9a9ea4) : 0x141518); } } });
T('wheel', p => { p.clear(); p.disc(32, 32, 31, 0x1d1e23); p.disc(32, 32, 20, 0xd8d3c4); p.disc(32, 32, 17, 0xb83a30); p.disc(32, 32, 8, 0xd8d3c4); p.disc(32, 32, 5, 0x8c8f96); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p.disc(32 + Math.cos(a) * 12.5, 32 + Math.sin(a) * 12.5, 2.4, 0x26272d); } });
T('cloth', p => { p.fill(0xe0e0e0); p.each((x, y, c) => ((x + y) & 3) === 0 ? mulc(c, .88) : ((x - y) & 3) === 0 ? mulc(c, .96) : c).grain(.05, 5); });
T('quilted', p => { p.fill(0xe2e2e2); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const m = y & 15; p.put(x, y, mulc(0xe6e6e6, m === 0 ? .55 : m < 3 ? .85 : m > 12 ? .78 : 1)); } p.grain(.04, 7); });
T('coat', p => { p.fill(0xe0e0e0).grain(.05, 4); p.rect(31, 0, 2, 64, 0x9a9a9a); for (let y = 6; y < 64; y += 14) { p.rect(27, y, 3, 3, 0x4a4238); p.put(28, y + 1, 0xb8a888); } p.rect(8, 38, 14, 1, 0x9a9a9a); p.rect(42, 38, 14, 1, 0x9a9a9a); p.rect(0, 60, 64, 4, 0xb0b0b0); });
T('parka', p => { p.fill(0xe6e6e6).grain(.04, 4); p.rect(30, 0, 4, 64, 0xb4b4b4); p.rect(31, 0, 2, 64, 0x5d5a55); for (let y = 0; y < 64; y += 2) p.put(31 + (y >> 1 & 1), y, 0xd9c98a); p.rect(6, 34, 18, 14, 0xc4c4c4); p.rect(6, 34, 18, 4, 0xaaaaaa); p.rect(40, 34, 18, 14, 0xc4c4c4); p.rect(40, 34, 18, 4, 0xaaaaaa); p.rect(0, 24, 64, 3, 0xf6f1cf); p.rect(38, 8, 18, 9, 0x2f4f86); p.text('47', 42, 9, 0xf4f4f0); });
T('knit', p => { p.fill(0xd8d8d8); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const m = (x & 3), n = (y + (m > 1 ? 1 : 0)) & 3; p.put(x, y, mulc(0xe6e6e6, n === 0 ? .74 : m === 0 ? .86 : 1)); } for (let x = 0; x < 64; x += 8) { p.rect(x + 3, 20, 2, 2, 0xf6f6f6); p.rect(x + 1, 22, 6, 2, 0xf6f6f6); p.rect(x + 3, 24, 2, 2, 0xf6f6f6); p.rect(x, 28, 4, 1, 0x707070); p.rect(x, 16, 4, 1, 0x707070); } });
T('fur', p => { p.fill(0xc8c8c8); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.put(x, y, mulc(0xe0e0e0, .68 + hash2(x, y >> 2, 6) * .42)); });
T('leather', p => p.fill(0x6b4430).blotch(0x5c3a29, .5, 10, 211).grain(.07, 3));
T('skin', p => p.fill(0xffffff).grain(.02, 2));
T('hair', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) p.put(x, y, mulc(0xd8d8d8, .7 + hash2(x >> 1, y >> 4, 4) * .5)); });
T('cardboard', p => { p.fill(0xbb8d5d).blotch(0xb08352, .5, 12, 221).grain(.05, 3); p.rect(26, 0, 12, 64, 0xd6b888); p.rect(26, 0, 1, 64, 0xc3a270); p.rect(37, 0, 1, 64, 0xc3a270); p.frame(0, 0, 64, 64, 0x94693f); });
T('cardboard_side', p => { p.fill(0xb68857).blotch(0xab7e4e, .5, 12, 223).grain(.05, 5); p.rect(26, 0, 12, 14, 0xd6b888); p.frame(0, 0, 64, 64, 0x8f653c); p.rect(6, 26, 30, 22, 0xf0eada); p.frame(6, 26, 30, 22, 0xc7bfa8); for (let y = 30; y < 45; y += 4) p.rect(9, y, 16 + (y * 7 % 9), 1, 0x6d6a66); p.rect(28, 28, 6, 7, 0xb8322c); p.rect(43, 38, 14, 2, 0x5d4028); p.rect(45, 30, 2, 8, 0x5d4028); p.rect(53, 30, 2, 8, 0x5d4028); p.put(44, 32, 0x5d4028); p.put(47, 32, 0x5d4028); p.put(52, 32, 0x5d4028); p.put(55, 32, 0x5d4028); });
T('parcel_fragile', p => { p.fill(0xc09a6c).blotch(0xb58e60, .5, 12, 225).grain(.05, 5); p.frame(0, 0, 64, 64, 0x94693f); p.rect(0, 25, 64, 14, 0xc93a2e); p.ctext('ХРУПКОЕ', 32, 29, 0xf6f0e2); p.rect(28, 6, 8, 7, 0x5d4028); p.rect(31, 13, 2, 5, 0x5d4028); p.rect(28, 18, 8, 1, 0x5d4028); p.rect(8, 44, 26, 14, 0xf0eada); p.rect(11, 47, 16, 1, 0x6d6a66); p.rect(11, 51, 19, 1, 0x6d6a66); });
T('parcel_blue', p => { p.fill(0x4f79a8).blotch(0x466e9c, .5, 12, 227).grain(.05, 5); p.frame(0, 0, 64, 64, 0x2f5078); p.rect(0, 29, 64, 5, 0xe4e4dc); p.rect(29, 0, 5, 64, 0xe4e4dc); p.rect(6, 40, 20, 16, 0xf0eada); p.rect(8, 43, 12, 1, 0x6d6a66); p.rect(8, 47, 15, 1, 0x6d6a66); });
T('parcel_48', p => { p.fill(0x8c7a62).blotch(0x7c6b55, .5, 12, 229).blotch(0x9b8a70, .3, 8, 231).grain(.06, 5); p.frame(0, 0, 64, 64, 0x5a4c3a); for (let i = 0; i < 64; i++) { p.put(i, 21 + (i >> 5), 0xd8cba8); p.put(i, 22 + (i >> 5), 0xa89a78); p.put(20, i, 0xd8cba8); p.put(21, i, 0xa89a78); } p.rect(28, 30, 32, 22, 0xe8dcbc); p.frame(28, 30, 32, 22, 0xb8a87c); p.text('48', 38, 36, 0x2f4f86); p.rect(32, 47, 22, 1, 0x7a7468); p.disc(20.5, 21.5, 4.5, 0x8a2420); p.disc(19.5, 20.5, 1.5, 0xc24a3a); });
T('crate', p => { p.fill(0x3a2a1e); for (let r = 0; r < 5; r++) for (let j = 0; j < 11; j++) for (let x = 0; x < 64; x++) p.put(x, r * 13 + j, mulc(0xa87f54, [1.12, 1, 1, .98, .97, 1, .98, .96, .93, .86, .66][j] * (1 + (hash2(x >> 2, r * 13 + j, 5) - .5) * .14))); for (const x of [2, 54]) { p.rect(x, 0, 8, 64, 0x8b6540); p.rect(x, 0, 1, 64, 0xb48a5c); for (let r = 0; r < 5; r++) p.put(x + 4, r * 13 + 5, 0x2c2018); } });
T('sack', p => { p.fill(0xb7a27c); p.each((x, y, c) => ((x & 1) ^ (y & 1)) ? mulc(c, .86) : c).blotch(0xa08c68, .3, 10, 233).grain(.07, 4); p.ctext('ПОЧТА', 32, 26, 0x3c4f7c); p.rect(12, 38, 40, 1, 0x3c4f7c); });
T('carpet_red', p => { p.fill(0x7e2022); p.frame(2, 2, 60, 60, 0xe2b46a); p.frame(4, 4, 56, 56, 0x1f2c4c); p.frame(5, 5, 54, 54, 0x1f2c4c); p.frame(8, 8, 48, 48, 0xd88a50); for (let y = 9; y < 55; y++) for (let x = 9; x < 55; x++) { const a = Math.abs(x - 31.5), b = Math.abs(y - 31.5), d = a + b; if (d < 6) p.put(x, y, 0xf0d090); else if (d < 9) p.put(x, y, 0x1f2c4c); else if (d < 15 && (d | 0) % 3) p.put(x, y, 0xb8322c); else if (d < 19) p.put(x, y, 0xe2b46a); else if ((a * 2 + b | 0) % 11 < 2) p.put(x, y, 0xc26a40); else if ((a + b * 2 | 0) % 13 < 2) p.put(x, y, 0x35507a); } });
T('carpet_run', p => { p.fill(0x6b2c38); for (let y = 0; y < 64; y++) { p.put(2, y, 0xd8c08a); p.put(3, y, 0xd8c08a); p.put(60, y, 0xd8c08a); p.put(61, y, 0xd8c08a); p.put(6, y, 0x3f7a5a); p.put(57, y, 0x3f7a5a); } for (let k = 0; k < 4; k++) for (let y = 0; y < 16; y++) for (let x = 12; x < 52; x++) { const d = Math.abs(x - 31.5) / 2 + Math.abs(y - 7.5); if (d < 7 && d > 4) p.put(x, y + k * 16, 0xd8c08a); else if (d <= 3) p.put(x, y + k * 16, 0x3f7a5a); } });
T('wall_flower', p => { p.fill(0xd9c9a4); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = c * 16 + (r & 1) * 8 + 4, y = r * 16 + 6; p.set(x, y, 0xb5564a); p.set(x + 1, y, 0xb5564a); p.set(x, y + 1, 0xb5564a); p.set(x + 1, y + 1, 0xd98a72); p.set(x - 1, y + 1, 0xb5564a); p.set(x + 2, y, 0xb5564a); p.set(x, y + 2, 0x6d8a58); p.set(x + 1, y + 3, 0x6d8a58); p.set(x + 2, y + 3, 0x6d8a58); } for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x += 16) p.mul(x, y, 1, 1, .92); p.grain(.03, 3); });
T('wall_stripe', p => { p.fill(0).each((x) => (x & 15) < 8 ? 0xb9c6bd : (x & 15) < 9 ? 0x8fa396 : 0xc9d3ca).grain(.04, 3); });
T('wall_paint', p => { p.fill(0xd9d4c4); p.rect(0, 30, 64, 34, 0x7ba08c); p.rect(0, 29, 64, 1, 0x4a6656); p.grain(.04, 3).blotch(0xc9c4b2, .08, 10, 7); });
T('wall_dark', p => { p.fill(0x8f959c); p.rect(0, 34, 64, 30, 0x4f6a70); p.rect(0, 33, 64, 1, 0x343d42); p.blotch(0x6d6a62, .2, 12, 241).grain(.07, 3); p.speck(0x3a3a3c, .015, 6); });
T('floor_wood', p => { for (let r = 0; r < 4; r++) for (let j = 0; j < 16; j++) for (let x = 0; x < 64; x++) p.put(x, r * 16 + j, mulc(0x9a6a42, (j === 0 ? .5 : j === 1 ? 1.1 : 1) * (.92 + hash2(r, 1, 3) * .16) * (1 + (hash2(x >> 3, r * 16 + (j >> 1), 5) - .5) * .14))); for (let r = 0; r < 4; r++) p.rect((r * 23 + 9) & 63, r * 16, 1, 16, 0x4b3220); });
T('floor_lino', p => { p.fill(0).each((x, y) => ((x >> 4) + (y >> 4)) & 1 ? 0x8d5b45 : 0xcbb591).grain(.05, 3); for (let i = 0; i < 64; i += 16) { p.mul(i, 0, 1, 64, .86); p.mul(0, i, 64, 1, .86); } });
T('floor_tile', p => { p.fill(0x72767c); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) p.rect(c * 16 + 1, r * 16 + 1, 15, 15, mulc(0xa4a9a6, .9 + hash2(c, r, 7) * .16)); p.grain(.05, 4); });
T('ceiling', p => p.fill(0xd6d3ca).blotch(0xc9c5ba, .4, 16, 251).grain(.03, 3));
T('radiator', p => { for (let x = 0; x < 64; x++) for (let y = 0; y < 64; y++) p.put(x, y, mulc(0xe4e0d4, y < 5 || y > 58 ? .85 : [.45, .82, 1, 1.05, 1.02, .95, .8, .55][x & 7])); });
T('blanket', p => { const cs = [0xb8423a, 0x3f6d94, 0xe0b45a, 0x5a8a62, 0xe6dcc6, 0x7a527e]; for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const k = cs[Math.floor(hash2(c, r, 14) * cs.length)]; p.rect(c * 16, r * 16, 16, 16, k); for (let i = 0; i < 16; i += 2) { p.put(c * 16 + i, r * 16, 0xf0e8d6); p.put(c * 16, r * 16 + i, 0xf0e8d6); } if (hash2(c, r, 3) > .5) for (let i = 3; i < 13; i += 3) for (let j = 3; j < 13; j += 3) p.put(c * 16 + i, r * 16 + j, mulc(k, 1.4)); } });
T('books', p => { p.fill(0x2a1d16); const r = rng(12); for (const y0 of [0, 32]) { let x = 1; while (x < 62) { const w = r.int(3, 6), h = r.int(20, 27), c = r.pick([0x8a2f2a, 0x2f5078, 0x4a6e48, 0xb58a3c, 0x5b3f66, 0x7a5036, 0xc9bfa6]); p.rect(x, y0 + 30 - h, w, h, c); p.rect(x, y0 + 30 - h, 1, h, mulc(c, 1.3)); p.rect(x + 1, y0 + 34 - h, w - 2, 2, 0xe2c88a); x += w + (r.chance(.2) ? 2 : 0); } p.rect(0, y0 + 30, 64, 2, 0x7a5036); } });
T('goods', p => { p.fill(0x3a2a20); const r = rng(22); for (const y0 of [0, 21, 42]) { let x = 1; while (x < 60) { const k = r.int(0, 3), c = r.pick([0xc64636, 0x3f7f8f, 0x5d8a4a, 0xd8963a, 0x7b5a8e, 0xe6ded0, 0x35507a]); if (k === 0) { p.rect(x, y0 + 9, 6, 10, c); p.rect(x, y0 + 12, 6, 3, 0xf0e8d2); x += 7; } else if (k === 1) { p.rect(x + 1, y0 + 4, 2, 4, c); p.rect(x, y0 + 8, 4, 11, c); x += 5; } else if (k === 2) { p.rect(x, y0 + 7, 8, 12, c); p.rect(x + 1, y0 + 9, 6, 2, 0xf4e4bc); x += 9; } else { p.disc(x + 3.5, y0 + 15.5, 3.4, c); x += 8; } } p.rect(0, y0 + 19, 64, 2, 0x9a6a42); } });
T('parcels_shelf', p => { p.fill(0x2a2320); const r = rng(32); for (const y0 of [0, 32]) { let x = 1; while (x < 58) { const w = r.int(8, 16), h = r.int(9, 24), c = r.pick([0xb68857, 0xc49a6a, 0xa87a4c, 0x4f79a8, 0x8c7a62]); p.rect(x, y0 + 29 - h, w, h, c); p.frame(x, y0 + 29 - h, w, h, mulc(c, .75)); p.rect(x + (w >> 1), y0 + 29 - h, 2, h, mulc(c, 1.25)); p.rect(x + 2, y0 + 24, 4, 3, 0xf0eada); x += w + 1; } p.rect(0, y0 + 29, 64, 3, 0x7c818c); } });
T('stove_tile', p => { p.fill(0xb9b2a4); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { p.rect(c * 16 + 1, r * 16 + 1, 14, 14, 0xeeeade); const x = c * 16 + 8, y = r * 16 + 8; p.rect(x - 1, y - 4, 2, 8, 0x3f6d94); p.rect(x - 4, y - 1, 8, 2, 0x3f6d94); p.put(x - 3, y - 3, 0x3f6d94); p.put(x + 2, y - 3, 0x3f6d94); p.put(x - 3, y + 2, 0x3f6d94); p.put(x + 2, y + 2, 0x3f6d94); } });
T('fire', p => { p.fill(0x1a1210); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const h = 20 + noise2(x / 7, 2, 3) * 44; const t = (64 - y) / h; if (t < 1) p.put(x, y, t < .35 ? 0xfff0a8 : t < .65 ? 0xf9a63a : 0xd8482a, GLOW); } });
T('screen', p => { p.fill(0x0c1a16); for (let y = 0; y < 64; y += 2) for (let x = 0; x < 64; x++) p.put(x, y, 0x123226, GLOW); for (let x = 0; x < 64; x++) { const y = 32 + Math.round(Math.sin(x / 64 * 12.56) * 12 + Math.sin(x / 64 * 31.4) * 5); p.put(x, y, 0x7dffb0, GLOW); p.put(x, y + 1, 0x3fbf78, GLOW); } p.frame(0, 0, 64, 64, 0x1f3a30); });
T('screen_radar', p => { p.fill(0x08140f); for (let r = 8; r < 32; r += 8) for (let a = 0; a < 200; a++) p.put(32 + Math.cos(a / 200 * 6.283) * r, 32 + Math.sin(a / 200 * 6.283) * r, 0x2f8f5c, GLOW); for (let i = 0; i < 28; i++) for (let k = 0; k < 8; k++) p.put(32 + Math.cos(-.6 + k * .03) * i, 32 + Math.sin(-.6 + k * .03) * i, mixc(0x9dffc0, 0x1f6f48, k / 8), GLOW); p.rect(44, 20, 2, 2, 0xf4fff0, GLOW); });
// запотевшее стекло, за которым горит лампочка: капли, протёртый лапой кружок
T('mist', p => { for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const n = noise2(x / 13, y / 9, 6), d = 1 - y / 64 * .35, w = Math.hypot(x - 40, (y - 30) * 1.2) < 9 + noise2(x / 4, y / 4, 9) * 3; p.put(x, y, mulc(0xc49a62, (w ? .42 : .62 + n * .30) * d), GLOW); } for (const [x, y0, l] of [[9, 12, 30], [17, 26, 22], [28, 8, 18], [35, 38, 20], [49, 10, 34], [57, 24, 26]]) for (let i = 0; i < l; i++) p.put(x + (hash2(x, i >> 2, 3) > .8 ? 1 : 0), y0 + i, mulc(0x9a7444, .62), GLOW); });
T('tv', p => { p.fill(0x1a1c20); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const n = hash2(x, y, 17), b = noise2(x / 22, y / 5, 4); p.put(x, y, mulc(0xc8ccc8, .22 + n * .55 + (b > .62 ? .22 : 0)), GLOW); } });
T('panel_ctrl', p => { p.fill(0x7d8a86).grain(.04, 3); p.frame(0, 0, 64, 64, 0x4c5654); const r = rng(5); for (let y = 6; y < 30; y += 8) for (let x = 5; x < 60; x += 7) { p.rect(x, y, 4, 4, 0x2b3130); const on = r(); p.rect(x + 1, y + 1, 2, 2, on > .6 ? 0xff6a4a : on > .3 ? 0x8dff9a : 0x3a4442, on > .3 ? GLOW : 255); } for (const cx of [14, 32, 50]) { p.disc(cx, 42, 7, 0x20282a); p.disc(cx, 42, 6, 0xe8e2cc); p.line(cx, 42, cx + 3, 38, 0xc23a2c); } for (let x = 6; x < 60; x += 9) { p.rect(x, 54, 5, 6, 0x2b3130); p.rect(x + 1, 55, 3, 2, 0xd9d4c4); } });
T('radio_set', p => { p.fill(0x6b4a34).grain(.06, 4); p.frame(0, 0, 64, 64, 0x3f2a1d); p.rect(5, 6, 34, 40, 0xc9b48a); for (let y = 8; y < 45; y += 3) p.rect(6, y, 32, 1, 0x9a8560); p.rect(43, 8, 16, 10, 0xffd98a, GLOW); p.rect(50, 8, 1, 10, 0xc23a2c, GLOW); p.disc(51, 28, 5, 0x2b2320); p.disc(51, 41, 5, 0x2b2320); p.put(51, 25, 0xe8dcc0); p.put(54, 41, 0xe8dcc0); p.rect(5, 51, 54, 7, 0xe8dcc0); for (let x = 7; x < 58; x += 6) p.rect(x, 52, 4, 5, 0x57493c); });
T('gauges', p => { p.fill(0x23252b); for (const [cx, r] of [[18, 15], [48, 11]]) { p.disc(cx, 32, r + 1, 0x8c9098); p.disc(cx, 32, r, 0xf2ecd6, GLOW); for (let i = 0; i < 9; i++) { const a = 2.4 + i / 8 * 4.6; p.put(cx + Math.cos(a) * (r - 3), 32 + Math.sin(a) * (r - 3), 0x2b2b2b, GLOW); p.put(cx + Math.cos(a) * (r - 2), 32 + Math.sin(a) * (r - 2), 0x2b2b2b, GLOW); } } });
T('clock', p => { p.clear(); p.disc(32, 32, 30, 0x5a4030); p.disc(32, 32, 26, 0xf2ecd6); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; p.disc(32 + Math.cos(a) * 22, 32 + Math.sin(a) * 22, i % 3 ? 1.1 : 2, 0x2b2b2b); } });
T('calendar', p => { p.fill(0xf0ead8); p.rect(0, 0, 64, 16, 0xb8322c); p.ctext('ДЕКАБРЬ', 32, 5, 0xf6f0e2); for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) { const n = r * 7 + c + 1; if (n > 31) continue; const x = 4 + c * 8, y = 20 + r * 8; p.rect(x, y, 5, 5, c > 4 ? 0xd98a72 : 0xb9b2a0); if (n < 25) p.line(x, y, x + 5, y + 5, 0x3a3f4c); if (n === 31) p.frame(x - 2, y - 2, 9, 9, 0xb8322c); } });
T('map_wall', p => { p.fill(0xe6dcbc).blotch(0xdacfae, .4, 12, 261); for (let i = 0; i < 5; i++) { const r = 5 + i * 4; for (let a = 0; a < 160; a++) p.put(18 + Math.cos(a / 160 * 6.283) * r * 1.1, 24 + Math.sin(a / 160 * 6.283) * r * .8, 0xb9a67c); } p.rect(0, 0, 40, 9, 0x9ab8c8); for (let x = 2; x < 62; x++) { const y = 46 - Math.round(x * .45 + Math.sin(x / 7) * 3); p.put(x, y, 0xb8322c); p.put(x, y + 1, 0xb8322c); } p.disc(22, 36, 2, 0x2a3760); p.disc(48, 24, 2, 0x2a3760); p.frame(0, 0, 64, 64, 0x6b4a34); p.frame(1, 1, 62, 62, 0x8a6446); });
T('poster_a', p => { p.fill(0xe8dcc0); p.rect(3, 3, 58, 40, 0x27406a); for (let i = 0; i < 12; i++) { const a = Math.PI + i / 11 * Math.PI; p.line(32, 43, 32 + Math.cos(a) * 40, 43 + Math.sin(a) * 40, 0x35558a); } p.disc(32, 40, 13, 0xf0b048); p.rect(3, 36, 58, 7, 0xe8eef6); p.rect(18, 26, 14, 10, 0xb8322c); p.rect(32, 29, 8, 7, 0xe8dcc0); p.disc(22, 37, 3, 0x1a1a20); p.disc(36, 37, 3, 0x1a1a20); p.ctext('ДОВЕЗЁМ!', 32, 49, 0xb8322c); });
T('poster_b', p => { p.fill(0xd8d2c0); p.rect(3, 3, 58, 44, 0x1f4a44); p.disc(44, 14, 6, 0xf4e4bc); p.disc(41, 12, 6, 0x1f4a44); for (let i = 0; i < 5; i++) { const x = 8 + i * 11; for (let k = 0; k < 14; k++) p.rect(x - (k >> 1) + 4, 22 + k, (k | 1), 1, 0x2f6e58); p.rect(x + 3, 36, 3, 5, 0x4a3426); } p.rect(3, 41, 58, 6, 0xe4ecf4); p.ctext('БЕРЕГИ', 32, 48, 0x1f4a44); p.ctext('ТИШИНУ', 32, 56, 0x1f4a44); });
T('poster_c', p => { p.fill(0xb8322c); p.frame(2, 2, 60, 60, 0xf4e4bc); p.disc(32, 26, 15, 0xf4e4bc); p.rect(24, 20, 16, 11, 0xb8322c); p.line(24, 20, 32, 27, 0xf4e4bc); p.line(40, 20, 32, 27, 0xf4e4bc); p.ctext('ПИШИТЕ', 32, 44, 0xf4e4bc); p.ctext('ЧАЩЕ', 32, 53, 0xf4e4bc); });
T('painting', p => { p.fill(0x8a6446); p.rect(5, 5, 54, 54, 0xe0a070); p.gradV(5, 5, 54, 30, [0x4a5a8c, 0xb5719a, 0xf0a860]); p.disc(32, 33, 7, 0xfbe0a0); p.rect(5, 35, 54, 24, 0x6a86a8); for (let y = 36; y < 58; y += 3) p.rect(26 - (y & 3), y, 12 + (y & 3) * 2, 1, 0xf7c880); p.rect(12, 24, 3, 14, 0x23303a); p.rect(9, 30, 9, 3, 0x23303a); });
// портрет в рамке: кот в форменной кепке, пёс и машина
T('photo_sem', p => { p.fill(0x3f342b); p.rect(4, 4, 56, 56, 0xb7a884); for (let y = 4; y < 38; y++) for (let x = 4; x < 60; x++) p.put(x, y, mixc(0xc9bb98, 0x9c8d6c, y / 40 + (bayer(x, y) - .5) * .3)); p.rect(4, 38, 56, 22, 0xd3c7a6); p.rect(34, 26, 22, 13, 0x7a6f59); p.rect(38, 19, 12, 8, 0x8c8068); p.rect(40, 21, 8, 5, 0x5c5342); p.disc(39, 40, 4, 0x3f372c); p.disc(52, 40, 4, 0x3f372c); p.rect(14, 34, 14, 20, 0x5f5544); p.disc(21, 25, 8, 0x74684f); p.rect(13, 14, 16, 5, 0x453d31); p.rect(12, 18, 18, 2, 0x2f2920); for (const [x, s] of [[14, -1], [27, 1]]) for (let k = 0; k < 6; k++) p.rect(x + (s < 0 ? 0 : -k + 1), 12 + k - 1, k * .8 + 1 | 0, 1, 0x74684f); p.rect(17, 24, 3, 2, 0x1f1a14); p.rect(23, 24, 3, 2, 0x1f1a14); p.rect(20, 28, 3, 2, 0x4a3f30); p.rect(18, 29, 7, 3, 0xb0a283); p.rect(30, 46, 9, 7, 0xa08d68); p.disc(39, 45, 3.6, 0xa89570); p.rect(37, 40, 2, 3, 0x8a7852); p.rect(41, 45, 2, 2, 0x2a231a); p.frame(0, 0, 64, 64, 0x2c241d); p.frame(2, 2, 60, 60, 0x6b5a46); });
T('photo', p => { p.fill(0x5a4030); p.rect(5, 5, 54, 54, 0xcab890); p.rect(5, 38, 54, 21, 0xe6dabc); p.rect(14, 22, 34, 18, 0x9a8a68); for (let k = 0; k < 10; k++) p.rect(12 + k * 2, 22 - k, 38 - k * 4, 1, 0x7a6c52); p.rect(21, 28, 6, 6, 0xf0e4c4); p.rect(35, 28, 6, 6, 0xf0e4c4); for (const [x, h] of [[18, 14], [27, 16], [36, 12], [45, 15]]) { p.rect(x, 54 - h, 5, h, 0x6a5c46); p.disc(x + 2.5, 52 - h, 2.6, 0x9a8a68); p.rect(x, 48 - h, 1, 3, 0x9a8a68); p.rect(x + 4, 48 - h, 1, 3, 0x9a8a68); } });
T('board_cork', p => { p.fill(0xb58a5c).blotch(0xa87e52, .5, 6, 271).speck(0x7a5838, .08, 5).speck(0xd0a878, .08, 6); p.frame(0, 0, 64, 64, 0x6b4a34); p.frame(1, 1, 62, 62, 0x8a6446); for (const [x, y, w, h, c] of [[6, 6, 18, 22, 0xf4efe0], [28, 8, 14, 18, 0xf0e2b8], [45, 5, 13, 24, 0xf4efe0], [8, 34, 24, 14, 0xe4eaf0], [36, 33, 20, 24, 0xf4efe0], [10, 51, 16, 8, 0xf0c8b0]]) { p.rect(x, y, w, h, c); p.rect(x, y + h, w, 1, 0x8a6844); for (let k = y + 4; k < y + h - 2; k += 3) p.rect(x + 2, k, w - 5, 1, 0x8a8c94); p.rect(x + (w >> 1), y, 2, 2, 0xc93a2e); } });
/* ---------- серый посёлок две тысячи семнадцатого ---------- */
// пластиковое окно: белая рама, две створки, снаружи жестяной отлив
const pvc = (c1, c2, st, o = {}) => p => { p.fill(0x8c8e90); p.rect(3, 3, 58, 55, 0xe9ebec); p.rect(7, 7, 50, 47, 0x2c3036); curtains(p, 8, 8, 48, 45, c1, c2, st); if (o.blind) for (let y = 8; y < 8 + o.blind; y += 2) p.rect(8, y, 48, 1, o.bc || 0xb9bcbe, GLOW); const m = o.m || 32; p.rect(m - 3, 5, 6, 51, 0xe9ebec); p.rect(m, 6, 1, 49, 0x9da2a6); p.frame(7, 7, 50, 47, 0xb4b8bb); if (o.fr) p.rect(m + 3, 17, 57 - m - 3, 3, 0xe9ebec); p.rect(m + 1, 28, 2, 6, 0x7c8186); if (o.pot) { flower(p, 13, 53); flower(p, 44, 53); } p.rect(1, 57, 62, 3, 0xc3c7ca); p.rect(1, 56, 62, 2, 0xf4f8fd); p.rect(1, 60, 62, 4, 0x85888b); };
T('win_pvc', pvc(0xd9d6cc, 0xb4b0a4, 0, { m: 36 })); T('win_pvc_b', pvc(0xc9c4b4, 0x9c968a, 1, { m: 26, blind: 22 })); T('win_pvc_c', pvc(0xb9b4a8, 0x8c8478, 0, { m: 40, fr: 1, pot: 1 }));
// остеклённый балкон: снизу сайдинг, сверху створки; второй — самодельный, из старых деревянных рам
T('balk_pvc', p => { p.fill(0xc6c9cb); for (let y = 34; y < 64; y += 5) { p.rect(0, y, 64, 1, 0x8d9194); p.rect(0, y + 1, 64, 1, 0xdadcde); } p.rect(0, 3, 64, 29, 0xe4e6e7); for (let i = 0; i < 4; i++) { p.rect(2 + i * 16, 5, 13, 25, 0x3a4149, GLOW); for (let y = 5; y < 30; y++) for (let x = 0; x < 13; x++) if ((x + y) % 11 < 3) p.put(2 + i * 16 + x, y, 0x59636c, GLOW); } p.rect(3, 18, 9, 11, 0x6c6358, GLOW); p.rect(37, 14, 7, 15, 0x5a5650, GLOW); p.rect(0, 0, 64, 3, 0x9ea2a5); p.rect(0, 32, 64, 2, 0x7b7f82); });
T('balk_wood', p => { p.fill(0x87847c); for (let x = 0; x < 64; x += 8) p.rect(x, 32, 1, 32, 0x5c5a54); p.blotch(0x6e6a62, .2, 8, 77); p.rect(0, 3, 64, 28, 0x9a958a); for (let i = 0; i < 5; i++) { p.rect(1 + i * 13, 5, 10, 24, 0x2f3338, GLOW); p.rect(1 + i * 13, 14, 10, 1, 0x9a958a); for (let y = 5; y < 29; y++) if (hash2(i, y, 3) > .7) p.put(3 + i * 13, y, 0x59636c, GLOW); } p.rect(14, 16, 10, 13, 0x7a6a56, GLOW); p.rect(41, 20, 9, 9, 0x55504a, GLOW); p.rect(0, 0, 64, 3, 0x5f5c56); p.rect(0, 30, 64, 3, 0x4e4c47); });
T('silicate', p => { p.fill(0x8a8b8b); for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) { const x = c * 8 - (r & 1) * 4, t = .88 + hash2(c & 7, r, 18) * .18; p.rect(x, r * 4, 7, 3, mulc(0xb9bab8, t)); } p.blotch(0x9b9c9b, .16, 12, 7).speck(0x6f7070, .02, 3); });
// новая железная дверь и подъездная с домофоном
T('door_new', p => { p.fill(0x4b4a4a).grain(.05, 6); p.frame(0, 0, 64, 64, 0x2b2b2d); p.rect(2, 2, 60, 1, 0x7c7b79); for (const [x, y, w, h] of [[10, 7, 44, 20], [10, 33, 44, 24]]) { p.frame(x, y, w, h, 0x323234); p.frame(x + 1, y + 1, w - 2, h - 2, 0x6a6967); } p.disc(32, 17, 2.2, 0xb9a878); p.rect(51, 29, 8, 3, 0xc3c5c7); p.rect(53, 26, 4, 10, 0x8f9193); p.rect(54, 38, 2, 3, 0x1b1b1d); p.rect(0, 62, 64, 2, 0xd9dfe6); });
T('door_dom', p => { p.fill(0x57534e).blotch(0x4b4843, .4, 12, 8).grain(.05, 5); p.frame(0, 0, 64, 64, 0x2e2d2b); p.frame(5, 4, 54, 56, 0x6d6963); p.rect(46, 24, 12, 16, 0xa9abad); p.rect(48, 26, 8, 3, 0x2a3a30, GLOW); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) p.rect(48 + i * 3, 31 + j * 3, 2, 2, 0x4b4d50); p.rect(38, 22, 3, 22, 0xb9bbbd); const r = rng(12); for (let i = 0; i < 9; i++) p.rect(r.int(8, 28), r.int(9, 46), r.int(5, 10), r.int(5, 8), [0xd6d3ca, 0xc4c2b8, 0xb7b9b2][i % 3]); p.rect(0, 60, 64, 4, 0x8c8a86); });
T('notice', p => { p.fill(0x6a665e); p.rect(2, 2, 60, 60, 0x837d71); const r = rng(31); for (let i = 0; i < 16; i++) { const x = r.int(3, 48), y = r.int(3, 46), w = r.int(9, 14), h = r.int(10, 15); p.rect(x, y, w, h, [0xd9d7cf, 0xc9c7bb, 0xbfc4c6, 0xd2ccb8][i & 3]); p.rect(x + 2, y + 2, w - 4, 2, 0x3a3a3c); for (let k = 5; k < h - 1; k += 2) p.rect(x + 1, y + k, w - 3, 1, 0x8f8d87); } });
T('cond', p => { p.fill(0xcfd1d2); p.frame(0, 0, 64, 64, 0x9a9d9f); p.disc(26, 32, 22, 0x4c5054); for (let r = 6; r < 22; r += 4) for (let a = 0; a < 90; a++) p.put(26 + Math.cos(a / 14.3) * r, 32 + Math.sin(a / 14.3) * r, 0x8d9194); p.disc(26, 32, 4, 0xb4b7b9); for (let y = 8; y < 58; y += 4) p.rect(52, y, 9, 1, 0x9a9d9f); p.speck(0x9c8a78, .03, 5); });
// витрина ларька: стекло, полки, ценники, наклейка с часами работы
T('vitrina', p => { p.fill(0xdfe1e2); p.rect(2, 2, 60, 60, 0x23282c); const r = rng(8); for (let k = 0; k < 4; k++) { const y = 4 + k * 14; p.rect(3, y + 12, 58, 1, 0xb9bcbe, GLOW); for (let x = 4; x < 60;) { const w = r.int(3, 7), h = r.int(5, 11); p.rect(x, y + 12 - h, w - 1, h, r.pick([0xb8b4a8, 0x8f959a, 0xa8a090, 0x6f757a, 0xc9c7bd, 0x9a8a78]), GLOW); p.rect(x, y + 13, 3, 1, 0xe8e4b0, GLOW); x += w; } } p.rect(31, 2, 2, 60, 0xdfe1e2); p.rect(40, 24, 13, 15, 0xe4e2da); for (let i = 0; i < 5; i++) p.rect(42, 26 + i * 2, 9, 1, 0x4c4c4e); });
T('ad_wall', p => { p.fill(0x55595c); p.rect(1, 1, 62, 62, 0x3c4043); p.ctext('24', 32, 10, 0xd6d3c8, 3); p.rect(8, 34, 48, 1, 0x8f9396); p.ctext('ДОСТАВКА', 32, 38, 0xc9c6bb); p.ctext('ДО ДВЕРИ', 32, 48, 0x9da1a4); });
T('car_grill', p => { p.fill(0x1c1e20); for (let y = 6; y < 58; y += 7) p.rect(2, y, 60, 2, 0x4b4f53); p.rect(0, 0, 64, 3, 0x8f9396); p.disc(32, 30, 7, 0xa9adb0); p.disc(32, 30, 4.5, 0x3a3d40); });
T('paper', p => { p.fill(0xf0e9d6).blotch(0xe6dec8, .4, 12, 281); for (let y = 10; y < 58; y += 5) p.rect(6, y, 40 + (y * 7 % 13), 1, 0x6d6a72); });
T('icebox', p => { p.fill(0xe8ecee).grain(.03, 3); p.rect(0, 22, 64, 2, 0x9aa4aa); p.rect(52, 8, 3, 10, 0x9aa4aa); p.rect(52, 30, 3, 16, 0x9aa4aa); p.frame(0, 0, 64, 64, 0xb8c0c4); });
T('vent', p => { p.fill(0x5b616b); for (let y = 4; y < 62; y += 6) { p.rect(4, y, 56, 3, 0x2b2e35); p.rect(4, y + 3, 56, 1, 0x8a919d); } p.frame(0, 0, 64, 64, 0x3a3e46); });
T('grate', p => { p.clear(); for (let i = 0; i < 64; i += 8) { p.rect(i, 0, 2, 64, 0x6a707a); p.rect(0, i, 64, 2, 0x6a707a); } });
T('mesh', p => { p.clear(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if ((x + y) % 8 === 0 || (x - y + 64) % 8 === 0) p.put(x, y, 0xa3aab4); p.rect(0, 0, 64, 2, 0x8a919d); p.rect(0, 62, 64, 2, 0x8a919d); });
T('rope_net', p => { p.clear(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if ((x + y) % 16 < 2 || (x - y + 64) % 16 < 2) p.put(x, y, 0xd9c68a); });
T('fence', p => { p.clear(); for (let c = 0; c < 8; c++) { const x = c * 8 + 1, h = 4 + (c & 1) * 3; for (let y = h; y < 64; y++) for (let i = 0; i < 6; i++) if (y - h >= Math.abs(i - 2.5) - .5) p.put(x + i, y, mulc(0xd8d4ca, [.8, 1, 1.04, 1, .95, .75][i] * (1 + (hash2(x + i, y >> 3, 4) - .5) * .12))); for (let i = 0; i < 6; i++) if (hash2(c, i, 6) > .3) p.put(x + i, h + Math.max(0, Math.floor(Math.abs(i - 2.5))), 0xf4f8fd); } p.rect(0, 18, 64, 4, 0xa8a49a); p.rect(0, 46, 64, 4, 0xa8a49a); });
T('fence_iron', p => { p.clear(); for (let x = 3; x < 64; x += 8) { p.rect(x, 6, 2, 58, 0x3c4350); p.rect(x - 1, 3, 4, 3, 0x5a6270); } p.rect(0, 12, 64, 2, 0x3c4350); p.rect(0, 52, 64, 2, 0x3c4350); for (let x = 7; x < 64; x += 16) for (let a = 0; a < 24; a++) p.put(x + 4 + Math.cos(a / 24 * 6.283) * 6, 32 + Math.sin(a / 24 * 6.283) * 6, 0x3c4350); });
T('lamp_glass', p => p.fill(0xfff0c0, GLOW));
T('glow_white', p => p.fill(0xf4f8ff, GLOW));
T('glow_red', p => p.fill(0xb8583a, GLOW));
T('glow_amber', p => p.fill(0xf0b458, GLOW));
T('glow_green', p => p.fill(0xb0a070, GLOW));
T('glow_blue', p => p.fill(0x8e9498, GLOW));
T('headlight', p => { p.clear(); p.disc(32, 32, 31, 0xb9bdc4); p.disc(32, 32, 27, 0xfff3cc, GLOW); p.disc(32, 32, 14, 0xffffff, GLOW); for (let x = 8; x < 56; x += 6) p.rect(x, 10, 1, 44, 0xffe9a8, GLOW); });
T('taillight', p => { p.fill(0x3a3d45); p.rect(6, 6, 52, 34, 0xc8402c, GLOW); p.rect(6, 42, 52, 16, 0xd8944c, GLOW); });
T('grille', p => { p.fill(0xd7d2c2); for (let x = 6; x < 60; x += 7) { p.rect(x, 8, 4, 48, 0x24262c); p.rect(x + 4, 8, 1, 48, 0xf0ecdc); } p.frame(1, 3, 62, 58, 0xa8a496); });
T('truck_paint', p => { p.fill(0xe8e8e8).blotch(0xdedede, .5, 20, 291).grain(.02, 6); for (let y = 44; y < 64; y++) for (let x = 0; x < 64; x++) if ((y - 40) / 40 + (noise2(x / 5, y / 5, 3) - .5) * .5 > bayer(x, y) * .7 + .1) p.put(x, y, 0xb9bfca); });
T('truck_door', p => { p.fill(0xe8e8e8).blotch(0xdedede, .5, 20, 293); p.frame(2, 2, 60, 60, 0x9d9d9d); p.frame(3, 3, 58, 58, 0xf8f8f8); p.rect(44, 14, 12, 3, 0x77777a); p.rect(44, 13, 12, 1, 0xffffff); for (let y = 48; y < 64; y++) for (let x = 0; x < 64; x++) if (hash2(x, y, 4) < (y - 46) / 20) p.put(x, y, 0xc4c9d2); });
T('truck_sign', p => { p.fill(0x34383c); p.rect(0, 20, 64, 24, 0x3c3a34, GLOW); p.frame(0, 20, 64, 24, 0x8d8468); p.ctext('ПОЧТА', 32, 28, 0xffe2a4, 1, GLOW); });
T('radio_face', p => { p.fill(0x24262c); p.frame(1, 14, 62, 36, 0x5a5f6a); p.rect(14, 19, 36, 12, 0x7a4c1c, GLOW); p.rect(15, 20, 34, 10, 0xc88a3c, GLOW); for (let x = 17; x < 48; x += 3) p.rect(x, 20, 1, x % 2 ? 4 : 2, 0x4a2c10, GLOW); p.rect(34, 20, 1, 10, 0x8a2418, GLOW); p.disc(8, 25, 4, 0xb8b0a0); p.disc(56, 25, 4, 0xb8b0a0); for (let x = 13; x < 50; x += 8) p.rect(x, 37, 6, 6, 0xb8b0a0); });
// эмблема: сизый голубь с письмом; краска местами облезла
T('pigeon', p => { p.clear(); p.disc(32, 32, 27, 0x4a5258); p.disc(32, 32, 25, 0xb9b2a2); p.oval(28, 37, 15, 10, 0x6b757d); for (let i = 0; i < 9; i++) p.rect(7 + i, 38 + (i >> 1), 7, 5, i < 3 ? 0x3d4349 : 0x5b646b); p.oval(38, 28, 7, 11, 0x515b60); p.disc(41, 20, 6, 0x59646b); p.rect(46, 20, 5, 2, 0x3a3935); p.put(42, 18, 0xd8a24a); p.put(43, 18, 0x1c1a18); p.oval(24, 36, 11, 7, 0x89939a); p.line(18, 32, 24, 43, 0x363c41); p.line(19, 32, 25, 43, 0x363c41); p.line(24, 31, 30, 42, 0x363c41); p.line(25, 31, 31, 42, 0x363c41);
  p.rect(47, 23, 12, 8, 0xe6e0d0); p.line(47, 23, 52, 27, 0x8b8578); p.line(58, 23, 53, 27, 0x8b8578); p.rect(29, 46, 1, 5, 0x7a544a); p.rect(34, 46, 1, 5, 0x7a544a); for (let y = 6; y < 59; y++) for (let x = 6; x < 59; x++) if (p.get(x, y) && Math.hypot(x - 32, y - 32) < 27 && noise2(x / 4, y / 4, 31) + noise2(x / 9, y / 9, 7) * .6 > 1.24) p.put(x, y, 0x5a4a40); });
// ржавчина поверх краски: прозрачная картинка, край рваный, сверху потёки
T('truck_rust', p => { p.clear(); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const n = noise2(x / 6, y / 6, 71) * .7 + noise2(x / 2.4, y / 2.4, 72) * .3, k = n + (y - 40) / 62; if (k > .74) p.put(x, y, [0x6b4632, 0x57382a, 0x7d5238, 0x4a332a][(hash2(x, y, 5) * 4) | 0]); else if (k > .69) p.put(x, y, 0x8d8d8a); } for (let i = 0; i < 7; i++) { const x = 4 + i * 9 + (i * 5 % 4), h = 6 + (i * 13 % 14); for (let y = 0; y < h; y++) if (hash2(x, y, 8) < 1 - y / h * .7) p.put(x, 30 + (i * 7 % 9) + y, 0x6b4a38); } });
T('plate', p => { p.clear(); p.rect(0, 18, 64, 28, 0xf6f6f2); p.frame(0, 18, 64, 28, 0x24262c); p.ctext('ВР-48-СТ', 32, 28, 0x1a1c22); });
T('dash', p => { p.fill(0x2b2d34).grain(.06, 4); p.rect(0, 0, 64, 3, 0x43464f); });
T('seat', p => { p.fill(0x5c4038).grain(.06, 4); for (let x = 0; x < 64; x += 12) p.rect(x, 0, 1, 64, 0x47241f); p.rect(0, 0, 64, 3, 0x8a5048); });
T('stamp_floor', p => { p.fill(0x3b3e46).each((x, y, c) => ((x & 7) < 2) !== ((y & 7) < 2) ? 0x50545e : c); });

/* ---------- лето на 48-й версте ---------- */
T('grass', p => { p.fill(0x6f9a48).blotch(0x638c40, .5, 12, 401).blotch(0x86ac56, .3, 8, 403); for (let i = 0; i < 260; i++) { const x = Math.floor(hash2(i, 1, 40) * 64), y = Math.floor(hash2(i, 2, 40) * 64); p.set(x, y, 0x9cc062); p.set(x, y + 1, 0x567d38); } });
T('grass_flowers', p => { p.fill(0x6f9a48).blotch(0x638c40, .5, 12, 401).blotch(0x86ac56, .3, 8, 403); for (let i = 0; i < 200; i++) { const x = Math.floor(hash2(i, 1, 41) * 64), y = Math.floor(hash2(i, 2, 41) * 64); p.set(x, y, 0x9cc062); p.set(x, y + 1, 0x567d38); } for (let i = 0; i < 26; i++) { const x = Math.floor(hash2(i, 3, 41) * 64), y = Math.floor(hash2(i, 4, 41) * 64), c = [0xf6f2e6, 0xf2c94c, 0xd98ab0, 0x7f9ce0][i & 3]; p.set(x, y, c); p.set(x + 1, y, c); p.set(x, y + 1, c); p.set(x + 1, y + 1, 0xf0b030); } });
T('road_dirt', p => { p.fill(0xb49a6e).blotch(0xa68b60, .5, 12, 411).blotch(0xc6ae82, .3, 10, 412); for (const cx of [40, 88]) for (let y = 0; y < 128; y++) { const o = Math.round(Math.sin(y / 128 * Math.PI * 4 + cx) * 2); for (let i = -8; i <= 8; i++) { const d = Math.abs(i) / 8; if (d + bayer(cx + i, y) * .5 < 1.05) p.put(cx + i + o, y, d < .7 ? 0x98805a : 0xa58d64); } } for (let y = 0; y < 128; y++) for (let k = 0; k < 12; k++) if (hash2(k, y, 13) < .95 - k * .08) { p.put(k, y, 0x7fa050); p.put(127 - k, y, 0x7fa050); } for (let y = 0; y < 128; y++) for (let k = 58; k < 70; k++) if (hash2(k, y, 19) < .5) p.put(k, y, 0x86a656); }, 128);
T('leaves', p => { p.clear(); const r = rng(5); for (let i = 0; i < 9; i++) p.line(32, 63, 32 + r.range(-20, 20), r.range(6, 30), 0x8a7a68); for (let y = 0; y < 60; y++) for (let x = 0; x < 64; x++) { const d = Math.hypot((x - 32) / 30, (y - 28) / 28) + (noise2(x / 5, y / 5, 8) - .5) * .7; const n = hash2(x >> 1, y >> 1, 4); if (d < .95 && n > .24) p.put(x, y, n > .8 ? 0xb6d36a : n > .5 ? 0x86b04c : 0x5f8a3a); } });
T('tall_grass', p => { p.clear(); const r = rng(17); for (let i = 0; i < 40; i++) { let x = r.int(4, 59), h = r.int(16, 50); const dx = r.range(-.25, .25), c = r.pick([0x7fa84c, 0x94bc5c, 0x6a9040]); for (let k = 0; k < h; k++) p.put(Math.round(x + dx * k), 63 - k, k > h - 6 ? 0xc8d080 : c); if (r.chance(.3)) p.disc(Math.round(x + dx * h), 63 - h, 2, r.pick([0xf6f2e6, 0xe08ab0, 0xf2c94c])); } });
T('bell', p => { p.fill(0x4a4e58); p.disc(32, 32, 14, 0xb8a060); p.disc(32, 32, 11, 0xe0c878); p.disc(32, 32, 4, 0x3a3428); });
T('mandarin', p => { p.fill(0xf08a2c); p.speck(0xd87420, .1, 3); p.speck(0xffb060, .05, 4); });

/* ---------- коты: шерсть и морды, 4 кадра 32×32 (обычное, говорит, моргает, щурится) ---------- */
for (const k in CATS) { T('cat_fur_' + k, p => { p.blit(catFur(CATS[k]), 0, 0); }); T('cat_face_' + k, p => { for (let i = 0; i < 4; i++) p.blit(catFace(CATS[k], i === 1, i === 2, i === 3), (i & 1) * 32, (i >> 1) * 32); }); }
T('dog_face', p => { // лайка: 4 кадра
  for (let k = 0; k < 4; k++) { const ox = (k & 1) * 32, oy = (k >> 1) * 32; p.rect(ox, oy, 32, 32, 0xd9a566); p.rect(ox + 8, oy + 10, 16, 22, 0xf4ecdc); p.rect(ox + 13, oy, 6, 12, 0xf4ecdc); p.rect(ox, oy, 8, 9, 0x8a5a34); p.rect(ox + 24, oy, 8, 9, 0x8a5a34);
    for (const x of [6, 22]) { if (k === 2) p.rect(ox + x, oy + 13, 4, 1, 0x2a1c14); else { p.rect(ox + x, oy + 11, 4, 4, 0x2a1c14); p.put(ox + x + 1, oy + 11, 0xffffff); } p.rect(ox + x, oy + 8, 4, 1, 0xf4ecdc); }
    p.rect(ox + 12, oy + 18, 8, 5, 0x241a18); p.rect(ox + 13, oy + 18, 3, 1, 0x6a5a58); p.rect(ox + 15, oy + 23, 2, 3, 0x241a18);
    if (k === 1 || k === 3) { p.rect(ox + 11, oy + 26, 10, 5, 0x4a1c1c); p.rect(ox + 13, oy + 27, 6, 5, 0xe07a78); } else { p.rect(ox + 11, oy + 26, 4, 1, 0x241a18); p.rect(ox + 17, oy + 26, 4, 1, 0x241a18); } } });
T('dog_fur', p => { p.fill(0xd9a566); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) p.put(x, y, mulc(y < 26 ? 0xc28a4e : y < 44 ? 0xdcab70 : 0xf0e4cc, .84 + hash2(x >> 1, y, 6) * .28)); });

/* ---------- вывески ---------- */
const sign = (lines, bg, fg, border, opt = {}) => p => { // 128×128, рабочая полоса сверху h
  const h = opt.h || 32; p.fill(bg); for (let k = 0; k < 128 / h; k++) { const y0 = k * h; p.rect(0, y0, 128, h, bg); p.frame(1, y0 + 1, 126, h - 2, border); const sc = opt.scale || (lines.length === 1 && textWidth(lines[0]) * 2 <= 120 ? 2 : 1); const lh = 8 * sc + 2; let y = y0 + Math.round((h - lh * lines.length + 2) / 2); for (const l of lines) { p.ctext(l, 64, y, fg, sc, opt.glow ? GLOW : 255); y += lh; } if (opt.snow !== false) for (let x = 0; x < 128; x++) if (hash2(x >> 1, 1, k + 2) > .35) p.put(x, y0, 0xf4f8fd); if (opt.post) opt.post(p, y0); }
};
T('sign_ferry', sign(['Почты нет.', 'Ждём. 21.06.87'], 0xf0e9d6, 0x23252d, 0x8a8f94, { snow: false }));
T('sign_kiosk', sign(['СОЮЗПЕЧАТЬ'], 0x5a6268, 0xb8b2a2, 0x7a7f80));
T('sign_pochta', sign(['ПОЧТА №47'], 0x27508c, 0xf4f4f0, 0xf0c860, { glow: 1 }));
T('sign_apteka', sign(['АПТЕКА'], 0x2c5a48, 0xeef4ee, 0x9ab8a8, { glow: 1 }));
T('sign_svyaz', sign(['СВЯЗЬ'], 0x3a3f46, 0xf0e6d8, 0xa09a90, { glow: 1 }));
T('sign_zoo', sign(['ЗООТОВАРЫ'], 0x4f4a3c, 0xf2ead2, 0xa8a088, { glow: 1 }));
T('sign_hoz', sign(['ХОЗТОВАРЫ'], 0x33414e, 0xeef0f2, 0x93a0ab, { glow: 1 }));
T('sign_cvety', sign(['ЦВЕТЫ 24'], 0x54404c, 0xf6eaf0, 0xa8929e, { glow: 1 }));
T('sign_produkty', sign(['ПРОДУКТЫ'], 0x9a2f28, 0xfff0c8, 0xf0c860, { glow: 1 }));
T('sign_stolovaya', sign(['СЕВЕРЯНКА'], 0x1f5d60, 0xffe2a0, 0x72c2ae, { glow: 1 }));
T('sign_stolovaya2', sign(['СТОЛОВАЯ','горячее · чай · пироги'], 0xe8dcc0, 0x1f5d60, 0x1f5d60));
T('sign_dk', sign(['КЛУБ «МЕТЕЛЬ»','кино · танцы · шахматы'], 0x5a2c4a, 0xffd9a0, 0xc88aa8, { glow: 1 }));
T('sign_azs', sign(['АЗС'], 0xe8e4d8, 0xc23a2c, 0xc23a2c, { glow: 1 }));
T('sign_garage', sign(['ГАРАЖ', 'ремонт · тюнинг · чай'], 0x3a3d45, 0xf0c860, 0xf0c860));
T('sign_kotel', sign(['КОТЕЛЬНАЯ'], 0x4a4e58, 0xe8e4d8, 0x8a8f9a));
T('sign_med', sign(['МЕДПУНКТ'], 0xeef2f0, 0xc23a2c, 0xc23a2c));
T('sign_halt', sign(['КМ 31'], 0xe8e4d8, 0x23252d, 0x23252d));
T('sign_mill', sign(['ЛЕСОПИЛКА'], 0x7a5036, 0xf4e4bc, 0x4a3020));
T('sign_dachi', sign(['ДАЧИ','«ПОДСНЕЖНИК»'], 0x3a6e52, 0xf4f4f0, 0xa6cc9a));
T('sign_meteo', sign(['МЕТЕОСТАНЦИЯ', '«Ветреная»'], 0xe8e4d8, 0x27508c, 0x27508c));
T('sign_mayak', sign(['МАЯК'], 0xf0f0ea, 0xb8322c, 0xb8322c));
T('sign_pristan', sign(['ПРИСТАНЬ'], 0x27508c, 0xf4f4f0, 0xa9c0e0));
T('sign_kordon', sign(['КОРДОН', 'лес беречь!'], 0x26503c, 0xf4e4bc, 0x8d9a50));
T('sign_kamerton', sign(['ОБЪЕКТ', '«КАМЕРТОН»'], 0x8a8f94, 0x23252d, 0x3c3f47));
T('sign_closed', sign(['ПРОЕЗД ЗАКРЫТ', 'перевал занесло'], 0xf0c040, 0x1a1a20, 0x1a1a20));
T('sign_end', sign(['ДОРОГИ ДАЛЬШЕ', 'НЕТ'], 0xf0efe8, 0xb8322c, 0xb8322c));
T('sign_secret', sign(['ЗАПРЕТНАЯ ЗОНА', 'посторонним в.'], 0xf0efe8, 0xb8322c, 0xb8322c));
T('sign_kromka', sign(['КРОМКА'], 0xf4f4f0, 0x23252d, 0x23252d));
T('sign_zavet', sign(['ЗАВЕТНАЯ'], 0xf4f4f0, 0x23252d, 0x23252d));
T('sign_ice', sign(['ЗИМНИК', 'скорость 40'], 0x27508c, 0xf4f4f0, 0xf4f4f0));
T('sign_lake', sign(['оз. ТИХОЕ'], 0x27508c, 0xf4f4f0, 0xa9c0e0));
T('sign_lift', sign(['Лифт не работает', 'с 1987. Не ждите.'], 0xf0e9d6, 0x23252d, 0x8a8f94, { snow: false }));
// указатели-стрелки
export const ARROWS = { kromka: 'Кромка', pristan: 'Пристань', mayak: 'Маяк', mill: 'Лесопилка', halt: 'Км 31', dachi: 'Дачи', lake: 'Озеро', meteo: 'Метеостанция', kordon: 'Кордон', end: 'Верста 47', pass: 'Перевал', object: '—' };
for (const k in ARROWS) T('arrow_' + k, p => { p.fill(0x27508c); for (let q = 0; q < 4; q++) { const y0 = q * 32; p.rect(0, y0, 128, 32, 0x27508c); p.frame(2, y0 + 2, 124, 28, 0xf4f4f0); { const big = textWidth(ARROWS[k]) * 2 < 92; p.text(ARROWS[k], 10, y0 + (big ? 8 : 12), 0xf4f4f0, big ? 2 : 1); } for (let i = 0; i < 9; i++) p.rect(106 + i, y0 + 7 + i, 2, 18 - i * 2, 0xf4f4f0); } });
for (const k in ARROWS) T('arrowl_' + k, p => { p.fill(0x27508c); for (let q = 0; q < 4; q++) { const y0 = q * 32; p.rect(0, y0, 128, 32, 0x27508c); p.frame(2, y0 + 2, 124, 28, 0xf4f4f0); { const big = textWidth(ARROWS[k]) * 2 < 92; p.text(ARROWS[k], 28, y0 + (big ? 8 : 12), 0xf4f4f0, big ? 2 : 1); } for (let i = 0; i < 9; i++) p.rect(20 - i, y0 + 7 + i, 2, 18 - i * 2, 0xf4f4f0); } });
for (let n = 40; n <= 48; n++) T('km_' + n, p => { p.fill(0x27508c); p.frame(2, 2, 60, 60, 0xf4f4f0); p.ctext(String(n), 32, 14, 0xf4f4f0, 3); p.ctext('верста', 32, 44, 0xa9c0e0); if (n === 48) { p.blotch(0x8a5f49, .16, 10, 4); p.speck(0xdde7f4, .05, 2); } });
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 31]) T('num_' + n, p => { p.fill(0x2a4a7a); p.frame(1, 1, 62, 62, 0xf4f4f0); p.ctext(String(n), 32, 20, 0xf4f4f0, 3); });
T('mailbox', p => { p.fill(0x35609a).grain(.04, 3); p.frame(0, 0, 64, 64, 0x213f6a); p.rect(8, 14, 48, 5, 0x14243c); p.rect(8, 13, 48, 1, 0x7a9cc8); p.ctext('ПОЧТА', 32, 28, 0xf4f4f0); p.rect(26, 44, 12, 9, 0xf4f4f0); p.line(26, 44, 32, 49, 0x35609a); p.line(37, 44, 32, 49, 0x35609a); });
T('phone_booth', p => { p.fill(0xb8322c); for (const x of [6, 34]) for (const y of [6, 34]) { p.rect(x, y, 24, 24, 0x9ec4d4, GLOW); p.frame(x, y, 24, 24, 0x7e2022); } });
T('fork_logo', p => { p.fill(0x8a8f94).blotch(0x7d8288, .5, 12, 301).grain(.05, 4); p.rect(22, 10, 5, 26, 0xe8e4d8); p.rect(37, 10, 5, 26, 0xe8e4d8); p.rect(22, 36, 20, 5, 0xe8e4d8); p.rect(30, 41, 4, 14, 0xe8e4d8); for (const r of [14, 19]) for (let a = -8; a <= 8; a++) { const t = a / 8 * .7; p.put(24 - Math.cos(t) * r, 22 + Math.sin(t) * r, 0xb8322c); p.put(40 + Math.cos(t) * r, 22 + Math.sin(t) * r, 0xb8322c); } });

// отпечатки валенок: левый и правый, носком к началу текстуры
T('steps', p => { p.clear(); for (const [cx, cy, s] of [[20, 15, 1], [44, 47, -1]]) for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const a = Math.hypot((x - s * .8) / 7.6, (y + 2.4) / 5.2), b = Math.hypot(x / 6.0, (y - 4.9) / 3.0), d = Math.min(a, b); if (d < 1) p.put(cx + x, cy + y, d > .66 ? 0xc3c9d0 : y > 3 ? 0xa2aab4 : 0xacb4bd); } });

/* ---------- сборка массива ---------- */
export const layerCount = () => defs.length;
export const names = () => defs.map(d => d[0]);
const SPECIAL = { road_dirt: 128, road_tract: 128, road_small: 128, road_ice: 128, road_trail: 128 };
export function paint(name) {
  const big = SPECIAL[name] || (/^(sign|arrowl?)_/.test(name) ? 128 : 64);
  const p = new Px(big, big); defs[index.get(name)][1](p); return p;
}
// Выцветшая плёнка: у всего, что не светится само, почти не остаётся цвета. Красное держится чуть дольше, синее уходит первым.
const KEEP = /^(cat|h)_/, SNOWY = /^(snow|yard|road|ice|roof_snow)/;
export async function buildTextures(progress) {
  const n = defs.length, data = new Uint8Array(SIZE * SIZE * 4 * n);
  let t0 = performance.now();
  for (let i = 0; i < n; i++) {
    const nm = defs[i][0], p = paint(nm), k = SIZE / p.w, off = i * SIZE * SIZE * 4, mk = KEEP.test(nm) ? 1 : SNOWY.test(nm) ? .2 : /^dog/.test(nm) ? .44 : /^truck_rust/.test(nm) ? .7 : .36;
    for (let q = 0; q < p.d.length; q += 4) { const a = p.d[q + 3]; if (!a || mk === 1) continue; const m = a === GLOW ? mute(p.d[q], p.d[q + 1], p.d[q + 2], .74) : mute(p.d[q], p.d[q + 1], p.d[q + 2], mk); p.d[q] = m[0]; p.d[q + 1] = m[1]; p.d[q + 2] = m[2]; }
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const s = ((y % p.h) * p.w + (x % p.w)) * 4, o = off + (y * SIZE + x) * 4;
      data[o] = p.d[s]; data[o + 1] = p.d[s + 1]; data[o + 2] = p.d[s + 2]; data[o + 3] = p.d[s + 3];
    }
    if (performance.now() - t0 > 24) { progress && progress(i / n); await new Promise(r => setTimeout(r)); t0 = performance.now(); }
  }
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}
// Текстуры 64×64 повторены 2×2 внутри слоя 128×128, поэтому их UV делим на 2.
export const uvScale = name => (SPECIAL[name] || /^(sign|arrowl?)_/.test(name)) ? 1 : 0.5;
