// Walls, corners, stairs, doors, windows, ceilings, fast falls, slopes, rays, cover and vehicles against the collision grid.
import { ok, near } from './check.ts';
import { box, door, testWorld } from './coreWorld.ts';
import { Rng, v3 } from '../src/shared/math.ts';
import { GRAVITY, STEP_UP } from '../src/shared/constants.ts';
import type { MoveResult, RayHit, World } from '../src/shared/types.ts';
const out = (): MoveResult => ({ x: 0, y: 0, z: 0, grounded: false, hitWall: false, hitHead: false, surface: 'grass' }), hit = (): RayHit => ({ t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' });
/** Walks with gravity, as people do. Returns the track. */
function walk(w: World, x: number, y: number, z: number, vx: number, vz: number, secs: number, h = 1.8, r = 0.35) {
  const o = out(); let vy = 0, grounded = true, maxStep = 0, air = 0, wall = 0; const n = Math.round(secs * 60);
  for (let i = 0; i < n; i++) { const dy = grounded ? -0.01 : (vy -= GRAVITY / 60) / 60; w.move(x, y, z, vx / 60, dy, vz / 60, r, h, o); maxStep = Math.max(maxStep, Math.abs(o.y - y)); if (!o.grounded) air++; else vy = 0; if (o.hitWall) wall++; ({ x, y, z, grounded } = o); }
  return { x, y, z, grounded, maxStep, air, wall };
}
{ // walls
  const w = testWorld({ boxes: [box(0, -5, 20, 0.2, 0, 3), box(5, 0, 0.2, 20, 0, 3)] });
  let e = walk(w, 0, 0, 0, 0, -6.4, 2); near(e.z, -4.55, 0.01, 'stops at a wall'); ok(e.grounded && Math.abs(e.y) < 1e-6, 'stays on the floor');
  e = walk(w, 0, 0, 0, 3, -5, 1.2); near(e.x, 3.6, 0.05, 'slides along a wall at full sideways speed'); e = walk(w, 0, 0, 0, 5, -5, 4); near(e.x, 4.55, 0.02, 'into the corner, x'); near(e.z, -4.55, 0.02, 'into the corner, z');
  const b = walk(w, e.x, e.y, e.z, -4, 4, 1); ok(b.x < 1 && b.z > -1, 'walks out of the corner again');
  const t = testWorld({ boxes: [box(0, -5, 20, 0.2, 0, 3, 0.6)] }); e = walk(t, 0, 0, 0, 0, -6, 3); const lx = e.x * Math.cos(0.6) - (e.z + 5) * Math.sin(0.6), lz = e.x * Math.sin(0.6) + (e.z + 5) * Math.cos(0.6); near(lz, 0.45, 0.01, 'slides along a turned wall at the right distance'); ok(Math.abs(lx) > 4, 'and gets along it');
}
{ // tight corners: random walks in a maze never end inside anything and never get stuck
  const r = new Rng(4), boxes = [box(0, -12, 25, 0.3, 0, 3), box(0, 12, 25, 0.3, 0, 3), box(-12, 0, 0.3, 25, 0, 3), box(12, 0, 0.3, 25, 0, 3)]; for (let i = 0; i < 45; i++) boxes.push(box(r.range(-10, 10), r.range(-10, 10), r.range(0.2, 3), r.range(0.2, 2), 0, r.range(0.6, 3), r.range(-3, 3)));
  const w = testWorld({ boxes }), o = out(); let deep = 0, out2 = 0, moved = 0; const inside = (x: number, z: number, y: number) => { let d = 0; for (const b of boxes) { if (b.y + b.hy <= y + STEP_UP || b.y - b.hy >= y + 1.8) continue; const ox = x - b.x, oz = z - b.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw), ax = Math.abs(ox * c - oz * s) - b.hx, az = Math.abs(ox * s + oz * c) - b.hz, q = ax > 0 && az > 0 ? Math.hypot(ax, az) : Math.max(ax, az); d = Math.max(d, 0.35 - q); } return d; };
  for (let k = 0; k < 40; k++) { let x = 0, z = 0, y = 0; do { x = r.range(-11, 11); z = r.range(-11, 11); } while (inside(x, z, 0) > 0); let vx = 0, vz = 0; const x0 = x, z0 = z; let far = 0; for (let i = 0; i < 1500; i++) { if (i % 40 === 0) { const a = r.range(0, 6.3); vx = Math.cos(a) * 6.4 / 60; vz = Math.sin(a) * 6.4 / 60; } w.move(x, y, z, vx, -0.01, vz, 0.35, 1.8, o); ({ x, y, z } = o); deep = Math.max(deep, inside(x, z, y)); if (Math.abs(x) > 12 || Math.abs(z) > 12) out2++; far = Math.max(far, Math.hypot(x - x0, z - z0)); } if (far > 1.5) moved++; }
  ok(deep < 0.03, `never inside a wall in 60,000 random steps (deepest ${deep.toFixed(4)} m)`); ok(!out2, 'never leaves the walled yard'); ok(moved >= 38, `nobody is stuck (${moved} of 40 got about; the rest began in a pocket)`);
}
{ // stairs: 14 steps of 0.22 high and 0.28 deep, up to a floor with an opening
  const boxes = []; for (let i = 0; i < 14; i++) boxes.push(box(0, -i * 0.28 - 0.14, 1.2, 0.28, i * 0.22, (i + 1) * 0.22)); boxes.push(box(0, -14 * 0.28 - 3, 6, 6, 2.88, 3.08), box(-3.6, -2, 6, 4, 2.88, 3.08), box(3.6, -2, 6, 4, 2.88, 3.08)); const w = testWorld({ boxes });
  let e = walk(w, 0, 0, 1.5, 0, -4.2, 2); near(e.y, 3.08, 0.01, 'walks up the stairs'); ok(e.air === 0 && e.wall === 0, 'without leaving them or bumping'); ok(e.maxStep < 0.13, `smoothly (at most ${e.maxStep.toFixed(3)} m a tick)`);
  e = walk(w, 0, 0, 1.5, 0, -6.4, 1.4); near(e.y, 3.08, 0.01, 'sprints up'); e = walk(w, 0, 3.08, -5.5, 0, 6.4, 1.6); near(e.y, 0, 0.01, 'sprints down'); ok(e.air === 0, 'keeping contact all the way'); ok(e.maxStep < 0.17, `down smoothly (${e.maxStep.toFixed(3)})`);
}
{ // doorway and window
  const boxes = [box(-3.6, 0, 6, 0.2, 0, 3), box(3.6, 0, 6, 0.2, 0, 3), box(0, 0, 1.2, 0.2, 2.2, 3)], d = door(7, -0.6, 0, 0, -Math.PI / 2), w = testWorld({ boxes, doors: [d] }), h = hit();
  let e = walk(w, 0, 0, 2, 0, -4, 1.5); near(e.z, 0.385, 0.01, 'a closed door stops people'); ok(w.raycast(v3(0, 1, 3), v3(0, 0, -1), 10, h) && h.what === 'door', 'and bullets'); ok(!w.clear(v3(0, 1, 3), v3(0, 1, -3)), 'and sight');
  w.setDoor(7, true); e = walk(w, 0, 0, 2, 0, -4, 1.5); ok(e.z < -3, 'an open door lets people through'); ok(w.clear(v3(0, 1, 3), v3(0, 1, -3)), 'and sight'); ok(w.raycast(v3(-2, 1, -0.6), v3(1, 0, 0), 5, h) && h.what === 'door' || w.raycast(v3(-2, 1, 0.6), v3(1, 0, 0), 5, h) && h.what === 'door', 'the open leaf still stops bullets');
  for (const off of [-0.2, -0.1, 0.1, 0.2]) { const q = walk(w, off, 0, 2, 0, -4, 1.5); ok(q.z < -2.5, `through the 1.2 m door ${off} m off centre`); }
  e = walk(w, 0.5, 0, 2, -0.6, -4, 2); ok(e.z < -2, 'slides round the door frame'); w.resetDoors(); ok(!d.open && !w.clear(v3(0, 1, 3), v3(0, 1, -3)), 'doors reset');
  const v = testWorld({ boxes: [box(0, 0, 8, 0.2, 0, 1), box(0, 0, 8, 0.2, 2.2, 3)] }), o = out(); v.move(0, 1.05, 0.8, 0, 1e-5, -1.6, 0.25, 0.95, o); ok(o.z < -0.79, 'someone tucked up passes a window'); v.move(0, 1.05, 0.8, 0, 1e-5, -1.6, 0.35, 1.8, o); ok(o.z > 0.4, 'someone upright does not');
}
{ // ledges, headroom, ceilings
  let w = testWorld({ boxes: [box(0, -3, 4, 4, 0, 0.4), box(0, 6, 4, 4, 0, 0.6), box(8, -3, 4, 4, 0, 0.4), box(8, -3, 4, 4, 1.9, 2.1)] }), o = out();
  near(walk(w, 0, 0, 0, 0, -4, 0.8).y, 0.4, 0.01, 'steps onto a 0.4 m ledge'); near(walk(w, 0, 0, 0, 0, 4, 2).z, 3.65, 0.01, 'not onto a 0.6 m one'); let e = walk(w, 8, 0, 0, 0, -4, 2); ok(e.y < 0.01 && e.z > -0.7, 'no stepping up without headroom'); e = walk(w, 8, 0, 0, 0, -4, 1, 1.25); near(e.y, 0.4, 0.01, 'crouching there works');
  w.move(8, 0.4, -3, 0, 1, 0, 0.35, 1.25, o); ok(o.hitHead, 'ceiling stops a rise'); near(o.y, 0.65, 0.01, 'with the head against it');
}
{ // fast falls onto a thin floor, at an angle and near an edge
  const w = testWorld({ ground: () => -50, boxes: [box(0, 0, 10, 10, 9.9, 10)] }); let through = 0, n = 0; const r = new Rng(9), o = out();
  for (let k = 0; k < 600; k++) { let x = r.range(-4, 4), y = r.range(15, 25), z = r.range(-4, 4); const v = r.range(5, 60), a = r.range(0, 6.3), s = r.range(0, 20); n++; for (let i = 0; i < 400; i++) { w.move(x, y, z, Math.cos(a) * s / 60, -v / 60, Math.sin(a) * s / 60, 0.35, 1.8, o); ({ x, y, z } = o); if (o.grounded) break; } if (Math.abs(x) < 4.7 && Math.abs(z) < 4.7 && Math.abs(y - 10) > 0.01) through++; }
  ok(through === 0, `no one of ${n} falls through a 10 cm floor at up to 60 m/s`);
}
{ // slopes
  const slope = (deg: number) => testWorld({ ground: x => Math.max(0, x) * Math.tan(deg * Math.PI / 180) }); let e = walk(slope(30), -1, 0, 0, 4, 0, 3); ok(e.x > 10 && e.air === 0, 'walks up 30 degrees'); e = walk(slope(44), -1, 0, 0, 4, 0, 3); ok(e.x > 10, 'walks up 44 degrees'); e = walk(slope(55), -1, 0, 0, 4, 0, 3); ok(e.x < 0.6, `cannot walk up 55 degrees (got to ${e.x.toFixed(2)})`);
  const w = slope(55); e = walk(w, 6, w.ground(6, 0), 0, 0, 0, 4); ok(e.x < 0.5 && e.grounded, 'slides down 55 degrees and stands at the foot'); e = walk(slope(30), 6, slope(30).ground(6, 0), 0, 0, 0, 2); near(e.x, 6, 0.001, 'stands still on 30 degrees'); e = walk(slope(30), 8, slope(30).ground(8, 0), 0, -6.4, 0, 1); ok(e.air === 0, 'runs down 30 degrees without hopping');
}
{ // floor under things, water, rays at terrain, trees, rocks, railings
  const w = testWorld({ ground: (x, z) => Math.sin(x * 0.05) * 6 + Math.cos(z * 0.04) * 5, water: () => -4, boxes: [box(0, 0, 8, 60, 14, 14.5, 0.3), box(20, 0, 6, 0.1, 5, 40, 0, { open: true })], trees: [{ x: 60, y: 0, z: 0, h: 30, kind: 0, yaw: 0 }, { x: 100, y: 5, z: 0, h: 2, kind: 3, yaw: 0 }], rocks: [{ x: 0, y: 20, z: 60, r: 2, yaw: 0 }] }), h = hit(), r = new Rng(2);
  near(w.floor(0, 14.5, 0), 14.5, 1e-9, 'floor on a bridge'); near(w.floor(0, 5, 0), 5, 1e-9, 'floor under it'); near(w.floor(0, 21, 60), 21.4, 1e-9, 'floor on a rock');
  let bad = 0, n = 0; for (let i = 0; i < 3000; i++) { const o = v3(r.range(-400, 400), 0, r.range(-400, 400)); o.y = w.ground(o.x, o.z) + r.range(0.3, 30); const a = r.range(0, 6.3), p = r.range(-0.6, 0.2), d = v3(Math.cos(a) * Math.cos(p), Math.sin(p), Math.sin(a) * Math.cos(p)); let t = 0; while (t < 200 && o.y + d.y * t > w.ground(o.x + d.x * t, o.z + d.z * t)) t += 0.02; const g = w.raycast(o, d, 200, h) && h.what === 'ground'; if (g && t < 200) { n++; if (Math.abs(h.t - t) > 0.4) bad++; } else if (!g && t < 199 && h.what === 'ground') bad++; } ok(n > 1000 && bad < n * 0.004, `terrain rays match a slow march (${bad} of ${n} differ)`);
  ok(w.raycast(v3(60, 6, 10), v3(0, 0, -1), 50, h) && h.what === 'tree', 'a trunk stops a ray'); ok(w.raycast(v3(20, 12, 10), v3(0, 0, -1), 50, h), 'a railing stops a plain ray'); ok(!w.raycast(v3(20, 14, 10), v3(0, 0, -1), 20, h, { sight: true }), 'not one along the line of sight');
  ok(w.raycast(v3(-31, 10, 78), v3(0, -1, 0), 50, h, { water: true }) && h.what === 'water' && Math.abs(h.y + 4) < 1e-6, 'water stops a ray when asked'); ok(w.raycast(v3(-31, 10, 78), v3(0, -1, 0), 50, h) && h.what === 'ground', 'otherwise it goes to the bottom');
  ok(w.cover(v3(95, 6, 0), v3(105, 6, 0)) > 0.9, 'a bush hides'); ok(w.cover(v3(95, 6, 5), v3(105, 6, 5)) === 0, 'not to the side of it'); ok(w.raycast(v3(1500, 30, 0), v3(-1, -0.02, 0), 1500, h), 'a ray from beyond the map comes in');
}
{ // vehicles
  const w = testWorld({ boxes: [box(0, -5, 20, 0.4, 0, 3)], trees: [{ x: 10, y: 0, z: 10, h: 12, kind: 0, yaw: 0 }] }), o = v3(); let p = w.pushOut(0, 0.8, -3, 0.9, 0.6, 2.2, 0, o); ok(p && Math.abs(p.z - 0.4) < 0.01 && Math.abs(p.x) < 0.001, 'a car is pushed back from a wall'); ok(!w.pushOut(0, 0.8, 0, 0.9, 0.6, 2.2, 0, o), 'nothing in open space');
  p = w.pushOut(10.8, 0.8, 10, 0.9, 0.6, 2.2, 0, o); ok(p && p.x > 0.3, 'and from a tree'); for (const a of [0.4, 1, 2, -0.8]) { p = w.pushOut(3, 0.8, -4, 0.9, 0.6, 2.2, a, o); ok(p && !w.pushOut(3 + p.x, 0.8, -4 + p.z, 0.9, 0.59, 2.19, a, v3()), `one push is enough at yaw ${a}`); }
}
