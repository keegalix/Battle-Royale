// Presses roads and building plots into the land: heights along each road, then cut and fill on the grid.
import { BUILDINGS } from '../shared/buildings.ts';
import { HALF } from '../shared/constants.ts';
import { clamp, lerp, smooth } from '../shared/math.ts';
import { Frame, quad, touch, type Plan, type RoadPlan } from './plan.ts';
import { CELL, GN, GV, sampler, type Land } from './terrain.ts';

const nearestOn = (r: RoadPlan, x: number, z: number, out: { d: number; y: number }) => { out.d = 1e9; for (let i = 0; i < r.pts.length - 1; i++) { const a = r.pts[i], b = r.pts[i + 1]; if (Math.abs(a[0] - x) > 12 || Math.abs(a[1] - z) > 12) continue; const ex = b[0] - a[0], ez = b[1] - a[1], t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1), d = Math.hypot(a[0] + ex * t - x, a[1] + ez * t - z); if (d < out.d) { out.d = d; out.y = lerp(r.y[i], r.y[i + 1], t); } } return out; };

/** Works out the height of every road point. Roads made earlier fix the height where later ones meet them. */
export function profileRoads(P: Plan, land: Land): string[] {
  const g = sampler(land.h), lev = sampler(land.lev), done: RoadPlan[] = [], o = { d: 0, y: 0 }, notes: string[] = [];
  for (const r of P.roads) {
    const n = r.pts.length, base = r.pts.map(([x, z]) => Math.max(g(x, z), lev(x, z) + 1.3)), fix = new Map<number, number>(), step = r.pts.map((p, i) => i ? Math.hypot(p[0] - r.pts[i - 1][0], p[1] - r.pts[i - 1][1]) : 0);
    r.pts.forEach(([x, z], i) => { let best = 4.5; for (const q of done) { nearestOn(q, x, z, o); if (o.d < best) { best = o.d; fix.set(i, o.y); } } });
    if (r.span) { const y = P.bridges[r.bridge!].a.y; for (let i = Math.max(0, r.span[0] - 1); i <= Math.min(n - 1, r.span[1] + 1); i++) fix.set(i, y); }
    for (let pass = 0; pass < (r.kind === 'path' ? 1 : r.kind === 'street' ? 2 : 5); pass++) { const c = base.slice(); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -3; k <= 3; k++) { const j = i + k; if (j < 0 || j >= n) continue; s += c[j]; w++; } base[i] = s / w; } }
    // the cone that each fixed height leaves open, then the smoothest road inside it that is nowhere too steep
    for (const [i, y] of fix) base[i] = y; const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + step[i]);
    for (let i = 0; i < n; i++) { let lo = -1e9, hi = 1e9; for (const [f, y] of fix) { const d = Math.abs(cum[i] - cum[f]) * r.steep; lo = Math.max(lo, y - d); hi = Math.min(hi, y + d); } if (lo > hi + 0.01) { notes.push(`${r.kind} at ${r.pts[i].map(v => v | 0)} cannot climb: ${(lo - hi).toFixed(1)} m short`); base[i] = (lo + hi) / 2; break; } base[i] = clamp(base[i], lo, hi); }
    const up = base.slice(), dn = base.slice(); for (let i = 1; i < n; i++) { const d = step[i] * r.steep; up[i] = Math.min(up[i], up[i - 1] + d); dn[i] = Math.max(dn[i], dn[i - 1] - d); } for (let i = n - 2; i >= 0; i--) { const d = step[i + 1] * r.steep; up[i] = Math.min(up[i], up[i + 1] + d); dn[i] = Math.max(dn[i], dn[i + 1] - d); }
    r.y = up.map((u, i) => (u + dn[i]) / 2); done.push(r);
  }
  return notes;
}

