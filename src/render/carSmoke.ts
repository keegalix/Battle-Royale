// Smoke and flames of damaged vehicles. Every puff stays where it was made and drifts off, so a moving car draws a trail behind it, through every bend. One draw call for all of them.
import type { Frame, Stage } from '../shared/view.ts';
import type { Vehicle } from '../shared/types.ts';
import type { Motor } from '../sim/vehicleBody.ts';
import { Batch } from './models/batch.ts';
import { newPlace, vehiclePlace } from './models/frames.ts';
import { puff } from './models/loot.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
import { WIND } from './motion/wind.ts';

/** every: seconds between puffs, life in seconds, from and to: radius in metres, up: m/s, grey: 0 black .. 1 */
const KIND = { worn: { every: 0.3, life: 2.3, from: 0.13, to: 0.5, up: 1.5, grey: 0.55 }, bad: { every: 0.15, life: 2.6, from: 0.17, to: 0.7, up: 1.7, grey: 0.22 }, burnt: { every: 0.23, life: 5, from: 0.3, to: 1.35, up: 1.7, grey: 0.09 }, flame: { every: 0.05, life: 0.6, from: 0.4, to: 0.06, up: 2.6, grey: 1 } } as const;
const MOST = 260, STEP = 0.62 /* m at most between two puffs of a moving car */, SEEN = 260, EMBERS = 9 /* s a wreck still burns */, N = 11;
export function createCarSmoke(stage: Stage) {
  const pool = new Batch([['puff', puff()]], MOST), KEY = pool.key('puff'), s = new Float32Array(MOST * N) /* x y z, speed x y z, age, life, from, to, grey (flames: 2) */, m = new Float32Array(16), tint = [0, 0, 0], p = newPlace(), next = new Float32Array(256), hot = new Float32Array(256), embers = new Float32Array(256), lx = new Float32Array(256), lz = new Float32Array(256), on = new Uint8Array(256); let n = 0, seed = 1;
  m[15] = 1; pool.mesh.name = 'car smoke'; stage.scene.add(pool.mesh); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  function add(k: typeof KIND[keyof typeof KIND], x: number, y: number, z: number, v: Vehicle, wide: number, age: number) {
    const flame = k === KIND.flame, i = (n < MOST ? n++ : Math.floor((rnd() + 0.5) * MOST)) * N, keep = flame ? 0.85 : 0.18, big = 0.85 + (rnd() + 0.5) * 0.4; s[i] = x + rnd() * wide; s[i + 1] = y + rnd() * wide * 0.2; s[i + 2] = z + rnd() * wide; s[i + 3] = v.vel.x * keep + rnd() * 0.3; s[i + 4] = k.up * (1 + rnd() * (flame ? 0.4 : 0.12)); s[i + 5] = v.vel.z * keep + rnd() * 0.3; s[i + 6] = age; s[i + 7] = k.life; s[i + 8] = k.from * big; s[i + 9] = k.to * big; s[i + 10] = flame ? 2 : k.grey;
    if (age > 0) { s[i] += WIND.value.x * 0.5 * age; s[i + 1] += s[i + 4] * age; s[i + 2] += WIND.value.y * 0.5 * age; }
  }
  return {
    reset() { n = 0; on.fill(0); embers.fill(0); },
    update(f: Frame) {
      const dt = f.dt, q = p.r; for (let i = 0; i < n; i++) { const o = i * N; if ((s[o + 6] += dt) >= s[o + 7]) { n--; if (i < n) { s.copyWithin(o, n * N, n * N + N); s[o + 6] -= dt; i--; } continue; } const d = Math.exp(-1.4 * dt), wx = WIND.value.x * 0.7, wz = WIND.value.y * 0.7; s[o + 3] = wx + (s[o + 3] - wx) * d; s[o + 5] = wz + (s[o + 5] - wz) * d; s[o] += s[o + 3] * dt; s[o + 1] += s[o + 4] * dt; s[o + 2] += s[o + 5] * dt; }
      for (const e of f.events) if (e.k === 'vehicle' && e.what === 'wreck') embers[e.id & 255] = EMBERS;
      for (const v of f.match.vehicles) {
        const id = v.id & 255, dead = v.health <= 0, fire = (v as Motor).fuse >= 0 && !dead; if (embers[id] > 0) embers[id] -= dt; if (!(dead || fire || (v.health < 35 && v.kind !== 'boat')) || Math.abs(v.pos.x - f.eye.x) + Math.abs(v.pos.z - f.eye.z) > SEEN) { on[id] = 0; continue; }
        vehiclePlace(v, f.alpha, p); const e = VEHICLE_SHAPE[v.kind].engine, x = p.x + q[0] * e.x + q[1] * e.y + q[2] * e.z, y = p.y + q[3] * e.x + q[4] * e.y + q[5] * e.z, z = p.z + q[6] * e.x + q[7] * e.y + q[8] * e.z, k = dead ? KIND.burnt : v.health < 18 ? KIND.bad : KIND.worn;
        if (!on[id]) { on[id] = 1; next[id] = hot[id] = 0; lx[id] = x; lz[id] = z; if (dead && embers[id] <= 0) for (let a = k.every; a < k.life; a += k.every) add(k, x, y, z, v, 0.35, a); } // one that has burnt for long already has its column
        const mx = x - lx[id], mz = z - lz[id], far = Math.sqrt(mx * mx + mz * mz); next[id] -= Math.max(dt / k.every, Math.min(3, far / STEP)); lx[id] = x; lz[id] = z; let back = -next[id]; while (next[id] <= 0) { const u = far > 0.01 ? Math.min(1, back * STEP / far) : 0; add(k, x - mx * u, y, z - mz * u, v, 0.3, 0); next[id] += 1; back -= 1; }
        const burn = fire ? 1 : embers[id] > 0 ? Math.min(1, embers[id] / EMBERS * 1.4) : 0; if (burn > 0) { hot[id] -= dt / KIND.flame.every * (0.25 + burn * 0.75); while (hot[id] <= 0) { hot[id] += 1; add(KIND.flame, x, y - 0.05, z, v, 1.05, 0); } if (stage.glow.on) stage.glow.add(x, y + 0.4, z, 2.4 * burn, 1.1 * burn, 0.3 * burn, 2.6 + Math.sin(f.t * 17 + id) * 0.25); }
      }
      pool.begin(); const night = stage.night; for (let i = 0; i < n; i++) {
        const o = i * N, u = s[o + 6] / s[o + 7], flame = s[o + 10] > 1.5, r = (s[o + 8] + (s[o + 9] - s[o + 8]) * (flame ? u : Math.sqrt(u))) * Math.min(1, u * 9 + 0.15) * Math.min(1, (1 - u) * 3.2), a = i * 2.3 + s[o + 8] * 90, c = Math.cos(a) * r, w = Math.sin(a) * r; m[0] = m[10] = c; m[8] = w; m[2] = -w; m[5] = flame ? r * 1.7 : r; m[12] = s[o]; m[13] = s[o + 1]; m[14] = s[o + 2];
        if (flame) { const l = 1 + night * 1.8, hue = (s[o + 8] - 0.34) * 2; tint[0] = 1.7 * l; tint[1] = (0.8 - hue - u * 0.5) * l; tint[2] = (0.12 - u * 0.09) * l; } else { const g = (s[o + 10] + u * 0.12) * (1 - night * 0.6); tint[0] = g; tint[1] = g * 0.97; tint[2] = g * 0.93; } pool.put(KEY, m, tint);
      } pool.end();
    },
  };
}
