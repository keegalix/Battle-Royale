// Driving: whether a car is worth it, the walk to it, the way along the roads, trouble on the way, and getting out. Everything goes through Pawn.intent, with the same wheel and pedals as the player.
import { GRAVITY } from '../shared/constants.ts';
import { clamp, setV, v3, wrapAngle, type Vec3 } from '../shared/math.ts';
import type { Vehicle } from '../shared/types.ts';
import { SOLID, yawOf } from '../sim/vehicleBody.ts';
import { CAR, WRECK, type CarKind } from '../sim/vehicleData.ts';
import { runTime, timeAt } from './circle.ts';
import { DRIVE, ROAD } from './difficulty.ts';
import type { Mind } from './mind.ts';
import type { Order } from './office.ts';
import { nearestRoad, quickest } from './roads.ts';
const MOST = 700, out = v3(), way: number[] = [], rx: number[] = [], rz: number[] = [], rv: number[] = [];
const upright = (v: Vehicle) => 1 - 2 * (v.q[0] * v.q[0] + v.q[2] * v.q[2]) > 0.75;
/** In flames, about to blow up; a car can be nearly done for and not burn. */
export const onFire = (v: Vehicle) => ((v as Vehicle & { fuse?: number }).fuse ?? -1) >= 0;
/** Without a weapon the next house matters more than a car. */
const some = (g: unknown) => !!g;
export class Ride {
  phase: 'none' | 'walk' | 'drive' | 'out' = 'none'; car = -1; /** got out behind it, or away from it: runs there until then */ runTill = 0; runTo: Vec3 = v3(); private askAt = 0; private no: number[] = []; private noTill = 0; private till = 0; private goal: Vec3 = v3(); private door: Vec3 = v3();
  /** an Asker, for the way from the parking place to the road */ from: Vec3 = v3(); to: Vec3 = v3(); mode = 'car' as const; private order: Order | null = null; private lead: Vec3[] | null = null; private asked = false; private road: number[] = [];
  // the line to follow: points about 4 m apart, the speed at each, and how far along
  private px: Float32Array | null = null; private pz!: Float32Array; private pv!: Float32Array; private n = 0; private k = 0; private side = 0; private sideTo = 0; private slowTo = 99; private lookAt = 0;
  private slow = 0; private backTill = 0; private backs = 0; private far = 0; private farAt = 0; private prey = -1; private preyTill = 0; private fresh: Uint8Array | null = null; private hp = 100; private shotAt = -99; private longer = false; private began = 0; private glanceAt = 0; private glance = 0;
  private free(o: Mind) { if (this.car >= 0 && o.office.cars.get(this.car) === o.me.id) o.office.cars.delete(this.car); if (this.order) { this.order.off = true; this.order = null; } this.car = -1; this.phase = 'none'; }
  /** Forgets about driving; what was tried in vain is left alone for a while. */
  private drop(o: Mind, bad: boolean, wait: number) { if (bad && this.car >= 0) { this.no.push(this.car); this.noTill = o.now + 120; } if (this.phase === 'walk') o.legs.stop(); this.free(o); this.askAt = o.now + wait; }

