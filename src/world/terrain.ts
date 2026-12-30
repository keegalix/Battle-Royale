// The shape of the land: coast, hills, river, lake, and the level ground under places. Heights live on a 4 m grid and are read
// with the same two triangles per square that get drawn, so feet touch exactly what the eye sees.
import { HALF, WORLD } from '../shared/constants.ts';
import { clamp, lerp, smooth } from '../shared/math.ts';
import { fbm, ridge, vn } from './noise.ts';

export const CELL = 4, GN = WORLD / CELL, GV = GN + 1;
type P2 = [number, number];

/** Reads a grid with the drawn triangle split: usually (0,0)-(1,0)-(0,1) and (1,1)-(0,1)-(1,0), or the other diagonal, see turned. */
export const sampler = (h: Float32Array) => (x: number, z: number): number => {
  let u = (x + HALF) / CELL, v = (z + HALF) / CELL; u = u < 0 ? 0 : u > GN - 1e-3 ? GN - 1e-3 : u; v = v < 0 ? 0 : v > GN - 1e-3 ? GN - 1e-3 : v;
  const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GV + i, h00 = h[k], h10 = h[k + 1], h01 = h[k + GV], h11 = h[k + GV + 1];
  if (turned(h00, h10, h01, h11)) return a >= b ? h00 + (h10 - h00) * a + (h11 - h10) * b : h00 + (h11 - h01) * a + (h01 - h00) * b;
  return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
};
/** Each square is folded along the diagonal that is more nearly level, so banks and ditches have clean edges. */
export const turned = (h00: number, h10: number, h01: number, h11: number) => Math.abs(h00 - h11) + 1e-4 < Math.abs(h10 - h01);

/** A smooth line through points, cut into equal steps. `sharp` keeps corners. */
export function spline(c: P2[], step: number, sharp = false, closed = false): P2[] {
  const raw: P2[] = [], n = c.length, at = (i: number): P2 => closed ? c[(i + n) % n] : i < 0 ? [2 * c[0][0] - c[1][0], 2 * c[0][1] - c[1][1]] : i >= n ? [2 * c[n - 1][0] - c[n - 2][0], 2 * c[n - 1][1] - c[n - 2][1]] : c[i];
  if (sharp) raw.push(...c); else {
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), k = (a: P2, b: P2) => Math.max(1e-3, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1])));
      const t1 = k(p0, p1), t2 = t1 + k(p1, p2), t3 = t2 + k(p2, p3), m = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
      for (let q = 0; q < m; q++) { const t = t1 + (t2 - t1) * q / m, o: P2 = [0, 0]; for (let d = 0; d < 2; d++) { const a1 = ((t1 - t) * p0[d] + t * p1[d]) / t1, a2 = ((t2 - t) * p1[d] + (t - t1) * p2[d]) / (t2 - t1), a3 = ((t3 - t) * p2[d] + (t - t2) * p3[d]) / (t3 - t2), b1 = ((t2 - t) * a1 + t * a2) / t2, b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1); o[d] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1); } raw.push(o); }
    }
    raw.push(closed ? raw[0] : c[n - 1]);
  }
  const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const L = cum[cum.length - 1], out: P2[] = [];
  if (sharp) { for (let i = 0; i < raw.length - 1; i++) { const d = cum[i + 1] - cum[i], m = Math.max(1, Math.round(d / step)); for (let q = 0; q < m; q++) out.push([lerp(raw[i][0], raw[i + 1][0], q / m), lerp(raw[i][1], raw[i + 1][1], q / m)]); } out.push(raw[raw.length - 1]); return out; }
  const m = Math.max(1, Math.round(L / step)); let j = 0;
  for (let q = 0; q <= m; q++) { const s = L * q / m; while (j < cum.length - 2 && cum[j + 1] < s) j++; const f = clamp((s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1); out.push([lerp(raw[j][0], raw[j + 1][0], f), lerp(raw[j][1], raw[j + 1][1], f)]); }
  return out;
}

