// Weapons in the hands of a bot: which one, where to point it, when to pull the trigger, reloading, healing, throwing.
import { clamp, dirFrom, setV, v3, wrapAngle } from '../shared/math.ts';
import { WEAPON_INFO, type HealId } from '../shared/items.ts';
import type { Held, WeaponInst } from '../shared/types.ts';
import { THROW } from '../sim/balance.ts';
import { weaponOf } from '../sim/body.ts';
import { tuned } from '../sim/weaponStats.ts';
import { AFAR, GUN } from './difficulty.ts';
import { loaded } from './loot.ts';
import type { Contact, Mind } from './mind.ts';
import { chestOf, headOf } from './senses.ts';

const suits = (g: WeaponInst, d: number) => { const u = GUN[g.id], c = WEAPON_INFO[g.id].cls, w = d < u.near ? 0.45 + 0.4 * d / u.near : d <= u.far ? 1 : Math.exp(-(d - u.far) / u.far * 1.6); return u.worth * w * (d < 12 ? c === 'shotgun' ? 1.9 : c === 'smg' ? 1.3 : 1 : 1); };
export class Hands {
  private swapAt = -9; private settled = 0; private reloadAt = 0; private healAt = 0;
  /** a throw under way */ lob: null | 'frag' | 'smoke' = null; private lx = 0; private ly = 0; private lz = 0; private lobTill = 0; private pin = false; lobbed = -99;
  /** Takes the gun for this distance in hand. */
  pick(o: Mind, d: number, calm: boolean) {
    const p = o.me, g = p.inv.weapons, h = p.held; if (p.state !== 'ground' || o.now - this.swapAt < 0.8 || p.busy.k === 'heal') return; let best: Held = -1, top = 0, cur = 0;
    for (const s of [0, 1, 2] as const) { const w = g[s]; if (!w || !loaded(p, s)) continue; const v = suits(w, d) * (w.mag > 0 ? 1 : calm ? 0.9 : d < 20 ? 0.35 : 0.7); if (s === h) cur = v; if (v > top) { top = v; best = s; } }
    if (best >= 0 && best !== h && (h < 0 || h > 2 || top > cur * (calm ? 1.12 : 1.4))) { o.act({ k: 'hold', slot: best }); this.swapAt = o.now; }
  }
  /** Metres at which the gun in hand still makes sense. */
  range(o: Mind) { const w = weaponOf(o.me); return w ? GUN[w.id].far : 0; }
  /** Reloads, and changes to the gun for the road. */
  tend(o: Mind) { const w = weaponOf(o.me), k = o.me.busy.k; this.pick(o, 35 + o.n.reach * 40, true); if (!w || k !== 'none' || o.now < this.reloadAt) return; const c = tuned(w).capacity; if (w.mag < c * 0.7 && o.me.inv.ammo[WEAPON_INFO[w.id].ammo] > 0) { o.act({ k: 'reload' }); this.reloadAt = o.now + 0.6; } }
  /** Which thing would help now, if any. */
  private cure(o: Mind, below: number, long: boolean): HealId | null {
    const p = o.me, h = p.inv.heals; let id: HealId | null = null;
    if (p.health < below) id = p.health < 55 && h.medkit && long ? 'medkit' : h.bandage && p.health < 70 ? 'bandage' : h.medkit && long && p.health < 65 ? 'medkit' : h.syringe && p.health < 80 ? 'syringe' : null; if (!id && long && p.health < 96 && p.boost < 25) id = h.drink ? 'drink' : null; if (!id && p.health < below && h.medkit) id = 'medkit'; return id;
  }
  wants(o: Mind, below: number, long: boolean) { return !!this.cure(o, below, long); }
  /** Before the hands are full: a magazine that is nearly empty comes first. True while that takes. */
  topUp(o: Mind): boolean { const p = o.me, w = weaponOf(p); if (p.busy.k === 'reload') return true; if (!w || p.busy.k !== 'none' || w.mag >= tuned(w).capacity * 0.4 || !p.inv.ammo[WEAPON_INFO[w.id].ammo]) return false; if (o.now > this.reloadAt) { o.act({ k: 'reload' }); this.reloadAt = o.now + 0.6; } return true; }
  /** Bandage or medkit, whichever fits; never instead of a reload. True while it takes, or as soon as one has been started. */
  heal(o: Mind, below: number, long: boolean): boolean {
    const p = o.me; if (p.busy.k === 'heal') return true; if (p.state !== 'ground' || o.now < this.healAt || p.busy.k !== 'none') return false; const id = this.cure(o, below, long); if (!id || this.topUp(o)) return false; o.act({ k: 'heal', id }); this.healAt = o.now + 0.5; return true;
  }
  rest(o: Mind) { const i = o.me.intent; i.fire = i.aim = false; }

