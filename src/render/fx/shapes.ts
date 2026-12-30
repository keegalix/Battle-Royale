// The few shapes effects are made of. All have flat sides.
import * as THREE from 'three';
import { facet } from '../look/style.js';
import { lin } from './data.ts';
/** a lump: a ball with 20 or 80 sides, a little uneven */
export function lump(detail: 0 | 1, rough = 0.14, seed = 3): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, k = (x: number, y: number, z: number) => { const s = Math.sin(Math.round(x * 50) * 12.9 + Math.round(y * 50) * 78.2 + Math.round(z * 50) * 37.7 + seed) * 43758.5; return 1 - rough + (s - Math.floor(s)) * rough * 2; };
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = k(x, y, z); p.setXYZ(i, x * q, y * q, z * q); } g.deleteAttribute('uv'); return facet(g);
}
/** a short six-sided rod, 1 x 1 x 1, along x: a case, a splinter or a chip, depending on how it is stretched */
export const rod = () => { const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 6).rotateZ(Math.PI / 2); g.deleteAttribute('uv'); return facet(g); };
/** The flame at a muzzle, along -z: one tongue ahead and six flames round it. `part` 0 is the tongue, 1..6 the others: the shader makes each a different length for every shot. */
export function flame(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], part: number[] = [], hot = lin('#fffbe6'), mid = lin('#ffd45e'), tip = lin('#ff8a2a'), v = (p: number[], c: readonly number[], n: number) => { pos.push(p[0], p[1], p[2]); col.push(c[0], c[1], c[2]); part.push(n); };
  const spike = (n: number, root: number[][], belly: number[][], end: number[]) => { const k = root.length; for (let i = 0; i < k; i++) { const j = (i + 1) % k; v(root[i], hot, n); v(root[j], hot, n); v(belly[j], mid, n); v(root[i], hot, n); v(belly[j], mid, n); v(belly[i], mid, n); v(belly[i], mid, n); v(belly[j], mid, n); v(end, tip, n); } };
  const ring = (r: number, z: number, n = 5) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; }); spike(0, ring(0.13, 0.02), ring(0.27, -0.34), [0, 0, -1]);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), at = (r: number, w: number, z: number) => [c * r - s * w, s * r + c * w, z]; spike(i + 1, [at(0.04, -0.09, -0.06), at(0.04, 0, -0.16), at(0.04, 0.09, -0.06), at(0.04, 0, 0.03)], [at(0.4, -0.125, -0.16), at(0.4, 0, -0.27), at(0.4, 0.125, -0.16), at(0.4, 0, -0.06)], at(1, 0, -0.32)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tone', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); return g;
}
/** two triangles, x 0..1 along, y -1..1 across */
export const strip = () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, -1, 0, 1, 1, 0, 0, 1, 0], 3));
/** a mark on a surface: a hole in the middle and an uneven rim, in the x-y plane. `k` 0 hole, 1 rim */
export function mark(): THREE.BufferGeometry {
  const p: number[] = [], k: number[] = [], n = 7, r = (i: number, q: number) => { const a = i / n * Math.PI * 2, w = q * (0.78 + 0.44 * Math.abs(Math.sin(i * 2.4 + q * 3))); return [Math.cos(a) * w, Math.sin(a) * w]; }, tri = (a: number[], b: number[], c: number[], t: number) => { p.push(...a, 0, ...b, 0, ...c, 0); k.push(t, t, t); };
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = r(i, 0.42), b = r(j, 0.42), c = r(i, 1), d = r(j, 1); tri([0, 0], a, b, 0); tri(a, c, d, 1); tri(a, d, b, 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); return g;
}
/** a ring on the ground, radius 1, with n sides. `k` 0 inside, 1 outside */
export function hoop(n = 20): THREE.BufferGeometry { const p: number[] = [], k: number[] = []; for (let i = 0; i < n; i++) { const a = i / n * 6.28318, b = (i + 1) / n * 6.28318, A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)]; p.push(...A, ...B, ...B, ...A, ...B, ...A); k.push(0, 1, 0, 0, 1, 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1)); return g; }
