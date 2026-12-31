// Ретро-рендер: низкое разрешение, привязка вершин к сетке, «плывущие» текстуры, 15-битный цвет с дизерингом.
import * as THREE from '../../vendor/three.module.min.js';
import { tex, SNOW_LAYERS } from './textures.js';
import { clamp, lerp } from '../util.js';

export const NL = 10, NS = 3;   // точечные и направленные источники на кадр
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const arr = (n, f) => Array.from({ length: n }, f);

export const U = {
  uTex: { value: null }, uRes: { value: new THREE.Vector2(480, 270) }, uJit: { value: 0 }, uAffine: { value: 0 }, uTime: { value: 0 }, uWind: { value: .1 },
  uAmbS: { value: v3(.4, .45, .6) }, uAmbG: { value: v3(.25, .28, .38) }, uDirC: { value: v3() }, uDir: { value: v3(0, 1, 0) },
  uLP: { value: arr(NL, () => new THREE.Vector4(0, -999, 0, 1)) }, uLC: { value: arr(NL, () => v3()) }, uLN: { value: 0 },
  uSP: { value: arr(NS, () => v3()) }, uSD: { value: arr(NS, () => v3(0, 0, 1)) }, uSC: { value: arr(NS, () => v3()) }, uSA: { value: arr(NS, () => v3(40, .9, .7)) },
  uFogA: { value: v3(.1, .14, .24) }, uFogB: { value: v3(.1, .14, .24) }, uFogP: { value: new THREE.Vector4(30, 300, 0, 1) },
  uLit: { value: .7 }, uCam: { value: v3() }, uHole: { value: new THREE.Vector4() }, uHoleP: { value: new THREE.Vector2() }, uAur: { value: v3() }, uIce: { value: v3(-1, -1, -1) }, uSnowL: { value: SNOW_LAYERS },
};

const LIGHTS = `
uniform vec3 uAmbS,uAmbG,uDirC,uDir; uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}]; uniform int uLN;
uniform vec3 uSP[${NS}],uSD[${NS}],uSC[${NS}],uSA[${NS}];
vec3 lightAt(vec3 p, vec3 n){
  vec3 L=mix(uAmbG,uAmbS,n.y*.5+.5)+uDirC*max(dot(n,uDir),0.);
  for(int i=0;i<${NL};i++){ if(i>=uLN)break; vec3 d=uLP[i].xyz-p; float r=uLP[i].w; float q=dot(d,d)/(r*r); if(q<1.){ float a=(1.-q); a*=a; float nl=max(dot(n,d)*inversesqrt(dot(d,d)+.0001),0.)*.8+.2; L+=uLC[i]*a*nl; } }
  for(int i=0;i<${NS};i++){ if(uSC[i].r+uSC[i].g+uSC[i].b<.01)continue; vec3 d=p-uSP[i]; float l=length(d); if(l<uSA[i].x){ vec3 k=d/max(l,.01); float c=dot(k,uSD[i]); float s=smoothstep(uSA[i].z,uSA[i].y,c); float a=1.-l/uSA[i].x; float nl=max(dot(n,-k),0.)*.75+.25; L+=uSC[i]*s*a*a*nl; } }
  return L-max(L-.92,0.)*.66; }`;
const FOG = `
uniform vec3 uFogA,uFogB,uCam; uniform vec4 uFogP;
vec3 fogCol(vec3 d){ vec2 h=normalize(d.xz+vec2(1e-4)); float k=max(dot(h,uFogP.zw),0.); return mix(uFogA,uFogB,k*k*k); }
vec3 applyFog(vec3 c, vec3 wp){ vec3 d=wp-uCam; float f=clamp((length(d)-uFogP.x)/(uFogP.y-uFogP.x),0.,1.); f=f*(2.-f); return mix(c,fogCol(d),f); }`;
const SNAP = `
uniform vec2 uRes; uniform float uJit;
vec4 snap(vec4 p){ if(uJit>.01&&p.w>.05){ vec2 g=uRes*.5/uJit; p.xy=floor(p.xy/p.w*g+.5)/g*p.w; } return p; }`;

