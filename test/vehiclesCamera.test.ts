// The camera while driving: smooth on the way in and out in both views, no jump in place or speed, never in the ground or behind a wall, turns with the stick at once.
import * as THREE from 'three';
import { createCameraRig } from '../src/render/cameras.ts';
import { ok } from './check.ts';
import { box } from './coreWorld.ts';
import { flat, match, place, put } from './vehiclesLib.ts';
const S: any = { fov: 70 }, F = 1 / 60;
for (const first of [false, true]) for (const kind of ['hatch', 'fourby', 'boat'] as const) for (const pace of [0, 20]) {
  const w = kind === 'boat' ? flat({ water: () => 0, ground: () => -4 }) : flat({ boxes: [box(9, -200, 1, 900, 0, 6)] }), m = match(w), v = place(m, 0, kind, 0, 0, 0, 0), p = m.pawns[0], cam = new THREE.PerspectiveCamera(70, 1.6, 0.08, 1000), rig = createCameraRig(w); put(p, kind === 'boat' ? -2.2 : -1.7, kind === 'boat' ? -0.2 : 0, 0.2, -0.9); p.state = kind === 'boat' ? 'swim' : 'ground'; p.grounded = true; m.brains.length = 0; rig.firstPerson = first;
  const last = new THREE.Vector3(), q0 = new THREE.Quaternion(), q = new THREE.Quaternion(), step = new THREE.Vector3(), was = new THREE.Vector3(); let jump = 0, turn = 0, worst = '', low = 9;
  /** one picture per 1/60 s, half a step behind the simulation */
  const run = (n: number, what: string, check = true) => { for (let i = 0; i < n; i++) { m.step(); m.events.length = 0; rig.update(cam, m, p, 0.5, F, S); step.subVectors(cam.position, last); const d = step.distanceTo(was), r = 2 * Math.acos(Math.min(1, Math.abs(q.copy(cam.quaternion).dot(q0)))); if (check && d > jump) { jump = d; worst = `${what} ${i}`; } if (check) turn = Math.max(turn, r); was.copy(step); last.copy(cam.position); q0.copy(cam.quaternion); low = Math.min(low, cam.position.y - Math.max(0, w.ground(cam.position.x, cam.position.z))); } };
  run(60, 'before', false); run(10, 'before'); p.intent.actions.push({ k: 'enter', id: 0 }); run(90, 'getting in'); if (p.vehicle !== 0) ok(false, 'could not get in'); p.intent.mz = pace ? 1 : 0; run(pace ? 420 : 60, 'driving'); p.intent.mz = 0; p.intent.actions.push({ k: 'leave' }); p.health = 100; run(90, 'getting out');
  ok(jump < 0.055, `${kind}, ${first ? 'eyes' : 'behind'}${pace ? ', at speed' : ''}: the speed of the camera changes by at most ${(jump * 100).toFixed(1)} cm from picture to picture (${worst})`); ok(turn < 0.07, `and it turns by at most ${(turn * 57.3).toFixed(1)} deg`); ok(low > (kind === 'boat' ? 0.1 : 0.3), `never under the ground or water (${low.toFixed(2)} m)`); void v;
}
{ const w = flat({ boxes: [box(0, 5.2, 20, 0.3, 0, 5)] }), m = match(w), v = place(m, 0, 'hatch', 0, 0), p = m.pawns[0], cam = new THREE.PerspectiveCamera(70, 1.6, 0.08, 1000), rig = createCameraRig(w); put(p, -1.7, 0, 0.2); p.state = 'ground'; p.intent.actions.push({ k: 'enter', id: 0 }); for (let i = 0; i < 120; i++) { m.step(); rig.update(cam, m, p, 0.5, F, S); } ok(cam.position.z < 5.05 && cam.position.z > 2.5, `a wall behind keeps it in front: ${cam.position.z.toFixed(2)} m`);
  const d = new THREE.Vector3(); p.intent.yaw = 0.5; rig.update(cam, m, p, 0.5, F, S); cam.getWorldDirection(d); ok(Math.abs(Math.atan2(-d.x, -d.z) - 0.5) < 0.001, 'the view turns in the same picture as the stick'); p.intent.yaw = 0; p.intent.mz = 1; m.world.resetDoors(); void v; }
