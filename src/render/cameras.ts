// STUB: behind the shoulder. To be replaced.
import * as THREE from 'three';
import { dirFrom, lerp, v3 } from '../shared/math.ts';
import type { MatchState, Pawn, World } from '../shared/types.ts';
import type { Settings } from '../shared/view.ts';
export interface CameraRig { firstPerson: boolean; /** magnification of the sight in use, else 1 */ zoom: number; update(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, alpha: number, dt: number, s: Settings): void; reset(): void }
export function createCameraRig(_world: World): CameraRig {
  const d = v3();
  return { firstPerson: false, zoom: 1, reset() {}, update(cam, _m, me, a, _dt, s) { const y = me.intent.yaw, p = me.intent.pitch, X = lerp(me.prev.x, me.pos.x, a), Y = lerp(me.prev.y, me.pos.y, a), Z = lerp(me.prev.z, me.pos.z, a); dirFrom(y, p, d); const b = this.firstPerson ? 0 : 3.2, r = this.firstPerson ? 0 : 0.6; cam.position.set(X - d.x * b + Math.cos(y) * r, Y + 1.65 - d.y * b, Z - d.z * b - Math.sin(y) * r); cam.rotation.set(p, y, 0, 'YXZ'); if (cam.fov !== s.fov) { cam.fov = s.fov; cam.updateProjectionMatrix(); } } };
}