  /** Points the weapon at someone and shoots when it is likely to help. The error is the hand's: it wanders, settles with time and grows with haste. */
  aim(o: Mind, c: Contact) {
    const { me, m, now, dt, s, r, eye } = o, i = me.intent, w = weaponOf(me), q = m.pawns[c.id]; o.sharp = true; const dx0 = c.x - eye.x, dz0 = c.z - eye.z, flat = Math.max(0.3, Math.hypot(dx0, dz0));
    if (c.id !== o.aimFoe || now - o.aimedAt > 1.4) { this.settled = 0; o.ex = r.gauss() * s.err0 * 1.3; o.ey = r.gauss() * s.err0 * 0.8; o.aimFoe = c.id; o.wantHead = r.chance(s.head); o.burst = 0; o.pause = 0; } o.aimedAt = now; if (c.visible) this.settled += dt;
    const t = w ? tuned(w) : null, time = t ? flat / t.speed : 0, height = c.visible ? (c.head || o.wantHead && flat < 35 ? headOf(q) : chestOf(q)) : 1.15; const lead = time * s.lead, tx = c.x + (c.visible ? c.vx * lead : 0) - eye.x, tz = c.z + (c.visible ? c.vz * lead : 0) - eye.z, ty = c.y + height + 4.9 * time * time * s.lead - eye.y;
    const rvx = c.vx - me.vel.x, rvz = c.vz - me.vel.z, cross = (tz * rvx - tx * rvz) / (flat * flat), k = 1 - Math.min(1, this.settled / (s.settle * (1 + clamp((flat - 12) / 60, 0, 1) * AFAR.slower))), zoom = t && me.ads > 0.7 ? 1 / t.sight ** 0.4 : 1.25, still = me.stance === 'stand' ? 1 : me.stance === 'crouch' ? 0.88 : 0.78;
    const size = ((s.err1 + (s.err0 - s.err1) * k * k * (1 + clamp((flat - 12) / 60, 0, 1) * AFAR.wider)) * still + s.errCross * Math.min(1.5, Math.abs(cross)) + s.errMove * Math.hypot(me.vel.x, me.vel.z) + s.flinch * o.flinch) * zoom, q1 = Math.min(1, dt / s.wander), q2 = Math.sqrt(2 * q1); o.ex += -o.ex * q1 + r.gauss() * size * q2; o.ey += -o.ey * q1 + r.gauss() * size * 0.75 * q2;
    const yaw = Math.atan2(-tx, -tz) + o.ex, pitch = Math.atan2(ty, Math.hypot(tx, tz)) + o.ey; o.yaw = yaw - me.kickYaw * s.hold + clamp(cross, -2, 2) * s.follow / s.eager; o.pitch = pitch - me.kickPitch * s.hold; i.fire = false; if (!w || !t) { i.aim = false; return; }
    const close = flat < (WEAPON_INFO[w.id].cls === 'shotgun' ? 7 : 4.5); i.aim = !close && me.busy.k !== 'reload'; o.click -= dt; o.pause -= dt; if (!c.visible || now < c.ready || me.busy.k !== 'none' && me.busy.k !== 'bolt' || w.mag <= 0) { o.burst = 0; if (w.mag <= 0 && me.busy.k === 'none' && now > this.reloadAt) { this.pick(o, flat, false); o.act({ k: 'reload' }); this.reloadAt = now + 0.4; } return; }
    if (flat > this.range(o) * (2.6 - s.sense * 0.7)) return; const off = Math.hypot(wrapAngle(yaw - i.yaw - me.kickYaw), pitch - i.pitch - me.kickPitch), fits = Math.max(0.014, 0.32 / flat + t.cloud * 0.5) * (1.7 - s.burst * 0.7); if (off > fits || !close && me.ads < (flat < 18 ? 0.45 : 0.88)) { return; } if (flat > 30 && me.spread > Math.max(0.006, 0.55 / flat) * (1.8 - s.burst * 0.8)) return;
    if (t.auto && w.mode === 'auto') { if (o.pause > 0) return; i.fire = true; if (flat < 42 - s.burst * 22) return; o.burst += dt; const shots = flat < 70 ? r.range(3, 8 - s.burst * 2) : r.range(2, 5 - s.burst * 2); if (o.burst > shots * t.interval) { o.burst = 0; o.pause = (0.12 + flat * 0.0035) * r.range(0.8, 1.4); } }
    else if (o.click <= 0) { i.fire = true; o.click = Math.max(t.interval * 1.03, s.click * (flat > 60 ? 1.45 : flat < 12 ? 0.7 : 1)) * r.range(0.85, 1.3); }
  }

