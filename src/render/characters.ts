// Everyone on the island: which of them are drawn, how carefully, and what they carry. The figures are in models/people.ts, how they move in models/pose.ts.
import * as THREE from 'three';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { MatchState, Pawn, World } from '../shared/types.ts';
import type { AttachmentId, WeaponId } from '../shared/items.ts';
import { WEAPONS } from '../shared/items.ts';
import { clamp, lerp, type Vec3 } from '../shared/math.ts';
import { EYE } from '../shared/constants.ts';
import { B, canopyGeo, personGeo } from './models/people.ts';
import { coloursOf, kitOf } from './models/units.ts';
import { Crowd, ROW, RigTexture, rigMaterials } from './models/rig.ts';
import { betweenAngle, setStepped, stepped } from './motion/ease.ts';
import { advance, aroundOf, at, gunOf, newAround, newRig, poseOf, type Rig } from './models/pose.ts';
import { CYLINDER, WEAPON_SHAPE, attachmentFar, attachmentGeo, mountOf, muzzleZ, weaponFar, weaponParts, weaponPlain } from './models/weapons.ts';
import { itemGeo } from './models/loot.ts';
import { Batch } from './models/batch.ts';
import { fromRowsAt, newPlace, vehiclePlace } from './models/frames.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
import { PAINT } from './look/materials.ts';
import { cabinShown, planePlace, planeSeat } from './aircraft.ts';
import { ownBody } from './cameras.ts';
import { blow } from './motion/wind.ts';

const MAX = 64, FINE = 16 /* m, times the zoom: weapons and what else they carry are drawn from a few blocks further away than this */, MOST = 4 /* so many in full detail at once: when more are close, full detail ends just before the next one */, AIMED = 1.5, AIM_FOR = 0.1 /* s: whoever is in the middle of the picture for the second time has full detail for the first time longer, whatever the crowd */, NEAR = 30, MID = 110 /* m, times the zoom: the detailed figure inside the first, the middle one inside the second, the plain one beyond */, SLACK = 1.07 /* changes back only when this much closer, so that nobody flickers between two */, SIGHT = 900, SIGHT_AIR = 3000 /* m, times the zoom: too small to see beyond this, on foot and under a parachute */, SHADOW = 65 /* m from the middle of the shadow map */, AHEAD = 26 /* m: that middle lies this far ahead of you, as in main.ts */, FADE_AT = 5, GONE = 6.4 /* seconds after someone is out */;
/** how the weapons that are not in use hang: turn (rows of three) and place on the back, then the holster */
const BACK = [[0, 0.857, 0.515, 0, 0.515, -0.857, -1, 0, 0], [0, -0.857, -0.515, 0, 0.515, -0.857, 1, 0, 0]] as const, LEG = [1, 0, 0, 0, 0, 1, 0, -1, 0] as const, DEPTH = [0.185, 0.3, 0.355, 0.4];
let rigs: Rig[] = [], people: Pawn[] = [], root = new Float32Array(MAX * 3), shownFirst = -1, muzzleOf: ((o: Vec3) => boolean) | null = null;
/** first person draws its own arms: where its muzzle is */
export const setOwnMuzzle = (f: ((o: Vec3) => boolean) | null) => { muzzleOf = f; };
/** the bones of someone as last posed, for the checks */
export const rigOf = (id: number) => rigs[id];
const ready = (id: number) => { const r = rigs[id]; return r && r.seen >= 0 && people[id] && people[id].state !== 'dead' ? r : null; };
const put = (o: Vec3, id: number, q: ArrayLike<number>) => { o.x = q[0] + root[id * 3]; o.y = q[1] + root[id * 3 + 1]; o.z = q[2] + root[id * 3 + 2]; return o; };
/** End of the barrel of the weapon someone holds, as drawn. Without one, a point in front of the chest. */
export function muzzlePosition(id: number, o: Vec3): Vec3 {
  if (id === shownFirst && muzzleOf && muzzleOf(o)) return o; const p = people[id], r = ready(id), g = p && gunOf(p); if (r && g && r.armed && r.seen < 3) { const s = WEAPON_SHAPE[g.id]; return put(o, id, at(r.gun, 0, s.muzzle[0], s.muzzle[1], muzzleZ(g))); }
  if (!p) { o.x = o.y = o.z = 0; return o; } const c = Math.cos(p.pitch), h = p.state === 'swim' ? EYE.swim : EYE[p.stance]; o.x = p.pos.x - Math.sin(p.yaw) * c * 0.6; o.y = p.pos.y + h - 0.1 + Math.sin(p.pitch) * 0.6; o.z = p.pos.z - Math.cos(p.yaw) * c * 0.6; return o;
}
/** Middle of the head, as drawn. */
export function headPosition(id: number, o: Vec3): Vec3 { const r = ready(id), p = people[id]; if (r && r.seen < 3) return put(o, id, at(r.m, B.head * 12, 0, 0.17, -0.01)); if (p) { o.x = p.pos.x; o.y = p.pos.y + (p.state === 'swim' ? EYE.swim : EYE[p.stance]); o.z = p.pos.z; } return o; }
/** Middle of a hand, side 1 right, -1 left. */
export function handPosition(id: number, side: 1 | -1, o: Vec3): Vec3 { const r = ready(id), p = people[id]; if (r && r.seen < 3) return put(o, id, at(r.m, (side > 0 ? B.haR : B.haL) * 12, -side * 0.02, -0.075, 0)); if (p) { o.x = p.pos.x; o.y = p.pos.y + 1.1; o.z = p.pos.z; } return o; }
/** where cases fly out of the weapon someone holds */
export function ejectPosition(id: number, o: Vec3): Vec3 { const r = ready(id), p = people[id], g = p && gunOf(p); if (r && g && r.armed && r.seen < 3) { const e = WEAPON_SHAPE[g.id].eject; return put(o, id, at(r.gun, 0, e[0], e[1], e[2])); } return muzzlePosition(id, o); }

