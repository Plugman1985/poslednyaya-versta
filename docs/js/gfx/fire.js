// Живой огонь за дверцей печки: шестнадцать на двенадцать пикселей, двенадцать кадров в секунду.
import { THREE, U, SNAP } from './psx.js';
export const fireU = { uHeat: { value: .5 } };
let mat = null;
export function fireMesh(w, h) {
  mat = mat || new THREE.ShaderMaterial({ uniforms: { ...fireU, uTime: U.uTime, uRes: U.uRes, uJit: U.uJit }, vertexShader: SNAP + 'varying vec2 vUv; varying float vS; void main(){ vUv=uv; vS=dot(modelMatrix[3].xz,vec2(3.1,1.7)); gl_Position=snap(projectionMatrix*modelViewMatrix*vec4(position,1.)); }', fragmentShader: `
varying vec2 vUv; varying float vS; uniform float uHeat,uTime;
float h(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ vec2 c=(floor(vUv*vec2(16.,12.))+.5)/vec2(16.,12.); float t=floor(mod(uTime,600.)*12.)/12.; float x=c.x+sin(c.y*5.-t*3.)*.05*c.y;
  float f=n(vec2(x*4.+vS,c.y*2.4-t*2.6))*.62+n(vec2(x*9.+vS+7.,c.y*4.2-t*4.4))*.46; f+=.36+uHeat*.40-c.y*(1.42-uHeat*.52)-pow(abs(c.x-.5)*2.,3.)*.5;
  vec3 col=vec3(.055,.032,.026); if(f>.16) col=vec3(.34,.07,.03); if(f>.32) col=vec3(.78,.22,.05); if(f>.50) col=vec3(1.,.50,.12); if(f>.72) col=vec3(1.,.82,.42);
  float lg=step(c.y,.17+.05*step(.5,fract(c.x*1.9+.2))); float e=n(vec2(c.x*13.+vS,c.y*9.+t*.5)); if(lg>.5) col=e>.60-uHeat*.12?vec3(1.,.42,.10):e>.42?vec3(.52,.12,.04):vec3(.10,.055,.04);
  gl_FragColor=vec4(col,1.); }` });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
}