const VS = `
uniform float uAffine,uTime,uWind;
attribute vec4 color; attribute vec2 aux;
varying vec3 vUv; varying vec4 vCol; varying vec3 vN,vWp; flat varying float vL;
${SNAP}
void main(){
  vec4 wp=vec4(position,1.); vec3 n=normal; vCol=color;
  #ifdef USE_INSTANCING
  wp=instanceMatrix*wp; n=mat3(instanceMatrix)*n; vCol.rgb*=.8+.3*fract(sin(dot(instanceMatrix[3].xz,vec2(12.9898,78.233)))*43758.5453);
  #endif
  wp=modelMatrix*wp; n=mat3(modelMatrix)*n;
  if(aux.y>.5){ float s=aux.y/255., ph=wp.x*.35+wp.z*.27; wp.x+=(sin(uTime*1.7+ph)+.4*sin(uTime*4.1+ph*2.))*s*uWind; wp.z+=cos(uTime*1.3+ph*1.3)*s*uWind*.7; }
  vec4 cp=projectionMatrix*viewMatrix*wp;
  gl_Position=snap(cp);
  float w=mix(1.,max(cp.w,.35),uAffine); vUv=vec3(uv*w,w);
  vWp=wp.xyz; vN=n; vL=aux.x;
}`;
const FS = `
precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform float uTime,uLit,uSnowL; uniform vec3 uAur,uIce;
varying vec3 vUv; varying vec4 vCol; varying vec3 vN,vWp; flat varying float vL;
${LIGHTS}${FOG}
uniform vec4 uHole; uniform vec2 uHoleP;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
void main(){
  vec4 t=texture(uTex,vec3(vUv.xy/vUv.z,floor(vL+.5)));
  if(t.a<.4) discard;
  #ifndef NOHOLE
  // «окно» в том, что заслоняет героя от камеры сверху: круг на экране, края в шашечку
  if(uHole.w>0.&&vWp.y>uHoleP.y){ vec3 a=uHole.xyz-uCam; float dh=length(a); a/=dh; vec3 v=vWp-uCam; float tt=dot(v,a); if(tt>0.&&tt<dh-uHoleP.x){ float q=length(v-a*tt)*dh/(tt*uHole.w); if(q<.75||q<1.&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5) discard; } }
  #endif
  vec3 n=normalize(vN); if(!gl_FrontFacing) n=-n;
  vec3 L=lightAt(vWp,n); vec3 alb=t.rgb*vCol.rgb; vec3 c=alb*L;
  if(t.a<.9){
    float g=vCol.a, on=g>.995?1.:step(.004,g)*step(g,uLit);
    float tv=step(.62,g)*step(g,.70); float fl=.75+.25*step(.45,fract(sin(floor(uTime*7.)*91.7+g*400.)*437.5));
    vec3 e=t.rgb*(g>.995?vCol.rgb:vec3(1.))*1.18; e=mix(e,vec3(.50,.60,.70)*dot(t.rgb,vec3(.36))*fl,tv*step(g,.994));
    vec3 off=t.rgb*.13*L+vec3(.018,.020,.024);
    c=mix(off,e,on);
  }
  vec3 vd=vWp-uCam; float dist=length(vd);
  if(vL<uSnowL&&dist<26.&&n.y>.5){ vec3 q=floor(vWp*vec3(16.,1.,16.)); float h=h31(q); if(h>.9945){ float tw=sin(uTime*1.6+h*9e3+dot(vd,vec3(1.7)))*.5+.5; c+=L*tw*tw*(1.-dist/26.)*.9; } }
  if(vL==uIce.x||vL==uIce.y||vL==uIce.z){
    vec3 r=reflect(vd/max(dist,.01),n); float fr=pow(1.-max(-vd.y/max(dist,.01),0.),3.); float ik=vL==uIce.z?.35:1.; c+=(uAur*fr*.6+uFogB*fr*.22)*ik;
    for(int i=0;i<${NL};i++){ if(i>=uLN)break; vec3 d=uLP[i].xyz-vWp; float l2=dot(d,d); float rr=uLP[i].w*2.4; if(l2<rr*rr){ float s=max(dot(normalize(r*vec3(1.,.6,1.)),normalize(d*vec3(1.,.6,1.))),0.); c+=uLC[i]*ik*pow(s,22.)*.55*(1.-l2/(rr*rr)); } }
  }
  gl_FragColor=vec4(applyFog(c,vWp),1.);
}`;

