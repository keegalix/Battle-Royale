// A rigid body in plain numbers: what cars and boats have in common. Turning, pushes at a point, running into walls and into the ground, coming to rest.
// The body lives in Vehicle.pos (on the ground under its middle), q, vel (of the centre of gravity) and the turning speed wx, wy, wz. Nothing allocates.
import { HALF } from '../shared/constants.ts';
import { v3 } from '../shared/math.ts';
import type { Vehicle, World } from '../shared/types.ts';
import { VEHICLE_SHAPE, type VehicleShape } from '../render/models/vehicleShape.ts';
import { BOAT, CAR, CRASH, EDGE } from './vehicleData.ts';

/** What the simulation remembers about a vehicle beyond the contract. Every Vehicle of a match is one of these. */
export interface Motor extends Vehicle {
  wx: number; wy: number; wz: number; asleep: boolean; /** seconds of near rest */ calm: number; /** wheels on the ground, or for a boat the share of the hull in the water */ on: number; /** height each wheel stands on */ sup: number[]; /** seconds without a wheel on the ground */ air: number;
  gear: number; /** share of the top speed the ground allows, eased */ pace: number; /** metres of water it stands in */ wet: number; /** strongest blow of this step in m/s, and who gave it */ jolt: number; joltBy: number; /** m/s lost in the blow that is going on, over several steps, and how much of it has been paid for */ blow: number; paid: number; /** time and power of the last crash that was told */ crashed: number; loud: number; /** touches the ground with its body */ scrape: boolean;
  /** turning back onto its wheels: 0..1, or -1; from and to; seconds the driver has asked for it */ tip: number; q0: [number, number, number, number]; q1: [number, number, number, number]; y0: number; y1: number; held: number;
  /** seconds until it blows up, or -1 */ fuse: number; /** who damaged it last, and when */ by: number; byAt: number; /** last driver, and when they left */ last: number; lastAt: number; /** swell under a boat, 0..1 */ swell: number; /** seconds that someone's push on a grounded boat still works */ shoved: number; /** its driver was knocked out: it rolls on until it has nearly stopped */ adrift: boolean;
}
export interface Solid { S: VehicleShape; m: number; ix: number; iy: number; iz: number; cg: number; cz: number; climb: number; /** points of the body that can touch the ground: x, y, z. The first `low` are always felt for, the rest when it lies over */ pts: number[]; low: number }
function solid(kind: Vehicle['kind']): Solid {
  const S = VEHICLE_SHAPE[kind], m = kind === 'boat' ? BOAT.mass : S.mass, { hx, hy, hz, cy } = S, w = S.wheels, top = cy + hy, K = BOAT.keel;
  if (kind === 'boat') return { S, m, ix: m * (hy * hy + hz * hz) / 3 * 1.1, iy: m * (hx * hx + hz * hz) / 3, iz: m * (hx * hx + hy * hy) / 3 * 1.5, cg: BOAT.cg, cz: 0.05, climb: K + 0.12, pts: [0, K, -1.1, 0, K, 2.4, 0, K, 0.6, 0, 0.15, -2.75, -0.85, -0.12, 2.4, 0.85, -0.12, 2.4, -0.8, -0.1, -1, 0.8, -0.1, -1, -1, 0.55, 1.5, 1, 0.55, 1.5, -0.9, 0.6, -1.4, 0.9, 0.6, -1.4, 0.4, 1.2, -0.1], low: 8 };
  const c = CAR[kind], b = c.belly, x = hx * 0.88, r = hx - 0.16, e = kind === 'pickup' ? 0.4 : hz * 0.65; return { S, m, ix: m * (hy * hy + hz * hz) / 3 * 1.15, iy: m * (hx * hx + hz * hz) / 3 * 1.05, iz: m * (hx * hx + hy * hy) / 3 * 1.5, cg: c.cg, cz: (w[0].z + w[2].z) / 2, climb: c.climb,
    pts: [-x, b + 0.08, -hz, x, b + 0.08, -hz, -x, b + 0.08, hz, x, b + 0.08, hz, 0, b, 0, -hx, cy, -hz * 0.85, hx, cy, -hz * 0.85, -hx, cy, hz * 0.85, hx, cy, hz * 0.85, -r, top, -hz * 0.25, r, top, -hz * 0.25, -r, top, e, r, top, e, -hx * 0.8, cy + 0.12, -hz, hx * 0.8, cy + 0.12, -hz], low: 5 };
}
export const SOLID: Record<Vehicle['kind'], Solid> = { hatch: solid('hatch'), pickup: solid('pickup'), fourby: solid('fourby'), boat: solid('boat') };

