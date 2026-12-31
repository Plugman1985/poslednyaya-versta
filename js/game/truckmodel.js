// Модель «Сизаря»: короткий развозной грузовичок с кабиной над колёсами. Центр масс y=.72, земля около y=.04, перёд +z, водитель слева (+x).
import { THREE, M, U, FOG, SNAP } from '../gfx/psx.js';
import { Geo } from '../gfx/geo.js';

export const COM = .72;
export const DIM = { hx: .82, hz: 1.76, lx: .53, ly: .90 - COM, lz: 1.74, wb: 2.24 }; // половина ширины и длины, фара, колёсная база
export const BED = { x: .74, z0: -1.68, z1: -.12, y: .82 - COM, h: .40 };   // внутренний объём кузова (в системе центра масс)
export const PAINTS = { grey: ['Сизый, как был', 0x77838c], ash: ['Пепел', 0x8a867e], moss: ['Лишайник', 0x6a7060], sand: ['Старая газета', 0x978b74], rust: ['Кирпичная пыль', 0x7a5748], wine: ['Мороженая брусника', 0x66484a], night: ['Сажа', 0x43474d] };
const CREAM = 0xaaa598;

// выдавливание профиля [z, y, полуширина] вдоль x
function loft(g, pts, o, caps = true) {
  const n = pts.length; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; if (a[3] === 'skip') continue; g.quad([-a[2], a[1], a[0]], [a[2], a[1], a[0]], [b[2], b[1], b[0]], [-b[2], b[1], b[0]], { ...o, ...(a[3] || {}) }); }
  if (caps) for (const s of [1, -1]) g.poly(pts.map(p => [p[2] * s, p[1], p[0], p[0] / 1.2, -p[1] / 1.2]), { ...o, ...(caps.t ? caps : {}) });
}
function arch(g, z, y, r0, r1, xa, xb, o, a0 = -.1, a1 = Math.PI + .1, n = 7) {
  for (let i = 0; i < n; i++) { const A = a0 + (a1 - a0) * i / n, B = a0 + (a1 - a0) * (i + 1) / n, p = (r, a, x) => [x, y + Math.sin(a) * r, z + Math.cos(a) * r]; g.quad(p(r1, A, xa), p(r1, A, xb), p(r1, B, xb), p(r1, B, xa), o); g.quad(p(r0, A, xb), p(r1, A, xb), p(r1, B, xb), p(r0, B, xb), o); g.quad(p(r0, A, xa), p(r0, A, xb), p(r0, B, xb), p(r0, B, xa), { t: 'metal_dark' }); }
}

