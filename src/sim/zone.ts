// The circle. Six stages, each a wait and then a slow close onto the next circle.
import { HALF } from '../shared/constants.ts';
import type { Match } from './match.ts';
import { hurt } from './damage.ts';
/** wait and shrink in seconds, r the radius it closes to, dps health lost per second outside while this stage lasts. */
export const STAGES = [
  { wait: 130, shrink: 95, r: 650, dps: 0.6 },
  { wait: 100, shrink: 70, r: 360, dps: 1 },
  { wait: 80, shrink: 55, r: 185, dps: 2 },
  { wait: 60, shrink: 45, r: 85, dps: 4 },
  { wait: 35, shrink: 40, r: 32, dps: 7 },
  { wait: 25, shrink: 55, r: 0, dps: 12 },
] as const;
/** The first circle holds the whole island. */
export const START_RADIUS = 1280;
/** From the moment the circle starts until it has closed, seconds. */
export const ZONE_TIME = STAGES.reduce((s, e) => s + e.wait + e.shrink, 0);

export function startZone(m: Match) { const z = m.zone; z.stage = 0; z.phase = 'wait'; z.left = STAGES[0].wait; z.dps = STAGES[0].dps; next(m); m.emit({ k: 'zone', phase: 'wait', stage: 0 }); }
/** Picks the next circle inside this one. Its middle can be reached on foot, and the smaller it gets the more of it must be dry. */
function next(m: Match) {
  const z = m.zone, w = m.world, r = m.rng.zone, nr = STAGES[z.stage].r, room = Math.max(0, z.r - nr); let best = -1; z.nr = nr; z.nx = z.x; z.nz = z.z;
  for (let i = 0; i < 80; i++) {
    const a = r.range(0, 6.2831853), d = Math.sqrt(r.next()) * room * 0.96, x = z.x + Math.cos(a) * d, y = z.z + Math.sin(a) * d; if (Math.abs(x) > HALF - 60 || Math.abs(y) > HALF - 60) continue; const g = w.ground(x, y); if (g < w.waterLevel(x, y) + 0.3) continue;
    let dry = 0; const R = Math.max(18, nr * 0.8); for (let k = 0; k < 12; k++) { const q = k * 2.4, u = R * Math.sqrt((k + 1) / 12), px = x + Math.cos(q) * u, pz = y + Math.sin(q) * u; if (Math.abs(px) < HALF && Math.abs(pz) < HALF && w.ground(px, pz) > w.waterLevel(px, pz) + 0.2) dry++; }
    if (dry / 12 <= best) continue; const n = w.nearestWalkable(x, y); if (!n || Math.hypot(n.x - x, n.z - y) > 25 + nr * 0.2) continue; best = dry / 12; z.nx = x; z.nz = y; if (best >= (z.stage < 2 ? 0.7 : 0.99)) break;
  }
}
export function stepZone(m: Match, dt: number) {
  const z = m.zone; if (z.phase === 'idle') return; const f = m.zoneFrom;
  if (z.phase !== 'done') {
    z.left -= dt; const s = STAGES[z.stage];
    if (z.phase === 'shrink') { const k = Math.max(0, Math.min(1, 1 - z.left / s.shrink)); z.x = f.x + (z.nx - f.x) * k; z.z = f.z + (z.nz - f.z) * k; z.r = f.r + (z.nr - f.r) * k; }
    if (z.left <= 0) {
      if (z.phase === 'wait') { z.phase = 'shrink'; z.left = s.shrink; f.x = z.x; f.z = z.z; f.r = z.r; }
      else { z.x = z.nx; z.z = z.nz; z.r = z.nr; if (z.stage < STAGES.length - 1) { z.stage++; z.phase = 'wait'; z.left = STAGES[z.stage].wait; z.dps = STAGES[z.stage].dps; next(m); } else { z.phase = 'done'; z.left = 0; } }
      m.emit({ k: 'zone', phase: z.phase, stage: z.stage });
    }
  }
  // the price of being outside, once a second for each
  for (const p of m.pawns) { if (p.state === 'dead' || p.state === 'plane' || p.state === 'freefall' || p.state === 'chute') continue; const x = p.pos.x - z.x, y = p.pos.z - z.z, b = m.body[p.id]; if (x * x + y * y <= z.r * z.r) { b.outside = 0; continue; } if ((b.outside += dt) >= 1) { b.outside -= 1; hurt(m, p, z.dps, -1, 'zone'); } }
}
/** Metres outside the circle now (negative inside). */
export const outsideBy = (z: { x: number; z: number; r: number }, x: number, y: number) => Math.hypot(x - z.x, y - z.z) - z.r;
