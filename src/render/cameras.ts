// The camera. On foot, swimming and watching others: over the shoulder or through the eyes, gliding between the two. Scopes that magnify are looked through from the eye in both.
// Two promises: the view turns in the same picture as the stick, and the middle of the picture is where a shot goes (yaw + kickYaw, pitch + kickPitch), wherever the camera itself stands.
import * as THREE from 'three';
import { EYE } from '../shared/constants.ts';
import { clamp, dirFrom, lerp, smooth, v3 } from '../shared/math.ts';
import type { MatchState, Pawn, PawnState, RayHit, World } from '../shared/types.ts';
import type { Settings } from '../shared/view.ts';
import { eyeHeight, weaponOf } from '../sim/body.ts';
import { swept, sweepPawns } from '../sim/hitbox.ts';
import { rayHit } from '../sim/vehicleHits.ts';
import type { Match } from '../sim/match.ts';
import { tuned } from '../sim/weaponStats.ts';
import { createDriveCamera } from './driveCamera.ts';
import { createPodium } from './fx/podium.ts';
import { leavesOf } from './motion/leaves.ts';
import { between, betweenAngle, bump, ease, near, setStepped, spring, springTo, stepped, toward } from './motion/ease.ts';

export interface CameraRig {
  /** true while the camera is in the head of the person: the own body is not drawn, the arms are. Setting it says which view is wished for */ firstPerson: boolean;
  /** magnification of the sight in use, else 1. Follows `ads`; the field of view always matches it */ zoom: number; /** how the followed person is drawn, for the checks */ readonly body: typeof ownBody;
  update(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, alpha: number, dt: number, s: Settings): void; reset(): void;
}
/** Where the camera stands behind someone: metres back, to the right and up from the eyes, height of the eyes over the feet, and whether looking through the eyes is possible. */
export interface View { back: number; right: number; up: number; eye: number; first: boolean }
/** How the followed person should be drawn: 0 not at all .. 1 solid. They thin out when the camera comes too close. Read by characters.ts */
export const ownBody = { id: -1, solid: 1, /** the camera is in the head only because of a scope: from third person, so no arms are shown */ borrowed: false };
/** Uniform for anything drawn that people and shots pass through (leaves): the head of the followed person, and 1 while the camera looks at them from outside. See-through paint thins out what is near the line from the camera to there. */
export const seeThrough = { value: new THREE.Vector4() };

const NEAR_WALL = 0.16 /* m kept between camera and wall */, REST = { back: 2.7, right: 0.52, up: 0.16 }, SIDE = 0.16 /* m more to the side */, TIGHT = { back: 1.45, right: 0.46, up: 0.1 } /* aiming */;
/** The view when a wall is right behind: comes in between these distances from the head, and stands so far back at most, to the right and up; m kept to the wall behind. */
const CLOSE = { from: 0.5, to: 1.15, back: 0.5, right: 0.26, up: 0.2, wall: 0.07 };
/** Views by state. Plane, freefall and chute are plain follow cameras; the one for driving is in driveCamera.ts. Every number is eased, so switching never jumps. */
const VIEWS: Record<Exclude<PawnState, 'ground'>, View> = {
  swim: { back: 3, right: 0.35, up: 0.45, eye: EYE.swim, first: true },
  plane: { back: 24, right: 0, up: 5, eye: 2, first: false },
  freefall: { back: 4.6, right: 0, up: 0.9, eye: 1, first: false },
  chute: { back: 7.5, right: 0, up: 1.6, eye: 1.6, first: false },
  vehicle: { back: 6.2, right: 0, up: 1.5, eye: 1.2, first: true },
  dead: { back: 3, right: 0.2, up: 0.7, eye: 0.6, first: false },
};

/** Other places behind the shoulder, tried when the usual one is blocked by walls or leaves: times the distance, times the shoulder (-1 is the left one), metres down, and how much better one must be to be taken. */
const PLACES = [[1, 1, 0, 0], [1, 1, 0.5, 0.12], [0.55, 1, 0, 0.26], [0.55, 1, 0.42, 0.3], [1, -1, 0, 0.42], [0.6, -1, 0.35, 0.55]] as const;

