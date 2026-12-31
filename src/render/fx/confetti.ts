// The celebration: two bursts of paper beside the winner, more that rains down slowly, and flares behind them in the open. One draw call, made of the same stuff as splinters and cases, so no shader is new.
// Also the light on whoever stands at the end of a match at night. Where they are and which way the camera looks comes from podium.ts.
import * as THREE from 'three';
import type { Frame, Stage } from '../../shared/view.ts';
import type { RayHit, World } from '../../shared/types.ts';
import { v3 } from '../../shared/math.ts';
import { facet } from '../look/style.js';
import { lin, type RGB } from './data.ts';
import { podium } from './podium.ts';
import { between, Instances, rnd, swarmMaterial } from './pools.ts';

/** most pieces at once by quality; pieces in each of the two bursts; seconds after the title starts; pieces a second at first and later */
const MOST = [220, 340, 460], POP = { n: 62, at: 0.3 }, RAIN = { at: 0.7, fast: 34, until: 5, slow: 9 };
/** flares: when they go up, then every so many seconds until `end`; how far behind, how high, splinters in each */
const FLARE = { at: [0.5, 1.5, 2.7, 4.3], every: 3.4, end: 26, far: [42, 64], high: [19, 31], n: 44 } as const;
const PAPER: RGB[] = ['#e8a92f', '#d2592a', '#2f7f83', '#fff2d6', '#5aa2c6', '#e8a92f', '#f3e8d0', '#9db86a'].map(lin), FIRE: RGB[] = ['#ffc24a', '#ff7a3c', '#fff0c8', '#7fd0e0'].map(lin);
/** a small sheet of paper with a fold in it, both sides, 1 x 1 */
function sheet(): THREE.BufferGeometry { const p: number[] = [], A = [-0.5, 0, -0.5], B = [-0.5, 0, 0.5], C = [0, 0.17, -0.5], D = [0, 0.17, 0.5], E = [0.5, 0, -0.5], F = [0.5, 0, 0.5], quad = (a: number[], b: number[], c: number[], d: number[]) => { p.push(...a, ...b, ...c, ...b, ...d, ...c); p.push(...a, ...c, ...b, ...b, ...c, ...d); }; quad(A, B, C, D); quad(C, D, E, F); return facet(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))); }

