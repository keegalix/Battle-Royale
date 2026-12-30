// Hands: aiming, firing, recoil, reloading, healing, changing weapons, and bullets in flight.
import { GRAVITY, TICK } from '../shared/constants.ts';
import { clamp, v3 } from '../shared/math.ts';
import { WEAPON_INFO, type HealId } from '../shared/items.ts';
import type { Bullet, Held, Pawn, RayHit } from '../shared/types.ts';
import { HEAL, ROLL } from './balance.ts';
import { aimDir, eyeOf, onFoot, weaponOf, type Body } from './body.ts';
import { hurt } from './damage.ts';
import { startThrow, stepThrow } from './grenades.ts';
import { swept, sweepPawns } from './hitbox.ts';
import type { Match } from './match.ts';
import { freeBody, melee, stepMelee } from './moves.ts';
import { AIR_SPREAD, climb, falloff, KICK_MAX, lean, SPRINT_OUT, STANCE_AIM, TACTICAL, tuned, type Tuned } from './weaponStats.ts';
import { bulletHitsVehicle, rayVehicles } from './vehicles.ts';

/** A bullet with what it needs to know when it lands. */
export interface SimBullet extends Bullet { gun: Tuned; gone: number; /** landed: taken away next step, so that it is drawn to the end */ done: boolean }
const d = v3(), e = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, SHOT = { sight: true, water: true };
const busyNone = (p: Pawn) => { if (p.busy.k !== 'none') p.busy = { k: 'none' }; };

export function startReload(m: Match, p: Pawn, quietly = false): boolean {
  const w = weaponOf(p); if (!w || !onFoot(p) || p.busy.k === 'reload' || p.busy.k === 'heal' || p.busy.k === 'draw' || p.busy.k === 'melee' || p.move.k === 'roll') return false; const t = tuned(w), have = p.inv.ammo[WEAPON_INFO[w.id].ammo]; if (w.mag >= t.capacity || have <= 0) return false;
  p.busy = { k: 'reload', t: 0, total: t.reload * (w.mag > 0 && !t.single ? TACTICAL : 1), id: w.id }; if (!quietly) m.at('reload', p); return true;
}
/** Takes something in hand. Whatever the hands were doing is dropped. */
export function hold(m: Match, p: Pawn, slot: Held) {
  const b = m.body[p.id]; if (slot === p.held && p.busy.k !== 'heal') return; if (slot >= 0 && slot < 3 && !p.inv.weapons[slot as 0]) return; if (slot === 3 && !p.inv.throws.frag || slot === 4 && !p.inv.throws.smoke) return;
  if (p.held >= 0 && p.held < 3) b.last = p.held as 0; b.pulled = false; if (slot === p.held) { busyNone(p); return; } p.held = slot; m.drawn(p);
}
/** Back to a weapon after the last grenade, or to nothing. */
export function holdBest(m: Match, p: Pawn) { const g = p.inv.weapons, b = m.body[p.id], k = g[b.last] ? b.last : g[0] ? 0 : g[1] ? 1 : g[2] ? 2 : -1; p.held = -1; if (k >= 0) { p.held = k; m.drawn(p); } }
export function startHeal(m: Match, p: Pawn, id: HealId) {
  const h = HEAL[id]; if (!onFoot(p) || !freeBody(p, m.body[p.id]) || !p.inv.heals[id] || p.busy.k === 'melee' || p.busy.k === 'heal' || p.busy.k === 'throw') return; if (!(h.health && p.health < h.upTo - 0.5) && !(h.boost && p.boost < 95)) return;
  p.busy = { k: 'heal', t: 0, total: h.time, id }; m.at('healStart', p);
}
export const cancelHands = (m: Match, p: Pawn) => { if (p.busy.k === 'heal' || p.busy.k === 'reload' || p.busy.k === 'throw') { m.body[p.id].pulled = false; busyNone(p); } };

