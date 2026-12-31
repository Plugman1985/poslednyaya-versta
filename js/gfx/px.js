// Пиксельный холст: рисует текстуры попиксельно, без сглаживания.
import { eachTextPixel, textWidth } from '../font.js';
import { hash2, noise2, clamp, rng } from '../util.js';

// Палитра игры
export const C = {
  ink0: 0x0a0e1a, ink1: 0x12182b, ink2: 0x1c2540, ink3: 0x2a3760, blue1: 0x3b4f82, blue2: 0x5872a8, blue3: 0x7f9ac8, ice1: 0xa9c0e0, ice2: 0xcfdff2, snow0: 0xe6eef8, snow1: 0xf7fbff,
  teal0: 0x123a40, teal1: 0x1f5d60, teal2: 0x3a8c86, teal3: 0x72c2ae,
  red0: 0x4a1418, red1: 0x7e2022, red2: 0xb8322c, red3: 0xde5a3c, orange: 0xf08a3c, amber: 0xf7b650, yellow: 0xfbd97a, cream: 0xf4e4bc,
  brown0: 0x1f1412, brown1: 0x38231c, brown2: 0x563627, brown3: 0x7a5036, brown4: 0xa2734a, brown5: 0xc99a64, tan: 0xe2c08c,
  grey0: 0x15161a, grey1: 0x26282e, grey2: 0x3c3f47, grey3: 0x585c66, grey4: 0x7c818c, grey5: 0xa4a9b3, grey6: 0xccd0d6, white: 0xf4f4f0,
  green0: 0x0e1f1a, green1: 0x18342a, green2: 0x26503c, green3: 0x3c7350, green4: 0x659a5e, moss: 0x8d9a50,
  violet0: 0x2a1c3c, violet1: 0x47305e, violet2: 0x704c86, pink: 0xb5719a, pink2: 0xe3a0b0,
};
export const rgb = c => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const mixc = (a, b, t) => { const p = rgb(a), q = rgb(b); return (Math.round(p[0] + (q[0] - p[0]) * t) << 16) | (Math.round(p[1] + (q[1] - p[1]) * t) << 8) | Math.round(p[2] + (q[2] - p[2]) * t); };
export const mulc = (a, f) => { const p = rgb(a); return (clamp(Math.round(p[0] * f), 0, 255) << 16) | (clamp(Math.round(p[1] * f), 0, 255) << 8) | clamp(Math.round(p[2] * f), 0, 255); };
// выцветание: общий тон всей игры. k — сколько цвета остаётся; холодное гаснет сильнее тёплого
export const mute = (r, g, b, k = .36) => { const l = r * .3 + g * .55 + b * .15; return [(l + (r - l) * k * 1.15) * .97 + 2, (l + (g - l) * k) * .965 + 2, (l + (b - l) * k * .7) * .955 + 2]; };
export const GLOW = 200;   // альфа 200 = «этот пиксель светится»
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
export const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

