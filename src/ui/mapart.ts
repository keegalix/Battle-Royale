// The island as a printed map: tints by height, shaded slopes, contour lines, woods, water in bands, roads and houses. Drawn once from the world itself.
import { HALF, WORLD } from '../shared/constants.ts';
import { BUILDINGS } from '../shared/buildings.ts';
import { clamp, smooth } from '../shared/math.ts';
import type { Road, World } from '../shared/types.ts';
export interface MapArt { canvas: HTMLCanvasElement; roads: { kind: Road['kind']; width: number; path: Path2D }[]; houses: Path2D; bridges: Path2D }
type C = readonly [number, number, number]; const hex = (s: string): C => { const n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const SEA_DEEP = '#4f858d'; const WATER = ['#a3c9bf', '#83b3b1', '#669aa0', SEA_DEEP].map(hex), LAND = ['#dcd6a4', '#d6cd97', '#d1c48d', '#cbb985', '#c6ae80', '#c4a883', '#cbb294', '#d9c5aa', '#e9dbc4', '#f3ead8'].map(hex), WOOD = hex('#9aa66c'), SAND = hex('#efdfb4'), ROCK = hex('#bfae98'), PAVED = hex('#ddd3bf'), LINE = hex('#7a5636');
const N = WORLD / 4 + 1;
/** `rest` is called now and then so that the page stays alive while this works. */
export async function drawIsland(w: World, rest: () => Promise<void> = async () => {}): Promise<MapArt> {
  const h = new Float32Array(N * N), d = new Float32Array(N * N), wood = new Float32Array(130 * 130); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * 4 - HALF, z = j * 4 - HALF, y = w.ground(x, z), l = w.waterLevel(x, z); h[j * N + i] = y; d[j * N + i] = l > y ? l - y : -0.6; }
  for (const t of w.trees) if (t.kind !== 3) { const i = Math.floor((t.x + HALF) / 16) + 1, j = Math.floor((t.z + HALF) / 16) + 1; if (i > 0 && j > 0 && i < 129 && j < 129) wood[j * 130 + i] += 1; } await rest();
  const soft = new Float32Array(wood.length); for (let j = 1; j < 129; j++) for (let i = 1; i < 129; i++) { let s = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) s += wood[(j + b) * 130 + i + a] * (a && b ? 1 : a || b ? 2 : 4); soft[j * 130 + i] = s / 16; }
  const e = document.createElement('canvas'); e.width = e.height = WORLD; const q = e.getContext('2d')!, img = q.createImageData(WORLD, 128), px = img.data, made: ReturnType<World['surface']>[] = new Array(HALF).fill('grass');
  for (let row = 0; row < WORLD; row++) {
    const v = row / 4, j = Math.min(N - 2, v | 0), b = v - j, o = (row % 128) * WORLD * 4, wv = clamp((row + 0.5) / 16 + 0.5, 0, 128.99), wj = wv | 0, wb = wv - wj;
    for (let c = 0; c < WORLD; c++) {
      const u = c / 4, i = Math.min(N - 2, u | 0), a = u - i, k = j * N + i, h00 = h[k], h10 = h[k + 1], h01 = h[k + N], h11 = h[k + N + 1], y = (h00 * (1 - a) + h10 * a) * (1 - b) + (h01 * (1 - a) + h11 * a) * b, dep = (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + N] * (1 - a) + d[k + N + 1] * a) * b, dx = ((h10 - h00) * (1 - b) + (h11 - h01) * b) / 4, dz = ((h01 - h00) * (1 - a) + (h11 - h10) * a) / 4, p = o + c * 4; let r: number, g: number, l: number;
      if (dep > 0) { const t = WATER[dep < 1.2 ? 0 : dep < 3.5 ? 1 : dep < 8 ? 2 : 3]; r = t[0]; g = t[1]; l = t[2]; if (dep < 0.22) { r *= 0.62; g *= 0.66; l *= 0.68; } }
      else {
        if (!(row & 1) && !(c & 1)) made[c >> 1] = w.surface(c - HALF + 1, row - HALF + 1); const s = made[c >> 1], t = s === 'sand' ? SAND : s === 'rock' && y < 90 ? ROCK : s === 'concrete' ? PAVED : LAND[Math.min(LAND.length - 1, Math.max(0, y / 10 | 0))]; r = t[0]; g = t[1]; l = t[2];
        const wu = clamp((c + 0.5) / 16 + 0.5, 0, 128.99), wi = wu | 0, wa = wu - wi, wk = wj * 130 + wi, f = smooth(0.42, 0.62, (soft[wk] * (1 - wa) + soft[wk + 1] * wa) * (1 - wb) + (soft[wk + 130] * (1 - wa) + soft[wk + 131] * wa) * wb) * (s === 'sand' ? 0 : 0.85); r += (WOOD[0] - r) * f; g += (WOOD[1] - g) * f; l += (WOOD[2] - l) * f;
        const sh = clamp(1 + (dx * 0.55 + dz * 0.6), 0.68, 1.14); r *= sh; g *= sh; l *= sh + (1 - sh) * 0.25;
        // a line every ten metres of height, a stronger one every fifty
        const st = y / 10, fl = Math.floor(st), edge = Math.min(st - fl, fl + 1 - st) * 10 / Math.max(0.04, Math.hypot(dx, dz)), five = Math.round(st) % 5 === 0; if (edge < (five ? 0.95 : 0.65) && y > 3) { const m = five ? 0.5 : 0.3; r += (LINE[0] - r) * m; g += (LINE[1] - g) * m; l += (LINE[2] - l) * m; }
      } px[p] = r; px[p + 1] = g; px[p + 2] = l; px[p + 3] = 255;
    } if (row % 128 === 127) { q.putImageData(img, 0, row - 127); if (row % 256 === 255) await rest(); }
  }
  const art: MapArt = { canvas: e, roads: [], houses: new Path2D(), bridges: new Path2D() };
  for (const r of w.roads) { const p = new Path2D(); r.pts.forEach((t, i) => i ? p.lineTo(t.x, t.z) : p.moveTo(t.x, t.z)); art.roads.push({ kind: r.kind, width: r.width, path: p }); }
  for (const b of w.bridges) { const l = Math.hypot(b.b.x - b.a.x, b.b.z - b.a.z) || 1, nx = -(b.b.z - b.a.z) / l * (b.width / 2 + 1.5), nz = (b.b.x - b.a.x) / l * (b.width / 2 + 1.5); for (const s of [1, -1]) { art.bridges.moveTo(b.a.x + nx * s, b.a.z + nz * s); art.bridges.lineTo(b.b.x + nx * s, b.b.z + nz * s); } }
  for (const p of w.plots) { const f = BUILDINGS[p.type], c = Math.cos(p.yaw), s = Math.sin(p.yaw), at = (x: number, z: number): [number, number] => [p.x + x * c + z * s, p.z - x * s + z * c], a = f.w / 2, b = f.d / 2; art.houses.moveTo(...at(-a, -b)); art.houses.lineTo(...at(a, -b)); art.houses.lineTo(...at(a, b)); art.houses.lineTo(...at(-a, b)); art.houses.closePath(); }
  q.translate(HALF, HALF); streets(q, art, 1); return art;
}
/** Roads, bridges and houses as lines, in metres. `k`: pixels for a metre, so that thin things never vanish. */
export function streets(q: CanvasRenderingContext2D, m: MapArt, k: number) {
  const thin = (w: number, least: number) => Math.max(w, least / k); q.lineCap = 'round'; q.lineJoin = 'round';
  const each = (kinds: string[], colour: string, width: (w: number) => number, dash: number[] = []) => { q.strokeStyle = colour; q.setLineDash(dash.map(v => v / Math.min(k, 1.6))); for (const r of m.roads) if (kinds.includes(r.kind)) { q.lineWidth = width(r.width); q.stroke(r.path); } q.setLineDash([]); };
  each(['path'], '#8a6644', () => thin(1.6, 1.1), [4, 5]); each(['track'], '#8a6644', w => thin(w, 2.6)); each(['track'], '#ead7ae', w => thin(w - 2, 1.3)); each(['rail'], '#4a3b33', () => thin(3.4, 2.2)); q.lineCap = 'butt'; each(['rail'], '#f3e8d0', () => thin(1.8, 1.1), [7, 7]); q.lineCap = 'round';
  each(['street'], '#8a6644', w => thin(w + 2, 2.6)); each(['highway'], '#7a4a24', w => thin(w + 3, 3.4)); each(['street'], '#fbf4e2', w => thin(w - 0.5, 1.5)); each(['highway'], '#eab54c', w => thin(w, 2));
  q.lineCap = 'butt'; q.strokeStyle = '#4a3b33'; q.lineWidth = thin(1.8, 1.2); q.stroke(m.bridges); q.fillStyle = '#5b4138'; q.fill(m.houses);
}
