// Supply drops over 20 seeds: three crates, each on open ground that can be reached, inside the next circle, at sensible times, the same every time.
import { ok } from './check.ts';
import { createWorld } from '../src/world/index.ts';
import { Match } from '../src/sim/match.ts';
import { idle } from './coreWorld.ts';
import { HALF } from '../src/shared/constants.ts';
import type { Vec3 } from '../src/shared/math.ts';
const w = createWorld(), way = (a: Vec3, b: Vec3) => { const j = w.findPath(a, b, 'foot'); while (!j.step(5000)); return j.path; }, home = w.nearestWalkable(w.places[0].x, w.places[0].z)!;
interface Fall { plane: number; release: number; landed: number; x: number; y: number; z: number; items: number; inside: boolean; first: boolean; hurt: boolean; stage: number; up: number }
function flights(seed: number): Fall[] {
  w.resetDoors(); const m = new Match({ seed, difficulty: 'regular', hour: 12, cycle: false, dayMinutes: 20, start: 'plane', spectate: true }, w, idle), out: Fall[] = []; let began = 0, firstGone = true; const spots = new Map<number, Fall>();
  // nobody plays: they are put down out of the way and kept alive, and stand right where the first crate comes down
  while (m.time < 900 && (m.zone.stage < 4)) {
    for (const p of m.pawns) { if (p.state !== 'plane') { p.state = 'ground'; p.pos.x = home.x; p.pos.y = home.y; p.pos.z = home.z; p.health = 100; } } const c0 = [...m.crates.values()].find(c => c.kind === 'supply' && c.falling); if (c0) { const p = m.pawns[1]; p.pos.x = c0.x; p.pos.z = c0.z; p.pos.y = w.ground(c0.x, c0.z); }
    m.step(); for (const e of m.events) if (e.k === 'supply') { if (e.what === 'plane') { began = m.time; firstGone = m.pawns.every(p => p.state !== 'plane') && m.plane.purpose === 'supply'; } else if (e.what === 'release') { const c = m.crates.get(e.crate)!; const f = { plane: began, release: m.time, landed: 0, x: c.x, y: 0, z: c.z, items: c.items.length, inside: false, first: firstGone, hurt: false, stage: m.zone.stage, up: c.y - m.plane.pos.y }; out.push(f); spots.set(c.id, f); } else if (e.what === 'landed') { const f = spots.get(e.crate)!, c = m.crates.get(e.crate)!; f.landed = m.time; f.y = c.y; f.inside = Math.hypot(c.x - m.zone.nx, c.z - m.zone.nz) < m.zone.nr && !c.falling; } } else if (e.k === 'hit' && e.who === 1 && c0) for (const f of out) f.hurt = true; m.events.length = 0;
  } return out;
}
const all: Fall[] = []; let three = 0, same = 0; for (let s = 1; s <= 20; s++) { const f = flights(s); all.push(...f); if (f.length === 3 && f.every(e => e.landed)) three++; else console.log('     seed', s, JSON.stringify(f)); if (s <= 3) same += JSON.stringify(flights(s)) === JSON.stringify(f) ? 1 : 0; }
ok(three === 20, `three crates come down in each of 20 matches (${three})`); ok(same === 3, 'the same seed gives the same drops');
ok(all.every(f => f.first), 'the first plane is gone before'); ok(all.every(f => !f.hurt), 'nobody under it is hurt'); ok(all.every(f => f.inside), 'every crate is inside the next circle'); ok(all.every(f => f.items >= 5), 'with at least five things in it');
const dry = all.filter(f => f.y > w.waterLevel(f.x, f.z) + 0.3 && Math.abs(f.y - w.ground(f.x, f.z)) < 0.01), roof = all.filter(f => w.floor(f.x, 900, f.z, 0) > f.y + 0.2), tree = all.filter(f => w.trees.some(t => t.kind !== 3 && Math.hypot(t.x - f.x, t.z - f.z) < 5)); ok(dry.length === all.length, 'all on dry ground'); ok(!roof.length, 'none on or under a roof'); ok(!tree.length, 'none in a tree');
const there = all.filter(f => { const p = way(home, { x: f.x, y: f.y, z: f.z }), e = p?.[p.length - 1]; return e && Math.hypot(e.x - f.x, e.z - f.z) < 2; }), back = all.filter(f => way({ x: f.x, y: f.y, z: f.z }, home)); ok(there.length === all.length && back.length === all.length, `all ${all.length} can be walked to, and away from (${there.length}, ${back.length})`); ok(all.every(f => Math.abs(f.x) < HALF && Math.abs(f.z) < HALF), 'on the island');
for (let i = 0; i < 3; i++) { const l = all.filter((_, k) => k % 3 === i); const q = (g: (f: Fall) => number) => `${Math.min(...l.map(g)).toFixed(0)}-${Math.max(...l.map(g)).toFixed(0)}`; console.log(`     crate ${i + 1}: plane at ${q(f => f.plane)} s, released ${q(f => f.release)}, down ${q(f => f.landed)}, falls ${q(f => f.landed - f.release)} s`); }
