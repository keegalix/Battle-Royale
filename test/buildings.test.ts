// Every type, variant and mirror image: openings, routes a person fits through, stairs, headroom, loot, doors. Plain geometry, no collision code.
import { BUILDING_TYPES, BUILDINGS } from '../src/shared/buildings.ts';
import { TYPES, getPlan, buildBuilding } from '../src/world/buildings/index.ts';
import type { Plan, PlanBox } from '../src/world/buildings/plan.ts';
import type { Plot } from '../src/shared/types.ts';
import { ok } from './check.ts';
const R = 0.35, H = 1.8, count: Record<string, number> = {}, bad = new Map<string, string[]>(), note = (k: string, t: string) => { count[k] = (count[k] ?? 0) + 1; const l = bad.get(k) ?? []; if (l.length < 6) l.push(t); bad.set(k, l); };
const gapTo = (b: PlanBox, x: number, z: number) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1));
/** walks a straight line, climbing at most 0.25 at a time, and says what stopped it */
function walk(p: Plan, a: Plan['nav'][0], b: Plan['nav'][0]): string | null {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(L / 0.05)); let y = a.y; const near = p.boxes.filter(q => q.x1 > Math.min(a.x, b.x) - 1 && q.x0 < Math.max(a.x, b.x) + 1 && q.z1 > Math.min(a.z, b.z) - 1 && q.z0 < Math.max(a.z, b.z) + 1 && q.y1 > Math.min(a.y, b.y) - 1 && q.y0 < Math.max(a.y, b.y) + 3);
  for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; let up = y;
    for (const q of near) if (gapTo(q, x, z) < R - 0.01 && q.y1 > y + 0.001 && q.y0 < y + H) { if (q.y1 <= y + 0.25) up = Math.max(up, q.y1); else return `box ${[q.x0, q.y0, q.z0, q.x1, q.y1, q.z1].map(v => v.toFixed(2))} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`; }
    y = up; for (const q of near) if (gapTo(q, x, z) < R - 0.01 && q.y0 >= y + 0.3 && q.y0 < y + 1.98 && q.y1 > y + 0.3) return `no headroom at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}: ${(q.y0 - y).toFixed(2)}`;
    let floor = -9; for (const q of near) if (gapTo(q, x, z) < R - 0.02 && q.y1 <= y + 0.001) floor = Math.max(floor, q.y1); if (Math.max(Math.abs(x) - p.w / 2, Math.abs(z) - p.d / 2) > -0.1) floor = Math.max(floor, 0); if (floor < y - 0.46) return `falls from ${y.toFixed(2)} to ${floor.toFixed(2)} at ${x.toFixed(2)}, ${z.toFixed(2)}`; y = floor; }
  return Math.abs(y - b.y) > 0.12 ? `ends at height ${y.toFixed(2)}, not ${b.y.toFixed(2)}` : null;
}
let plans = 0; const stats: string[] = [];
for (const type of BUILDING_TYPES) { let boxes: number[] = [], loot: number[] = [], nodes = 0, n = 0;
  for (let v = 0; v < TYPES[type][1]; v++) for (const m of [false, true]) {
    const p = getPlan(type, v, m), id = `${type} ${v}${m ? ' mirrored' : ''}`; plans++; n++; boxes.push(p.boxes.length); loot.push(p.loot.length); nodes += p.nav.length;
    for (const t of p.problems) note('drafting', t);
    for (const b of p.boxes) { if (b.y0 < 2.2 && (b.x0 < -p.w / 2 - 1.01 || b.x1 > p.w / 2 + 1.01 || b.z0 < -p.d / 2 - 1.01 || b.z1 > p.d / 2 + 1.01)) note('footprint', id); }
    for (const d of p.doors) if (d.outer && d.y < 1 && Math.abs(d.mz + p.d / 2) < 0.5) for (const b of p.boxes) if (b.y1 > 0.15 && b.y0 < 2 && b.x1 > d.mx - 0.6 && b.x0 < d.mx + 0.6 && b.z0 < -p.d / 2 - 0.02) note('front clear', id);
    if (!p.nav.some(q => q.outside)) note('way in', id);
    p.nav.forEach((a, i) => { for (const l of a.links) { if (!p.nav[l].links.includes(i)) note('symmetry', id); if (l > i || Math.abs(a.y - p.nav[l].y) > 0.5) { const lo = a.y <= p.nav[l].y ? a : p.nav[l], hi = lo === a ? p.nav[l] : a, why = walk(p, lo, hi); if (why) note('walking', `${id}: ${[lo.x, lo.y, lo.z].map(q => q.toFixed(1))} to ${[hi.x, hi.y, hi.z].map(q => q.toFixed(1))}: ${why}`); } } });
    const seen = new Set<number>([p.nav.findIndex(q => q.outside)]), st = [...seen]; while (st.length) for (const l of p.nav[st.pop()!].links) if (!seen.has(l)) { seen.add(l); st.push(l); } if (seen.size !== p.nav.length) note('connected', id);
    for (const y of p.ys) if (!p.nav.some(q => Math.abs(q.y - y) < 0.1) && p.slabs.some(s => Math.abs(s.y - y) < 0.05 && (s.kind !== 'roof' || type !== 'shop'))) note('floor reached', `${id} y ${y}`);
    for (const r of p.rooms) if (r.kind !== 'dark' && r.kind !== 'loft' && r.kind !== 'stairwell' && !p.nav.some(q => Math.abs(q.y - r.y) < 0.1 && q.x > r.r[0] && q.x < r.r[2] && q.z > r.r[1] && q.z < r.r[3])) note('room reached', `${id}: ${r.kind} on ${r.f} at ${r.r}`);
    for (const l of p.loot) { if (p.boxes.some(b => l[0] > b.x0 && l[0] < b.x1 && l[2] > b.z0 && l[2] < b.z1 && l[1] + 0.05 > b.y0 && l[1] + 0.05 < b.y1)) note('loot in a box', id); if (!p.boxes.some(b => l[0] > b.x0 && l[0] < b.x1 && l[2] > b.z0 && l[2] < b.z1 && Math.abs(b.y1 - l[1]) < 0.02)) note('loot in the air', id); }
    for (const d of p.doors) for (const s of [0.1, 0.5, 0.9]) { const x = d.mx, z = d.mz; void s; if (p.boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.y1 > d.y + 0.05 && b.y0 < d.y + d.h - 0.05)) { note('doorway', id); break; } }
    for (const w of p.windows) if (p.boxes.some(b => w[0] > b.x0 - 0.2 && w[0] < b.x1 + 0.2 && w[2] > b.z0 - 0.2 && w[2] < b.z1 + 0.2 && w[1] > b.y0 - 0.2 && w[1] < b.y1 + 0.2)) note('window blocked', `${id} at ${w.map(q => q.toFixed(1))}`);
  }
  const s = (l: number[]) => `${Math.min(...l)}-${Math.max(...l)}`; stats.push(`${type.padEnd(11)} ${String(n).padStart(3)} plans, boxes ${s(boxes).padEnd(9)} loot ${s(loot).padEnd(6)} nodes ${(nodes / n).toFixed(0).padStart(4)}, doors ${getPlan(type, 0, false).doors.length}`);
  ok(Math.max(...boxes) <= ({ office: 820, apartment: 640, house: 128, cottage: 70 } as Record<string, number>)[type] || !['office', 'apartment', 'house', 'cottage'].includes(type), `${type}: not too many boxes (${s(boxes)})`);
}
console.log(stats.join('\n'));
for (const k of ['drafting', 'footprint', 'front clear', 'way in', 'symmetry', 'walking', 'connected', 'floor reached', 'room reached', 'loot in a box', 'loot in the air', 'doorway', 'window blocked']) ok(!count[k], `${k}${count[k] ? `: ${count[k]} wrong\n      ` + bad.get(k)!.join('\n      ') : ''} (${plans} plans)`);
// in the world: turned plots keep doors on their walls and ids counted up
{ const plot: Plot = { type: 'house', x: 100, y: 7, z: -50, yaw: 0.7, place: 3, seed: 5 }, b = buildBuilding(plot, 4, 20); ok(b.doors.every((d, i) => d.id === 20 + i) && b.nav.every(n => n.door < 0 || (n.door >= 20 && n.door < 20 + b.doors.length)), 'door ids count up from the first'); ok(b.boxes.every(q => Math.hypot(q.x - 100, q.z + 50) < 9 && q.building === 4), 'boxes stand on the plot'); const f = b.nav.find(n => n.outside)!; ok(f.y === 7 && b.loot.every(l => l.y > 7 && l.zone === BUILDINGS.house.loot && l.place === 3), 'heights and zones'); }
{ const t = performance.now(), l = []; for (let i = 0; i < 200; i++) l.push(buildBuilding({ type: BUILDING_TYPES[i % 15], x: i * 40, y: 2, z: 0, yaw: i, place: 0, seed: i * 7919 }, i, 0)); console.log(`200 more buildings: ${(performance.now() - t).toFixed(0)} ms, ${l.reduce((a, b) => a + b.boxes.length, 0)} boxes`); }
