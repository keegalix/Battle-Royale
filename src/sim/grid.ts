// Finds things lying about near a point without looking at all of them. Cells of 32 m.
import { HALF, WORLD } from '../shared/constants.ts';
const CELL = 32, N = WORLD / CELL, at = (v: number) => { const c = Math.floor((v + HALF) / CELL); return c < 0 ? 0 : c >= N ? N - 1 : c; };
export class Grid<T extends { x: number; z: number }> {
  private cells: T[][] = Array.from({ length: N * N }, () => []);
  add(t: T) { this.cells[at(t.z) * N + at(t.x)].push(t); }
  /** Must be called before the thing moves. */
  remove(t: T) { const c = this.cells[at(t.z) * N + at(t.x)], i = c.indexOf(t); if (i >= 0) { c[i] = c[c.length - 1]; c.pop(); } }
  near(x: number, z: number, r: number, out: T[]): T[] {
    out.length = 0; const x1 = at(x + r), z1 = at(z + r), q = r * r;
    for (let j = at(z - r); j <= z1; j++) for (let i = at(x - r); i <= x1; i++) { const c = this.cells[j * N + i]; for (let k = 0; k < c.length; k++) { const t = c[k], dx = t.x - x, dz = t.z - z; if (dx * dx + dz * dz <= q) out.push(t); } }
    return out;
  }
}
