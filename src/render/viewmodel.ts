// First person: your own arms and whatever they hold. Drawn first and in its own thin slice of depth, so nothing in the world ever cuts through it, with a steady field of view of its own.
// The weapons are in models/weapons.ts, what the hands do in models/holds.ts, the arms are those of the figures in models/people.ts.
import * as THREE from 'three';
import './models/debug.ts';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { HEALS, THROWABLES, WEAPONS, type AttachmentId, type AttachSlot, type WeaponId } from '../shared/items.ts';
import { clamp, lerp, smooth, wrapAngle } from '../shared/math.ts';
import { PAINT } from './look/materials.ts';
import { B, armsGeo } from './models/people.ts';
import { coloursOf, kitOf } from './models/units.ts';
import { Crowd, RigTexture, rigMaterials } from './models/rig.ts';
import { armTo, grips as GR, gripsOn, gunOf, mul } from './models/pose.ts';
import { CYLINDER, WEAPON_SHAPE, attachmentGeo, mountOf, muzzleZ, sightLine, weaponParts } from './models/weapons.ts';
import { KICK, handRot, moveOf, newMove, type Rot } from './models/holds.ts';
import { newPlace, vehiclePlace } from './models/frames.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
import { itemGeo } from './models/loot.ts';
import { Shape } from './models/shapes.ts';
import { stepLength } from '../sim/moves.ts';
import { setOwnMuzzle } from './characters.ts';
import { ownBody } from './cameras.ts';
import { Carry } from './motion/turns.ts';
import { bump, near, spring, springTo } from './motion/ease.ts';

/** the arms and the weapon as last drawn, in the space of the camera, for the checks. on: 0 not drawn, 1 a weapon, 2 something else */
export const ownArms = { on: 0, gun: new Float64Array(12), bones: new Float32Array(0) as Float32Array, aim: 0, mode: '' };

const VM_FOV = Math.tan(54 * Math.PI / 360), SLICE = 0.06, SLOTS: readonly AttachSlot[] = ['sight', 'muzzle', 'grip'];
/** the hand that holds something small: fingers forwards and up a little */
const CUP_R = handRot(1, [-0.25, 0.45, -0.85], [-0.9, 0.1, 0.2]), CUP_L = handRot(-1, [0.35, 0.4, -0.85], [0.6, 0.75, 0.1]), FIST_R = handRot(1, [-0.3, 0.25, -0.9], [-0.55, -0.8, 0]), FIST_L = handRot(-1, [0.3, 0.25, -0.9], [0.55, -0.8, 0]);
const euler = (o: Float64Array, rx: number, ry: number, rz: number, x: number, y: number, z: number) => { const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz); o[0] = c * e + d * f * b; o[1] = d * e * b - c * f; o[2] = a * d; o[3] = x; o[4] = a * f; o[5] = a * e; o[6] = -b; o[7] = y; o[8] = c * f * b - d * e; o[9] = d * f + c * e * b; o[10] = a * c; o[11] = z; };

/** the weapon in first person: the usual paint, but it can thin out when an eye goes to a scope */
const SOLID = { value: 1 }, OWN = PAINT.clone(); OWN.onBeforeCompile = s => { s.uniforms.solid = SOLID; s.fragmentShader = 'uniform float solid;\n' + s.fragmentShader.replace('void main() {', 'void main() {\nif (solid < .995) { vec2 fq = floor(mod(gl_FragCoord.xy, 4.)); if (solid < fract((fq.x * 5. + fq.y * 7. + fq.x * fq.y * 3.) / 16.) * .94 + .03) discard; }'); }; OWN.customProgramCacheKey = () => 'own';

