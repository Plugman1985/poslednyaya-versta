// Маленький атлас эффектов: ореолы, дым, искры, тени, следы.
import * as THREE from '../../vendor/three.module.min.js';
import { Px, bayer, mulc } from './px.js';
import { noise2, hash2, sat } from '../util.js';

const p = new Px(256, 256);
export const F = {};
const put = (name, x, y, w, h, fn) => { F[name] = [(x + .02) / 256, (y + .02) / 256, (w - .04) / 256, (h - .04) / 256]; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const r = fn((i + .5) / w * 2 - 1, (j + .5) / h * 2 - 1, i, j); if (r) p.put(x + i, y + j, r[0], Math.round(sat(r[1]) * 255)); } };
let done = null;
export function fxAtlas() {
  if (done) return done;
  put('halo', 0, 0, 64, 64, (x, y) => { const d = Math.hypot(x, y); return [0xffffff, Math.pow(sat(1 - d), 2.2) * .9 + (d < .1 ? .5 : 0)]; });
  put('star', 64, 0, 64, 64, (x, y) => { const d = Math.hypot(x, y); return [0xffffff, Math.pow(sat(1 - d), 3) * .8 + sat(1 - Math.abs(x) * 26) * Math.pow(sat(1 - Math.abs(y)), 2) * .35 + sat(1 - Math.abs(y) * 26) * Math.pow(sat(1 - Math.abs(x)), 2) * .5]; });
  for (let k = 0; k < 4; k++) put('puff' + k, k * 32, 64, 32, 32, (x, y, i, j) => { const d = Math.hypot(x, y) + (noise2(i / 5 + k * 9, j / 5, 4) - .5) * .7; return d < .85 ? [0xffffff, sat((.9 - d) * 1.6)] : null; });
  for (let k = 0; k < 2; k++) put('spray' + k, 128 + k * 32, 64, 32, 32, (x, y, i, j) => hash2(i >> 1, j >> 1, k + 5) < .42 * sat(1.15 - Math.hypot(x, y)) ? [0xffffff, .95] : null);
  put('shadow', 128, 0, 64, 64, (x, y, i, j) => { const d = Math.hypot(x, y); return d < 1 ? [0x0a1020, sat((1 - d) * 1.5) * .55] : null; });
  put('shadowbox', 192, 0, 64, 64, (x, y) => { const d = Math.max(Math.abs(x), Math.abs(y)); return [0x0a1020, sat((1 - d) * 4) * .5]; });
  put('spark', 192, 64, 8, 8, (x, y) => Math.abs(x) + Math.abs(y) < 1 ? [0xffffff, 1] : null);
  put('foot', 200, 64, 8, 16, (x, y) => (Math.hypot(x / .8, (y + .35) / .6) < 1 || Math.hypot(x / .65, (y - .6) / .36) < 1) ? [0x5f7196, .55] : null);
  put('paw', 208, 64, 8, 8, (x, y) => (Math.hypot(x, y - .3) < .5 || (Math.abs(x) > .3 && Math.hypot(Math.abs(x) - .55, y + .4) < .3)) ? [0x5f7196, .5] : null);
  put('ring', 0, 96, 64, 64, (x, y, i, j) => { const d = Math.hypot(x, y); return d < .98 && d > .8 ? [0xffffff, .95] : d < .8 ? [0xffffff, bayer(i, j) < .3 ? .32 : .08] : null; });
  put('mark', 64, 96, 32, 32, (x, y, i, j) => { const t = (y + 1) / 2; return Math.abs(x) < .72 * (1 - t) + .06 && t < .92 ? [0xffffff, 1] : null; });
  put('flame0', 96, 96, 16, 24, (x, y, i, j) => { const t = (1 - y) / 2, w = .85 * Math.pow(1 - t, .7) * (t < .12 ? t * 7 : 1); return Math.abs(x + Math.sin(t * 5) * .2) < w ? [t < .3 ? 0xfff2b0 : t < .6 ? 0xffa83c : 0xe2502c, 1] : null; });
  put('flame1', 112, 96, 16, 24, (x, y, i, j) => { const t = (1 - y) / 2, w = .8 * Math.pow(1 - t, .8) * (t < .12 ? t * 7 : 1); return Math.abs(x - Math.sin(t * 6 + 1) * .25) < w ? [t < .28 ? 0xfff2b0 : t < .55 ? 0xffa83c : 0xe2502c, 1] : null; });
  put('cone', 128, 96, 64, 64, (x, y) => { const t = (y + 1) / 2; const w = .12 + t * .86; return Math.abs(x) < w ? [0xffffff, Math.pow(1 - t, 1.6) * sat((1 - Math.abs(x) / w) * 2.2) * .55] : null; });
  put('crow0', 0, 160, 24, 16, (x, y, i, j) => { const a = ['........................', '..##................##..', '.####..............####.', '..#####..........#####..', '...######......######...', '....######.##.######....', '......############......', '........########........', '..........####..........', '..........####..........', '...........##...........'][j]; return a && a[i] === '#' ? [0x14161f, 1] : null; });
  put('crow1', 24, 160, 24, 16, (x, y, i, j) => { const a = ['........................', '........................', '........................', '...........##...........', '.........######.........', '.....##############.....', '...######.####.######...', '..#####...####...#####..', '.####......##......####.', '.##..................##.'][j]; return a && a[i] === '#' ? [0x14161f, 1] : null; });
  put('eyes', 48, 160, 16, 8, (x, y, i, j) => ((i === 3 || i === 4 || i === 11 || i === 12) && (j === 3 || j === 4)) ? [0xffffff, 1] : null);
  put('note', 64, 160, 16, 16, (x, y, i, j) => { const a = ['......#####.', '......#####.', '......#...#.', '......#...#.', '......#...#.', '......#...#.', '...####.###.', '..#####.###.', '..####..##..', '...##.......'][j - 2]; return a && a[i - 1] === '#' ? [0xffffff, 1] : null; });
  put('heart', 80, 160, 16, 16, (x, y, i, j) => { const a = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'][j - 4]; return a && a[i - 4] === '#' ? [0xf06a5a, 1] : null; });
  put('zzz', 96, 160, 16, 16, (x, y, i, j) => { const a = ['######.', '....#..', '...#...', '..#....', '.#.....', '######.'][j - 5]; return a && a[i - 4] === '#' ? [0xe8f0ff, 1] : null; });
  put('excl', 112, 160, 16, 16, (x, y, i, j) => ((i > 6 && i < 10) && (j > 1 && j < 10 || j > 11 && j < 15)) ? [0xffd060, 1] : null);
  put('solid', 128, 160, 8, 8, () => [0xffffff, 1]);
  const t = new THREE.DataTexture(p.d, 256, 256, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return done = t;
}
