// Frag and smoke: pulling the pin, the throw, bounces, the blast and the cloud.
import { GRAVITY, TICK } from '../shared/constants.ts';
import { dirFrom, v3, type Vec3 } from '../shared/math.ts';
import type { ThrowId } from '../shared/items.ts';
import type { Grenade, MatchState, Pawn, RayHit, World } from '../shared/types.ts';
import { FRAG, SMOKE, THROW } from './balance.ts';
import { eyeOf, type Body } from './body.ts';
import { hurt } from './damage.ts';
import { partPoint } from './hitbox.ts';
import type { Match } from './match.ts';
import { blastVehicles } from './vehicles.ts';
import { holdBest } from './weapons.ts';
const e = v3(), d = v3(), q = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, SEE = { sight: false }, SIZE = 0.07;
const kindHeld = (p: Pawn): ThrowId => p.held === 4 ? 'smoke' : 'frag';
export function startThrow(_m: Match, p: Pawn, b: Body) { const id = kindHeld(p); if (!p.inv.throws[id]) return; b.pulled = true; p.busy = { k: 'throw', t: 0, total: THROW[id].wind, id }; }
/** The throw goes off when the trigger is let go. Keeping it down keeps aiming; the fuse only starts with the throw. */
export function stepThrow(m: Match, p: Pawn, b: Body, dt: number) {
  const y = p.busy; if (y.k !== 'throw') return; y.t = Math.min(y.total, y.t + dt); if (y.t < y.total || p.intent.fire) return;
  const id = y.id as ThrowId, g: Grenade = { id: m.nextId++, kind: id, pos: v3(), prev: v3(), vel: v3(), fuse: THROW[id].fuse, owner: p.id }; throwFrom(m.world, p, p.intent.aim, g.pos, g.vel); g.prev.x = g.pos.x; g.prev.y = g.pos.y; g.prev.z = g.pos.z; m.grenades.push(g);
  p.inv.throws[id]--; b.pulled = false; b.cool = 0.45; p.busy = { k: 'none' }; m.at('throw', p); if (!p.inv.throws[id]) holdBest(m, p);
}
/** Start and speed of a throw made right now. soft: underarm, while aiming. */
export function throwFrom(w: World, p: Pawn, soft: boolean, pos: Vec3, vel: Vec3) {
  const t = THROW[kindHeld(p)], s = soft ? t.soft : t.speed; eyeOf(p, e); dirFrom(p.yaw, Math.min(1.45, p.pitch + 0.13), d); const k = w.raycast(e, d, 0.5, hit) ? Math.max(0, hit.t - 0.12) : 0.4;
  pos.x = e.x + d.x * k; pos.y = e.y + d.y * k; pos.z = e.z + d.z * k; vel.x = d.x * s + p.vel.x * 0.6; vel.y = d.y * s + Math.max(0, p.vel.y) * 0.5; vel.z = d.z * s + p.vel.z * 0.6;
}
/** One step of flight. Returns how hard it hit something, or 0. */
export function fly(w: World, pos: Vec3, vel: Vec3, dt: number): number {
  if (vel.x === 0 && vel.y === 0 && vel.z === 0) return 0; vel.y -= GRAVITY * dt; const v = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z); let left = v * dt, power = 0;
  for (let i = 0; i < 3 && left > 1e-5; i++) {
    const s = Math.sqrt(vel.x * vel.x + vel.y * vel.y + vel.z * vel.z); if (s < 1e-6) break; d.x = vel.x / s; d.y = vel.y / s; d.z = vel.z / s;
    if (!w.raycast(pos, d, left + SIZE, hit, SEE)) { pos.x += d.x * left; pos.y += d.y * left; pos.z += d.z * left; break; }
    const go = Math.max(0, hit.t - SIZE); pos.x += d.x * go; pos.y += d.y * go; pos.z += d.z * go; left -= go; const n = vel.x * hit.nx + vel.y * hit.ny + vel.z * hit.nz; power = Math.max(power, -n); const soft = hit.surface === 'sand' || hit.surface === 'grass' ? 0.28 : 0.42;
    vel.x -= (1 + soft) * n * hit.nx; vel.y -= (1 + soft) * n * hit.ny; vel.z -= (1 + soft) * n * hit.nz; vel.x *= 0.78; vel.y *= hit.ny > 0.6 ? 1 : 0.9; vel.z *= 0.78; left *= 0.6;
    if (hit.ny > 0.6 && Math.abs(n) < 0.6 && vel.x * vel.x + vel.z * vel.z < 0.5) { vel.x = vel.y = vel.z = 0; break; }
  }
  const under = w.waterLevel(pos.x, pos.z); if (pos.y < under) { const k = Math.exp(-4 * dt); vel.x *= k; vel.y *= k; vel.z *= k; } return power;
}
const pp = v3(), pv = v3();
/** Fills `out` with x, y, z of the arc a throw would make, one point every 3 steps, until the first bounce. Returns the number of points. For the aiming line and for bots. */
export function throwArc(w: World, p: Pawn, soft: boolean, out: Float32Array): number { throwFrom(w, p, soft, pp, pv); let n = 0; const most = Math.floor(out.length / 3); for (let i = 0; n < most; i++) { if (i % 3 === 0) { out[n * 3] = pp.x; out[n * 3 + 1] = pp.y; out[n * 3 + 2] = pp.z; n++; } if (fly(w, pp, pv, TICK) > 0) { if (n < most) { out[n * 3] = pp.x; out[n * 3 + 1] = pp.y; out[n * 3 + 2] = pp.z; n++; } break; } } return n; }

