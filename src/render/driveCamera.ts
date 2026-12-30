// The camera of someone driving: from behind, with some weight to it, or through the driver's eyes. cameras.ts works out the view on foot first and hands the camera over here, which also makes the way in and out one smooth movement.
// The view turns with the stick in the same picture; only the place of the camera is on springs. It never shakes.
import * as THREE from 'three';
import { clamp, dirFrom, lerp, smooth, v3 } from '../shared/math.ts';
import type { MatchState, Pawn, RayHit, World } from '../shared/types.ts';
import { newPlace, vehiclePlace } from './models/frames.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
import { near, spring, springTo } from './motion/ease.ts';

/** Metres and seconds. */
const VIEW = { up: 0.4 /* above the point it looks past */, far: 1.3 /* further back at full speed */, at: 28 /* m/s that is full speed */, wide: 0.09 /* wider lens then */, surge: 0.045 /* m closer for each m/s2 of braking */, most: 0.7, slope: 0.55 /* share of hills it follows */, wall: 0.22, ground: 0.55, glide: 0.55 /* s to get in or out */, over: 0.28, beside: 0.75 /* the view stays this far above a vehicle it comes over, and starts to rise this far beside it */, roll: 0.5 /* share of the leaning of the car seen from inside */ };
export interface DriveCamera { /** lifts the camera over any vehicle it would be in, except number `own` */ clear(cam: THREE.PerspectiveCamera, m: MatchState, alpha: number, dt: number, share: number, own: number, snap: boolean): void; /** how much wider the lens is, as a share */ wide: number; /** after the view on foot is worked out. inEyes: 0 from behind .. 1 through the eyes */ update(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, alpha: number, dt: number, yaw: number, pitch: number, inEyes: number, snap: boolean): void }

