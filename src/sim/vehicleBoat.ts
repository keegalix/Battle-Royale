// The motorboat: floats on six points of its hull, climbs onto the plane, leans into its turns, runs aground and comes off again.
import { GRAVITY as G } from '../shared/constants.ts';
import { clamp, smooth } from '../shared/math.ts';
import type { World } from '../shared/types.ts';
import { A, SOLID, twist, type Motor } from './vehicleBody.ts';
import { cmd } from './vehicleCar.ts';
import { BOAT as C, WRECK } from './vehicleData.ts';
const PTS = [-0.7, -2, 0.7, -2, -0.9, 0.1, 0.9, 0.1, -0.9, 2.05, 0.9, 2.05];   // x, z

export function stepBoat(w: World, v: Motor, h: number, time: number) {
  const B = SOLID.boat, m = B.m, sp = -(v.vel.x * A.bx + v.vel.y * A.by + v.vel.z * A.bz), av = Math.abs(sp), side = v.vel.x * A.rx + v.vel.y * A.ry + v.vel.z * A.rz, k = m * G / 6 / C.draught * (v.health > 0 ? 1 : 0.42), c = 2 * Math.sqrt(k * m / 6) * C.damp;
  v.steer += clamp(cmd.steer * 0.55 - v.steer, -2.6 * h, 2.6 * h); v.swell += clamp((cmd.manned ? 1 : 0) - v.swell, -h, h * 0.7); const turn = v.steer / 0.55;
  let Fy = -m * G, Mx = 0, Mz = 0, wet = 0, stern = 0;
  for (let i = 0; i < 12; i += 2) {
    const lx = PTS[i], lz = PTS[i + 1], x = v.pos.x + A.rx * lx + A.ux * C.keel + A.bx * lz, y = v.pos.y + A.ry * lx + A.uy * C.keel + A.by * lz, z = v.pos.z + A.rz * lx + A.uz * C.keel + A.bz * lz, lvl = w.waterLevel(x, z); if (lvl < -1e6) continue;
    const s = clamp(lvl + (Math.sin(time * 1.3 + x * 0.21 + z * 0.09) + Math.sin(time * 0.9 - x * 0.08 + z * 0.17) * 0.7) * C.wave * v.swell - y, 0, 1.1); if (s <= 0) continue; const share = Math.min(1, s / C.draught); wet += share / 6; if (i >= 8) stern += share / 2;
    const rx = x - v.pos.x - A.ux * B.cg - A.bx * B.cz, rz = z - v.pos.z - A.uz * B.cg - A.bz * B.cz, vy = v.vel.y + v.wz * rx - v.wx * rz, f = Math.max(0, k * s - c * vy * share); Fy += f; Mx -= rz * f; Mz += rx * f;
  }
  // pulling back while aground works as long as there is water a boat's length behind
  if (cmd.gas < 0 && v.scrape && w.waterLevel(v.pos.x + A.bx * C.near, v.pos.z + A.bz * C.near) > -1e6) { stern = Math.max(stern, 0.5); v.shoved = 0.1; }
  v.on = wet; const aground = v.scrape && wet < 0.98, dead = v.health <= 0, gas = dead || cmd.hand ? 0 : cmd.gas * (v.fuse >= 0 ? WRECK.limp : 1), fast = smooth(C.plane * 0.5, C.plane * 1.5, sp) * wet;
  // along: propeller and water. Across: the keel holds
  let a = 0; if (stern > 0.15) a = gas > 0 ? gas * C.push * clamp((C.top * (0.25 + 0.75 * gas) - sp) * 0.35, 0, 1) : gas * C.pull * (aground ? C.stuck : 1) * clamp(C.back + sp, 0, 1); a -= sp * wet * (C.drag + (cmd.hand ? 0.5 : 0) + (gas === 0 ? 0.14 : 0)); const q = side * (1 - Math.exp(-C.side * wet * h));
  v.vel.x -= A.bx * a * h + A.rx * q; v.vel.z -= A.bz * a * h + A.rz * q; v.vel.y += (Fy / m - A.by * a + G * C.lift * fast * smooth(0.2, 0.75, wet)) * h - A.ry * q;
  const spin = v.wx * A.ux + v.wy * A.uy + v.wz * A.uz, ask = -turn * Math.min(C.turn, C.wash * Math.abs(gas) * (av < 3 ? 1 : 0.5) + av * C.bite) * (sp < -0.6 ? -1 : 1) * (1 - 0.3 * smooth(8, C.top, sp)), y = (ask - spin) * 4 * wet * B.iy;
  // nose up while it climbs onto the plane, then nearly level; leaning into the turn
  const hump = smooth(1.5, C.plane * 0.7, sp) * (1 - smooth(C.plane * 0.9, C.plane * 1.7, sp)), rise = m * G * 9.2 * (C.bow * hump * Math.max(0, gas) + C.trim * fast) * wet, bank = -m * G * 2.35 * C.bank * turn * smooth(2, 11, sp) * wet;
  Mx += A.rx * rise + A.ux * y + A.bx * bank; Mz += A.rz * rise + A.uz * y + A.bz * bank; twist(v, B, Mx * h, (A.ry * rise + A.uy * y + A.by * bank) * h, Mz * h); const fade = 1 - (0.3 + 0.9 * wet) * h; v.wx *= fade; v.wz *= fade; if (cmd.gas === 0 && !cmd.steer) v.wy *= fade;
  v.speed = sp; v.skid = 0; v.air = wet > 0 || v.scrape ? 0 : v.air + h; const rev = !cmd.manned || dead ? 0 : clamp(0.16 + 0.5 * Math.abs(gas) + 0.34 * av / C.top + (stern < 0.15 ? 0.2 * Math.abs(gas) : 0), 0, 1); v.rpm += (rev - v.rpm) * Math.min(1, h * 6);
}