export function stepGrenades(m: Match, dt: number) {
  const l = m.grenades; let n = 0;
  for (let i = 0; i < l.length; i++) { const g = l[i]; g.prev.x = g.pos.x; g.prev.y = g.pos.y; g.prev.z = g.pos.z; if (fly(m.world, g.pos, g.vel, dt) > 1.2) m.emit({ k: 'bounce', x: g.pos.x, y: g.pos.y, z: g.pos.z }); if ((g.fuse -= dt) > 0) { l[n++] = g; continue; } if (g.kind === 'frag') blast(m, g.pos.x, g.pos.y, g.pos.z, FRAG.radius, FRAG.full, FRAG.dmg, g.owner, 'frag'); else { m.smokes.push({ x: g.pos.x, y: g.pos.y + 0.9, z: g.pos.z, r: 0.6, t: 0, life: SMOKE.life }); m.emit({ k: 'smoke', x: g.pos.x, y: g.pos.y, z: g.pos.z }); } }
  l.length = n; const s = m.smokes; n = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if ((c.t += dt) >= c.life) continue; const k = Math.min(1, c.t / SMOKE.grow), out = c.t > SMOKE.grow ? 1 + (c.t - SMOKE.grow) / SMOKE.life * 0.35 : 1; c.r = (0.6 + (SMOKE.r - 0.6) * (1 - (1 - k) ** 3)) * out; c.x += m.wind.x * SMOKE.drift * dt; c.z += m.wind.z * SMOKE.drift * dt; s[n++] = c; } s.length = n;
}
const PARTS = ['head', 'body', 'limb'] as const, away = (r: number, full: number, x: number) => x <= full ? 1 : x >= r ? 0 : 1 - (x - full) / (r - full);
/** An explosion. Walls protect: each of head, body and legs that it can see counts for a third. Also for vehicles that blow up. */
export function blast(m: Match, x: number, y: number, z: number, radius: number, full: number, dmg: number, by: number, how: 'frag' | 'explosion') {
  m.emit({ k: 'boom', by, x, y, z }); e.x = x; e.y = y + 0.25; e.z = z;
  for (const p of m.pawns) { if (p.state === 'dead' || p.state === 'plane') continue; const dx = p.pos.x - x, dy = p.pos.y + 0.8 - y, dz = p.pos.z - z, dist = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dist >= radius) continue; let seen = 0; for (const s of PARTS) if (m.world.clear(e, partPoint(p, s, q))) seen++; if (seen) hurt(m, p, dmg * away(radius, full, dist) * seen / 3, by, how, 'body', 'half'); }
  blastVehicles(m, x, y, z, radius, dmg, by);
}
/** How much smoke is between two points, 0 none to 1 cannot see through. */
export function smokeBetween(m: MatchState, a: Vec3, b: Vec3): number {
  if (!m.smokes.length) return 0; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, ux = dx / l, uy = dy / l, uz = dz / l; let sum = 0;
  for (const s of m.smokes) { const rx = a.x - s.x, ry = a.y - s.y, rz = a.z - s.z, B = rx * ux + ry * uy + rz * uz, D = B * B - (rx * rx + ry * ry + rz * rz - s.r * s.r); if (D <= 0) continue; const w = Math.sqrt(D), t = Math.min(l, w - B) - Math.max(0, -B - w); if (t > 0) sum += t / 3 * Math.min(1, s.t / 1.2, (s.life - s.t) / SMOKE.fade); if (sum >= 1) return 1; }
  return sum;
}
