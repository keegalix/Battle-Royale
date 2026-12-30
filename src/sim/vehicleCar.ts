// Cars: a body on four sprung wheels, after the RC cars of rc-flight-sim, in plain numbers and at full size. Each tyre has only so much grip to share between turning,
// driving and braking, so slides, handbrake turns and jumps follow by themselves. Some help is built in: it is meant to be driven with a thumb.
import { GRAVITY as G } from '../shared/constants.ts';
import { clamp, smooth } from '../shared/math.ts';
import type { Surface, World } from '../shared/types.ts';
import { A, SOLID, twist, type Motor } from './vehicleBody.ts';
import { CAR, DRIVE, GRIP, WATER, WRECK, type CarKind } from './vehicleData.ts';

/** What the driver asks for: -1..1 each. Filled once per step, for cars and boats alike. */
export const cmd = { steer: 0, gas: 0, hand: false, manned: false, adrift: false };
const surf: Surface[] = ['road', 'road', 'road', 'road'];

export function stepCar(w: World, v: Motor, h: number) {
  const kind = v.kind as CarKind, C = CAR[kind], B = SOLID[kind], S = B.S, m = B.m, quarter = m / 4, sp = -(v.vel.x * A.bx + v.vel.y * A.by + v.vel.z * A.bz), av = Math.abs(sp), side = v.vel.x * A.rx + v.vel.y * A.ry + v.vel.z * A.rz, drift = av + Math.abs(side) > 2 ? Math.atan2(side, av) : 0, L = S.wheels[2].z - S.wheels[0].z;
  const gas = clamp(cmd.gas, 0, 1), brk = clamp(-cmd.gas, 0, 1), dead = v.health <= 0 || v.wet > WATER.stall, back = brk > 0.05 && sp < 0.8, mu0 = C.grip * GRIP[surf[0]];
  // steering: no further than the tyres can use at this speed, and a little into a slide by itself
  const lim = Math.min(C.steer, Math.atan(L * mu0 * G / Math.max(sp * sp, 1)) + C.peak * 1.05); let want = clamp(cmd.steer, -1, 1) * lim; if (sp > 3 && cmd.manned) want = clamp(want + drift * DRIVE.catch, -C.steer, C.steer);
  const rate = C.turn * (0.55 + 0.45 * (1 - smooth(6, 24, av))); v.steer += clamp(want - v.steer, -rate * h, rate * h); const cs = Math.cos(v.steer), sn = Math.sin(v.steer);
  // engine
  const most = C.top * v.pace; let drive = 0; if (!dead) { if (gas > 0) drive = gas * Math.min(C.push, C.power / Math.max(av, 1)) * clamp((most * (0.3 + 0.7 * gas) - sp) * 0.7, 0, 1); else if (back) drive = -brk * C.push * 0.65 * clamp(C.back * Math.max(0.6, v.pace) + sp, 0, 1); if (v.fuse >= 0) drive *= WRECK.limp; }
  const stop = (back ? 0 : brk * C.brake) + (cmd.manned ? 0 : (cmd.adrift ? DRIVE.adrift : DRIVE.parked) * C.brake), roll = (gas < 0.05 && brk < 0.05 || dead ? DRIVE.idle : 0) + Math.max(0, av - most) * DRIVE.over + (cmd.manned && gas < 0.05 && brk < 0.05 && av < 0.7 ? 3 : 0);
  const k = m * G / 4 / S.sag, c = 2 * Math.sqrt(k * quarter) * C.damp, dragK = DRIVE.drag * Math.sqrt(v.vel.x * v.vel.x + v.vel.y * v.vel.y + v.vel.z * v.vel.z) * m, still = quarter / h * 0.6; let Fx = -v.vel.x * dragK, Fy = -m * G - v.vel.y * dragK, Fz = -v.vel.z * dragK, Mx = 0, My = 0, Mz = 0, on = 0, slip = 0, ground = 0;
  if (v.wet > 0.25) { const deep = clamp(v.wet / 1.4, 0, 1), q = WATER.drag * deep * m; Fx -= v.vel.x * q; Fy += m * G * WATER.lift * deep - v.vel.y * q * 1.6; Fz -= v.vel.z * q; }
  const gx = A.ux * B.cg + A.bx * B.cz, gy = A.uy * B.cg + A.by * B.cz, gz = A.uz * B.cg + A.bz * B.cz;
  for (let i = 0; i < 4; i++) {
    const p = S.wheels[i], front = i < 2, x = v.pos.x + A.rx * p.x - A.ux * S.sag + A.bx * p.z, y = v.pos.y + A.ry * p.x - A.uy * S.sag + A.by * p.z, z = v.pos.z + A.rz * p.x - A.uz * S.sag + A.bz * p.z; // the lowest point of the wheel when it hangs free
    let g = w.floor(x, y + S.sag, z, C.climb), nx = 0, ny = 1, nz = 0; const t = w.ground(x, z); if (g - t < 0.02) { nx = (t - w.ground(x + 0.35, z)) / 0.35; nz = (t - w.ground(x, z + 0.35)) / 0.35; ny = 1 / Math.sqrt(1 + nx * nx + nz * nz); nx *= ny; nz *= ny; surf[i] = w.surface(x, z); } else { surf[i] = 'concrete'; const lift = v.sup[i] + (av * 0.9 + 1) * h; if (g > lift && g - v.sup[i] < 0.6) g = lift; } v.sup[i] = g; // a round wheel climbs a kerb, it does not jump onto it
    const face = A.ux * nx + A.uy * ny + A.uz * nz, comp = face > 0.2 ? (g - y) * ny / Math.max(0.4, face) : 0;
    if (comp <= 0) { v.comp[i] -= v.comp[i] * Math.min(1, h * 14); v.spin[i] += h * (sp / S.wheelR + drive * 3 * (front ? C.front : 1 - C.front)); continue; }
    on++; ground += C.pace[surf[i]]; v.comp[i] = Math.min(comp, S.travel + 0.03);
    const rx = x + A.ux * S.sag - v.pos.x - gx, ry = y + A.uy * S.sag - v.pos.y - gy, rz = z + A.uz * S.sag - v.pos.z - gz, vx = v.vel.x + v.wy * rz - v.wz * ry, vy = v.vel.y + v.wz * rx - v.wx * rz, vz = v.vel.z + v.wx * ry - v.wy * rx, vn = vx * nx + vy * ny + vz * nz;
    const N = clamp(k * comp - c * (vn < 0 ? 1 : 1.5) * clamp(vn, -4, 4) + (comp > S.travel ? k * DRIVE.bump * (comp - S.travel) : 0), 0, m * G * DRIVE.load);
    // along the wheel and across it, on the ground
    let fx = -A.bx, fy = -A.by, fz = -A.bz; if (front) { fx = fx * cs + A.rx * sn; fy = fy * cs + A.ry * sn; fz = fz * cs + A.rz * sn; } const d = fx * nx + fy * ny + fz * nz; fx -= d * nx; fy -= d * ny; fz -= d * nz; const l = 1 / Math.sqrt(fx * fx + fy * fy + fz * fz); fx *= l; fy *= l; fz *= l; const sx = fy * nz - fz * ny, sy = fz * nx - fx * nz, sz = fx * ny - fy * nx;
    const vf = vx * fx + vy * fy + vz * fz, vs = vx * sx + vy * sy + vz * sz, cap = N * C.grip * GRIP[surf[i]] * (front ? 1 : C.tail), al = Math.abs(Math.atan2(vs, Math.abs(vf) + 0.8)) / C.peak, lat = al < 1 ? al * (2 - al) : 1 - (1 - C.slide) * clamp((al - 1) / 2.5, 0, 1);
    const halt = Math.abs(vf) * still; let along = drive * m * (front ? C.front : 1 - C.front) / 2 - Math.sign(vf) * Math.min(halt, (stop * (front ? 0.3 : 0.2) + roll / 4) * m), room = 1, turn = 0;
    if (!front && cmd.hand) { along = -Math.sign(vf) * Math.min(halt, cap * DRIVE.hand); room = DRIVE.handHold; turn = -1; }
    else { const left = Math.max(cap * 0.4, Math.sqrt(Math.max(0, cap * cap * (1 - lat * lat * 0.7)))); if (Math.abs(along) > left) { turn = clamp(Math.abs(along) / Math.max(left, 1) - 1, 0, 0.6) * Math.sign(along); along = Math.sign(along) * left; } room = Math.sqrt(Math.max(0.35, 1 - (along / Math.max(cap, 1)) ** 2)); }
    const across = -Math.sign(vs) * Math.min(Math.abs(vs) * still, cap * lat * room); slip = Math.max(slip, clamp((al - 1.1) / 1.6, 0, 1) * clamp((av + Math.abs(vs)) / 6, 0, 1), turn < 0 ? clamp(av / 8, 0, 1) * -turn : turn * 1.2); v.spin[i] += h * (turn === -1 ? 0 : vf / S.wheelR + turn * 14);
    const nX = nx * N, nY = ny * N, nZ = nz * N, aX = fx * along, aY = fy * along, aZ = fz * along, cX = sx * across, cY = sy * across, cZ = sz * across; Fx += nX + aX + cX; Fy += nY + aY + cY; Fz += nZ + aZ + cZ;
    // seen from the centre of gravity. Cornering and braking press a little higher up than the road, which keeps it from tipping over
    const e = B.cg * C.dive, o = B.cg * C.lean, ex = rx + A.ux * e, ey = ry + A.uy * e, ez = rz + A.uz * e, ox = rx + A.ux * o, oy = ry + A.uy * o, oz = rz + A.uz * o;
    Mx += ry * nZ - rz * nY + ey * aZ - ez * aY + oy * cZ - oz * cY; My += rz * nX - rx * nZ + ez * aX - ex * aZ + oz * cX - ox * cZ; Mz += rx * nY - ry * nX + ex * aY - ey * aX + ox * cY - oy * cX;
  }
  if (on > 1) { // help: turn at the rate the front wheels ask for, and stop a slide before it becomes a spin
    const spin = v.wx * A.ux + v.wy * A.uy + v.wz * A.uz, reach = mu0 * G / Math.max(av, 3) * 1.1, ask = -clamp(sp * Math.tan(v.steer) / L, -reach, reach), over = Math.abs(drift) - DRIVE.spin; let q = (ask - spin) * DRIVE.yaw * clamp(av / 3, 0, 1) * (cmd.hand ? 0.12 : 1); if (over > 0 && sp > 2) q += -Math.sign(drift) * over * DRIVE.spinK - spin * 0.8; q *= B.iy; Mx += A.ux * q; My += A.uy * q; Mz += A.uz * q;
  } else if (!on && !v.scrape) { // in the air: slower tumbling, wheels down
    const q = DRIVE.air, up = A.uy > -0.3 ? DRIVE.level : 0, a = (v.wx * A.rx + v.wy * A.ry + v.wz * A.rz) * q * B.ix, b = (v.wx * A.bx + v.wy * A.by + v.wz * A.bz) * q * B.iz; Mx -= A.rx * a + A.bx * b + A.uz * up * B.ix; My -= A.ry * a + A.by * b; Mz -= A.rz * a + A.bz * b - A.ux * up * B.ix;
  }
  v.vel.x += Fx / m * h; v.vel.y += Fy / m * h; v.vel.z += Fz / m * h; twist(v, B, Mx * h, My * h, Mz * h); const fade = 1 - 0.25 * h; v.wx *= fade; v.wy *= fade; v.wz *= fade;
  if (on === 4 && av < 0.3 && gas < 0.03 && !back) { const q = 1 - 10 * h; v.vel.x *= q; v.vel.z *= q; v.wx *= q; v.wy *= q; v.wz *= q; if (A.uy > 0.8 && v.vel.x * v.vel.x + v.vel.z * v.vel.z < 0.015) v.vel.x = v.vel.z = 0; } // comes to a stop for good, also on a slope
  if (on) v.pace += (ground / on - v.pace) * Math.min(1, h * 2.5); v.on = on; v.air = on || v.scrape ? 0 : v.air + h; v.speed = sp; v.skid += ((on ? slip : 0) - v.skid) * Math.min(1, h * 12);
  // revs, for the sound
  const band = C.top / 5; if (av > band * v.gear * 1.02 && v.gear < 5 && on) v.gear++; else if (v.gear > 1 && av < band * (v.gear - 1) * 0.86) v.gear--; const lo = v.gear > 1 ? band * (v.gear - 1) * 0.62 : 0, rev = !cmd.manned || dead ? 0 : on ? clamp(0.2 + 0.75 * (av - lo) / (band * v.gear - lo) + (gas > 0.5 ? slip * 0.2 : 0), 0.14, 1) : 0.4 + gas * 0.55; v.rpm += (rev - v.rpm) * Math.min(1, h * 11);
}
