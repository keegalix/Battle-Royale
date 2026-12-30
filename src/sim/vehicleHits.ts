// Vehicles against each other, against people, against bullets and blasts.
import { RADIUS, TICK } from '../shared/constants.ts';
import { hurt } from './damage.ts';
import type { Match } from './match.ts';
import { A, axes, give, jolt, push, SOLID, yawOf, type Motor } from './vehicleBody.ts';
import { BOAT, CRASH, PLATES, RUN_OVER } from './vehicleData.ts';

export const wake = (v: Motor) => { v.asleep = false; v.calm = 0; };
const reach = (v: Motor) => { const s = SOLID[v.kind].S; return Math.sqrt(s.hx * s.hx + s.hz * s.hz); };

// ---- two vehicles: turned boxes on the map that overlap in height
const P = new Float64Array(8), Q = new Float64Array(8);
function corners(v: Motor, c: number, s: number, o: Float64Array) { const { hx, hz } = SOLID[v.kind].S; for (let i = 0; i < 4; i++) { const x = i & 1 ? hx : -hx, z = i & 2 ? hz : -hz; o[i * 2] = v.pos.x + x * c + z * s; o[i * 2 + 1] = v.pos.z - x * s + z * c; } }
export function pair(a: Motor, b: Motor) {
  const dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z, R = reach(a) + reach(b); if (dx * dx + dz * dz > R * R) return; const Sa = SOLID[a.kind], Sb = SOLID[b.kind], dy = a.pos.y - b.pos.y; if (dy > Sb.S.cy + Sb.S.hy - 0.15 || -dy > Sa.S.cy + Sa.S.hy - 0.15) return;
  const ya = yawOf(a.q), yb = yawOf(b.q), ca = Math.cos(ya), sa = Math.sin(ya), cb = Math.cos(yb), sb = Math.sin(yb); let best = Infinity, nx = 0, nz = 0;
  for (let i = 0; i < 4; i++) {
    const x = i === 0 ? ca : i === 1 ? sa : i === 2 ? cb : sb, z = i === 0 ? -sa : i === 1 ? ca : i === 2 ? -sb : cb, ra = Sa.S.hx * Math.abs(ca * x - sa * z) + Sa.S.hz * Math.abs(sa * x + ca * z), rb = Sb.S.hx * Math.abs(cb * x - sb * z) + Sb.S.hz * Math.abs(sb * x + cb * z), d = dx * x + dz * z, over = ra + rb - Math.abs(d); if (over <= 0) return; if (over < best) { best = over; const g = d < 0 ? -1 : 1; nx = x * g; nz = z * g; }
  }
  // where: the middle of all corners that are inside the other one
  corners(a, ca, sa, P); corners(b, cb, sb, Q); let px = 0, pz = 0, n = 0;
  for (let i = 0; i < 8; i += 2) { let x = P[i] - b.pos.x, z = P[i + 1] - b.pos.z; if (Math.abs(x * cb - z * sb) < Sb.S.hx + 0.02 && Math.abs(x * sb + z * cb) < Sb.S.hz + 0.02) { px += P[i]; pz += P[i + 1]; n++; } x = Q[i] - a.pos.x; z = Q[i + 1] - a.pos.z; if (Math.abs(x * ca - z * sa) < Sa.S.hx + 0.02 && Math.abs(x * sa + z * ca) < Sa.S.hz + 0.02) { px += Q[i]; pz += Q[i + 1]; n++; } }
  if (n) { px /= n; pz /= n; } else { px = (a.pos.x + b.pos.x) / 2; pz = (a.pos.z + b.pos.z) / 2; }
  const ax = px - a.pos.x, az = pz - a.pos.z, bx = px - b.pos.x, bz = pz - b.pos.z, vx = a.vel.x + a.wy * az - b.vel.x - b.wy * bz, vz = a.vel.z - a.wy * ax - b.vel.z + b.wy * bx, vn = vx * nx + vz * nz; if (b.asleep) { if (vn > -0.15 && best < 0.02) return; wake(b); } if (a.asleep) wake(a);
  const k = Sa.m / (Sa.m + Sb.m); a.pos.x += nx * best * (1 - k); a.pos.z += nz * best * (1 - k); b.pos.x -= nx * best * k; b.pos.z -= nz * best * k; if (vn >= 0) return;
  axes(a); let g = give(Sa, ax, -0.05, az, nx, 0, nz); axes(b); g += give(Sb, bx, -0.05, bz, nx, 0, nz); const j = -vn * (1 + CRASH.bounce) / g, tx = vx - vn * nx, tz = vz - vn * nz, t = Math.sqrt(tx * tx + tz * tz), f = t > 1e-3 ? Math.min(CRASH.rub * j, t / g) / t : 0, jx = nx * j - tx * f, jz = nz * j - tz * f; push(b, Sb, bx, -0.05, bz, -jx, 0, -jz); axes(a); push(a, Sa, ax, -0.05, az, jx, 0, jz);
  jolt(a, j / Sa.m, b.driver); jolt(b, j / Sb.m, a.driver);
}

