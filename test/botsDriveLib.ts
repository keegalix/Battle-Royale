// Whole matches of bots, watching only their driving. Used by the botsDrive*.test.ts files.
import { ok } from './check.ts';
import { hash, newMatch } from './botsLib.ts';
import { createWorld } from '../src/world/index.ts';
import { SOLID } from '../src/sim/vehicleBody.ts';
import type { Difficulty } from '../src/shared/types.ts';
export const w = createWorld();
/** Metres right of the middle of the nearest highway or street for someone going (vx, vz); null away from roads and where they meet. */
function beside(x: number, z: number, vx: number, vz: number): { off: number; half: number } | null {
  let top = 9, off = 0, half = 0, near = 0; for (const r of w.roads) { if (r.kind === 'rail' || r.kind === 'path') continue; let mine = 99; for (let i = 1; i < r.pts.length; i++) { const a = r.pts[i - 1], b = r.pts[i]; if (Math.abs(a.x - x) > 60 || Math.abs(a.z - z) > 60) continue; const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L)), px = x - a.x - dx * t, pz = z - a.z - dz * t, d = Math.hypot(px, pz); if (d < mine) { mine = d; if (d < top) { const l = Math.sqrt(L), way = Math.sign(dx * vx + dz * vz) || 1; top = d; half = r.width / 2; off = (px * -dz + pz * dx) / l * way; } } } if (mine < 14) near++; }
  return near === 1 && half > 2.5 ? { off, half } : null;
}
export function drives(d: Difficulty, seeds: number[]) {
  let drove = 0, rides = 0, moving = 0, crash = 0, out = 0, boats = 0, right = 0, left = 0, parked = 0, clear = 0, ran = 0, ms = 0, steps = 0, over = 0, metres = 0; const stuck: string[] = [], shares: number[] = [], hashes: number[] = [];
  for (const s of seeds) {
    const m = newMatch(w, s, d), who = new Set<number>(), at = new Map<number, { id: number; x: number; z: number; t: number }>(); while (m.phase !== 'over' && m.time < 1200) {
      const t0 = performance.now(); m.step(); const e = performance.now() - t0; ms += e; steps++; if (e > 6 && m.tick > 300) over++; let mv = 0; for (const v of m.vehicles) if (v.driver >= 0 && Math.abs(v.speed) > 1) { mv++; metres += Math.abs(v.speed) / 60; if (v.kind === 'boat') boats++; } moving = Math.max(moving, mv);
      for (const e of m.events) {
        if (e.k === 'out') { out++; if (e.how === 'vehicle') { crash++; if (e.by >= 0 && e.by !== e.who) ran++; } }
        if (e.k !== 'vehicle') continue; if (e.what === 'enter') { rides++; who.add(e.who); const v = m.vehicles[e.id]; at.set(e.who, { id: e.id, x: v.pos.x, z: v.pos.z, t: m.time }); }
        if (e.what === 'leave' && at.delete(e.who)) { const v = m.vehicles[e.id], b = beside(v.pos.x, v.pos.z, 1, 0); if (m.pawns[e.who].state !== 'dead') { parked++; if (!b || Math.abs(b.off) > b.half - SOLID[v.kind].S.hx) clear++; } }
      } m.events.length = 0;
      if (m.tick % 30 === 0) for (const [i, a] of at) { const v = m.vehicles[a.id]; if (Math.hypot(v.pos.x - a.x, v.pos.z - a.z) > 3) { a.x = v.pos.x; a.z = v.pos.z; a.t = m.time; } else if (m.time - a.t > 15) { stuck.push(`seed ${s} bot ${i} car ${a.id} at ${v.pos.x.toFixed(1)},${v.pos.z.toFixed(1)}`); a.t = 1e9; } if (v.speed > 7) { const b = beside(v.pos.x, v.pos.z, v.vel.x, v.vel.z); if (b) { if (b.off > 0.3) right++; else if (b.off < -0.3) left++; } } }
    } shares.push(who.size / m.pawns.length); drove += who.size / m.pawns.length; hashes.push(hash(m));
  }
  const share = drove / seeds.length, pc = (v: number) => `${(v * 100).toFixed(0)}%`; console.log(`     ${d}: drove ${shares.map(pc).join(' ')}, ${(rides / seeds.length).toFixed(1)} rides and ${(metres / seeds.length / 1000).toFixed(1)} km a match, ${ran} run over, ${(ms / steps).toFixed(2)} ms a step, ${over} over 6 ms`);
  ok(stuck.length === 0, `${seeds.length} matches, nobody stuck in a car for more than 15 s ${stuck.slice(0, 4).join(' | ')}`); ok(share > 0.17 && share < 0.4, `${pc(share)} have driven`); ok(moving <= 6, `at most ${moving} cars moving at once`); ok(crash / Math.max(1, out) < 0.05, `${(crash / out * 100).toFixed(1)}% are out by a vehicle`); ok(boats === 0, 'the boats are left alone');
  ok(right > left * 5, `they keep to the right (${pc(right / Math.max(1, right + left))} of the time on open road)`); ok(clear / Math.max(1, parked) > 0.5, `${pc(clear / Math.max(1, parked))} of the cars left stand off the road`); if (d === 'recruit') ok(ran === 0, 'recruits run nobody over'); ok(ms / steps < 1.5, `${(ms / steps).toFixed(2)} ms a step for the whole match`); return hashes;
}