  /** Can something be thrown there? Starts it if so. */
  tryLob(o: Mind, kind: 'frag' | 'smoke', x: number, y: number, z: number): boolean {
    const p = o.me, d = Math.hypot(x - p.pos.x, z - p.pos.z); if (!p.inv.throws[kind] || p.state !== 'ground' || p.stance === 'prone' || p.busy.k !== 'none' || d < 5 || d > 32) return false; this.lx = x; this.ly = y; this.lz = z; const a = this.angle(o); if (!(a > -1)) return false;
    // the way up and the way down must be open
    const e = o.eye, q = dirFrom(Math.atan2(-(x - e.x), -(z - e.z)), a, D), mid = Math.min(d * 0.5, 12), top = setV(o.a, e.x + q.x * mid, e.y + q.y * mid - 4.9 * (mid / 19) ** 2, e.z + q.z * mid); if (!o.m.world.clear(e, top) || !o.m.world.clear(top, setV(o.b, x, y + 0.8, z))) return false;
    this.lob = kind; this.pin = false; this.lobTill = o.now + 3.2; o.act({ k: 'hold', slot: kind === 'frag' ? 3 : 4 }); return true;
  }
  /** Angle of the throw itself, or NaN if it is too far. */
  private angle(o: Mind) { const e = o.eye, v = d2(this.lx - e.x, this.lz - e.z) < 8.5 ? THROW.frag.soft : THROW.frag.speed, D0 = Math.max(1, d2(this.lx - e.x, this.lz - e.z) * 0.9), h = this.ly + 0.2 - e.y, g = 9.81, root = v ** 4 - g * (g * D0 * D0 + 2 * h * v * v); return root < 0 ? NaN : Math.atan((v * v - Math.sqrt(root)) / (g * D0)); }
  /** Goes on with a throw. Returns false once it is over. */
  stepLob(o: Mind): boolean {
    const { me, now } = o, i = me.intent; if (!this.lob) return false; const slot = this.lob === 'frag' ? 3 : 4; if (now > this.lobTill || me.state !== 'ground' || this.pin && me.busy.k !== 'throw' && !i.fire) { if (me.held === slot) o.act({ k: 'hold', slot: me.inv.weapons[0] ? 0 : me.inv.weapons[1] ? 1 : 2 }); this.lob = null; i.fire = i.aim = false; this.lobbed = now; return false; }
    const e = o.eye, a = this.angle(o), soft = d2(this.lx - e.x, this.lz - e.z) < 8.5; o.sharp = true; o.yaw = Math.atan2(-(this.lx - e.x), -(this.lz - e.z)); o.pitch = clamp((a === a ? a : 0.5) - 0.13, -1.2, 1.3); i.aim = soft; const good = Math.abs(wrapAngle(o.yaw - i.yaw)) < 0.05 && Math.abs(o.pitch - i.pitch) < 0.06;
    if (me.held !== slot) { i.fire = false; return true; } if (me.busy.k === 'throw') { this.pin = true; i.fire = !(me.busy.t >= me.busy.total - 1e-6 && good); } else i.fire = !this.pin && me.busy.k === 'none' && !i.fire; return true;
  }
}
const D = v3(), d2 = (x: number, z: number) => Math.hypot(x, z);
