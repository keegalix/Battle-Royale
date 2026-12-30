// The real collision code walks every route of every type, variant and mirror image at several angles, both ways, with the doors open. Also: how long 200 buildings take from nothing.
import { BUILDING_TYPES } from '../src/shared/buildings.ts';
import { buildBuilding, TYPES, planOf } from '../src/world/buildings/index.ts';
import { createCollision } from '../src/world/collision.ts';
import type { MoveResult, Building, Plot } from '../src/shared/types.ts';
import { ok } from './check.ts';
const t0 = performance.now(), list: Building[] = []; let door = 0; const put = (p: Plot) => { const b = buildBuilding(p, list.length, door); door += b.doors.length; list.push(b); };
for (let i = 0; i < 200; i++) put({ type: BUILDING_TYPES[i % 15], x: (i % 20) * 60 - 600, y: 2, z: Math.floor(i / 20) * 60 - 900, yaw: i * 0.37, place: 0, seed: i * 7919 + 3 }); const ms = performance.now() - t0;
ok(ms < 1200, `200 buildings in ${ms.toFixed(0)} ms, ${list.reduce((a, b) => a + b.boxes.length, 0)} boxes, ${door} doors`); list.length = 0; door = 0;
let n = 0, want = 0; for (const type of BUILDING_TYPES) { const need = new Set<string>(); want += TYPES[type][1] * 2; for (let v = 0; v < TYPES[type][1]; v++) for (const m of [0, 1]) need.add(`${v}/${m}`); for (let seed = 1; need.size && seed < 4000; seed++) { const p: Plot = { type, x: (n % 32) * 60 - 930, y: 2, z: Math.floor(n / 32) * 60 - 930, yaw: [0, Math.PI / 2, 0.41, Math.PI, 2.2, -Math.PI / 2, -0.77][n % 7], place: 0, seed }, q = planOf(p); if (need.delete(`${q.variant}/${q.mirror ? 1 : 0}`)) { put(p); n++; } } }
ok(n === want, `${n} plans of ${want} stand`);
const doors = list.flatMap(b => b.doors); ok(doors.every((d, i) => d.id === i), 'door ids unique'); const col = createCollision({ ground: () => 2, waterLevel: () => -Infinity, surface: () => 'grass', boxes: list.flatMap(b => b.boxes), doors, trees: [], rocks: [] }), o: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' };
for (const d of doors) col.setDoor(d.id, true); let links = 0; const fails: string[] = [];
for (const b of list) for (let i = 0; i < b.nav.length; i++) for (const l of b.nav[i].links) { const a = b.nav[i], e = b.nav[l]; links++; let x = a.x, y = a.y, z = a.z, vy = 0, off = 0; o.grounded = true; const D = Math.hypot(e.x - a.x, e.z - a.z), ux = (e.x - a.x) / D, uz = (e.z - a.z) / D; let left = Math.ceil(D / 0.075) + 40;
  while (left-- > 0) { const dx = e.x - x, dz = e.z - z, L = Math.hypot(dx, dz); if (L < 0.12) break; const s = Math.min(L, 0.075); vy = o.grounded ? 0 : vy - 0.003; col.move(x, y, z, dx / L * s, vy, dz / L * s, 0.35, 1.8, o); x = o.x; y = o.y; z = o.z; off = Math.max(off, Math.abs((x - a.x) * uz - (z - a.z) * ux)); }
  if (Math.hypot(e.x - x, e.z - z) > 0.15 || Math.abs(y - e.y) > 0.3 || off > 0.06) { const p = planOf(b.plot); fails.push(`${b.type} ${p.variant}${p.mirror ? 'm' : ''} node ${i} to ${l}: ${[p.nav[i].x, p.nav[i].y, p.nav[i].z].map(v => v.toFixed(2))} to ${[p.nav[l].x, p.nav[l].y, p.nav[l].z].map(v => v.toFixed(2))}, left the line by ${off.toFixed(2)}, short by ${Math.hypot(e.x - x, e.z - z).toFixed(2)}`); } }
ok(!fails.length, `${links} links walked, ${fails.length} failed\n${fails.slice(0, 16).join('\n')}`);
