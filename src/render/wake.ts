// The foam behind boats: two arms that spread into a V and a band of churned water between them. One mesh for all boats, one draw call.
// Each boat leaves a trail of points. Everything about a point follows from its age, so nothing jumps, and the newest point is always at the stern itself.
import * as THREE from 'three';
import type { Frame, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { smooth } from '../shared/math.ts';
import { wave } from './fx/ground.ts';
import { newPlace, vehiclePlace } from './models/frames.ts';

/** Metres and seconds. */
const BOATS = 6, N = 46, LIFE = 3.4, EVERY = LIFE / (N - 2), STERN = 2.75, SLOW = 1.2 /* m/s without any foam */, FULL = 10 /* m/s with all of it */, SIDE = 0.75 /* where the arms begin */, SPREAD = 1.15 /* m/s outwards at full speed */, SEEN = 300;
/** three bands side by side: which way they drift, width at the start, wider per second, how white, share of the life */
const BANDS = [[-1, 0.22, 0.2, 0.62, 1], [0, 0.62, 0.34, 0.42, 0.55], [1, 0.22, 0.2, 0.62, 1]] as const, ROW = BANDS.length * 4 /* corners across: soft edge, white, white, soft edge */;
interface Trail { id: number; n: number; next: number; seen: number; /** x, y, z, to the right x and z, strength, age: newest first */ p: Float32Array }

export function createWake(stage: Stage, world: World) {
  const count = BOATS * N * ROW, pos = new Float32Array(count * 3), col = new Float32Array(count * 4), idx: number[] = []; col.fill(1);
  for (let b = 0; b < BOATS; b++) for (let i = 0; i < N - 1; i++) for (let k = 0; k < BANDS.length; k++) for (let c = 0; c < 3; c++) { const a = (b * N + i) * ROW + k * 4 + c, d = a + ROW; idx.push(a, a + 1, d, a + 1, d + 1, d); }
  const geo = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), C = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('position', P); geo.setAttribute('color', C); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, stage.unlit(new THREE.MeshBasicMaterial({ color: '#f6efdf', vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), 1)); mesh.name = 'wake'; mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 2; stage.scene.add(mesh);
  const trails: Trail[] = Array.from({ length: BOATS }, () => ({ id: -1, n: 0, next: 0, seen: 0, p: new Float32Array(N * 7) })), at = newPlace();
  const find = (id: number) => { let free: Trail | null = null; for (const t of trails) { if (t.id === id) return t; if (t.id < 0) free ??= t; } if (free) { free.id = id; free.n = 0; } return free; };
  return {
    reset() { for (const t of trails) t.id = -1; mesh.visible = false; },
    update(f: Frame) {
      const dt = f.dt; for (const t of trails) t.seen = 0;
      for (const v of f.match.vehicles) {
        if (v.kind !== 'boat') continue; const power = smooth(SLOW, FULL, v.speed); let t: Trail | null = null; for (const q of trails) if (q.id === v.id) t = q; if (!t) { if (power <= 0 || Math.hypot(v.pos.x - f.eye.x, v.pos.z - f.eye.z) > SEEN) continue; t = find(v.id); if (!t) continue; } t.seen = 1;
        vehiclePlace(v, f.alpha, at); const r = at.r, p = t.p, x = at.x + r[2] * STERN, z = at.z + r[8] * STERN, l = Math.hypot(r[0], r[6]) || 1, lvl = world.waterLevel(x, z), wet = lvl > -1e6;
        if (t.n > 1 && (p[0] - x) ** 2 + (p[2] - z) ** 2 > 64) t.n = 0; // put somewhere else
        for (let i = 0; i < t.n; i++) p[i * 7 + 6] += dt; if (t.n > 1) p[6] = 0; t.next -= dt;
        if (t.n < 2 || t.next <= 0) { t.next = Math.max(0, t.next + EVERY); if (t.n < 2) t.next = EVERY; p.copyWithin(7, 0, (N - 1) * 7); t.n = Math.min(N, t.n + 1); if (t.n === 1) t.n = 2, p.fill(0, 7, 14); if (t.n === 2) { p[7] = x; p[8] = lvl; p[9] = z; p[10] = r[0] / l; p[11] = r[6] / l; p[12] = 0; p[13] = 0; } }
        p[0] = x; p[1] = wet ? lvl : at.y; p[2] = z; p[3] = r[0] / l; p[4] = r[6] / l; p[5] = wet ? power : 0; p[6] = 0;
      }
      let live = false, last = 0; for (let b = 0; b < BOATS; b++) {
        const t = trails[b], p = t.p; let any = false; if (t.id >= 0) for (let i = 0; i < t.n && !any; i++) any = p[i * 7 + 5] > 0 && p[i * 7 + 6] < LIFE; if (!any || !t.seen) { if (t.id >= 0) { t.id = -1; for (let i = b * N * ROW * 4 + 3, e = i + N * ROW * 4; i < e; i += 4) col[i] = 0; live = true; } continue; } live = true; last = b + 1; const high = p[1] < 0.3 ? 0.16 : 0.055; // m, the waves of water.ts on the sea and on lakes
        for (let i = 0; i < N; i++) {
          const o = Math.min(i, t.n - 1) * 7, age = Math.min(p[o + 6], LIFE), s = p[o + 5], rx = p[o + 3], rz = p[o + 4], out = SIDE + age * SPREAD * s * (1 - age / LIFE * 0.3); let a = (b * N + i) * ROW;
          for (let k = 0; k < BANDS.length; k++) { const B = BANDS[k], u = age / (LIFE * B[4]), w = B[1] + age * B[2], mid = B[0] * out, white = u < 1 ? B[3] * s * (1 - u) * (1 - u * 0.4) : 0; for (let c = 0; c < 4; c++, a++) { const q = mid + (c === 0 ? -w : c === 1 ? -w * 0.5 : c === 2 ? w * 0.5 : w); const X = p[o] + rx * q, Z = p[o + 2] + rz * q; pos[a * 3] = X; pos[a * 3 + 1] = p[o + 1] + high * wave(X, Z, f.t) + 0.05; pos[a * 3 + 2] = Z; col[a * 4 + 3] = c === 1 || c === 2 ? white : 0; } }
        }
      }
      mesh.visible = live; if (live) { geo.setDrawRange(0, last * (N - 1) * BANDS.length * 18); P.needsUpdate = true; C.needsUpdate = true; }
    },
  };
}