export function worldMaterial(o = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U }, defines: o.ground ? { NOHOLE: '' } : {}, vertexShader: VS, fragmentShader: FS, side: o.double ? THREE.DoubleSide : THREE.FrontSide, polygonOffset: !!o.offset, polygonOffsetFactor: o.offset || 0, polygonOffsetUnits: o.offset || 0 });
}
export const M = {};   // материалы, создаются в initMaterials
export function initMaterials(texture) {
  U.uTex.value = texture; U.uIce.value.set(tex('ice'), tex('road_ice'), tex('ice_patch'));
  M.world = worldMaterial(); M.ground = worldMaterial({ ground: true }); /* земля: дыр не бывает */ M.double = worldMaterial({ double: true }); M.decal = worldMaterial({ double: true, offset: -2 });
}

/* ---------- спрайты: ореолы, дым, снежная пыль ---------- */
const FX_VS = `
attribute vec4 iPos; attribute vec4 iUv; attribute vec4 iCol; attribute vec4 iAx;
varying vec2 vUv; varying vec4 vC; varying vec3 vWp;
${SNAP}
void main(){
  vUv=iUv.xy+iUv.zw*vec2(uv.x,1.-uv.y); vC=iCol; vec3 c=iPos.xyz; vec2 q=position.xy*iPos.w; vec4 vp;
  if(iAx.w>1.5){ // лежит на земле
    float cs=cos(iAx.x),sn=sin(iAx.x); vec2 r=vec2(q.x*cs-q.y*sn*iAx.y,q.x*sn+q.y*cs*iAx.y); vWp=c+vec3(r.x,0.,r.y); vp=viewMatrix*vec4(vWp,1.);
  } else { float cs=cos(iAx.x),sn=sin(iAx.x); q=vec2(q.x*cs-q.y*sn,q.x*sn+q.y*cs)*vec2(1.,iAx.y); vp=viewMatrix*vec4(c,1.); vp.xy+=q; vp.z+=iAx.z; vWp=c; }
  gl_Position=snap(projectionMatrix*vp);
}`;
const FX_FS = `
uniform sampler2D uAtlas; uniform float uLitFx; varying vec2 vUv; varying vec4 vC; varying vec3 vWp;
${LIGHTS}${FOG}
void main(){
  vec4 t=texture2D(uAtlas,vUv); vec4 c=t*vC; 
  #ifdef ADDITIVE
  vec3 d=vWp-uCam; float f=clamp((length(d)-uFogP.x)/(uFogP.y-uFogP.x),0.,1.); gl_FragColor=vec4(c.rgb*c.a*(1.-f*f),1.);
  #else
  if(c.a<.02) discard; vec3 L=mix(vec3(1.),lightAt(vWp,vec3(0.,1.,0.))*1.1,uLitFx); gl_FragColor=vec4(applyFog(c.rgb*L,vWp),c.a);
  #endif
}`;
export class Sprites {
  constructor(atlas, max, o = {}) {
    this.max = max; this.n = 0; const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.b = {}; for (const k of ['iPos', 'iUv', 'iCol', 'iAx']) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); this.b[k] = a; }
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...U, uAtlas: { value: atlas }, uLitFx: { value: o.lit ? 1 : 0 } }, vertexShader: FX_VS, fragmentShader: FX_FS, defines: o.add ? { ADDITIVE: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: o.add ? THREE.AdditiveBlending : o.mul ? THREE.NormalBlending : THREE.NormalBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = o.order || 5;
  }
  begin() { this.n = 0; }
  // frame — [u,v,w,h] в атласе; kind: 0 лицом к камере, 2 на земле
  add(x, y, z, size, f, r, g, b, a, rot = 0, asp = 1, push = 0, kind = 0) {
    if (this.n >= this.max) return; const i = this.n++ * 4, B = this.b;
    let q = B.iPos.array; q[i] = x; q[i + 1] = y; q[i + 2] = z; q[i + 3] = size; q = B.iUv.array; q[i] = f[0]; q[i + 1] = f[1]; q[i + 2] = f[2]; q[i + 3] = f[3];
    q = B.iCol.array; q[i] = r; q[i + 1] = g; q[i + 2] = b; q[i + 3] = a; q = B.iAx.array; q[i] = rot; q[i + 1] = asp; q[i + 2] = push; q[i + 3] = kind;
  }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const k in this.b) { const a = this.b[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}

/* ---------- постобработка ---------- */
const POST_FS = `
uniform sampler2D tS; uniform vec2 uRes; uniform float uTime,uDith,uLev,uFade,uFrost,uSleep,uVig,uGlitch,uSat,uFlash,uGrain; uniform vec3 uFadeC,uGrade;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 px=floor(gl_FragCoord.xy); vec2 q=px;
  if(uGlitch>.001){ float ln=floor(px.y/3.); float r=h(vec2(ln,floor(uTime*18.))); if(r<uGlitch*.55) q.x+=floor((h(vec2(ln,floor(uTime*31.)))-.5)*34.*uGlitch); }
  vec3 c=texelFetch(tS,ivec2(clamp(q,vec2(0.),uRes-1.)),0).rgb;
  if(uGlitch>.001){ c.r=mix(c.r,texelFetch(tS,ivec2(clamp(q+vec2(2.,0.),vec2(0.),uRes-1.)),0).r,min(1.,uGlitch*2.)); c+=(h(px+floor(uTime*24.))-.5)*.28*uGlitch; }
  if(uSleep>.001){ vec2 b=vec2(2.+3.*uSleep,0.); c=mix(c,(texelFetch(tS,ivec2(clamp(q+b,vec2(0.),uRes-1.)),0).rgb+texelFetch(tS,ivec2(clamp(q-b,vec2(0.),uRes-1.)),0).rgb+c)/3.,min(1.,uSleep*1.4)); }
  float lum=dot(c,vec3(.3,.55,.15)); float wm=smoothstep(.10,.42,c.r-c.b); c=mix(vec3(lum),c,min(1.,uSat*mix(.10,.50,wm))); c*=uGrade; c=c*(.86+.24*c)-.014; c=max(c,0.)*.97+vec3(.0145,.0145,.0155);
  if(uGrain>.001) c+=(h(px*.731+floor(uTime*11.)*vec2(3.7,9.1))-.5)*uGrain*(1.-.45*lum);
  vec2 u=(px+.5)/uRes-.5; float e=length(u*vec2(1.05,1.15)); c*=1.-uVig*smoothstep(.35,.85,e);
  if(uFrost>.001){ vec2 fp=px/6.; float n=n2(fp)*.55+n2(fp*2.7+9.)*.3+abs(n2(fp*.7+3.)-.5)*.5; float k=smoothstep(.62-uFrost*.5,.92-uFrost*.32,e+n*.34-.1); float cr=step(.52,n2(vec2(px.x*.33+px.y*.18,px.y*.33-px.x*.18)*1.3)); c=mix(c,vec3(.70,.73,.76)*(.66+.28*cr),k*(.46+.32*cr)*min(1.,uFrost*2.)); }
  if(uSleep>.001){ float lid=smoothstep(0.,.10,abs(u.y)-(.5-uSleep*.36)+.05*cos(u.x*3.1)); c*=1.-lid; }
  c+=uFlash;
  c=mix(c,uFadeC,uFade);
  ivec2 ip=ivec2(px)&3; int id=ip.y*4+ip.x;
  float B[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  float d=(B[id]+.5)/16.-.5;
  if(uDith>.5) c=floor(clamp(c,0.,1.)*uLev+.5+d*.95)/uLev;
  gl_FragColor=vec4(clamp(c,0.,1.),1.);
}`;

export class Renderer {
  constructor(canvas) {
    THREE.ColorManagement.enabled = false;
    this.canvas = canvas;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; this.gl.autoClear = false; this.gl.info.autoReset = false; this.gl.sortObjects = true;
    this.rt = new THREE.WebGLRenderTarget(16, 16, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true, stencilBuffer: false, type: THREE.UnsignedByteType });
    this.portal = this.rt.clone(); this.post = { tS: { value: this.rt.texture }, uRes: U.uRes, uTime: U.uTime, uDith: { value: 1 }, uLev: { value: 31 }, uFade: { value: 1 }, uFadeC: { value: v3(.026, .025, .026) }, uFrost: { value: 0 }, uSleep: { value: 0 }, uVig: { value: .86 }, uGlitch: { value: 0 }, uSat: { value: 1 }, uGrain: { value: .05 }, uFlash: { value: 0 }, uGrade: { value: v3(1, 1, 1) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.post, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: POST_FS, depthTest: false, depthWrite: false });
    this.qs = new THREE.Scene(); const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; this.qs.add(q); this.qc = new THREE.Camera();
    this.lines = 270; this.w = 0; this.h = 0;
  }
  // целый масштаб пикселя: каждый игровой пиксель — квадрат N×N экранных
  resize(cssW, cssH, dpr, lines) {
    this.lines = lines || this.lines; const dw = Math.max(1, Math.round(cssW * dpr)), dh = Math.max(1, Math.round(cssH * dpr));
    const small = Math.min(dw * .75, dh), k = Math.max(1, Math.round(small / this.lines)), w = Math.ceil(dw / k), h = Math.ceil(dh / k);
    this.scale = k / dpr;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.gl.setPixelRatio(1); this.gl.setSize(w, h, false); this.rt.setSize(w, h); this.portal.setSize(w, h); U.uRes.value.set(w, h); }
    this.canvas.style.width = (w * k / dpr) + 'px'; this.canvas.style.height = (h * k / dpr) + 'px';
    return this.scale;
  }
  // вид в проёме двери: вторая сцена в свою текстуру
  renderPortal(scene, camera) { const g = this.gl; g.info.reset(); g.setRenderTarget(this.portal); g.clear(); g.render(scene, camera); this.kept = 1; }
  render(list, camera) { // list — сцены по порядку
    const g = this.gl; if (!this.kept) g.info.reset(); this.kept = 0; g.setRenderTarget(this.rt); g.clear();
    for (const s of list) g.render(s, camera);
    g.setRenderTarget(null); g.render(this.qs, this.qc);
  }
}

