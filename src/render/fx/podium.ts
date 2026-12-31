// The end of a match, seen: the camera swings round to the front of whoever is left and stays with them, or rises over the place where the player went out.
// cameras.ts works out the usual view first and hands the camera over here, so it always starts from the picture that was on screen. Every number is on a spring: a change of plan halfway never jumps.
import * as THREE from 'three';
import { EYE } from '../../shared/constants.ts';
import { moonAt, sunAt } from '../../shared/daynight.js';
import { clamp, lerp, smooth, v3, wrapAngle } from '../../shared/math.ts';
import type { MatchState, Pawn, RayHit, World } from '../../shared/types.ts';
import { rayHit } from '../../sim/vehicleHits.ts';
import type { Match } from '../../sim/match.ts';
import type { Leaves } from '../motion/leaves.ts';
import { ease, ease5, near, spring, springTo } from '../motion/ease.ts';

/** What the page and the picture tell each other. The page writes the first four, the camera the rest. */
export const podium = {
  /** share of the picture's width that the page covers on the left: the person moves to the middle of what is left */ left: 0,
  /** 1 while the big title stands at the bottom: the person moves up */ low: 0,
  /** paper and flares */ party: false, /** no swing and no drift: the view is simply there */ calm: false,
  /** 0 nothing, 1 somebody won, 2 the player is out */ mode: 0 as 0 | 1 | 2, x: 0, y: 0, z: 0, /** 0..1 how far in, for the light */ on: 0,
};

/** Metres, radians, 1/s. r: how far away, h: how high the camera stands over the feet, look: what it looks at over the feet, eye: from where the way is felt, tall: metres of the picture's height at the person */
const VIEW = {
  foot: { r: 3.5, h: 1.2, look: 0.98, eye: 1.5, tall: 2.35 }, swim: { r: 3.5, h: 0.95, look: 0.12, eye: 0.5, tall: 2.1 }, seat: { r: 6.4, h: 2.1, look: 0.95, eye: 1.7, tall: 3.7 },
  air: { r: 7, h: 1.6, look: 2.2, eye: 1, tall: 7.5 }, out: { r: 4.6, h: 2.9, look: 0.25, eye: 0.95, tall: 3.4 },
};
const SWING = 1.65 /* how fast it swings round */, DRIFT = 0.1 /* rad/s once it is there */, WIDEST = 1.05 /* rad to each side of the front */, WALL = 0.2, PULL = 6 /* m/s at which it comes in for a wall that will be in the way soon */, CELL = 0.05 /* rad between the directions that are felt ahead */, GROUND = 0.4, FOV = [30, 62] as const, SPOTS = 24;