export class TruckModel {
  constructor() {
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.body.position.y = -COM; this.root.add(this.body); this.paint = 'grey'; this.up = {};
    this.wheels = []; const wg = new Geo(); wg.save().rotZ(Math.PI / 2); wg.cyl(0, -.10, 0, .36, .36, .20, 14, { t: 'tire', s: .8, cap: 'wheel_a', cap0: 'wheel_a' }); wg.restore(); const wgeo = wg.build();
    for (let i = 0; i < 4; i++) { const p = new THREE.Group(), m = new THREE.Mesh(wgeo, M.double); p.add(m); this.root.add(p); this.wheels.push({ pivot: p, mesh: m }); }
    this.dyn(); this.rebuild();
  }
  part(fn, parent = this.body, mat = M.double) { const g = new Geo(); fn(g); const m = new THREE.Mesh(g.build(), mat); parent.add(m); return m; }
  dyn() {
    const head = gl => g => { for (const s of [1, -1]) { g.quad([s * .53 - .19, .84, 1.722], [s * .53 + .19, .84, 1.700], [s * .53 + .19, .955, 1.690], [s * .53 - .19, .955, 1.712], { t: gl ? 'glow_white' : 'white', g: gl, c: gl ? 0xfff6e0 : 0xd4dae0 }); g.box(s * .53, .965, 1.69, .40, .022, .03, { t: gl ? 'glow_white' : 'white', g: gl, c: gl ? 0xffffff : 0xf0f4f8 }); } }; this.headOn = this.part(head(1)); this.headOff = this.part(head(0));
    const tail = gl => g => { for (const s of [1, -1]) { g.box(s * .755, .56, -1.745, .09, .52, .03, { t: 'taillight', fit: true, g: gl, c: gl ? 0xffffff : 0xa09a98 }); } }; this.tailOn = this.part(tail(1)); this.tailOff = this.part(tail(0));
    this.signOn = this.part(g => g.box(0, 1.985, .80, .56, .13, .12, { t: 'truck_sign', fit: true, g: 1, f: { front: { t: 'truck_sign', fit: true, vh: .36, v0: .32, g: 1 }, back: { t: 'truck_sign', fit: true, vh: .36, v0: .32, g: 1 }, left: { t: 'metal_dark' }, right: { t: 'metal_dark' }, top: { t: 'metal_dark' } } }));
    this.signOff = this.part(g => g.box(0, 1.985, .80, .56, .13, .12, { t: 'truck_sign', fit: true, f: { front: { t: 'truck_sign', fit: true, vh: .36, v0: .32 }, back: { t: 'truck_sign', fit: true, vh: .36, v0: .32 }, left: { t: 'metal_dark' }, right: { t: 'metal_dark' }, top: { t: 'metal_dark' } } }));
    // руль
    this.sw = new THREE.Group(); this.sw.position.set(.38, 1.25, .84); this.sw.rotation.set(-1.02, 0, 0); this.body.add(this.sw);
    this.swm = this.part(g => { const n = 12, r = .19; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832; g.beam([Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], .03, .03, { t: 'metal_dark', c: 0x5a5c60 }); } for (const a of [0, 2.2, 4.08]) g.beam([0, 0, 0], [Math.cos(a - Math.PI / 2) * r, 0, Math.sin(a - Math.PI / 2) * r], .022, .015, { t: 'metal' }); g.cyl(0, -.02, 0, .05, .045, .04, 8, { t: 'metal_dark', cap: 'pigeon' }); g.cyl(0, -.45, 0, .02, .02, .43, 5, { t: 'metal_dark' }); }, this.sw);
    this.hands = this.part(g => { for (const s of [1, -1]) { g.at(s * .185, .01, .02, 0, q => { q.box(0, -.035, 0, .078, .078, .10, { t: 'cat_fur_hero', s: .3, raw: 1 }); q.box(0, -.04, .045, .08, .05, .035, { t: 'white', c: 0xbcb5a9, raw: 1 }); q.box(s * .008, .03, -.02, .10, .07, .10, { t: 'quilted', c: 0x6d695d, s: .5, raw: 1 }); }); } }, this.swm);
    // приборы
    this.dashMesh = this.part(g => { g.at(.38, 1.17, 1.005, Math.PI, q => { q.rotX(-.22); q.quad([-.21, -.075, 0], [.21, -.075, 0], [.21, .085, 0], [-.21, .085, 0], { t: 'gauges', fit: true, v0: .22, vh: .56, g: 1, c: 0xd8c8a0 }); }); g.at(0, 1.09, 1.0, Math.PI, q => { q.rotX(-.12); q.quad([-.14, -.05, 0], [.14, -.05, 0], [.14, .08, 0], [-.14, .08, 0], { t: 'radio_face', fit: true, v0: .2, vh: .6, g: 1 }); }); });
    const needle = (x, y, z, l) => { const p = new THREE.Group(); p.position.set(x, y, z); p.rotation.set(.22, Math.PI, 0, 'YXZ'); const h = new THREE.Group(); p.add(h); this.part(g => g.box(0, 0, 0, .008, l, .003, { t: 'white', c: 0xd83a28, g: 0 }), h); this.body.add(p); return h; };
    this.nSpeed = needle(.472, 1.172, 1.0, .06); this.nFuel = needle(.275, 1.172, 1.0, .045);
    // талисман под зеркалом
    this.charm = new THREE.Group(); this.charm.position.set(0, 1.79, .93); this.body.add(this.charm); this.part(g => { g.box(0, -.12, 0, .006, .12, .006, { t: 'white', c: 0x9a8f78 }); g.ball(0, -.16, 0, .038, .045, .038, { t: 'knit', c: 0x7d8890, s: .2 }, 6, 4); g.ball(0, -.118, .004, .027, .025, .027, { t: 'knit', c: 0x535d64 }, 6, 3); g.box(0, -.135, 0, .05, .012, .05, { t: 'knit', c: 0x8a5a4a, s: .1 }); }, this.charm);
    // конусы света
    const cg = new THREE.CylinderGeometry(3.4, .12, 15, 10, 1, true); cg.translate(0, 7.5, 0); cg.rotateX(Math.PI / 2 + .035);
    this.coneMat = new THREE.ShaderMaterial({ uniforms: { ...U, uK: { value: .5 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `varying float vT; varying vec3 vN2,vV; ${SNAP} void main(){ vT=uv.y; vec4 p=modelViewMatrix*vec4(position,1.); vN2=normalMatrix*normal; vV=-p.xyz; gl_Position=snap(projectionMatrix*p); }`, fragmentShader: 'uniform float uK; varying float vT; varying vec3 vN2,vV; void main(){ float e=abs(dot(normalize(vN2),normalize(vV))); float a=pow(1.-vT,2.4)*pow(e,1.5)*uK; gl_FragColor=vec4(vec3(1.,.9,.68)*a,1.); }' });
    this.cones = [1, -1].map(s => { const m = new THREE.Mesh(cg, this.coneMat); m.position.set(s * DIM.lx, DIM.ly + COM, DIM.lz); m.renderOrder = 6; this.body.add(m); return m; });
  }
  rebuild() {
    for (const k of ['main', 'extra', 'barOn', 'barOff']) if (this[k]) { this.body.remove(this[k]); this[k].geometry.dispose(); this[k] = null; }
    const C = PAINTS[this.paint][1], P = { t: 'truck_paint', c: C, s: 1.3 }, K = { t: 'truck_paint', c: CREAM, s: 1.3 }, D = { t: 'metal_dark' }, W = { t: 'metal', c: 0xa8a49a }, X = { t: 'truck_rust', fit: true };
    const B = { t: 'metal_dark', c: 0x8c9096 }, SN = { t: 'roof_snow' };
    this.main = this.part(g => {
      g.box(0, .32, -.02, .92, .18, 3.2, D);
      // короткая морда, чёрная планка между фарами, бампер
      loft(g, [[1.28, .77, .79], [1.28, 1.27, .765], [1.47, 1.20, .73], [1.63, 1.05, .72], [1.70, .82, .745], [1.70, .77, .755]], P); g.quad([-.74, .82, 1.706], [.74, .82, 1.706], [.73, .985, 1.672], [-.73, .985, 1.672], { t: 'metal_dark', c: 0x4a4c50 }); g.quad([-.085, .835, 1.714], [.085, .835, 1.714], [.085, .965, 1.690], [-.085, .965, 1.690], { t: 'pigeon', fit: true });
      loft(g, [[1.53, .34, .80], [1.53, .78, .80], [1.70, .78, .76], [1.755, .66, .74], [1.755, .40, .74], [1.70, .32, .75]], P); g.quad([-.52, .40, 1.762], [.52, .40, 1.762], [.52, .60, 1.762], [-.52, .60, 1.762], { t: 'metal_dark', c: 0x3c3e42 }); for (const y of [.45, .50, .55]) g.box(0, y, 1.762, 1.0, .012, .012, W); g.at(0, .47, 1.775, 0, q => q.quad([-.23, -.05, 0], [.23, -.05, 0], [.23, .10, 0], [-.23, .10, 0], { t: 'plate', fit: true, v0: .26, vh: .48 })); for (const s of [1, -1]) g.box(s * .63, .48, 1.75, .13, .07, .02, { t: 'glow_white', c: 0x8a8e92 });
      g.quad([-.60, 1.055, 1.634], [.60, 1.055, 1.634], [.62, 1.206, 1.476], [-.62, 1.206, 1.476], { ...SN, c: 0xd0d4d8 }); g.box(0, 1.262, 1.30, 1.5, .02, .09, B);
      for (const s of [1, -1]) {
        // борт кабины: порог, дверь, шов, ручка
        g.quad([s * .80, .36, .70], [s * .80, .36, .0], [s * .80, .78, .0], [s * .80, .78, .70], P); g.quad([s * .80, .77, 1.29], [s * .80, .77, .0], [s * .775, 1.27, .0], [s * .775, 1.27, 1.29], P); g.box(s * .79, .28, .34, .10, .13, .76, D);
        g.box(s * .77, .40, -.34, .05, .30, .66, B); for (const [z, y0, y1] of [[.06, .42, 1.26], [1.10, .80, 1.26]]) g.quad([s * .806, y0, z + .008], [s * .806, y0, z - .008], [s * .782, y1, z - .008], [s * .782, y1, z + .008], { t: 'metal_dark', c: 0x3a3c40 }); g.box(s * .802, 1.10, .20, .03, .035, .16, D); g.box(s * .800, .92, 1.22, .016, .03, .07, { t: 'glow_amber', c: 0x9a7a50 }); g.at(s * .803, .97, .60, s * Math.PI / 2, q => q.quad([-.15, -.13, 0], [.15, -.13, 0], [.148, .16, -.012], [-.148, .16, -.012], { t: 'pigeon', fit: true }));
        g.quad([s * .806, .36, .70], [s * .806, .36, .02], [s * .806, .70, .02], [s * .806, .70, .70], { ...X, u0: s > 0 ? 0 : 1, uw: s > 0 ? .6 : -.6 });
        g.quad([s * .75, .66, 1.22], [s * .75, .66, .06], [s * .75, 1.25, .06], [s * .75, 1.25, 1.22], { t: 'leather', c: 0x8a8a8c }); g.box(s * .775, 1.255, .64, .07, .03, 1.28, B);
        // стойки, форточка, зеркало
        g.beam([s * .765, 1.27, 1.27], [s * .70, 1.90, 1.0], .075, .075, B); g.beam([s * .765, 1.27, .05], [s * .71, 1.90, .10], .12, .10, P); g.beam([s * .765, 1.27, .96], [s * .728, 1.88, .88], .028, .028, B);
        g.beam([s * .77, 1.32, 1.14], [s * .93, 1.38, 1.12], .03, .03, D); g.box(s * .97, 1.28, 1.12, .13, .23, .075, { t: 'truck_paint', c: C, s: 1.3, f: { back: { t: 'glass', fit: true } } });
        // арки
        arch(g, 1.12, .40, .41, .47, s * .60, s * .845, B, .02, Math.PI - .02, 8); arch(g, -1.12, .40, .41, .47, s * .60, s * .845, B, .02, Math.PI - .02, 8); g.box(s * .70, .20, -1.60, .22, .28, .025, { t: 'metal_dark', c: 0x5a5a60 }); g.box(s * .71, .62, 1.08, .12, .16, .62, D);
      }
      if (this.fog) { const F = { t: 'mist', fit: true, g: 1 }; g.quad([-.76, 1.28, 1.275], [.76, 1.28, 1.275], [.69, 1.90, 1.01], [-.69, 1.90, 1.01], F); for (const s of [1, -1]) g.quad([s * .764, 1.28, 1.22], [s * .764, 1.28, .08], [s * .705, 1.90, .11], [s * .705, 1.90, 1.0], F); g.quad([-.52, 1.42, .065], [.52, 1.42, .065], [.52, 1.80, .09], [-.52, 1.80, .09], F); }
      // задняя стенка кабины и крыша
      g.quad([.79, .36, .0], [-.79, .36, .0], [-.78, 1.42, .05], [.78, 1.42, .05], P); g.quad([.72, 1.80, .085], [-.72, 1.80, .085], [-.72, 1.92, .10], [.72, 1.92, .10], P); for (const s of [1, -1]) g.quad([s * .78, 1.42, .05], [s * .52, 1.42, .05], [s * .52, 1.80, .085], [s * .74, 1.80, .085], P);
      loft(g, [[1.06, 1.87, .745], [.95, 1.965, .68], [.20, 1.975, .68], [.03, 1.88, .745]], P); loft(g, [[.92, 1.97, .60], [.86, 2.0, .54], [.28, 2.01, .54], [.24, 1.975, .60]], SN); g.quad([-.68, 1.885, 1.035], [.68, 1.885, 1.035], [.68, 1.80, 1.062], [-.68, 1.80, 1.062], { t: 'metal_dark', c: 0x2c2e32 });
      g.box(0, 1.262, 1.265, 1.52, .035, .05, B); g.quad([-.6, 1.875, .96], [.6, 1.875, .96], [.6, 1.875, .14], [-.6, 1.875, .14], { t: 'ceiling', c: 0xa8a8a8 });
      // салон: ровная тёмная панель с экраном
      g.quad([-.78, .66, 1.26], [.78, .66, 1.26], [.78, .66, .05], [-.78, .66, .05], { t: 'stamp_floor' }); for (const x of [.38, -.38]) { g.box(x, .70, .34, .60, .27, .52, { t: 'seat', s: 1, c: 0x9a9ca0 }); g.save().move(x, .95, .12).rotX(-.12); g.box(0, 0, 0, .58, .54, .12, { t: 'seat', s: 1, c: 0x9a9ca0 }); g.box(0, .56, 0, .28, .16, .09, { t: 'seat', s: 1, c: 0x9a9ca0 }); g.restore(); } g.box(0, .70, .42, .14, .20, .56, D);
      loft(g, [[1.26, .92, .76], [1.26, 1.262, .76], [1.05, 1.27, .75], [.99, 1.22, .75], [1.02, 1.0, .75], [1.10, .92, .76]], { t: 'dash', s: 1, c: 0x9c9ea2 }); g.box(-.42, 1.03, 1.0, .4, .12, .02, { t: 'metal_dark', c: 0x5c5e62 }); for (const x of [-.60, -.24]) g.box(x, 1.17, .995, .12, .045, .02, D); g.box(0, 1.07, 1.0, .33, .16, .025, { t: 'metal_dark', c: 0x2a2c30 });
      g.box(.08, .88, .62, .05, .16, .05, D); g.box(.08, 1.03, .62, .07, .06, .08, { t: 'metal_dark', c: 0x3a3c40 }); g.box(0, 1.79, .95, .22, .07, .025, { ...D, f: { back: { t: 'glass', fit: true } } });
      for (const x of [.32, -.32]) g.beam([x, 1.285, 1.29], [x + .24, 1.42, 1.235], .014, .014, D);
      // кузов: железные борта, рифлёный пол
      const top = .82 + BED.h, L = 1.56, zc = (BED.z0 + BED.z1) / 2; g.box(0, .72, zc, 1.62, .10, L + .06, { t: 'stamp_floor', s: 1, c: 0xb0b2b4 });
      for (const s of [1, -1]) { g.box(s * .785, .72, zc, .05, top - .72, L, P); g.box(s * .814, .90, zc, .012, .022, L - .06, D); g.box(s * .814, 1.06, zc, .012, .022, L - .06, D); g.box(s * .785, top, zc, .07, .025, L, B); for (const z of [BED.z0 + .03, BED.z1 - .02]) g.box(s * .80, .72, z, .055, top - .70, .07, { t: 'truck_paint', c: C, s: 1.3 }); g.quad([s * .812, .74, BED.z1], [s * .812, .74, BED.z0], [s * .812, 1.0, BED.z0], [s * .812, 1.0, BED.z1], { ...X, u0: .2, uw: .8, v0: .4, vh: .5 }); g.box(s * .785, top + .025, zc, .05, .02, L - .3, SN); }
      g.box(0, .72, BED.z0 - .035, 1.42, top - .72, .05, P); g.box(0, 1.02, BED.z0 - .065, .34, .035, .02, D); g.box(0, top, BED.z0 - .035, 1.42, .025, .06, B); g.box(0, .82, -.075, 1.5, .62, .05, { t: 'metal_dark', c: 0x7c8086 }); for (const x of [-.7, .7]) g.box(x, .82, -.06, .05, .72, .05, B); g.box(0, 1.50, -.06, 1.45, .05, .05, B);
      g.box(0, .36, -1.70, 1.54, .20, .12, D); g.at(0, .60, -1.752, Math.PI, q => q.quad([-.23, -.05, 0], [.23, -.05, 0], [.23, .10, 0], [-.23, .10, 0], { t: 'plate', fit: true, v0: .26, vh: .48 })); g.save().move(-.5, .36, -1.5).rotX(-Math.PI / 2); g.cyl(0, 0, 0, .04, .04, .32, 6, D); g.restore();
    });
    const u = this.up;
    this.extra = this.part(g => {
      g.box(0, -9, 0, .01, .01, .01, D);
      if (u.sides) { for (const s of [1, -1]) { for (let k = 0; k < 2; k++) g.box(s * .785, 1.28 + k * .2, -.90, .035, .12, 1.56, { t: 'boards_wood', c: 0xd8c8a8 }); for (const z of [-1.64, -.90, -.16]) g.box(s * .81, 1.20, z, .035, .46, .05, { t: 'metal', c: C }); } for (let k = 0; k < 2; k++) g.box(0, 1.28 + k * .2, -1.70, 1.54, .12, .035, { t: 'boards_wood', c: 0xd8c8a8 }); }
      if (u.antenna) { g.beam([-.70, 1.93, .16], [-.78, 3.3, -.1], .02, .02, { t: 'metal' }); g.ball(-.78, 3.3, -.1, .04, .04, .04, { t: 'white', c: 0x8a7c68 }, 5, 3); }
      if (u.winch) { g.box(0, .32, 1.80, .5, .15, .14, D); g.save().move(-.2, .40, 1.83).rotZ(-Math.PI / 2); g.cyl(0, 0, 0, .07, .07, .4, 7, { t: 'rust', s: .5 }); g.restore(); g.box(.16, .26, 1.90, .05, .1, .06, { t: 'metal', c: 0x7a5a48 }); }
      if (u.bar) { g.box(0, 1.96, .94, 1.24, .05, .08, D); }
      if (u.garland) for (let i = 0; i < 14; i++) { const t = i / 13; g.box(-.72 + t * 1.44, 1.80 + Math.sin(t * Math.PI * 3) * .02, 1.075 - Math.abs(t - .5) * .02, .035, .045, .035, i % 5 === 3 ? { t: 'metal_dark', c: 0x6a6a66 } : { t: 'glow_amber', g: 1 }); }
    });
    const bar = gl => g => { g.box(0, -9, 0, .01, .01, .01, D); if (u.bar) for (const x of [-.48, -.17, .17, .48]) { g.save().move(x, 2.08, .94).rotX(Math.PI / 2); g.cyl(0, -.05, 0, .07, .095, .1, 8, W); g.restore(); g.at(x, 2.08, .995, 0, q => q.quad([-.085, -.085, 0], [.085, -.085, 0], [.085, .085, 0], [-.085, .085, 0], { t: 'headlight', fit: true, g: gl })); } }; this.barOn = this.part(bar(1)); this.barOff = this.part(bar(0));
    this.lights(this.lit, this.brake);
  }
  setPaint(p) { this.paint = p; this.rebuild(); }
  lights(on, brake) { this.lit = !!on; this.brake = !!brake; this.headOn.visible = this.lit; this.headOff.visible = !this.lit; this.signOn.visible = this.lit; this.signOff.visible = !this.lit; this.tailOn.visible = this.lit || this.brake; this.tailOff.visible = !this.tailOn.visible; if (this.barOn) { this.barOn.visible = this.lit; this.barOff.visible = !this.lit; } for (const c of this.cones) c.visible = this.lit; }
  sync(v, dt, t) {
    this.root.position.copy(v.pos); this.root.quaternion.copy(v.q);
    v.wheels.forEach((w, i) => { const p = this.wheels[i]; p.pivot.position.set(w.x, w.y - (.42 - w.comp), w.z); p.pivot.rotation.y = w.steer; p.mesh.rotation.x = w.spin % 6.2832; });
    this.swm.rotation.y = v.steer * 5.2; this.nSpeed.rotation.z = 2.3 - Math.min(1.05, Math.abs(v.speed) / 25) * 4.6; this.nFuel.rotation.z = 1.9 - v.fuel / v.tank * 3.8;
    const ax = v.acc.dot(v.left), az = v.acc.dot(v.fwd); const c = this.ch || (this.ch = { x: 0, z: 0, vx: 0, vz: 0 }); const h = Math.min(dt, .03); c.vx += (-ax * 1.4 - c.x * 60 - c.vx * 2.2) * h; c.vz += (-az * 1.4 - c.z * 60 - c.vz * 2.2) * h; c.x = Math.max(-.9, Math.min(.9, c.x + c.vx * h)); c.z = Math.max(-.9, Math.min(.9, c.z + c.vz * h)); this.charm.rotation.set(-c.z, t * .3 % .5 - .2, c.x);
  }
}