// ---- the coast, clockwise from the north. Drawn by hand
export const COAST: P2[] = [[-150, -930], [-40, -862], [70, -838], [180, -880], [300, -945], [450, -915], [590, -952], [770, -915], [925, -800], [950, -640], [872, -500], [800, -400], [835, -290], [935, -210], [945, -90], [890, 0], [985, 90], [965, 175], [850, 225], [768, 300], [742, 390], [742, 500], [742, 610], [800, 680], [905, 720], [880, 820], [740, 868], [600, 850], [500, 890], [370, 950], [260, 900], [130, 905], [20, 962], [-120, 940], [-215, 862], [-330, 812], [-450, 808], [-560, 862], [-690, 885], [-850, 810], [-925, 660], [-850, 510], [-905, 360], [-965, 190], [-860, 60], [-800, -20], [-880, -120], [-965, -230], [-950, -400], [-925, -540], [-850, -720], [-670, -860], [-480, -930], [-300, -890]];
/** Where the coast is a cliff: x, z, radius. */
const CLIFFS = [[-900, -560, 300], [-600, -880, 280], [900, -760, 300], [640, -950, 220], [-880, 700, 190], [975, 120, 130], [-150, -930, 120], [20, 960, 110]];
/** Hills: x, z, height, radius, how pointed. */
const HILLS = [[-480, -590, 98, 330, 1.35], [-690, -620, 60, 240, 1.3], [-590, -430, 34, 210, 1.5], [-300, -570, 62, 190, 1.2], [-130, -720, 44, 230, 1.5], [110, -740, 34, 260, 1.7], [-320, -60, 17, 150, 1.3], [450, 50, 24, 200, 1.4], [650, -680, 15, 330, 1.1], [-790, -330, 30, 230, 1.2], [-720, 330, 20, 260, 1.3], [-20, 760, 22, 210, 1.4], [820, -390, 22, 200, 1.4], [420, -490, 18, 200, 1.3], [-300, 480, 15, 210, 1.3], [-860, 710, 26, 210, 1.0], [970, 110, 20, 170, 1.0], [270, 385, 17, 170, 1.3], [-120, 330, 9, 130, 1.4], [600, 720, 15, 200, 1.4], [-870, 180, 14, 180, 1.3], [110, -40, 6, 120, 1.4]];

// ---- the river Wend: x, z, half width
export const RIVER: [number, number, number][] = [[-262, -425, 20], [-225, -350, 12], [-165, -290, 12], [-90, -238, 13], [-28, -165, 14], [2, -70, 14], [-22, 25, 15], [-66, 118, 15], [-52, 215, 15], [22, 300, 16], [96, 390, 17], [122, 490, 19], [112, 590, 22], [148, 690, 27], [182, 770, 34], [198, 850, 46], [205, 950, 70]];
export const RIVER_TOP = 9, POOL: P2 = [-262, -425];
export const LAKE = { x: -565, z: -80, rx: 112, rz: 70, yaw: 0.35, level: 17 };
/** Dredged water in front of the quay at Port Brannock. */
export const BASIN = { x0: 738, x1: 875, z0: 384, z1: 620, y: -7 };
export const QUARRY = { x: -782, z: -322, r: 82, floor: 11 };
const lakeAt = (x: number, z: number) => { const dx = x - LAKE.x, dz = z - LAKE.z, c = Math.cos(LAKE.yaw), s = Math.sin(LAKE.yaw), u = (dx * c - dz * s) / LAKE.rx, v = (dx * s + dz * c) / LAKE.rz; return (Math.hypot(u, v) - 1) * 80 + (vn(x / 34 + 3, z / 34) - 0.5) * 30; };   // metres outside the shore, roughly

export interface Pad { x: number; z: number; yaw: number; hw: number; hd: number; y: number; /** slope along local x and z */ tx?: number; tz?: number; blend: number }
export interface River { pts: { x: number; z: number; w: number; level: number }[] }
export interface Land { h: Float32Array; lev: Float32Array; /** metres inland from the coast, on the grid */ inland: Float32Array; /** metres from the middle of the river minus its half width; big when far */ bank: Float32Array; cliff: Float32Array; river: River }

