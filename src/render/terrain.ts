// The ground: land in 128 m squares with four levels of detail, and roads, fields, yards and markings cut exactly to its facets and laid on top.
import * as THREE from 'three';
import { CHUNK, HALF, WORLD } from '../shared/constants.ts';
import { clamp, smooth } from '../shared/math.ts';
import { islandData, roadQuad } from '../world/island.ts';
import { woodAt } from '../world/forest.ts';
import { hash, vn } from '../world/noise.ts';
import { USE, type P2, type Tone } from '../world/plan.ts';
import { CELL, GV, QUARRY, turned } from '../world/terrain.ts';
import { toon } from './look/style.js';
import { lin, Pieces, Soup, type RGB } from './soup.ts';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';

const NC = WORLD / CHUNK, PER = CHUNK / CELL;
const C = { grass: ['#a9ab62', '#b7b065', '#9da55c', '#c0b266'].map(lin), fir: lin('#828a55'), leaf: lin('#b39355'), birch: lin('#aeb066'), sand: lin('#e0cb98'), wet: lin('#c4ac7c'), bed: lin('#a99f74'), deep: lin('#44706c'), rock: ['#a99c8b', '#b8a893', '#978c80'].map(lin), high: lin('#b9ae8c'), cream: lin('#f3e8d0'), bank: lin('#b5a87c'), quarry: ['#c98a5a', '#dba46c', '#b9714a', '#e3bd8a'].map(lin), pit: lin('#d3ab7c'), cliff: ['#b7a58c', '#c9b697', '#a39079'].map(lin) };
const TONE: Record<Tone, RGB> = { yard: lin('#cbab7c'), paving: lin('#d3c7b0'), concrete: lin('#bdb5a4'), cobble: lin('#c4b093'), field: lin('#b9bd6b'), wheat: lin('#ddb95f'), plough: lin('#b0805a'), lavender: lin('#9d88b0'), meadow: lin('#a3b268'), sandpit: lin('#e6d09a'), asphalt: lin('#837c78'), line: lin('#efe6d2'), helipad: lin('#8d8982'), garden: lin('#9fb067'), crop: lin('#8ba35a'), rape: lin('#e3c94c') };
const ROAD: Record<string, RGB> = { highway: lin('#76706e'), street: lin('#7f7874'), track: lin('#cfac7e'), path: lin('#d8bd8d'), rail: lin('#9b8b7a'), pave: lin('#d8ccb6'), kerb: lin('#efe5d0'), rut: lin('#dcbf92'), tie: lin('#6b5143') };
const out = [0, 0, 0], mixTo = (b: RGB, k: number) => { out[0] += (b[0] - out[0]) * k; out[1] += (b[1] - out[1]) * k; out[2] += (b[2] - out[2]) * k; }, setTo = (b: RGB) => { out[0] = b[0]; out[1] = b[1]; out[2] = b[2]; };

