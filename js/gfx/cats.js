// Коты: окрас, морды в четырёх кадрах, шерсть и портреты для разговоров.
import { Px, mulc, mixc, bayer } from './px.js';
import { hash2, noise2 } from '../util.js';

export const CATS = {
  hero: { fur: 0x807c77, dark: 0x4a4643, light: 0xbcb5a9, eye: 0xc8a24a, nose: 0x8c625a, pat: 'tabby', coat: 0x6b675b, scarf: 0x7d5648 },
  nina: { fur: 0xaaa398, dark: 0x857d72, light: 0xd2cabc, eye: 0x94a07c, nose: 0xa17d74, pat: 'soft', glasses: 0x4c4139, old: 1, coat: 0x5d6066, scarf: 0xa79f90 },
  gosha: { fur: 0x907258, dark: 0x634a37, light: 0xc3b09a, eye: 0x97a05c, nose: 0xa8746a, pat: 'tabby', lid: 1, coat: 0xb9b3a6, scarf: 0x6c6258 },
  lusya: { fur: 0xc6bfb2, dark: 0x3d3836, light: 0xdad4c8, eye: 0x8fa38c, nose: 0xa8746a, pat: 'calico', c2: 0x84664f, coat: 0x6f7a80, scarf: 0x8a7a66 },
  kid: { fur: 0x8a8a8c, dark: 0x606064, light: 0xc4c2be, eye: 0xb4a866, nose: 0x9a7470, pat: 'soft', coat: 0x55565a, scarf: 0x6b6a68 },
  emma: { fur: 0xb9b7b2, dark: 0x8d8b88, light: 0xdedbd4, eye: 0x9aa6a0, nose: 0xa08078, pat: 'soft', glasses: 0x3c4044, lid: 1, coat: 0xb4b8b8, scarf: 0x7f8a88 },
  tolik: { fur: 0x6b6d72, dark: 0x494b50, light: 0xa5a6a8, eye: 0xb0a868, nose: 0x7c6460, pat: 'tabby', lid: 1, coat: 0x3a3c41, scarf: 0x565a60 },
  inga: { fur: 0x98826a, dark: 0x5a4a3c, light: 0xcabfae, eye: 0x9aa46a, nose: 0x9c7468, pat: 'calico', c2: 0xbcb4a6, coat: 0x5f6458, scarf: 0x7a7060 },
  palych: { fur: 0x54524e, dark: 0x34322f, light: 0xa39e94, eye: 0xb2954e, nose: 0x5c4a46, pat: 'soft', blaze: 1, scar: 1, old: 1, coat: 0x4c5258, scarf: 0x3f3e3c },
  rita: { fur: 0x2e2c2d, dark: 0x1f1e1f, light: 0x8f8a86, eye: 0xa9b080, nose: 0x4a3c3c, pat: 'tux', lid: 1, coat: 0x5a4c54, scarf: 0x7d6c74 },
  rustam: { fur: 0x35322f, dark: 0x242120, light: 0xb5afa4, eye: 0xc4a24a, nose: 0x4e403c, pat: 'tux', scar: 1, coat: 0x4a4f55, scarf: 0x2f2d2c },
  semyon: { fur: 0x5b5650, dark: 0x3a3632, light: 0xbdb5a8, eye: 0xb89a54, nose: 0x7c5a54, pat: 'soft', blaze: 1, coat: 0x54524a, scarf: 0x75685a },
};
const grain = (c, x, y, k = .18) => mulc(c, 1 - k / 2 + hash2(x, y >> 1, 9) * k);

/* шерсть для головы, лап и хвоста: 64×64 */
export function catFur(c) {
  const p = new Px(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    let col = c.fur; const X = x / 64 * 6.2832, Y = y / 64 * 6.2832; // узор бесшовный
    if (c.pat === 'tabby') { const b = Math.sin(Y * 6 + Math.sin(X * 2) * .9 + Math.sin(X * 3 + Y) * .5); if (b > .45) col = b > .8 ? mulc(c.dark, .92) : c.dark; }
    else if (c.pat === 'calico') { const m = Math.sin(X + Math.sin(Y) * 1.3) + Math.sin(Y * 2 + X) * .7; if (m > .85) col = c.dark; else if (m < -.75) col = c.c2; }
    else if (c.pat === 'soft') { const m = Math.sin(X * 2 + Y) * .5 + Math.sin(Y * 3 - X) * .5; col = m > .35 ? mixc(c.fur, c.dark, .45) : m < -.4 ? mixc(c.fur, c.light, .35) : c.fur; }
    p.put(x, y, grain(col, x, y));
  }
  return p;
}