/** Cuts and fills the grid so roads lie level across and plots are flat. */
export function gradeLand(P: Plan, land: Land): void {
  const h = land.h, n = GV * GV, wy = new Float32Array(n), ww = new Float32Array(n), wm = new Float32Array(n), hold = new Float32Array(n);
  for (const r of P.roads) for (let i = 0; i < r.pts.length - 1; i++) {
    if (r.span && i >= r.span[0] && i < r.span[1]) continue;
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], hw = r.width / 2 + r.pave, flat = hw + (r.kind === 'path' ? 1.2 : 3.4), far = r.kind === 'path' ? 7 : 26, R = flat + far, ex = bx - ax, ez = bz - az, el = ex * ex + ez * ez || 1;
    for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R + HALF) / CELL)); j <= Math.min(GN, Math.ceil((Math.max(az, bz) + R + HALF) / CELL)); j++) for (let q = Math.max(0, Math.floor((Math.min(ax, bx) - R + HALF) / CELL)); q <= Math.min(GN, Math.ceil((Math.max(ax, bx) + R + HALF) / CELL)); q++) {
      const x = q * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - ax) * ex + (z - az) * ez) / el, 0, 1), d = Math.hypot(ax + ex * t - x, az + ez * t - z); if (d > R) continue; const k = j * GV + q, y = lerp(r.y[i], r.y[i + 1], t);
      let w = d < flat ? 1 : 1 - smooth(0, clamp(3 + Math.abs(y - h[k]) * 2.6, 5, far), d - flat); if (w <= 0) continue; w *= smooth(-3, 3, land.bank[k]); if (land.lev[k] > 1 && land.bank[k] > 900 && h[k] < land.lev[k]) w *= 0.02;
      const p = w ** 6 + 1e-9; wy[k] += y * p; ww[k] += p; wm[k] = Math.max(wm[k], w);
    }
  }
  for (let k = 0; k < n; k++) if (wm[k] > 0) h[k] = lerp(h[k], wy[k] / ww[k], wm[k]);
  // plots: those close together share one level
  const g = sampler(h), L = P.plots, up = L.map((_, i) => i), root = (i: number): number => up[i] === i ? i : (up[i] = root(up[i])), box = L.map(p => quad(p.x, p.z, BUILDINGS[p.type].w / 2 + 4.8, BUILDINGS[p.type].d / 2 + 4.8, p.yaw));
  for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) if (Math.hypot(L[i].x - L[j].x, L[i].z - L[j].z) < 50 && touch(box[i], box[j])) up[root(i)] = root(j);
  const sum = new Map<number, [number, number]>(); L.forEach((p, i) => { const f = new Frame(p.x, p.z, p.yaw), d = BUILDINGS[p.type].d / 2, a = f.at(0, -d - 2), y = (g(p.x, p.z) + g(...a)) / 2, s = sum.get(root(i)) ?? [0, 0]; s[0] += y; s[1]++; sum.set(root(i), s); });
  L.forEach((p, i) => { const s = sum.get(root(i))!; p.y = Math.max(1.3, Math.round(s[0] / s[1] * 50) / 50); });
  const pw = new Float32Array(n), py = new Float32Array(n);
  L.forEach(p => { const b = BUILDINGS[p.type], f = new Frame(p.x, p.z, -p.yaw), R = Math.hypot(b.w, b.d) / 2 + 14, c = Math.cos(p.yaw), s = Math.sin(p.yaw); void f;
    for (let j = Math.max(0, Math.floor((p.z - R + HALF) / CELL)); j <= Math.min(GN, Math.ceil((p.z + R + HALF) / CELL)); j++) for (let q = Math.max(0, Math.floor((p.x - R + HALF) / CELL)); q <= Math.min(GN, Math.ceil((p.x + R + HALF) / CELL)); q++) {
      const dx = q * CELL - HALF - p.x, dz = j * CELL - HALF - p.z, u = Math.abs(dx * c - dz * s) - b.w / 2, v = Math.abs(dx * s + dz * c) - b.d / 2, k = j * GV + q, d = Math.max(u, v), w = d < 4.7 ? 1 : (1 - smooth(4.7, 13, Math.hypot(Math.max(0, u), Math.max(0, v)))) * (1 - wm[k]); if (w > pw[k]) { pw[k] = w; py[k] = p.y; }
    } });
  for (let k = 0; k < n; k++) if (pw[k] > 0) h[k] = lerp(h[k], py[k], pw[k]); void hold;
}