/** whiskers: angle to both sides in radians, and how little a wall there matters */
const FEEL = [[0.07, 0.12], [0.16, 0.34], [0.3, 0.62], [0.5, 0.88]] as const;

export function createCameraRig(world: World): CameraRig {
  const leaves = leavesOf(world.trees), drive = createDriveCamera(world), end = createPodium(world, leaves), cost = new Float64Array(PLACES.length);
  const hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, SIGHT = { sight: true }, o = v3(), d = v3(), aim = v3(), more = v3(), look = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), tgt = new THREE.Vector3(), view: View = { ...VIEWS.swim };
  const yaw = stepped(), pitch = stepped(), kickYaw = stepped(), kickPitch = stepped(), ads = stepped(), eye = spring(1.65), back = spring(REST.back), right = spring(REST.right), up = spring(REST.up), dip = spring(), wide = spring(), roll = spring(), arm = spring(1);
  let wish = false, who = -1, tick = -1, inEyes = 0, aimed = 0, mag = 1, glass = 0, held = 0, offY = 0, slope = 0, lastY = 0, ground = true, wet = false, fallV = 0, inv = 0.02, rollSide = 1, side = 0, spot = 0, turnOf = 0, settled = 0;

  /** free way from a point along a direction, felt for with a bundle of rays about as thick as the corners of the picture */
  function free(x: number, y: number, z: number, dx: number, dy: number, dz: number, len: number, r: number): number {
    let best = len; const h = Math.hypot(dx, dz) || 1, sx = -dz / h, sz = dx / h, ux = -dy * dx / h, uy = h, uz = -dy * dz / h;
    for (let i = 0; i < (r > 0 ? 5 : 1); i++) { const a = i === 1 ? r : i === 2 ? -r : 0, b = i === 3 ? r : i === 4 ? -r : 0; o.x = x + sx * a + ux * b; o.y = y + uy * b; o.z = z + sz * a + uz * b; d.x = dx; d.y = dy; d.z = dz; if (world.raycast(o, d, best + NEAR_WALL, hit, SIGHT)) best = Math.max(0, Math.min(best, hit.t - NEAR_WALL)); }
    return best;
  }
  /** how far out the shoulder can go before a wall beside it would fill the picture */
  const shoulder = (X: number, y: number, Z: number, rx: number, rz: number, w: number) => { const n = Math.sign(w) || 1, a = Math.abs(w); return a < 0.01 ? 0 : Math.min(a, Math.max(0, free(X, y, Z, rx * n, 0, rz * n, a + SIDE, 0) - SIDE)) * n; };
  /** how bad a place is: the part of the way back that walls take, and the part that is among leaves */
  function judge(q: number, X: number, y: number, Z: number, rx: number, rz: number, ax: number, ay: number, az: number) {
    const [b, side, down, extra] = PLACES[q], w = view.right * side, r = shoulder(X, y, Z, rx, rz, w), up = view.up - down, L = view.back * b, qx = rx * r - ax * L, qy = up - ay * L, qz = rz * r - az * L, l = Math.hypot(qx, qy, qz), f = free(X, y, Z, qx / l, qy / l, qz / l, l, 0.13) / l;
    const x1 = X + qx * f, y1 = y + qy * f, z1 = Z + qz * f; cost[q] = 1 - Math.min(1, f * L / Math.min(view.back, 1.9)) + (Math.abs(w) - Math.abs(r)) * 0.8 + leaves.along(X, y, Z, x1, y1, z1, 0.22, 7) * 0.9 + (leaves.inside(x1, y1, z1, 0.3) ? 0.35 : 0) + extra;
  }
  const rig = {
    zoom: 1, body: ownBody,
    get firstPerson() { return inEyes > 0.92; },
    // asking for what is already wished means the button was pressed again while gliding: turn round
    set firstPerson(v: boolean) { wish = who >= 0 && v === wish && v !== inEyes > 0.92 ? !v : v; },
    reset() { who = -1; tick = -1; rig.zoom = 1; ownBody.id = -1; end.reset(); },
    update(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, a: number, dt: number, s: Settings) {
      const X = lerp(me.prev.x, me.pos.x, a), Y = lerp(me.prev.y, me.pos.y, a), Z = lerp(me.prev.z, me.pos.z, a), snap = who !== me.id, fresh = m.tick !== tick, i = me.intent; tick = m.tick;
      if (snap) { who = me.id; setStepped(yaw, i.yaw); setStepped(pitch, i.pitch); setStepped(kickYaw, me.kickYaw); setStepped(kickPitch, me.kickPitch); setStepped(ads, me.ads); offY = slope = 0; lastY = Y; ground = me.grounded; fallV = 0; }
      // your own look is shown at once, that of others between two steps
      const kY = between(kickYaw, me.kickYaw, fresh, a), kP = between(kickPitch, me.kickPitch, fresh, a); let vy = betweenAngle(yaw, i.yaw, fresh, a), vp = between(pitch, i.pitch, fresh, a); if (me.isPlayer) { vy = i.yaw; vp = i.pitch; } vp = clamp(vp, -1.5, 1.5);

      // ---- aiming: the magnification follows the sights
      const w = me.state === 'ground' ? weaponOf(me) : null, now = between(ads, me.ads, fresh, a), t = w ? tuned(w) : null, scoped = !!w?.attach.sight && w.attach.sight !== 'reddot';
      aimed = snap ? now : Math.abs(now - aimed) > dt * 9 ? toward(aimed, now, dt * 9) : now; if (t && now > 0) { mag = t.sight; glass = scoped ? 1 : 0; } else if (aimed <= 0) { mag = 1; glass = 0; }
      const e = ease(aimed), through = glass * smooth(0.12, 0.84, aimed);

      // ---- where they are looked at from
      const roll01 = me.move.k === 'roll' ? clamp((me.move.t - (1 - a) / 60) / Math.max(0.1, me.move.total), 0, 1) : 0, tuck = me.move.k === 'roll' ? bump(0, 0.34, 0.5, 1, roll01) : 0;
      if (me.state === 'ground') { const low = me.stance === 'prone' ? 0.42 : me.stance === 'crouch' ? 0.1 : 0; view.back = lerp(REST.back + (i.sprint && !me.ads ? 0.25 : 0), TIGHT.back, e); view.right = lerp(REST.right, TIGHT.right, e); view.up = lerp(REST.up + low, TIGHT.up + low * 0.6, e); view.eye = me.move.k === 'roll' ? 0.72 : EYE[me.stance]; view.first = true; }
      else Object.assign(view, VIEWS[me.state]);
      const goal = wish && view.first && !(m.phase === 'over' && m.winner === me.id) ? 1 : 0; if (snap) { inEyes = goal; eye.x = view.eye; back.x = view.back; right.x = view.right; up.x = view.up; spot = 0; side = view.right; eye.v = back.v = right.v = up.v = dip.x = dip.v = wide.x = wide.v = roll.x = roll.v = 0; held = 0; inv = 0.02; glide = goal; }
      glide = toward(glide, goal, dt / 0.3); inEyes = 1 - (1 - ease(glide)) * (1 - through);
      springTo(eye, view.eye, me.state !== 'ground' ? 8 : me.move.k === 'roll' ? 16 : me.stance === 'prone' || eye.x < 0.7 ? 9 : 17, dt); const cosY = Math.cos(vy), sinY = Math.sin(vy);
      // a better place behind the shoulder? Two are looked at in every picture, and one is only taken when it stays better for a moment
      if (me.state === 'ground' && inEyes < 0.9) {
        dirFrom(vy, vp, aim); const gx = aim.x, gy = aim.y, gz = aim.z; for (let n = snap ? PLACES.length : 2; n > 0; n--) { turnOf = (turnOf + 1) % PLACES.length; judge(turnOf, X, Y + eye.x, Z, cosY, -sinY, gx, gy, gz); } let best = 0; for (let q = 1; q < PLACES.length; q++) if (cost[q] < cost[best]) best = q;
        if (best !== spot && cost[best] < cost[spot] - 0.08) { if ((settled += dt) > 0.12 || snap) { spot = best; settled = 0; } } else settled = 0;
      } else spot = 0;
      { const [b, side, down] = PLACES[spot], soft = spot || settled ? 7 : 13; springTo(back, view.back * b, 13, dt); springTo(right, view.right * side, side < 0 || right.x < 0 ? 8 : 13, dt); springTo(up, view.up - down, soft, dt); }

      // ---- stairs and slopes: sudden changes of height are spread out, a steady climb is followed without lag
      if (dt > 0) {
        const dy = Y - lastY; lastY = Y; if (wet !== (me.state === 'swim')) { wet = !wet; if (!snap && Math.abs(dy) > 0.12 && Math.abs(dy) < 1.5) eye.x -= dy - me.vel.y * dt; slope = 0; } /* in the water the origin is another point of the body: the eye stays where it is */ else if (Math.abs(dy) > 1.5) offY = slope = 0; else if (me.grounded && ground && me.move.k !== 'vault') { slope = near(slope, dy / dt, 9, dt); offY = clamp(offY + slope * dt - dy, -0.3, 0.3); } else { if (me.grounded && !ground) springKick(fallV); slope = 0; } offY = near(offY, 0, 7, dt); if (!me.grounded) fallV = Math.min(0, me.vel.y); ground = me.grounded;
      }
      springTo(dip, 0, 13, dt); const feet = Y + offY + dip.x, eyeY = feet + eye.x;
      if (me.move.k === 'roll' && roll01 < 0.1) rollSide = Math.sin(vy - me.move.yaw) > 0.2 ? -1 : 1; springTo(roll, tuck * rollSide * -0.13, 18, dt);

      // ---- over the shoulder, with nothing in between
      dirFrom(vy, vp, aim); const rx = Math.cos(vy), rz = -Math.sin(vy), ax = aim.x, ay = aim.y, az = aim.z; let cx = X, cy = eyeY, cz = Z;
      if (inEyes < 0.999) {
        // everything is felt from the middle of the head, which is never closer to a wall than people are wide. First out to the shoulder, then along the line from the head to the camera
        const base = eyeY - tuck * 0.12, r = side = near(side, shoulder(X, base, Z, rx, rz, right.x), snap ? 1e9 : 22, dt || 1), L = back.x, qx = rx * r - ax * L, qy = up.x - ay * L, qz = rz * r - az * L, want = Math.hypot(qx, qy, qz), lx = qx / want, ly = qy / want, lz = qz / want, hard = free(X, base, Z, lx, ly, lz, want, 0); let soft = hard < want * 0.3 ? hard : free(X, base, Z, lx, ly, lz, hard, 0.12);
        // whiskers to both sides: a wall that is about to come between draws the camera in beforehand
        for (let q = 0; q < 8; q++) { const g = FEEL[q >> 1][0], n = q & 1 ? -g : g, c = Math.cos(n), k = Math.sin(n), h = free(X, base, Z, lx * c + lz * k, ly, lz * c - lx * k, want, 0); soft = Math.min(soft, lerp(h, want, FEEL[q >> 1][1])); }
        for (let q = 3; q <= 10; q++) { const l = want * q / 10; if (l > soft) break; if (leaves.inside(X + lx * l, base + ly * l, Z + lz * l, 0.2)) { soft = Math.min(soft, Math.max(0.75, l - 0.25)); break; } }
        const to = clamp(soft / want, 0, 1); if (snap) { arm.x = to; arm.v = 0; } if (to < arm.x) held = 0.15; else held -= dt; if (to < arm.x || held <= 0) springTo(arm, to, to < arm.x ? 21 : 4.5, dt); else arm.v *= 0.8; if (arm.x > hard / want) { arm.x = hard / want; arm.v = Math.min(0, arm.v); } const pull = arm.x;
        const b = want * pull; cx = X + lx * b; cy = base + ly * b; cz = Z + lz * b;
        // no room behind: a close view past the head, further out and up instead of straight into the neck. A wall behind the camera may be nearer than one beside it, it is never in the picture
        const near1 = 1 - smooth(CLOSE.from, CLOSE.to, b); let mr = 0, mu = 0, mb = 0;
        if (near1 > 0) { const out = shoulder(X, base, Z, rx, rz, CLOSE.right * (right.x < 0 ? -1 : 1)), L2 = Math.max(b, Math.min(CLOSE.back, free(X, base, Z, -ax, 0, -az, CLOSE.back, 0) + NEAR_WALL - CLOSE.wall)); mr = (out - r * pull) * near1; mu = (CLOSE.up - ay * L2 * 0.5 - ly * b) * near1; mb = (L2 - L * pull) * near1; }
        const q = snap ? 1 : 1 - Math.exp(-16 * dt); more.x += (mr - more.x) * q; more.y += (mu - more.y) * q; more.z += (mb - more.z) * q;
        if (near1 > 0 || Math.abs(more.x) + Math.abs(more.y) + Math.abs(more.z) > 0.002) { const x = cx + rx * more.x - ax * more.z - X, y = cy + more.y - base, z = cz + rz * more.x - az * more.z - Z, l = Math.hypot(x, y, z) || 1, f = Math.min(1, (free(X, base, Z, x / l, y / l, z / l, l, 0) + NEAR_WALL - CLOSE.wall) / l); cx = X + x * f; cy = base + y * f; cz = Z + z * f; }
      } else { arm.x = 1; arm.v = 0; }
      cam.position.set(lerp(cx, X, inEyes), lerp(cy, eyeY, inEyes), lerp(cz, Z, inEyes)); if (me.state !== 'vehicle') drive.clear(cam, m, a, dt, 1 - inEyes, -1, snap); // never inside a car beside you

      // ---- look at the point a shot would reach, as seen from the true eye. The distance is eased, not the direction: turning is never late
      dirFrom(vy + kY, vp + kP, aim); const sy = Y + (me.state === 'ground' ? eyeHeight(me) : eye.x), most = lerp(0.55, 0.1, inEyes); o.x = X; o.y = sy; o.z = Z; let far = 400, someone = false; if (me.state === 'ground' && !roll01) { if (world.raycast(o, aim, far, hit, SIGHT)) far = hit.t; if (sweepPawns(m as Match, X, sy, Z, aim.x, aim.y, aim.z, far, me.id)) { far = swept.t; someone = true; } const car = rayHit(m as Match, X, sy, Z, aim.x, aim.y, aim.z, far); if (car < far) { far = car; someone = true; } }
      const q = Math.min(most, 1 / Math.max(0.5, far)); inv = snap ? q : Math.min(most, near(inv, q, someone ? 20 : 10, dt)); const D = 1 / inv; tgt.set(X + aim.x * D, sy + aim.y * D, Z + aim.z * D); look.lookAt(cam.position, tgt, UP); cam.quaternion.setFromRotationMatrix(look); if (Math.abs(roll.x) > 1e-4) cam.rotateZ(roll.x * lerp(0.35, 1, inEyes)); drive.update(cam, m, me, a, dt, vy, vp, inEyes, snap); // takes over while driving, and on the way in and out

      // ---- lens
      rig.zoom = Math.pow(1 + (mag - 1) * lerp(0.8, 1, Math.max(glass, inEyes)), e); springTo(wide, i.sprint && me.ads < 0.05 && me.grounded && Math.hypot(me.vel.x, me.vel.z) > 5 ? 0.05 : 0, 7, dt);
      const fov = Math.atan(Math.tan(s.fov * Math.PI / 360) * (1 + wide.x + drive.wide) / rig.zoom) * 360 / Math.PI; if (Math.abs(cam.fov - fov) > 1e-4) { cam.fov = fov; cam.updateProjectionMatrix(); }
      // ---- the match is over for them, won or lost: podium.ts takes over, once the camera is out of the head
      const ending = end.update(cam, m, me, X, Y, Z, dt, inEyes < 0.02, snap);
      const near2 = Math.hypot(cam.position.x - X, cam.position.y - eyeY, cam.position.z - Z); seeThrough.value.set(X, eyeY, Z, (ending || me.state === 'ground' || me.state === 'swim') && inEyes < 0.5 ? 1 : 0); ownBody.id = me.id; ownBody.borrowed = glide < 0.5; ownBody.solid = me.state === 'ground' || me.state === 'swim' ? smooth(0.2, 0.27, near2) : 1;
    },
  };
  let glide = 0;
  /** knees give when they land: small, and gone within a third of a second */
  function springKick(v: number) { if (v < -2) dip.v = Math.max(-1.9, dip.v + (v + 1) * 0.22); }
  return rig;
}
