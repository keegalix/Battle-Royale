// Everything a shot shows: the flame at the muzzle and its light, the smoke of the shot, the thin thread that keeps rising from a hot barrel, the case that flies out, and the line of the bullet.
import * as THREE from 'three';
import type { Frame, Stage } from '../../shared/view.ts';
import type { MatchState, Pawn, SimEvent } from '../../shared/types.ts';
import { WEAPONS, WEAPON_INFO, type WeaponId } from '../../shared/items.ts';
import { clamp, v3 } from '../../shared/math.ts';
import { weaponOf } from '../../sim/body.ts';
import { WEAPON_STATS } from '../../sim/weaponStats.ts';
import { ejectPosition, muzzlePosition } from '../characters.ts';
import { WEAPON_SHAPE, muzzleZ, sightLine } from '../models/weapons.ts';
import { COL, FLASH_FAR, FLASH_LIFE, HEAT, MUZZLE, QUIET, TRACER } from './data.ts';
import { between, type Chips, DRAG, FADE, inSlice, Instances, OWN, type Puffs, RIM, RISE, rnd, shining, WOB } from './pools.ts';
import { flame, strip } from './shapes.ts';

const MAX = 64, FLAMES = 40, LINES = 220, VM = Math.tan(54 * Math.PI / 360), WARM: [number, number, number] = [1.05, 0.8, 0.5], DIM: [number, number, number] = [0.4, 0.3, 0.18];
const flameMaterial = () => shining(`attribute vec3 tone; attribute float part; varying vec3 c; float h(float n) { return fract(sin(n * 91.7 + iD.w * 13.1) * 4375.5); }
  void main() { vec3 f = normalize(iB.xyz), r = normalize(cross(f, iD.xyz)), u = cross(r, f), p = position; float s = iA.w * (1. - .45 * iC.w), a = iB.w;
    if (part < .5) p = vec3(p.xy * s, p.z * iC.x * (.7 + .6 * h(9.)) * (1. - .5 * iC.w)); else p *= s * (.5 + .8 * h(part));
    p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy; if (part > .5) p.x *= iC.y; if (p.y > 0.) p.y *= iC.z; c = tone * (1. - .3 * iC.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + r * p.x + u * p.y - f * p.z, 1.); }`,
  'varying vec3 c; void main() { gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}', { side: THREE.DoubleSide });
const lineMaterial = () => shining(`uniform float px; varying vec4 c; void main() { vec4 h = viewMatrix * vec4(iA.xyz, 1.), t = viewMatrix * vec4(iB.xyz, 1.); if (h.z > -.15 && t.z > -.15) { gl_Position = vec4(2., 2., 2., 1.); return; }
    if (t.z > -.15) t = mix(h, t, (h.z + .15) / (h.z - t.z)); if (h.z > -.15) h = mix(t, h, (t.z + .15) / (t.z - h.z)); vec2 d = h.xy / h.z - t.xy / t.z; float l = length(d); d = l > 1e-5 ? d / l : vec2(1., 0.); vec4 p = mix(t, h, position.x); float w = max(iA.w, -p.z * px) * mix(.25, 1., position.x); p.xy += vec2(-d.y, d.x) * position.y * w * .5; c = vec4(iC.rgb, iC.a * position.x * position.x); gl_Position = projectionMatrix * p; }`,
  'varying vec4 c; void main() { gl_FragColor = vec4(c.rgb * c.a, 1.);\n#include <colorspace_fragment>\n}', { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms: { px: { value: 0.001 } } });

