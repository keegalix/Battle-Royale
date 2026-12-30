// With enough in the bag and time to spare: finds somewhere with walls or trees about it, waits there with open eyes, and moves on after a while.
import { clamp, dist2, setV, v3, type Vec3 } from '../shared/math.ts';
import { PACE } from './difficulty.ts';
import type { Mind } from './mind.ts';
const LOOK = 7;   // places compared
export class Nest {
  at: Vec3 = v3(); private have = false; private n = 0; private top = -1; private till = 0; private there = false; private yaw = 0; private yawTill = 0;
  leave() { this.have = this.there = false; this.n = 0; this.top = -1; }
  step(o: Mind): boolean {
    const { m, me, r, now, legs } = o, p = me.pos, c = m.zone; if (this.have && this.there && (now > this.till || now - o.hurtAt < 1)) this.leave();
    if (!this.have) {
      if (this.n < LOOK) { this.n++; const small = c.nr < 60, cx = small ? c.nx : p.x, cz = small ? c.nz : p.z, u = small ? c.nr * 0.85 * Math.sqrt(r.next()) : r.range(12, 75), a = r.range(0, 6.283); let x = cx + Math.cos(a) * u, z = cz + Math.sin(a) * u; if (c.phase !== 'idle' && dist2(x, z, c.nx, c.nz) > c.nr * 0.95) { x = (x + c.nx) / 2; z = (z + c.nz) / 2; } const q = m.world.nearestWalkable(x, z); if (q && dist2(q.x, q.z, p.x, p.z) < 130) { let shut = 0; for (let k = 0; k < 6; k++) { const b = k * 1.047 + a; if (!m.world.clear(setV(o.a, q.x, q.y + 0.9, q.z), setV(o.b, q.x + Math.cos(b) * 9, q.y + 1.1, q.z + Math.sin(b) * 9))) shut++; } o.office.rays -= 6; const v = (shut === 6 ? 3.5 : shut) + r.next() * 1.5; if (v > this.top) { this.top = v; setV(this.at, q.x, q.y, q.z); } } o.gait = 'still'; return true; }
      if (this.top < 0) { this.leave(); return false; } this.have = true; this.there = false; legs.stop();
    }
    if (!this.there) { o.mood = 'move'; legs.go(this.at.x, this.at.y, this.at.z, 0.8); if (legs.failed) { legs.stop(); this.leave(); return true; } if (legs.step(dist2(p.x, p.z, this.at.x, this.at.z) > 14)) { this.there = true; this.till = now + r.range(PACE.stay[0], PACE.stay[1]) * (0.5 + o.n.patient * 0.8) * (c.nr < 60 ? 0.6 : 1); this.yawTill = 0; } return true; }
    o.mood = 'wait'; o.gait = 'still'; if (me.stance === 'stand') o.act({ k: 'stance', to: 'crouch' }); if (now > this.yawTill) { this.yawTill = now + r.range(1.4, 4.2); let far = -1; for (let i = 0; i < 4; i++) { const a = r.range(-3.14, 3.14), h = far < 0 || r.chance(0.7) ? this.open(o, a) : 0; if (h > far) { far = h; this.yaw = a; } } } o.yaw = this.yaw; o.pitch = clamp(-0.03, -1, 1); return true;
  }
  private open(o: Mind, a: number) { o.office.rays--; const e = o.eye; for (const d of [40, 14, 5]) if (o.m.world.clear(e, setV(o.a, e.x - Math.sin(a) * d, e.y + 0.1, e.z - Math.cos(a) * d))) return d; return 0; }
}