// ---- people
const struck = new WeakMap<Match, Float64Array>();
/** Nobody stands inside a vehicle: they are moved aside, and hurt when it comes at them fast. */
export function people(m: Match) {
  let last = struck.get(m); if (!last) { last = new Float64Array(m.pawns.length).fill(-9); struck.set(m, last); } const all = m.pawns, V = m.vehicles as Motor[];
  for (let k = 0; k < V.length; k++) {
    const v = V[k], S = SOLID[v.kind].S, R = S.hz + 1.2, x0 = v.pos.x, y0 = v.pos.y, z0 = v.pos.z; let ready = false, c = 1, s = 0;
    for (let i = 0; i < all.length; i++) {
      const p = all[i], dx = p.pos.x - x0, dz = p.pos.z - z0; if (dx > R || dx < -R || dz > R || dz < -R || p.state === 'dead' || p.state === 'vehicle' || p.state === 'plane') continue;
      const dy = p.pos.y - y0; if (dy > S.cy + S.hy - 0.12 || dy < (p.stance === 'prone' || p.state === 'swim' ? -0.6 : -1.7)) continue; if (!ready) { const a = yawOf(v.q); c = Math.cos(a); s = Math.sin(a); ready = true; }
      const lx = dx * c - dz * s, lz = dx * s + dz * c, ox = S.hx + RADIUS - Math.abs(lx), oz = S.hz + RADIUS - Math.abs(lz); if (ox <= 0 || oz <= 0) continue;
      const alongX = ox < oz, g = alongX ? Math.sign(lx) || 1 : Math.sign(lz) || 1, nx = alongX ? g * c : g * s, nz = alongX ? -g * s : g * c, deep = alongX ? ox : oz, vx = v.vel.x + v.wy * dz, vz = v.vel.z - v.wy * dx, close = (vx - p.vel.x) * nx + (vz - p.vel.z) * nz, own = vx * nx + vz * nz, mine = v.last === p.id && m.time - v.lastAt < 1.2;
      // only what the vehicle brings along counts, not somebody running into a parked one
      if (own > 1.5 && close > RUN_OVER.from && !mine && m.time - last[i] > RUN_OVER.again) {
        last[i] = m.time; const by = v.driver >= 0 ? v.driver : m.time - v.lastAt < RUN_OVER.credit ? v.last : -1; m.emit({ k: 'vehicle', what: 'crash', id: v.id, who: v.driver, power: Math.min(0.6, close / CRASH.loud), x: p.pos.x, y: p.pos.y + 0.6, z: p.pos.z });
        p.vel.x = vx * RUN_OVER.keep + nx * 1.5; p.vel.z = vz * RUN_OVER.keep + nz * 1.5; if (p.state === 'ground') { p.vel.y = RUN_OVER.toss; p.grounded = false; } const q = 1 - 40 / SOLID[v.kind].m; v.vel.x *= q; v.vel.z *= q;
        if (v.vel.x * v.vel.x + v.vel.z * v.vel.z > 9) { hurt(m, p, (close - RUN_OVER.from) * RUN_OVER.k, by, 'vehicle', 'body', 'half'); if ((p.state as string) === 'dead') continue; }
      }
      if (m.body[p.id].vault >= 0) continue; const most = 0.13 + deep * 0.25 + Math.max(0, own) * TICK, d = Math.min(deep, most); let mx = nx * d, mz = nz * d;
      // others than the player do not see parked cars coming: they slip along the side towards the nearer end
      if (!p.isPlayer && own < 0.5 && p.state === 'ground') { const w = alongX ? Math.sign(lz) || 1 : Math.sign(lx) || 1; mx += (alongX ? s : c) * w * 0.035; mz += (alongX ? c : -s) * w * 0.035; }
      const o = m.moved; m.world.move(p.pos.x, p.pos.y, p.pos.z, mx, p.grounded ? -0.005 : 1e-5, mz, RADIUS, 1, o); p.pos.x = o.x; p.pos.z = o.z; if (p.grounded) p.pos.y = o.y;
      if (v.kind === 'boat' && v.driver < 0 && p.state === 'ground' && (p.vel.x * nx + p.vel.z * nz) < -0.5) shove(v, -nx, -nz);
    }
  }
}
function shove(v: Motor, x: number, z: number) { wake(v); v.shoved = 0.25; const along = v.vel.x * x + v.vel.z * z; if (along < BOAT.shove) { const q = Math.min(BOAT.shove - along, 0.12); v.vel.x += x * q; v.vel.z += z * q; } }
/** Is there a vehicle where someone would stand? */
export function occupied(m: Match, x: number, y: number, z: number, except: number): boolean {
  for (const v of m.vehicles as Motor[]) { if (v.id === except) continue; const S = SOLID[v.kind].S, dx = x - v.pos.x, dz = z - v.pos.z; if (Math.abs(dx) > 4 || Math.abs(dz) > 4 || Math.abs(y - v.pos.y) > 2) continue; const a = yawOf(v.q), c = Math.cos(a), s = Math.sin(a); if (Math.abs(dx * c - dz * s) < S.hx + RADIUS && Math.abs(dx * s + dz * c) < S.hz + RADIUS) return true; } return false;
}

