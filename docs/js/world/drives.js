// Подъезды: от дороги до каждой двери и точки. Путь ищется по сетке в метр: в обход стен, заборов и столбов, по возможности по расчищенному.
import { clamp } from '../util.js';
import { circleHit } from './colliders.js';
import { S } from './map.js';

const R = 1.75; // половина машины с запасом
export function buildDrives(W, map, cols, terr) {
  const out = [], T = [], SP = W.spots; const add = (id, x, z, r = 5) => T.push({ id, x, z, r });
  for (const id of ['dockfront', 'truckstart', 'homepark', 'pump', 'pump2', 'bay', 'phone', 'lyova', 'lakeview']) if (SP[id]) add(id, SP[id].x, SP[id].z, id === 'lyova' ? 8 : id === 'phone' ? 5 : 3);
  for (const id in W.doors) { const D = W.doors[id]; if (id === 'home' || id === 'post' || id === 'meteo' || /^zs?_/.test(id) || Math.abs(D.x) > 1015) continue; add(id, D.x + D.nx * 4.6, D.z + D.nz * 4.6, 2.2); }
  for (const t of T) { const n = map.nearestRoad(t.x, t.z, Object.keys(map.roads).filter(i => !map.roads[i].hidden)); t.d = n.d - map.roads[n.id].w; } T.sort((a, b) => a.d - b.d);
  for (const t of T) {
    const near = map.nearestRoad(t.x, t.z, Object.keys(map.roads).filter(i => !map.roads[i].hidden)); if (near.d < map.roads[near.id].w + t.r - 1) continue;
    const L = find(t, near.d, map, cols, terr); if (!L) { out.push([t.id, 'нет пути', Math.round(near.d)]); continue; } map.addDrive('to_' + t.id, L); out.push([t.id, near.id, Math.round(near.d)]);
  }
  return out;
}
function find(t, d0, map, cols, terr) {
  const M = Math.min(70, Math.ceil(d0 + 26)), N = 2 * M + 1, x0 = Math.round(t.x) - M, z0 = Math.round(t.z) - M, block = new Uint8Array(N * N), D = new Float64Array(N * N).fill(1e9), pv = new Int32Array(N * N).fill(-1), poles = terr.poles.filter(p => Math.abs(p.x - t.x) < M && Math.abs(p.z - t.z) < M);
  const bad = k => { if (block[k]) return block[k] - 1; const x = x0 + k % N, z = z0 + (k / N | 0), wide = map.roadDist(x, z) < 9 ? 2.4 : .8; let b = 0; for (const c of cols.near(x, z, R + wide)) { if (c.step || c.soft) continue; if (circleHit(c, x, z, R)) { b = 2; break; } if (circleHit(c, x, z, R + wide)) b = 1; } if (b < 2) for (const p of poles) { const e = Math.hypot(p.x - x, p.z - z); if (e < R + .3) { b = 2; break; } if (e < R + 1) b = 1; } block[k] = b + 1; return b; };
  let s = M * N + M; if (bad(s) === 2) { let q = -1, qd = 1e9; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const k = (M + j) * N + M + i, e = Math.hypot(i, j); if (e < qd && bad(k) < 2) { qd = e; q = k; } } if (q < 0) return null; s = q; }
  const H = [[0, s]]; D[s] = 0; const push = (d, k) => { H.push([d, k]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } }, pop = () => { const r = H[0], l = H.pop(); if (H.length) { H[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < H.length && H[c][0] < H[m][0]) m = c; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return r; };
  const at = k => [x0 + k % N, z0 + (k / N | 0)]; let end = -1;
  while (H.length) {
    const [d, k] = pop(); if (d > D[k]) continue; const [x, z] = at(k); if (map.roadDist(x, z) < 1.6) { end = k; break; } const i = k % N, j = k / N | 0, h = map.height(x, z);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= N || v >= N) continue; const q = v * N + u, w = bad(q); if (w === 2) continue; const l = Math.hypot(a, b), X = x0 + u, Z = z0 + v, sl = Math.abs(map.height(X, Z) - h) / l, y = map.surface(X, Z); const c = l * ((y === S.YARD ? .8 : 1) + (w ? 1.6 : 0) + Math.max(0, sl - .10) * 9); if (d + c < D[q]) { D[q] = d + c; pv[q] = k; push(d + c, q); } }
  }
  if (end < 0) return null; let P = []; for (let k = end; k >= 0; k = pv[k]) P.push(at(k)); // от дороги к двери
  const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(l); for (let i = 1; i < n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n, k = (Math.round(z) - z0) * N + Math.round(x) - x0; if (bad(k)) return false; } return true; };
  const Q = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 14); while (j > i + 1 && !clear(P[i], P[j])) j--; Q.push(P[j]); i = j; }
  { const n = map.nearestRoad(Q[0][0], Q[0][1], Object.keys(map.roads).filter(k => !map.roads[k].hidden)); Q[0] = [n.p.x, n.p.z]; } if (Q.length > 2 && Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]) < 2.5) Q.splice(1, 1);
  return Q.length > 1 && Math.hypot(Q[0][0] - Q[Q.length - 1][0], Q[0][1] - Q[Q.length - 1][1]) > 3 ? Q : null;
}
