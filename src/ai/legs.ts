// Getting from here to there: asks for a route, follows it, opens the doors on it, notices when it gets nowhere.
import { v3, setV, type Vec3 } from '../shared/math.ts';
import type { Door, MoveResult } from '../shared/types.ts';
import type { Mind } from './mind.ts';
import type { Order } from './office.ts';
import { SOLID, yawOf } from '../sim/vehicleBody.ts';
/** Directions of the jumps out of a tight spot, from the way onwards. */
const LEAPS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2.1, -2.1, 2.6, -2.6, 3.14], hop: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' }, hop2: MoveResult = { x: 0, y: 0, z: 0, grounded: true, hitWall: false, hitHead: false, surface: 'grass' };
const doors: Door[] = [], a = v3(), b = v3();
export class Legs {
  private o: Mind; from: Vec3 = v3(); to: Vec3 = v3(); path: Vec3[] | null = null; k = 0; /** wants to be somewhere */ busy = false; done = false; failed = false; private order: Order | null = null; private near = 0.5;
  private best = 1e9; /** seconds without getting closer */ slow = 0; private tries = 0; private side = 0; private sideFor = 0; private door = 0; private direct = false; private one: Vec3[] = [v3(), v3()]; indoors = false;
  constructor(o: Mind) { this.o = o; }
  /** Where the feet are heading right now. */
  get next(): Vec3 | null { return this.path ? this.path[Math.min(this.k, this.path.length - 1)] : null; }
  stop() { if (this.order) { this.order.off = true; this.order = null; } this.busy = this.done = this.failed = false; this.path = null; }
  /** Go there. The same goal again changes nothing, and once there it stays `done`. */
  go(x: number, y: number, z: number, near = 0.5) {
    this.near = near; if (Math.abs(x - this.to.x) + Math.abs(z - this.to.z) < 0.8 && Math.abs(y - this.to.y) < 1) { if (this.busy) return; const p = this.o.me.pos, e = this.path?.[this.path.length - 1]; if (this.done && e && Math.hypot(e.x - p.x, e.z - p.z) < near + 1) return; } this.stop(); setV(this.to, x, y, z); this.busy = true; this.tries = 0; this.plan(true);
  }
  private plan(straight: boolean) {
    const { me, m, office } = this.o, p = me.pos, t = this.to, d = Math.hypot(t.x - p.x, t.z - p.z); this.best = 1e9; this.slow = 0; this.direct = false; if (this.order) { this.order.off = true; this.order = null; }
    if (straight && d < 7 && Math.abs(t.y - p.y) < 0.35 && me.state === 'ground') { setV(a, p.x, p.y + 0.55, p.z); setV(b, t.x, t.y + 0.55, t.z); const ux = (t.z - p.z) / (d || 1) * 0.3, uz = -(t.x - p.x) / (d || 1) * 0.3; if (d < 0.6 || this.lane(ux, uz) && this.lane(-ux, -uz) && Math.abs(m.world.floor((p.x + t.x) / 2, p.y, (p.z + t.z) / 2) - p.y) < 0.4) { setV(this.one[0], p.x, p.y, p.z); setV(this.one[1], t.x, t.y, t.z); this.path = this.one; this.k = 1; this.direct = true; return; } }
    setV(this.from, p.x, p.y, p.z); this.order = office.ask(this);
  }
  private lane(ux: number, uz: number) { a.x += ux; a.z += uz; b.x += ux; b.z += uz; const r = this.o.m.world.clear(a, b); a.x -= ux; a.z -= uz; b.x -= ux; b.z -= uz; return r; }
  got(path: Vec3[] | null) {
    this.order = null; if (!path || path.length < 1) { this.path = null; this.failed = true; return; } this.path = path; this.k = Math.min(1, path.length - 1); this.best = 1e9; this.slow = 0; const p = this.o.me.pos;
    // people walk on while the route is worked out: start at the nearest stretch of it
    for (let i = 1; i < Math.min(path.length, 6); i++) { const e = path[i - 1], f = path[i], dx = f.x - e.x, dz = f.z - e.z, L = dx * dx + dz * dz, t = L ? ((p.x - e.x) * dx + (p.z - e.z) * dz) / L : 1; if (t > 0 && t < 1 && Math.hypot(e.x + dx * t - p.x, e.z + dz * t - p.z) < 0.5 && Math.abs(e.y + (f.y - e.y) * t - p.y) < 1) this.k = i; }
  }
  /** Metres still to go, roughly. */
  left() { const t = this.to, p = this.o.me.pos; return Math.hypot(t.x - p.x, t.z - p.z) + Math.abs(t.y - p.y) * 2; }
  /** Sets direction and gait for this step. True on arrival. */
  step(hurry: boolean): boolean {
    const o = this.o, { me, m, dt } = o, p = me.pos; if (!this.busy || this.failed) return this.done; const path = this.path; if (!path) return false;
    let e = path[this.k], d = Math.hypot(e.x - p.x, e.z - p.z); const swim = me.state === 'swim';
    for (let guard = 0; guard < 3; guard++) {
      const last = this.k >= path.length - 1; if (last ? d < this.near && Math.abs(e.y - p.y) < 1.4 : d < (this.indoors ? 0.3 : 0.5) || this.passed(path)) { if (last) { this.done = true; this.busy = false; o.gait = 'still'; return true; } this.k++; this.best = 1e9; this.slow = 0; e = path[this.k]; d = Math.hypot(e.x - p.x, e.z - p.z); } else break;
    }
    // fallen off the stairs, or below the floor the way goes on: a new way from here
    if (d < 1.6 && e.y - p.y > 1.7 && me.grounded && !swim && o.now > this.fellAt) { this.fellAt = o.now + 2.5; this.plan(false); return false; }
    const was = path[Math.max(0, this.k - 1)]; this.indoors = !swim && (Math.abs(p.y - m.world.ground(p.x, p.z)) > 0.5 || was.y - m.world.ground(was.x, was.z) > 0.12);
    let gx = (e.x - p.x) / (d || 1), gz = (e.z - p.z) / (d || 1), run = hurry;
    // slower round tight corners
    if (run && this.k < path.length - 1) { const f = path[this.k + 1], fx = f.x - e.x, fz = f.z - e.z, l = Math.hypot(fx, fz) || 1; if (d < 1.3 && (fx * gx + fz * gz) / l < 0.6) run = false; } else if (run && d < 1.2) run = false;
    if (this.door > 0) { this.door -= dt; if (this.door > 0.12) { o.gait = 'still'; o.gx = o.gz = 0; return false; } } else if ((m.tick + me.id) % 5 === 0) this.tryDoors(path, gx, gz, 1.75);
    // getting nowhere?
    if (d < this.best - 0.12) { this.best = d; this.slow = Math.max(0, this.slow - dt * 4); } else this.slow += dt;
    if (this.leapFor > 0) { this.leapFor -= dt; gx = this.lx; gz = this.lz; run = !this.leapt || this.leapFor > 0.5; if (this.leapFor < 0.93 && !this.leapt) { this.leapt = true; o.act({ k: 'jump' }); } } else if (this.sideFor > 0) { this.sideFor -= dt; const s = this.side, x = gx * 0.25 - gz * s, z = gz * 0.25 + gx * s; gx = x; gz = z; run = false; } else if (this.slow > (this.spin ? 0.5 : 0.8)) this.free(path, gx, gz);
    o.gx = gx; o.gz = gz; if (!this.indoors && !swim) this.round(e, d); o.gait = run ? 'sprint' : 'walk'; return false;
  }
  private hx = 1e9; private hz = 0; private hTill = 0; /** how often it was stuck on this spot */ private spin = 0; private lx = 0; private lz = 0; private leapFor = 0; private leapt = false;
  /** Hemmed in between furniture: looks which way a jump leads over something, nearest to the way onwards first. If none does from here, a few steps aside and look again. */
  private leap(gx: number, gz: number) {
    const o = this.o, p = o.me.pos, w = o.m.world, n = LEAPS.length, v = this.spin & 1 ? 0.16 : 0.24; let pick = -1; for (let i = 0; i < n && pick < 0; i++) { const t = LEAPS[(i + this.skip) % n], c = Math.cos(t), s = Math.sin(t), x = gx * c + gz * s, z = gz * c - gx * s; let vy = 4.6; hop.x = p.x; hop.y = p.y; hop.z = p.z; hop.grounded = false; for (let k = 0; k < 26 && !hop.grounded; k++) { const up = vy > 0; w.move(hop.x, hop.y, hop.z, x * v, vy / 22, z * v, 0.35, 1.8, hop); if (up) hop.grounded = false; if (hop.hitHead && vy > 0) vy = 0; vy -= 9.81 / 22; } const f = Math.hypot(hop.x - p.x, hop.z - p.z); if (hop.y < p.y - 2.5 || f < 0.8) continue;
      // on foot one would have been stopped there: this is really the way over
      hop2.x = p.x; hop2.y = p.y; hop2.z = p.z; for (let k = 0; k < 8; k++) w.move(hop2.x, hop2.y, hop2.z, x * f / 8, -0.02, z * f / 8, 0.35, 1.8, hop2); if (Math.hypot(hop2.x - p.x, hop2.z - p.z) < f - 0.45 || hop.y > p.y + 0.4) { pick = (i + this.skip) % n; } }
    const t = pick >= 0 ? LEAPS[pick] : o.r.range(-Math.PI, Math.PI), c = Math.cos(t), s = Math.sin(t); this.lx = gx * c + gz * s; this.lz = gz * c - gx * s; this.leapt = pick < 0; this.leapFor = pick < 0 ? 0.5 : 0.95; this.skip = pick >= 0 ? pick + 1 : this.skip + 3;
  }
  private skip = 0;
  private fellAt = 0;
  private wide = -1; private wx = 0; private wz = 0; private wideTill = 0;
  /** Round vehicles standing in the way: routes know nothing of them. Goes for the corner that is less of a detour. */
  private round(e: Vec3, far: number) {
    const o = this.o, p = o.me.pos, V = o.m.vehicles; for (let i = 0; i < V.length; i++) {
      const v = V[i], dx = p.x - v.pos.x, dz = p.z - v.pos.z; if (dx > 6 || dx < -6 || dz > 6 || dz < -6 || Math.abs(v.vel.x) + Math.abs(v.vel.z) > 1.5 || p.y - v.pos.y > 1.6 || v.pos.y - p.y > 1.6) continue; const S = SOLID[v.kind].S, t = yawOf(v.q), c = Math.cos(t), s = Math.sin(t), hx = S.hx + 0.5, hz = S.hz + 0.5, x = dx * c - dz * s, z = dx * s + dz * c, gx = o.gx * c - o.gz * s, gz = o.gx * s + o.gz * c;
      let t0 = 0, t1 = Math.min(far, 3.2); if (Math.abs(gx) < 1e-5) { if (Math.abs(x) > hx) continue; } else { const a = (-hx - x) / gx, b = (hx - x) / gx; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (Math.abs(gz) < 1e-5) { if (Math.abs(z) > hz) continue; } else { const a = (-hz - z) / gz, b = (hz - z) / gz; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); } if (t0 >= t1) continue;
      if (this.wide !== i || o.now > this.wideTill) { const ex = (e.x - v.pos.x) * c - (e.z - v.pos.z) * s, ez = (e.x - v.pos.x) * s + (e.z - v.pos.z) * c, ox = Math.abs(x) > hx - 0.02, oz = Math.abs(z) > hz - 0.02, sx = Math.sign(x) || 1, sz = Math.sign(z) || 1, side = ox === oz ? Math.abs(x) / hx > Math.abs(z) / hz : ox; let top = 1e9;
        for (let k = 0; k < 4; k++) { const kx = k & 1 ? 1 : -1, kz = k & 2 ? 1 : -1; if (ox && oz ? kx !== sx && kz !== sz : side ? kx !== sx : kz !== sz) continue; const cx = kx * (hx + 0.12), cz = kz * (hz + 0.12), l = Math.hypot(cx - x, cz - z), q = l + Math.hypot(ex - cx, ez - cz); if (l > 0.3 && q < top) { top = q; this.wx = v.pos.x + cx * c + cz * s; this.wz = v.pos.z - cx * s + cz * c; } } this.wide = i; } this.wideTill = o.now + 0.3;
      const ux = this.wx - p.x, uz = this.wz - p.z, l = Math.hypot(ux, uz); if (l < 0.25) { this.wide = -1; return; } o.gx = ux / l; o.gz = uz / l; return;
    }
  }
  private passed(path: Vec3[]) { if (this.k < 1 || this.k >= path.length - 1) return false; const e = path[this.k - 1], f = path[this.k], p = this.o.me.pos, dx = f.x - e.x, dz = f.z - e.z, l = Math.hypot(dx, dz); if (l < 0.05) return true; const x = p.x - f.x, z = p.z - f.z, on = (x * dx + z * dz) / l, off = Math.abs(x * dz - z * dx) / l; return on > -0.05 && off < 0.45 && Math.abs(p.y - f.y) < 1.2; }
  /** Opens a closed door that the route leads through. */
  private tryDoors(path: Vec3[], gx: number, gz: number, reach: number): boolean {
    const o = this.o, p = o.me.pos; if (o.me.state !== 'ground') return false; o.office.doorsNear(p.x, p.z, doors); const e = path[this.k], f = path[Math.min(path.length - 1, this.k + 1)];
    for (let i = 0; i < doors.length; i++) { const d = doors[i]; if (d.open || Math.abs(d.y - p.y) > 1) continue; const x = d.x - Math.sin(d.yaw) * d.w / 2, z = d.z - Math.cos(d.yaw) * d.w / 2, q = Math.hypot(x - p.x, z - p.z); if (q > reach + 0.4 || (x - p.x) * gx + (z - p.z) * gz < -0.3) continue;
      if (across(d, p, e) || across(d, e, f) || Math.hypot(e.x - x, e.z - z) < 0.5) { o.act({ k: 'door', id: d.id }); this.door = 0.3; return true; } }
    return false;
  }
  /** Ways out of being stuck, one after the other. */
  private free(path: Vec3[], gx: number, gz: number) {
    const o = this.o, n = this.tries++; this.slow = 0.25; this.best = 1e9;
    { const p = o.me.pos; if (Math.hypot(p.x - this.hx, p.z - this.hz) > (o.me.state === 'swim' ? 9 : 4) || o.now > this.hTill) { this.hx = p.x; this.hz = p.z; this.spin = this.skip = 0; } this.hTill = o.now + 6; this.spin++; }
    // in the water: along the jetty until its end, now and then the other way
    if (o.me.state === 'swim') { o.act({ k: 'jump' }); if (this.spin % 3 === 0) { this.side = this.spin % 9 === 3 ? o.r.chance(0.5) ? 1 : -1 : this.spin % 9 === 0 ? -this.side : this.side; this.sideFor = this.spin < 4 ? 1.2 : 5; } if (n > 10) this.failed = true; return; }
    if (o.me.stance !== 'stand') { o.act({ k: 'stance', to: 'stand' }); return; }
    if (this.indoors && (this.spin & 3) !== 0 && !(this.spin === 1 && this.tryDoors(path, gx, gz, 2.2))) { this.leap(gx, gz); if (n > 9) this.failed = true; return; }
    if (n % 5 === 0) { if (!this.tryDoors(path, gx, gz, 2.2)) o.act({ k: 'jump' }); } else if (n % 5 === 1) { this.side = o.r.chance(0.5) ? 1 : -1; this.sideFor = 0.45; } else if (n % 5 === 2) o.act({ k: 'jump' }); else if (n % 5 === 3) { const t = n + 1; this.plan(false); this.tries = t; } else { this.side = -this.side || 1; this.sideFor = 0.8; } if (n > 9) this.failed = true;
  }
}
/** Does the way from e to f go through the opening of this door? */
function across(d: Door, e: Vec3, f: Vec3) { const ux = -Math.sin(d.yaw), uz = -Math.cos(d.yaw), s0 = (e.x - d.x) * uz - (e.z - d.z) * ux, s1 = (f.x - d.x) * uz - (f.z - d.z) * ux; if (s0 * s1 > 0 || s0 === s1) return false; const t = s0 / (s0 - s1), u = (e.x + (f.x - e.x) * t - d.x) * ux + (e.z + (f.z - e.z) * t - d.z) * uz; return u > -0.25 && u < d.w + 0.25; }
