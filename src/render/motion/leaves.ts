// Where the leaves of the trees are, for the camera: they are drawn but nothing in the world stops at them (shots and people pass). Same shapes as FULL in foliage.ts, a little generous.
import { HALF } from '../../shared/constants.ts';
import type { Tree } from '../../shared/types.ts';
const CELL = 8, N = 2 * HALF / CELL, WIDEST = 5;
/** cones: foot, radius there, height, all times the height of the tree. balls: height, radius, half height */
const CONES = [[0.13, 0.235, 0.3], [0.31, 0.19, 0.28], [0.48, 0.145, 0.27], [0.66, 0.09, 0.34]] as const;
const BALLS: Record<number, readonly (readonly [number, number, number])[]> = { 1: [[0.7, 0.29, 0.29], [0.57, 0.36, 0.16]], 2: [[0.72, 0.18, 0.29], [0.53, 0.2, 0.14]], 3: [[0.38, 0.95, 0.6]] };
export interface Leaves { /** is this point among leaves, or within `pad` metres of them? */ inside(x: number, y: number, z: number, pad: number): boolean; /** how much of the way between two points is among leaves, 0..1, felt at n points; the first point does not count */ along(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad: number, n: number): number }
export function leavesOf(trees: readonly Tree[]): Leaves {
  const at = (v: number) => Math.min(N - 1, Math.max(0, Math.floor((v + HALF) / CELL))), start = new Uint32Array(N * N + 1), each = (t: Tree, f: (c: number) => void) => { const r = Math.min(WIDEST, t.kind === 3 ? t.h * 1.4 : t.h * 0.37); for (let z = at(t.z - r); z <= at(t.z + r); z++) for (let x = at(t.x - r); x <= at(t.x + r); x++) f(z * N + x); };
  for (const t of trees) each(t, c => { start[c + 1]++; }); for (let c = 0; c < N * N; c++) start[c + 1] += start[c]; const list = new Uint32Array(start[N * N]), next = start.slice(); trees.forEach((t, i) => each(t, c => { list[next[c]++] = i; }));
  const inside = (x: number, y: number, z: number, pad: number) => {
    const c = at(z) * N + at(x);
    for (let k = start[c]; k < start[c + 1]; k++) {
      const t = trees[list[k]], h = t.h, d = Math.hypot(x - t.x, z - t.z), up = y - t.y; if (up < -pad || up > h + pad) continue;
      if (t.kind === 0) { for (const [f, r, e] of CONES) { const u = (up - f * h) / (e * h); if (up > f * h - pad && u < 1 && d < r * h * (1 - Math.max(0, u)) + pad) return true; } }
      else for (const [f, r, e] of BALLS[t.kind]) { const a = d / (r * h + pad), b = (up - f * h) / (e * h + pad); if (a * a + b * b < 1) return true; }
    } return false;
  };
  return { inside, along(ax, ay, az, bx, by, bz, pad, n) { let s = 0; for (let i = 1; i <= n; i++) { const t = i / n; if (inside(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t, pad)) s++; } return s / n; } };
}
