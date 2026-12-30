// The computer players. One Brain for each: it looks, listens, decides what matters most right now, and moves the same sticks and buttons as the player (Pawn.intent).
// What matters most, from the top: a grenade at the feet, the enemy at hand, the circle, health, things worth having, the next house, somewhere good to wait.
// Vehicles and supply drops: a new errand belongs in `errands`, between the circle and looting.
import { clamp, setV } from '../shared/math.ts';
import { eyeOf, inAir } from '../sim/body.ts';
import type { Brain, BrainFactory, Difficulty, MatchState, Pawn } from '../shared/types.ts';
import { Circle } from './circle.ts';
import { Drop } from './drop.ts';
import { Fight } from './fight.ts';
import { Hands } from './hands.ts';
import { armed, Loot } from './loot.ts';
import { Mind } from './mind.ts';
import { Nest } from './nest.ts';
import { choose, company, listen, look, track } from './senses.ts';

class Bot implements Brain {
  o: Mind; private drop: Drop; private circle = new Circle(); private loot: Loot; private hands = new Hands(); private fight = new Fight(); private nest = new Nest(); private lookAt: number; private checkAt = 0; private glanceAt = 0; private glance = 0; private glanceTill = 0;
  // where they last were three metres away from, to notice standing about for no reason
  private ax = 0; private ay = 0; private az = 0; private since = 0; private edgeTill = 0; private edgeY = 0; private edgeX = 0; private edgeZ = 0; private fleeTill = 0; private areaAt = 0; private faced = false; private lastShots = -99;
  constructor(m: MatchState, me: Pawn, seed: number, level?: Difficulty) { const o = this.o = new Mind(m, me, seed, level); this.drop = new Drop(o); this.loot = new Loot(o); this.lookAt = m.time - (me.id % 10) / 60; o.now = m.time; }
  get target() { return this.drop.goal; }
  get mood() { return this.o.mood; }
  think(m: MatchState, me: Pawn, _dt: number) {
    const o = this.o, now = m.time, dt = now - o.now; if (dt <= 0) return; o.dt = Math.min(dt, 0.25); o.now = now; o.office.open(m); eyeOf(me, o.eye); if (inAir(me)) { this.drop.step(o); return; }
    if (o.landed < 0) { o.landed = now; this.ax = me.pos.x; this.az = me.pos.z; this.since = now; if (this.drop.area && Math.hypot(this.drop.area.x - me.pos.x, this.drop.area.z - me.pos.z) < 120) this.loot.enter(this.drop.area); }
    const i = me.intent; o.gx = o.gz = 0; o.gait = 'still'; o.sharp = false; o.flinch = Math.max(0, o.flinch - dt * 2.2); i.jumpHeld = false; this.faced = false; listen(o);
    const gap = now - this.lookAt; if (gap >= (o.foe?.visible ? 0.064 : now - o.alarm < 6 ? 0.098 : 0.165)) { this.lookAt = now; look(o, Math.min(gap, 0.3)); choose(o); } else if (o.foe?.visible) { const q = m.pawns[o.foe.id]; if (q.state === 'dead') choose(o); else track(o, o.foe, q, dt); }
    if (now > this.checkAt) { this.checkAt = now + 0.45; this.circle.check(o, !armed(me) ? 1 : this.loot.ready(o) ? 0 : 0.45); if (!o.foe) this.fight.over(); this.stale(o); }
    if (me.vehicle < 0) this.decide(o); if (!o.foe?.visible) this.view(o); o.turn(); o.move();
  }
  private decide(o: Mind) {
    const { me, m, now, legs } = o, i = me.intent, p = me.pos; if (me.state === 'swim') { this.hands.rest(o); this.swim(o); return; }
    if (now < this.edgeTill && p.y > this.edgeY - 1.5) { o.mood = 'edge'; this.hands.rest(o); o.gx = this.edgeX; o.gz = this.edgeZ; o.gait = 'walk'; o.yaw = Math.atan2(-o.gx, -o.gz); o.pitch = -0.3; this.faced = true; if (Math.hypot(me.vel.x, me.vel.z) < 1 && me.grounded && (m.tick + me.id) % 20 === 0) o.act({ k: 'jump' }); return; } if (this.grenade(o)) return;
    const go = this.circle.going; if (o.foe) { const r = this.fight.step(o, this.hands, go && (this.circle.urgent || this.circle.spare < -6), !this.loot.ready(o)); if (r === 1) return; if (r === 2) { this.toCircle(o, false); return; } } if (this.hands.lob) { this.hands.stepLob(o); return; } if (!o.foe || !o.foe.visible) this.hands.rest(o); else if (i.fire) i.fire = false;
    const quiet = now - o.alarm > 2.2 && now - o.hurtAt > 2;
    if (go) { const out = this.circle.spare < -20; if (me.busy.k === 'heal' && !out || me.health < 45 && quiet && !this.circle.urgent && this.hands.heal(o, 60, true)) { o.mood = 'heal'; return; } this.errands(o); return; }
    if (me.busy.k === 'heal' || quiet && this.hands.heal(o, 76, true)) { o.mood = 'heal'; if (me.stance === 'stand' && legs.indoors === false) o.act({ k: 'stance', to: 'crouch' }); return; }
    const rest = legs.busy === false && this.nestled; if (me.stance !== 'stand' && !rest) o.act({ k: 'stance', to: 'stand' }); this.hands.tend(o); if ((m.tick + me.id) % 200 === 0) this.loot.tidy(o);
    const need = !armed(me), done = this.loot.ready(o); if (this.loot.scan(o, done ? 9 : 4)) { this.nest.leave(); this.nestled = false; this.loot.fetch(o, need || !done); this.faced = Math.hypot(this.loot.at.x - p.x, this.loot.at.z - p.z) < 2.6; return; }
    if (!done) { this.nestled = false; if (this.loot.search(o, need || o.n.patient < 0.7)) return; if (now > this.areaAt) { this.areaAt = now + 1; if (this.loot.pickArea(o)) return; } }
    // shots not far away: some go and look
    if (done && now - o.shotsAt < 5 && o.shotsAt > this.lastShots + 12 && me.health > 60) { this.lastShots = o.shotsAt; const d = Math.hypot(o.shotX - p.x, o.shotZ - p.z); if (d < 190 && d > 20 && o.r.chance(o.n.curious * (0.35 + o.n.bold * 0.6))) { const q = m.world.nearestWalkable(o.shotX, o.shotZ); if (q) { setV(this.raid, q.x, q.y, q.z); this.raidTill = now + 25; legs.stop(); } } }
    if (now < this.raidTill) { o.mood = 'raid'; legs.go(this.raid.x, this.raid.y, this.raid.z, 8); if (!legs.failed && !legs.step(legs.left() > 45)) { this.nestled = false; return; } this.raidTill = 0; legs.stop(); }
    if (now < this.early) { this.toCircle(o, true); return; }   // nowhere good here: off to the circle in good time
    if (this.nest.step(o)) this.nestled = o.mood === 'wait'; else this.early = now + 6;
  }
  private nestled = false; private early = 0; private raid = { x: 0, y: 0, z: 0 }; private raidTill = 0;
  /** On the way to the circle, picking up what lies close by if there is time. */
  private errands(o: Mind) { this.nestled = false; if (this.circle.spare > -14 && !this.circle.urgent && this.loot.scan(o, armed(o.me) ? 20 : 5, 11)) { this.loot.fetch(o, true); return; } if (o.m.zone.stage < 3 && !this.loot.ready(o)) { if (o.now > this.areaAt) { this.areaAt = o.now + 1.5; this.inside = this.loot.onlyInside(o); } if (this.inside && this.loot.search(o, true)) return; } this.toCircle(o, true); }
  private inside = false;
  private toCircle(o: Mind, all: boolean) {
    const { legs, me } = o, g = this.circle.goal; if (all) o.mood = 'circle'; this.nest.leave(); if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); if (all && me.busy.k === 'none') this.hands.tend(o); legs.go(g.x, g.y, g.z, 1.5); if (legs.failed) { if (!this.offRoof(o)) this.circle.pick(o); legs.stop(); return; } if (legs.step(true)) { this.circle.pick(o); legs.stop(); }
  }
  private swim(o: Mind) { const { legs } = o; if (this.circle.going) this.toCircle(o, true); else if (legs.busy && !legs.failed) legs.step(true); else if (!this.loot.search(o, true) && !this.loot.pickArea(o, 700)) this.toCircle(o, true); o.mood = 'swim'; }
  /** Away from a grenade that lies close and can be seen. */
  private grenade(o: Mind): boolean {
    const { m, me, now } = o, p = me.pos; if (m.grenades.length && now > this.fleeTill) for (const g of m.grenades) { if (g.kind !== 'frag' || g.owner === me.id && g.fuse > 2.5) continue; const x = p.x - g.pos.x, z = p.z - g.pos.z, d = Math.hypot(x, z); if (d > 9 || Math.abs(g.pos.y - p.y) > 3 || g.fuse > 3.6 - o.s.react || !m.world.clear(o.eye, g.pos)) continue; this.fleeTill = now + g.fuse; this.fx = x / (d || 1); this.fz = z / (d || 1); break; }
    if (now >= this.fleeTill) return false; o.mood = 'grenade'; this.hands.rest(o); if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); const y = m.world.floor(p.x + this.fx, p.y, p.z + this.fz); if (Math.abs(y - p.y) > 1) { const x = this.fx; this.fx = -this.fz; this.fz = x; } o.gx = this.fx; o.gz = this.fz; o.gait = 'sprint'; o.sharp = true; o.yaw = Math.atan2(-this.fx, -this.fz); o.pitch = 0; this.faced = true; return true;
  }
  private fx = 0; private fz = 0;
  /** Standing about without a reason, or no way from here: something else, or down from the roof. */
  private stale(o: Mind) {
    const { me, now, legs, m } = o, p = me.pos; if (Math.hypot(p.x - this.ax, p.y - this.ay, p.z - this.az) > 3 || me.busy.k === 'heal' || o.mood === 'wait' || o.foe && (o.foe.visible || now - o.foe.seen < 8)) { this.ax = p.x; this.ay = p.y; this.az = p.z; this.since = now; return; }
    if (legs.failed && me.state === 'ground' && this.offRoof(o)) return; if (now - this.since < 9) return; this.since = now - 4; legs.stop(); this.loot.leave(); this.nest.leave(); this.raidTill = 0; this.circle.pick(o); void m; if (o.foe) o.foe.skip = now + 5; if (!this.offRoof(o)) { const a = o.r.range(0, 6.283); this.edgeX = Math.cos(a); this.edgeZ = Math.sin(a); this.edgeTill = now + 0.8; this.edgeY = p.y; if (o.r.chance(0.5)) o.act({ k: 'jump' }); }
  }
  /** On a roof there are no routes: walks over the lowest edge. */
  private offRoof(o: Mind): boolean {
    const { m, me, now } = o, p = me.pos, w = m.world; if (me.state !== 'ground' || p.y - w.ground(p.x, p.z) < 2.2 || w.floor(p.x, 400, p.z, 0) > p.y + 0.5) return false; let best = 1e9, turn = 0, far = 0;
    for (let i = 0; i < 16; i++) { const a = i * 0.3927, x = Math.cos(a), z = Math.sin(a); for (let d = 1; d < 22; d += 0.8) { const f = w.floor(p.x + x * d, p.y, p.z + z * d, 1.2); if (f > p.y - 0.7) continue; const v = p.y - f + d * 0.12; if (v < best) { best = v; turn = a; far = d; } break; } } if (best > 1e8) return false; this.edgeX = Math.cos(turn); this.edgeZ = Math.sin(turn); this.edgeTill = now + far / 4 + 2; this.edgeY = p.y; o.legs.stop(); return true;
  }
  /** Where the eyes go when no enemy holds them: a sound, else along the way with glances to the sides. */
  private view(o: Mind) {
    const { now, me, legs, r } = o, p = me.pos; if (this.faced || o.sharp || this.hands.lob) return; if (now < o.lookUntil && o.mood !== 'edge') { o.wary(o.lookX, o.lookY, o.lookZ); o.sharp = now - o.hurtAt < 1.5; return; } if (o.gait === 'still') { if (o.mood !== 'wait') o.pitch = -0.05; return; }
    const e = legs.next; let x = p.x + o.gx * 6, z = p.z + o.gz * 6, y = p.y; if (e && legs.path) { const f = legs.path[Math.min(legs.k + 1, legs.path.length - 1)], d = Math.hypot(e.x - p.x, e.z - p.z), t = clamp(1 - d / 3, 0, 1); x = e.x + (f.x - e.x) * t; z = e.z + (f.z - e.z) * t; y = e.y + (f.y - e.y) * t; if (Math.hypot(x - p.x, z - p.z) < 0.6) { x = p.x + o.gx * 3; z = p.z + o.gz * 3; } }
    o.face(x, y + 1.5, z); o.pitch = clamp(o.pitch * 0.7, -0.5, 0.5) - (this.loot.area && legs.indoors ? 0.22 : 0.03); o.pitch = clamp(o.pitch, -0.42, 0.36); if (now > this.glanceAt) { this.glanceAt = now + r.range(2.2, 6); this.glanceTill = now + r.range(0.45, 0.9); this.glance = r.range(0.45, 0.85) * (r.chance(0.5) ? 1 : -1) * (company(o, 8) < 60 ? 1.1 : 0.9); } if (now < this.glanceTill) o.yaw += this.glance;
  }
}
export const createBrain: BrainFactory = (m, me, seed) => new Bot(m, me, seed);
/** For tests: a level chosen for each person rather than for the match. */
export const brainAt = (level: (id: number) => Difficulty): BrainFactory => (m, me, seed) => new Bot(m, me, seed, level(me.id));