// ---- bullets
export const target = { v: null as Motor | null };
export function rayHit(m: Match, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number {
  let best = max, found: Motor | null = null; const V = m.vehicles as Motor[];
  for (let k = 0; k < V.length; k++) {
    const v = V[k], x = ox - v.pos.x, y = oy - v.pos.y - 0.8, z = oz - v.pos.z, b = x * dx + y * dy + z * dz, q = x * x + y * y + z * z; if (b > 3.6 || -b - 3.6 > best || q - b * b > 12.6) continue;
    axes(v); const Y = y + 0.8, px = x * A.rx + Y * A.ry + z * A.rz, py = x * A.ux + Y * A.uy + z * A.uz, pz = x * A.bx + Y * A.by + z * A.bz, vx = dx * A.rx + dy * A.ry + dz * A.rz, vy = dx * A.ux + dy * A.uy + dz * A.uz, vz = dx * A.bx + dy * A.by + dz * A.bz, L = PLATES[v.kind];
    for (let i = 0; i < L.length; i++) {
      const l = L[i]; let t0 = 0, t1 = best; for (let j = 0; j < 3 && t0 <= t1; j++) { const p = j === 0 ? px : j === 1 ? py : pz, d = j === 0 ? vx : j === 1 ? vy : vz; if (Math.abs(d) < 1e-9) { if (p < l[j] || p > l[j + 3]) t1 = -1; continue; } let a = (l[j] - p) / d, c = (l[j + 3] - p) / d; if (a > c) { const w = a; a = c; c = w; } if (a > t0) t0 = a; if (c < t1) t1 = c; }
      if (t0 <= t1 && t0 < best) { best = t0; found = v; }
    }
  }
  if (!found) return Infinity; target.v = found; return best;
}