export interface Shots { event(e: Extract<SimEvent, { k: 'shot' }>, f: Frame): void; reload(who: number, f: Frame): void; update(f: Frame, wx: number, wz: number): void; reset(m: MatchState): void }
export function createShots(stage: Stage, puffs: Puffs, chips: Chips): Shots {
  const shape = flame(), fm = flameMaterial(), far = new Instances(shape, fm, FLAMES), own = new Instances(shape, fm, 3), lm = lineMaterial(), lines = new Instances(strip(), lm, LINES); inSlice(stage.renderer.getContext(), own.mesh, -4.6); lines.mesh.renderOrder = 5; stage.scene.add(far.mesh, own.mesh, lines.mesh);
  // flames that are burning: who, age, seed, star, tongue, wings, roll, quiet
  const who = new Int16Array(FLAMES).fill(-1), fl = new Float32Array(FLAMES * 8), fd = new Float32Array(FLAMES * 3); let at = 0;
  // for everyone: heat of the barrel and of which weapon, smoke not yet let out, where the muzzle was, from the eye to the muzzle at the last shot, when a case is due
  const heat = new Float32Array(MAX), gun = new Int8Array(MAX).fill(-1), owed = new Float32Array(MAX), last = new Float32Array(MAX * 3), off = new Float32Array(MAX * 3), due = new Float32Array(MAX).fill(-1), dump = new Float32Array(MAX).fill(-1), seen = new Int32Array(MAX).fill(-9);
  const p = v3(), q = v3(), sl = { y: 0, eye: 0 }; let frame = 0, first = false, blind = false, aimed = 0, k = 1, room = 1, wx = 0, wz = 0, ax = 0, ay = 0, az = 0;

  /** how the followed person sees their own weapon at this moment */
  function look(f: Frame) {
    const me = f.me, w = me && weaponOf(me); first = f.firstPerson && !!me && !!w; blind = false; aimed = first ? me!.ads : 0; k = Math.tan(stage.camera.fov * Math.PI / 360) / VM; room = 1; if (!first || !w || !me) return;
    const glass = !!w.attach.sight && w.attach.sight !== 'reddot'; blind = glass && me.ads > 0.6; sightLine(w, sl); const s = WEAPON_SHAPE[w.id]; room = Math.max(0.012, (sl.y - s.muzzle[1]) * 0.62);   // m that a flame may rise above the bore before it is in the line of sight
  }
  /** while aiming, smoke is carried off to this side of the line of sight, along the wind: m/s for each metre of drift */
  const aside = (o: number) => { const e = stage.camera.matrixWorld.elements, s = wx * e[0] + wz * e[2] < 0 ? -1 : 1; ax = e[0] * s * o; ay = e[1] * s * o; az = e[2] * s * o; };
  const mine = (id: number, f: Frame) => first && f.me!.id === id;
  /** where cases come out. In first person worked out from the muzzle, along the axes of the picture */
  function port(id: number, w: WeaponId, f: Frame) { if (!mine(id, f)) return ejectPosition(id, q); muzzlePosition(id, q); const s = WEAPON_SHAPE[w], g = weaponOf(f.me!), e = stage.camera.matrixWorld.elements, x = (s.eject[0] - s.muzzle[0]) * k, y = (s.eject[1] - s.muzzle[1]) * k, z = s.eject[2] - (g ? muzzleZ(g) : s.muzzle[2]); q.x += e[0] * x + e[4] * y + e[8] * z; q.y += e[1] * x + e[5] * y + e[9] * z; q.z += e[2] * x + e[6] * y + e[10] * z; return q; }
  function brass(a: Pawn, w: WeaponId, f: Frame, down = false) {
    port(a.id, w, f); const near = mine(a.id, f), o = MUZZLE[w].brass, c = Math.cos(a.yaw), s = Math.sin(a.yaw), side = down ? between(-0.5, 0.2) : between(1.9, 3), up = down ? between(-0.6, 0.1) : between(1.1, 2), back = down ? between(-0.2, 0.3) : between(-0.1, 0.7), big = near ? 0.72 : 1.35;
    const i = chips.add(q.x, q.y, q.z, c * side + s * back + a.vel.x, up, -s * side + c * back + a.vel.z, o[0] * big, o[1] * big, o[1] * big, between(4, 7), WEAPON_INFO[w].cls === 'shotgun' ? COL.shell : COL.brass, 22, WEAPON_INFO[w].cls === 'shotgun' ? 2 : 1), z = chips.s; if (near) z[i + OWN] = 0.35;
  }

  return {
    reset() { who.fill(-1); heat.fill(0); gun.fill(-1); due.fill(-1); dump.fill(-1); owed.fill(0); seen.fill(-9); },
    reload(id, f) { const a = f.match.pawns[id], w = a && weaponOf(a); if (w?.id === 'bulldog') dump[id] = f.match.time + WEAPON_STATS.bulldog.reload * 0.27; },
    event(e, f) {
      look(f); const id = e.who, a = f.match.pawns[id], w = e.weapon, m = MUZZLE[w], near = mine(id, f); if (!a) return; muzzlePosition(id, p); off[id * 3] = p.x - e.x; off[id * 3 + 1] = p.y - e.y; off[id * 3 + 2] = p.z - e.z;
      const n = WEAPONS.indexOf(w); if (gun[id] !== n) { gun[id] = n; heat[id] = 0; } heat[id] = Math.min(HEAT.max, heat[id] + m.heat * (e.quiet ? QUIET.heat : 1));
      const ex = p.x - f.eye.x, ey = p.y - f.eye.y, ez = p.z - f.eye.z, dist = Math.sqrt(ex * ex + ey * ey + ez * ez), hide = near && blind, quiet = e.quiet ? QUIET.star : 1, brake = weaponOf(a)?.attach.muzzle === 'compensator' ? 1.5 : 1;
      if (!hide) { const i = at = (at + 1) % FLAMES, j = i * 8; who[i] = id; fl[j] = -1; fl[j + 1] = rnd(); fl[j + 2] = m.star * quiet * between(0.85, 1.15); fl[j + 3] = m.tongue * (e.quiet ? 0.5 : 1); fl[j + 4] = m.wings * brake; fl[j + 5] = rnd() * 6.28; fl[j + 6] = e.quiet ? 1 : 0; fd[i * 3] = e.dx; fd[i * 3 + 1] = e.dy; fd[i * 3 + 2] = e.dz; }
      if (stage.glow.on) { q.x = p.x + e.dx * 0.05; q.y = p.y + e.dy * 0.05; q.z = p.z + e.dz * 0.05; stage.glow.flash(q, e.quiet ? DIM : WARM, near ? 0 : m.star * 2.6 * quiet, 0.075, m.light * (e.quiet ? QUIET.light : 1)); }
      // smoke of the shot: pushed out ahead, stopped by the air at once, then it drifts
      if (dist < 140 && !hide) {
        const cls = WEAPON_INFO[w].cls, big = cls === 'shotgun' || cls === 'sniper', lots = (dist > 45 || stage.quality === 0 ? 1 : big ? 9 : 5) - (near && aimed > 0.5 ? 1 : 0), size = m.puff * (e.quiet ? QUIET.puff : 1) * (near ? 0.5 : 0.68); aside(near ? aimed * 1.5 : 0);
        for (let i = 0; i < lots; i++) { const v = between(1, big ? 6.5 : 4.5) * (0.6 + size) * (near ? 1 - 0.7 * aimed : 1), sp = near ? 0.5 : 0.9; const j = puffs.add(p.x + e.dx * 0.05, p.y + e.dy * 0.05, p.z + e.dz * 0.05, e.dx * v + ax * between(0.7, 1.3) + between(-sp, sp), e.dy * v + ay + between(-sp, sp) * 0.6, e.dz * v + az * between(0.7, 1.3) + between(-sp, sp), size * 0.2, size * between(0.6, 0.95), between(0.4, 0.62) * (big ? 1.35 : 1), near ? 0.55 - 0.25 * aimed : 0.58, COL.smoke), s = puffs.s; s[j + DRAG] = 6; s[j + RISE] = 0.3; s[j + RIM] = 0.45; if (near) s[j + OWN] = 0.6; }
        if (m.wings > 1.5 && !near) for (let g = -1; g <= 1; g += 2) for (let i = 0; i < 2; i++) { const j = puffs.add(p.x, p.y, p.z, -e.dz * g * between(3, 6), 0.2, e.dx * g * between(3, 6), 0.08, size * 0.8, 0.8, 0.38, COL.smoke); puffs.s[j + DRAG] = 6; }
      }
      if (dist < 45) { const act = WEAPON_SHAPE[w].act; if (act === 'pump') due[id] = f.match.time + 0.36; else if (WEAPON_STATS[w].action === 'bolt') due[id] = f.match.time + WEAPON_STATS[w].interval * 0.47; else if (act !== 'spin') brass(a, w, f); }
    },
    update(f, windX, windZ) {
      look(f); frame++; wx = windX; wz = windZ; const dt = f.dt, all = f.match.pawns, now = f.match.time;
      // flames stay on the muzzle for the two or three pictures they last
      far.n = own.n = 0; const cu = stage.camera.matrixWorld.elements;
      for (let i = 0; i < FLAMES; i++) {
        const id = who[i]; if (id < 0) continue; const j = i * 8; if (fl[j] < 0) fl[j] = 0; else if ((fl[j] += dt) > FLASH_LIFE) { who[i] = -1; continue; } const near = mine(id, f); if (near && blind) { who[i] = -1; continue; } muzzlePosition(id, p); let dx = fd[i * 3], dy = fd[i * 3 + 1], dz = fd[i * 3 + 2]; if (near) { dx = -cu[8]; dy = -cu[9]; dz = -cu[10]; }
        const T = near ? own : far; if (T.n >= T.cap) continue; const o = T.d, b = T.n++ * 16, dist = Math.hypot(p.x - f.eye.x, p.y - f.eye.y, p.z - f.eye.z), loud = fl[j + 6] ? 0.35 : 1; let star = fl[j + 2], tongue = fl[j + 3], up = 1; if (near) { star *= k * (0.8 - 0.3 * aimed); up = aimed > 0 ? 1 + (Math.min(1, room * k / (star * 1.1)) - 1) * Math.min(1, aimed * 1.5) : 1; } else { const least = dist * FLASH_FAR * loud; if (star < least) { tongue *= least / star; star = least; } }
        o[b] = p.x; o[b + 1] = p.y; o[b + 2] = p.z; o[b + 3] = star; o[b + 4] = dx; o[b + 5] = dy; o[b + 6] = dz; o[b + 7] = fl[j + 5]; o[b + 8] = tongue; o[b + 9] = fl[j + 4]; o[b + 10] = up; o[b + 11] = fl[j] / FLASH_LIFE; if (near) { o[b + 12] = cu[4]; o[b + 13] = cu[5]; o[b + 14] = cu[6]; } else { o[b + 12] = 0.001; o[b + 13] = 1; o[b + 14] = 0.001; } o[b + 15] = fl[j + 1];
      }
      far.send(); own.send();
      // hot barrels
      const cool = Math.exp(-dt / HEAT.cool);
      for (let id = 0; id < all.length && id < MAX; id++) {
        const a = all[id]; if (due[id] > 0 && now >= due[id]) { due[id] = -1; const w = weaponOf(a); if (w && WEAPONS[gun[id]] === w.id && a.state === 'ground') brass(a, w.id, f); } if (dump[id] > 0 && now >= dump[id]) { dump[id] = -1; if (a.busy.k === 'reload') for (let i = 0; i < 6; i++) brass(a, 'bulldog', f, true); }
        if (heat[id] < HEAT.cold) continue; heat[id] *= cool; const w = weaponOf(a), near = mine(id, f); if (!w || WEAPONS[gun[id]] !== w.id || a.state !== 'ground' || (near && blind)) { if (!w || WEAPONS[gun[id]] !== w.id) heat[id] = 0; continue; }
        const x = a.pos.x - f.eye.x, z = a.pos.z - f.eye.z, dd = Math.sqrt(x * x + z * z); if (dd > HEAT.far || dt <= 0) continue; muzzlePosition(id, p); const l = id * 3; if (seen[id] !== frame - 1) { last[l] = p.x; last[l + 1] = p.y; last[l + 2] = p.z; } seen[id] = frame;
        // a ribbon of small lumps that touch: firm and thick at the muzzle, wider, curling and thinner above
        const h = Math.min(1, heat[id]), rate = (30 + 18 * h) * (dd > 18 ? 0.4 : 1) * (stage.quality === 0 ? 0.55 : 1), busy = now - a.lastShot < 0.1; if (busy) { last[l] = p.x; last[l + 1] = p.y; last[l + 2] = p.z; continue; } owed[id] = Math.min(6, owed[id] + rate * dt); const n = Math.floor(owed[id]); owed[id] -= n; aside(near ? aimed * 0.42 : 0);
        const s = (near ? 0.011 : dd > 18 ? 0.034 : 0.021) * (0.75 + 0.75 * h), thick = clamp(0.5 + h * 0.6, 0, 0.95) * Math.min(1, (heat[id] - HEAT.cold * 0.8) * 14);
        for (let i = 0; i < n; i++) { const u = (i + rnd()) / n, up = between(0.6, 0.68) * (near ? 1 - 0.35 * aimed : 1), j = puffs.add(last[l] + (p.x - last[l]) * u, last[l + 1] + (p.y - last[l + 1]) * u + 0.004, last[l + 2] + (p.z - last[l + 2]) * u, ax + a.vel.x * 0.25, up * 0.9 + ay, az + a.vel.z * 0.25, s, s * between(2.6, 3.8), between(0.85, 1.1) * (0.7 + 0.5 * h), near ? thick * 0.55 : thick, COL.wisp), S = puffs.s; S[j + DRAG] = near && aimed > 0.3 ? 0.7 : 1.3; S[j + RISE] = up; S[j + WOB] = 0.3; S[j + FADE] = 0.03; S[j + RIM] = near ? 0.45 : 1; if (near) S[j + OWN] = 1.2; }
        last[l] = p.x; last[l + 1] = p.y; last[l + 2] = p.z;
      }
      // the bullets themselves. They start at the eye: the line starts at the muzzle and joins their way
      const list = f.match.bullets, L = lines.d, al = f.alpha, night = stage.night; let n = 0; lm.uniforms.px.value = 2 * Math.tan(stage.camera.fov * Math.PI / 360) / stage.renderer.domElement.height * 1.5;
      for (let i = 0; i < list.length && n < LINES; i++) {
        const b = list[i], v = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz) || 1, x = b.px + (b.x - b.px) * al, y = b.py + (b.y - b.py) * al, z = b.pz + (b.z - b.pz) * al, gone = Math.max(0, (b.t - (1 - al) / 60)) * v; let long = Math.min(gone, v * TRACER.long); const mineB = first && f.me!.id === b.owner; if (mineB) long = Math.min(long, gone - 4); if (long < 0.3) continue;
        const o = b.owner * 3, j = Math.max(0, 1 - gone / TRACER.join), jt = Math.max(0, 1 - (gone - long) / TRACER.join), tx = x - b.vx / v * long, ty = y - b.vy / v * long, tz = z - b.vz / v * long, pellet = WEAPON_STATS[b.weapon].pellets > 1, k = n++ * 16;
        L[k] = x + off[o] * j; L[k + 1] = y + off[o + 1] * j; L[k + 2] = z + off[o + 2] * j; L[k + 3] = pellet ? TRACER.wide * 0.6 : TRACER.wide; L[k + 4] = tx + off[o] * jt; L[k + 5] = ty + off[o + 1] * jt; L[k + 6] = tz + off[o + 2] * jt; L[k + 8] = COL.tracer[0]; L[k + 9] = COL.tracer[1]; L[k + 10] = COL.tracer[2]; L[k + 11] = (pellet ? 0.45 : 0.85) * (0.75 + 0.6 * night) * (mineB ? 0.7 : 1);
      }
      lines.n = n; lines.send();
    },
  };
}