const HAND_ITEMS = ['frag', 'smoke', 'bandage', 'medkit', 'drink', 'syringe'] as const;
export function createCharacters(stage: Stage, world: World): Layer {
  const tex = new RigTexture(MAX), mats = rigMaterials(tex), middle = personGeo('mid'), hi = new Crowd(personGeo('near'), MAX, mats, false), mid = new Crowd(middle, MAX, mats, false), lo = new Crowd(personGeo('far'), MAX, mats, false), cast = new Crowd(middle, MAX, mats, true) /* only throws shadows */, sails = new Crowd(canopyGeo(), MAX, mats, true), level = new Uint8Array(MAX); const nearest = new Float64Array(MOST + 1), looked = new Float32Array(MAX), held = new Float32Array(MAX), farWas = new Float32Array(MAX); nearest.fill(1e9); let near = NEAR, nowWas = -1, ahead = 1e9, front = -1, apart = 0, full = 0, slack = SLACK as number /* someone in full detail keeps it a little further out, unless there are too many */, frontWas = -1, frontFor = 0;
  const arms = new Batch([...WEAPONS.flatMap(id => [[id, weaponPlain(id)], [id + ' far', weaponFar(id)], [id + '+', weaponPlain(id, true)], [id + '+ far', weaponFar(id, true)]] as [string, THREE.BufferGeometry][]), ...(['reddot', 'scope2', 'scope4', 'scope8', 'suppressor', 'compensator', 'grip'] as AttachmentId[]).flatMap(id => [[id, attachmentGeo(id, false)], [id + ' far', attachmentFar(id)]] as [string, THREE.BufferGeometry][]), ...HAND_ITEMS.flatMap(id => { const g = itemGeo(id); g.computeBoundingBox(); const y = -g.boundingBox!.max.y * 0.5; return [[id, g.translate(0, y, 0)], [id + ' far', itemGeo(id, true).translate(0, y, 0)]] as [string, THREE.BufferGeometry][]; })], 256);
  arms.mesh.castShadow = arms.mesh.receiveShadow = true; stage.scene.add(hi.mesh, mid.mesh, lo.mesh, cast.mesh, sails.mesh, arms.mesh);
  const keys = new Map<string, number>(); for (const id of WEAPONS) { keys.set(id, arms.key(id)); keys.set(id + '+', arms.key(id + '+')); } for (const id of ['reddot', 'scope2', 'scope4', 'scope8', 'suppressor', 'compensator', 'grip', ...HAND_ITEMS]) keys.set(id, arms.key(id)); const extKey = new Map(WEAPONS.map(id => [id, arms.key(id + '+')]));
  /* the simple version of a model comes right after it in the batch */ let less = 0; const fine = new Uint8Array(MAX); const w = newAround(), kit = { a: 0, b: 0 }, place = newPlace(), seat = { x: 0, y: 0, z: 0, yaw: 0 }, R = new Float64Array(9), m16 = new Float32Array(16), fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), dressed = new Int32Array(MAX).fill(-1); let tick = 0, simTick = -1;
  // turns between two steps of the simulation
  const yaws = Array.from({ length: MAX }, () => stepped()), pitches = Array.from({ length: MAX }, () => stepped()), bodies = Array.from({ length: MAX }, () => stepped()), hurtAt = new Float64Array(MAX).fill(-99), busyT = new Float64Array(MAX), busyWas = new Float64Array(MAX), busyK: string[] = new Array(MAX).fill(''); w.ground = (x, y, z) => world.floor(x, y, z, 0.05); const ground = w.ground;
  rigs = Array.from({ length: MAX }, (_, i) => newRig(i));

  const clad = { inv: null as unknown as Pawn['inv'], skin: 0, state: 'ground' as Pawn['state'] }, lost = new Float32Array(12);
  /** the weapon of someone who went down so many seconds ago: slips out of the hands, turns on its side as it falls, and lies there */
  function fallen(r: Rig, out: number, x: number, y: number, z: number) {
    const m = r.gun; let bx = m[2], bz = m[10], l = Math.sqrt(bx * bx + bz * bz); if (l < 0.05) { bx = 0; bz = 1; l = 1; } bx /= l; bz /= l; const sx = bz, sz = -bx;   // flat on the ground: which way the barrel points, and to its right
    if (r.lostY !== r.lostY) r.lostY = ground(x + m[3] + sx * 0.3, y + 0.6, z + m[11] + sz * 0.3) - y + 0.035; const T = Math.sqrt(2 * Math.max(0.05, m[7] - r.lostY) / 9.8), u = Math.min(1, out / T), s = u * u * (3 - 2 * u);
    let zx = lerp(m[2], bx, s), zy = lerp(m[6], 0, s), zz = lerp(m[10], bz, s), k = 1 / Math.sqrt(zx * zx + zy * zy + zz * zz); zx *= k; zy *= k; zz *= k; let yx = lerp(m[1], sx, s), yy = lerp(m[5], 0, s), yz = lerp(m[9], sz, s); const d = yx * zx + yy * zy + yz * zz; yx -= d * zx; yy -= d * zy; yz -= d * zz; k = 1 / Math.max(1e-4, Math.sqrt(yx * yx + yy * yy + yz * yz)); yx *= k; yy *= k; yz *= k;
    lost[0] = yy * zz - yz * zy; lost[4] = yz * zx - yx * zz; lost[8] = yx * zy - yy * zx; lost[1] = yx; lost[5] = yy; lost[9] = yz; lost[2] = zx; lost[6] = zy; lost[10] = zz; lost[3] = m[3] + sx * 0.3 * u; lost[7] = lerp(m[7], r.lostY, u * u); lost[11] = m[11] + sz * 0.3 * u; return lost;
  }
  function weapon(g: { id: WeaponId; attach: Partial<Record<string, AttachmentId>> }, m: Float32Array, i: number, x: number, y: number, z: number, px: number, py: number, pz: number, t: readonly number[] | null, close: boolean) {
    arms.put((g.attach.mag ? extKey.get(g.id)! : keys.get(g.id)!) + less, fromRowsAt(m, i, x, y, z, px, py, pz, t, 1, m16)); if (!close) return;
    for (const slot of FITTED) { const a = g.attach[slot]; if (!a) continue; const [ax, ay, az] = mountOf(g.id, a); let qx = ax, qy = ay, qz = az; if (t) { qx = t[0] * ax + t[1] * ay + t[2] * az; qy = t[3] * ax + t[4] * ay + t[5] * az; qz = t[6] * ax + t[7] * ay + t[8] * az; } arms.put(keys.get(a)! + less, fromRowsAt(m, i, x, y, z, px + qx, py + qy, pz + qz, t, 1, m16)); }
  }
  return {
    reset(m) { simTick = m.tick; nowWas = -1; for (const p of m.pawns) { if (p.id >= MAX) continue; setStepped(yaws[p.id], p.yaw); setStepped(pitches[p.id], p.pitch); setStepped(bodies[p.id], p.body); } hurtAt.fill(-99); rigs = Array.from({ length: MAX }, (_, i) => newRig(i)); dressed.fill(-1); people = m.pawns; },
    update(f: Frame) {
      blow(f); const M: MatchState = f.match, cam = stage.camera, all = people = M.pawns, a = f.alpha, D = tex.data; tick++; const fresh = M.tick !== simTick; simTick = M.tick; w.back = (1 - a) / 60; hi.begin(); mid.begin(); lo.begin(); cast.begin(); sails.begin(); arms.begin(); fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      w.t = f.t; w.now = M.time - (1 - a) / 60; const past = nowWas < 0 ? f.dt : clamp(w.now - nowWas, 0, 0.4) /* what the match moved on, which is not the time of the picture when it runs faster, slower or stutters */; nowWas = w.now; w.jumpOpen = M.plane.jumpOpen; const ex = cam.position.x, ey = cam.position.y, ez = cam.position.z, wide = Math.tan(cam.fov * Math.PI / 360) / 0.6, inside = M.plane.active && M.plane.purpose === 'drop' && cabinShown(f); shownFirst = f.firstPerson && f.me ? f.me.id : -1; if (inside) planePlace(f); let up = false; const e16 = cam.matrixWorld.elements, fl = Math.hypot(e16[8], e16[10]) || 1, mid0 = f.me ?? null, sx = (mid0 ? mid0.pos.x : ex) - e16[8] / fl * (mid0 ? AHEAD : 40), sz = (mid0 ? mid0.pos.z : ez) - e16[10] / fl * (mid0 ? AHEAD : 40);
      for (let i = 0; i < all.length && i < MAX; i++) {
        const p = all[i], r = rigs[i], out = w.now - p.diedAt; if (p.state !== 'dead') { r.worn = p.inv; r.lost = r.armed && r.seen >= 0 && p.held >= 0 && p.held < 3 ? p.held : -1; r.lostY = NaN; } const you = p.isPlayer && p.state === 'ground'; w.yaw = betweenAngle(yaws[i], p.yaw, fresh, a); w.pitch = betweenAngle(pitches[i], p.pitch + p.kickPitch, fresh, a); w.body = betweenAngle(bodies[i], p.body, fresh, a); if (fresh) { const q = p.busy, t = q.k === 'none' ? 0 : q.t; busyWas[i] = q.k === busyK[i] && t >= busyT[i] ? busyT[i] : Math.max(0, t - 1 / 60); busyT[i] = t; busyK[i] = q.k; } w.busy = lerp(busyWas[i], busyT[i], a); if (you) { w.yaw = p.intent.yaw; w.pitch += clamp(p.intent.pitch, -1.5, 1.5) - p.pitch; } if (r.seen >= 0) r.seen++; if (p.state === 'dead' && out > GONE) { r.seen = -1; continue; } if (p.state === 'plane' && !inside) { r.seen = -1; continue; }
        let x = lerp(p.prev.x, p.pos.x, a), y = lerp(p.prev.y, p.pos.y, a), z = lerp(p.prev.z, p.pos.z, a), sit = false;
        if (p.state === 'plane') { const q = planePlace(f), s = planeSeat(i, seat), c = Math.cos(s.yaw), n = Math.sin(s.yaw), r9 = q.r; x = q.x + r9[0] * s.x + r9[1] * s.y + r9[2] * s.z; y = q.y + r9[3] * s.x + r9[4] * s.y + r9[5] * s.z; z = q.z + r9[6] * s.x + r9[7] * s.y + r9[8] * s.z; for (let k = 0; k < 9; k += 3) { R[k] = r9[k] * c - r9[k + 2] * n; R[k + 1] = r9[k + 1]; R[k + 2] = r9[k] * n + r9[k + 2] * c; } sit = true; }
        else if (p.state === 'vehicle' && p.vehicle >= 0) { const v = M.vehicles[p.vehicle]?.id === p.vehicle ? M.vehicles[p.vehicle] : M.vehicles.find(q => q.id === p.vehicle); if (v) { const s = VEHICLE_SHAPE[v.kind], q = vehiclePlace(v, a, place), r9 = q.r; x = q.x + r9[0] * s.seat.x + r9[1] * s.seat.y + r9[2] * s.seat.z; y = q.y + r9[3] * s.seat.x + r9[4] * s.seat.y + r9[5] * s.seat.z; z = q.z + r9[6] * s.seat.x + r9[7] * s.seat.y + r9[8] * s.seat.z; for (let k = 0; k < 9; k++) R[k] = r9[k]; w.wheelX = s.helm.x - s.seat.x; w.wheelY = s.helm.y - s.seat.y - 0.57; w.wheelZ = s.helm.z - s.seat.z; w.wheelR = s.helm.r; w.steer = v.steer; w.seatYaw = Math.atan2(r9[2], r9[8]); sit = true; } }
        w.x = x; w.y = y; w.z = z; if (!sit) { const c = Math.cos(w.yaw), s = Math.sin(w.yaw); R[0] = c; R[1] = 0; R[2] = s; R[3] = 0; R[4] = 1; R[5] = 0; R[6] = -s; R[7] = 0; R[8] = c; }
        const o = i * 3; root[o] = x; root[o + 1] = y; root[o + 2] = z; const dx = x - ex, dy = y + 0.9 - ey, dz = z - ez, d = Math.sqrt(dx * dx + dy * dy + dz * dz), far = d * wide, sail = p.state === 'chute' || r.chute > 0; const self = i === shownFirst && p.state !== 'dead'; if (self && p.state !== 'ground') { r.lastX = x; r.lastZ = z; r.seen = r.key = -1; continue; }
        ball.center.set(x, y + (sail ? 3.6 : 0.9), z); ball.radius = sail ? 6 : 1.7; const seen = !self && far < (sail || p.state === 'freefall' ? SIGHT_AIR : SIGHT) && fr.intersectsSphere(ball), shade = (x - sx) * (x - sx) + (z - sz) * (z - sz) < SHADOW * SHADOW && p.state !== 'plane'; if (!seen && !shade) { r.lastX = x; r.lastZ = z; r.seen = r.key = -1; continue; }
        if (seen) { let c = far; for (let k = 0; k <= MOST; k++) if (c < nearest[k]) { const o = nearest[k]; nearest[k] = c; c = o; } const along = -(dx * e16[8] + dy * e16[9] + dz * e16[10]); if (along > 0 && along < ahead && d * d - along * along < (0.7 + along * 0.008) ** 2) { ahead = along; front = i; } } looked[i] -= f.dt; if (looked[i] > 0 && seen && far > near) apart++; held[i] -= f.dt; if (Math.abs(far - farWas[i]) > 3) held[i] = 0; farWas[i] = far; /* the picture jumped to another place: the right level at once */ if (r.seen < 0) level[i] = 9; const keep = level[i] < 9 && held[i] > 0, lvWas = level[i], lv = level[i] = keep ? lvWas : far < (looked[i] > 0 ? NEAR : near) * (level[i] === 0 ? slack : 1) ? 0 : far < MID * (level[i] <= 1 ? SLACK : 1) ? 1 : 2, close = lv === 0; if (close && seen) full++; if (lv !== lvWas) held[i] = lvWas === 9 ? 0 : 1.2 /* s: no second change straight after one, except just after coming into view, when the limit for this crowd is not known yet */; const every = !seen ? 3 : far < 55 ? 1 : far < 130 ? 2 : 4; pending[i] += past;
        if (r.seen >= 0 && ((r.key === 8 || r.key === 9) && p.state !== 'vehicle' && p.state !== 'plane' || (x - r.lastX) ** 2 + (y - r.lastY) ** 2 + (z - r.lastZ) ** 2 > (1.2 + (p.state === 'ground' || p.state === 'swim' ? 14 : 75) * pending[i]) ** 2)) { r.seen = r.key = -1; } /* put somewhere else, or out of a seat: begins anew there */ if (r.seen < 0 || every === 1 || (tick + i) % every === 0) {
          const dt = r.seen < 0 ? 0 : pending[i]; pending[i] = 0; w.dt = dt; w.far = far > 70; w.ground = close ? ground : null; advance(r, p, x - r.lastX, z - r.lastZ, dt, w); r.lastX = x; r.lastZ = z;
          // hit: which way it throws them, seen from themselves
          if (p.lastHurt !== hurtAt[i]) { hurtAt[i] = p.lastHurt; const q = all[p.lastHurtBy]; r.hx = r.hz = 0; if (q && q !== p) { const hx = x - q.pos.x, hz = z - q.pos.z, l = Math.hypot(hx, hz) || 1, c = Math.cos(w.yaw), n = Math.sin(w.yaw); r.hx = (hx * c - hz * n) / l; r.hz = (hx * n + hz * c) / l; } }
          poseOf(r, p, w, R); r.seen = 0; D.set(r.m, i * ROW * 4); up = true;
        }
        if (dressed[i] !== p.skin) { dressed[i] = p.skin; tex.colours(i, coloursOf(p.skin)); }
        const inv = p.state === 'dead' && r.worn || p.inv; clad.inv = inv; clad.skin = p.skin; clad.state = p.state; kitOf(clad, kit); const solid = p.state === 'dead' ? 1 - clamp((out - FADE_AT) / (GONE - FADE_AT), 0, 1) : i === ownBody.id ? ownBody.solid : 1; tex.place(i, x, y, z, solid, kit.a, kit.b); if (seen) (close ? hi : lv === 1 ? mid : lo).put(i); if (shade) cast.shadow(i); if (sail) sails.put(i);
        // what they carry
        if (self || far > 150 || p.state === 'plane' || solid < 0.6) continue; fine[i] = far < FINE * (fine[i] ? 1.07 : 1) ? 1 : 0; less = 1 - fine[i]; const g = gunOf(p); if (p.state === 'dead') { const q = r.lost >= 0 ? inv.weapons[r.lost] : null; if (q) weapon(q, fallen(r, Math.max(0, out), x, y, z), 0, x, y, z, 0, 0, 0, null, far < 45); } else if (r.armed && g) { weapon(g, r.gun, 0, x, y, z, 0, 0, 0, null, far < 45); }
        else if (r.item === 1) { const t = p.busy.k === 'throw' ? p.busy.t / Math.max(0.05, p.busy.total) : 0; if (t < 0.62) arms.put(keys.get(p.busy.k === 'throw' && p.busy.id === 'smoke' || p.held === 4 ? 'smoke' : 'frag')! + less, fromRowsAt(r.m, B.haR * 12, x, y, z, -0.034, -0.082, 0, HELD, 1, m16)); }
        else if (r.item === 2 && p.busy.k === 'heal' && p.busy.id && keys.has(p.busy.id)) arms.put(keys.get(p.busy.id)! + less, fromRowsAt(r.m, (p.busy.id === 'medkit' ? B.haL : B.haR) * 12, x, y, z, p.busy.id === 'medkit' ? 0.12 : -0.034, -0.085, p.busy.id === 'medkit' ? -0.06 : 0, HELD, p.busy.id === 'medkit' ? 0.8 : 1, m16));
        if (far > 80) continue; const out3 = p.state === 'freefall' || p.state === 'chute' ? 3 : inv.pack ? +inv.pack[4] : 0; let n = 0;
        for (let s = 0; s < 3; s++) { const q = inv.weapons[s as 0 | 1 | 2]; if (!q || (p.state === 'dead' ? s === r.lost : r.armed && s === p.held)) continue; if (WEAPON_SHAPE[q.id].hold === 'pistol') { weapon(q, r.m, B.thR * 12, x, y, z, 0.118, -0.06, 0.01, LEG, false); continue; } const long = WEAPON_SHAPE[q.id].muzzle[2] < -0.5, z0 = (out3 ? DEPTH[out3] : inv.vest ? DEPTH[0] + 0.03 * +inv.vest.id[4] - 0.02 : DEPTH[0]) + n * 0.05; weapon(q, r.m, B.chest * 12, x, y, z, n ? -0.05 : 0.05, long ? 0.16 : 0.2, z0, BACK[n % 2], far < 25); n++; }
      }
      if (up || hi.n + mid.n + lo.n > 0) tex.tex.needsUpdate = true; { const to = Math.min(NEAR, nearest[Math.max(1, MOST - apart)] * 0.97) /* whoever is looked at from further away takes one of the places */; near = to < near ? to : Math.min(to, near + f.dt * 4); nearest.fill(1e9); frontFor = front === frontWas ? frontFor + f.dt : 0; if (front >= 0 && frontFor >= AIM_FOR) looked[front] = AIMED; frontWas = front; front = -1; ahead = 1e9; apart = 0; slack = full > MOST ? 1 : SLACK; full = 0; } hi.end(); mid.end(); lo.end(); cast.end(); sails.end(); arms.end();
    },
  };
}
const FITTED = ['sight', 'muzzle', 'grip'] as const, HELD = [1, 0, 0, 0, 0, 1, 0, -1, 0] as const, pending = new Float32Array(MAX);