const EYE = ['..###..', '.#####.', '#######', '#######', '.#####.', '..###..'];
/* морда 32×32. talk — рот открыт, blink — глаза закрыты, soft — медленно щурится: по-кошачьи «всё хорошо» */
export function catFace(c, talk, blink, soft) {
  const p = new Px(32, 32), L = c.light, D = c.dark;
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    let col = c.fur; const m = Math.min(x, 31 - x);
    if (c.pat === 'calico') { if (x < 14 && y < 15 + noise2(x / 4, y / 4, 3) * 5) col = c.c2; else if (x > 18 && y < 11 + noise2(x / 4, y / 4, 8) * 7) col = c.dark; }
    if (c.pat === 'tabby') { if (y < 8 && ((x === 15 || x === 16) || ((x === 11 || x === 20) && y < 7) || ((x === 7 || x === 24) && y > 1 && y < 7))) col = D; if (m < 5 && (y === 14 || y === 15 || y === 19 || y === 20) && m < 6 - (y & 1)) col = D; if (m === 5 && y > 5 && y < 9) col = D; }
    if ((c.pat === 'tux' || c.blaze) && Math.abs(x - 15.5) < (y - 5) * .16) col = L;
    if (((x - 15.5) / 8.4) ** 2 + ((y - 23.5) / 6.2) ** 2 < 1) col = c.pat === 'tabby' || c.pat === 'soft' || c.blaze ? L : c.pat === 'tux' ? L : L; if (y > 28 && m > 7) col = L;
    if (c.old && y > 24) col = mixc(col, L, .5);
    p.put(x, y, grain(col, x, y, .14));
  }
  const ink = 0x171413;
  for (const [ex, s] of [[5, 1], [20, -1]]) {
    const lid = c.lid || c.old ? 1 : 0; // веки у всех тяжёлые: зима
    if (blink || soft) { for (let i = 0; i < 7; i++) { const k = Math.abs(i - 3), y = soft ? 12 + (k > 2 ? 2 : k > 1 ? 1 : 0) : 14 - (k > 2 ? 1 : 0); p.put(ex + i, y, ink); p.put(ex + i, y + 1, mulc(c.fur, .72)); } continue; }
    for (let j = 0; j < 6; j++) for (let i = 0; i < 7; i++) { if (EYE[j][i] !== '#') continue; const pu = i >= 2 && i <= 4 && j >= 1 && j <= 4; p.put(ex + i, 10 + j, pu ? ink : mulc(c.eye, j < 2 ? .62 : j > 3 ? 1.16 : .92)); }
    const low = mulc(p.get(ex + 3, 8), .74); for (let i = 1; i < 6; i++) p.put(ex + i, 10, low); for (let i = 0; i < 7; i++) p.put(ex + i, 11, i % 6 ? ink : low); if (lid) { for (let i = 0; i < 7; i++) { p.put(ex + i, 11, low); p.put(ex + i, 12, ink); } }
    p.put(ex + 2, 12 + lid, 0xf2eee4); p.put(s > 0 ? ex + 7 : ex - 1, 14, ink); for (let i = 1; i < 6; i++) p.put(ex + i, 16, mulc(c.fur, .74));
    p.put(ex + 2, 8, mixc(p.get(ex + 2, 8), L, .4)); p.put(ex + 4, 8, mixc(p.get(ex + 4, 8), L, .4));
  }
  p.rect(13, 19, 6, 1, mulc(c.nose, .9)); p.rect(14, 20, 4, 1, c.nose); p.put(15, 21, c.nose); p.put(16, 21, c.nose); p.put(14, 19, mulc(c.nose, 1.3));
  for (const [x, y] of [[9, 22], [10, 24], [8, 24], [22, 22], [21, 24], [23, 24]]) p.put(x, y, mulc(L, .62));
  const wh = c.pat === 'calico' || c.old ? 0xf0ece2 : 0xd9d4c8; for (const [y0, y1] of [[21, 19], [23, 23], [25, 27]]) { p.line(7, y0, 1, y1, wh); p.line(24, y0, 30, y1, wh); }
  if (talk) { p.rect(14, 23, 4, 1, ink); p.rect(13, 24, 6, 3, 0x2a1614); p.rect(14, 26, 4, 1, 0x8c5450); p.put(13, 24, 0xe8e2d4); p.put(18, 24, 0xe8e2d4); p.rect(14, 27, 4, 1, mulc(L, .7)); }
  else { p.put(15, 22, ink); p.put(16, 22, ink); p.rect(12, 23, 3, 1, ink); p.rect(17, 23, 3, 1, ink); p.put(11, 24, mulc(L, .6)); p.put(20, 24, mulc(L, .6)); p.rect(14, 25, 4, 1, mulc(L, .8)); }
  if (c.scar) { p.line(22, 7, 26, 12, 0x8a7a70); p.put(23, 8, 0x6a5a52); }
  if (c.glasses) { for (const x of [3, 18]) { p.frame(x, 8, 11, 10, c.glasses); p.put(x + 1, 9, 0xe8e4d8); p.put(x + 2, 9, 0xe8e4d8); p.put(x + 1, 10, 0xe8e4d8); } p.rect(14, 11, 4, 1, c.glasses); p.rect(0, 11, 3, 1, c.glasses); p.rect(29, 11, 3, 1, c.glasses); }
  return p;
}
const inHead = (x, y) => { const m = Math.min(x, 31 - x); return m + Math.min(y, 31 - y) * 1.1 > 6.2; };

