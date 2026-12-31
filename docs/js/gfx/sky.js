// Небо полярной ночи: сумеречная полоса, звёзды, луна, северное сияние.
import { THREE, U, FOG } from './psx.js';
export const skyU = { uTop: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uStar: { value: 1 }, uAurora: { value: 0 }, uAurHue: { value: 0 }, uMoon: { value: new THREE.Vector4(.4, .5, -.6, 1) }, uSun: { value: new THREE.Vector4(0, -.2, 1, 0) }, uCloud: { value: 0 } };
export function makeSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...skyU }, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `
varying vec3 vD; uniform vec3 uTop,uMid; uniform float uStar,uAurora,uAurHue,uTime,uCloud; uniform vec4 uMoon,uSun; ${FOG}
float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15; }
void main(){
  vec3 d=normalize(vD); float y=max(d.y,0.); vec3 hor=fogCol(d);
  vec3 c=mix(hor,uMid,smoothstep(0.,.28,y)); c=mix(c,uTop,smoothstep(.18,.85,y));
  float clr=1.-uCloud;
  if(uStar>.01&&d.y>.02){ vec3 a=abs(d); vec2 g=(a.y>a.x&&a.y>a.z)?d.xz/a.y:(a.x>a.z?d.zy/a.x:d.xy/a.z); g*=64.; vec2 id=floor(g); float r=h(id+floor(d.xy*0.)); if(r>.972){ vec2 q=fract(g)-.5-(vec2(h(id+3.),h(id+7.))-.5)*.6; float s=step(max(abs(q.x),abs(q.y)),.10+.12*step(.995,r)); float tw=.65+.35*sin(uTime*(1.+r*3.)+r*900.); c+=s*tw*uStar*clr*smoothstep(.02,.2,d.y)*mix(vec3(.75,.85,1.),vec3(1.,.9,.75),h(id+11.)); } }
  if(uMoon.w>.01){ float k=dot(d,normalize(uMoon.xyz)); vec3 mc=vec3(.93,.95,1.); float disc=step(.99915,k); vec3 mr=normalize(cross(vec3(0.,1.,0.),normalize(uMoon.xyz))); vec2 q=vec2(dot(d,mr),d.y-normalize(uMoon.xyz).y)*46.; c=mix(c,mc*(.74+.2*step(.5,n(q*3.4+5.))),disc*uMoon.w*clr); c+=mc*(pow(max(k,0.),420.)*.26*(1.-disc)+pow(max(k,0.),40.)*.06)*uMoon.w; }
  if(uSun.w>.001){ float k=dot(d,normalize(uSun.xyz)); c=mix(c,vec3(.98,.92,.78),step(.9982,k)*uSun.w); c+=vec3(.86,.66,.44)*(pow(max(k,0.),90.)*.5+pow(max(k,0.),9.)*.2)*uSun.w; }
  if(uAurora>.01&&d.y>.02){
    // ленты: линии на «потолке» неба, размазанные вверх лучами
    vec3 acc=vec3(0.); vec2 b=d.xz/(d.y+.16); float az=atan(d.x,-d.z);
    vec3 lo=mix(vec3(.44,.66,.58),vec3(.70,.62,.50),uAurHue), hi=mix(vec3(.40,.40,.48),vec3(.58,.44,.40),uAurHue);
    for(int i=0;i<12;i++){ float k=float(i)/11.; vec2 p=b*(1.+k*.62);
      float w1=sin(p.x*.42+uTime*.031)*1.15+(n(vec2(p.x*.8-uTime*.03,3.))-.5)*1.9, w2=sin(p.x*.31-uTime*.022+2.)*1.4+(n(vec2(p.x*.65+uTime*.025,9.))-.5)*2.2;
      float l1=exp(-abs(p.y+2.1-w1)*3.4), l2=exp(-abs(p.y+4.4-w2)*2.1), l3=exp(-abs(p.y-1.6+w2*.7)*3.)*.55;
      float ray=.35+.65*n(vec2(p.x*7.+w1*1.5,uTime*.35+k)); acc+=mix(lo,hi,smoothstep(.05,.95,k))*(l1+l2*.8+l3)*ray*(1.-k*.78); }
    c+=acc*.17*uAurora*clr*smoothstep(.02,.16,d.y);
  }
  if(uCloud>.01){ vec2 p=d.xz/(d.y+.16)*.9+uTime*.006; float f=smoothstep(.42,.85,fb(p)+uCloud*.35-.1)*uCloud; c=mix(c,mix(hor,uMid,.45)*1.06,f*smoothstep(0.,.12,d.y)); }
  gl_FragColor=vec4(c,1.);
}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 14), m); s.frustumCulled = false; s.renderOrder = -100; return s;
}

/* ---------- снегопад: точки в кубе вокруг камеры ---------- */
export const snowU = { uOff: { value: new THREE.Vector3() }, uAmt: { value: .5 }, uBox: { value: 34 }, uSmear: { value: 0 }, uRoof: { value: new THREE.Vector4(0, 0, 0, 0) }, uRoofR: { value: new THREE.Vector3(1, 0, 0) } };
export function makeSnow(count = 2600) {
  const g = new THREE.BufferGeometry(), a = new Float32Array(count * 4); for (let i = 0; i < count * 4; i++) a[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 4));
  const { LIGHTS } = PSX;
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, ...snowU }, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform vec4 uRoof; uniform vec3 uRoofR,uOff; uniform float uAmt,uBox,uTime; varying vec3 vC; ${LIGHTS}${FOG}
      void main(){ vec3 b=vec3(uBox,uBox*.7,uBox); vec3 q=seed.xyz*b+uOff*(.7+seed.w*.6); q.x+=sin(uTime*(.6+seed.w)+seed.z*40.)*.5; q.z+=cos(uTime*(.5+seed.w)+seed.x*40.)*.5; vec3 p=mod(q-uCam+b*.5,b)-b*.5+uCam; vec4 vp=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*vp; if(seed.w>uAmt||vp.z>-.6) gl_Position=vec4(2.,2.,2.,1.); vec2 rd=p.xz-uRoof.xy; rd=vec2(rd.x*uRoofR.x-rd.y*uRoofR.y,rd.x*uRoofR.y+rd.y*uRoofR.x); if(abs(rd.x)<uRoof.z&&abs(rd.y)<uRoof.w&&p.y<uRoofR.z) gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=-vp.z<7.?2.:1.; vec3 L=lightAt(p,vec3(0.,1.,0.)); vC=applyFog(vec3(.90,.905,.91)*(L*.95+.05),p); }`,
    fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; return p;
}
import * as PSX from './psx.js';