export interface Podium { /** true while it has the camera */ update(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, X: number, Y: number, Z: number, dt: number, free: boolean, snap: boolean): boolean; reset(): void }
export function createPodium(world: World, leaves: Leaves): Podium {
  const o = v3(), d = v3(), sun = [0, 0, 0], hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, SIGHT = { sight: true }, room = new Float64Array(SPOTS), worth = new Float64Array(SPOTS), from = new THREE.Quaternion(), to = new THREE.Quaternion(), turn = new THREE.Euler(0, 0, 0, 'YXZ');
  const ang = spring(), rad = spring(3), high = spring(1.5), look = spring(1), tall = spring(2.4), arm = spring(1), lift = spring(), lens = spring(60), left = spring(), low = spring(), offX = spring(), offY = spring(), offZ = spring();
  let who = -1, mode: 0 | 1 | 2 = 0, t = 0, goal = 0, mid = 0, half = 0, phase = 0, along = 0, state = '', next = 0, wait = 0, held = 0, lx = 0, ly = 0, lz = 0, vx = 0, vy = 0, vz = 0, still = true;
  const viewOf = (p: Pawn) => p.state === 'dead' ? VIEW.out : p.state === 'swim' ? VIEW.swim : p.state === 'vehicle' ? VIEW.seat : p.state === 'ground' ? VIEW.foot : VIEW.air;

  /** free way from the person's head towards a place round them, as a share of the whole way. n: 1 ray, or 5 about as thick as the picture is */
  function way(a: number, r: number, h: number, eye: number, n: number, m: MatchState | null): number {
    const wx = Math.sin(a) * r, wy = h - eye, wz = Math.cos(a) * r, L = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1; d.x = wx / L; d.y = wy / L; d.z = wz / L; let best = L; const sx = Math.cos(a), sz = -Math.sin(a), px = lx + offX.x, py = ly + offY.x + eye, pz = lz + offZ.x;
    for (let i = 0; i < n; i++) { const s = i === 1 ? 0.16 : i === 2 ? -0.16 : 0, u = i === 3 ? 0.12 : i === 4 ? -0.12 : 0; o.x = px + sx * s; o.y = py + u; o.z = pz + sz * s; if (world.raycast(o, d, best + WALL, hit, SIGHT)) best = Math.max(0, Math.min(best, hit.t - WALL)); }
    if (m) best = Math.min(best, Math.max(0, rayHit(m as Match, px, py, pz, d.x, d.y, d.z, best + WALL) - WALL)); return best / L;
  }
  /** share of someone lying on the ground that can be seen from a place: the middle of them and both ends */
  function bare(x: number, y: number, z: number, yaw: number): number {
    let n = 0; for (let i = -1; i < 2; i++) { o.x = lx - Math.sin(yaw) * 0.6 * i; o.y = ly + 0.3; o.z = lz - Math.cos(yaw) * 0.6 * i; const dx = x - o.x, dy = y - o.y, dz = z - o.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; d.x = dx / L; d.y = dy / L; d.z = dz / L; if (!world.raycast(o, d, L, hit, SIGHT)) n += i ? 0.25 : 0.5; } return n;
  }
  /** how much room there is on one side, and how good the picture would be from there */
  function judge(i: number, m: MatchState, me: Pawn) {
    const v = viewOf(me), a = i / SPOTS * Math.PI * 2, front = me.yaw + Math.PI; const cars = me.state === 'vehicle' ? null : m; let k = Math.min(way(a - 0.09, v.r, v.h, v.eye, 1, cars), way(a, v.r, v.h, v.eye, 5, cars), way(a + 0.09, v.r, v.h, v.eye, 1, cars)); const r = v.r * k, low = v.eye + (v.h - v.eye) * k, x = lx + Math.sin(a) * r, y = ly + v.h, z = lz + Math.cos(a) * r; if (leaves.inside(x, y, z, 0.3)) k *= 0.4; else k *= 1 - 0.5 * leaves.along(lx, ly + v.eye, lz, x, y, z, 0.1, 6);
    room[i] = k; const back = way(a + Math.PI, 12, v.eye, v.eye, 1, null), l = Math.hypot(sun[0], sun[2]) || 1, lit = (Math.sin(a) * sun[0] + Math.cos(a) * sun[2]) / l; worth[i] = mode === 2 ? k + 0.35 * Math.cos(a - ang.x) + 1.2 * bare(x, ly + low, z, me.body) : 2.1 * smooth(0.1, 0.8, k) + 0.8 * Math.cos(a - front) + 0.22 * lit + 0.25 * back;
  }
  const at = (a: number) => ((Math.round(a / (Math.PI * 2) * SPOTS) % SPOTS) + SPOTS) % SPOTS;
  /** picks the side to look from, the way round to it, and how far it may drift there */
  function plan(me: Pawn) {
    let best = 0, top = -9; for (let i = 0; i < SPOTS; i++) { const w = worth[i] - 0.5 * Math.max(0, 1 - Math.min(room[(i + 1) % SPOTS], room[(i + SPOTS - 1) % SPOTS])); if (w > top) { top = w; best = i; } }
    const a = best / SPOTS * Math.PI * 2; let turnBy = wrapAngle(a - ang.x); { const other = turnBy - Math.sign(turnBy || 1) * Math.PI * 2, blocked = (by: number) => { let s = 0; for (let i = 1; i <= 8; i++) s += 1 - room[at(ang.x + by * i / 8)]; return s / 8; }; if (mode === 1 && Math.abs(other) < 4.4 && blocked(other) + 0.25 * Math.abs(other) < blocked(turnBy) + 0.25 * Math.abs(turnBy)) turnBy = other; } goal = ang.x + turnBy;
    const front = me.yaw + Math.PI, step = Math.PI * 2 / SPOTS; let p = 0, n = 0; const fine = (i: number, b: number) => room[((i % SPOTS) + SPOTS) % SPOTS] > 0.72 && (mode === 2 || Math.abs(wrapAngle(b - front)) < WIDEST + 0.3); while (p * step < WIDEST && fine(best + p + 1, a + (p + 1) * step)) p++; while (n * step < WIDEST && fine(best - n - 1, a - (n + 1) * step)) n++; p = Math.max(0, p - 0.7); n = Math.max(0, n - 0.7);
    mid = (p - n) / 2 * step; half = Math.max(0.05, (p + n) / 2 * step); phase = Math.asin(clamp(-mid / half, -1, 1)); if (Math.cos(phase) * (p - n) < 0) phase = Math.PI - phase; along = 0;
  }
  function begin(cam: THREE.PerspectiveCamera, m: MatchState, me: Pawn, snap: boolean) {
    const v = viewOf(me); if (m.hour > 5.4 && m.hour < 19.6) sunAt(m.hour, sun); else moonAt(m.hour, sun); t = 0; from.copy(cam.quaternion); state = me.state; wait = 1.5; const dx = cam.position.x - lx, dz = cam.position.z - lz, r = Math.hypot(dx, dz); ang.x = r > 0.3 ? Math.atan2(dx, dz) : me.yaw; ang.v = 0; rad.x = r; rad.v = 0; high.x = cam.position.y - ly; high.v = 0; look.x = v.look; look.v = 0; tall.x = v.tall; tall.v = 0; lens.x = cam.fov; lens.v = 0; arm.x = 1; arm.v = 0; lift.x = lift.v = 0; held = 0;
    for (let i = 0; i < SPOTS; i++) judge(i, m, me); plan(me); still = podium.calm; if (snap || still) { ang.x = goal; rad.x = v.r; high.x = v.h; t = 9; arm.x = clamp(way(goal, v.r, v.h, v.eye, 5, null), 0, 1); lens.x = 0; left.x = podium.left; low.x = podium.low; left.v = low.v = 0; }
  }
  return {
    reset() { who = -1; mode = 0; podium.mode = 0; podium.on = 0; podium.left = podium.low = 0; podium.party = false; left.x = left.v = low.x = low.v = 0; },
    update(cam, m, me, X, Y, Z, dt, free, snap) {
      const want: 0 | 1 | 2 = me.state === 'plane' ? 0 : me.state === 'dead' ? 2 : m.phase === 'over' && m.winner === me.id ? 1 : 0;
      // ---- the person: followed exactly, except that a sudden change of place or of speed is made up for gradually
      const first = who !== me.id || snap; if (first) { who = me.id; lx = X; ly = Y; lz = Z; vx = vy = vz = 0; offX.x = offY.x = offZ.x = offX.v = offY.v = offZ.v = 0; if (mode) snap = true; mode = 0; }
      if (dt > 0) {
        const mx = X - lx, my = Y - ly, mz = Z - lz, far = Math.hypot(mx, my, mz); lx = X; ly = Y; lz = Z; if (far > 0.35 + Math.hypot(vx, vy, vz) * dt * 2.5) { if (far < 12) { offX.x -= mx; offY.x -= my; offZ.x -= mz; } } else { const k = 1 - Math.exp(-30 * dt), ax = (mx / dt - vx) * k, ay = (my / dt - vy) * k, az = (mz / dt - vz) * k; vx += ax; vy += ay; vz += az; if (mode) { offX.v -= ax; offY.v -= ay; offZ.v -= az; } }
        springTo(offX, 0, 5, dt); springTo(offY, 0, 6, dt); springTo(offZ, 0, 5, dt);
      }
      if (want !== mode) { if (!want) { mode = 0; } else if (free || snap) { mode = want; begin(cam, m, me, snap); } }
      springTo(left, podium.left, 4.2, dt); springTo(low, podium.low, 4.2, dt); podium.mode = mode; podium.on = mode ? near(podium.on, 1, 1.6, dt) : 0; podium.x = lx + offX.x; podium.y = ly + offY.x; podium.z = lz + offZ.x;
      if (!mode) { if (left.x > 0.002) { turn.setFromQuaternion(cam.quaternion); turn.y += Math.atan(left.x * Math.tan(cam.fov * Math.PI / 360) * cam.aspect); cam.quaternion.setFromEuler(turn); } return false; }
      const v = viewOf(me); t += dt; wait -= dt;
      // ---- plans are made again when they get up, get out, land, or something comes between
      for (let n = 0; n < 2; n++) { judge(next, m, me); next = (next + 1) % SPOTS; } if (me.state !== state) { state = me.state; for (let i = 0; i < SPOTS; i++) judge(i, m, me); plan(me); wait = 1.5; } else if (wait < 0 && mode === 1) { let best = 0; for (let i = 0; i < SPOTS; i++) if (worth[i] > worth[best]) best = i; if (room[at(ang.x)] < 0.5 && worth[best] > worth[at(ang.x)] + 0.5) { plan(me); wait = 1.5; } }
      if (!still) along += dt * ease((t - 1.1) / 1.6); const a = goal + mid + half * Math.sin(phase + along * Math.min(0.5, DRIFT / half)), away = mode === 2 ? 1 + 0.45 * ease(t / 16) : 1 + 0.07 * (1 - ease(t / 9)), W = mode === 2 ? 1.1 : SWING;
      springTo(ang, a, W, dt); springTo(rad, v.r * away, W * 1.15, dt); springTo(high, v.h * (mode === 2 ? away : 1), W, dt); springTo(look, v.look, 2.4, dt); springTo(tall, v.tall * away, 2.4, dt);
      // ---- nothing between the person and the camera. Walls on the way round are seen beforehand, so it comes in for them at an even speed
      const eye = me.state === 'ground' ? Math.min(v.eye, EYE[me.stance] + 0.05) : v.eye, cars = me.state === 'vehicle' ? null : m, turned = Math.sign(ang.v || 1), long = Math.hypot(rad.x, high.x - eye) || 1, slope = PULL / long / Math.max(0.05, Math.abs(ang.v)), cell = Math.floor(ang.x * turned / CELL), clear = way(ang.x, rad.x, high.x, eye, 1, cars); let aim = clear; for (let i = 0; i < 16; i++) { const c = (cell + i) * CELL, by = Math.max(0, c - ang.x * turned - CELL); if (by * slope < aim) aim = Math.min(aim, way(c * turned, rad.x, high.x, eye, 5, cars) + by * slope); } if (aim < 0.8 && t > 2.4 && Math.abs(ang.v) < 0.3 && wait < 0) { phase = Math.PI - phase - along * Math.min(0.5, DRIFT / half); along = 0; wait = 2.5; } /* something is coming: it drifts back the other way */ if (aim < arm.x) held = 0.25; else held -= dt; if (aim < arm.x || held <= 0) springTo(arm, aim, aim < arm.x ? 24 : 2.6, dt); else arm.v *= Math.exp(-8 * dt); if (arm.x > clear) { arm.x = clear; arm.v = Math.min(0, arm.v); }
      const px = podium.x, py = podium.y, pz = podium.z, cx = px + Math.sin(ang.x) * rad.x * arm.x, cz = pz + Math.cos(ang.x) * rad.x * arm.x; let cy = py + eye + (high.x - eye) * arm.x; const floor = Math.max(world.floor(cx, cy, cz, 0.3), world.waterLevel(cx, cz)); springTo(lift, Math.max(0, floor + GROUND - cy), 9, dt); cy = Math.max(cy + lift.x, floor + 0.14);
      // ---- look at them, a little to the side of them while a page is open. Close by, at the head and shoulders
      const dist = Math.hypot(cx - px, cy - py - look.x, cz - pz), close = me.state === 'ground' ? 1 - smooth(1.1, 2.9, dist) : 0, ty = py + lerp(look.x, eye - 0.12, close), size = lerp(tall.x, 1.25, close), fov = clamp(Math.atan(size / 2 / Math.max(0.3, dist)) * 360 / Math.PI, FOV[0], FOV[1]); if (lens.x < 1) { lens.x = fov; lens.v = 0; } springTo(lens, fov, 3.4, dt);
      const hx = px - cx, hy = ty - cy, hz = pz - cz, flat = Math.hypot(hx, hz), half2 = Math.tan(lens.x * Math.PI / 360); turn.set(Math.atan2(hy, flat) - Math.atan(low.x * 0.26 * half2), Math.atan2(-hx, -hz) + Math.atan(left.x * half2 * cam.aspect), 0); to.setFromEuler(turn); cam.position.set(cx, cy, cz); if (t < 1.3) cam.quaternion.copy(from).slerp(to, ease5(t / 1.3)); else cam.quaternion.copy(to);
      if (Math.abs(cam.fov - lens.x) > 1e-4) { cam.fov = lens.x; cam.updateProjectionMatrix(); } return true;
    },
  };
}