// one piece: place, speed, axis, angle, spin, two sizes, colour, age, life, floor, phase, kind (0 paper, 1 splinter of a flare, 2 a flare going up), glow
const N = 22, VX = 3, VY = 4, VZ = 5, AX = 6, ANG = 9, SPIN = 10, SX = 11, SZ = 12, COL = 13, AGE = 16, LIFE = 17, FLOOR = 18, PHASE = 19, KIND = 20, GLOW = 21;
export interface Confetti { update(f: Frame, wx: number, wz: number): void; clear(): void; readonly n: number }
export function createConfetti(stage: Stage, world: World): Confetti {
  const it = new Instances(sheet(), swarmMaterial('solid'), MOST[2]), s = new Float32Array(MOST[2] * N), o = v3(), d = v3(), hit: RayHit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surface: 'grass', what: 'ground' }, flash = v3(), at = new THREE.Vector3(); stage.scene.add(it.mesh);
  let n = 0, most = MOST[2], t = -1, roof = 0, owed = 0, fired = 0, popped = false, warm = 0;
  function add(x: number, y: number, z: number, vx: number, vy: number, vz: number, a: number, b: number, life: number, c: RGB, kind: number, glow: number) {
    if (n >= most) return; const i = n++ * N; s[i] = x; s[i + 1] = y; s[i + 2] = z; s[i + VX] = vx; s[i + VY] = vy; s[i + VZ] = vz; const p = rnd() * 6.283, q = rnd() * 0.7 - 0.35, l = Math.sqrt(1 + q * q); s[i + AX] = Math.cos(p) / l; s[i + AX + 1] = q / l; s[i + AX + 2] = Math.sin(p) / l; s[i + ANG] = rnd() * 6.283; s[i + SPIN] = between(5, 11) * (rnd() < 0.5 ? -1 : 1); s[i + SX] = a; s[i + SZ] = b; s[i + COL] = c[0]; s[i + COL + 1] = c[1]; s[i + COL + 2] = c[2]; s[i + AGE] = 0; s[i + LIFE] = life; s[i + FLOOR] = NaN; s[i + PHASE] = rnd() * 6.283; s[i + KIND] = kind; s[i + GLOW] = glow;
  }
  /** free way from the winner's head, at most `far` */
  function reach(dx: number, dy: number, dz: number, far: number) { const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; o.x = podium.x; o.y = podium.y + 1.5; o.z = podium.z; d.x = dx / l; d.y = dy / l; d.z = dz / l; return world.raycast(o, d, far, hit) ? hit.t : far; }
  const paper = (x: number, y: number, z: number, vx: number, vy: number, vz: number, glow: number) => { const a = between(0.045, 0.085); add(x, y, z, vx, vy, vz, a, a * between(0.55, 0.8), between(11, 16), PAPER[Math.floor(rnd() * PAPER.length)], 0, glow); };
  function pop(glow: number) { const e = stage.camera.matrixWorld.elements, rx = e[0], rz = e[2]; for (let q = -1; q <= 1; q += 2) { const w = Math.min(1.5, Math.max(0.2, reach(rx * q, -0.35, rz * q, 2) - 0.25)), x = podium.x + rx * q * w, z = podium.z + rz * q * w, up = Math.min(1, roof / 3.4); for (let i = 0; i < POP.n; i++) { const v = between(5, 12.5) * up, a = rnd() * 6.283, r = between(0.2, 2.6); paper(x, podium.y + 0.5, z, Math.cos(a) * r - rx * q * 1.4, v, Math.sin(a) * r - rz * q * 1.4, glow); } } }
  function drop(glow: number) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 3.4, x = Math.cos(a) * r, z = Math.sin(a) * r, h = Math.min(4.6, roof - 0.2) - 1.5, l = Math.sqrt(x * x + h * h + z * z); if (reach(x, h, z, l + 0.1) < l) return; paper(podium.x + x, podium.y + 1.5 + h, podium.z + z, between(-0.3, 0.3), -0.6, between(-0.3, 0.3), glow); }
  function launch() { const e = stage.camera.position, a = Math.atan2(podium.x - e.x, podium.z - e.z) + between(-0.36, 0.36), r = between(FLARE.far[0], FLARE.far[1]), x = podium.x + Math.sin(a) * r, z = podium.z + Math.cos(a) * r, h = between(FLARE.high[0], FLARE.high[1]); add(x, podium.y, z, 0, h, 0, 0.3, 0.6, 0.95, FIRE[2], 2, 0.9); if (n) { const i = (n - 1) * N; s[i + PHASE] = podium.y; } }
  function burst(x: number, y: number, z: number, night: number) {
    const c = FIRE[Math.floor(rnd() * FIRE.length)], c2 = FIRE[Math.floor(rnd() * FIRE.length)]; for (let i = 0; i < FLARE.n; i++) { const u = 1 - 2 * (i + 0.5) / FLARE.n, a = i * 2.39996, q = Math.sqrt(1 - u * u), v = between(11, 14); add(x, y, z, Math.cos(a) * q * v, u * v, Math.sin(a) * q * v, between(0.36, 0.62), between(0.26, 0.42), between(1.3, 2.1), i % 3 ? c : c2, 1, 0.55 + 0.4 * night); }
    flash.x = x; flash.y = y; flash.z = z; stage.glow.flash(at.set(x, y, z), [c[0] * 1.4 + 0.2, c[1] * 1.4 + 0.2, c[2] * 1.4 + 0.2], 16, 0.7, 80);
  }
  return {
    get n() { return n; }, clear() { n = 0; t = -1; it.n = 0; it.send(); },
    update(f, wx, wz) {
      const dt = f.dt, night = stage.night, glow = 0.3 * night; most = MOST[stage.quality];
      // the first pictures are drawn behind the loading screen: a few pieces in them, so that nothing is new to the graphics card later
      if (warm < 8) { warm++; const e = stage.camera.matrixWorld.elements; n = 0; for (let i = 0; i < 4; i++) add(f.eye.x - e[8] * 2, f.eye.y - e[9] * 2, f.eye.z - e[10] * 2, 0, 0, 0, 0.05, 0.05, 0.01, PAPER[0], 0, 0); }
      // two lights at night: a warm one from the side of the camera, a cool one from behind
      if (podium.mode && podium.on > 0.01 && night > 0.01) { const e = f.eye, dx = e.x - podium.x, dz = e.z - podium.z, l = Math.sqrt(dx * dx + dz * dz) || 1, x = dx / l, z = dz / l, k = podium.on * (podium.mode === 1 ? 1 : 0.6); stage.glow.put(podium.x + x * 2.3 - z * 1.3, podium.y + 2.5, podium.z + z * 2.3 + x * 1.3, 6.5, 1.15 * k, 0.88 * k, 0.6 * k); stage.glow.put(podium.x - x * 1.7 + z * 1.2, podium.y + 2.3, podium.z - z * 1.7 - x * 1.2, 5, 0.4 * k, 0.6 * k, 1 * k); }
      if (podium.party && podium.mode === 1 && dt > 0) {
        if (t < 0) { t = 0; fired = 0; owed = 0; popped = false; roof = reach(0, 1, 0, 40) + 1.5; } const was = t; t += dt; const gentle = podium.calm;
        if (!popped && t > POP.at) { popped = true; roof = reach(0, 1, 0, 40) + 1.5; if (!gentle) pop(glow); } if (t > RAIN.at) { owed += dt * (t < RAIN.until && !gentle ? RAIN.fast : RAIN.slow) * (stage.quality ? 1 : 0.6); while (owed >= 1) { owed--; drop(glow); } }
        const due = fired < FLARE.at.length ? FLARE.at[fired] : FLARE.at[FLARE.at.length - 1] + (fired - FLARE.at.length + 1) * FLARE.every; if (!gentle && was < due && t >= due && t < FLARE.end) { fired++; if (roof > 30) launch(); }
      } else if (!podium.party) t = -1;
      const D = it.d; for (let k = 0; k < n; k++) {
        const i = k * N, kind = s[i + KIND], age = s[i + AGE] += dt, life = s[i + LIFE]; if (age >= life && warm >= 8) { const x = s[i], y = s[i + 1], z = s[i + 2]; n--; if (k < n) s.copyWithin(i, n * N, n * N + N); k--; if (kind === 2) burst(x, y, z, night); continue; }
        if (kind === 2) { const u = 1 - age / life; s[i + 1] = s[i + PHASE] + s[i + VY] * (1 - u * u); s[i + ANG] += dt * 9; }
        else if (kind === 1) { const q = Math.exp(-1.5 * dt); s[i + VX] *= q; s[i + VZ] *= q; s[i + VY] = (s[i + VY] - 5 * dt) * q; s[i] += s[i + VX] * dt; s[i + 1] += s[i + VY] * dt; s[i + 2] += s[i + VZ] * dt; s[i + ANG] += s[i + SPIN] * dt; }
        else if (s[i + SPIN] !== 0) { // paper stops quickly in the air, then sways down
          const q = Math.exp(-2.6 * dt), g = s[i + PHASE], sway = Math.min(1, age), ux = wx * 0.5 + Math.cos(g + age * 2.3) * 0.55 * sway, uz = wz * 0.5 + Math.sin(g * 1.7 + age * 1.9) * 0.55 * sway, uy = -0.95 - 0.35 * Math.sin(g + age * 4.1); s[i + VX] = ux + (s[i + VX] - ux) * q; s[i + VY] = uy + (s[i + VY] - uy) * q; s[i + VZ] = uz + (s[i + VZ] - uz) * q; s[i] += s[i + VX] * dt; s[i + 1] += s[i + VY] * dt; s[i + 2] += s[i + VZ] * dt; s[i + ANG] += s[i + SPIN] * dt;
          if (s[i + 1] > podium.y + roof - 0.12 && s[i + VY] > 0) { s[i + 1] = podium.y + roof - 0.12; s[i + VY] = 0; }
          if (s[i + VY] < 0) { let y = s[i + FLOOR]; if (y !== y || s[i + 1] < y + 0.25) y = s[i + FLOOR] = Math.max(world.floor(s[i], s[i + 1] + 0.15, s[i + 2], 0.2), world.waterLevel(s[i], s[i + 2])); if (s[i + 1] < y + 0.02) { s[i + 1] = y + 0.012; s[i + SPIN] = 0; s[i + AX] = 0; s[i + AX + 1] = 1; s[i + AX + 2] = 0; if (s[i + LIFE] > age + 7) s[i + LIFE] = age + 7; } }
        }
        const j = k * 16, left = life - age, e = Math.min(1, left / (kind === 1 ? life * 0.6 : 0.5)) * Math.min(1, 0.25 + age * 6), g = 1 + s[i + GLOW]; D[j] = s[i]; D[j + 1] = s[i + 1]; D[j + 2] = s[i + 2]; D[j + 3] = s[i + ANG]; D[j + 4] = s[i + COL]; D[j + 5] = s[i + COL + 1]; D[j + 6] = s[i + COL + 2]; D[j + 7] = 1; D[j + 8] = s[i + AX] * g; D[j + 9] = s[i + AX + 1] * g; D[j + 10] = s[i + AX + 2] * g; D[j + 12] = s[i + SX] * e; D[j + 13] = s[i + SX] * e; D[j + 14] = s[i + SZ] * e;
      }
      it.n = n; it.send(); if (warm === 8) { warm = 9; n = 0; }
    },
  };
}