export function stepHands(m: Match, p: Pawn, b: Body, dt: number) {
  const i = p.intent, w = weaponOf(p), t = w ? tuned(w) : null, free = onFoot(p) && freeBody(p, b), press = i.fire && !b.trigger, since = m.time - p.lastShot; b.trigger = i.fire;
  b.cool = Math.max(b.cool - dt, -dt); b.want = press ? p.move.k === 'roll' ? ROLL.remember : 0.16 : b.want - dt; if (b.sprinting) b.out = SPRINT_OUT; else if (b.out > 0) b.out -= dt;
  // the muzzle comes back down, the burst ends
  const gap = t ? Math.min(0.2, t.interval * 1.25) : 0; if (since > gap) { const k = Math.exp(-(t?.settle ?? 8) * dt); b.kickP *= k; b.kickY *= k; } if (since > (t ? t.interval * 2 + 0.06 : 0.2)) b.burst = 0; if (since > gap * 0.9) b.bloom *= Math.exp(-7 * dt);
  const f = Math.min(1, dt * 32); p.kickPitch += (b.kickP - p.kickPitch) * f; p.kickYaw += (b.kickY - p.kickYaw) * f; if (Math.abs(p.kickPitch) < 1e-6 && b.kickP < 1e-6) p.kickPitch = b.kickP = 0;
  if (!onFoot(p)) { busyNone(p); b.pulled = false; }
  // what the hands are busy with
  const y = p.busy;
  if (y.k === 'heal' && press) busyNone(p);
  else if (y.k === 'reload' && t?.single && press && w!.mag > 0) busyNone(p);
  else if (y.k === 'throw') stepThrow(m, p, b, dt);
  else if (y.k !== 'none' && b.vault < 0) {
    const was = y.t; y.t += dt; if (y.k === 'bolt' && was < 0.22 && y.t >= 0.22) m.at('bolt', p); if (y.k === 'melee') stepMelee(m, p, b);
    if (y.t >= y.total - 1e-9) {
      if (y.k === 'reload' && w && t) {
        const a = WEAPON_INFO[w.id].ammo, n = Math.min(t.single ? 1 : t.capacity - w.mag, p.inv.ammo[a]); w.mag += n; p.inv.ammo[a] -= n; busyNone(p); if (!(t.single && w.mag < t.capacity && startReload(m, p, true))) m.at('reloaded', p);
      } else if (y.k === 'heal') { const h = HEAL[y.id as HealId]; p.inv.heals[y.id as HealId]--; if (h.health && p.health < h.upTo) p.health = Math.min(h.upTo, p.health + h.health); p.boost = Math.min(100, p.boost + h.boost); busyNone(p); m.at('healed', p); }
      else busyNone(p);
    }
  }
  if (b.meleeWish > 0) { b.meleeWish -= dt; if (p.busy.k === 'none') melee(m, p, b); }
  // sights
  const k = p.busy.k, aim = i.aim && free && !!t && (k === 'none' || k === 'bolt'); p.ads = clamp(p.ads + (aim ? dt / t!.adsTime : -dt / ((t?.adsTime ?? 0.2) * 0.75)), 0, 1);
  if (!t || !w) { p.spread = 0.02; if ((p.held === 3 || p.held === 4) && free && press && k === 'none' && b.cool <= 0) startThrow(m, p, b); return; }
  spread(p, b, t);
  if (!free || b.out > 0 || p.busy.k !== 'none') return;
  if (w.mag <= 0) { if (press && !startReload(m, p)) { m.at('dry', p); b.want = 0; } else if (since > 0.3 && since < 1.5 && b.cool <= 0) startReload(m, p); return; }
  if (b.cool <= 1e-9 && (b.want > 0 || (i.fire && t.auto && w.mode === 'auto'))) shoot(m, p, b, t);
}
function spread(p: Pawn, b: Body, t: Tuned) {
  const a = p.ads * p.ads * (3 - 2 * p.ads), run = Math.min(1.5, Math.hypot(p.vel.x, p.vel.z) / 4.2), s = STANCE_AIM[p.stance].spread;
  p.spread = (t.hip + (t.ads - t.hip) * a) * s + t.move * run * (1 - 0.75 * a) + b.bloom * (1 - 0.55 * a) + (p.grounded ? 0 : AIR_SPREAD * (1 - 0.4 * a)) + t.cloud;
}
function shoot(m: Match, p: Pawn, b: Body, t: Tuned) {
  const w = weaponOf(p)!, r = m.rng.shots; w.mag--; b.want = 0; b.cool = Math.max(b.cool, -TICK) + t.interval; p.lastShot = m.time; eyeOf(p, e); aimDir(p, d); const cone = p.spread - t.cloud;
  m.emit({ k: 'shot', who: p.id, weapon: w.id, x: e.x, y: e.y, z: e.z, dx: d.x, dy: d.y, dz: d.z, quiet: t.quiet });
  // one point in the cone for the whole shot, then each pellet around it
  const yaw = p.yaw + p.kickYaw, rx = Math.cos(yaw), rz = -Math.sin(yaw), ux = -d.y * rz, uy = d.x * rz - d.z * rx, uz = d.y * rx, a = r.range(0, 6.2831853), q = Math.sqrt(r.next()) * cone, cx = Math.cos(a) * q, cy = Math.sin(a) * q;
  for (let i = 0; i < t.pellets; i++) {
    let sx = cx, sy = cy; if (t.cloud) { const c = r.range(0, 6.2831853), z = Math.sqrt(r.next()) * t.cloud; sx += Math.cos(c) * z; sy += Math.sin(c) * z; }
    let x = d.x + rx * sx + ux * sy, y = d.y + uy * sy, z = d.z + rz * sx + uz * sy; const l = t.speed / Math.sqrt(x * x + y * y + z * z); x *= l; y *= l; z *= l;
    const o = m.freeBullets.pop() ?? {} as SimBullet; o.x = o.px = e.x; o.y = o.py = e.y; o.z = o.pz = e.z; o.vx = x; o.vy = y; o.vz = z; o.owner = p.id; o.weapon = w.id; o.t = 0; o.gun = t; o.gone = 0; o.done = false; m.bullets.push(o);
  }
  const s = STANCE_AIM[p.stance].recoil; b.kickP = Math.min(KICK_MAX, b.kickP + t.up * climb(b.burst) * s * r.range(0.9, 1.1)); b.kickY = clamp(b.kickY + t.side * s * (lean(b.burst, w.id) + r.gauss() * 0.4), -KICK_MAX, KICK_MAX); b.bloom = Math.min(t.bloomMax, b.bloom + t.bloom); b.burst++;
  if (t.action !== 'none' && w.mag > 0) p.busy = { k: 'bolt', t: 0, total: t.interval - 0.06, id: w.id };
}

