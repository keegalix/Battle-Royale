// Routes. Outdoors: a grid of 2 m squares whose links were tested against every wall, tree and rock. On top of it hang the nodes of bridges, quays and jetties, and
// those inside buildings. A route is first found over patches of 16 m (coarse), then square by square along that (fine), then pulled straight where nothing is in the way.
import { HALF, STEP_UP, SWIM_DEPTH } from '../shared/constants.ts';
import type { PathJob, TravelMode } from '../shared/types.ts';
import type { Vec3 } from '../shared/math.ts';
import { trunkRadius, ROCK_SOLID } from './collision.ts';
import type { Nav, NavParts } from './parts.ts';
import type { Deck } from './plan.ts';

const N = HALF, NN = N * N, C = 8, CN = N / C, DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1], LEN = [2, 2.8284, 2, 2.8284, 2, 2.8284, 2, 2.8284], SC = 1 / 16;
const FOOT_R = 0.42, CAR_R = 1.2, HEAD = 1.8, REACH = 3.2, AHEAD = 6, KEEP = 4;
const at = (i: number) => i * 2 + 1 - HALF, cell = (x: number, z: number) => { let i = (x + HALF) >> 1, j = (z + HALF) >> 1; i = i < 0 ? 0 : i >= N ? N - 1 : i; j = j < 0 ? 0 : j >= N ? N - 1 : j; return j * N + i; };

/** Least first. */
class Heap { k = new Float32Array(2048); v = new Int32Array(2048); n = 0;
  push(key: number, val: number) { if (this.n === this.v.length) { const k = new Float32Array(this.n * 2), v = new Int32Array(this.n * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; } let i = this.n++; const { k, v } = this; while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; } k[i] = key; v[i] = val; }
  pop() { const { k, v } = this, out = v[0], key = k[--this.n], val = v[this.n], n = this.n; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; } k[i] = key; v[i] = val; return out; }
}
/** Working memory of one job, handed on to the next when it is done. */
const SLOTS = 16384;
class Desk { g: Float32Array; from: Int32Array; seen: Uint32Array; shut: Uint32Array; inWin: Uint32Array; near = new Uint32Array(CN * CN); run = 0; win = 0; heap = new Heap(); key = new Int32Array(SLOTS); mark = new Uint32Array(SLOTS); fg = new Float32Array(SLOTS); ff = new Int32Array(SLOTS); done = new Uint8Array(SLOTS); count = 0;
  constructor(p: number) { this.g = new Float32Array(p); this.from = new Int32Array(p); this.seen = new Uint32Array(p); this.shut = new Uint32Array(p); this.inWin = new Uint32Array(p); }
  slot(id: number) { let s = (Math.imul(id, 0x9e3779b1) >>> 18) & (SLOTS - 1); while (this.mark[s] === this.win && this.key[s] !== id) s = (s + 1) & (SLOTS - 1); return s; }
}
/** One way of travelling: its own costs, links and patches. */
interface Way { car: boolean; r: number; cost: Uint8Array; link: Uint8Array; piece: Int32Array; px: number[]; pz: number[]; pc: number[]; pcl: Int32Array; adj: number[][]; comp: Int32Array; main: number; low: number }