/* ---------- выбор ближайших источников света ---------- */
export class LightSet {
  constructor() { this.cand = []; }
  clear() { this.cand.length = 0; }
  // интенсивность уже в цвете; r — радиус
  add(x, y, z, r, cr, cg, cb) { this.cand.push({ x, y, z, r, cr, cg, cb, k: 0 }); }
  commit(cam, maxDist = 95) {
    for (const l of this.cand) { const d = Math.hypot(l.x - cam.x, l.y - cam.y, l.z - cam.z); l.d = d; l.k = (l.cr + l.cg + l.cb) * l.r / (d + 6); }
    const c = this.cand.filter(l => l.d < maxDist + l.r); c.sort((a, b) => b.k - a.k);
    const n = Math.min(NL, c.length), P = U.uLP.value, K = U.uLC.value;
    for (let i = 0; i < n; i++) { const l = c[i], f = clamp((maxDist + l.r - l.d) / 22, 0, 1); P[i].set(l.x, l.y, l.z, l.r); K[i].set(l.cr * f, l.cg * f, l.cb * f); }
    U.uLN.value = n;
  }
}
export function setSpot(i, p, d, col, range, inner, outer) { U.uSP.value[i].copy(p); U.uSD.value[i].copy(d).normalize(); U.uSC.value[i].set(col[0], col[1], col[2]); U.uSA.value[i].set(range, Math.cos(inner), Math.cos(outer)); }
export function offSpot(i) { U.uSC.value[i].set(0, 0, 0); }
export { THREE, SNAP, FOG, LIGHTS };
