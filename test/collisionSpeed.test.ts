// 40,000 boxes and 8,000 trees: how long a move and a ray take in the middle of a dense city.
import { ok } from './check.ts';
import { box, door, testWorld } from './coreWorld.ts';
import { Rng, v3 } from '../src/shared/math.ts';
import type { Box, Door, Tree } from '../src/shared/types.ts';
const r = new Rng(1), boxes: Box[] = [], doors: Door[] = [], trees: Tree[] = [], ground = (x: number, z: number) => Math.sin(x * 0.01) * 3 + Math.cos(z * 0.012) * 3;
/** Floors, walls with windows, inner walls, furniture and stairs. */
function building(cx: number, cz: number, w: number, d: number, floors: number) {
  const g = 6; for (let f = 0; f < floors; f++) { const y = g + f * 3.2; boxes.push(box(cx, cz, w, d, y - 0.2, y));
    for (const s of [-1, 1]) for (let i = 0; i < w / 4; i++) { const x = cx - w / 2 + 2 + i * 4; boxes.push(box(x, cz + s * d / 2, 4, 0.2, y, y + 1), box(x, cz + s * d / 2, 4, 0.2, y + 2.2, y + 3), box(x - 1.4, cz + s * d / 2, 1.2, 0.2, y + 1, y + 2.2)); }
    for (const s of [-1, 1]) for (let i = 0; i < d / 4; i++) { const z = cz - d / 2 + 2 + i * 4; boxes.push(box(cx + s * w / 2, z, 0.2, 4, y, y + 1), box(cx + s * w / 2, z, 0.2, 4, y + 2.2, y + 3), box(cx + s * w / 2, z - 1.4, 0.2, 1.2, y + 1, y + 2.2)); }
    for (let i = 0; i < 6; i++) boxes.push(box(cx + r.range(-w / 2, w / 2), cz + r.range(-d / 2, d / 2), r.range(0.4, 2), r.range(0.4, 2), y, y + r.range(0.4, 2), r.range(0, 3))); boxes.push(box(cx, cz, 0.2, d * 0.7, y, y + 3)); for (let i = 0; i < 14; i++) boxes.push(box(cx - 3, cz - 2 + i * 0.28, 1.2, 0.28, y + i * 0.22, y + i * 0.22 + 0.22)); doors.push(door(doors.length, cx, y, cz - d / 2, 1.57)); } }
for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) building(-105 + i * 32, -105 + j * 32, 22, 18, 3 + (i * j) % 6);
const city = boxes.length; while (boxes.length < 40000) building(r.range(-900, 900), r.range(200, 900) * (r.chance(0.5) ? 1 : -1), 10, 9, 2);
for (let i = 0; i < 8000; i++) trees.push({ x: r.range(-900, 900), y: 0, z: r.range(-900, 900), h: r.range(6, 16), kind: r.int(0, 3) as 0, yaw: 0 });
let t = performance.now(); const w = testWorld({ boxes, doors, trees, ground, surface: 'road' }); console.log(`     ${boxes.length} boxes (${city} in the city), ${trees.length} trees, built in ${(performance.now() - t).toFixed(0)} ms`);
const o = { x: 0, y: 0, z: 0, grounded: false, hitWall: false, hitHead: false, surface: 'grass' as const }, hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass' as const, what: 'ground' as const }, P = Array.from({ length: 2000 }, () => ({ x: r.range(-110, 110), y: r.pick([5, 6.05, 9.25, 12.45]), z: r.range(-110, 110), a: r.range(0, 6.3), e: r.range(-0.15, 0.15) })), a = v3(), d = v3(), b = v3();
const per = (n: number, f: (i: number) => void) => { for (let i = 0; i < 20000; i++) f(i % 2000); const q = performance.now(); for (let i = 0; i < n; i++) f(i % 2000); return (performance.now() - q) * 1000 / n; };
const mv = per(200000, i => { const p = P[i]; w.move(p.x, p.y, p.z, Math.cos(p.a) * 0.1, -0.01, Math.sin(p.a) * 0.1, 0.35, 1.8, o as any); p.x = o.x; p.y = o.y; p.z = o.z; if (o.hitWall) p.a += 1; });
const ray = per(100000, i => { const p = P[i]; a.x = p.x; a.y = p.y + 1.65; a.z = p.z; const c = Math.cos(p.e); d.x = Math.cos(p.a) * c; d.y = Math.sin(p.e); d.z = Math.sin(p.a) * c; w.raycast(a, d, 200, hit as any); });
let far = 0; const street = per(100000, i => { const p = P[i]; a.x = -89 + (i % 6) * 32; a.y = 9; a.z = p.z; d.x = 0.01; d.y = 0.02; d.z = i & 1 ? 1 : -1; if (!w.raycast(a, d, 200, hit as any)) far++; });
const above = per(100000, i => { const p = P[i]; a.x = p.x * 0.4 - 60; a.y = 34; a.z = p.z * 0.3; const l = Math.hypot(1, 0.1, 0.4); d.x = 1 / l; d.y = 0.02; d.z = 0.4 / l; if (!w.raycast(a, d, 200, hit as any)) far++; });
const sight = per(100000, i => { const p = P[i], q = P[(i * 7 + 1) % 2000]; a.x = p.x; a.y = p.y + 1.6; a.z = p.z; b.x = q.x; b.y = q.y + 1.4; b.z = q.z; w.clear(a, b); }), fl = per(200000, i => { const p = P[i]; w.floor(p.x, p.y, p.z); });
console.log(`     move ${mv.toFixed(2)} us, ray in the city ${ray.toFixed(2)} us, 200 m down a street ${street.toFixed(2)} us, 200 m over the roofs ${above.toFixed(2)} us, sight ${sight.toFixed(2)} us, floor ${fl.toFixed(2)} us`);
const slack = 2.5; ok(mv < 6 * slack, 'move is within its budget (6 us, with room for a busy machine)'); ok(Math.max(ray, street, above) < 15 * slack, 'so are rays (15 us)'); ok(far > 0, 'some rays go the whole way');