  /** On foot, with somewhere far to go. True while it has the body, on the way to a car. */
  step(o: Mind, goal: Vec3 | null): boolean {
    const { me, m, now, legs, office } = o, p = me.pos; if (this.phase === 'drive' || this.phase === 'out') this.drop(o, false, 4);
    if (this.phase === 'walk') {
      const v = m.vehicles[this.car]; if (!goal || now > this.till || v.driver >= 0 || v.health < DRIVE.sound || !upright(v) || now - o.hurtAt < 3 || legs.failed) { this.drop(o, legs.failed || now > this.till, 5); return false; }
      // somewhere else by now: does the car still help?
      if (Math.hypot(goal.x - this.goal.x, goal.z - this.goal.z) > 40) { setV(this.goal, goal.x, goal.y, goal.z); const s = nearestRoad(office.net, v.pos.x, v.pos.z, 55), t = s < 0 ? Infinity : quickest(office.net, s, goal, way, () => false); if (t > runTime(Math.hypot(goal.x - p.x, goal.z - p.z)) || way.length < 6) { this.drop(o, false, 5); return false; } this.road.length = 0; for (const i of way) this.road.push(i); }
      const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); o.mood = 'to car'; if (me.stance !== 'stand') o.act({ k: 'stance', to: 'stand' }); if (d < 3.1 && Math.abs(v.pos.y - p.y) < 2) { o.gait = 'still'; office.wheels(m); if (office.driving >= DRIVE.most) { this.drop(o, false, 6); return false; } if (me.busy.k === 'none' || me.busy.k === 'reload') o.act({ k: 'enter', id: this.car }); return true; }
      legs.go(this.door.x, this.door.y, this.door.z, 0.5); if (legs.done) { this.drop(o, true, 5); return false; } legs.step(true); return true;
    }
    if (!goal || now < this.askAt) return false; this.askAt = now + 2 + o.r.next(); const d = Math.hypot(goal.x - p.x, goal.z - p.z); if (d < DRIVE.worth || !me.inv.weapons.some(some) || me.health < 35 || now - o.hurtAt < 8 || now - o.alarm < 3) return false; for (const c of o.contacts) if (now - c.seen < 6 && m.pawns[c.id].state !== 'dead' && Math.hypot(c.x - p.x, c.z - p.z) < DRIVE.danger) return false;
    if (now > this.noTill) this.no.length = 0; if (office.wheels(m) >= DRIVE.claims || office.driving >= DRIVE.most) return false; let best = -1, near: number = DRIVE.reach;
    for (const v of m.vehicles) { if (v.kind === 'boat' || v.driver >= 0 || v.health < DRIVE.sound || !upright(v) || office.cars.has(v.id) || this.no.includes(v.id) || Math.abs(v.pos.y - p.y) > 7) continue; const q = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (q < near && (q < 22 || office.ray() && m.world.clear(o.eye, setV(o.a, v.pos.x, v.pos.y + 1.9, v.pos.z)))) { near = q; best = v.id; } }
    if (best < 0) return false; if (!o.r.chance(o.s.drive * (this.rides ? 0.5 : 1))) { this.askAt = now + DRIVE.again; return false; }
    const v = m.vehicles[best], net = office.net, s = nearestRoad(net, v.pos.x, v.pos.z, 55); if (s < 0) { this.no.push(best); return false; } const t = quickest(net, s, goal, way, () => false) + runTime(near) + DRIVE.fuss; if (t > runTime(d) - DRIVE.gain || way.length < 6) { this.askAt = now + 9; return false; }
    // not through the storm for long
    const e = way[way.length - 1]; if (timeAt(m, net.x[e], net.z[e]) < t && m.zone.stage > 1) return false;
    this.road.length = 0; for (const i of way) this.road.push(i); this.car = best; this.phase = 'walk'; this.till = now + 8 + runTime(near) * 1.6; setV(this.goal, goal.x, goal.y, goal.z); office.cars.set(best, me.id); const S = SOLID[v.kind].S, a = yawOf(v.q), c = Math.cos(a), n = Math.sin(a); legs.stop();
    for (const f of [1, -1]) { const x = v.pos.x + (S.door.x * c + S.door.z * n) * f, z = v.pos.z + (-S.door.x * n + S.door.z * c) * f; setV(this.door, x, m.world.floor(x, v.pos.y, z, 0.8), z); if (!m.world.pushOut(x, this.door.y + 1, z, 0.25, 0.4, 0.25, 0, out)) break; } return true;
  }
  got(path: Vec3[] | null) { this.order = null; this.lead = path ?? []; }

  /** At the wheel. */
  drive(o: Mind) {
    const { me, m, now, office } = o, i = me.intent, v = m.vehicles[me.vehicle]; i.fire = i.aim = i.sprint = false; i.mx = i.mz = 0; o.mood = 'drive'; o.gait = 'still';
    if (this.phase !== 'drive' && this.phase !== 'out') { this.phase = 'drive'; this.rides++; this.car = me.vehicle; office.cars.set(this.car, me.id); this.asked = false; this.lead = null; this.n = 0; this.began = now; this.hp = v.health; this.prey = -1; this.longer = this.tail = this.turning = false; this.tailAt = this.turnAt = this.backTill = 0; this.shotAt = -99; if (!this.fresh) this.fresh = new Uint8Array(m.pawns.length); this.fresh.fill(1); }
    if (v.health < this.hp - 0.5 && now - o.shotsAt < 2 || now - o.hurtAt < 0.2) this.shotAt = now; this.hp = v.health;
    if (this.phase === 'out') { this.leave(o, v); return; }
    // on fire, or badly hurt under fire: out
    const burning = v.health <= WRECK.burn; if (burning || !upright(v) && now > this.began + 1 || now - this.shotAt < 1.5 && (v.health < DRIVE.wreck || me.health < o.s.hurt * 0.8 + 8)) { this.phase = 'out'; this.leave(o, v); return; }
    if (!this.n && !this.plan(o, v)) { i.jumpHeld = true; if (now > this.began + 5) this.phase = 'out'; return; }
    this.follow(o, v);
  }
  private plan(o: Mind, v: Vehicle): boolean {
    const net = o.office.net, r = this.road; if (!r.length) { this.phase = 'out'; return false; }
    if (!this.asked) { this.asked = true; setV(this.from, v.pos.x, v.pos.y, v.pos.z); const j = Math.min(2, r.length - 1), q = r[j]; this.lane(o, j, 0); setV(this.to, rx[0], net.y[q], rz[0]); this.order = o.office.ask(this); return false; } if (!this.lead) return false;
    rx.length = rz.length = rv.length = 0; const add = (x: number, z: number, s: number) => { const n = rx.length; if (n && Math.hypot(rx[n - 1] - x, rz[n - 1] - z) < 1) return; rx.push(x); rz.push(z); rv.push(s); }; add(v.pos.x, v.pos.z, ROAD.rough); let first = 2;
    if (this.lead.length > 1) for (let i = 1; i < this.lead.length; i++) { const a = this.lead[i - 1], b = this.lead[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(L / 7)); for (let k = 1; k <= n; k++) add(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, ROAD.rough); } else { first = 0; if (!o.m.world.clear(setV(o.a, v.pos.x, v.pos.y + 1, v.pos.z), setV(o.b, net.x[r[0]], net.y[r[0]] + 1, net.z[r[0]]))) { this.phase = 'out'; return false; } }
    this.line(o, first, add); return this.n > 2;
  }
  /** The right-hand lane at point j of the way, into rx, rz at n. */
  private lane(o: Mind, j: number, n: number) { const net = o.office.net, r = this.road, q = r[j], a = r[Math.max(0, j - 1)], b = r[Math.min(r.length - 1, j + 1)], dx = net.x[b] - net.x[a], dz = net.z[b] - net.z[a], l = Math.hypot(dx, dz) || 1, on = dx * net.tx[q] + dz * net.tz[q] >= 0, f = net.free[q], right = on ? 1 : 4, left = on ? 4 : 1, k = f & right ? 1 : f & 2 ? 0 : f & left ? -1 : 0; rx[n] = net.x[q] - dz / l * net.lane[q] * k; rz[n] = net.z[q] + dx / l * net.lane[q] * k; }
  /** Lays the line along the lanes from point `first` of the way, rounds the corners and works out the speeds. */
  private line(o: Mind, first: number, add: (x: number, z: number, s: number) => void) {
    const net = o.office.net, r = this.road, w = o.m.world; for (let j = first; j < r.length; j++) { const q = r[j], n = rx.length; this.lane(o, j, n); const x = rx[n], z = rz[n]; rx.length = rz.length = n; if (j < r.length - 1) { add(x, z, net.pace[q]); continue; }
      // the last bit: off the road if there is room
      const a = r[Math.max(0, j - 1)], dx = net.x[q] - net.x[a], dz = net.z[q] - net.z[a], l = Math.hypot(dx, dz) || 1, yaw = Math.atan2(-dx, -dz); let X = x, Z = z; for (const s of [1, -1]) { const off = (net.half[q] + 1.7) * s, u = net.x[q] - dz / l * off, t = net.z[q] + dx / l * off, y = w.floor(u, net.y[q], t, 0.6); if (Math.abs(y - net.y[q]) > 0.5 || w.waterLevel(u, t) > y - 0.2 || w.pushOut(u, y + 1, t, 1.1, 0.45, 2.6, yaw, out) || w.pushOut((u + x) / 2, y + 1, (t + z) / 2, 1.1, 0.45, 2.6, yaw, out)) continue; X = u; Z = t; break; } add(X, Z, ROAD.rough); }
    // where roads meet the points lie close together and to and fro: only those that lead on
    for (let i = 1; i + 1 < rx.length;) { const ax = rx[i] - rx[i - 1], az = rz[i] - rz[i - 1], bx = rx[i + 1] - rx[i], bz = rz[i + 1] - rz[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), cos = (ax * bx + az * bz) / (la * lb || 1); if (la < 4.2 && i > 1 || Math.min(la, lb) < 7 && cos < -0.1 && i > 1) { rx.splice(i, 1); rz.splice(i, 1); rv.splice(i, 1); if (i > 1) i--; } else i++; }
    if (!this.px) { this.px = new Float32Array(MOST); this.pz = new Float32Array(MOST); this.pv = new Float32Array(MOST); } const X = this.px, Z = this.pz, V = this.pv, L = rx.length; let n = 0; X[n] = rx[0]; Z[n] = rz[0]; V[n++] = rv[0];
    for (let i = 0; i + 1 < L && n < MOST - 3; i++) for (const t of [0.25, 0.75]) { X[n] = rx[i] + (rx[i + 1] - rx[i]) * t; Z[n] = rz[i] + (rz[i + 1] - rz[i]) * t; V[n++] = Math.min(rv[i], rv[i + 1]); } X[n] = rx[L - 1]; Z[n] = rz[L - 1]; V[n++] = 0; this.n = n;
    // wrecks and barriers beside the road: the line gives way to them
    for (let i = 1; i < n - 1; i++) { const dx = X[i + 1] - X[i - 1], dz = Z[i + 1] - Z[i - 1], yaw = Math.atan2(-dx, -dz), swing = i > 2 && i < n - 3 ? Math.min(DRIVE.swing, Math.abs(wrapAngle(Math.atan2(X[i] - X[i - 3], Z[i] - Z[i - 3]) - Math.atan2(X[i + 3] - X[i], Z[i + 3] - Z[i]))) * 0.7) : 0, mid = r[Math.min(r.length - 1, Math.max(0, first + Math.floor((i - n + (r.length - first) * 2) / 2)))]; for (let k = 0; k < 4; k++) { const y = w.floor(X[i], Math.max(net.y[mid], w.ground(X[i], Z[i])) + 0.2, Z[i], 0.6); if (!w.pushOut(X[i], y + 0.8, Z[i], 1.45 + swing, 0.42, 2.3, yaw, out)) break; X[i] += out.x * 1.1; Z[i] += out.z * 1.1; } }
    const quick = o.s.wheel; for (let i = 2; i + 2 < n; i++) { const ax = X[i] - X[i - 2], az = Z[i] - Z[i - 2], bx = X[i + 2] - X[i], bz = Z[i + 2] - Z[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), c = Math.abs(ax * bz - az * bx) / (la * lb * Math.max(1, (la + lb) / 2)); V[i] = Math.max(3.2, Math.min(V[i] * quick, Math.sqrt(ROAD.bend * quick / Math.max(c, 1e-4)) * (c > 0.06 ? ROAD.tight : 1))); }
    for (let i = n - 2; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[i + 1] ** 2 + 2 * ROAD.brake * Math.hypot(X[i + 1] - X[i], Z[i + 1] - Z[i]))); this.k = 0; this.side = this.sideTo = 0; this.slowTo = 99; this.slow = 0; this.backs = 0; this.far = 0; this.farAt = o.now;
  }
  private follow(o: Mind, v: Vehicle) {
    const { me, m, now, dt } = o, i = me.intent, X = this.px!, Z = this.pz, V = this.pv, n = this.n, x = v.pos.x, z = v.pos.z, yaw = yawOf(v.q), sp = v.speed, C = CAR[v.kind as CarKind], hot = now - this.shotAt < 5;
    for (let g = 0; g < 6 && this.k < n - 1; g++) { const a = this.k, dx = X[a + 1] - X[a], dz = Z[a + 1] - Z[a]; if ((x - X[a + 1]) * dx + (z - Z[a + 1]) * dz > 0 || Math.hypot(x - X[a + 1], z - Z[a + 1]) < 2.2) this.k++; else break; }
    { let top = Math.hypot(X[this.k] - x, Z[this.k] - z), run = 0; for (let j = this.k + 1; j < n && run < 26; j++) { run += Math.hypot(X[j] - X[j - 1], Z[j] - Z[j - 1]); const f = Math.hypot(X[j] - x, Z[j] - z); if (f < top - 0.5) { top = f; this.k = j; } } }
    if (this.k > this.far + 1) { this.far = this.k; this.farAt = now; this.backs = 0; }
    if (now > this.lookAt) { this.lookAt = now + 0.1; this.ahead(o, v); } this.side += clamp(this.sideTo - this.side, -3.5 * dt, 3.5 * dt);
    // there
    const rest = Math.hypot(X[n - 1] - x, Z[n - 1] - z); if (this.k >= n - 2 && rest < 4.5 || this.k >= n - 1) { if (hot && !this.longer && v.health > 45 && me.health > 45 && this.onward(o, v)) return; this.phase = 'out'; this.leave(o, v); return; }
    // getting nowhere
    if (now - this.farAt > DRIVE.giveUp + (this.k < 6 ? 5 : 0) && this.prey < 0) { this.no.push(this.car); this.noTill = now + 180; this.phase = 'out'; this.leave(o, v); return; }
    const reach = clamp(2.6 + Math.abs(sp) * 0.4, 3.4, 14); let a = this.k, d = Math.hypot(X[a] - x, Z[a] - z); while (a < n - 1 && d < reach) { a++; d = Math.hypot(X[a] - x, Z[a] - z); } if (Math.abs(sp) < 7) while (a < n - 1 && d < 13 && this.tight(X[a] - x, Z[a] - z, yaw)) { a++; d = Math.hypot(X[a] - x, Z[a] - z); } const b = Math.max(0, a - 1), ex = X[a] - X[b], ez = Z[a] - Z[b], l = Math.hypot(ex, ez) || 1; let tx = X[a] - ez / l * this.side, tz = Z[a] + ex / l * this.side, want = Math.min(V[this.k] * (hot ? 1.2 : 1), this.slowTo);
    if (this.prey >= 0) { const c = o.contacts[this.prey], q = m.pawns[this.prey], e = Math.hypot(c.x - x, c.z - z); if (now > this.preyTill || !c.visible || q.state !== 'ground' || e < 1.5 || (c.x - x) * -Math.sin(yaw) + (c.z - z) * -Math.cos(yaw) < 0) { this.prey = -1; this.farAt = now; let top = 1e9; for (let k = this.k; k < Math.min(n, this.k + 16); k++) { const f = Math.hypot(X[k] - x, Z[k] - z); if (f < top) { top = f; this.k = k; } } } else { const t = e / Math.max(8, sp); tx = c.x + c.vx * t; tz = c.z + c.vz * t; want = 22; } }
    const e = wrapAngle(Math.atan2(-(tx - x), -(tz - z)) - yaw), S = SOLID[v.kind].S, base = S.wheels[2].z - S.wheels[0].z, D = Math.max(2.5, Math.hypot(tx - x, tz - z));
    // the way out lies behind, as in most parking places: backwards along the line, then round
    if (!this.tail && Math.abs(e) > 1.9 && Math.abs(sp) < 2 && this.prey < 0 && now > this.tailAt && this.space(o, v, -1) > 2) { this.tail = true; this.tx = x; this.tz = z; this.tailAt = now; this.backTill = 0; }
    if (this.tail) { const gone = Math.hypot(x - this.tx, z - this.tz), back = wrapAngle(e + Math.PI); if (now > this.turnAt) { this.turnAt = now + 0.12; if (gone > 7.5 || Math.abs(e) < 1.5 || this.space(o, v, -1) < 0.8 || now > this.tailAt + 5) { this.tail = false; this.tailAt = now + 5; this.turnAt = 0; } } i.mz = sp < -3 ? 0 : -1; i.mx = clamp(back * 2.2, -1, 1); this.eyes(o, v); return; }
    if (now < this.backTill) { i.mz = sp < -3.4 ? 0 : -1; i.mx = clamp(e * 3, -1, 1); if (sp < 0.3 && now > this.turnAt) { this.turnAt = now + 0.12; if (this.space(o, v, -1) < 0.9) this.backTill = 0; } if (this.turning && Math.abs(e) < 0.5) this.backTill = 0; if (now >= this.backTill) this.turning = false; this.eyes(o, v); return; }
    const lim = Math.min(C.steer, Math.atan(base * C.grip * GRAVITY / Math.max(sp * sp, 1)) + C.peak), turn = Math.abs(e) > 1.4 ? Math.sign(e) * C.steer : Math.atan(2 * base * Math.sin(e) / D); i.mx = clamp(-turn / lim, -1, 1); if (Math.abs(e) > 0.6) want = Math.min(want, Math.abs(e) > 1.2 ? 3.4 : 6);
    // the way lies behind or hard to the side, and there is no room for the turn: back first
    if (Math.abs(e) > 0.95 && Math.abs(sp) < 4 && now > this.turnAt) { this.turnAt = now + 0.5; if (this.space(o, v, 1) < (Math.abs(e) > 1.9 ? 8 : 4) && this.space(o, v, -1) > 2.2) { this.backTill = now + 2.6; this.turning = true; } }
    if (sp < -0.4) i.mx = clamp(e * 3, -1, 1);   // still rolling back
    i.mz = clamp((want - sp) * 0.6, -1, 1); i.jumpHeld = false; if (i.mz < 0 && sp < 1) { i.mz = 0; i.jumpHeld = true; }
    // stuck: back a little, with the wheel the other way
    this.slow = Math.abs(sp) < 0.7 && want > 1 ? this.slow + dt : Math.max(0, this.slow - dt * 2); if (this.slow > 0.9) { this.slow = 0; this.backs++; this.backTill = now + 1.1 + 0.35 * Math.min(3, this.backs); this.turning = false; this.sideTo = this.way(o, v) * (1.3 + 0.4 * this.backs); this.lookAt = this.backTill + 2.6; }
    this.eyes(o, v);
  }
  /** Inside the turning circle: driving at it would only go round it. */
  private tight(dx: number, dz: number, yaw: number): boolean { const s = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)); return dx * dx + dz * dz < 2 * DRIVE.circle * s; }
  private rides = 0;
  private turnAt = 0; private turning = false; private tail = false; private tailAt = 0; private tx = 0; private tz = 0;
  /** Metres free straight ahead (1) or behind (-1), up to 8. */
  private space(o: Mind, v: Vehicle, way: 1 | -1): number {
    const a = yawOf(v.q), fx = -Math.sin(a) * way, fz = -Math.cos(a) * way, w = o.m.world, S = SOLID[v.kind].S; let top = 8; for (const q of o.m.vehicles) { if (q === v) continue; const dx = q.pos.x - v.pos.x, dz = q.pos.z - v.pos.z, on = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx); if (on > 0 && on < 13 && off < 2.3 && Math.abs(q.pos.y - v.pos.y) < 2) top = Math.min(top, Math.max(0, on - S.hz - SOLID[q.kind].S.hz)); }
    let y = v.pos.y; for (let d = 0.9; d <= top; d += 1.1) { const x = v.pos.x + fx * d, z = v.pos.z + fz * d, g = w.floor(x, y, z, 0.7); if (Math.abs(g - y) > 0.8 || w.waterLevel(x, z) > g + 0.2 || w.pushOut(x, g + 0.85, z, S.hx, 0.4, S.hz, a, out)) return d - 0.9; y = g; } return top;
  }
  /** Which side to pass what stands right in front: 1 right, -1 left. */
  private way(o: Mind, v: Vehicle): number { const a = yawOf(v.q), S = SOLID[v.kind].S, x = v.pos.x - Math.sin(a) * 0.8, z = v.pos.z - Math.cos(a) * 0.8; if (this.backs < 3 && o.m.world.pushOut(x, v.pos.y + 0.8, z, S.hx, 0.42, S.hz, a, out)) { const side = out.x * Math.cos(a) - out.z * Math.sin(a); if (Math.abs(side) > 0.02) return Math.sign(side); } return this.backs & 1 ? 1 : -1; }
  /** What is on the way: other vehicles, people. Shifts the line to the side, or slows down. */
  private ahead(o: Mind, v: Vehicle) {
    const { m, me, now } = o, X = this.px!, Z = this.pz, x = v.pos.x, z = v.pos.z, sp = Math.max(0, v.speed), see = 8 + sp * 1.7; this.slowTo = 99; let shift = 0;
    const last = Math.min(this.n - 1, this.k + Math.ceil(see / 3) + 2); let on = 0, lat = 0, at = 0;
    const where = (px: number, pz: number) => { let top = 1e9, run = 0; for (let k = Math.max(1, this.k); k <= last; k++) { const dx = X[k] - X[k - 1], dz = Z[k] - Z[k - 1], l = Math.hypot(dx, dz) || 1, u = clamp(((px - X[k - 1]) * dx + (pz - Z[k - 1]) * dz) / l, 0, l), ex = px - X[k - 1] - dx / l * u, ez = pz - Z[k - 1] - dz / l * u, d = ex * ex + ez * ez; if (d < top) { top = d; on = run + u; lat = (px - X[k - 1]) * -dz / l + (pz - Z[k - 1]) * dx / l; at = k; } run += l; } return top; };
    for (const q of m.vehicles) {
      if (q === v || Math.abs(q.pos.x - x) > see + 6 || Math.abs(q.pos.z - z) > see + 6 || Math.abs(q.pos.y - v.pos.y) > 3) continue; if (where(q.pos.x, q.pos.z) > 40 || on < 1 && (q.pos.x - x) * -Math.sin(yawOf(v.q)) + (q.pos.z - z) * -Math.cos(yawOf(v.q)) < 0) continue; const k = at, dx = X[k] - X[k - 1], dz = Z[k] - Z[k - 1], l = Math.hypot(dx, dz) || 1, t = yawOf(q.q), S = SOLID[q.kind].S, fx = Math.abs((-Math.sin(t) * dx - Math.cos(t) * dz) / l), wide = S.hx * fx + S.hz * Math.sqrt(1 - fx * fx) + 1.35, along = (q.vel.x * dx + q.vel.z * dz) / l; if (Math.abs(lat - this.sideTo) > wide && Math.abs(lat) > wide) continue;
      if (along > 3) { this.slowTo = Math.min(this.slowTo, along + Math.max(0, on - 9) * 0.5); continue; } if (along < -3) { shift = Math.max(shift, 0.9); this.slowTo = Math.min(this.slowTo, 10); continue; }
      let best = 99; for (const s of [lat - wide - 0.15, lat + wide + 0.15]) { const cx = X[k] - dz / l * s, cz = Z[k] + dx / l * s, y = m.world.floor(cx, v.pos.y + clamp(on * 0.12, 0, 3), cz, 0.8); if (Math.abs(s) < Math.abs(best) && Math.abs(s) < 7 && Math.abs(y - q.pos.y) < 1.1 && m.world.waterLevel(cx, cz) < y && !m.world.pushOut(cx, y + 1.05, cz, 1, 0.4, 2.4, Math.atan2(-dx, -dz), out)) best = s; }
      if (best < 99) { shift = best; this.slowTo = Math.min(this.slowTo, on > 15 ? 12 : 7.5); } else { this.slowTo = Math.min(this.slowTo, on > 12 ? 7 : 3); }
    }
    for (const c of o.contacts) {
      if (!c.visible || c.id === me.id) continue; const q = m.pawns[c.id]; if (q.state !== 'ground' && q.state !== 'swim') continue; const dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > 50) continue; const off = Math.abs(wrapAngle(Math.atan2(-dx, -dz) - yawOf(v.q)));
      if (this.fresh![c.id] && this.prey < 0 && d > 9 && d < 42 && off < 0.42 && sp > 6) { this.fresh![c.id] = 0; if (me.health > 50 && v.health > 55 && o.r.chance(o.s.ram * (0.4 + o.n.bold * 1.2)) && where(c.x, c.z) < 60 && Math.abs(c.y - v.pos.y) < 2.5 && m.world.clear(setV(o.a, x, v.pos.y + 0.7, z), setV(o.b, c.x, c.y + 0.7, c.z))) { this.prey = c.id; this.preyTill = now + 3.2; return; } }
      if (this.prey === c.id || off > 1 || d > see || where(c.x + c.vx * 0.5, c.z + c.vz * 0.5) > 9) continue; if (Math.abs(lat - this.side) < 1.9) { if (!shift) shift = lat > 0 ? lat - 2.4 : lat + 2.4; this.slowTo = Math.min(this.slowTo, now - this.shotAt < 5 ? 14 : 7); }
    }
    this.sideTo = clamp(shift, -7, 7);
  }
  /** Eyes on the road, with a look round now and then. */
  private eyes(o: Mind, v: Vehicle) { const p = o.me.pos, n = this.n, k = Math.min(n - 1, this.k + 3 + Math.round(Math.abs(v.speed) * 0.35)); const X = this.px!; o.face(X[k], v.pos.y + 1.1, this.pz[k]); if (Math.hypot(X[k] - p.x, this.pz[k] - p.z) < 2) o.yaw = yawOf(v.q); o.pitch = clamp(o.pitch, -0.15, 0.2); if (o.now > this.glanceAt) { this.glanceAt = o.now + o.r.range(2, 5); this.glance = o.r.range(0.5, 1.1) * (o.r.chance(0.5) ? 1 : -1); } if (this.glanceAt - o.now < 0.55) o.yaw += this.glance; if (o.now - this.shotAt < 1.2 && o.now < o.lookUntil) o.wary(o.lookX, o.lookY, o.lookZ); }
  /** Shot at just where they meant to get out: on to a house further away from it. */
  private onward(o: Mind, v: Vehicle): boolean {
    this.longer = true; const c = o.foe ?? o.contacts.reduce((a, b) => b.hit > a.hit ? b : a), x = v.pos.x, z = v.pos.z, dx = x - c.x, dz = z - c.z, l = Math.hypot(dx, dz) || 1; let best: Vec3 | null = null, top = 0; for (const a of o.office.lore.areas) { if (a.building < 0) continue; const ax = a.x - x, az = a.z - z, d = Math.hypot(ax, az); if (d < 45 || d > 190 || timeAt(o.m, a.x, a.z) < 60) continue; const q = ((ax * dx + az * dz) / l / d + 1.2) / (60 + d); if (q > top) { top = q; best = a.doors[0] ?? null; } } if (!best) return false;
    const net = o.office.net, s = nearestRoad(net, x, z, 14); if (s < 0 || quickest(net, s, best, way, () => false) === Infinity || way.length < 5) return false; this.road.length = 0; for (const i of way) this.road.push(i); rx.length = rz.length = rv.length = 0; rx.push(x); rz.push(z); rv.push(ROAD.rough); this.line(o, 1, (X, Z, S) => { rx.push(X); rz.push(Z); rv.push(S); }); return this.n > 2;
  }
  /** Stops and gets out, on fire as soon as the legs can take it. */
  private leave(o: Mind, v: Vehicle) {
    const { me, now, m } = o, i = me.intent, sp = Math.hypot(v.vel.x, v.vel.z), hot = now - this.shotAt < 4 || v.health <= WRECK.burn; o.mood = 'get out'; i.mx = 0; if (sp > 1.2) { i.mz = v.speed > 0.5 ? -1 : 0; i.jumpHeld = v.speed <= 0.5 || hot && sp < 9; } else { i.mz = 0; i.jumpHeld = true; } if (sp > (hot ? DRIVE.jump : 1.2)) return; o.act({ k: 'leave' });
    // away from the fire, or behind the car from whoever shoots
    if (v.health <= WRECK.burn) { const a = o.r.range(0, 6.283), q = m.world.nearestWalkable(v.pos.x + Math.cos(a) * 17, v.pos.z + Math.sin(a) * 17); if (q) { setV(this.runTo, q.x, q.y, q.z); this.runTill = now + 4.5; } }
    else if (hot) { let c = null as (typeof o.contacts)[number] | null; for (const e of o.contacts) if (now - e.hit < 6 && (!c || e.hit > c.hit)) c = e; const x = c ? c.x : o.shotX, z = c ? c.z : o.shotZ; if (c || now - o.shotsAt < 5) { behind(v, x, z, this.runTo); this.runTo.y = m.world.floor(this.runTo.x, v.pos.y, this.runTo.z, 0.8); this.runTill = now + 2; } }
  }
}
/** The place on the far side of a vehicle as seen from (x, z). */
export function behind(v: Vehicle, x: number, z: number, o: Vec3): Vec3 { const dx = v.pos.x - x, dz = v.pos.z - z, l = Math.hypot(dx, dz) || 1, a = yawOf(v.q), c = Math.cos(a), s = Math.sin(a), S = SOLID[v.kind].S, lx = (dx * c - dz * s) / l, lz = (dx * s + dz * c) / l, k = Math.min((S.hx + 0.6) / Math.max(1e-3, Math.abs(lx)), (S.hz + 0.6) / Math.max(1e-3, Math.abs(lz))); o.x = v.pos.x + dx / l * k; o.z = v.pos.z + dz / l * k; o.y = v.pos.y; return o; }
