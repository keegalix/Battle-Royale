// Nothing in a building floats: every drawn piece is joined to the building or to something standing on the ground, for one plan of each type and look. By bounding boxes, so quicker and a little more lenient than br.loose.
import { BUILDING_TYPES } from '../src/shared/buildings.ts';
import { getPlan, TYPES } from '../src/world/buildings/index.ts';
import { Geo } from '../src/render/buildingsGeo.ts';
import { furniture, lookOf, shell } from '../src/render/buildingsShell.ts';
import { ok } from './check.ts';
const GAP = 0.0035, bad: string[] = []; let pieces = 0;
for (const type of BUILDING_TYPES) for (let v = 0; v < Math.min(3, TYPES[type][1]); v++) {
  const p = getPlan(type, v, v === 1), g = new Geo(); shell(g, g, p, lookOf(p, v * 5 + 2)); for (let f = 0; f < p.ys.length; f++) furniture(g, p, f);
  const id = new Map<string, number>(), up: number[] = [], find = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, of = new Int32Array(g.nv); for (let i = 0; i < g.nv; i++) { const k = `${Math.round(g.pos[i * 3] * 2e4)},${Math.round(g.pos[i * 3 + 1] * 2e4)},${Math.round(g.pos[i * 3 + 2] * 2e4)}`; let n = id.get(k); if (n === undefined) { n = up.length; up.push(n); id.set(k, n); } of[i] = n; }
  for (let i = 0; i < g.ni; i += 3) { up[find(of[g.idx[i]])] = find(of[g.idx[i + 1]]); up[find(of[g.idx[i + 1]])] = find(of[g.idx[i + 2]]); } const by = new Map<number, number[]>(); for (let i = 0; i < g.nv; i++) { const r = find(of[i]); let b = by.get(r); if (!b) by.set(r, b = [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]); for (let a = 0; a < 3; a++) { b[a] = Math.min(b[a], g.pos[i * 3 + a]); b[a + 3] = Math.max(b[a + 3], g.pos[i * 3 + a]); } }
  const L = [...by.values()].sort((a, b) => a[0] - b[0]), link = L.map((_, i) => i), root = (i: number): number => { while (link[i] !== i) i = link[i] = link[link[i]]; return i; }; pieces += L.length; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length && L[j][0] <= L[i][3] + GAP; j++) if (L[i][1] <= L[j][4] + GAP && L[i][4] >= L[j][1] - GAP && L[i][2] <= L[j][5] + GAP && L[i][5] >= L[j][2] - GAP) link[root(i)] = root(j);
  const size = new Map<number, number>(); L.forEach((_, i) => size.set(root(i), (size.get(root(i)) ?? 0) + 1)); const main = [...size].sort((a, b) => b[1] - a[1])[0][0]; const seen = new Set<number>(); L.forEach((b, i) => { const r = root(i); if (r !== main && !seen.has(r) && !L.some((q, j) => root(j) === r && q[1] < 0.01)) { seen.add(r); bad.push(`${type} ${v} ${size.get(r)} pieces at ${b.map(n => n.toFixed(2)).join(' ')}`); } });
}
ok(!bad.length, `${pieces} pieces, ${bad.length} loose groups\n${bad.slice(0, 40).join('\n')}`);
