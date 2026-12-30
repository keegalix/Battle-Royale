// Guns: every magazine sits in its gun. The corners of its top edge, and everything 10 mm further down along the way it slides, must be inside the solid of the gun.
import { ok } from './check.ts';
import * as THREE from 'three';
import { ALL_WEAPONS, WEAPON_SHAPE, weaponParts } from '../src/render/models/weapons.ts';
/** how many closed solids a point is in: signed crossings along a slanted ray */
export function depth(g: THREE.BufferGeometry, x: number, y: number, z: number): number {
  const p = g.getAttribute('position').array, d = new THREE.Vector3(0.137, 0.971, 0.193).normalize(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), h = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3(x, y, z); let k = 0;
  for (let i = 0; i < p.length; i += 9) { a.fromArray(p, i).sub(o); b.fromArray(p, i + 3).sub(o); c.fromArray(p, i + 6).sub(o); n.copy(b).sub(a).cross(h.copy(c).sub(a)); const s = n.dot(d); if (Math.abs(s) < 1e-16) continue; const t = n.dot(a) / s; if (t <= 0) continue; h.copy(d).multiplyScalar(t); const e = (u: THREE.Vector3, v: THREE.Vector3) => (new THREE.Vector3().copy(v).sub(u).cross(new THREE.Vector3().copy(h).sub(u))).dot(n) >= 0; if (e(a, b) && e(b, c) && e(c, a)) k += s > 0 ? 1 : -1; } return k;
}
for (const hi of [true, false]) for (const id of ALL_WEAPONS) {
  const g = weaponParts(id, hi), [ox, oy, oz] = WEAPON_SHAPE[id].magOut; if (!g.mag) continue;
  for (const [name, m] of [['standard', g.mag], ['extended', g.magExt!]] as const) {
    const p = m.getAttribute('position').array, along = (i: number) => -(p[i] * ox + p[i + 1] * oy + p[i + 2] * oz); let top = -9; for (let i = 0; i < p.length; i += 3) top = Math.max(top, along(i)); let out = 0, n = 0, seen = new Set<string>();
    for (let i = 0; i < p.length; i += 3) { if (along(i) < top - 0.0015) continue; const key = [p[i], p[i + 1], p[i + 2]].map(v => v.toFixed(5)).join(); if (seen.has(key)) continue; seen.add(key); for (const s of [0, 0.005, 0.01]) { n++; if (depth(g.body, p[i] + ox * s, p[i + 1] + oy * s, p[i + 2] + oz * s) < 1) out++; } }
    ok(n >= 12 && !out, `${id} ${hi ? '' : 'plain '}${name} magazine sits at least 10 mm inside (${n - out} of ${n} points)`);
  }
}
