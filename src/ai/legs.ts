// Getting from here to there: asks for a route, follows it, opens the doors on it, notices when it gets nowhere.
import { v3, setV, type Vec3 } from '../shared/math.ts';
import type { Door } from '../shared/types.ts';
import type { Mind } from './mind.ts';
import type { Order } from './office.ts';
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
    const was = path[Math.max(0, this.k - 1)]; this.indoors = !swim && (Math.abs(p.y - m.world.ground(p.x, p.z)) > 0.5 || was.y - m.world.ground(was.x, was.z) > 0.12);
    let gx = (e.x - p.x) / (d || 1), gz = (e.z - p.z) / (d || 1), run = hurry;
    // slower round tight corners
    if (run && this.k < path.length - 1) { const f = path[this.k + 1], fx = f.x - e.x, fz = f.z - e.z, l = Math.hypot(fx, fz) || 1; if (d < 1.3 && (fx * gx + fz * gz) / l < 0.6) run = false; } else if (run && d < 1.2) run = false;
    if (this.door > 0) { this.door -= dt; if (this.door > 0.12) { o.gait = 'still'; o.gx = o.gz = 0; return false; } } else if ((m.tick + me.id) % 5 === 0) this.tryDoors(path, gx, gz, 1.75);
    // getting nowhere?
    if (d < this.best - 0.12) { this.best = d; this.slow = Math.max(0, this.slow - dt * 4); } else this.slow += dt;
    if (this.sideFor > 0) { this.sideFor -= dt; const s = this.side, x = gx * 0.25 - gz * s, z = gz * 0.25 + gx * s; gx = x; gz = z; run = false; } else if (this.slow > 0.8) this.free(path, gx, gz);
    o.gx = gx; o.gz = gz; o.gait = run ? 'sprint' : 'walk'; return false;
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
    if (o.me.state === 'swim') { o.act({ k: 'jump' }); if (n % 3 === 2) { this.side = o.r.chance(0.5) ? 1 : -1; this.sideFor = 0.9; } if (n > 10) this.failed = true; return; }
    if (o.me.stance !== 'stand') { o.act({ k: 'stance', to: 'stand' }); return; }
    if (n % 5 === 0) { if (!this.tryDoors(path, gx, gz, 2.2)) o.act({ k: 'jump' }); } else if (n % 5 === 1) { this.side = o.r.chance(0.5) ? 1 : -1; this.sideFor = 0.45; } else if (n % 5 === 2) o.act({ k: 'jump' }); else if (n % 5 === 3) { const t = n + 1; this.plan(false); this.tries = t; } else { this.side = -this.side || 1; this.sideFor = 0.8; } if (n > 9) this.failed = true;
  }
}
/** Does the way from e to f go through the opening of this door? */
function across(d: Door, e: Vec3, f: Vec3) { const ux = -Math.sin(d.yaw), uz = -Math.cos(d.yaw), s0 = (e.x - d.x) * uz - (e.z - d.z) * ux, s1 = (f.x - d.x) * uz - (f.z - d.z) * ux; if (s0 * s1 > 0 || s0 === s1) return false; const t = s0 / (s0 - s1), u = (e.x + (f.x - e.x) * t - d.x) * ux + (e.z + (f.z - e.z) * t - d.z) * uz; return u > -0.25 && u < d.w + 0.25; }
