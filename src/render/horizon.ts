// What lies beyond the island: flat-bottomed clouds that drift, and the pale outlines of other islands far out at sea.
import * as THREE from 'three';
import { hash, vn } from '../world/noise.ts';
import { facet } from './look/style.js';
import type { Stage } from '../shared/view.ts';

export function addHorizon(stage: Stage): (t: number) => void {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + (hash(Math.round(x * 50) + Math.round(y * 50) * 37, Math.round(z * 50)) - 0.5) * 0.24; p.setXYZ(i, x * q, Math.max(-0.22, y * q), z * q); }
  const puffs: number[][] = []; for (let i = 0; i < 30; i++) { const a = i / 30 * 6.283 + (hash(i, 1) - 0.5) * 0.25, r = 1500 + hash(i, 2) * 2100, y = 560 + hash(i, 3) * 420, s = 60 + hash(i, 4) * 80; for (let k = -2; k <= 2; k++) puffs.push([Math.cos(a) * r - Math.sin(a) * k * s * 0.85, y, Math.sin(a) * r + Math.cos(a) * k * s * 0.85, s * (1.12 - Math.abs(k) * (0.24 + hash(i, k + 9) * 0.12))]); }
  const mat = new THREE.MeshToonMaterial({ color: '#fff3dc', emissive: '#7d6a58', emissiveIntensity: 0.55, fog: false }), clouds = new THREE.InstancedMesh(facet(g), mat, puffs.length), o = new THREE.Object3D(); puffs.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set(0, i, 0); o.scale.set(s * 1.3, s * 0.66, s * 1.05); o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); }); clouds.frustumCulled = false; clouds.name = 'isle-clouds'; stage.scene.add(clouds);
  const sky = (stage as { sky?: { cloud?: THREE.Material; was: number | null } }).sky; if (sky) { sky.cloud = mat; sky.was = null; }   // the sky colours its clouds by the hour
  for (const [r, seed, high, mist] of [[3000, 3, 150, 0.62], [4100, 11, 330, 0.8]]) {
    const P: number[] = [], n = 160, at = (i: number) => { const a = i / n * 6.2832, u = (i % n) / n * 24, h = Math.max(0, vn(u + seed, seed) - 0.56) * 2.3 * high * (0.6 + vn(u * 5, seed + 4) * 0.8); return [Math.cos(a) * r, h > 2 ? h : -30, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); P.push(...a, ...b, a[0], -40, a[2], ...b, b[0], -40, b[2], a[0], -40, a[2]); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    // the feet of the hills melt into the haze, so they never seem to float when seen from the air
    const m = new THREE.Mesh(q, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { amb: { value: stage.amb }, haze: { value: stage.haze }, base: { value: new THREE.Color('#4d7277') }, mist: { value: mist } }, vertexShader: 'varying float y; void main(){ y=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying float y; uniform vec3 amb,haze,base; uniform float mist; void main(){ gl_FragColor=vec4(mix(haze,mix(base*amb,haze,mist),smoothstep(-5.,${(high * 0.45).toFixed(1)},y)),1.);\n#include <colorspace_fragment>\n}` })); m.frustumCulled = false; m.renderOrder = -5 - r / 1e4; m.name = 'isle-far'; stage.scene.add(m);
  }
  return t => { clouds.rotation.y = t * 0.0006; };
}