/** One figure on a stand, for the menus: put `object` in a scene of the game's stage. outfit: as Pawn.skin. It stands at the origin, 1.8 m high, and looks along -z. */
export function createPortrait(_stage: Stage): { object: THREE.Object3D; set(outfit: number, weapon?: WeaponId): void; update(dt: number, t: number): void } {
  const object = new THREE.Group(), tex = new RigTexture(1), one = new Crowd(personGeo(true), 1, rigMaterials(tex), true), w = newAround(), I = [1, 0, 0, 0, 1, 0, 0, 0, 1], kit = { a: 0, b: 0 }, gun = new THREE.Group(), parts = [0, 1, 2].map(() => new THREE.Mesh(new THREE.BufferGeometry(), PAINT)), rig = newRig(0); object.add(one.mesh, gun); gun.matrixAutoUpdate = false; for (const m of parts) { m.castShadow = m.receiveShadow = true; m.visible = false; gun.add(m); }
  const inv = { weapons: [null, null, null] as (Pawn['inv']['weapons'][0])[], vest: null, helmet: null, pack: null }, p = { id: 0, skin: 0, state: 'ground', stance: 'stand', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, body: 0, grounded: true, ads: 0, kickPitch: 0, kickYaw: 0, lastShot: -99, diedAt: 0, held: -1, vehicle: -1, busy: { k: 'none' }, intent: { mx: 0, mz: 0, fire: false, sprint: false }, inv } as unknown as Pawn;
  const update = (dt: number, t: number) => { w.t = w.now = t; w.dt = dt; aroundOf(w, p); advance(rig, p, 0, 0, dt, w); poseOf(rig, p, w, I); tex.data.set(rig.m); kitOf(p, kit); tex.place(0, 0, 0, 0, 1, kit.a, kit.b); tex.tex.needsUpdate = true; one.begin(); one.put(0); one.end(); const g = rig.gun; gun.visible = rig.armed; gun.matrix.set(g[0], g[1], g[2], g[3], g[4], g[5], g[6], g[7], g[8], g[9], g[10], g[11], 0, 0, 0, 1); gun.matrixWorldNeedsUpdate = true; };
  const set = (outfit: number, weapon: WeaponId = 'falcon') => { p.skin = outfit; tex.colours(0, coloursOf(outfit)); inv.weapons[0] = { id: weapon, mag: 1, attach: {}, mode: 'single' }; p.held = 0; const g = weaponParts(weapon); [g.body, g.act, g.mag].forEach((q, i) => { parts[i].visible = !!q; if (q) parts[i].geometry = q; }); if (weapon === 'bulldog') parts[1].position.set(...CYLINDER); else parts[1].position.set(0, 0, 0); update(0, w.t); };
  set(0); return { object, set, update };
}