export function stepBullets(m: Match, dt: number) {
  const l = m.bullets; let n = 0;
  for (let i = 0; i < l.length; i++) {
    const b = l[i]; if (b.done || b.t > 2.5) { m.freeBullets.push(b); continue; } l[n++] = b; b.px = b.x; b.py = b.y; b.pz = b.z; b.t += dt; b.vy -= GRAVITY * dt;
    const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), len = v * dt; e.x = b.x; e.y = b.y; e.z = b.z; d.x = b.vx / v; d.y = b.vy / v; d.z = b.vz / v;
    let t = len; const wall = m.world.raycast(e, d, len, hit, SHOT); if (wall) t = hit.t;
    const who = sweepPawns(m, e.x, e.y, e.z, d.x, d.y, d.z, t, b.owner) ? swept.who : -1, tp = swept.t, part = swept.part, tv = rayVehicles(m, e.x, e.y, e.z, d.x, d.y, d.z, who >= 0 ? tp : t, b.owner);
    if (tv < Infinity) { t = tv; b.done = true; bulletHitsVehicle(m, b.gun.dmg * falloff(b.gun, b.gone + t), b.owner, b.weapon, e.x + d.x * t, e.y + d.y * t, e.z + d.z * t); m.emit({ k: 'impact', x: e.x + d.x * t, y: e.y + d.y * t, z: e.z + d.z * t, nx: -d.x, ny: -d.y, nz: -d.z, surface: 'metal' }); }
    else if (who >= 0) {
      t = tp; b.done = true; e.x += d.x * t; e.y += d.y * t; e.z += d.z * t; const g = b.gun;
      hurt(m, m.pawns[who], g.dmg * falloff(g, b.gone + t) * (part === 'head' ? g.head : part === 'limb' ? g.limb : 1), b.owner, b.weapon, part, 'full', e, b.weapon === 'condor' && part === 'head');
    } else if (wall) { b.done = true; m.emit({ k: 'impact', x: hit.x, y: hit.y, z: hit.z, nx: hit.nx, ny: hit.ny, nz: hit.nz, surface: hit.surface }); }
    b.x += d.x * t; b.y += d.y * t; b.z += d.z * t; b.gone += t; if (!b.done && (b.y < -60 || b.x * b.x + b.z * b.z > 1700 * 1700)) b.done = true;
  }
  l.length = n;
}
/** How far below the aim a bullet is after so many metres, and how long it takes: for bots leading a target. */
export function flight(speed: number, distance: number, out: { time: number; drop: number }) { out.time = distance / speed; out.drop = 0.5 * GRAVITY * out.time * out.time; return out; }
