// The jump: picking a place that suits the person, leaving the plane near it, and steering down to an open spot in front of a door.
import { clamp, v3, setV, wrapAngle, type Vec3 } from '../shared/math.ts';
import type { World } from '../shared/types.ts';
import type { Mind } from './mind.ts';
import type { Area } from './office.ts';
/** The furthest anyone tries to fly sideways from the line of the plane. */
const FAR = 600;
export class Drop {
  goal: Vec3 = v3(); area: Area | null = null; private along = 0; private spin = 1; private askAt = 0; private changes = 0;
  constructor(o: Mind) {
    const { m, r, n } = o, a = m.plane, L = Math.hypot(a.to.x - a.from.x, a.to.z - a.from.z) || 1, ux = (a.to.x - a.from.x) / L, uz = (a.to.z - a.from.z) / L, w = m.world, areas = o.office.lore.areas, bound = o.office.bound; this.spin = r.chance(0.5) ? 1 : -1; if (!areas.length) return;
    const aside = (x: number, z: number) => Math.abs((x - a.from.x) * uz - (z - a.from.z) * ux), start = m.opts.start === 'plane';
    const liked = w.places.map(p => { const spots = areas.reduce((s, e) => s + (e.place === p.id ? e.spots.length : 0), 0), off = start ? aside(p.x, p.z) : 0, town = p.kind === 'city' || p.kind === 'harbour' ? 1 : p.kind === 'town' || p.kind === 'military' ? 0.65 : 0.15; return spots < 3 || off > FAR ? 0 : spots ** 0.4 * (0.3 + p.heat * (0.15 + n.bold * 0.7)) * (1.15 - Math.abs(town - n.town)) * Math.exp(-((off / 430) ** 2)) / (1 + (bound.filter(e => e.place === p.id).length / Math.max(1.5, spots / 45)) ** 2); });
    // a house of their own if there is one; the bold mind company less
    this.area = r.weighted(areas.map(e => { const near = bound.reduce((s, q) => s + Math.max(0, 1 - Math.hypot(q.x - e.x, q.z - e.z) / 130), 0), all = areas.reduce((s, q) => s + (q.place === e.place ? 1 : 0), 0); return [e, (liked[e.place] ?? 0) / all * Math.sqrt(e.spots.length) / (1 + 14 * near * (1 - n.bold * 0.6))] as const; })); bound.push(this.area);
    this.spot(w, o); this.along = clamp((this.goal.x - a.from.x) * ux + (this.goal.z - a.from.z) * uz - r.range(15, 70), 0, L);
  }
  /** Open ground near a door, no roof above it. */
  private spot(w: World, o: Mind) {
    const { r } = o, e = this.area!, d = r.pick(e.doors.length ? e.doors : [e]); for (let i = 0; i < 40; i++) { const q = r.range(0, 6.283), u = r.range(3, 8 + i * 0.5), x = d.x + Math.cos(q) * u, z = d.z + Math.sin(q) * u, g = w.ground(x, z); if (Math.abs(g - d.y) > 3 || g < w.waterLevel(x, z) + 0.1 || w.floor(x, 400, z, 0) > g + 0.4) continue; const n = w.nearestWalkable(x, z); if (n && Math.hypot(n.x - x, n.z - z) < 2.5) { setV(this.goal, x, g, z); return; } }
    const n = w.nearestWalkable(d.x, d.z) ?? d; setV(this.goal, n.x, n.y, n.z);
  }
  step(o: Mind) {
    const { me, m, now } = o, p = me.pos, g = this.goal, i = me.intent, dx = g.x - p.x, dz = g.z - p.z, D = Math.hypot(dx, dz), h = p.y - g.y; i.fire = i.aim = false; o.gait = 'still'; o.sharp = false;
    if (me.state === 'plane') { o.mood = 'plane'; o.yaw = m.plane.yaw; o.pitch = 0; o.turn(); i.mx = i.mz = 0; const a = m.plane; if (a.jumpOpen && Math.hypot(a.pos.x - a.from.x, a.pos.z - a.from.z) >= this.along) o.act({ k: 'exitPlane' }); return; }
    o.mood = 'air'; this.crowd(o, h); o.yaw = Math.atan2(-dx, -dz); i.mx = 0; i.sprint = false;
    if (me.state === 'freefall') { const near = D < h * 0.3; o.pitch = near ? -1.15 : D < h * 0.42 ? -0.5 : -0.12; i.mz = D > 12 ? 1 : 0; if (D > 1.42 * h) o.act({ k: 'chute' }); o.turn(); return; }
    // parachute: 11 m ahead for 6 down, 4.5 for 4.4 with the brakes on
    const k = D / Math.max(1, h), roof = h < 30 && m.world.floor(p.x, p.y, p.z, 0) > m.world.ground(p.x, p.z) + 2.4; o.pitch = -0.35;
    if (roof) { i.mz = 1; o.yaw = me.body; } else if (h < 7) { i.mz = D > 5 ? 0 : -1; } else if (k > 1.5) i.mz = clamp((k - 1.5) * 4, 0, 0.6); else if (k > 1) i.mz = -(1.5 - k) * 2; else { i.mz = -1; o.yaw = wrapAngle(o.yaw + this.spin * Math.acos(clamp(k, 0, 1)) * 0.95); }
    o.turn();
  }
  /** Remembers where others in view are coming down. */
  private watch(o: Mind) { const { me, m, now } = o, p = me.pos; for (const q of m.pawns) { if (q === me || q.state !== 'chute' && q.state !== 'freefall' && q.state !== 'ground' || o.office.rays < 20) continue; const d = Math.hypot(q.pos.x - p.x, q.pos.y - p.y, q.pos.z - p.z); if (d > 230 || !o.office.ray() || !m.world.clear(o.eye, setV(o.a, q.pos.x, q.pos.y + 1, q.pos.z))) continue; const c = o.contacts[q.id], t = q.state === 'chute' ? Math.min(10, q.pos.y / 8) : 0; c.x = q.pos.x + q.vel.x * t; c.z = q.pos.z + q.vel.z * t; c.y = m.world.ground(c.x, c.z); c.doubt = 12; c.air = now; } }
  /** Others in the air or on the ground near the same house, and plainly in view: the careful pick another one within reach. */
  private crowd(o: Mind, h: number) {
    const { me, m, r, now } = o, p = me.pos, g = this.goal; if (now < this.askAt || h > 260) return; this.askAt = now + r.range(0.7, 1.4); let n = 0; this.watch(o); if (h < 25 || this.changes > 2) return;
    for (const q of m.pawns) { if (q === me || q.state === 'plane' || q.state === 'dead' || Math.hypot(q.pos.x - g.x, q.pos.z - g.z) > 40 || q.pos.y > p.y + 5) continue; setV(o.a, q.pos.x, q.pos.y + 1, q.pos.z); if (Math.hypot(q.pos.x - p.x, q.pos.y - p.y, q.pos.z - p.z) < 260 && o.office.ray() && m.world.clear(o.eye, o.a)) n++; }
    if (!n || !r.chance(1 - o.n.bold * 0.75)) { if (n) this.changes++; return; } this.changes++; let best: Area | null = null, top = 0;
    for (const a of o.office.lore.areas) { const d = Math.hypot(a.x - p.x, a.z - p.z); if (a === this.area || d > h * 1.15 || Math.hypot(a.x - g.x, a.z - g.z) < 45) continue; let near = 0; for (const q of m.pawns) if (q !== me && q.state !== 'plane' && q.state !== 'dead' && Math.hypot(q.pos.x - a.x, q.pos.z - a.z) < 45) near++; const v = Math.sqrt(a.spots.length) / (1 + near * 3) * r.range(0.6, 1.3); if (v > top) { top = v; best = a; } }
    if (best) { this.area = best; this.spot(m.world, o); }
  }
}