export function shapeLand(pads: Pad[]): Land {
  const n = GV * GV, h = new Float32Array(n), lev = new Float32Array(n), inland = new Float32Array(n), bank = new Float32Array(n).fill(999), cliff = new Float32Array(n), rl = new Float32Array(n);
  // distance to the coast on a coarse grid, then wobbled
  const poly = spline(COAST, 14, false, true), Q = 16, qn = WORLD / Q, qv = qn + 1, sd = new Float32Array(qv * qv);
  for (let j = 0; j < qv; j++) for (let i = 0; i < qv; i++) {
    const x = i * Q - HALF, z = j * Q - HALF; let d = 1e9, inside = false;
    for (let k = 0; k < poly.length - 1; k++) { const [ax, az] = poly[k], [bx, bz] = poly[k + 1], ex = bx - ax, ez = bz - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez), 0, 1), px = ax + ex * t - x, pz = az + ez * t - z, q = px * px + pz * pz; if (q < d) d = q; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside; }
    sd[j * qv + i] = Math.sqrt(d) * (inside ? 1 : -1);
  }
  const coast = (x: number, z: number) => { const u = clamp((x + HALF) / Q, 0, qn - 1e-3), v = clamp((z + HALF) / Q, 0, qn - 1e-3), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * qv + i; return (sd[k] * (1 - a) + sd[k + 1] * a) * (1 - b) + (sd[k + qv] * (1 - a) + sd[k + qv + 1] * a) * b; };
  // the river, as distance and level on the grid
  const pts: River['pts'] = [], line = spline(RIVER.map(r => [r[0], r[1]] as P2), 6), cum = RIVER.map((r, i) => { let b = 0, bd = 1e9; line.forEach((p, k) => { const d = Math.hypot(p[0] - r[0], p[1] - r[1]); if (d < bd) { bd = d; b = k; } }); return i ? b : 0; }), sea = cum[12];
  line.forEach((p, k) => { let i = 0; while (i < cum.length - 2 && cum[i + 1] <= k) i++; const f = clamp((k - cum[i]) / Math.max(1, cum[i + 1] - cum[i]), 0, 1); pts.push({ x: p[0], z: p[1], w: lerp(RIVER[i][2], RIVER[i + 1][2], f), level: k < 6 ? RIVER_TOP : Math.max(0, RIVER_TOP * (1 - (k - 6) / (sea - 6))) }); });
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k], b = pts[k + 1], R = Math.max(a.w, b.w) + 75, i0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - R + HALF) / CELL)), i1 = Math.min(GN, Math.ceil((Math.max(a.x, b.x) + R + HALF) / CELL)), j0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - R + HALF) / CELL)), j1 = Math.min(GN, Math.ceil((Math.max(a.z, b.z) + R + HALF) / CELL)), ex = b.x - a.x, ez = b.z - a.z, el = ex * ex + ez * ez;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / el, 0, 1), d = Math.hypot(a.x + ex * t - x, a.z + ez * t - z) - lerp(a.w, b.w, t), q = j * GV + i; if (d < bank[q]) { bank[q] = d; rl[q] = lerp(a.level, b.level, t); } }
  }
  const P = pads.map(p => ({ ...p, c: Math.cos(p.yaw), s: Math.sin(p.yaw), R: Math.hypot(p.hw, p.hd) + p.blend }));
  for (let j = 0; j < GV; j++) for (let i = 0; i < GV; i++) {
    const k = j * GV + i, x = i * CELL - HALF, z = j * CELL - HALF, edge = Math.min(HALF - Math.abs(x), HALF - Math.abs(z));
    let c = 0; for (const q of CLIFFS) { const d = Math.hypot(x - q[0], z - q[1]); if (d < q[2]) c = Math.max(c, smooth(q[2], q[2] * 0.65, d)); }
    const s = coast(x, z) + (vn(x / 62 + 40, z / 62) - 0.5) * (26 + c * 16) + (vn(x / 21, z / 21 + 9) - 0.5) * (7 + c * 10); inland[k] = s; cliff[k] = c;
    if (s < 0) { h[k] = Math.max(-13, c > 0.3 ? s * lerp(0.1, 0.55, c) : s * 0.085) - (edge < 30 ? (30 - edge) * 0.1 : 0); lev[k] = 0; continue; }
    // hills added together, sharpened by crests
    let m = 0; for (const q of HILLS) { const dx = x - q[0], dz = z - q[1], d2 = dx * dx + dz * dz; if (d2 < q[3] * q[3]) m += q[2] * (1 - Math.sqrt(d2) / q[3]) ** q[4]; }
    const rough = smooth(12, 60, m); let y = 9 + fbm(x / 210, z / 210) * 5.5 + fbm(x / 58 + 7, z / 58) * 1.1 + m * lerp(1, 0.74 + 0.5 * ridge((x * 0.8 + z * 0.6) / 120 + 2, (z * 0.8 - x * 0.6) / 95 + 5) ** 1.5, rough);
    if (rough > 0) { const q = 7, t = y / q, f = t - Math.floor(t); y = lerp(y, (Math.floor(t) + smooth(0.15, 0.85, f)) * q, rough * 0.7 * smooth(0.35, 0.65, vn(x / 80 + 31, z / 80))); } // rock steps on the high ground
    y = Math.max(y, 3.2);
    const beach = 0.35 + 0.05 * s + 0.0012 * s * s, rock = 0.6 + s * 2.1; const lim = lerp(beach, rock, c * c); y = Math.min(y, lim + Math.max(0, y - lim) * smooth(40, 170, s)); lev[k] = 0;
    for (const p of P) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > p.R || Math.abs(dz) > p.R) continue; const u = dx * p.c - dz * p.s, v = dx * p.s + dz * p.c, d = Math.hypot(Math.max(0, Math.abs(u) - p.hw), Math.max(0, Math.abs(v) - p.hd)); if (d < p.blend) y = lerp(p.y + (p.tx ?? 0) * clamp(u, -p.hw - 20, p.hw + 20) + (p.tz ?? 0) * clamp(v, -p.hd - 20, p.hd + 20), y, smooth(0, 1, (d + (vn(x / 27 + 13, z / 27) - 0.5) * Math.min(d, 24)) / p.blend)); }
    // quarry: steps down to a floor
    { const d = Math.hypot(x - QUARRY.x, (z - QUARRY.z) * 1.12) + (vn(x / 30, z / 30) - 0.5) * 12, out = d - QUARRY.r * 0.5; if (d < QUARRY.r + 12) { const step = 6, lvl = QUARRY.floor + Math.ceil(clamp(out / 13, 0, 9)) * step - step * smooth(0.62, 0, (((out / 13) % 1) + 1) % 1) * (out > 0 ? 1 : 0); y = Math.min(y, Math.max(QUARRY.floor, lvl)); } }
    // lake
    { const d = Math.abs(x - LAKE.x) < 230 && Math.abs(z - LAKE.z) < 230 ? lakeAt(x, z) : 999; if (d < 90) { const L = LAKE.level; if (d < 40) lev[k] = L; y = d < 0 ? L + Math.max(-6.5, d * 0.24) + 0.1 : lerp(clamp(y, L + 0.25 + d * 0.06, L + 0.7 + d * 0.3), y, smooth(30, 90, d)); } }
    // river valley
    { const d = bank[k]; if (d < 75) { const L = rl[k], pool = Math.hypot(x - POOL[0], z - POOL[1]) < 62 && z < POOL[1] + 6; if (d < 26) lev[k] = L; const lo = L + 0.5 + Math.min(1, d * 0.12), hi = L + 1 + d * (pool ? 2.6 : 0.3); y = d <= 0 ? L - 3.6 * smooth(0, 1, -d / 7) - 0.02 : d < 60 ? lerp(clamp(y, lo, Math.max(lo, hi)), y, smooth(26, 60, d)) : y; } }
    h[k] = y;
  }
  for (let j = 0; j < GV; j++) for (let i = Math.floor((BASIN.x0 + HALF) / CELL); i <= (BASIN.x1 + HALF) / CELL; i++) { const x = i * CELL - HALF, z = j * CELL - HALF; if (z < BASIN.z0 || z > BASIN.z1) continue; const k = j * GV + i, t = smooth(BASIN.x0, BASIN.x0 + 6, x) * smooth(BASIN.x1, BASIN.x1 - 60, x) * smooth(BASIN.z0, BASIN.z0 + 14, z) * smooth(BASIN.z1, BASIN.z1 - 14, z); h[k] = Math.min(h[k], lerp(h[k], BASIN.y, t)); }
  return { h, lev, inland, bank, cliff, river: { pts } };
}