export function createNav(p: NavParts): Nav {
  const decks = ((p as any).decks ?? []) as Deck[], H = new Float32Array(NN), swim = new Uint8Array(NN), costF = new Uint8Array(NN), costC = new Uint8Array(NN), inside = new Uint8Array(NN);
  const stand = (x: number, z: number) => { const g = p.ground(x, z), l = p.waterLevel(x, z) - SWIM_DEPTH; return l > g ? l : g; };

  // ---------------------------------------------------------------- ground
  for (let k = 0, j = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
    const x = at(i), z = at(j), g = p.ground(x, z), l = p.waterLevel(x, z), deep = l - g; H[k] = deep > SWIM_DEPTH ? l - SWIM_DEPTH : g; if (deep > SWIM_DEPTH) { swim[k] = 1; costF[k] = 52; continue; }
    const sx = Math.max(Math.abs(p.ground(x + 0.95, z) - g), Math.abs(p.ground(x - 0.95, z) - g)) / 0.95, sz = Math.max(Math.abs(p.ground(x, z + 0.95) - g), Math.abs(p.ground(x, z - 0.95) - g)) / 0.95, s = Math.sqrt(sx * sx + sz * sz); if (s > 0.98) continue;
    const f = p.surface(x, z), hard = f === 'road' || f === 'concrete'; costF[k] = (deep > 0.5 ? 28 : hard ? 13 : f === 'sand' ? 18 : 16) + s * 14; if (s < 0.5 && deep < 0.35) costC[k] = (hard ? 8 : f === 'dirt' ? 12 : f === 'sand' ? 34 : 27) + s * 24;
  }
  for (const b of p.buildings) { const hx = (b.boxes.length ? Math.max(...b.boxes.map(q => Math.abs((q.x - b.plot.x) * Math.cos(b.plot.yaw) - (q.z - b.plot.z) * Math.sin(b.plot.yaw)))) : 4) - 0.4, hz = (b.boxes.length ? Math.max(...b.boxes.map(q => Math.abs((q.x - b.plot.x) * Math.sin(b.plot.yaw) + (q.z - b.plot.z) * Math.cos(b.plot.yaw)))) : 4) - 0.4, R = Math.hypot(hx, hz), c = Math.cos(b.plot.yaw), s = Math.sin(b.plot.yaw), porch = b.nav.filter(n => n.outside);
    for (let j = Math.max(0, (b.plot.z - R + HALF) >> 1); j <= Math.min(N - 1, (b.plot.z + R + HALF) >> 1); j++) for (let i = Math.max(0, (b.plot.x - R + HALF) >> 1); i <= Math.min(N - 1, (b.plot.x + R + HALF) >> 1); i++) { const dx = at(i) - b.plot.x, dz = at(j) - b.plot.z; if (Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz && !porch.some(n => Math.hypot(n.x - at(i), n.z - at(j)) < 1.5)) { const k = j * N + i; costF[k] = costC[k] = 0; inside[k] = 1; } } }

  // ---------------------------------------------------------------- what is in the way: boxes, trunks, rocks, sorted into squares of 8 m
  const O: number[][] = [];   // x, z, half x, half z, cos, sin, bottom, top. half z under 0: round, half x is the radius
  for (const b of p.boxes) O.push([b.x, b.z, b.hx, b.hz, Math.cos(b.yaw), Math.sin(b.yaw), b.y - b.hy, b.y + b.hy]);
  for (const b of p.buildings) for (const q of b.boxes) { if (q.y + q.hy < b.plot.y + STEP_UP || q.y - q.hy > b.plot.y + 2.6) continue; const c = cell(q.x, q.z), e = q.hx < 1.5 && q.hz < 1.5 && inside[c] && inside[c + 1] && inside[c - 1] && inside[c + N] && inside[c - N]; if (!e) O.push([q.x, q.z, q.hx, q.hz, Math.cos(q.yaw), Math.sin(q.yaw), q.y - q.hy, q.y + q.hy]); }
  for (const t of p.trees) if (t.kind !== 3) O.push([t.x, t.z, trunkRadius(t.kind, t.h), -1, 1, 0, t.y - 1, t.y + 4]);
  for (const q of p.rocks) if (q.r * ROCK_SOLID.h > STEP_UP * 0.8) O.push([q.x, q.z, q.r * ROCK_SOLID.r, -1, 1, 0, q.y - q.r, q.y + q.r * ROCK_SOLID.h]);
  const ob = new Float32Array(O.length * 8); O.forEach((o, i) => ob.set(o, i * 8));
  const BN = 256, start = new Int32Array(BN * BN + 1), span = (o: number, pad: number, fn: (b: number) => void) => { const q = o * 8, rnd = ob[q + 3] < 0, c = Math.abs(ob[q + 4]), s = Math.abs(ob[q + 5]), ex = (rnd ? ob[q + 2] : ob[q + 2] * c + ob[q + 3] * s) + pad, ez = (rnd ? ob[q + 2] : ob[q + 2] * s + ob[q + 3] * c) + pad, x0 = Math.max(0, (ob[q] - ex + HALF) >> 3), x1 = Math.min(BN - 1, (ob[q] + ex + HALF) >> 3), z0 = Math.max(0, (ob[q + 1] - ez + HALF) >> 3), z1 = Math.min(BN - 1, (ob[q + 1] + ez + HALF) >> 3); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) fn(j * BN + i); };
  for (let o = 0; o < O.length; o++) span(o, CAR_R + 0.1, b => { start[b + 1]++; }); for (let b = 0; b < BN * BN; b++) start[b + 1] += start[b]; const list = new Int32Array(start[BN * BN]), fill = start.slice(); for (let o = 0; o < O.length; o++) span(o, CAR_R + 0.1, b => { list[fill[b]++] = o; });
  /** Does walking from a to b with this much room at the sides touch obstacle o? Heights: along the straight line, or `ground` ones. */
  const touches = (o: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, ground: boolean): boolean => {
    const q = o * 8, dx = bx - ax, dz = bz - az, px = ax - ob[q], pz = az - ob[q + 1]; let t0 = 0, t1 = 1;
    if (ob[q + 3] < 0) { const R = ob[q + 2] + r, L = dx * dx + dz * dz; let t = L ? -(px * dx + pz * dz) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px + dx * t, ez = pz + dz * t; if (ex * ex + ez * ez > R * R) return false; t0 = t1 = t; }
    else { const c = ob[q + 4], s = ob[q + 5], u = px * c - pz * s, v = px * s + pz * c, du = dx * c - dz * s, dv = dx * s + dz * c, hx = ob[q + 2] + r, hz = ob[q + 3] + r;
      if (du > -1e-6 && du < 1e-6) { if (u > hx || u < -hx) return false; } else { let a = (-hx - u) / du, b = (hx - u) / du; if (a > b) { const w = a; a = b; b = w; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; }
      if (dv > -1e-6 && dv < 1e-6) { if (v > hz || v < -hz) return false; } else { let a = (-hz - v) / dv, b = (hz - v) / dv; if (a > b) { const w = a; a = b; b = w; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return false; } }
    const lo = ob[q + 6], hi = ob[q + 7], far = (t1 - t0) * (Math.abs(dx) + Math.abs(dz)) > 1.5; for (let i = 0; i < (far ? 3 : 1); i++) { const t = far ? t0 + (t1 - t0) * i / 2 : (t0 + t1) / 2, h = ground ? stand(ax + dx * t, az + dz * t) : ay + (by - ay) * t; if (hi > h + STEP_UP - 0.03 && lo < h + HEAD) return true; } return false;
  };
  const free = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number, ground: boolean): boolean => {
    let i = (ax + HALF) >> 3, j = (az + HALF) >> 3; const i1 = (bx + HALF) >> 3, j1 = (bz + HALF) >> 3, dx = bx - ax, dz = bz - az, si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1, ti = dx ? 8 / Math.abs(dx) : 1e9, tj = dz ? 8 / Math.abs(dz) : 1e9; let ni = dx ? ((i + (dx > 0 ? 1 : 0)) * 8 - HALF - ax) / dx : 1e9, nj = dz ? ((j + (dz > 0 ? 1 : 0)) * 8 - HALF - az) / dz : 1e9;
    for (let guard = 0; guard < 80; guard++) { if (i >= 0 && j >= 0 && i < BN && j < BN) { const b = j * BN + i; for (let q = start[b]; q < start[b + 1]; q++) if (touches(list[q], ax, ay, az, bx, by, bz, r, ground)) return false; } if (i === i1 && j === j1) return true; if (ni < nj) { i += si; ni += ti; } else { j += sj; nj += tj; } } return true;
  };

  // ---------------------------------------------------------------- links between neighbouring squares
  const links = (cost: Uint8Array, r: number, climb: number) => {
    const L = new Uint8Array(NN); for (let k = 0, j = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { if (!cost[k]) continue; for (let d = 0; d < 4; d++) { const a = i + DX[d], b = j + DZ[d]; if (a < 0 || a >= N || b >= N) continue; const q = b * N + a; if (!cost[q] || Math.abs(H[q] - H[k]) > climb * LEN[d]) continue; if (d & 1 && (!cost[k + DX[d]] || !cost[k + DZ[d] * N])) continue; L[k] |= 1 << d; L[q] |= 1 << (d + 4); } }
    for (let o = 0; o < O.length; o++) { const q = o * 8, rnd = ob[q + 3] < 0, c = Math.abs(ob[q + 4]), s = Math.abs(ob[q + 5]), ex = (rnd ? ob[q + 2] : ob[q + 2] * c + ob[q + 3] * s) + r + 2, ez = (rnd ? ob[q + 2] : ob[q + 2] * s + ob[q + 3] * c) + r + 2, x0 = Math.max(0, Math.ceil((ob[q] - ex + HALF - 1) / 2)), x1 = Math.min(N - 1, Math.floor((ob[q] + ex + HALF - 1) / 2)), z0 = Math.max(0, Math.ceil((ob[q + 1] - ez + HALF - 1) / 2)), z1 = Math.min(N - 1, Math.floor((ob[q + 1] + ez + HALF - 1) / 2));
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) { const k = j * N + i; let m = L[k] & 15; if (!m) continue; for (let d = 0; m; d++, m >>= 1) if (m & 1) { const e = k + DZ[d] * N + DX[d]; if (touches(o, at(i), H[k], at(j), at(i) + DX[d] * 2, H[e], at(j) + DZ[d] * 2, r, false)) { L[k] &= ~(1 << d); L[e] &= ~(1 << (d + 4)); } } } }
    return L;
  };
  const linkF = links(costF, FOOT_R, 0.95), linkC = links(costC, CAR_R, 0.5);

  // ---------------------------------------------------------------- nodes that are not squares of ground: decks and buildings
  const X: number[] = [], Y: number[] = [], Z: number[] = [], who: number[] = [], bins = new Map<number, number[]>(), pull: number[] = [], EA: number[] = [], EB: number[] = [], EC: number[] = [], EM: number[] = [];
  const bin = (x: number, z: number) => ((z + HALF) >> 2) * 512 + ((x + HALF) >> 2), node = (x: number, y: number, z: number, w: number) => { const i = X.length; X.push(x); Y.push(y); Z.push(z); who.push(w); const b = bin(x, z), l = bins.get(b); if (l) l.push(i); else bins.set(b, [i]); return i; };
  const tie = (a: number, b: number, cost: number, mode: number) => { EA.push(a, b); EB.push(b, a); EC.push(cost, cost); EM.push(mode, mode); };
  const around = (x: number, z: number, r: number, fn: (i: number) => void) => { for (let j = (z - r + HALF) >> 2; j <= (z + r + HALF) >> 2; j++) for (let i = (x - r + HALF) >> 2; i <= (x + r + HALF) >> 2; i++) { const l = bins.get(j * 512 + i); if (l) for (const k of l) fn(k); } };
  const toGround = (i: number, car: boolean, wet: boolean) => { const x = X[i], y = Y[i], z = Z[i]; for (let j = (z - REACH + HALF) >> 1; j <= (z + REACH + HALF) >> 1; j++) for (let a = (x - REACH + HALF) >> 1; a <= (x + REACH + HALF) >> 1; a++) { if (a < 0 || j < 0 || a >= N || j >= N) continue; const k = j * N + a, gx = at(a), gz = at(j), d = Math.hypot(gx - x, gz - z), dy = Math.abs(H[k] - y); if (!costF[k] || d > REACH) continue; if (swim[k]) { const l = H[k] + SWIM_DEPTH; if (!wet || y > l + 0.2 || y < H[k] - 0.4) continue; } else if (dy > 0.3 + d * 0.3) continue; if (free(x, y, z, gx, swim[k] ? y : H[k], gz, FOOT_R - 0.04, false)) tie(NN + i, k, d * (swim[k] ? 2.2 : 1) + 0.1, car && costC[k] && !swim[k] && free(x, y, z, gx, H[k], gz, CAR_R - 0.1, false) ? 3 : 1); } };
  decks.forEach((d, di) => { const c = Math.cos(d.yaw), s = Math.sin(d.yaw), w = d.hx - 0.15, nc = Math.max(1, Math.round(w)), nr = Math.max(1, Math.round(d.hz)), id: number[] = []; for (let r = 0; r < nr; r++) for (let q = 0; q < nc; q++) { const u = nc < 2 ? 0 : -w + (q + 0.5) / nc * w * 2, v = -d.hz + (r + 0.5) / nr * d.hz * 2; id.push(node(d.x + u * c + v * s, d.y0 + (d.y1 - d.y0) * (v / d.hz + 1) / 2, d.z - u * s + v * c, -1 - di)); }
    for (let r = 0; r < nr; r++) for (let q = 0; q < nc; q++) for (const [a, b] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { if (r + a >= nr || q + b >= nc || q + b < 0) continue; const e = id[r * nc + q], f = id[(r + a) * nc + q + b]; if (free(X[e], Y[e], Z[e], X[f], Y[f], Z[f], FOOT_R - 0.04, false)) tie(NN + e, NN + f, Math.hypot(X[e] - X[f], Y[e] - Y[f], Z[e] - Z[f]) * 0.85, d.car && free(X[e], Y[e], Z[e], X[f], Y[f], Z[f], CAR_R - 0.1, false) ? 3 : 1); } });
  const nd = X.length; for (let i = 0; i < nd; i++) { const d = decks[-1 - who[i]]; toGround(i, d.car, d.y0 !== d.y1 || d.y0 < 0.3); around(X[i], Z[i], REACH, j => { if (j <= i || who[j] === who[i]) return; const L = Math.hypot(X[i] - X[j], Z[i] - Z[j]), e = decks[-1 - who[j]]; if (L < REACH && Math.abs(Y[i] - Y[j]) < 0.3 + L * 0.45 && free(X[i], Y[i], Z[i], X[j], Y[j], Z[j], FOOT_R - 0.04, false)) tie(NN + i, NN + j, L, d.car && e.car ? 3 : 1); }); }
  const loose: Vec3[] = []; for (const b of p.buildings) { const base = X.length; for (const n of b.nav) node(n.x, n.y, n.z, b.id); b.nav.forEach((n, i) => { for (const l of n.links) if (l > i) { const m = b.nav[l]; tie(NN + base + i, NN + base + l, Math.hypot(n.x - m.x, (n.y - m.y) * 1.3, n.z - m.z) * 1.1 + (n.door >= 0 || m.door >= 0 ? 0.8 : 0), 1); } if (n.outside) { const k = EA.length; toGround(base + i, false, false); around(n.x, n.z, REACH, j => { if (who[j] < 0 && Math.abs(Y[j] - n.y) < 0.5 && Math.hypot(X[j] - n.x, Z[j] - n.z) < REACH && free(n.x, n.y, n.z, X[j], Y[j], Z[j], FOOT_R - 0.04, false)) tie(NN + base + i, NN + j, Math.hypot(X[j] - n.x, Z[j] - n.z), 1); }); if (EA.length === k) loose.push(n); } }); }
  void pull; const E = X.length, ALL = NN + E, tied = new Uint8Array(NN), rowOf = new Map<number, number>(); let rows = E; for (const a of EA) if (a < NN && !tied[a]) { tied[a] = 1; rowOf.set(a, rows++); }
  const rs = new Int32Array(rows + 1), row = (a: number) => a < NN ? rowOf.get(a)! : a - NN; for (const a of EA) rs[row(a) + 1]++; for (let i = 0; i < rows; i++) rs[i + 1] += rs[i]; const tb = new Int32Array(EA.length), tc = new Float32Array(EA.length), tm = new Uint8Array(EA.length), pos = rs.slice(); EA.forEach((a, i) => { const q = pos[row(a)]++; tb[q] = EB[i]; tc[q] = EC[i]; tm[q] = EM[i]; });
  const nx = (id: number) => id < NN ? at(id % N) : X[id - NN], nz = (id: number) => id < NN ? at((id / N) | 0) : Z[id - NN], ny = (id: number) => id < NN ? H[id] : Y[id - NN];

  // ---------------------------------------------------------------- patches
  const way = (car: boolean, cost: Uint8Array, link: Uint8Array): Way => {
    const piece = new Int32Array(ALL).fill(-1), px: number[] = [], pz: number[] = [], pc: number[] = [], pcl: number[] = [], adj: number[][] = [], size: number[] = [], st = new Int32Array(ALL), bit = car ? 2 : 1;
    for (let cj = 0; cj < CN; cj++) for (let ci = 0; ci < CN; ci++) { const i0 = ci * C, j0 = cj * C; for (let j = j0; j < j0 + C; j++) for (let i = i0; i < i0 + C; i++) { const k = j * N + i; if (piece[k] >= 0 || !cost[k] || !link[k] && !tied[k]) continue; const id = px.length; let n = 0, top = 0, sx = 0, sz = 0, sc = 0; st[top++] = k; piece[k] = id; while (top) { const q = st[--top], a = q % N, b = (q / N) | 0; n++; sx += a; sz += b; sc += cost[q]; const m = link[q]; for (let d = 0; d < 8; d++) if (m >> d & 1) { const e = a + DX[d], f = b + DZ[d]; if (e < i0 || f < j0 || e >= i0 + C || f >= j0 + C) continue; const w = f * N + e; if (piece[w] < 0) { piece[w] = id; st[top++] = w; } } } px.push(sx / n * 2 + 1 - HALF); pz.push(sz / n * 2 + 1 - HALF); pc.push(sc / n * SC); pcl.push(cj * CN + ci); adj.push([]); size.push(n); } }
    const zone = (i: number) => who[i] >= 0 ? who[i] : -1 - ((((Z[i] + HALF) >> 4) * CN + ((X[i] + HALF) >> 4)) * 64 + (-who[i] & 63));
    for (let i = 0; i < E; i++) { if (piece[NN + i] >= 0 || car && (who[i] >= 0 || !decks[-1 - who[i]].car)) continue; const id = px.length, zi = zone(i); let n = 0, top = 0, sx = 0, sz = 0; st[top++] = i; piece[NN + i] = id; while (top) { const q = st[--top]; n++; sx += X[q]; sz += Z[q]; for (let t = rs[q]; t < rs[q + 1]; t++) { const w = tb[t] - NN; if (w < 0 || !(tm[t] & bit) || piece[tb[t]] >= 0 || zone(w) !== zi) continue; piece[tb[t]] = id; st[top++] = w; } } px.push(sx / n); pz.push(sz / n); pc.push(who[i] >= 0 ? 1.2 : 0.85); pcl.push(((Math.max(-HALF, Math.min(HALF - 1, sz / n)) + HALF) >> 4) * CN + ((sx / n + HALF) >> 4)); adj.push([]); size.push(n); }
    const join = (a: number, b: number) => { if (a !== b && a >= 0 && b >= 0 && !adj[a].includes(b)) { adj[a].push(b); adj[b].push(a); } };
    for (let k = 0, j = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { const a = i % C, b = j % C; if (a && a < C - 1 && b < C - 1 || piece[k] < 0) continue; const m = link[k]; for (let d = 0; d < 4; d++) if (m >> d & 1) join(piece[k], piece[k + DZ[d] * N + DX[d]]); }
    for (let t = 0; t < EA.length; t += 2) if (EM[t] & bit) join(piece[EA[t]], piece[EB[t]]);
    const comp = new Int32Array(px.length).fill(-1); let main = 0, most = 0, nc = 0; for (let i = 0; i < px.length; i++) { if (comp[i] >= 0) continue; let top = 0, n = 0; st[top++] = i; comp[i] = nc; while (top) { const q = st[--top]; n += size[q]; for (const w of adj[q]) if (comp[w] < 0) { comp[w] = nc; st[top++] = w; } } if (n > most) { most = n; main = nc; } nc++; }
    return { car, r: car ? CAR_R - 0.1 : FOOT_R - 0.04, cost, link, piece, px, pz, pc, pcl: Int32Array.from(pcl), adj, comp, main, low: car ? 0.5 : 0.8 };
  };
  const foot = way(false, costF, linkF), drive = way(true, costC, linkC), most = Math.max(foot.px.length, drive.px.length), desks: Desk[] = [];

  // ---------------------------------------------------------------- from a point to the node it belongs to
  const A: Vec3 = { x: 0, y: 0, z: 0 }, B: Vec3 = { x: 0, y: 0, z: 0 }, cand: { id: number; s: number }[] = [];
  const snap = (W: Way, x: number, y: number, z: number, far: number, dry = false, main = false): number => {
    for (let ring = 4; ; ring = far) { cand.length = 0; for (let j = Math.max(0, (z - ring + HALF) >> 1); j <= Math.min(N - 1, (z + ring + HALF) >> 1); j++) for (let i = Math.max(0, (x - ring + HALF) >> 1); i <= Math.min(N - 1, (x + ring + HALF) >> 1); i++) { const k = j * N + i, q = W.piece[k]; if (q < 0 || dry && swim[k]) continue; const mine = W.comp[q] === W.main; if (main && !mine) continue; const dy = Math.max(0, Math.abs(H[k] - y) - (swim[k] ? SWIM_DEPTH + 0.3 : 0.5)); if (dy > 3 + ring * 0.4) continue; cand.push({ id: k, s: Math.hypot(at(i) - x, at(j) - z) + dy * 3 + (mine ? 0 : 12) }); }
      around(x, z, ring, i => { const q = W.piece[NN + i]; if (q < 0) return; const mine = W.comp[q] === W.main, dy = Math.abs(Y[i] - y); if (main && !mine || dy > 1.7) return; cand.push({ id: NN + i, s: Math.hypot(X[i] - x, Z[i] - z) + dy * 3 + (mine ? 0 : 12) }); });
      cand.sort((a, b) => a.s - b.s); A.x = x; A.y = y + 0.75; A.z = z; for (let i = 0; i < cand.length && i < 14; i++) { const id = cand[i].id; B.x = nx(id); B.y = (id < NN && swim[id] ? H[id] + SWIM_DEPTH - 0.6 : ny(id)) + 0.75; B.z = nz(id); if (cand[i].s < far + 8 && (Math.abs(A.x - B.x) + Math.abs(A.z - B.z) < 0.05 || p.solid.clear(A, B))) return id; }
      if (ring >= far) return cand.length && cand[0].s < far ? cand[0].id : -1; }
  };

  // ---------------------------------------------------------------- one route
  class Job implements PathJob {
    done = false; path: Vec3[] | null = null; /** squares looked at so far */ looked = 0; private W: Way; private D: Desk | null = null; private a: number; private b: number; private from: Vec3; private to: Vec3; private phase = 0; private line: number[] = []; private i = 0; private cur = 0; private ids: number[] = []; private sum: number[] = []; private anchor = 0; private out: Vec3[] = []; private goal = 0; private tx = 0; private tz = 0;
    constructor(from: Vec3, to: Vec3, mode: TravelMode) {
      this.W = mode === 'car' ? drive : foot; this.from = { ...from }; this.to = { ...to }; const far = mode === 'car' ? 14 : 8; this.a = snap(this.W, from.x, from.y, from.z, far); this.b = this.a < 0 ? -1 : snap(this.W, to.x, to.y, to.z, far); const { piece, comp } = this.W;
      if (this.a < 0 || this.b < 0 || comp[piece[this.a]] !== comp[piece[this.b]]) { this.done = true; return; }
      const D = this.D = desks.pop() ?? new Desk(most), s = piece[this.a]; D.run++; D.heap.n = 0; D.g[s] = 0; D.from[s] = -1; D.seen[s] = D.run; D.heap.push(0, s);
    }
    cancel() { this.finish(null); }
    private finish(path: Vec3[] | null) { if (this.done) return true; this.done = true; this.path = path; if (this.D) desks.push(this.D); this.D = null; return true; }
    step(nodes: number): boolean { while (!this.done && nodes > 0) nodes = this.phase === 0 ? this.coarse(nodes) : this.phase === 1 ? this.fine(nodes) : this.pull(nodes); return this.done; }
    private coarse(n: number): number {
      const D = this.D!, { px, pz, pc, adj, piece, low } = this.W, goal = piece[this.b], gx = px[goal], gz = pz[goal], h = D.heap, w = low * 1.8;
      while (n > 0) { if (!h.n) { this.finish(null); return 0; } const q = h.pop(); if (D.shut[q] === D.run) continue; D.shut[q] = D.run; n--; this.looked++;
        if (q === goal) { for (let c = q; c >= 0; c = D.from[c]) this.line.push(c); this.line.reverse(); this.phase = 1; this.cur = this.a; this.ids.push(this.a); this.sum.push(0); this.window(); return n; }
        const g = D.g[q], l = adj[q]; for (let i = 0; i < l.length; i++) { const e = l[i]; if (D.shut[e] === D.run) continue; const dx = px[e] - px[q], dz = pz[e] - pz[q], v = g + (Math.sqrt(dx * dx + dz * dz) + 0.5) * (pc[q] + pc[e]) * 0.5; if (D.seen[e] === D.run && D.g[e] <= v) continue; D.seen[e] = D.run; D.g[e] = v; D.from[e] = q; const ex = px[e] - gx, ez = pz[e] - gz; h.push(v + Math.sqrt(ex * ex + ez * ez) * w, e); } }
      return n;
    }
    /** Gets the next stretch of the coarse route ready for the fine search. */
    private window() { const D = this.D!, { px, pz, pcl } = this.W, L = this.line, last = Math.min(L.length - 1, this.i + AHEAD); D.win++; D.count = 0; D.heap.n = 0; for (let i = this.i; i <= last; i++) { D.inWin[L[i]] = D.win; const c = pcl[L[i]], a = c % CN, b = (c / CN) | 0; for (let j = Math.max(0, b - 1); j <= Math.min(CN - 1, b + 1); j++) for (let k = Math.max(0, a - 1); k <= Math.min(CN - 1, a + 1); k++) D.near[j * CN + k] = D.win; }
      this.goal = L[last]; const end = last === L.length - 1; this.tx = end ? nx(this.b) : px[this.goal]; this.tz = end ? nz(this.b) : pz[this.goal]; const s = D.slot(this.cur); D.mark[s] = D.win; D.key[s] = this.cur; D.fg[s] = 0; D.ff[s] = -1; D.done[s] = 0; D.heap.push(0, s); }
    private reach(id: number, g: number, from: number) { const D = this.D!, s = D.slot(id); if (D.mark[s] === D.win) { if (D.fg[s] <= g || D.done[s]) return; } else { if (D.count > SLOTS * 0.7) return; D.count++; D.mark[s] = D.win; D.key[s] = id; D.done[s] = 0; } D.fg[s] = g; D.ff[s] = from; const dx = nx(id) - this.tx, dz = nz(id) - this.tz; D.heap.push(g + Math.sqrt(dx * dx + dz * dz) * this.W.low * 1.5, s); }
    private fine(n: number): number {
      const D = this.D!, { piece, cost, link, car } = this.W, bit = car ? 2 : 1, end = this.goal === this.line[this.line.length - 1];
      while (n > 0) { if (!D.heap.n) { this.finish(null); return 0; } const s = D.heap.pop(); if (D.done[s]) continue; D.done[s] = 1; n--; this.looked++; const id = D.key[s], g = D.fg[s];
        if (end ? id === this.b : piece[id] === this.goal) { this.take(s, end); return n; }
        if (id < NN) { const m = link[id], c = cost[id]; for (let d = 0; d < 8; d++) if (m >> d & 1) { const e = id + DZ[d] * N + DX[d]; if (D.near[(((e / N) | 0) >> 3) * CN + ((e % N) >> 3)] === D.win) this.reach(e, g + LEN[d] * (c + cost[e]) * 0.5 * SC, s); } if (!tied[id]) continue; }
        const r = id < NN ? rowOf.get(id)! : id - NN; for (let t = rs[r]; t < rs[r + 1]; t++) if (tm[t] & bit) { const e = tb[t]; if (e < NN ? D.near[(((e / N) | 0) >> 3) * CN + ((e % N) >> 3)] === D.win && piece[e] >= 0 : D.inWin[piece[e]] === D.win) this.reach(e, g + tc[t], s); } }
      return n;
    }
    /** Keeps the first part of what the fine search found, and moves the window on. */
    private take(s: number, end: boolean) { const D = this.D!, piece = this.W.piece, ids: number[] = [], gs: number[] = []; for (let q = s; q >= 0; q = D.ff[q]) { ids.push(D.key[q]); gs.push(D.fg[q]); } ids.reverse(); gs.reverse(); let last = ids.length - 1; if (!end) { const stop = this.line[this.i + KEEP]; for (let i = 1; i < ids.length; i++) if (piece[ids[i]] === stop) { last = i; break; } } const base = this.sum[this.sum.length - 1]; for (let i = 1; i <= last; i++) { this.ids.push(ids[i]); this.sum.push(base + gs[i]); }
      if (end) { this.phase = 2; this.anchor = 0; this.out.push(this.from); return; } this.cur = ids[last]; const at = this.line.indexOf(piece[this.cur], this.i); this.i = at > this.i ? at : this.i + AHEAD; this.window(); }
    /** Straight from node i to node k, no dearer than the way round and with nothing in between? */
    private straight(i: number, k: number): boolean { const a = this.ids[i], b = this.ids[k], W = this.W, ground = a < NN; if (ground !== b < NN || !ground && (who[a - NN] >= 0 || who[a - NN] !== who[b - NN])) return false; const ax = nx(a), az = nz(a), bx = nx(b), bz = nz(b), L = Math.hypot(bx - ax, bz - az); if (L > 56) return false;
      if (ground) { const n = Math.ceil(L / 0.9), limit = (this.sum[k] - this.sum[i]) * 1.12 + 2, ds = L / n * SC; let c = 0, last = -1, h = 0; for (let q = 0; q <= n; q++) { const e = cell(ax + (bx - ax) * q / n, az + (bz - az) * q / n), v = W.cost[e]; if (!v) return false; if (e !== last) { if (last >= 0 && Math.abs(H[e] - h) > (W.car ? 1.5 : 2.6)) return false; last = e; h = H[e]; } c += v * ds; if (c > limit) return false; } }
      return free(ax, ny(a), az, bx, ny(b), bz, W.r, ground); }
    /** Can the last square be left out, going straight to the goal? Otherwise people would overshoot it and turn back. */
    private open(a: Vec3, t: Vec3): boolean { const L = Math.hypot(t.x - a.x, t.z - a.z), n = Math.ceil(L / 0.9), W = this.W; if (L > 60 || Math.abs(a.y - stand(a.x, a.z)) > 0.3 || Math.abs(t.y - stand(t.x, t.z)) > 0.3) return false; let h = a.y; for (let q = 1; q <= n; q++) { const x = a.x + (t.x - a.x) * q / n, z = a.z + (t.z - a.z) * q / n, y = stand(x, z), e = cell(x, z); if (!W.cost[e] || swim[e] || Math.abs(y - h) > 0.9) return false; h = y; } return free(a.x, a.y, a.z, t.x, t.y, t.z, W.r, true); }
    private point(id: number): Vec3 { const x = nx(id), z = nz(id); return { x, y: id < NN ? Math.max(p.ground(x, z), p.waterLevel(x, z)) : Y[id - NN], z }; }
    private pull(n: number): number { const I = this.ids, last = I.length - 1; while (n > 0) { if (this.anchor >= last) { const o = this.out, e = o[o.length - 1], t = this.to, b = this.b; if (Math.hypot(e.x - t.x, e.z - t.z) > 0.05 || Math.abs(e.y - t.y) > 1) { const y = ny(b), near = Math.hypot(t.x - nx(b), t.z - nz(b)) < 3.2 && Math.abs(t.y - y) < 1.6; A.x = nx(b); A.y = y + 0.75; A.z = nz(b); B.x = t.x; B.y = t.y + 0.75; B.z = t.z; if (near && (b < NN && swim[b] || p.solid.clear(A, B))) { if (o.length > 1 && b < NN && !swim[b] && I[last - 1] < NN && this.open(o[o.length - 2], t)) o.pop(); o.push(t); } } this.finish(o); return 0; }
      let k = this.anchor + 1; while (k < last) { n--; if (!this.straight(this.anchor, k + 1)) { if (k + 3 <= last && this.straight(this.anchor, k + 3)) { k += 3; n--; continue; } break; } k++; } n--; this.out.push(this.point(I[k])); this.anchor = k; } return n; }
  }
  const spot = (x: number, z: number, y?: number): Vec3 | null => {
    const h = y ?? stand(x, z), k = cell(x, z), q = foot.piece[k]; if (Math.abs(h - H[k]) < 1.2 && q >= 0 && foot.comp[q] === foot.main && !swim[k] && !inside[k] && free(x, h, z, at(k % N), H[k], at((k / N) | 0), FOOT_R, false)) return { x, y: p.ground(x, z), z };
    for (const far of [12, 40, 140]) { const id = y === undefined ? -1 : snap(foot, x, h, z, far, true, true); if (id >= 0) return { x: nx(id), y: id < NN ? p.ground(nx(id), nz(id)) : Y[id - NN], z: nz(id) }; }
    const i0 = k % N, j0 = (k / N) | 0; for (let r = 0; r < N; r++) { let best = -1, b = 1e9; for (let j = Math.max(0, j0 - r); j <= Math.min(N - 1, j0 + r); j++) for (let i = i0 - r; i <= i0 + r; i += j === j0 - r || j === j0 + r ? 1 : Math.max(1, r * 2)) { if (i < 0 || i >= N) continue; const e = j * N + i, w = foot.piece[e]; if (w < 0 || swim[e] || !linkF[e] || foot.comp[w] !== foot.main) continue; const d = (at(i) - x) ** 2 + (at(j) - z) ** 2; if (d < b) { b = d; best = e; } } if (best >= 0) return { x: at(best % N), y: p.ground(at(best % N), at((best / N) | 0)), z: at((best / N) | 0) }; } return null;
  };
  const nav: Nav = { findPath: (a, b, mode) => new Job(a, b, mode), nearestWalkable: spot }; navStats = { pieces: [foot.px.length, drive.px.length], nodes: E, ties: EA.length, obstacles: O.length, loose }; return nav;
}
/** Numbers about the last map made, for tests: patches on foot and by car, extra nodes, their links, obstacles, and doors that nobody can walk up to. */
export let navStats: { pieces: number[]; nodes: number; ties: number; obstacles: number; loose: Vec3[] } | null = null;
