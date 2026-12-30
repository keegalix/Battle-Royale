// The circle: how long a place stays inside it, when to leave, and where in the next one to go.
import { clamp, dist2, lerp, setV, v3, type Vec3 } from '../shared/math.ts';
import type { MatchState } from '../shared/types.ts';
import { STAGES } from '../sim/zone.ts';
import { PACE } from './difficulty.ts';
import type { Mind } from './mind.ts';
/** Seconds until this place is outside. 0 if it is now, Infinity if it stays inside the next circle. */
export function timeAt(m: MatchState, x: number, z: number): number {
  const c = m.zone; if (c.phase === 'idle') return 1e9; if (dist2(x, z, c.x, c.z) > c.r) return 0; if (c.phase === 'done') return 1e9; if (dist2(x, z, c.nx, c.nz) < c.nr) return 1e9; const wait = c.phase === 'wait' ? c.left : 0, span = c.phase === 'wait' ? STAGES[c.stage].shrink : c.left; let a = 0, b = 1;
  for (let i = 0; i < 9; i++) { const k = (a + b) / 2; if (dist2(x, z, lerp(c.x, c.nx, k), lerp(c.z, c.nz, k)) > lerp(c.r, c.nr, k)) b = k; else a = k; } return wait + a * span;
}
/** Seconds to run somewhere, with corners and hills. */
export const runTime = (d: number) => d * 1.3 / 5.6;
export class Circle {
  goal: Vec3 = v3(); private stage = -1; private phase = ''; /** in seconds: below 0 it is high time to go */ spare = 1e9; urgent = false; /** on the way, until well inside again */ going = false;
  /** Is it time to move? Looks at the clock and picks the spot. `wants` 0..1: how badly they still need things. */
  check(o: Mind, wants: number) {
    const { m, me } = o, c = m.zone, p = me.pos; this.urgent = false; if (c.phase === 'idle') { this.spare = 1e9; this.going = false; return; }
    if (this.stage !== c.stage || (c.phase === 'done') !== (this.phase === 'done')) { this.stage = c.stage; this.pick(o); } this.phase = c.phase;
    const t = timeAt(m, p.x, p.z), late = c.stage >= 4 || c.nr < 40, margin = late ? lerp(9, 2, o.n.bold) : lerp(PACE.margin[0], PACE.margin[1], o.n.bold); if (t >= 1e8) { this.spare = 1e9; if (c.phase === 'done' || dist2(p.x, p.z, c.nx, c.nz) < c.nr - Math.min(8, c.nr * 0.15)) this.going = false; return; }   // on the way: properly inside, not just over the line
    const d = Math.max(0, dist2(p.x, p.z, c.nx, c.nz) - c.nr * 0.92) + 4; // the first circles hurt little: someone with nothing in hand finishes looking first, as long as health allows
    const bear = c.stage === 0 ? PACE.bear[0] : c.stage === 1 ? PACE.bear[1] : 0; this.spare = t - runTime(d) - margin + bear * wants * clamp((me.health - 40) / 50, 0, 1);
    if (this.spare < 0) this.going = true; else if (this.spare > 18) this.going = false; this.urgent = c.stage < 2 ? t <= 0 && me.health < 60 || this.spare < -40 : t < 6 || this.spare < -margin * 0.6;
  }
  /** Somewhere inside the next circle, on the near side, each at their own distance from the edge. */
  pick(o: Mind) {
    const { m, r, me } = o, c = m.zone; let best = -1; for (let i = 0; i < 7; i++) { const a = Math.atan2(me.pos.z - c.nz, me.pos.x - c.nx) + r.gauss() * 0.7, far = c.nr * clamp(o.n.edge + r.gauss() * 0.12, 0.05, 0.92) + (c.nr < 1 ? r.range(1, 5) : 0), x = c.nx + Math.cos(a) * far, z = c.nz + Math.sin(a) * far; const n = m.world.nearestWalkable(x, z); if (!n) continue; const v = (dist2(n.x, n.z, c.nx, c.nz) <= Math.max(6, c.nr) ? 2 : 0) + r.next() * 0.5 - dist2(n.x, n.z, x, z) * 0.02; if (v > best) { best = v; setV(this.goal, n.x, n.y, n.z); } }
    if (best < 0) setV(this.goal, c.nx, m.world.ground(c.nx, c.nz), c.nz);
  }
}
