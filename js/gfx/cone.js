// Световой конус (прожектор маяка): аддитивная оболочка вдоль +z.
import { THREE, U, SNAP } from './psx.js';
export function makeCone(r0, r1, len, col = [1, .93, .72]) {
  const geo = new THREE.CylinderGeometry(r1, r0, len, 12, 1, true); geo.translate(0, len / 2, 0); geo.rotateX(Math.PI / 2);
  const mat = new THREE.ShaderMaterial({ uniforms: { ...U, uK: { value: .4 }, uC: { value: new THREE.Vector3(...col) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `varying float vT; varying vec3 vN2,vV; ${SNAP} void main(){ vT=uv.y; vec4 p=modelViewMatrix*vec4(position,1.); vN2=normalMatrix*normal; vV=-p.xyz; gl_Position=snap(projectionMatrix*p); }`, fragmentShader: 'uniform float uK; uniform vec3 uC; varying float vT; varying vec3 vN2,vV; void main(){ float e=abs(dot(normalize(vN2),normalize(vV))); gl_FragColor=vec4(uC*pow(1.-vT,1.6)*pow(e,1.6)*uK,1.); }' });
  return { geo, mat };
}
