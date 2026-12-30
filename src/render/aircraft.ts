// The AC-130 that drops everyone, and comes back with supplies: where it is, its ramp, propellers and lights. The model is in models/plane.ts.
import * as THREE from 'three';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { lerp, smooth } from '../shared/math.ts';
import { PAINT } from './look/materials.ts';
import { newPlace, turned, type Place } from './models/frames.ts';
import { PLANE, planeBody, planeDoor, planeRamp, propDisc, propeller } from './models/plane.ts';

const place = newPlace(), BAY = 90; // m: people inside are drawn within this
/** where the plane is and how it is turned, with a slow bank and bob. Its origin is the middle of the cargo floor. The answer is shared: use it before the next call */
export function planePlace(f: Frame): Place { const a = f.match.plane, t = f.t; place.x = lerp(a.prev.x, a.pos.x, f.alpha); place.y = lerp(a.prev.y, a.pos.y, f.alpha) + Math.sin(t * 0.55) * 0.22 + Math.sin(t * 1.9) * 0.03; place.z = lerp(a.prev.z, a.pos.z, f.alpha); return turned(place, Math.sin(t * 0.43 + 1) * 0.007 + 0.012, a.yaw, Math.sin(t * 0.31) * 0.022 + Math.sin(t * 1.7) * 0.003); }
/** hips of passenger i in the space of the plane: x, y, z and the way they face */
export function planeSeat(i: number, o: { x: number; y: number; z: number; yaw: number }) { const s = i % 2 ? 1 : -1; o.x = s * PLANE.seatX; o.y = PLANE.seatY; o.z = PLANE.seatZ + Math.floor(i / 2) * PLANE.seatGap; o.yaw = s * Math.PI / 2; return o; }
/** true while the people on the benches can be seen: from inside, or from behind and below when the ramp is open. A shut hull hides all fifty */
export function cabinShown(f: Frame): boolean {
  const a = f.match.plane; if (!a.active) return false; const e = f.stage.camera.position, dx = e.x - a.pos.x, y = e.y - a.pos.y, dz = e.z - a.pos.z; if (dx * dx + y * y + dz * dz > BAY * BAY) return false;
  const c = Math.cos(a.yaw), s = Math.sin(a.yaw), x = dx * c - dz * s, z = dx * s + dz * c; if (Math.abs(x) < 2.2 && y > -1 && y < 3.6 && z > -9.6 && z < 11) return true; return a.ramp > 0.01 && 2.05 * (z - 5.5) - 5.5 * y > 8;
}

export function createAircraft(stage: Stage, _world: World): Layer {
  const all = new THREE.Group(), add = (g: THREE.BufferGeometry, at: readonly number[] = [0, 0, 0]) => { const m = new THREE.Mesh(g, PAINT); m.position.set(at[0], at[1], at[2]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; all.add(m); return m; };
  add(planeBody()); const ramp = add(planeRamp(), PLANE.ramp), door = add(planeDoor(), PLANE.door), props = new THREE.InstancedMesh(propeller(), PAINT, 4), haze = stage.unlit(new THREE.MeshBasicMaterial({ color: '#4a4a46', transparent: true, opacity: 0.17, depthWrite: false, side: THREE.DoubleSide }), 1), discs = new THREE.InstancedMesh(propDisc(), haze, 4), lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.19, 0.17, 0.27), new THREE.MeshBasicMaterial({ fog: false }), 8);
  for (const m of [props, discs, lamps]) { m.frustumCulled = false; all.add(m); } props.castShadow = true; all.matrixAutoUpdate = false; all.visible = false; stage.scene.add(all);
  const m = new THREE.Matrix4(), col = new THREE.Color(), v = new THREE.Vector3(), glow = stage.glow; let shown = -1;
  for (let i = 0; i < 4; i++) { const p = PLANE.props[i], l = PLANE.lights[i >> 1]; discs.setMatrixAt(i, m.makeTranslation(p[0], p[1], p[2] - 0.02)); lamps.setMatrixAt(i, m.makeTranslation(l[0] * 1.06, l[1] + (i % 2 ? 0.1 : -0.1), l[2])); lamps.setColorAt(i, col.set('#220000')); }
  PLANE.lamps.forEach((z, i) => { lamps.setMatrixAt(4 + i, m.makeScale(1.2, 0.35, 2.8).setPosition(0, 3.125, z)); lamps.setColorAt(4 + i, col.set('#f3e8d0')); });
  const at = (p: readonly number[]) => v.set(p[0], p[1], p[2]).applyMatrix4(all.matrix), IN = [0, 2.2, 3.6], IN2 = [0, 2.4, -3.5];
  return {
    update(f: Frame) {
      const a = f.match.plane; all.visible = a.active; if (!a.active) return; const p = planePlace(f), r = p.r, t = f.t; all.matrix.set(r[0], r[1], r[2], p.x, r[3], r[4], r[5], p.y, r[6], r[7], r[8], p.z, 0, 0, 0, 1); all.matrixWorldNeedsUpdate = true;
      const o = smooth(0, 1, a.ramp); ramp.rotation.x = o * PLANE.rampTurn; door.rotation.x = o * PLANE.doorTurn; for (let i = 0; i < 4; i++) { const q = PLANE.props[i]; m.makeRotationZ(-t * 23 - i * 0.7); m.setPosition(q[0], q[1], q[2]); props.setMatrixAt(i, m); } props.instanceMatrix.needsUpdate = true;
      const go = a.jumpOpen ? 1 : 0, mood = go + (glow.on ? 2 : 0); if (mood !== shown) { shown = mood; for (let i = 4; i < 8; i++) lamps.setColorAt(i, col.set(!glow.on ? '#f3e8d0' : go ? '#3d8a50' : '#a8402e')); for (let i = 0; i < 4; i++) lamps.setColorAt(i, col.set(i % 2 ? (go ? '#3a0c08' : '#ff4a30') : go ? '#58f07a' : '#0b2a12')); lamps.instanceColor!.needsUpdate = true; }
      if (!glow.on) return; at(PLANE.tipL); glow.add(v.x, v.y, v.z, 1.3, 0.16, 0.1, 1.5); at(PLANE.tipR); glow.add(v.x, v.y, v.z, 0.12, 1.2, 0.3, 1.5); at(PLANE.tail); glow.add(v.x, v.y, v.z, 1, 0.95, 0.85, 1.1); if (t % 1.3 < 0.09) { at(PLANE.fin); glow.add(v.x, v.y, v.z, 2, 0.5, 0.4, 3); at(PLANE.belly); glow.add(v.x, v.y, v.z, 2, 0.5, 0.4, 3); }
      if (!cabinShown(f)) return; for (const l of PLANE.lights) { at(l); glow.add(v.x, v.y, v.z, go ? 0.15 : 1.2, go ? 1.2 : 0.14, go ? 0.3 : 0.08, 0.5); } const R = go ? 0.25 : 1, G = go ? 1 : 0.22, B = go ? 0.4 : 0.12; at(IN); glow.put(v.x, v.y, v.z, 7, R, G, B); at(IN2); glow.put(v.x, v.y, v.z, 8, 0.75 * R, 0.75 * G, 0.75 * B);
    },
  };
}
