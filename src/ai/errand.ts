// Supply crates. Everyone is told where one is coming down (the map shows it to the player as well). Some run for it, some lie in wait nearby, most let it be.
import { clamp, setV, v3, type Vec3 } from '../shared/math.ts';
import { WEAPON_INFO } from '../shared/items.ts';
import { runTime, timeAt } from './circle.ts';
import { CRATE } from './difficulty.ts';
import type { Hands } from './hands.ts';
import type { Loot } from './loot.ts';
import type { Mind } from './mind.ts';
export class Errand {
  role: 'none' | 'run' | 'watch' = 'none'; private id = -1; private askAt = 0; private till = 0; private at: Vec3 = v3(); private have = false; private n = 0; private top = 0; private puffed = false; private there = false; private downAt = 0;
  private end(o: Mind) { const d = o.office.drop; if (this.role === 'run' && d && d.id === this.id) d.going--; if (this.role !== 'none') o.legs.stop(); this.role = 'none'; }
  /** How much is there to gain? 0 fully equipped .. 1 next to nothing. */
  private hunger(o: Mind) { const i = o.me.inv, g = i.weapons; let k = 0; for (const s of [0, 1] as const) { const w = g[s]; if (w && WEAPON_INFO[w.id].cls !== 'smg' && WEAPON_INFO[w.id].cls !== 'shotgun') k += 0.3; else if (w) k += 0.15; } if (i.vest) k += i.vest.id === 'vest1' ? 0.1 : 0.2; if (i.helmet) k += i.helmet.id === 'helmet1' ? 0.1 : 0.2; return clamp(1 - k, 0, 1); }
  /** True while it has the body. Not for people who are fighting, healing or without a gun. */
  step(o: Mind, loot: Loot, hands: Hands, hurried: boolean): boolean {
    const { me, now, r, n, s, legs, m } = o, p = me.pos, drop = o.office.drop; if (!drop) return false; if (drop.id !== this.id) { this.end(o); this.id = drop.id; this.askAt = now + r.range(1.5, 6); }
    const c = m.crates.get(drop.id), d = Math.hypot(drop.x - p.x, drop.z - p.z);
    if (this.askAt && now > this.askAt) {
      this.askAt = 0; if (!c || d > CRATE.far || timeAt(m, p.x, p.z) < runTime(d) && !hurried) return false; let others = 0; for (const e of o.contacts) if (now - Math.max(e.seen, e.heard) < 12 && Math.hypot(e.x - drop.x, e.z - drop.z) < 70 && m.pawns[e.id].state !== 'dead') others++;
      const want = clamp(0.2 + n.bold * 0.55 + this.hunger(o) * 0.35 - d / CRATE.far * 0.45 - others * (0.1 + s.sense * 0.2) - (me.health < 60 ? 0.3 : 0), 0, 1); this.puffed = this.have = this.there = false; this.n = 0; this.top = 0; this.downAt = 0; legs.stop();
      if (drop.going < Math.max(1, Math.floor(drop.near * CRATE.share)) && r.chance(want)) { this.role = 'run'; drop.going++; this.till = now + CRATE.run + runTime(d); } else if (d < CRATE.watch && r.chance((0.15 + n.patient * 0.35) * (0.5 + s.sense * 0.6))) { this.role = 'watch'; this.till = now + CRATE.stay + r.range(0, 25); }
    }
    if (this.role === 'none') return false; if (now > this.till || me.health < 45 || !c && d < 60) { this.end(o); return false; } if (c && !c.falling && !this.downAt) this.downAt = now;
    return this.role === 'run' ? this.run(o, loot, hands, d, !!this.downAt) : this.watch(o, d);
  }
  private run(o: Mind, loot: Loot, hands: Hands, d: number, down: boolean): boolean {
    const { me, legs, r, s, m, now } = o, p = me.pos, drop = o.office.drop!; let rivals = 0; for (const e of o.contacts) if (now - e.seen < 5 && Math.hypot(e.x - drop.x, e.z - drop.z) < 40 && m.pawns[e.id].state !== 'dead') rivals++; if (rivals > 1 + o.n.bold * 2) { this.end(o); return false; }
    if (down && d < 45 && loot.scan(o, 6, 5) && loot.crate === drop.id) { if (!this.puffed && d > 8 && d < 26) { this.puffed = true; if (r.chance(s.smoke * 0.7) && hands.tryLob(o, 'smoke', drop.x, drop.y, drop.z)) return true; } this.there = true; loot.fetch(o, true); return true; }
    if (this.there && d < 4 || down && d < 2.6) { this.end(o); return false; }   // taken what there was to take
    const ring = down ? 1.2 : CRATE.wait, k = d > ring ? ring / d : 1; if (!down && d < ring + 6) { o.mood = 'wait'; o.gait = 'still'; if (me.stance === 'stand') o.act({ k: 'stance', to: 'crouch' }); return true; }
    o.mood = 'supply'; if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); if (!this.have || down !== this.near) { this.near = down; const q = m.world.nearestWalkable(drop.x + (p.x - drop.x) * k, drop.z + (p.z - drop.z) * k); if (!q) { this.end(o); return false; } setV(this.at, q.x, q.y, q.z); this.have = true; }
    legs.go(this.at.x, this.at.y, this.at.z, 1); if (legs.failed || legs.done) { this.end(o); return false; } legs.step(true); return true;
  }
  private near = false;
  /** Finds a spot with something beside it from where the crate can be seen, and keeps an eye on it. */
  private watch(o: Mind, d: number): boolean {
    const { me, m, legs, r, now } = o, p = me.pos, w = m.world, drop = o.office.drop!;
    if (!this.have) { if (this.n++ < 10) { if (o.office.rays < 8) return false; const a = Math.atan2(p.z - drop.z, p.x - drop.x) + r.gauss() * 0.6, u = clamp(d, 38, 95) * r.range(0.8, 1.15), q = w.nearestWalkable(drop.x + Math.cos(a) * u, drop.z + Math.sin(a) * u); if (!q || timeAt(m, q.x, q.z) < 60) return false; o.office.rays -= 7; if (!w.clear(setV(o.a, q.x, q.y + 1.5, q.z), setV(o.b, drop.x, drop.y + 1.4, drop.z))) return false; let v = 0.5; for (let i = 0; i < 6; i++) { const b = i * 1.047 + a; if (!w.clear(setV(o.a, q.x, q.y + 0.8, q.z), setV(o.b, q.x + Math.cos(b) * 4, q.y + 0.9, q.z + Math.sin(b) * 4))) v++; } v /= 1 + Math.hypot(q.x - p.x, q.z - p.z) / 60; if (v > this.top) { this.top = v; setV(this.at, q.x, q.y, q.z); } return false; } if (!this.top) { this.end(o); return false; } this.have = true; legs.stop(); }
    if (!this.there) { o.mood = 'supply'; if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); legs.go(this.at.x, this.at.y, this.at.z, 0.8); if (legs.failed) { this.end(o); return false; } if (!legs.step(true)) return true; this.there = true; }
    o.mood = 'watch'; o.gait = 'still'; if (me.stance === 'stand') o.act({ k: 'stance', to: 'crouch' }); o.face(drop.x, drop.y + 1, drop.z);
    // nobody has come for it: goes himself, if there is still room among those who do
    if (this.downAt && now - this.downAt > 14 + o.n.patient * 25 && drop.going < Math.max(1, Math.floor(drop.near * CRATE.share)) && r.chance(0.004) && m.crates.has(drop.id)) { this.role = 'run'; drop.going++; this.have = this.there = false; this.till = now + CRATE.run; } return true;
  }
}
