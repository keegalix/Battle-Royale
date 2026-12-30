// Eyes and ears. Everything a bot knows about other people comes through here: seen inside its view with nothing in between, or heard within the range of src/shared/hearing.ts.
import { loudness } from '../shared/hearing.ts';
import { clamp, lerp, setV, wrapAngle } from '../shared/math.ts';
import { smokeBetween } from '../sim/grenades.ts';
import { eyeOf } from '../sim/body.ts';
import { rayHit } from '../sim/vehicleHits.ts';
import type { Match } from '../sim/match.ts';
import type { Vec3 } from '../shared/math.ts';
import type { MatchState, Pawn } from '../shared/types.ts';
import { NIGHT, SHOWN, ENGINE } from './difficulty.ts';
import type { Contact, Mind } from './mind.ts';
export const CHEST = { stand: 1.2, crouch: 0.72, prone: 0.2 } as const, HEAD = { stand: 1.63, crouch: 1.08, prone: 0.32 } as const;
/** Is the body of a vehicle between two points? Through the glass one can see. `skip`: metres left out at the start, for someone looking out of a car. */
export function metal(m: MatchState, e: Vec3, a: Vec3, skip = 0): boolean { const dx = a.x - e.x, dy = a.y - e.y, dz = a.z - e.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz), far = l - skip - 0.2; if (far < 0.4) return false; const ux = dx / l, uy = dy / l, uz = dz / l; return rayHit(m as unknown as Match, e.x + ux * skip, e.y + uy * skip, e.z + uz * skip, ux, uy, uz, far) < far; }
/** Nothing solid between two points, vehicles included. */
export const sees = (m: MatchState, e: Vec3, a: Vec3) => m.world.clear(e, a) && !metal(m, e, a);
export const chestOf = (q: Pawn) => q.state === 'vehicle' ? 1.08 : q.state === 'swim' ? 0.25 : q.move.k === 'roll' ? 0.42 : CHEST[q.stance], headOf = (q: Pawn) => q.state === 'vehicle' ? 1.22 : q.state === 'swim' ? 0.37 : q.move.k === 'roll' ? 0.62 : HEAD[q.stance];

/** Looks round. `gap` is the time since the last look. */
export function look(o: Mind, gap: number) {
  const { m, me, s, eye, now } = o, l = m.pawns, dark = lerp(1, NIGHT, m.night), alert = now - o.alarm < 5 ? 1.6 : 1; eyeOf(me, eye); let rays = 6;
  for (let j = 0, n = l.length; j < n; j++) {
    const i = (j + m.tick) % n, q = l[i], c = o.contacts[i]; if (q === me || q.state === 'dead' || q.state === 'plane') { if (c.known || c.visible) { c.known = c.visible = false; c.notice = 0; } continue; }
    const dx = q.pos.x - eye.x, dz = q.pos.z - eye.z, d2 = dx * dx + dz * dz; let seen = false, how = 0;
    if (d2 < s.sight * s.sight) {
      const dy = q.pos.y + 1 - eye.y, d = Math.sqrt(d2 + dy * dy), off = d2 < 0.2 ? 0 : Math.abs(wrapAngle(Math.atan2(-dx, -dz) - me.yaw)), still = q.vel.x * q.vel.x + q.vel.z * q.vel.z < 0.3 ? SHOWN.still : 1, light = q.torch || q.vehicle >= 0 && m.vehicles[q.vehicle].lights || now - q.lastShot < 0.4 ? 1 : d < 12 ? Math.max(dark, 0.75) : dark, far = s.sight * SHOWN[q.stance] * still * light;
      if (off < s.fov && d < far) {
        if (!c.visible && rays-- <= 0 || !o.office.ray() && !c.visible) continue; const a = setV(o.a, q.pos.x, q.pos.y + chestOf(q), q.pos.z); c.head = false; const skip = me.vehicle >= 0 ? 3.2 : 0; let open = m.world.clear(eye, a) && !metal(m, eye, a, skip); if (!open) { a.y = q.pos.y + headOf(q); open = c.head = m.world.clear(eye, a) && !metal(m, eye, a, skip); }
        if (open) { const veil = (d > 3 ? m.world.cover(eye, a) : 0) + smokeBetween(m, eye, a); if (veil < 0.85) { seen = true; how = (1 - 0.9 * (d / far) * (d / far)) * (1 - veil) * (off < 0.3 ? 1.6 : 0.7) * (d < 22 ? 2.4 : 1) * alert; } }
      }
    }
    if (seen) {
      if (!c.known) { c.notice += how * s.notice * gap; if (c.notice < 1) { continue; } c.known = true; c.visible = false; c.since = now; c.ready = now + Math.max(0.12, s.react + o.r.gauss() * s.reactVar); c.vx = q.vel.x; c.vy = 0; c.vz = q.vel.z; }
      if (!c.visible) { if (now - c.seen > 1.2 && c.since < now) c.ready = Math.max(c.ready, now + s.react * 0.55); c.since = now; c.visible = true; } track(o, c, q, gap); c.seen = now;
    } else { if (c.visible) c.visible = false; if (c.notice > 0 && !c.known) c.notice = Math.max(0, c.notice - gap * 0.3); if (c.known) { drift(c, now, gap); if (now - c.seen > s.memory) { c.known = false; c.notice = 0.4; } } }
  }
}
/** Follows someone in plain view; a change of direction is seen a moment late. */
export function track(o: Mind, c: Contact, q: Pawn, gap: number) { const k = Math.min(1, gap / o.s.lag); c.vx += (q.vel.x - c.vx) * k; c.vy += (q.vel.y - c.vy) * k; c.vz += (q.vel.z - c.vz) * k; c.x = q.pos.x - (q.vel.x - c.vx) * o.s.lag * 0.5; c.y = q.pos.y; c.z = q.pos.z - (q.vel.z - c.vz) * o.s.lag * 0.5; c.doubt = 0; }
/** Out of sight: carried on for a moment, then only less and less certain. */
function drift(c: Contact, now: number, gap: number) { if (now - c.seen < 0.7) { c.x += c.vx * gap; c.z += c.vz * gap; } c.doubt = Math.min(40, c.doubt + 1.3 * gap); }

