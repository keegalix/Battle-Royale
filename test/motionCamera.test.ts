// The shoulder camera beside, under and inside every type of building, on stairs, in doorways and among trees: nothing drawn may stand between the head and the camera, and it may not jitter.
// What is drawn but not solid is listed by shape, for the owners of the buildings.
import * as THREE from 'three';
import { BUILDING_TYPES } from '../src/shared/buildings.ts';
import type { Tree } from '../src/shared/types.ts';
import { buildBuilding, planOf } from '../src/world/buildings/index.ts';
import { Geo } from '../src/render/buildingsGeo.ts';
import { furniture, lookOf, shell } from '../src/render/buildingsShell.ts';
import { createCameraRig, ownBody } from '../src/render/cameras.ts';
import { leavesOf } from '../src/render/motion/leaves.ts';
import { ok } from './check.ts';
import { box, put, testMatch, testWorld } from './coreWorld.ts';
const S: any = { fov: 70 }, cam = new THREE.PerspectiveCamera(70, 1.6, 0.08, 1000), F = 1 / 60;
const plots = BUILDING_TYPES.map((type, i) => ({ type, x: (i % 4) * 70 - 105, y: 0, z: Math.floor(i / 4) * 70 - 105, yaw: 0, place: 0, seed: 3 + i })), builds = plots.map((p, i) => buildBuilding(p, i, i * 40));
const world = testWorld({ boxes: builds.flatMap(b => b.boxes), doors: builds.flatMap(b => b.doors) }), m = testMatch(world), me = m.pawns[0], rig = createCameraRig(world); for (const d of world.doors) world.setDoor(d.id, true);
/** first triangle of a list along a stretch, as [distance, index] */
function first(T: Float64Array, a: number[], b: number[]): [number, number] {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); let best = 1, at = -1; const lo = a.map((v, i) => Math.min(v, b[i])), hi = a.map((v, i) => Math.max(v, b[i]));
  for (let i = 0; i < T.length; i += 9) { let out = false; for (let k = 0; k < 3 && !out; k++) { const p = T[i + k], q = T[i + 3 + k], r = T[i + 6 + k]; out = p < lo[k] && q < lo[k] && r < lo[k] || p > hi[k] && q > hi[k] && r > hi[k]; } if (out) continue;
    const ax = T[i + 3] - T[i], ay = T[i + 4] - T[i + 1], az = T[i + 5] - T[i + 2], bx = T[i + 6] - T[i], by = T[i + 7] - T[i + 1], bz = T[i + 8] - T[i + 2], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, D = ax * px + ay * py + az * pz; if (Math.abs(D) < 1e-12) continue; const sx = a[0] - T[i], sy = a[1] - T[i + 1], sz = a[2] - T[i + 2], u = (sx * px + sy * py + sz * pz) / D; if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) / D; if (v < 0 || u + v > 1) continue; const t = (bx * qx + by * qy + bz * qz) / D; if (t > 0.03 && t < best) { best = t; at = i; } }
  return [best * L, at];
}
const settle = (n: number) => { for (let i = 0; i < n; i++) { m.tick++; rig.update(cam, m, me, 1, F, S); } };
const only = process.argv[2], tally = new Map<string, { n: number; at: string }>(); let ghost = 0, gone = 0, least = 9; const V = new THREE.Vector3(); let poses = 0, blocked = 0, close = 0;
for (let i = 0; i < builds.length; i++) {
  const b = builds[i], p = plots[i], plan = planOf(p); if (only && b.type !== only) continue; const parts: [string, Geo][] = [['outside', new Geo()], ['rooms', new Geo()], ['furniture', new Geo()]]; shell(parts[0][1], parts[1][1], plan, lookOf(plan, p.seed)); for (let f = 0; f < plan.ys.length + 1; f++) furniture(parts[2][1], plan, f);
  const soups = parts.map(([n, g]) => { const T = new Float64Array(g.ni * 3); for (let k = 0; k < g.ni; k++) { const v = g.idx[k] * 3; T[k * 3] = g.pos[v] + p.x; T[k * 3 + 1] = g.pos[v + 1]; T[k * 3 + 2] = g.pos[v + 2] + p.z; } return [n, T] as const; });
  // every place people walk, and a ring close to the walls outside
  const spots = b.nav.filter((_, k) => k % Math.ceil(b.nav.length / 26) === 0).map(n => [n.x, n.y, n.z]); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, w = plan.w / 2 + 0.7, d = plan.d / 2 + 0.7, s = Math.min(w / Math.abs(Math.cos(a) || 1e-6), d / Math.abs(Math.sin(a) || 1e-6)); spots.push([p.x + Math.cos(a) * s, 0, p.z + Math.sin(a) * s]); }
  for (const [x, y, z] of spots) for (let k = 0; k < 6; k++) {
    put(me, x, world.floor(x, y + 0.2, z, 0.3), z, k * Math.PI / 3 + 0.3, [-0.15, 0.25, -0.5][k % 3]); me.state = 'ground'; me.grounded = true; m.world.move(x, me.pos.y, z, 0, 0, 0, 0.35, 1.8, m.moved); if (Math.hypot(m.moved.x - x, m.moved.z - z) > 0.05) continue; poses++; rig.reset(); settle(50);
    const head = [me.pos.x, me.pos.y + 1.6, me.pos.z], c = [cam.position.x, cam.position.y, cam.position.z], d = Math.hypot(c[0] - head[0], c[1] - head[1], c[2] - head[2]); if (d < 0.7) close++; if (ownBody.solid < 0.99) { ghost++; if (d < least) least = d; } cam.updateMatrixWorld(); { let seen = false; for (const h of [1.72, 1.55, 1.4, 1.2, 1]) { V.set(me.pos.x, me.pos.y + h, me.pos.z).project(cam); if (Math.abs(V.x) < 0.9 && Math.abs(V.y) < 0.95 && V.z < 1) seen = true; } if (!seen) { gone++; if (gone < 8) console.log('   not in the picture:', b.type, (x - p.x).toFixed(1), y.toFixed(1), (z - p.z).toFixed(1), 'yaw', me.yaw.toFixed(1), 'camera at', d.toFixed(2)); } } let hit = false;
    for (const [n, T] of soups) { const [t, at] = first(T, head, c); if (at < 0) continue; hit = true; const q = head.map((v, j) => v + (c[j] - v) * t / d), lx = q[0] - p.x, lz = q[2] - p.z, solid = !world.clear({ x: head[0], y: head[1], z: head[2] }, { x: q[0] + (c[0] - head[0]) / d * 0.12, y: q[1] + (c[1] - head[1]) / d * 0.12, z: q[2] + (c[2] - head[2]) / d * 0.12 }), key = `${solid ? '' : 'NOT SOLID '}${b.type} ${n} y ${(Math.round(q[1] * 4) / 4).toFixed(2)}`, e = tally.get(key) ?? { n: 0, at: `(${lx.toFixed(2)}, ${q[1].toFixed(2)}, ${lz.toFixed(2)})` }; e.n++; tally.set(key, e); } if (hit) blocked++;
  }
}
console.log(`${poses} places, ${blocked} with something drawn in between, ${close} with the camera within 0.7 m`); for (const [k, v] of [...tally].sort((a, b) => (+b[0].startsWith('NOT') - +a[0].startsWith('NOT')) || b[1].n - a[1].n).slice(0, 24)) console.log('  ', v.n, k, v.at);
ok(blocked < poses * 0.02, `the person is in view in ${(100 - blocked / poses * 100).toFixed(1)} % of places in and around buildings`);
ok(ghost === 0, `solid in all of them (${ghost} thinned out, nearest ${least.toFixed(2)} m)`); ok(gone < poses * 0.005, `head or chest inside the picture (${gone} not)`);
if (!only) {
  // turning on the spot in a small room, a doorway and beside eaves, and walking along a wall: smooth
  let worst = 0, flips = 0, name = ''; for (const b of builds.filter(b => ['cottage', 'house', 'shop', 'barn'].includes(b.type))) for (const n of b.nav.slice(0, 8)) { put(me, n.x, n.y, n.z); rig.reset(); settle(5); let px = 0, py = 0, pz = 0, last = 0; for (let k = 0; k < 480; k++) { me.yaw = me.intent.yaw = k / 480 * Math.PI * 2; settle(1); const c = Math.cos(me.yaw), s = Math.sin(me.yaw), dx = cam.position.x - n.x, dz = cam.position.z - n.z, x = dx * c - dz * s, y = cam.position.y - n.y, z = dx * s + dz * c; if (k) { const v = Math.hypot(x - px, y - py, z - pz); if (v > worst) { worst = v; name = b.type + ' ' + n.y.toFixed(1); } const dz1 = z - pz; if (Math.abs(dz1) > 0.03 && dz1 * last < 0) flips++; if (Math.abs(dz1) > 0.03) last = dz1; } px = x; py = y; pz = z; } }
  ok(worst < 0.45, `turning on the spot indoors the camera moves at most ${(worst * 100).toFixed(0)} cm in a picture (${name}), ${flips} changes of direction in 32 turns`);
  // among trees
  const trees: Tree[] = []; for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 4 + Math.sqrt(i) * 3.4; trees.push({ x: Math.cos(a) * r + 300, y: 0, z: Math.sin(a) * r + 300, h: 7 + (i * 37 % 100) / 10, kind: (i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 2) as 0 | 1 | 2, yaw: i }); }
  const tw = testWorld({ trees }), tm = testMatch(tw), you = tm.pawns[0], L = leavesOf(trees), r2 = createCameraRig(tw); let bad = 0, all = 0, under = 0; for (let i = 0; i < 400; i++) { const a = i * 0.7, r = (i * 7919 % 1000) / 1000 * 24, x = 300 + Math.cos(a) * r, z = 300 + Math.sin(a) * r; put(you, x, 0, z, i * 1.3, -0.1); you.grounded = true; if (trees.some(t => Math.hypot(t.x - x, t.z - z) < 0.8)) continue; if (L.inside(x, 1.6, z, 0)) { under++; continue; } r2.reset(); for (let k = 0; k < 90; k++) { tm.tick++; r2.update(cam, tm, you, 1, F, S); } all++; if (L.along(x, 1.6, z, cam.position.x, cam.position.y, cam.position.z, 0, 24) > 0.04) bad++; }
  ok(bad < all * 0.04, `among trees leaves are in the way in ${bad} of ${all} places (${under} more stand with their head in the leaves)`);
  void box;
}
