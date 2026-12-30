// Getting well: first a full magazine, then out of sight, then the bandage. In the open only when nobody has been seen or heard for a while.
import { setV, v3, type Vec3 } from '../shared/math.ts';
import { weaponOf } from '../sim/body.ts';
import { smokeBetween } from '../sim/grenades.ts';
import { MEND } from './difficulty.ts';
import type { Hands } from './hands.ts';
import type { Mind } from './mind.ts';
import { sees } from './senses.ts';
export class Mend {
  private at: Vec3 = v3(); private have = false; private n = -1; private top = 0; private till = 0; private retry = 0; private hid = false; private askAt = 0; private puffAt = 0; private t: Vec3 = v3(); /** the one noticed before that */ private u: Vec3 = v3(); private two = false; private e: Vec3 = v3();
  leave() { this.have = false; this.n = -1; }
  /** Where danger was last noticed, and before that, as far as this bot knows. False if all has been quiet for a while. */
  threat(o: Mind, out: Vec3): boolean {
    const { now, me } = o, p = me.pos, u = this.u; let last = -99, next = -99; this.two = false;
    for (const c of o.contacts) { const t = Math.max(c.seen, c.heard); if (t <= next || now - t > MEND.calm || o.m.pawns[c.id].state === 'dead' || Math.hypot(c.x - p.x, c.z - p.z) > MEND.far) continue; if (t > last) { next = last; if (last > -90) setV(u, out.x, out.y, out.z); last = t; setV(out, c.x, c.y, c.z); } else { next = t; setV(u, c.x, c.y, c.z); } }
    if (o.shotsAt > last + 3 && now - o.shotsAt < MEND.calm && Math.hypot(o.shotX - p.x, o.shotZ - p.z) < MEND.near) { next = last; if (last > -90) setV(u, out.x, out.y, out.z); last = o.shotsAt; setV(out, o.shotX, o.m.world.ground(o.shotX, o.shotZ), o.shotZ); } this.two = next > -90; return last > -90;
  }
  /** Out of sight right here of those last noticed? */
  safe(o: Mind): boolean { const p = o.me.pos; return !this.threat(o, this.t) || this.hidden(o, p.x, p.y, p.z, true); }
  /** Can somebody standing there see someone crouched here? */
  private hidden(o: Mind, x: number, y: number, z: number, smoke: boolean) { const a = setV(o.a, x, y + 0.9, z); for (let i = this.two ? 1 : 0; i >= 0; i--) { const t = i ? this.u : this.t, e = setV(this.e, t.x, t.y + 1.55, t.z); o.office.rays--; if (sees(o.m, e, a) && !(smoke && smokeBetween(o.m, e, a) > 0.8)) return false; } return true; }
  /** True while it has the body: reloading, on the way out of sight, or healing. */
  step(o: Mind, hands: Hands, below: number, long: boolean): boolean {
    const { me, now, legs, r, s } = o, p = me.pos; if (me.state !== 'ground') return false; const danger = this.threat(o, this.t); if (me.busy.k === 'heal') { this.rest(o, danger); return true; }
    if (!hands.wants(o, below, long)) { this.leave(); return false; } if (now < this.retry) return false; const load = hands.topUp(o);
    if (!danger) { this.leave(); if (load) { this.rest(o, false); return true; } return hands.heal(o, below, long) && (this.rest(o, false), true); }
    if (now > this.askAt) { this.askAt = now + 0.25; this.hid = this.hidden(o, p.x, p.y, p.z, true); }
    if (this.hid) { if (this.have) { this.leave(); legs.stop(); } if (load) { this.rest(o, true); return true; } if (hands.heal(o, below, long)) { this.rest(o, true); return true; } return me.busy.k !== 'none' && (this.rest(o, true), true); }
    if (this.have) { o.mood = 'cover seek'; if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); legs.go(this.at.x, this.at.y, this.at.z, 0.6); if (now > this.till || legs.failed || legs.step(true)) { this.leave(); legs.stop(); this.retry = this.hid ? 0 : now + 5; } else { o.yaw = Math.atan2(-o.gx, -o.gz); o.pitch = 0; o.sharp = true; } return true; }
    if (me.health > MEND.bear) { this.n = -1; this.retry = now + 1; return false; }   // not worth running about for
    if (this.n < 0) { this.n = 0; this.top = 0; }
    for (let k = 0; k < 2 && this.n < MEND.tries; k++) { if (o.office.rays < 6) break; const i = this.n++, q = i * 2.4 + r.range(-0.3, 0.3), u = 2 + i * 0.85, x = p.x + Math.cos(q) * u, z = p.z + Math.sin(q) * u, w = o.m.world, y = w.floor(x, p.y, z, 1); if (Math.abs(y - p.y) > 1.6 || w.waterLevel(x, z) > y + 0.3 || !this.hidden(o, x, y, z, false)) continue; const toward = ((this.t.x - p.x) * (x - p.x) + (this.t.z - p.z) * (z - p.z)) / (Math.hypot(this.t.x - p.x, this.t.z - p.z) || 1) / u, v = (1.4 - toward) / (4 + u); if (v > this.top) { this.top = v; setV(this.at, x, y, z); } }
    if (this.n >= MEND.tries) { if (this.top > 0) { this.have = true; this.till = now + 6; legs.stop(); if (now > this.puffAt && Math.hypot(this.at.x - p.x, this.at.z - p.z) > MEND.long) { this.puffAt = now + 25; if (r.chance(s.smoke)) this.veil(o, hands); } return true; } this.n = -1; if (now > this.puffAt && r.chance(s.smoke) && this.veil(o, hands)) { this.puffAt = now + 25; return true; } this.puffAt = Math.max(this.puffAt, now + 5); this.retry = now + 2.5; return false; }
    return false;
  }
  /** Smoke between here and the danger. */
  veil(o: Mind, hands: Hands): boolean { if (!this.threat(o, this.t)) return false; const p = o.me.pos, dx = this.t.x - p.x, dz = this.t.z - p.z, d = Math.hypot(dx, dz); if (d < 14) return false; const u = Math.min(MEND.veil, d * 0.45), x = p.x + dx / d * u, z = p.z + dz / d * u; return hands.tryLob(o, 'smoke', x, o.m.world.floor(x, p.y, z, 1), z); }
  private rest(o: Mind, danger: boolean) { o.mood = 'heal'; o.gait = 'still'; if (o.me.stance === 'stand' && !o.legs.indoors) o.act({ k: 'stance', to: 'crouch' }); if (danger) { o.wary(this.t.x, this.t.y + 1.2, this.t.z); o.sharp = false; } }
}