export function listen(o: Mind) {
  const { office, me, s, now, r } = o, p = me.pos, f = o.foe, held = f && now - f.seen < 6 ? Math.hypot(f.x - p.x, f.z - p.z) : 1e9;   // an enemy just seen holds the eyes against anything further off
  for (let i = 0; i < office.noisy; i++) {
    const n = office.noises[i]; if (n.who === me.id) continue; const dx = n.x - p.x, dz = n.z - p.z, reach = n.range * s.hear; if (dx * dx + dz * dz > reach * reach) continue;
    let l = 1 - (1 - loudness(n, p.x, p.y, p.z)) / s.hear; if (Math.abs(n.y - p.y) > 2.4 && n.kind !== 'shot' && n.kind !== 'blast') l = l * 1.6 - 0.6; if (l <= 0) continue; const d = Math.hypot(dx, dz), err = s.vague * d;
    if (n.who < 0 && n.kind === 'door' && d < 3) continue; const x = n.x + r.gauss() * err, z = n.z + r.gauss() * err, c = n.who >= 0 ? o.contacts[n.who] : null; if (c?.visible) continue;
    if (c && (err < c.doubt || now - Math.max(c.heard, c.seen) > 1.5)) { c.x = x; c.y = n.y; c.z = z; c.vx = c.vz = 0; c.doubt = err + 1; c.heard = now; }
    if (n.kind === 'shot' || n.kind === 'blast') { if (now - o.shotsAt > 2 || d < Math.hypot(o.shotX - p.x, o.shotZ - p.z)) { o.shotsAt = now; o.shotX = x; o.shotZ = z; } if (d < 90) o.alarm = now; }
    if (d < 25 && n.kind === 'step' || i >= office.motors && d < 40) o.alarm = now;
    if (now > o.lookUntil + (n.kind === 'shot' ? 1.1 : 1.6) && now > o.hurtAt + 3.5 && d < held && (d < 45 || i >= office.motors && d < ENGINE.turn || n.kind === 'shot' && l > 0.45)) { o.lookX = x; o.lookY = n.y + 1.2; o.lookZ = z; o.lookUntil = now + r.range(0.7, 1.5); }
  }
  for (let i = 0; i < o.m.heard.length; i++) { const e = o.m.heard[i]; if (e.k !== 'hit' || e.who !== me.id) continue; o.hurtAt = now; if (e.by < 0 || e.by === me.id) continue; o.flinch = 1; o.alarm = now; const c = o.contacts[e.by], q = o.m.pawns[e.by]; c.hit = now; c.skip = -99; if (c.visible) continue;
    // a hit tells roughly where it came from
    const d = Math.hypot(q.pos.x - p.x, q.pos.z - p.z), err = (0.06 + s.vague) * d * 0.7; c.x = q.pos.x + r.gauss() * err; c.z = q.pos.z + r.gauss() * err; c.y = q.pos.y; c.vx = c.vz = 0; c.doubt = err + 1; c.heard = now; o.lookX = c.x; o.lookY = c.y + 1.2; o.lookZ = c.z; o.lookUntil = now + 1.6; }
}
/** Whom to deal with: the nearest danger, but not a new one every moment. */
export function choose(o: Mind) {
  const { me, now, s, m } = o, p = me.pos; let best: Contact | null = null, top = 0;
  for (let i = 0; i < o.contacts.length; i++) {
    const c = o.contacts[i]; if (!c.known && now - c.hit > 3.5 || c.id === me.id || c.skip > now) continue; const q = m.pawns[i]; if (q.state === 'dead') continue; const d = Math.hypot(c.x - p.x, c.z - p.z); if ((q.state === 'chute' || q.state === 'freefall') && (!c.visible || d > 70)) continue;
    const v = (c.visible ? 3 : clamp(1 - (now - c.seen) / s.memory, 0.1, 1)) * (now - c.hit < 3 ? 2.2 : 1) * (c === o.foe ? 1.4 : 1) / (12 + d); if (v > top) { top = v; best = c; }
  }
  o.foe = best;
}
/** Nearest person known to be about, seen or heard within the last seconds; Infinity if none. */
export function company(o: Mind, within: number): number { let d = Infinity; const p = o.me.pos; for (const c of o.contacts) if (o.now - Math.max(c.seen, c.heard) < within && o.m.pawns[c.id].state !== 'dead') d = Math.min(d, Math.hypot(c.x - p.x, c.z - p.z) + Math.abs(c.y - p.y) * 2); return d; }
export type { MatchState };