export class Px {
  constructor(w = 64, h = w) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  set(x, y, c, a = 255) {
    x = ((Math.floor(x) % this.w) + this.w) % this.w; y = ((Math.floor(y) % this.h) + this.h) % this.h;
    const i = (y * this.w + x) * 4; this.d[i] = c >> 16 & 255; this.d[i + 1] = c >> 8 & 255; this.d[i + 2] = c & 255; this.d[i + 3] = a; return this;
  }
  put(x, y, c, a = 255) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.set(x, y, c, a); return this; }
  get(x, y) { x = ((x % this.w) + this.w) % this.w; y = ((y % this.h) + this.h) % this.h; const i = (y * this.w + x) * 4; return (this.d[i] << 16) | (this.d[i + 1] << 8) | this.d[i + 2]; }
  tone(k) { const d = this.d; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const m = mute(d[i], d[i + 1], d[i + 2], k); d[i] = m[0]; d[i + 1] = m[1]; d[i + 2] = m[2]; } return this; }
  alpha(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0; return this.d[(y * this.w + x) * 4 + 3]; }
  fill(c, a = 255) { return this.rect(0, 0, this.w, this.h, c, a); }
  clear() { this.d.fill(0); return this; }
  rect(x, y, w, h, c, a = 255) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c, a); return this; }
  frame(x, y, w, h, c, a = 255) { this.rect(x, y, w, 1, c, a); this.rect(x, y + h - 1, w, 1, c, a); this.rect(x, y, 1, h, c, a); return this.rect(x + w - 1, y, 1, h, c, a); }
  line(x0, y0, x1, y1, c, a = 255) {
    x0 |= 0; y0 |= 0; x1 |= 0; y1 |= 0; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    for (let n = 0; n < 400; n++) { this.put(x0, y0, c, a); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } return this;
  }
  disc(cx, cy, r, c, a = 255) { for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= r * r) this.put(x, y, c, a); return this; }
  oval(cx, cy, rx, ry, c, a = 255) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1) this.put(x, y, c, a); return this; }
  // умножение яркости
  mul(x, y, w, h, f) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && j >= 0 && i < this.w && j < this.h) { const k = (j * this.w + i) * 4; this.d[k] *= f; this.d[k + 1] *= f; this.d[k + 2] *= f; } return this; }
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const k = (y * this.w + x) * 4; const r = fn(x, y, (this.d[k] << 16) | (this.d[k + 1] << 8) | this.d[k + 2], this.d[k + 3]); if (r !== undefined && r !== null) { this.d[k] = r >> 16 & 255; this.d[k + 1] = r >> 8 & 255; this.d[k + 2] = r & 255; } } return this; }
  // зерно: случайное затемнение/осветление ступенями
  grain(amt = 0.08, seed = 1) { return this.each((x, y, c) => mulc(c, 1 + (Math.floor(hash2(x, y, seed) * 5) / 4 - 0.5) * 2 * amt)); }
  // мягкие пятна (бесшовные) с дизерингом
  blotch(c, amt = 0.5, scale = 8, seed = 1) {
    const n = this.w / scale;
    return this.each((x, y, o, a) => {
      const u = x / this.w * n, v = y / this.h * n; const s = (a2, b2) => noise2(a2, b2, seed);
      const fx = x / this.w, fy = y / this.h;
      const v0 = s(u, v) * (1 - fx) * (1 - fy) + s(u - n, v) * fx * (1 - fy) + s(u, v - n) * (1 - fx) * fy + s(u - n, v - n) * fx * fy;
      return v0 + (bayer(x, y) - .5) * .18 > 1 - amt ? c : null;
    });
  }
  speck(c, dens = 0.02, seed = 3, a = 255) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (hash2(x, y, seed) < dens) this.set(x, y, c, a); return this; }
  // вертикальный градиент с упорядоченным дизерингом
  gradV(x, y, w, h, cols, a = 255) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = j / h * (cols.length - 1), k = Math.min(cols.length - 2, Math.floor(t)); this.put(x + i, y + j, (t - k) > bayer(x + i, y + j) ? cols[k + 1] : cols[k], a); } return this; }
  text(s, x, y, c, scale = 1, a = 255) { eachTextPixel(s, x, y - 2 * scale, (px, py) => this.put(px, py, c, a), scale); return this; }
  ctext(s, cx, y, c, scale = 1, a = 255) { return this.text(s, Math.round(cx - textWidth(s) * scale / 2), y, c, scale, a); }
  blit(p, x, y) { for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const k = (j * p.w + i) * 4; if (p.d[k + 3]) this.put(x + i, y + j, (p.d[k] << 16) | (p.d[k + 1] << 8) | p.d[k + 2], p.d[k + 3]); } return this; }
  outline(c) { const o = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (!this.alpha(x, y) && (this.alpha(x - 1, y) || this.alpha(x + 1, y) || this.alpha(x, y - 1) || this.alpha(x, y + 1))) o.push(x, y); for (let i = 0; i < o.length; i += 2) this.set(o[i], o[i + 1], c); return this; }
  // рисунок символами: legend = {'#': цвет}
  art(rows, legend, x = 0, y = 0) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = legend[r[i]]; if (c !== undefined) this.put(x + i, y + j, c); } }); return this; }
  canvas(scale = 1) {
    const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
    cv.getContext('2d').putImageData(new ImageData(this.d.slice(), this.w, this.h), 0, 0);
    if (scale === 1) return cv;
    const c2 = document.createElement('canvas'); c2.width = this.w * scale; c2.height = this.h * scale; const g = c2.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(cv, 0, 0, c2.width, c2.height); return c2;
  }
  url(scale = 1) { return this.canvas(scale).toDataURL(); }
}
export { rng, textWidth };