export function createViewmodel(stage: Stage, _world: World): Layer {
  const gl = stage.renderer.getContext(), group = new THREE.Group(), gun = new THREE.Group(); stage.camera.add(group); group.add(gun); group.visible = false; gun.matrixAutoUpdate = false; let real = false;
  const thin = () => { if (!real) gl.depthRange(0, SLICE); }, full = () => gl.depthRange(0, 1);
  const dress = <T extends THREE.Mesh>(m: T): T => { m.renderOrder = -5; m.frustumCulled = false; m.receiveShadow = true; m.onBeforeRender = thin; m.onAfterRender = full; return m; }, part = (p: THREE.Object3D = gun) => { const m = dress(new THREE.Mesh(NONE, OWN)); m.visible = false; p.add(m); return m; };
  const body = part(), act = part(), mag = part(), fit = SLOTS.map(() => part()), round = part(group), thing = part(group); round.matrixAutoUpdate = thing.matrixAutoUpdate = false;
  { const k = new Shape(true); k.drum(0.0098, 0.014, 0, 0, 0.026, '#c79a4a', 'z', 12).drum(0.0092, 0.052, 0, 0, -0.006, '#d9573f', 'z', 12); round.geometry = k.finish(); }
  // the figure's arms: a skinned mesh of one person
  const tex = new RigTexture(1), arms = new Crowd(armsGeo(), 1, rigMaterials(tex), false), was = arms.mesh.onBeforeRender; dress(arms.mesh); arms.mesh.onBeforeRender = function (...a) { was.apply(this, a); thin(); }; arms.mesh.castShadow = false; group.add(arms.mesh); const M = ownArms.bones = tex.data;
  // what glows in a sight: a dot, or a cross with a dot
  const lit = new THREE.MeshBasicMaterial({ color: '#ff3a26', toneMapped: false, fog: false }), ink = new THREE.MeshBasicMaterial({ color: '#14110f', fog: false }), dot = dress(new THREE.Mesh(new THREE.CircleGeometry(0.0009, 12), lit)), cross = dress(new THREE.Mesh(crossGeo(), ink)); dot.receiveShadow = cross.receiveShadow = false; dot.renderOrder = -4; cross.renderOrder = -4; gun.add(dot, cross); dot.visible = cross.visible = false;
  for (const id of WEAPONS) { weaponParts(id); weaponParts(id, true, true); } const things = new Map<string, THREE.BufferGeometry>(); for (const id of [...HEALS, ...THROWABLES]) { const g = itemGeo(id, true).clone(); g.computeBoundingBox(); things.set(id, g.translate(0, -(g.boundingBox!.max.y + g.boundingBox!.min.y) / 2, 0)); }

  const mv = newMove(), kit = { a: 0, b: 0 }, sl = { y: 0, eye: 0 }, seat = newPlace(), L = new Float64Array(12), H = new Float64Array(12), G = new Float64Array(12), I = new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]), v = new THREE.Vector3();
  let nowWas = -1, who = -1, skin = -1, shown = '', aim = 0, run = 0, phase = 0, speed = 0, lx = 0, lz = 0, ly = 0, lyaw = 0, lpitch = 0, swx = 0, swy = 0, dip = 0, tilt = 0, mode = '', since = 9, spun = 0, lastShot = -99, armed = false, busyWas = 0, busyIs = 0, busyK = '', tick = -1, shots = 0, fallV = 0, spinNow = false, onGround = true, ph0 = 0;
  // springs: how the weapon trails behind the view, sinks on landing, and is thrown by a shot (back, up, over to a side)
  const lagX = spring(), lagY = spring(), dipS = spring(), kBack = spring(), kUp = spring(), kSide = spring(), leanS = spring(), pushS = spring(), all = [lagX, lagY, dipS, kBack, kUp, kSide, leanS, pushS];

  /** picks the pieces of a weapon. Only when it changes */
  function fitOut(g: NonNullable<ReturnType<typeof gunOf>>) {
    const a = g.attach, key = g.id + (a.sight ?? '') + '/' + (a.muzzle ?? '') + '/' + (a.mag ?? '') + '/' + (a.grip ?? ''); if (key === shown) return; shown = key; const p = weaponParts(g.id, true, !!a.sight); body.geometry = p.body; act.geometry = p.act; const m = a.mag ? p.magExt : p.mag; mag.userData.on = !!m; if (m) mag.geometry = m; body.visible = true;
    SLOTS.forEach((s, i) => { const id = a[s] as AttachmentId | undefined, f = fit[i]; f.visible = !!id; if (id) { f.geometry = attachmentGeo(id, true); f.position.set(...(mountOf(g.id, id) as [number, number, number])); } }); spun = 0;
  }
  const place = (o: THREE.Object3D, x: number, y: number, z: number, r: Rot | null, from: ArrayLike<number> = I, s = 1) => { // something at a point of `from`, turned by r
    const e = o.matrix.elements; for (let i = 0; i < 3; i++) { const a = from[i * 4], b = from[i * 4 + 1], c = from[i * 4 + 2]; for (let j = 0; j < 3; j++) e[j * 4 + i] = (r ? a * r[j] + b * r[3 + j] + c * r[6 + j] : from[i * 4 + j]) * s; e[12 + i] = a * x + b * y + c * z + from[i * 4 + 3]; } e[3] = e[7] = e[11] = 0; e[15] = 1; o.matrixWorldNeedsUpdate = true;
  };
  // when the hands begin something else, or are interrupted, they and the weapon go on from where they are
  const cR = new Carry(), cL = new Carry(), cG = new Carry(); let task = '', gunWas = '', first = false, second = false, left = 0, h1 = 0, part1 = 1, over = 0.2, step = 0;
  const arm = (s: 1 | -1, cx: number, cy: number, cz: number, rot: Rot, from: Float64Array = I, w = 1, ax = 0.19, ay = -0.27, az = 0.05, ex = 0.6, ey = -1, ez = 0.3) => { const c = s > 0 ? cR : cL, u = (s > 0 ? B.uaR : B.uaL) * 12; if (mode === 'drive') { c.forget(); return armTo(M, u, s * ax, ay, az, cx, cy, cz, s * ex, ey, ez, from, rot, w, 0.5); } const q = c.place(cx, cy, cz, first, second, left, h1, step), miss = armTo(M, u, s * ax, ay, az, q[0], q[1], q[2], s * ex, ey, ez, from, rot, w, 0.5); c.turn(M, u + 24, first, left); return miss; };
  setOwnMuzzle(o => { if (!armed || !group.visible) return false; const s = WEAPON_SHAPE[weaponNow]; v.set(s.muzzle[0], s.muzzle[1], muzzleNow).applyMatrix4(gun.matrix).applyMatrix4(group.matrix).applyMatrix4(stage.camera.matrixWorld); o.x = v.x; o.y = v.y; o.z = v.z; return true; }); let weaponNow: WeaponId = 'falcon', muzzleNow = 0;

  return {
    reset() { who = -1; nowWas = -1; shown = ''; mode = ''; group.visible = false; },
    update(f: Frame) {
      const p = f.firstPerson ? f.me : null; armed = false; if (!p || p.state === 'dead' || p.state === 'plane' || p.state === 'freefall' || p.state === 'chute') { group.visible = false; who = -1; ownArms.on = 0; return; }
      const a = f.alpha, dt = nowWas < 0 ? f.dt : clamp(f.match.time - (1 - f.alpha) / 60 - nowWas, 0, 0.4); nowWas = f.match.time - (1 - f.alpha) / 60; const x = lerp(p.prev.x, p.pos.x, a), y = lerp(p.prev.y, p.pos.y, a), z = lerp(p.prev.z, p.pos.z, a), yaw = p.yaw, pitch = p.pitch, cam = stage.camera, now = f.match.time - (1 - a) / 60, fresh = who !== p.id;
      if (skin !== p.skin) { skin = p.skin; tex.colours(0, coloursOf(skin)); } if (fresh) { who = p.id; lx = x; ly = y; lz = z; lyaw = yaw; lpitch = pitch; swx = swy = dip = tilt = speed = 0; for (const s of all) s.x = s.v = 0; lastShot = p.lastShot; onGround = true; ph0 = phase = ((p.foot + p.stride) / 2) % 1; busyK = ''; aim = p.ads; run = 0; since = 9; mode = ''; }
      // how it lags behind the view, bobs with the steps and dips when you land
      if (dt > 0) {
        const dx = x - lx, dz = z - lz, d = Math.hypot(dx, dz), foot = p.state === 'ground' && p.grounded, c = Math.cos(yaw), s = Math.sin(yaw), side = (dx * c - dz * s) / dt, ahead = -(dx * s + dz * c) / dt; speed = near(speed, foot ? Math.min(9, d / dt) : 0, 10, dt);
        // the walk of the simulation: 0 as the right foot lands, 0.5 as the left one does. The weapon sinks with every step that is heard
        { const v = Math.hypot(p.vel.x, p.vel.z), h = stepLength(p.stance, v), q = (p.foot + p.stride) / 2 - (v > 0.12 ? (1 - a) / 60 * v / h / 2 : 0); let e = q - ph0; e -= Math.round(e); ph0 += clamp(e, -0.02, dt * 5); phase = ph0; if (ph0 > 1000) ph0 -= 1000; }
        // the look turns first, the weapon follows
        springTo(lagX, clamp(wrapAngle(yaw - lyaw) / dt * 0.02, -0.11, 0.11), 17, dt, 0.8); springTo(lagY, clamp((pitch - lpitch) / dt * 0.02, -0.08, 0.08), 17, dt, 0.8); swx = lagX.x; swy = lagY.x;
        if (foot && !onGround && fallV < -2) dipS.v += Math.min(1.1, -fallV * 0.11); onGround = foot; if (!foot && p.state === 'ground') fallV = p.vel.y; springTo(dipS, foot ? 0 : p.state === 'ground' ? clamp(p.vel.y * 0.006, -0.035, 0.028) : 0, 15, dt, 0.72); dip = dipS.x;
        tilt = springTo(leanS, foot ? clamp(side * -0.013, -0.06, 0.06) : 0, 10, dt); springTo(pushS, foot ? clamp(ahead * -0.0035, -0.02, 0.012) : 0, 9, dt); lx = x; ly = y; lz = z; lyaw = yaw; lpitch = pitch; since += dt;
        const own = gunOf(p); if (p.lastShot !== lastShot) { if (own && p.lastShot > lastShot) { const n = KICK[own.id]; shots++; kBack.v += n * 0.95; kUp.v += n * 0.85; kSide.v += n * (shots * 7 % 5 - 2) * 0.16; } spinNow = true; lastShot = p.lastShot; } springTo(kBack, 0, 26, dt, 0.8); springTo(kUp, 0, 19, dt, 0.68); springTo(kSide, 0, 17, dt, 0.6);
      }
      if (f.match.tick !== tick) { tick = f.match.tick; const q = p.busy, t = q.k === 'none' ? 0 : q.t; busyWas = q.k === busyK && t >= busyIs ? busyIs : Math.max(0, t - 1 / 60); busyIs = t; busyK = q.k; }
      aim = near(aim, p.ads, 30, dt); if (aim > 0.999) aim = 1; const g = gunOf(p), busy = p.busy, away = busy.k === 'heal' || busy.k === 'throw', driving = p.state === 'vehicle', swim = p.state === 'swim', next = driving ? 'drive' : swim ? 'swim' : busy.k === 'heal' ? 'heal' : busy.k === 'throw' || p.held >= 3 ? 'throw' : g ? 'gun' : 'bare'; if (next !== mode) { mode = next; since = fresh ? 9 : 0; }
      const bt = busy.k === 'none' ? 0 : lerp(busyWas, busyIs, a), go = smooth(0.2, 2, speed) * (p.stance === 'stand' ? 1 : 0.7), calm = 1 - aim, W = Math.PI * 2, stroke = Math.sin((phase + 0.04) * W) /* over the foot that stands */, beat = Math.cos((phase - lerp(0.17, 0.15, run)) * 2 * W) /* lowest a little after the foot is heard, as in motion/stride.ts */, pump = -Math.cos((phase + 0.08) * W) /* the right arm in front, with the left leg */, bx = stroke * 0.013 * go * calm, by = -beat * lerp(0.0068, 0.012, run) * go * calm + Math.sin(f.t * 1.6) * 0.0018 * calm - dip * calm, up = smooth(0, 0.3, since), t = busy.k === 'none' ? 0 : clamp(bt / Math.max(0.05, busy.total), 0, 1);
      // rolling: everything is pulled in and turns with the body. Climbing: the left hand goes onto the ledge
      const mt = p.move.k === 'none' ? 0 : clamp((p.move.t - (1 - a) / 60) / Math.max(0.1, p.move.total), 0, 1), tuck = p.move.k === 'roll' ? bump(0, 0.22, 0.6, 1, mt) : 0, ledge = p.move.k === 'vault' ? bump(0, 0.22, 0.5, 0.95, mt) : 0;
      const sprint = p.intent.sprint && speed > 4.4 && aim < 0.1 && busy.k === 'none' && now - p.lastShot > 0.35; run = near(run, sprint ? 1 : 0, sprint ? 8 : 14, dt); if (run < 0.002) run = 0;
      real = driving; const k = driving ? 1 : Math.tan(cam.fov * Math.PI / 360) / VM_FOV; const glass = mode === 'gun' && !!g?.attach.sight && g.attach.sight !== 'reddot'; SOLID.value = glass ? 1 - smooth(0.62, 0.84, p.ads) : 1; group.visible = SOLID.value > 0.02 && !(glass && ownBody.borrowed); group.scale.set(k, k, 1); group.updateMatrix(); gun.visible = round.visible = thing.visible = false; if (!group.visible) { ownArms.on = 0; return; }

      { const now3 = mode + (busy.k === 'bolt' ? 'none' : busy.k) + (busy.k === 'heal' ? busy.id : '') + p.held + (p.move.k === 'vault' ? 'v' : ''), begin = now3 !== task; second = first && dt > 0; first = begin && task !== ''; if (fresh) { first = false; part1 = 1; cR.forget(); cL.forget(); cG.forget(); } else if (begin) { part1 = 0; over = busy.k === 'melee' ? 0.09 : busy.k === 'none' ? 0.26 : 0.2; } else if (part1 < 1) part1 = Math.min(1, part1 + dt / over); task = now3; step = dt; left = part1 >= 1 ? 0 : 1 - part1 * part1 * (3 - 2 * part1); h1 = part1 >= 1 ? 0 : over * part1 * (1 - part1) * (1 - part1); }
      if (mode === 'gun' && g) {
        const s = WEAPON_SHAPE[g.id], long = s.hold === 'long', shot = now - p.lastShot; fitOut(g); sightLine(g, sl); moveOf(g.id, busy, shot, mv, busy.k === 'none' ? 0 : busy.t - bt); armed = gun.visible = true; weaponNow = g.id; muzzleNow = muzzleZ(g);
        // from the hip, running, or with the line of sight exactly on the middle of the picture
        const e = aim * aim * (3 - 2 * aim), hx = long ? 0.088 : 0.062, hy = long ? -0.118 - s.sight.y * 0.32 : -0.118, hz = long ? -0.265 : -0.41, arc = Math.sin(e * Math.PI) * 0.012, q = run * calm, low = p.stance === 'prone' ? 0.02 : 0;
        let gx = lerp(hx, 0, e), gy = lerp(hy + low, -sl.y, e) - arc, gz = lerp(hz, -sl.eye, e), rx = 0.012 * calm, ry = 0.03 * calm, rz = -0.03 * calm; if (q > 0) { gx += (long ? stroke * 0.026 : 0.03 - pump * 0.018) * q; gy += (long ? -0.03 - beat * 0.01 : -0.036 + pump * 0.04) * q; gz += (long ? 0.03 : 0.05 - pump * 0.055) * q; rx += (long ? 0.2 - beat * 0.04 : -0.2 + pump * 0.2) * q; ry += (long ? 0.78 + stroke * 0.07 : 0.22 + pump * 0.06) * q; rz += (0.16 + stroke * 0.06) * q; } /* the pistol stays in the right hand and pumps with the arm */
        // a reload comes up to where it can be seen, with the well turned to the eye; a new thing in the hands rises from below
        const isMag = s.feed === 'mag', busyUp = busy.k === 'reload' ? (isMag ? bump(0, 0.16, 0.68, 0.8, t) : bump(0, 0.16, 0.84, 1, t)) * calm : 0, rack = busy.k === 'reload' && isMag ? bump(0.68, 0.8, 0.9, 1, t) * calm : 0, raise = s.feed === 'mag' ? (long ? 0.075 : 0.06) : s.feed === 'shells' ? 0.05 : 0.055; gy += busyUp * raise; gz -= busyUp * (long ? 0.05 : 0.03); gx -= busyUp * 0.03; rx += busyUp * (long ? 0.16 : 0.1); rz -= busyUp * (s.feed === 'cylinder' ? 0 : long ? 0.45 : 0.4); gz -= rack * (long ? 0.13 : 0.06); gy -= rack * (long ? 0.035 : 0.03); if (busy.k === 'reload' && s.feed !== 'cylinder') mv.roll *= -0.6; if (busy.k !== 'draw') { gy -= (1 - up) * 0.26; rx -= (1 - up) * 0.6; }
        gx -= tuck * 0.05; gy -= tuck * 0.07; gz += tuck * 0.05; rx += tuck * 0.5; ry += tuck * 0.55; rz += tuck * 0.35; gx += ledge * 0.05; gy -= ledge * 0.05; rx += ledge * 0.35; ry += ledge * 0.25; rz -= ledge * 0.3;
        gx += (bx + swx * 0.35 + kSide.x * 0.05) * calm; gy += by - swy * 0.3 * calm + kUp.x * 0.1 * calm; gz += kBack.x * lerp(1, 0.55, e) + pushS.x * calm; rx += (kUp.x * 1.5 - swy * 0.7) * calm; ry += (swx * 0.8 + kSide.x * 0.6) * calm; rx -= beat * 0.012 * go * (1 - run) * calm; rz += (tilt + swx * 0.5 + stroke * 0.018 * go - kSide.x) * calm; const u = lerp(0.6, 1, calm);
        euler(L, rx, ry, rz, gx + mv.x * u, gy + mv.y * u, gz + mv.z * u); euler(H, mv.pitch * u, mv.yaw * u, mv.roll * u, 0, 0, 0); mul(G, 0, L, 0, H, 0); if (gunWas !== g.id + p.held) { gunWas = g.id + p.held; cG.forget(); } { const q = cG.place(G[3], G[7], G[11], first, second, left, h1, dt); G[3] = q[0]; G[7] = q[1]; G[11] = q[2]; cG.turn(G, 0, first, left); } place(gun, 0, 0, 0, null, G);
        // moving parts
        act.visible = true; act.rotation.set(0, 0, 0); if (s.act === 'spin') { if (spinNow && shot < 0.3) spun++; spinNow = false; act.position.set(CYLINDER[0] - mv.open * 0.044, CYLINDER[1] - mv.open * 0.022, CYLINDER[2]); act.rotation.z = (spun - 1 + (shot < 0.12 ? mv.act : 1)) * s.travel; } else if (mv.lift) { const c = Math.cos(mv.lift), n = Math.sin(mv.lift), h = s.muzzle[1]; act.rotation.z = mv.lift; act.position.set(n * h, h - c * h, mv.act * s.travel); } else act.position.set(0, 0, mv.act * s.travel);
        mag.visible = mag.userData.on && mv.mag; mag.position.set(mv.mx, mv.my, mv.mz); mag.rotation.set(mv.mroll * 0.4, 0, mv.mroll);
        gripsOn(G, g, mv); const o = GR; arm(1, o.rx, o.ry, o.rz, o.rr, G, 1, 0.2, -0.3, 0.08, 0.7, -1, 0.35); if (ledge > 0) arm(-1, lerp(o.lx, -0.2, ledge), lerp(o.ly, -0.2, ledge), lerp(o.lz, -0.46, ledge), ledge > 0.5 ? CUP_L : o.lr, ledge > 0.5 ? I : G, Math.abs(ledge * 2 - 1), 0.17, -0.3, 0.04, 0.7, -0.6, 0.2); else if (q > 0 && !long) { const f = 0.5 - 0.5 * pump, k = q * q * (3 - 2 * q); arm(-1, lerp(o.lx, -0.2 + f * 0.05, k), lerp(o.ly, -0.33 + f * 0.13, k), lerp(o.lz, -0.2 - f * 0.2, k), o.lr, G, Math.max(0, 1 - 1.6 * k), 0.17, -0.3, 0.04, 0.5, -1, 0.1); } else arm(-1, o.lx, o.ly, o.lz, o.lr, G, 1, 0.17, -0.3, 0.04, 0.5, -1, 0.1); if (mv.round) { round.visible = true; place(round, mv.lx + 0.004, mv.ly + 0.012, mv.lz - 0.03, null, G, g.id === 'bulldog' ? 0.62 : 1); }
        // the mark of a sight is far away: it stays on what the weapon points at, wherever the eye is behind it
        const sight = g.attach.sight, rd = sight === 'reddot', s2 = sight === 'scope2'; dot.visible = cross.visible = false; if (rd || s2) { const m = s.rail, cx = -(G[0] * G[3] + G[4] * G[7] + G[8] * G[11]), cy = -(G[1] * G[3] + G[5] * G[7] + G[9] * G[11]), mid = m[0] + (rd ? 0.034 : 0.036), inside = rd ? Math.abs(cx) < 0.0148 && cy - mid < 0.013 && cy - mid > -0.02 : Math.hypot(cx, cy - mid) < 0.0146; dot.visible = inside; dot.position.set(cx, cy, m[1] + (rd ? -0.012 : -0.0301)); if (s2) { cross.visible = Math.hypot(cx, cy - mid) < 0.004; cross.position.set(0, mid, m[1] - 0.03); if (cross.visible) dot.position.set(0, mid, m[1] - 0.0298); } }
      } else if (mode === 'throw') {
        const id = busy.k === 'throw' && busy.id ? busy.id : p.held === 4 ? 'smoke' : 'frag', thr = busy.k === 'throw', back = thr ? smooth(0, 0.42, t) * (1 - smooth(0.44, 0.76, t)) : 0, over = thr ? smooth(0.46, 0.76, t) * (1 - smooth(0.76, 1, t)) : 0, d = (1 - up) * 0.25, X = 0.15 + bx * 1.6 + back * 0.12 - over * 0.1, Y = -0.17 + by - d + back * 0.17 + over * 0.08, Z = -0.36 + back * 0.16 - over * 0.2 - pump * 0.02 * go; const fL = (0.5 - 0.5 * pump) * smooth(3, 5.5, speed) * (1 - (thr ? 1 : 0)) /* the other arm swings when they run */;
        const pull = thr ? smooth(0, 0.2, t) * (1 - smooth(0.2, 0.5, t)) * 0.8 : 0; arm(1, X + swx * 0.3, Y - swy * 0.3, Z, CUP_R); arm(-1, lerp(-0.2, 0.06, pull) + bx + fL * 0.03, lerp(-0.3, -0.15, pull) - d + by + fL * 0.12, lerp(-0.32, -0.38, pull) - fL * 0.12, FIST_L); if (!thr || t < 0.6) hold(id, 1, 1);
      } else if (mode === 'heal') {
        const id = (busy.k === 'heal' && busy.id) || 'bandage', d = (1 - up) * 0.3 + smooth(0.9, 1, t) * 0.3, q = f.t * 5; if (id === 'drink') { const m = smooth(0.12, 0.3, t) * (1 - smooth(0.82, 0.95, t)); arm(1, lerp(0.14, 0.05, m), lerp(-0.2, -0.13, m) - d, lerp(-0.36, -0.2, m), CUP_R); arm(-1, -0.22, -0.42 - d, -0.3, FIST_L); hold(id, 1, 1, m * 0.9); }
        else if (id === 'syringe') { const m = smooth(0.25, 0.42, t) * (1 - smooth(0.78, 0.92, t)); arm(-1, -0.05, -0.2 - d, -0.36, FIST_L, I, 1, 0.3, -0.24, -0.02, 1, -0.6, 0); arm(1, lerp(0.16, 0.03, m), lerp(-0.12, -0.115, m) - d, lerp(-0.34, -0.33, m), CUP_R); hold(id, 1, 1); }
        else { const c = Math.cos(q) * 0.035, s = Math.sin(q) * 0.035, med = id === 'medkit'; arm(-1, -0.12, -0.2 - d, -0.38, CUP_L); arm(1, 0.075 + c, -0.155 + s - d, -0.36 + s * 0.4, FIST_R); hold(id, -1, med ? 0.72 : 0.9); }
      } else if (mode === 'swim') { // one arm after the other when moving, treading water otherwise
        const sp = Math.hypot(p.vel.x, p.vel.z), m = smooth(0.3, 1.2, sp), w = f.t * (2.2 + m * 1.6); for (const s of [1, -1] as const) { const n = w + (s > 0 ? 0 : Math.PI), reach = Math.cos(n), lift = Math.sin(n); arm(s, s * lerp(0.26 + Math.cos(w) * 0.05, 0.16 - reach * 0.04, m), lerp(-0.24 + Math.sin(w * 2) * 0.012, -0.2 + lift * 0.11, m) - (1 - up) * 0.2, lerp(-0.42, -0.42 - reach * 0.2, m), s > 0 ? FIST_R : FIST_L); }
      } else if (mode === 'drive') {
        const c = f.match.vehicles.find(q => q.id === p.vehicle); if (!c) { group.visible = false; return; } const s = VEHICLE_SHAPE[c.kind], q = vehiclePlace(c, a, seat), r = q.r, cm = cam.matrixWorldInverse.elements; // vehicle space -> camera space
        const ox = q.x, oy = q.y, oz = q.z; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) G[i * 4 + j] = cm[i] * r[j] + cm[4 + i] * r[3 + j] + cm[8 + i] * r[6 + j]; G[i * 4 + 3] = cm[i] * ox + cm[4 + i] * oy + cm[8 + i] * oz + cm[12 + i]; }
        for (const d of [1, -1] as const) { const h = s.helm, n = -c.steer * 1.6 + (d > 0 ? 0.25 : Math.PI - 0.25), ct = Math.cos(h.tilt), st = Math.sin(h.tilt), ux = Math.cos(n) * h.r, uy = Math.sin(n) * h.r; const hx = h.x + ux, hy = h.y + uy * ct, hz = h.z - uy * st, sx = s.seat.x + d * 0.19, sy = s.seat.y + 0.47, sz = s.seat.z - 0.02, rot = d > 0 ? WHEEL_R : WHEEL_L; arm(d, pt(0, hx + rot[1] * 0.078 + d * 0.03, hy + rot[4] * 0.078, hz + rot[7] * 0.078 + 0.01), P1, P2, rot, G, 1, d * pt(0, sx, sy, sz), P1, P2, d * dir(0, d * 0.7, -1, 0.2), D1, D2); }
      } else { // empty hands: low, and swinging when you run
        const w = smooth(1.5, 5, speed), fR = 0.5 + 0.5 * pump * w, fL = 1 - fR /* how far each arm is in front: they go against each other, the hand up and inwards in front, down past the hip behind */, big = w * (0.75 + 0.45 * smooth(4.4, 6.2, speed)), hit = busy.k === 'melee', back = hit ? bump(0, 0.18, 0.2, 0.33, t) : 0, on = hit ? bump(0.18, 0.34, 0.42, 1, t) : 0, guard = hit ? bump(0, 0.24, 0.45, 1, t) : 0, d = (1 - up) * 0.1, in2 = Math.max(tuck, ledge);
        let X = 0.21 - fR * fR * 0.08 * big + back * 0.05 - on * 0.17, Y = -0.33 + 0.02 * w - d + fR * fR * 0.19 * big + by + back * 0.13 + on * 0.25, Z = -0.34 - (fR - 0.5) * 0.25 * big + back * 0.12 - on * 0.3; X = lerp(X, tuck ? 0.1 : 0.2, in2); Y = lerp(Y, tuck ? -0.22 : -0.2, in2); Z = lerp(Z, tuck ? -0.26 : -0.46, in2); arm(1, X, Y, Z, FIST_R);
        X = -0.21 + fL * fL * 0.08 * big + guard * 0.08; Y = -0.33 + 0.02 * w - d + fL * fL * 0.19 * big + by + guard * 0.15; Z = -0.34 - (fL - 0.5) * 0.25 * big - guard * 0.02; X = lerp(X, tuck ? -0.1 : -0.2, in2); Y = lerp(Y, tuck ? -0.22 : -0.2, in2); Z = lerp(Z, tuck ? -0.24 : -0.46, in2); arm(-1, X, Y, Z, FIST_L);
      }
      if (mode !== 'gun') { cG.forget(); gunWas = ''; }
      ownArms.on = mode === 'gun' ? 1 : 2; ownArms.aim = aim; ownArms.mode = mode; if (mode === 'gun') ownArms.gun.set(G);
      kitOf(p, kit); tex.place(0, 0, 0, 0, SOLID.value, kit.a, kit.b); tex.tex.needsUpdate = true; arms.begin(); arms.put(0); arms.end();
    },
  };
  /** a small thing in the hollow of a hand, upright. lean: tipped towards the mouth */
  function hold(id: string, s: 1 | -1, size: number, lean = 0) { const g = things.get(id); if (!g) return; const b = (s > 0 ? B.haR : B.haL) * 12, med = id === 'medkit', px = M[b] * -s * 0.036 + M[b + 1] * -0.078 + M[b + 3], py = M[b + 4] * -s * 0.036 + M[b + 5] * -0.078 + M[b + 7], pz = M[b + 8] * -s * 0.036 + M[b + 9] * -0.078 + M[b + 11]; thing.visible = true; thing.geometry = g; euler(H, lean, med ? 0.25 : 0.1, -lean * 0.2, px + (med ? 0.05 : 0), py + (med ? 0.07 : 0.012), pz + (med ? -0.04 : 0)); place(thing, 0, 0, 0, null, H, size); }
  /** a point and a direction from vehicle space to camera space. The first number comes back, the others are in P1, P2 and D1, D2 */
  function pt(_: number, X: number, Y: number, Z: number) { P1 = G[4] * X + G[5] * Y + G[6] * Z + G[7]; P2 = G[8] * X + G[9] * Y + G[10] * Z + G[11]; return G[0] * X + G[1] * Y + G[2] * Z + G[3]; }
  function dir(_: number, X: number, Y: number, Z: number) { D1 = G[4] * X + G[5] * Y + G[6] * Z; D2 = G[8] * X + G[9] * Y + G[10] * Z; return G[0] * X + G[1] * Y + G[2] * Z; }
}
let P1 = 0, P2 = 0, D1 = 0, D2 = 0;
const NONE = new THREE.BufferGeometry(), WHEEL_R = handRot(1, [-0.35, 0.55, -0.75], [-0.75, -0.1, -0.6]), WHEEL_L = handRot(-1, [0.35, 0.55, -0.75], [0.75, -0.1, -0.6]);
/** fine lines from the rim to near the middle, and a thick post from below */
function crossGeo() { const p: number[] = [], bar = (x: number, y: number, w: number, h: number) => p.push(x - w, y - h, 0, x + w, y - h, 0, x + w, y + h, 0, x - w, y - h, 0, x + w, y + h, 0, x - w, y + h, 0), r = 0.0148; bar(-r * 0.56, 0, r * 0.44, 0.00016); bar(r * 0.56, 0, r * 0.44, 0.00016); bar(0, -r * 0.56, 0.00016, r * 0.44); bar(-r * 0.8, 0, r * 0.2, 0.0005); bar(r * 0.8, 0, r * 0.2, 0.0005); bar(0, -r * 0.8, 0.0005, r * 0.2); return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