export function createDriveCamera(world: World): DriveCamera {
  const place = newPlace(), o = v3(), d = v3(), aim = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, SIGHT = { sight: true }, UP = new THREE.Vector3(0, 1, 0), look = new THREE.Matrix4(), tgt = new THREE.Vector3(), zero = new THREE.Vector3(), eyeQ = new THREE.Quaternion();
  const lastP = new THREE.Vector3(), lastQ = new THREE.Quaternion(), speed = new THREE.Vector3(), from = new THREE.Vector3(), fromV = new THREE.Vector3(), fromQ = new THREE.Quaternion(), height = spring(), surge = spring(), back = spring(), tilt = spring(), lean = spring(), arm = spring(1), rise = spring(), P2 = newPlace(), SKY = v3(0, 1, 0);
  let was = false, blend = 1, id = -1, v0 = 0, tick = -1, pull = 0, held = 0;
  function free(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number): number {
    let best = len; const h = Math.hypot(dx, dz) || 1, sx = -dz / h, sz = dx / h; d.x = dx; d.y = dy; d.z = dz;
    for (let i = 0; i < 5; i++) { const a = i === 1 ? 0.2 : i === 2 ? -0.2 : 0, b = i === 3 ? 0.14 : i === 4 ? -0.14 : 0; o.x = x + sx * a; o.y = y + b; o.z = z + sz * a; if (world.raycast(o, d, best + VIEW.wall, hit, SIGHT)) best = Math.max(0, hit.t - VIEW.wall); } return best;
  }
  const rig: DriveCamera = {
    wide: 0,
    clear(cam, m, a, dt, share, own, snap) {
      const c = cam.position; let up = 0; for (let i = 0; i < m.vehicles.length && share > 0; i++) {
        const v = m.vehicles[i]; if (v.id === own || Math.abs(v.pos.x - c.x) > 5 || Math.abs(v.pos.z - c.z) > 5 || Math.abs(v.pos.y - c.y) > 5) continue;
        const S = VEHICLE_SHAPE[v.kind], p = vehiclePlace(v, a, P2), r = p.r, l = Math.hypot(r[2], r[8]), yaw = l > 0.3 ? Math.atan2(r[2], r[8]) : 0, co = Math.cos(yaw), si = Math.sin(yaw), dx = c.x - p.x - r[1] * S.cy, dz = c.z - p.z - r[7] * S.cy, mid = p.y + r[4] * S.cy;
        const ex = Math.abs(r[0] * co - r[6] * si) * S.hx + Math.abs(r[1] * co - r[7] * si) * S.hy, ez = Math.abs(r[0] * si + r[6] * co) * S.hx + Math.abs(r[1] * si + r[7] * co) * S.hy + l * S.hz, ey = Math.abs(r[3]) * S.hx + Math.abs(r[4]) * S.hy + Math.abs(r[5]) * S.hz, far = Math.max(Math.abs(dx * co - dz * si) - ex, Math.abs(dx * si + dz * co) - ez), need = mid + ey + VIEW.over - c.y;
        if (far < VIEW.beside && need > 0 && c.y > mid - ey - 0.4) up = Math.max(up, need * (1 - smooth(0.15, VIEW.beside, far)));
      }
      up *= share; if (up > 0 && world.raycast(o2.copy(c) as any, SKY, up + VIEW.wall, hit, SIGHT)) up = Math.max(0, hit.t - VIEW.wall);
      if (snap) { rise.x = up; rise.v = 0; } else springTo(rise, up, 18, dt); if (rise.x > 1e-4) c.y += rise.x;
    },
    update(cam, m, me, a, dt, yaw, pitch, inEyes, snap) {
      const v = me.state === 'vehicle' ? m.vehicles[me.vehicle] : undefined, on = !!v; if (snap) { was = on; blend = 1; id = -1; }
      if (on !== was) { was = on; blend = 0; from.copy(lastP); fromQ.copy(lastQ); fromV.copy(speed).clampLength(0, 32); }
      if (v) {
        const S = VEHICLE_SHAPE[v.kind], p = vehiclePlace(v, a, place), r = p.r, fresh = id !== v.id; id = v.id;
        // how it speeds up and slows down, from the steps of the simulation
        if (fresh) { v0 = v.speed; pull = 0; tick = m.tick; } else if (m.tick !== tick) { const n = Math.max(1, m.tick - tick); pull += (clamp((v.speed - v0) * 60 / n, -40, 40) - pull) * Math.min(1, n * 0.2); v0 = v.speed; tick = m.tick; }
        const up = r[4] > 0.3 ? 1 : 0, nose = Math.asin(clamp(-r[5], -1, 1)) * up, side = Math.atan2(r[3], Math.max(0.2, r[4])) * up, fast = clamp(Math.abs(v.speed) / VIEW.at, 0, 1), far = S.chase + VIEW.far * fast, y = p.y + S.look.y * (up ? 1 : 0.4);
        if (fresh) { height.x = y; height.v = v.vel.y; back.x = far; tilt.x = nose; lean.x = side; surge.x = 0; arm.x = 1; back.v = tilt.v = lean.v = surge.v = arm.v = 0; } if (Math.abs(height.x - y) > 6) { height.x = y; height.v = 0; }
        springTo(height, y + v.vel.y * 0.12, 15, dt); springTo(back, far, 3, dt); springTo(tilt, nose, 4.5, dt); springTo(lean, side, 9, dt); springTo(surge, clamp(pull * VIEW.surge, -VIEW.most, VIEW.most), 6, dt, 0.8); rig.wide = near(rig.wide, VIEW.wide * smooth(0.2, 1, fast), 3, dt);
        // from behind
        const hill = clamp(pitch + tilt.x * VIEW.slope, -1.35, 0.6), x = p.x, z = p.z, base = Math.min(height.x, y + 0.5); dirFrom(yaw, hill, aim); const L = Math.max(2.5, back.x + surge.x), qx = -aim.x * L, qy = VIEW.up - aim.y * L, qz = -aim.z * L, want = Math.hypot(qx, qy, qz), lx = qx / want, ly = qy / want, lz = qz / want, to = free(x, base, z, lx, ly, lz, want) / want;
        if (to < arm.x) held = 0.3; else held -= dt; if (fresh) arm.x = to; else if (to < arm.x || held <= 0) springTo(arm, to, to < arm.x ? 24 : 3, dt); else arm.v = 0; if (arm.x > to) { arm.x = Math.min(arm.x, to + 0.12); } const b = want * arm.x; let cx = x + lx * b, cy = base + ly * b, cz = z + lz * b; const floor = Math.max(world.floor(cx, cy, cz, 0.3), world.waterLevel(cx, cz)) + VIEW.ground; if (cy < floor) cy = floor;
        tgt.set(aim.x, aim.y, aim.z); look.lookAt(zero, tgt, UP); cam.quaternion.setFromRotationMatrix(look);
        // through the eyes: the head keeps level by itself, but not quite
        if (inEyes > 0) { const e = S.eye, ex = p.x + r[0] * e.x + r[1] * e.y + r[2] * e.z, ey = p.y + r[3] * e.x + r[4] * e.y + r[5] * e.z, ez = p.z + r[6] * e.x + r[7] * e.y + r[8] * e.z, turn = Math.atan2(r[2], r[8]) - yaw; dirFrom(yaw, clamp(pitch + nose * 0.75 * Math.cos(turn), -1.4, 1.4), aim); tgt.set(aim.x, aim.y, aim.z); look.lookAt(zero, tgt, UP); eyeQ.setFromRotationMatrix(look); eyeQ.multiply(tq.setFromAxisAngle(Z, lean.x * VIEW.roll * Math.cos(turn))); cam.quaternion.slerp(eyeQ, inEyes); cx = lerp(cx, ex, inEyes); cy = lerp(cy, ey, inEyes); cz = lerp(cz, ez, inEyes); }
        cam.position.set(cx, cy, cz); rig.clear(cam, m, a, dt, 1 - inEyes, v.id, fresh || snap);
      } else { id = -1; rig.wide = near(rig.wide, 0, 5, dt); if (rig.wide < 1e-4) rig.wide = 0; }
      // in and out: from where the camera was, still moving as it did, over to the new view
      if (blend < 1) { blend = Math.min(1, blend + dt / VIEW.glide); from.addScaledVector(fromV, dt); fromV.multiplyScalar(Math.exp(-5 * dt)); const e = blend * blend * blend * (blend * (6 * blend - 15) + 10); cam.position.lerpVectors(from, cam.position, e); eyeQ.copy(cam.quaternion); cam.quaternion.copy(fromQ).slerp(eyeQ, e); }
      if (dt > 0 && !snap) speed.subVectors(cam.position, lastP).divideScalar(dt); else if (snap) speed.set(0, 0, 0); lastP.copy(cam.position); lastQ.copy(cam.quaternion);
    },
  };
  return rig;
}
const o2 = new THREE.Vector3(), tq = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