/* портрет 44×44 для окна разговора */
export function catPortrait(id, k = 0) {
  const c = CATS[id], N = 44, p = new Px(N, N), f = catFace(c, k === 1, k === 2, k === 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const g = 1 - Math.hypot(x - 13, y - 12) / 42 + (bayer(x, y) - .5) * .2; p.put(x, y, g > .66 ? 0x4b4239 : g > .42 ? 0x37302b : 0x262220); }
  p.rect(2, 41, 40, 3, mulc(c.coat, .8)); p.rect(5, 39, 34, 3, c.coat); p.rect(9, 37, 26, 5, c.scarf); for (let x = 9; x < 35; x += 3) p.rect(x, 37, 1, 5, mulc(c.scarf, .8));
  for (const s of [1, -1]) for (let j = 0; j < 17; j++) { const w = .8 + j * .52, cx = 21.5 + s * (13.4 - j * .30); for (let i = Math.round(cx - w); i <= Math.round(cx + w) - 1; i++) { if (c.scar && s > 0 && j < 7 && i > cx - 1) continue; const e = Math.abs(i + .5 - cx), inner = e < w * .5 && j > 4; p.put(i, j + 1, inner ? mulc(c.nose, j < 8 ? .62 : .74) : grain(c.pat === 'calico' ? (s < 0 ? c.c2 : c.dark) : mulc(c.fur, e > w - 1.4 ? .82 : 1), i, j)); } }
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if (inHead(x, y)) p.put(x + 6, y + 9, f.get(x, y));
  if (id === 'gosha') { p.rect(14, 6, 16, 5, 0xb8b1a1); p.rect(12, 0, 20, 7, 0xcfc9bb); p.rect(14, 0, 16, 2, 0xdcd6c8); for (let x = 14; x < 31; x += 4) p.rect(x, 1, 1, 6, 0xaca594); }
  if (id === 'rustam') { p.rect(12, 6, 20, 6, 0x4a4643); p.rect(14, 4, 16, 3, 0x544f4b); for (let x = 13; x < 32; x += 3) p.rect(x, 8, 1, 4, 0x35312f); }
  if (id === 'semyon') { p.rect(11, 4, 22, 6, 0x4a4b4a); p.rect(13, 10, 18, 2, 0x26241f); p.rect(20, 5, 4, 3, 0xa88c4a); }
  return p;
}
/* те, кого не видно: дверь на цепочке и полоска света */
export function doorPortrait(k = 0) {
  const p = new Px(44, 44); p.fill(0x1d1a19); for (let y = 0; y < 44; y++) for (let x = 0; x < 44; x++) { const pl = (x / 7 | 0), e = x % 7 === 0; if (x < 27) p.put(x, y, grain(e ? 0x241f1c : [0x40382f, 0x3a332b, 0x453c32, 0x3d352d][pl & 3], x, y, .2)); }
  for (let y = 0; y < 44; y++) { const w = 5 + (y > 37 ? 1 : 0); for (let x = 0; x < w; x++) p.put(27 + x, y, mixc(k === 1 ? 0xf2c983 : 0xd9ac68, 0x7c5432, Math.max(0, Math.min(1, y / 44 + (bayer(x, y) - .5) * .3)))); p.put(26, y, 0x6a5038); p.put(32, y, 0x4a3828); }
  for (let i = 0; i < 6; i++) { p.put(24 + i * 2, 17 + (i > 2 ? 5 - i : i), 0x9a948a); p.put(25 + i * 2, 17 + (i > 2 ? 5 - i : i), 0x5e5a54); } p.disc(22, 24, 2, 0x8d8068); p.disc(22, 24, 1, 0x5a5040);
  if (k === 1) for (let i = 0; i < 3; i++) p.rect(36, 12 + i * 6, 2 + (i & 1), 1, 0x8a7458);
  return p;
}
