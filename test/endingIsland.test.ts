// Winning anywhere on the real island: in every kind of building, on roofs, among trees, in the water. The person must be in view, not through a wall, and the camera may not jump.
import * as THREE from 'three';
import { ok } from './check.ts';
import { put, testMatch } from './coreWorld.ts';
import { createWorld } from '../src/world/index.ts';
import { createCameraRig } from '../src/render/cameras.ts';
import { podium } from '../src/render/fx/podium.ts';
import { hurt } from '../src/sim/damage.ts';
import type { World } from '../src/shared/types.ts';
const F = 1 / 60, S: any = { fov: 70 }, cam = new THREE.PerspectiveCamera(70, 1.6, 0.08, 3000), P = new THREE.Vector3(), Q = new THREE.Quaternion(), world: World = createWorld();
const spots: [string, number, number, number, boolean][] = [], seen = new Set<string>();
for (const b of world.buildings) { if (seen.has(b.type)) continue; seen.add(b.type); const n = b.nav, k = Math.max(1, Math.floor(n.length / 4)); for (let i = 0; i < n.length; i += k) spots.push([b.type, n[i].x, n[i].y, n[i].z, false]); spots.push([b.type + ' roof', b.plot.x + 0.8, world.floor(b.plot.x + 0.8, 300, b.plot.z + 0.8, 0.1), b.plot.z + 0.8, false]); }
for (let i = 0; i < 14; i++) { const t = world.trees[(i * 977) % world.trees.length]; spots.push(['trees', t.x + 1, world.floor(t.x + 1, t.y + 1, t.z, 0.5), t.z, false]); } for (let i = 0; i < 4; i++) spots.push(['sea', -990 + i * 3, -0.3, i * 200 - 300, true]);
let bad = 0, close = 0, fast = 0, spin = 0, back = 0, cost = 0, n = 0; const list: string[] = [];
spots.forEach(([name, x, y, z, wet], i) => {
  const m = testMatch(world), me = m.pawns[0], rig = createCameraRig(world); put(m.pawns[1], 0, 300, 0); put(me, x, y, z, i * 1.7); if (wet) me.state = 'swim'; rig.reset(); for (let k = 0; k < 30; k++) { m.step(); rig.update(cam, m, me, 1, F, S); } hurt(m, m.pawns[1], 999, 0, 'falcon'); let mv = 0, tn = 0, hid = 0; const t0 = performance.now();
  for (let k = 0; k < 420; k++) { m.step(); P.copy(cam.position); Q.copy(cam.quaternion); if (k === 180) podium.left = 0.55; rig.update(cam, m, me, 1, F, S); mv = Math.max(mv, P.distanceTo(cam.position)); tn = Math.max(tn, Q.angleTo(cam.quaternion)); if (k > 60 && !world.clear({ x: podium.x, y: podium.y + (me.state === 'swim' ? 0.4 : 1.5), z: podium.z }, cam.position)) hid++; } cost += (performance.now() - t0) / 420; n++;
  const d = Math.hypot(cam.position.x - me.pos.x, cam.position.y - me.pos.y - 1.2, cam.position.z - me.pos.z), face = Math.cos(Math.atan2(cam.position.x - me.pos.x, cam.position.z - me.pos.z) - me.yaw - Math.PI); if (hid) bad++; if (d < 1.5) close++; if (face < -0.2) back++; if (mv > 0.33) fast++; if (tn > 0.12) spin++; if (hid || d < 1.5 || mv > 0.33 || tn > 0.12) list.push(`${name}: ${d.toFixed(1)} m, front ${face.toFixed(1)}, hidden ${hid}, ${(mv * 60).toFixed(0)} m/s, ${(tn * 3438).toFixed(0)} deg/s, state ${me.state}`);
});
// going out: rises over the place, in the same places
let shut = 0, jump = 0, low = 0; spots.filter((_, i) => i % 3 === 0).forEach(([name, x, y, z, wet], i) => { const m = testMatch(world), me = m.pawns[0], rig = createCameraRig(world); put(m.pawns[1], 0, 300, 0); put(me, x, y, z, i * 1.7); if (wet) me.state = 'swim'; rig.reset(); for (let k = 0; k < 30; k++) { m.step(); rig.update(cam, m, me, 1, F, S); } hurt(m, me, 999, 1, 'falcon'); let mv = 0; for (let k = 0; k < 600; k++) { m.step(); P.copy(cam.position); rig.update(cam, m, me, 1, F, S); mv = Math.max(mv, P.distanceTo(cam.position)); if (k > 90 && !world.clear({ x: podium.x, y: podium.y + 0.95, z: podium.z }, cam.position)) shut++; } if (mv > 0.33) { jump++; list.push(`out, ${name}: ${(mv * 60).toFixed(0)} m/s`); } if (Math.hypot(cam.position.x - me.pos.x, cam.position.y - me.pos.y, cam.position.z - me.pos.z) < 1.3) { low++; list.push(`out, ${name}: close`); } }); ok(!shut && jump <= 1 && low <= 2, `out: ${shut} pictures through a wall, ${jump} jumps, ${low} too close`);
for (const l of list.slice(0, 30)) console.log('  ', l);
ok(bad <= n * 0.02, `${n} places, ${bad} with a wall in between`); ok(close <= n * 0.02, `${close} with the camera within 1.5 m`); ok(back <= n * 0.3, `${back} from behind`); ok(fast <= n * 0.03 && spin <= n * 0.05, `${fast} with a jump, ${spin} with a sudden turn`); console.log(`   ${(cost / n).toFixed(2)} ms a step, with the simulation`);