/** Axes of the vehicle in the world: right, up, back. Set by axes(). */
export const A = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 1, uz: 0, bx: 0, by: 0, bz: 1 };
export function axes(v: Vehicle) {
  const q = v.q, x = q[0], y = q[1], z = q[2], w = q[3]; A.rx = 1 - 2 * (y * y + z * z); A.ry = 2 * (x * y + w * z); A.rz = 2 * (x * z - w * y); A.ux = 2 * (x * y - w * z); A.uy = 1 - 2 * (x * x + z * z); A.uz = 2 * (y * z + w * x); A.bx = 2 * (x * z + w * y); A.by = 2 * (y * z - w * x); A.bz = 1 - 2 * (x * x + y * y);
}
export const yawOf = (q: readonly number[]) => Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
function unit(q: number[]) { const l = 1 / Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); q[0] *= l; q[1] *= l; q[2] *= l; q[3] *= l; }
/** The turn that looks along yaw and stands square on ground with this normal: yaw first, then the shortest way from straight up to the normal. */
export function stand(q: [number, number, number, number], yaw: number, nx: number, ny: number, nz: number) {
  const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), w = Math.sqrt((1 + ny) / 2), k = 0.5 / w, ax = nz * k, az = -nx * k; q[0] = ax * c - az * s; q[1] = w * s; q[2] = az * c + ax * s; q[3] = w * c; unit(q);
}
/** A push of j at r from the centre of gravity. */
export function push(v: Motor, B: Solid, rx: number, ry: number, rz: number, jx: number, jy: number, jz: number) {
  v.vel.x += jx / B.m; v.vel.y += jy / B.m; v.vel.z += jz / B.m; twist(v, B, ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
}
export function twist(v: Motor, B: Solid, x: number, y: number, z: number) {
  const a = (x * A.rx + y * A.ry + z * A.rz) / B.ix, b = (x * A.ux + y * A.uy + z * A.uz) / B.iy, c = (x * A.bx + y * A.by + z * A.bz) / B.iz; v.wx += A.rx * a + A.ux * b + A.bx * c; v.wy += A.ry * a + A.uy * b + A.by * c; v.wz += A.rz * a + A.uz * b + A.bz * c;
}
/** How easily the body gives way at r along n: speed gained for each unit of push. */
export function give(B: Solid, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number) {
  const x = ry * nz - rz * ny, y = rz * nx - rx * nz, z = rx * ny - ry * nx, a = x * A.rx + y * A.ry + z * A.rz, b = x * A.ux + y * A.uy + z * A.uz, c = x * A.bx + y * A.by + z * A.bz; return 1 / B.m + a * a / B.ix + b * b / B.iy + c * c / B.iz;
}
/** Touching something that does not move, at r with normal n. Returns the speed it was met with. */
export function touch(v: Motor, B: Solid, rx: number, ry: number, rz: number, nx: number, ny: number, nz: number, bounce: number, rub: number): number {
  const vx = v.vel.x + v.wy * rz - v.wz * ry, vy = v.vel.y + v.wz * rx - v.wx * rz, vz = v.vel.z + v.wx * ry - v.wy * rx, vn = vx * nx + vy * ny + vz * nz; if (vn >= 0) return 0;
  const j = -vn * (vn < -1.5 ? 1 + bounce : 1) / give(B, rx, ry, rz, nx, ny, nz); let tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz; const t = Math.sqrt(tx * tx + ty * ty + tz * tz); let f = 0;
  if (t > 1e-4) { tx /= t; ty /= t; tz /= t; f = Math.min(rub * j, t / give(B, rx, ry, rz, tx, ty, tz)); }
  push(v, B, rx, ry, rz, nx * j - tx * f, ny * j - ty * f, nz * j - tz * f); return -vn;
}
/** Moves and turns by the speeds. The body turns about its centre of gravity. */
export function advance(v: Motor, B: Solid, h: number) {
  const s = Math.sqrt(v.wx * v.wx + v.wy * v.wy + v.wz * v.wz); if (s > 7) { const k = 7 / s; v.wx *= k; v.wy *= k; v.wz *= k; } const cx = v.pos.x + A.ux * B.cg + A.bx * B.cz + v.vel.x * h, cy = v.pos.y + A.uy * B.cg + A.by * B.cz + v.vel.y * h, cz = v.pos.z + A.uz * B.cg + A.bz * B.cz + v.vel.z * h;
  const q = v.q, x = q[0], y = q[1], z = q[2], w = q[3], k = h / 2, a = v.wx * k, b = v.wy * k, c = v.wz * k; q[0] = x + a * w + b * z - c * y; q[1] = y + b * w + c * x - a * z; q[2] = z + c * w + a * y - b * x; q[3] = w - a * x - b * y - c * z; unit(q);
  axes(v); v.pos.x = cx - A.ux * B.cg - A.bx * B.cz; v.pos.y = cy - A.uy * B.cg - A.by * B.cz; v.pos.z = cz - A.uz * B.cg - A.bz * B.cz;
  const e = HALF - EDGE; if (v.pos.x > e) { v.pos.x = e; if (v.vel.x > 0) v.vel.x = 0; } else if (v.pos.x < -e) { v.pos.x = -e; if (v.vel.x < 0) v.vel.x = 0; } if (v.pos.z > e) { v.pos.z = e; if (v.vel.z > 0) v.vel.z = 0; } else if (v.pos.z < -e) { v.pos.z = -e; if (v.vel.z < 0) v.vel.z = 0; }
}
export function jolt(v: Motor, power: number, by = -1) { if (power > v.jolt) { v.jolt = power; v.joltBy = by; } }

const out = v3(), soft = (x: number) => x < -1 ? -1 : x > 1 ? 1 : x, H = new Float64Array(4 * 5) /* way out x, z; how far; where it touches, across and along the car */;
/** Out of walls, trees and rocks. The body is felt for in four quarters, so a blow on one corner turns it. */
export function walls(w: World, v: Motor, B: Solid) {
  const { hx, hy, hz, cy } = B.S, vx = v.vel.x, vz = v.vel.z; let hit = false;
  if (A.uy > 0.6) {
    const yaw = Math.atan2(A.bx, A.bz), c = Math.cos(yaw), s = Math.sin(yaw), top = cy + hy, half = (top - B.climb) / 2 * A.uy, mid = (top + B.climb) / 2, qx = hx / 2, qz = hz / 2; let n = 0;
    for (let i = 0; i < 4; i++) {
      const lx = i & 1 ? qx : -qx, lz = i < 2 ? -qz : qz; if (!w.pushOut(v.pos.x + A.rx * lx + A.ux * mid + A.bx * lz, v.pos.y + A.ry * lx + A.uy * mid + A.by * lz, v.pos.z + A.rz * lx + A.uz * mid + A.bz * lz, qx, half, qz, yaw, out)) continue;
      const d = Math.sqrt(out.x * out.x + out.z * out.z); if (d < 1e-7) continue; const nx = out.x / d, nz = out.z / d, px = lx - soft((nx * c - nz * s) * 6) * qx, pz = lz - soft((nx * s + nz * c) * 6) * qz; let k = 0;
      while (k < n && H[k * 5] * nx + H[k * 5 + 1] * nz < 0.97) k++; k *= 5; if (k === n * 5) { n++; H[k] = nx; H[k + 1] = nz; H[k + 2] = d; H[k + 3] = px; H[k + 4] = pz; } // the same wall felt by two quarters is one blow, in between
      else { const q = d / (d + H[k + 2]); H[k + 3] += (px - H[k + 3]) * q; H[k + 4] += (pz - H[k + 4]) * q; if (d > H[k + 2]) H[k + 2] = d; }
    }
    for (let i = 0; i < n * 5; i += 5) { hit = true; const nx = H[i], nz = H[i + 1], px = H[i + 3] * CRASH.twist, pz = H[i + 4] * CRASH.twist; v.pos.x += nx * H[i + 2]; v.pos.z += nz * H[i + 2]; touch(v, B, px * c + pz * s, -0.07, -px * s + pz * c, nx, 0, nz, CRASH.bounce, CRASH.rub); } // a little below the centre of gravity, so the nose dips
  } else { // on its side or roof: one box round everything
    const l = Math.sqrt(A.bx * A.bx + A.bz * A.bz), yaw = l > 0.3 ? Math.atan2(A.bx, A.bz) : 0, c = Math.cos(yaw), s = Math.sin(yaw), ex = Math.abs(A.rx * c - A.rz * s) * hx + Math.abs(A.ux * c - A.uz * s) * hy, ez = Math.abs(A.rx * s + A.rz * c) * hx + Math.abs(A.ux * s + A.uz * c) * hy + l * hz, ey = Math.abs(A.ry) * hx + Math.abs(A.uy) * hy + Math.abs(A.by) * hz, y = v.pos.y + A.uy * cy;
    if (w.pushOut(v.pos.x + A.ux * cy, y + 0.15, v.pos.z + A.uz * cy, ex, Math.max(0.1, ey - 0.15), ez, yaw, out)) { const d = Math.sqrt(out.x * out.x + out.z * out.z); if (d > 1e-7) { hit = true; const nx = out.x / d, nz = out.z / d; v.pos.x += out.x; v.pos.z += out.z; touch(v, B, -nx * 0.4, 0, -nz * 0.4, nx, 0, nz, CRASH.bounce, CRASH.rub); } }
  }
  if (hit) jolt(v, Math.sqrt((v.vel.x - vx) ** 2 + (v.vel.z - vz) ** 2)); return hit;
}
/** The body against the ground: nose in a ditch, belly on a crest, roof on the road. */
export function floors(w: World, v: Motor, B: Solid, rub: number) {
  v.scrape = false; const p = B.pts, n = A.uy > 0.8 ? B.low * 3 : p.length, cx = A.ux * B.cg + A.bx * B.cz, cy = A.uy * B.cg + A.by * B.cz, cz = A.uz * B.cg + A.bz * B.cz;
  for (let i = 0; i < n; i += 3) {
    const lx = p[i], ly = p[i + 1], lz = p[i + 2], rx = A.rx * lx + A.ux * ly + A.bx * lz, ry = A.ry * lx + A.uy * ly + A.by * lz, rz = A.rz * lx + A.uz * ly + A.bz * lz, x = v.pos.x + rx, y = v.pos.y + ry, z = v.pos.z + rz, g = w.floor(x, y, z, 0.25); let d = g - y; if (d <= 0) continue;
    let nx = 0, ny = 1, nz = 0; const t = w.ground(x, z); if (g - t < 0.02) { nx = (t - w.ground(x + 0.4, z)) / 0.4; nz = (t - w.ground(x, z + 0.4)) / 0.4; ny = 1 / Math.sqrt(1 + nx * nx + nz * nz); nx *= ny; nz *= ny; d *= ny; }
    const hard = touch(v, B, rx - cx, ry - cy, rz - cz, nx, ny, nz, 0.1, rub); if (hard > 1) jolt(v, (hard - 1) * CRASH.from / CRASH.ground); v.scrape = true; const k = d > 0.012 ? Math.min(0.12, (d - 0.012) * 0.35) : 0; v.pos.x += nx * k; v.pos.y += ny * k; v.pos.z += nz * k;
  }
}
