// The roads as drivers know them: a net of points along the middle, with what fits on each side, how fast one goes there, and the quickest way from one point to a goal. Made once from the island.
import type { Vec3 } from '../shared/math.ts';
import type { World } from '../shared/types.ts';
import { ROAD } from './difficulty.ts';
export interface Net {
  n: number; x: Float32Array; y: Float32Array; z: Float32Array; /** direction of the road */ tx: Float32Array; tz: Float32Array; half: Float32Array; /** metres from the middle to the lane */ lane: Float32Array; /** what is free: 1 the lane on its right, 2 the middle, 4 the lane on its left */ free: Uint8Array;
  /** m/s that suit the place */ pace: Float32Array; /** no house near: not a place to get out */ bare: Uint8Array; start: Int32Array; to: Int32Array; len: Float32Array;
}
const nets = new WeakMap<World, Net>();
export function netOf(w: World): Net {
  const have = nets.get(w); if (have) return have; const X: number[] = [], Y: number[] = [], Z: number[] = [], TX: number[] = [], TZ: number[] = [], H: number[] = [], L: number[] = [], P: number[] = [], road: number[] = [], end: number[] = [], A: number[] = [], B: number[] = [];
  w.roads.forEach((r, ri) => { if (r.kind !== 'highway' && r.kind !== 'street' && r.kind !== 'track' || r.pts.length < 2) return; const base = X.length, l = r.pts, n = l.length;
    for (let i = 0; i < n; i++) { const a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], d = Math.hypot(b.x - a.x, b.z - a.z) || 1; X.push(l[i].x); Y.push(l[i].y); Z.push(l[i].z); TX.push((b.x - a.x) / d); TZ.push((b.z - a.z) / d); H.push(r.width / 2); L.push(r.kind === 'track' ? 0.5 : Math.min(r.width / 4, 1.9)); road.push(ri); end.push(i === 0 || i === n - 1 ? 1 : 0); const q = w.placeAt(l[i].x, l[i].z), town = q && q.kind !== 'landmark' && q.kind !== 'farm' && Math.hypot(q.x - l[i].x, q.z - l[i].z) < q.r; P.push(r.kind === 'track' ? ROAD.track : town || r.kind === 'street' ? ROAD.town : ROAD.open); if (i) { A.push(base + i - 1); B.push(base + i); } } });
  for (const b of w.bridges) if (b.kind === 'road') for (let i = 0; i < X.length; i++) { const dx = b.b.x - b.a.x, dz = b.b.z - b.a.z, t = ((X[i] - b.a.x) * dx + (Z[i] - b.a.z) * dz) / (dx * dx + dz * dz); if (t > -0.1 && t < 1.1 && Math.hypot(b.a.x + dx * t - X[i], b.a.z + dz * t - Z[i]) < 6) P[i] = Math.min(P[i], ROAD.bridge); }
  // where roads meet: every end to the nearest point of each other road, and points of two roads that lie on each other
  for (let i = 0; i < X.length; i++) { const near = new Map<number, number>(); for (let j = 0; j < X.length; j++) { if (road[i] === road[j] || Math.abs(Y[i] - Y[j]) > 1.6) continue; const d = Math.hypot(X[i] - X[j], Z[i] - Z[j]); if (d > (end[i] ? 12 : 4.5)) continue; const k = near.get(road[j]); if (k === undefined || d < Math.hypot(X[i] - X[k], Z[i] - Z[k])) near.set(road[j], j); } for (const j of near.values()) { A.push(i); B.push(j); } }
  const n = X.length, start = new Int32Array(n + 1), out = { x: 0, y: 0, z: 0 }, free = new Uint8Array(n), bare = new Uint8Array(n).fill(1); for (let i = 0; i < A.length; i++) { start[A[i] + 1]++; start[B[i] + 1]++; } for (let i = 0; i < n; i++) start[i + 1] += start[i]; const pos = start.slice(), to = new Int32Array(A.length * 2), len = new Float32Array(A.length * 2); for (let i = 0; i < A.length; i++) { const a = A[i], b = B[i], d = Math.max(0.2, Math.hypot(X[a] - X[b], Z[a] - Z[b])); to[pos[a]] = b; len[pos[a]++] = d; to[pos[b]] = a; len[pos[b]++] = d; }
  for (let i = 0; i < n; i++) { const yaw = Math.atan2(-TX[i], -TZ[i]); for (let k = 0; k < 3; k++) { const off = (1 - k) * L[i], x = X[i] - TZ[i] * off, z = Z[i] + TX[i] * off, y = w.floor(x, Y[i], z, 0.6); if (!w.pushOut(x, y + 0.8, z, 1.1, 0.42, 2.8, yaw, out)) free[i] |= 1 << k; } for (const b of w.buildings) if (Math.abs(b.plot.x - X[i]) < 38 && Math.abs(b.plot.z - Z[i]) < 38) { bare[i] = 0; break; } }
  const f = (l: number[]) => Float32Array.from(l), net: Net = { n, x: f(X), y: f(Y), z: f(Z), tx: f(TX), tz: f(TZ), half: f(H), lane: f(L), free, pace: f(P), bare, start, to, len }; nets.set(w, net); return net;
}
/** The point of the net nearest to a place, or -1. */
export function nearestRoad(net: Net, x: number, z: number, within: number): number { let best = -1, d = within * within; for (let i = 0; i < net.n; i++) { const dx = net.x[i] - x, dz = net.z[i] - z, q = dx * dx + dz * dz; if (q < d && net.free[i]) { d = q; best = i; } } return best; }

// ---- the quickest way. Working memory is shared: a search is done in one go
let g = new Float64Array(0), from = new Int32Array(0), seen = new Int32Array(0), run = 0; const hk: number[] = [], hv: number[] = [];
function push(k: number, v: number) { let i = hk.length; hk.push(k); hv.push(v); while (i) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; } hk[i] = k; hv[i] = v; }
function pop(): number { const out = hv[0], k = hk.pop()!, v = hv.pop()!, n = hk.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; } hk[i] = k; hv[i] = v; } return out; }
/** Fills `way` with the points from s to wherever it is best to get out for a goal. Returns the seconds it takes with the walk at the end, or Infinity. `barred`: points to keep away from. */
export function quickest(net: Net, s: number, goal: Vec3, way: number[], barred: (i: number) => boolean): number {
  way.length = 0; if (g.length < net.n) { g = new Float64Array(net.n); from = new Int32Array(net.n); seen = new Int32Array(net.n); run = 0; } run++; hk.length = hv.length = 0; g[s] = 0; from[s] = -1; seen[s] = run; push(0, s); let best = Infinity, end = -1;
  while (hk.length) { const k = hk[0], i = pop(); if (k > g[i] + 1e-4) continue; if (k >= best) break; const d = Math.hypot(net.x[i] - goal.x, net.z[i] - goal.z), v = k + d * ROAD.walk + (net.bare[i] ? ROAD.bare : 0) + (d < 14 ? 1 : 0); if (v < best) { best = v; end = i; }
    for (let e = net.start[i]; e < net.start[i + 1]; e++) { const j = net.to[e]; if (!net.free[j] || barred(j)) continue; const q = k + net.len[e] / (Math.min(net.pace[i], net.pace[j]) * 0.85); if (seen[j] === run && g[j] <= q) continue; seen[j] = run; g[j] = q; from[j] = i; push(q, j); } }
  if (end < 0) return Infinity; for (let i = end; i >= 0; i = from[i]) way.push(i); way.reverse(); return best;
}
