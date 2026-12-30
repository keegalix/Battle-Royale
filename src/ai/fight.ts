// A fight, from the first look to the last shot: stand, dodge, close in, use cover and peek, back off to heal, hunt or let go.
import { clamp, setV, v3, wrapAngle, type Vec3 } from '../shared/math.ts';
import { WEAPON_INFO } from '../shared/items.ts';
import type { Vehicle } from '../shared/types.ts';
import { weaponOf } from '../sim/body.ts';
import { armed } from './loot.ts';
import type { Hands } from './hands.ts';
import type { Mend } from './mend.ts';
import type { Contact, Mind } from './mind.ts';
import { behind } from './ride.ts';
import { sees } from './senses.ts';
type Tactic = 'stand' | 'dodge' | 'push' | 'cover' | 'watch' | 'hunt';
const TRIES = 18;   // places looked at for cover
export class Fight {
  private mend: Mend; constructor(mend: Mend) { this.mend = mend; }
  tactic: Tactic = 'dodge'; private until = 0; private side = 1; private turnAt = 0; private with = -1; private rollAt = 0; private ranAt = -99; private runTill = 0; private goal: Vec3 = v3(); private wasHurt = -99; private slow = 0;
  // cover: the spot, the step out of it, whether standing up is enough, and where the enemy was when it was chosen
  private c: Vec3 = v3(); private p: Vec3 = v3(); private low = false; private have = false; private seeking = -1; private top = 0; private ex = 0; private ez = 0; private phase: 'run' | 'in' | 'out' = 'run'; private phaseTill = 0; private hp = 100; /** still short of things: rather looks for more than for a fight */ private poor = false;
  private t: Vec3 = v3(); private t2: Vec3 = v3();
  over() { this.runTill = 0; this.with = -1; this.have = false; this.seeking = -1; this.until = 0; }
  /** 0 not dealt with, 1 dealt with, 2 only the hands are busy: the feet are free for the way to the circle. */
  step(o: Mind, hands: Hands, pressed: boolean, poor: boolean): 0 | 1 | 2 {
    this.poor = poor;
    const c = o.foe!, { me, now, m, r, s } = o, i = me.intent, p = me.pos, d = Math.hypot(c.x - p.x, c.z - p.z), gone = now - c.seen, q = m.pawns[c.id]; if (c.id !== this.with) { this.over(); this.with = c.id; } o.mood = 'fight ' + this.tactic; if (me.state !== 'ground') return 0;
    if (hands.lob) { hands.stepLob(o); return pressed ? 2 : 1; }
    if (!armed(me)) { if (!c.visible || d > (q.held < 0 ? now - c.hit < 4 ? 5 : o.n.bold * 5 : 2.2)) return 0; o.sharp = true; o.face(c.x, c.y + 1.2, c.z); if (d > 1.25) this.steer(o, c.x, c.z, 'sprint'); else this.slip(o, c, 25); if (d < 1.9 && now > c.ready) this.hit(o); return 1; }
    if (me.busy.k === 'heal' && c.visible && d < 60) o.act({ k: 'cancel' }); const w = weaponOf(me); if (!w || (m.tick + me.id) % 7 === 0) hands.pick(o, d, false);
    if (c.visible || gone < 0.9) hands.aim(o, c); else { o.sharp = gone < 3; o.wary(c.x, c.y + 1.2, c.z); i.fire = false; i.aim = gone < 4 && d > 8 && o.gait !== 'sprint' && me.busy.k === 'none'; }
    if (c.visible && d < 1.9 && now > c.ready && (!w || w.mag === 0 || me.busy.k === 'reload')) this.hit(o); if (pressed) return 2;
    // knocked about: roll, and think again
    if (o.hurtAt > this.wasHurt + 0.6) { this.wasHurt = o.hurtAt; if (this.tactic === 'stand' || this.tactic === 'dodge') this.until = Math.min(this.until, now + s.react * 0.7); if (now > this.rollAt && d > 7 && me.stance !== 'prone' && this.phase !== 'in' && r.chance(s.roll)) { this.rollAt = now + r.range(4, 8); if (this.slip(o, c, d)) { o.act({ k: 'roll' }); return 1; } } }
    if (now > this.until) this.decide(o, hands, c, d, gone); if (c.skip > now) { hands.rest(o); return 0; }
    if (now < this.runTill) { o.mood = 'run'; hands.rest(o); this.stand(o); o.legs.go(this.goal.x, this.goal.y, this.goal.z, 1); if (!o.legs.failed && !o.legs.step(true)) { o.yaw = Math.atan2(-o.gx, -o.gz); o.pitch = 0; o.sharp = true; if (gone > 2.5) this.runTill = 0; else return 1; } else { this.runTill = 0; o.legs.stop(); } this.until = 0; }
    if (this.seeking >= 0) this.seek(o, c); if (this.tactic === 'cover' && this.have) { this.coverStep(o, hands, c, d, gone); return 1; }
    if (!c.visible && gone > 0.8 && this.lost(o, hands, c, d, gone)) return 1;
    if (this.tactic === 'push' && q.state === 'vehicle') this.tactic = 'dodge';   // nobody runs after a car
    if (this.tactic === 'push') { if (d < 4.5 || o.legs.failed) { this.tactic = 'dodge'; this.until = now + 1; o.legs.stop(); } else { this.stand(o); o.legs.go(c.x, c.y, c.z, 2); o.legs.step(d > hands.range(o) * 1.4 || !c.visible && d > 25); return 1; } }
    if (this.tactic === 'stand') { o.gait = 'still'; return 1; }
    this.stand(o); this.slip(o, c, d); return 1;
  }
  private hit(o: Mind) { if (o.me.busy.k !== 'melee') o.act({ k: 'melee' }); }
  private stand(o: Mind) { if (o.me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); }
  private steer(o: Mind, x: number, z: number, g: 'walk' | 'sprint') { const p = o.me.pos, d = Math.hypot(x - p.x, z - p.z); if (d < 0.12) { o.gait = 'still'; return d; } const k = g === 'walk' ? Math.min(1, d * 2.5) : 1; o.gx = (x - p.x) / d * k; o.gz = (z - p.z) / d * k; o.gait = g; return d; }
  /** A step to the side, with some of it towards the distance this weapon likes. Never over an edge or into deep water. */
  private slip(o: Mind, c: Contact, d: number): boolean {
    const { me, r, now, m } = o, p = me.pos, w = weaponOf(me), cls = w ? WEAPON_INFO[w.id].cls : 'pistol', like = cls === 'shotgun' ? 5 : cls === 'smg' ? 12 : 25; if (now > this.turnAt) { this.turnAt = now + r.range(0.45, 1.5); this.side = r.chance(0.5) ? 1 : -1; } this.slow = Math.hypot(me.vel.x, me.vel.z) < 0.6 ? this.slow + o.dt : 0; if (this.slow > 0.35) { this.slow = 0; this.side = -this.side; this.turnAt = now + 0.9; }
    const ux = (c.x - p.x) / (d || 1), uz = (c.z - p.z) / (d || 1), to = d > like * 1.6 ? 0.45 : d < like * 0.5 ? -0.5 : 0; for (let k = 0; k < 2; k++) { const x = -uz * this.side + ux * to, z = ux * this.side + uz * to, l = Math.hypot(x, z), fx = p.x + x / l * 1.1, fz = p.z + z / l * 1.1; if (Math.abs(m.world.floor(fx, p.y, fz) - p.y) < 0.8 && m.world.waterLevel(fx, fz) - p.y < 0.7) { o.gx = x / l; o.gz = z / l; o.gait = 'walk'; return true; } this.side = -this.side; } o.gait = 'still'; return false;
  }
  private decide(o: Mind, hands: Hands, c: Contact, d: number, gone: number) {
    const q = o.m.pawns[c.id], sees = c.visible && d < 45 && Math.abs(wrapAngle(Math.atan2(q.pos.x - o.me.pos.x, q.pos.z - o.me.pos.z) - q.yaw)) < 0.45;   // looking this way: a threat
    if (this.poor && !(sees && q.held >= 0) && d > 9 && o.now - o.hurtAt > 3 && o.now - c.hit > 5 && o.r.chance(1 - o.n.bold * 0.25 * (1.2 - o.s.sense * 0.7))) { c.skip = o.now + o.r.range(5, 11); return; }   // first things first: it has not been seen, and is short of everything
    const { me, r, s, now, n } = o, w = weaponOf(me), far = hands.range(o), hot = now - o.hurtAt < 2.5, cls = w ? WEAPON_INFO[w.id].cls : 'pistol'; this.until = now + r.range(0.8, 2.2);
    if (c.visible && !hot && !(sees && d < far * 1.5) && now - c.hit > 5 && d > Math.max(25, far * (1.9 - s.sense * 0.8)) && r.chance((this.poor ? 0.6 : 0.35) + s.sense * 0.4)) { c.skip = now + r.range(4, 9); return; }   // too far for this gun
    if (gone > 1 && !c.visible) return;
    const weak = me.health < s.hurt + 12, dire = weak && hot && !this.have, bad = d > far * 1.2, wish = (weak ? 0.5 : 0.1) + (hot ? 0.4 : 0.1) + (bad ? 0.3 : 0) + (d > 25 ? 0.15 : -0.15);
    if (this.tactic !== 'cover' && this.seeking < 0 && d > 7 && r.chance(dire ? 0.5 + s.cover * 0.5 : s.cover * clamp(wish, 0, 1))) { this.seeking = 0; this.top = 0; this.have = false; this.ex = c.x; this.ez = c.z; }
    // going badly: runs for it, out of sight, while there is still somebody to save. The sensible do it sooner
    if (hot && d > 9 && d < 90 && me.health < (this.poor ? 70 : 48) && now > this.ranAt + 12 && r.chance((0.35 + s.sense * 0.3) * (1.1 - n.bold * 0.7))) { this.ranAt = now; this.ex = c.x; this.ez = c.z; this.runTill = now + r.range(2.5, 4.5); const q = this.shelter(o, c); if (q) { o.legs.stop(); setV(this.goal, q.x, q.y, q.z); return; } this.runTill = 0; }
    if (this.tactic === 'cover' && this.have) return;
    if (d < 60 && d > (cls === 'shotgun' ? 7 : cls === 'smg' ? 16 : 34) && !weak && !(this.poor && d > 14) && r.chance((cls === 'shotgun' || cls === 'smg' ? 0.75 : 0.2) * (0.35 + n.bold * 0.8))) this.tactic = 'push';
    else if (d > 45 && !hot && r.chance(0.75)) { this.tactic = 'stand'; const to = d > 110 && r.chance(0.45) ? 'prone' : 'crouch'; if (me.stance !== to) o.act({ k: 'stance', to }); } else this.tactic = r.chance(s.dodge) ? 'dodge' : 'stand';
  }
  /** The nearest house on the far side from the enemy, or open ground that way. */
  private shelter(o: Mind, c: Contact): Vec3 | null {
    const p = o.me.pos; let best: Vec3 | null = null, top = 1e9; const dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz) || 1; for (const a of o.office.lore.areas) { if (a.building < 0) continue; const x = a.x - p.x, z = a.z - p.z, d = Math.hypot(x, z); if (d > 60 || d < 4) continue; const v = d - (x * dx + z * dz) / l * 0.8; if (v < top) for (const q of a.doors) { top = v; best = q; } }
    return best ?? o.m.world.nearestWalkable(p.x + dx / l * 30, p.z + dz / l * 30);
  }
  /** Looks at two possible places each step: hidden from the enemy, close, and with a view of them one step aside. */
  private seek(o: Mind, c: Contact) {
    const { me, m, r } = o, p = me.pos, w = m.world, e = setV(this.t, c.x, c.y + 1.55, c.z), a = this.t2; for (let n = 0; n < 2; n++) {
      if (this.seeking >= TRIES) { this.seeking = -1; if (this.top > 0) { this.have = true; this.tactic = 'cover'; this.phase = 'run'; this.phaseTill = o.now + 5; this.until = o.now + 9; o.legs.stop(); } return; } if (o.office.rays < 8) return;
      const i = this.seeking++, q = i * 2.4 + r.range(-0.3, 0.3); let u = i < 1 ? 0 : 1.5 + i * 0.62, x = p.x + Math.cos(q) * u, z = p.z + Math.sin(q) * u; if (i === 1) { const v = shield(o); if (v) { behind(v, c.x, c.z, this.t2); x = this.t2.x; z = this.t2.z; u = Math.hypot(x - p.x, z - p.z); } } const y = w.floor(x, p.y, z, 0.9); if (Math.abs(y - p.y) > 1.3 || w.waterLevel(x, z) - y > 0.5) continue; o.office.rays -= 3;
      if (sees(m, e, setV(a, x, y + 0.85, z))) continue; if (u && !w.clear(setV(o.a, p.x, p.y + 0.6, p.z), setV(o.b, x, y + 0.6, z))) continue; const low = sees(m, e, setV(a, x, y + 1.6, z)), dx = c.x - x, dz = c.z - z, l = Math.hypot(dx, dz) || 1; let best = low ? 1.2 : 0, px = x, pz = z;
      if (!low) for (const k of [1, -1]) { const X = x - dz / l * 1.3 * k, Z = z + dx / l * 1.3 * k; o.office.rays -= 2; if (Math.abs(w.floor(X, y, Z) - y) < 0.5 && w.clear(e, setV(a, X, y + 1.5, Z)) && w.clear(setV(o.a, x, y + 0.6, z), setV(o.b, X, y + 0.6, Z))) { best = 1; px = X; pz = Z; break; } }
      const v = (best + 0.35) / (3 + u) * (l < 6 ? 0.4 : 1); if (v > this.top) { this.top = v; setV(this.c, x, y, z); setV(this.p, px, y, pz); this.low = low; } }
  }
  private coverStep(o: Mind, hands: Hands, c: Contact, d: number, gone: number) {
    const { me, now, r, s } = o, p = me.pos, away = Math.hypot(this.c.x - p.x, this.c.z - p.z); o.mood = 'cover ' + this.phase; const moved = Math.hypot(c.x - this.ex, c.z - this.ez);
    if (now > this.until || moved > Math.max(5, d * 0.4) || d < 5) { this.have = false; this.tactic = 'dodge'; this.until = now + 0.5; o.legs.stop(); return; }
    if (this.phase === 'run') { this.stand(o); o.legs.go(this.c.x, this.c.y, this.c.z, 0.35); if (o.legs.failed || now > this.phaseTill) { this.have = false; this.tactic = 'dodge'; o.legs.stop(); return; } if (o.legs.step(away > 3)) { this.phase = 'in'; this.phaseTill = now + r.range(0.4, 1.3); o.legs.stop(); } if (o.gait === 'sprint') { o.me.intent.aim = o.me.intent.fire = false; const e = o.legs.next; if (e) o.face(e.x, p.y + 1.4, e.z); } return; }
    const w = weaponOf(me), crouch = this.low && this.phase === 'in';
    if (this.phase === 'in') {
      if (!c.visible) hands.rest(o); if (crouch && me.stance !== 'crouch') o.act({ k: 'stance', to: 'crouch' }); this.steer(o, this.c.x, this.c.z, 'walk'); if (c.visible && now > c.ready) return; if (me.busy.k === 'heal' || me.busy.k === 'reload') { this.phaseTill = Math.max(this.phaseTill, now + 0.25); this.until = Math.max(this.until, now + 4); return; }
      if (gone > 0.3 && me.health < 78 && this.mend.safe(o) && hands.heal(o, 78, gone > 1.5)) { this.phaseTill = now + 0.4; return; } if (w && w.mag < 0.5 * 20) hands.tend(o);
      if (now > this.phaseTill) { if (gone > 1.5 && gone < 7 && d < 32 && d > 9 && now - hands.lobbed > 9 && r.chance(s.throws) && hands.tryLob(o, 'frag', c.x, c.y, c.z)) return; hands.lobbed = Math.max(hands.lobbed, now - 6); this.phase = 'out'; this.phaseTill = now + r.range(1.3, 3.4); this.hp = me.health; } return;
    }
    this.stand(o); this.steer(o, this.p.x, this.p.z, 'walk'); if (now > this.phaseTill || me.health < this.hp - 24 || w && w.mag === 0) { if (gone > 4) { this.until = now; return; } this.phase = 'in'; this.phaseTill = now + r.range(0.5, 1.6); if (gone < 3) this.until = Math.max(this.until, now + 5); }
  }
  /** They are out of sight: heal, reload, wait for them, go and look, or forget it. */
  private lost(o: Mind, hands: Hands, c: Contact, d: number, gone: number): boolean {
    const { me, r, s, now, n } = o; if (me.busy.k === 'heal' ? this.mend.step(o, hands, 78, true) : gone > 1.2 && me.health < s.hurt + 20 && this.mend.step(o, hands, 78, gone > 2.5)) { hands.rest(o); return true; } if (hands.lob) return true; if (gone > 1 && me.busy.k === 'none') hands.tend(o);
    if (this.tactic !== 'hunt' && this.tactic !== 'watch') { const go = (0.12 + n.bold * 0.6) * (d < 45 ? 1 : 0.3) * (me.health > 55 ? 1 : 0.35) * (this.poor ? 0.12 : 1); this.tactic = r.chance(go) ? 'hunt' : 'watch'; this.until = now + r.range(3, 4 + s.memory * 0.5) * (this.poor ? 0.6 : 1); o.legs.stop(); if (gone < 5 && d > 10 && d < 32 && now - hands.lobbed > 12 && r.chance(s.throws * 0.6)) { hands.lobbed = now - 4; if (hands.tryLob(o, 'frag', c.x, c.y, c.z)) return true; } }
    o.mood = this.tactic; if (now > this.until) { c.known = false; c.notice = 0.5; c.hit = -99; c.skip = now + 1; return false; }
    if (this.tactic === 'watch') { if (Math.abs(c.y - me.pos.y) > 2.2 && d < 9) { this.away(o, c); return true; }   // right above or below: not a place to stay
      o.gait = 'still'; if (me.stance === 'stand' && d > 12) o.act({ k: 'stance', to: 'crouch' }); return true; }
    this.stand(o); o.legs.go(c.x, c.y, c.z, 2.5); if (o.legs.failed || o.legs.done) { c.known = false; c.notice = 0.5; c.hit = -99; o.legs.stop(); return false; } o.legs.step(d > 30); return true;
  }
  /** Keeps walking out of the line while the hands are busy. */
  private away(o: Mind, c: Contact) { const p = o.me.pos, d = Math.hypot(c.x - p.x, c.z - p.z) || 1; if (this.slip(o, c, d) && d < 30) { o.gx = o.gx * 0.5 - (c.x - p.x) / d * 0.6; o.gz = o.gz * 0.5 - (c.z - p.z) / d * 0.6; const x = p.x + o.gx, z = p.z + o.gz; if (Math.abs(o.m.world.floor(x, p.y, z) - p.y) > 0.8) o.gait = 'still'; } if (d > 30) o.gait = 'still'; }
}
/** A vehicle close enough to get behind, in one piece and standing still. */
export function shield(o: Mind) { const p = o.me.pos; let best = null as Vehicle | null, d = 13; for (const v of o.m.vehicles) { if (v.kind === 'boat' || v.driver >= 0 || v.health < 20 || Math.abs(v.vel.x) + Math.abs(v.vel.z) > 1 || Math.abs(v.pos.y - p.y) > 2) continue; const q = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (q < d) { d = q; best = v; } } return best; }