export function createTerrain(stage: Stage, world: World): Layer {
  const { land, plan } = islandData(), h = land.h, scene = stage.scene;
  // ---- colour of one facet
  const paint = (x: number, z: number, y: number, slope: number): number[] => {
    const k = clamp(Math.round((z + HALF) / CELL), 0, GV - 1) * GV + clamp(Math.round((x + HALF) / CELL), 0, GV - 1), l = land.lev[k], n = vn(x / 74 + 11, z / 74), j = hash(Math.round(x * 3), Math.round(z * 3));
    if (y < l) { setTo(C.bed); mixTo(C.deep, smooth(0.3, 5.5, l - y)); if (l === 0) mixTo(C.sand, 0.45 * smooth(3, 0, l - y)); }
    else {
      { const q = clamp(n * 1.5 - 0.25 + (j - 0.5) * 0.12, 0, 0.999) * 3, i = Math.floor(q); setTo(C.grass[[2, 0, 1, 3][i]]); mixTo(C.grass[[2, 0, 1, 3][i + 1]], q - i); mixTo(C.grass[0], 0.25); }
      const w = woodAt(x, z); if (w.k > 0.08) { const m = w.mix; mixTo(m[0] > 0.5 ? C.fir : m[1] > 0.5 ? C.leaf : C.birch, smooth(0.08, 0.4, w.k) * 0.8); }
      const up = smooth(62, 88, y); if (up) mixTo(C.high, up * 0.8); const shore = land.inland[k], c = land.cliff[k];
      if (shore < 70 && y < 3.1 && land.bank[k] > 18) mixTo(y < 0.45 ? C.wet : C.sand, smooth(3.1, 2.2, y + (j - 0.5) * 0.7)); if (land.bank[k] < 5) mixTo(C.bank, smooth(5, 1, land.bank[k]) * 0.8); if (l > 10 && y < l + 0.6) mixTo(C.sand, 0.7);
      const q = Math.hypot(x - QUARRY.x, z - QUARRY.z); if (q < QUARRY.r + 10 && (slope > 0.4 || q < QUARRY.r - 2 + (n - 0.5) * 16)) { if (slope > 0.45) setTo(C.quarry[Math.floor(y / 1.9 + vn(x / 14, z / 14) * 1.2) & 3]); else { mixTo(C.pit, 0.9); } }
      else if (slope > 0.62) { const s = smooth(0.62, 0.95, slope + (j - 0.5) * 0.16); mixTo(c > 0.3 && shore < 60 ? C.cliff[Math.floor(y / 3.2 + n * 2) % 3] : C.rock[Math.floor(y / 5 + j * 1.4) % 3], s); }
      if (y > 100 && slope < 1.3) mixTo(C.cream, smooth(100, 106, y + (n - 0.5) * 8));
    }
    const g = 0.965 + j * 0.07; out[0] *= g; out[1] *= g; out[2] *= g; return out;
  };
  // ---- the four versions of each square, with skirts that hide the seams between them
  const versions = (ci: number, cj: number) => [1, 2, 4, 8].map(st => {
    const n = PER / st, tris = n * n * 2 + n * 8, P = new Float32Array(tris * 9), N = new Int8Array(tris * 12), K = new Uint8Array(tris * 12), i0 = ci * PER, j0 = cj * PER; let p = 0, q = 0;
    const tri = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, skirt: number) => {
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (skirt) { nx = 0; ny = 1; nz = 0; }
      const c = skirt ? paint((ax + bx) / 2, (az + bz) / 2, (ay + by) / 2, 0) : paint((ax + bx + cx) / 3, (az + bz + cz) / 3, (ay + by + cy) / 3, Math.sqrt(Math.max(0, 1 - ny * ny)) / Math.max(0.05, ny)); P[p++] = ax; P[p++] = ay; P[p++] = az; P[p++] = bx; P[p++] = by; P[p++] = bz; P[p++] = cx; P[p++] = cy; P[p++] = cz;
      for (let i = 0; i < 3; i++, q += 4) { N[q] = nx * 127; N[q + 1] = ny * 127; N[q + 2] = nz * 127; K[q] = Math.min(255, c[0] * 255); K[q + 1] = Math.min(255, c[1] * 255); K[q + 2] = Math.min(255, c[2] * 255); K[q + 3] = 255; }
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = i0 + i * st, b = j0 + j * st, k = b * GV + a, x0 = a * CELL - HALF, z0 = b * CELL - HALF, x1 = x0 + st * CELL, z1 = z0 + st * CELL, h00 = h[k], h10 = h[k + st], h01 = h[k + GV * st], h11 = h[k + (GV + 1) * st];
      if (turned(h00, h10, h01, h11)) { tri(x0, h00, z0, x1, h11, z1, x1, h10, z0, 0); tri(x0, h00, z0, x0, h01, z1, x1, h11, z1, 0); } else { tri(x0, h00, z0, x0, h01, z1, x1, h10, z0, 0); tri(x1, h11, z1, x1, h10, z0, x0, h01, z1, 0); }
    }
    const drop = [1.5, 4, 9, 16][Math.log2(st)], H = (a: number, b: number) => h[b * GV + a], side = (a: number, b: number, c: number, d: number) => { const ax = a * CELL - HALF, az = b * CELL - HALF, bx = c * CELL - HALF, bz = d * CELL - HALF, ay = H(a, b), by = H(c, d); tri(ax, ay, az, bx, by, bz, ax, ay - drop, az, 1); tri(bx, by, bz, bx, by - drop, bz, ax, ay - drop, az, 1); };
    for (let i = 0; i < n; i++) { const a = i0 + i * st, b = j0 + i * st; side(a + st, j0, a, j0); side(a, j0 + PER, a + st, j0 + PER); side(i0, b, i0, b + st); side(i0 + PER, b + st, i0 + PER, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(K, 4, true)); return g;
  });
  const all: THREE.BufferGeometry[][] = []; for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) all.push(versions(i, j));
  const landMat = toon({ vertexColors: true }) as THREE.MeshToonMaterial, ground = new Pieces(all, landMat); ground.mesh.receiveShadow = true; ground.mesh.name = 'isle-land'; scene.add(ground.mesh);

  // ---- shapes laid on the facets. The last colour channel says how far each is lifted towards the eye in depth, so nothing flickers
  // One version for each version of the land below it, cut to the same facets. Far ones leave out kerbs, markings, sleepers and ruts, which are thinner than a pixel there
  const layers = [1, 2, 4].map(st => ({ st, soups: Array.from({ length: NC * NC }, () => new Soup()) })), FINE = [1.8, 2.6];
  const cut = (p: number[], a: number, b: number, c: number): number[] => { const o: number[] = [], n = p.length; for (let i = 0; i < n; i += 2) { const x = p[i], z = p[i + 1], u = p[(i + 2) % n], v = p[(i + 3) % n], d = a * x + b * z - c, e = a * u + b * v - c; if (d >= 0) o.push(x, z); if ((d > 0 && e < 0) || (d < 0 && e > 0)) { const t = d / (d - e); o.push(x + (u - x) * t, z + (v - z) * t); } } return o; };
  const drape = (poly: P2[], col: RGB, layer: number, shade = 1) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const flat: number[] = []; let area = 0; poly.forEach((p, i) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); const q = poly[(i + 1) % poly.length]; area += p[0] * q[1] - q[0] * p[1]; }); if (area > 0) for (const p of poly) flat.push(p[0], p[1]); else for (let i = poly.length - 1; i >= 0; i--) flat.push(poly[i][0], poly[i][1]);
    const c = [col[0] * shade, col[1] * shade, col[2] * shade], up = 0.012 + layer * 0.006, a = layer / 8;
    for (const { st, soups } of layers) { if (st > 1 && (layer >= 3.6 || FINE.includes(layer))) break; const S = CELL * st, last = (GV - 1) / st - 1;
      for (let j = Math.max(0, Math.floor((z0 + HALF) / S)); j <= Math.min(last, Math.floor((z1 + HALF) / S)); j++) { const Z = j * S - HALF, row = cut(cut(flat, 0, 1, Z), 0, -1, -(Z + S)); if (row.length < 6) continue;
        for (let i = Math.max(0, Math.floor((x0 + HALF) / S)); i <= Math.min(last, Math.floor((x1 + HALF) / S)); i++) { const X = i * S - HALF, sq = cut(cut(row, 1, 0, X), -1, 0, -(X + S)); if (sq.length < 6) continue; const k = (j * GV + i) * st, h00 = h[k], h10 = h[k + st], h01 = h[k + GV * st], h11 = h[k + GV * st + st], t = turned(h00, h10, h01, h11), s = soups[Math.floor(j * st / PER) * NC + Math.floor(i * st / PER)];
          for (let half = 0; half < 2; half++) { const e = half ? -1 : 1, p = t ? cut(sq, e, -e, e * (X - Z)) : cut(sq, -e, -e, -e * (X + Z + S)); if (p.length < 6) continue;
            const y = (x: number, z: number) => { const u = (x - X) / S, v = (z - Z) / S; return up + (t ? half ? h00 + (h11 - h01) * u + (h01 - h00) * v : h00 + (h10 - h00) * u + (h11 - h10) * v : half ? h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v) : h00 + (h10 - h00) * u + (h01 - h00) * v); }, y0 = y(p[0], p[1]);
            for (let q = 2; q < p.length - 2; q += 2) s.tri(p[0], y0, p[1], p[q + 2], y(p[q + 2], p[q + 3]), p[q + 3], p[q], y(p[q], p[q + 1]), p[q + 1], c, a); } } } }
  };
  for (const p of plan.patches) { drape(p.poly, TONE[p.tone], p.tone === 'line' ? 5 : p.layer, p.shade); if (p.tone === 'helipad') { const cx = (p.poly[0][0] + p.poly[2][0]) / 2, cz = (p.poly[0][1] + p.poly[2][1]) / 2, q = (x: number, z: number, a: number, b: number) => drape([[cx + x - a, cz + z - b], [cx + x + a, cz + z - b], [cx + x + a, cz + z + b], [cx + x - a, cz + z + b]], TONE.line, 5); q(-2.6, 0, 0.5, 3.6); q(2.6, 0, 0.5, 3.6); q(0, 0, 2.2, 0.5); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, b = (i + 1) / 24 * 6.283; drape([[cx + Math.cos(a) * 8.6, cz + Math.sin(a) * 8.6], [cx + Math.cos(b) * 8.6, cz + Math.sin(b) * 8.6], [cx + Math.cos(b) * 8, cz + Math.sin(b) * 8], [cx + Math.cos(a) * 8, cz + Math.sin(a) * 8]], TONE.line, 5); } } }
  // roads. A marking stops where another road crosses
  const near = (x: number, z: number, self: object, extra: number) => plan.roads.some(r => r !== self && r.kind !== 'path' && r.pts.some((p, i) => { if (i === r.pts.length - 1 || Math.abs(p[0] - x) > 12 || Math.abs(p[1] - z) > 12) return false; const q = r.pts[i + 1], ex = q[0] - p[0], ez = q[1] - p[1], t = clamp(((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); return Math.hypot(p[0] + ex * t - x, p[1] + ez * t - z) < r.width / 2 + extra; }));
  const strip = (pts: P2[], i: number, from: number, to: number, a: number, b: number): P2[] => { const l = roadQuad(pts, i, 1), P = (e: number, t: number): P2 => { const s = (e + 1) / 2, l0 = [l[0][0] + (l[3][0] - l[0][0]) * s, l[0][1] + (l[3][1] - l[0][1]) * s], l1 = [l[1][0] + (l[2][0] - l[1][0]) * s, l[1][1] + (l[2][1] - l[1][1]) * s]; return [l0[0] + (l1[0] - l0[0]) * t, l0[1] + (l1[1] - l0[1]) * t]; }; return [P(a, from), P(a, to), P(b, to), P(b, from)]; };
  // straight streets run on a little at both ends, which squares off the corners of a grid
  // where roads cross, each lies at its own level, or their surfaces would flicker through one another
  const rung = new Map<object, number>(); for (const [n, r] of plan.roads.entries()) { const used = new Set<number>(); for (const q of plan.roads.slice(0, n)) if (!used.has(rung.get(q)!) && r.pts.some(([x, z]) => q.pts.some(p => Math.abs(p[0] - x) < 14 && Math.abs(p[1] - z) < 14))) used.add(rung.get(q)!); let k = 0; while (used.has(k) && k < 4) k++; rung.set(r, k); }
  for (const r of plan.roads) if (r.kind === 'street' && r.pave > 1) for (const [a, b] of [[r.pts[1], r.pts[0]], [r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]]]) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), w = r.width / 2, on = (l: number): P2 => [b[0] + (b[0] - a[0]) / d * l, b[1] + (b[1] - a[1]) / d * l]; if (!near(b[0], b[1], r, 0)) continue; drape(roadQuad([b, on(w + r.pave)], 0, w + r.pave), ROAD.pave, 2); drape(roadQuad([b, on(w + 0.24)], 0, w + 0.24), ROAD.kerb, 2.6); drape(roadQuad([b, on(w)], 0, w), ROAD.street, 3.2 + rung.get(r)! * 0.2); }
  for (const r of plan.roads) if (r.kind === 'highway' || r.kind === 'street') for (const e of [r.pts[0], r.pts[r.pts.length - 1]]) if (near(e[0], e[1], r, 0.5)) drape(Array.from({ length: 10 }, (_, i) => [e[0] + Math.cos(i * 0.6283) * r.width * 0.56, e[1] + Math.sin(i * 0.6283) * r.width * 0.56] as P2), ROAD.street, 4.2);
  for (const r of plan.roads) for (let i = 0; i < r.pts.length - 1; i++) {
    if (r.span && i >= r.span[0] && i < r.span[1]) continue; const w = r.width / 2, j = hash(i, r.pts.length * 31 + (r.pts[0][0] | 0)), [mx, mz] = [(r.pts[i][0] + r.pts[i + 1][0]) / 2, (r.pts[i][1] + r.pts[i + 1][1]) / 2];
    if (r.pave) { drape(roadQuad(r.pts, i, w + r.pave), ROAD.pave, 2, 0.97 + j * 0.05); drape(roadQuad(r.pts, i, w + 0.24), ROAD.kerb, 2.6); }
    if (r.kind === 'highway' || r.kind === 'street') {
      drape(roadQuad(r.pts, i, w), ROAD[r.kind], 3.2 + rung.get(r)! * 0.2, 0.97 + j * 0.06); if (!r.mark || near(mx, mz, r, 1.2)) continue; drape(strip(r.pts, i, 0.2, 0.7, -0.08, 0.08), TONE.line, 4.4);
      if (r.mark === 2 && !r.pave) for (const s of [-1, 1]) drape(strip(r.pts, i, 0, 1, s * (w - 0.42), s * (w - 0.3)), TONE.line, 4.4);
      if (r.pave > 2.3 && i > 0 && i < r.pts.length - 2) for (const d of [-1, 1]) { const p = r.pts[i + (d > 0 ? 1 : 0)], q = r.pts[i + (d > 0 ? 2 : -1)]; if (q && near((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r, 1.2) && !near(mx, mz, r, 3)) for (let u = -w + 0.7; u < w - 0.4; u += 1.1) drape(strip(r.pts, i, d > 0 ? 0.5 : 0.1, d > 0 ? 0.9 : 0.5, u, u + 0.55), TONE.line, 4.8); }   // zebra crossings
    } else if (r.kind === 'rail') { drape(roadQuad(r.pts, i, 1.9 + j * 0.2), ROAD.rail, 2.8, 0.96 + j * 0.08); for (let q = 0; q < 8; q++) if (!near(mx, mz, r, 0.5)) drape(strip(r.pts, i, q / 8, q / 8 + 0.045, -1.25, 1.25), ROAD.tie, 3.6, 0.9 + hash(i, q) * 0.25); }
    else { const e = r.kind === 'path' ? 0.25 : 0.5, a = roadQuad(r.pts, i, w + (hash(i, 5) - 0.5) * e), b = roadQuad(r.pts, i, w + (hash(i + 1, 5) - 0.5) * e); drape([a[0], b[1], b[2], a[3]], ROAD[r.kind], r.kind === 'path' ? 1.2 : 1.5, 0.98 + j * 0.04); if (r.kind === 'track') for (const s of [-1, 1]) drape(strip(r.pts, i, 0, 1, s * (w * 0.42) - 0.42, s * (w * 0.42) + 0.42), ROAD.rut, 1.8); }
  }
  const skin = new Pieces(layers[0].soups.map((_, i) => layers.map(l => l.soups[i].p.length ? l.soups[i].geometry(true) : null)), (() => { const m = toon({ vertexColors: true }) as THREE.MeshToonMaterial; m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    { float far = -mvPosition.z, lift = (.0004 + 3.2e-6 * far) * (1. + color.a * 5.); /* the part that grows with distance is a fixed step in the depth buffer, about 4 of its smallest units per layer; more would draw lines over parked cars seen through a scope */ vec4 near = projectionMatrix * vec4(mvPosition.xyz * (1. - lift), 1.); gl_Position.z = near.z / near.w * gl_Position.w; }`).replace('#include <color_vertex>', '#include <color_vertex>\n vColor.a = 1.;'); }; m.customProgramCacheKey = () => 'skin'; return m; })());
  skin.mesh.receiveShadow = true; skin.mesh.name = 'isle-roads'; scene.add(skin.mesh); void USE; void world;

  // ---- nearer squares get more detail
  let lx = 1e9, ly = 1e9, lz = 1e9, zoom = 0, quality = -1;
  return { update(f) {
    const e = f.eye; if (Math.abs(e.x - lx) + Math.abs(e.y - ly) + Math.abs(e.z - lz) < 6 && zoom === f.zoom && quality === stage.quality) return; lx = e.x; ly = e.y; lz = e.z; zoom = f.zoom; quality = stage.quality;
    const k = Math.max(1, zoom * 0.6) * [0.7, 0.85, 1][quality];
    for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const x = i * CHUNK - HALF, z = j * CHUNK - HALF, d = Math.hypot(Math.max(x - e.x, 0, e.x - x - CHUNK), Math.max(z - e.z, 0, e.z - z - CHUNK), Math.max(0, e.y - 60)) / k; ground.show(j * NC + i, d < 210 ? 0 : d < 520 ? 1 : d < 1000 ? 2 : 3); skin.show(j * NC + i, d < 210 ? 0 : d < 520 ? 1 : d < 1700 ? 2 : -1); }
  } };
}
