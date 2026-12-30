// Routes on a small made-up world: flat grass, one house with stairs, a long wall with a gap, a cliff-ringed plateau and a lake.
import { ok } from './check.ts';
import { createNav } from '../src/world/nav.ts';
import { createCollision } from '../src/world/collision.ts';
import type { Vec3 } from '../src/shared/math.ts';
import type { Box, Building, NavNode, TravelMode } from '../src/shared/types.ts';
const G = 5, LAKE = 4.2, inLake = (x: number, z: number) => Math.hypot(x + 60, z - 60) < 25;
const ground = (x: number, z: number) => inLake(x, z) ? 1 : Math.hypot(x - 80, z - 80) < 14 ? G + 12 : Math.hypot(x, z) > 300 ? -20 : G;
const waterLevel = (x: number, z: number) => inLake(x, z) ? LAKE : ground(x, z) < 0 ? 0 : -Infinity, surface = () => 'grass' as const;
const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, building = -1): Box => ({ x, y, z, hx, hy, hz, yaw: 0, surface: 'brick' as any, building });
// house 8 x 8 at (0, 0), door in the south wall at z = +4, upper floor 3 m up reached by a stair along the west wall
const W = 0.15, t = G, boxes = [box(0, t + 3, -4, 4, 3, W, 0), box(-4, t + 3, 0, W, 3, 4, 0), box(4, t + 3, 0, W, 3, 4, 0), box(-2.3, t + 3, 4, 1.7, 3, W, 0), box(2.3, t + 3, 4, 1.7, 3, W, 0), box(0, t + 4.2, 4, 0.6, 1.8, W, 0), box(1, t + 2.9, 0, 3, 0.1, 4, 0)];
for (let i = 0; i < 10; i++) boxes.push(box(-3, t + (i + 1) * 0.15, 3 - i * 0.6 - 0.3, 0.9, (i + 1) * 0.15, 0.3, 0));
const N = (x: number, y: number, z: number, links: number[], door = -1, outside = false): NavNode => ({ x, y: t + y, z, links, door, outside });
const nav: NavNode[] = [N(0, 0, 5.5, [1], -1, true), N(0, 0, 4, [0, 2], 0), N(0, 0, 3.4, [1, 3]), N(-1.5, 0, 3.5, [2, 4]), N(-3, 0, 3.5, [3, 5]), N(-3, 3, -3.4, [4, 6]), N(0, 3, -3.4, [5, 7]), N(2, 3, 2, [6])];
const plot = { type: 'house' as any, x: 0, y: t, z: 0, yaw: 0, place: 0, seed: 1 }, doors = [{ id: 0, building: 0, x: -0.6, y: t, z: 4, yaw: 0, w: 1.2, h: 2.4, swing: 1 as const, open: false }];
const buildings: Building[] = [{ id: 0, plot, type: plot.type, boxes, doors, nav, loot: [], windows: [], height: 6 }];
const wall = [box(-65, G + 1.5, -40, 60, 1.5, 0.2), box(75, G + 1.5, -40, 70, 1.5, 0.2)];   // gap from x = -5 to 5
const solid = createCollision({ ground, waterLevel, surface, boxes: [...wall, ...boxes], doors, trees: [], rocks: [] });
const n = createNav({ places: [], plots: [plot], roads: [], bridges: [], lamps: [], trees: [], rocks: [], props: [], vehicleSpots: [], lootSpots: [], boxes: wall, ground, waterLevel, surface, placeAt: () => null, buildings, doors, solid } as any);
const P = (x: number, z: number, y = ground(x, z)): Vec3 => ({ x, y, z }), go = (a: Vec3, b: Vec3, m: TravelMode = 'foot') => { const j = n.findPath(a, b, m); let turns = 0; while (!j.step(200) && turns++ < 5000); return j.path; };
const long = (p: Vec3[] | null) => { let L = 0; if (p) for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z); return L; };
const crosses = (p: Vec3[], z: number) => { for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i]; if ((a.z - z) * (b.z - z) < 0) return a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z); } return NaN; };

{ const p = go(P(100, 0), P(20, 30)); ok(p && long(p) < Math.hypot(80, 30) * 1.01 && p.length <= 4, `open field: straight, ${p?.length} points, ${long(p).toFixed(1)} m of ${Math.hypot(80, 30).toFixed(1)} ${JSON.stringify(p)}`); }
{ const p = go(P(-50, -60), P(-50, -20)), x = p ? crosses(p, -40) : NaN; ok(p && Math.abs(x) < 4.8, `through the gap in the wall at x = ${x.toFixed(1)}`); const q = go(P(-50, -60), P(-50, -20), 'car'); ok(q && Math.abs(crosses(q, -40)) < 4, `a car too, with more room`); }
{ const p = go(P(30, 40), P(2, 2, t + 3)); ok(p && Math.abs(p[p.length - 1].y - t - 3) < 0.1 && p.some(q => Math.hypot(q.x, q.z - 4) < 0.8) && p.some(q => Math.abs(q.x + 3) < 0.5 && q.y > t + 2), `in at the door, up the stairs: ${p?.map(q => `${q.x.toFixed(0)},${(q.y - t).toFixed(0)},${q.z.toFixed(0)}`).join(' ')}`); const q = go(P(2, 2, t + 3), P(0, -20)); ok(q && long(q) > 25, 'and out again the same way, not through the wall'); }
{ const p = go(P(-20, 0), P(20, 0)); ok(p && p.every(q => Math.abs(q.x) > 4 || Math.abs(q.z) > 4), 'past the house, not through it'); }
{ ok(!go(P(0, 30), P(80, 80)), 'no way up the plateau'); const p = n.nearestWalkable(80, 80); ok(!p || Math.hypot(p.x - 80, p.z - 80) > 14, 'and nobody is told to stand up there, cut off'); }
{ const p = go(P(-60, 20), P(-60, 100)); ok(p, 'round or across the lake on foot'); const q = go(P(-60, 20), P(-60, 100), 'car'); ok(q && q.every(c => !inLake(c.x, c.z)), 'a car keeps out of the lake'); ok(!go(P(30, 40), P(-60, 60), 'car'), 'and cannot be sent into it'); }
{ const j = n.findPath(P(100, 0), P(-100, 0), 'foot'); j.step(1); j.cancel(); ok(j.done && !j.path, 'a cancelled job is over'); const p = go(P(100, 0), P(-100, 0)); ok(p, 'and the next one is fine'); }
{ const a = JSON.stringify(go(P(-50, -60), P(30, 40))), b = JSON.stringify(go(P(-50, -60), P(30, 40))); ok(a === b, 'the same route every time'); }
