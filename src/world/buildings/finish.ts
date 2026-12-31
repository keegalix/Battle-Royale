// From a drafted building to what the game needs: collision boxes, doors, routes, loot places.
import type { Rng } from '../../shared/math.ts';
import { cut, itemBoxes, roofHalf, turn, GROUND, type Draft, type Hole, type Plan, type PlanBox, type PlanDoor, type PlanNode, type Rect, type Wall } from './plan.ts';
import { kindOf } from './catalog.ts';
const BODY = 0.39, TALL = 1.85, CELL = 0.25, LAYER = 0.44;   // a little wider than people, so routes do not scrape along walls

function mirror(d: Draft) {
  const m = (r: Rect): Rect => [-r[2], r[1], -r[0], r[3]];
  for (const w of d.walls) { if (w.ax) { w.at = -w.at; if (w.out === 1 || w.out === -1) w.out = -w.out as 1; for (const h of w.holes) h.into = -h.into as 1; } else { [w.a, w.b] = [-w.b, -w.a]; for (const h of w.holes) { [h.u0, h.u1] = [-h.u1, -h.u0]; h.hinge = h.hinge ? 0 : 1; } } }
  for (const s of d.slabs) s.r = m(s.r); for (const s of d.wells) s.r = m(s.r); for (const r of d.rooms) r.r = m(r.r); for (const r of d.rails) [r.x0, r.x1] = [-r.x1, -r.x0];
  for (const f of d.flights) { f.boxes = f.boxes.map(b => [-b[3], b[1], b[2], -b[0], b[4], b[5]]); for (const p of f.path) p[0] = -p[0]; }
  for (const r of d.roofs) { if (r.ax) r.c = -r.c; else [r.a, r.b] = [-r.b, -r.a]; if (r.ov) r.ov = r.ax ? [r.ov[0], r.ov[1], r.ov[3], r.ov[2]] : [r.ov[1], r.ov[0], r.ov[2], r.ov[3]]; }
  for (const i of d.items) { i.x = -i.x; if (i.r & 1) i.r = (4 - i.r) as 1; i.flip = !i.flip; }
}
const inR = (r: Rect, x: number, z: number, g = 0) => x > r[0] - g && x < r[2] + g && z > r[1] - g && z < r[3] + g;
const holeRect = (w: Wall, h: Hole, g = 0): Rect => w.ax ? [w.at - w.t / 2 - g, h.u0, w.at + w.t / 2 + g, h.u1] : [h.u0, w.at - w.t / 2 - g, h.u1, w.at + w.t / 2 + g];

export function finish(d: Draft, flipped: boolean, theme: string): Plan {
  if (flipped) mirror(d); for (const s of d.slabs) for (const w of d.wells) if (Math.abs(w.y - s.y) < 0.05 && w.r[0] < s.r[2] && w.r[2] > s.r[0] && w.r[1] < s.r[3] && w.r[3] > s.r[1]) s.holes.push(w.r);
  const boxes: PlanBox[] = [], doors: PlanDoor[] = [], windows: number[][] = [], problems: string[] = [];
  const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, s: PlanBox['s'], open = false) => { if (x1 - x0 > 0.005 && y1 - y0 > 0.005 && z1 - z0 > 0.005) boxes.push({ x0, y0, z0, x1, y1, z1, s, open }); };
  for (const w of d.walls) {
    for (const [a, b, c, e] of cut([w.a, w.y0, w.b, w.y1], w.holes.map(h => [h.u0, h.y0, h.u1, h.y1] as Rect))) w.ax ? box(w.at - w.t / 2, b, a, w.at + w.t / 2, e, c, w.s) : box(a, b, w.at - w.t / 2, c, e, w.at + w.t / 2, w.s);
    for (const h of w.holes) { const u = (h.u0 + h.u1) / 2; if (h.kind === 'window') windows.push(w.ax ? [w.at, (h.y0 + h.y1) / 2, u] : [u, (h.y0 + h.y1) / 2, w.at]);
      if (h.kind === 'door') { const at = h.hinge ? h.u1 : h.u0, s = h.hinge ? -1 : 1, dx = w.ax ? 0 : s, dz = w.ax ? s : 0, yaw = Math.atan2(-dx, -dz), q = yaw + Math.PI / 2, over = w.ax ? -Math.sin(q) : -Math.cos(q); h.door = doors.length; doors.push({ x: w.ax ? w.at : at, y: h.y0, z: w.ax ? at : w.at, yaw, w: h.u1 - h.u0, h: h.y1 - h.y0, swing: over * h.into > 0 ? 1 : -1, style: h.style, mx: w.ax ? w.at : u, mz: w.ax ? u : w.at, outer: w.out !== 0 }); } }
  }
  const floors = new Map<number, { y: number; rects: Rect[]; holes: Rect[] }>();
  for (const s of d.slabs) { for (const r of cut(s.r, s.holes)) box(r[0], s.y - s.t, r[1], r[2], s.y, r[3], s.s); if (s.kind === 'lid') continue; const key = Math.round(s.y * 20), l = floors.get(key) ?? { y: s.y, rects: [], holes: [] }; l.rects.push(s.r); l.holes.push(...s.holes); floors.set(key, l); }
  const slabCount = boxes.length;
  for (const f of d.flights) for (const b of f.boxes) box(b[0], b[1], b[2], b[3], b[4], b[5], f.mat === 'stone' ? 'concrete' : f.mat === 'metal' ? 'metal' : 'wood');
  for (const r of d.rails) box(r.x0, r.y, r.z0, r.x1, r.y + r.h, r.z1, 'wood', !r.solid);
  for (const r of d.roofs) {
    const H = r.prof[r.prof.length - 1][1], n = Math.max(1, Math.ceil(H / (r.prof[0][0] < 4 && H > 3 ? LAYER * 2 : LAYER) - 0.2)), put = (s0: number, s1: number, y0: number, y1: number, a: number, b: number) => r.ax ? box(r.c + s0, r.y + y0, a, r.c + s1, r.y + y1, b, 'wood') : box(a, r.y + y0, r.c + s0, b, r.y + y1, r.c + s1, 'wood');
    for (let i = 0; i < n; i++) { const y0 = H * i / n, y1 = H * (i + 1) / n, s = Math.max(0.12, roofHalf(r.prof, y0 + (y1 - y0) * 0.3)), lean = r.hip * (y0 + (y1 - y0) * 0.3) / H, a = r.a + lean, b = r.b - lean;
      if (!r.hollow) { put(-s, s, y0, y1, a, b); continue; }
      const q = roofHalf(r.prof, y1) - 0.16; if (q < 0.2) put(-s, s, y0, y1, a, b); else { put(-s, -q, y0, y1, a, b); put(q, s, y0, y1, a, b); put(-q, q, y0, y1, a, a + d.t); put(-q, q, y0, y1, b - d.t, b); } }
  }
  // rooms that run into each other without a door between them are lit together
  for (let again = true; again;) { again = false; for (const a of d.rooms) if (a.lit) for (const b of d.rooms) { if (b.lit || Math.abs(a.y - b.y) > 0.3) continue; for (const ax of [0, 1]) for (const [p, q] of [[a, b], [b, a]]) { const at = (p.r[ax + 2] + q.r[ax]) / 2, lo = Math.max(a.r[1 - ax], b.r[1 - ax]) + 0.25, hi = Math.min(a.r[3 - ax], b.r[3 - ax]) - 0.25; if (Math.abs(p.r[ax + 2] - q.r[ax]) > 0.35 || hi <= lo) continue; for (let u = lo; u < hi && !b.lit; u += 0.3) if (!d.walls.some(w => w.ax === 1 - ax && Math.abs(w.at - at) < 0.3 && u > w.a && u < w.b && w.y0 < a.y + 1 && w.y1 > a.y + 1 && !w.holes.some(h => h.kind === 'gap' && u > h.u0 && u < h.u1 && h.y0 < a.y + 1))) b.lit = again = true; } } }
  // lamps hang from whatever is really above them: a ceiling, or the inside of the roof
  for (const i of d.items) if (i.k === 'pendant' || i.k === 'tube') { let top = 1e9; for (const s of d.slabs) { const y = s.y - s.t, on = (r: Rect) => i.x > r[0] && i.x < r[2] && i.z > r[1] && i.z < r[3]; if (y > i.y + 0.1 && y < top && on(s.r) && !s.holes.some(on)) top = y; } const under = top; for (const r of d.roofs) if (r.hollow) { const s = Math.abs((r.ax ? i.x : i.z) - r.c), l = r.ax ? i.z : i.x; if (l < r.a || l > r.b) continue; for (let k = 1; k < r.prof.length; k++) { const [s0, y0] = r.prof[k - 1], [s1, y1] = r.prof[k]; if (s <= s0 && s >= s1) { const y = r.y + y0 + (y1 - y0) * (s0 - s) / (s0 - s1 || 1) - 0.02; if (y > i.y + 0.1 && y < top) top = y; } } } if (top < 1e8) i.h = top === under && top - i.y > 1.5 ? -1 : Math.max(kindOf(i.k).h, top - i.y); }
  d.items = d.items.filter(i => i.h > 0); // none in the shaft of a staircase, but at the top of it
  const firstItem = boxes.length, owner: number[] = []; for (const [n, i] of d.items.entries()) { const s = kindOf(i.k); for (const b of itemBoxes(i)) { owner.push(n); box(b[0], b[1], b[2], b[3], b[4], b[5], s.s ?? 'wood', s.open); } }

  let drop = -1, last = false, tries = 0; const dead = new Set<number>(), removable = (n: number) => !dead.has(n) && !['lift', 'stall', 'plane', 'post'].includes(d.items[n].k), blame = (x: number, z: number, y: number) => { for (let i = firstItem; i < boxes.length; i++) { const b = boxes[i]; if (b.y1 > y + 0.04 && b.y0 < y + TALL && x > b.x0 - 0.8 && x < b.x1 + 0.8 && z > b.z0 - 0.8 && z < b.z1 + 0.8 && removable(owner[i - firstItem])) return owner[i - firstItem]; } return -1; };
  // ---- routes: fixed points at doors and stairs, then more until every bit of floor is in sight of one
  const nav: PlanNode[] = [], node = (x: number, y: number, z: number, door = -1, outside = false, kind: PlanNode['kind'] = 'fixed') => nav.push({ x, y, z, links: [], door, outside, kind }) - 1, link = (a: number, b: number) => { if (a !== b && !nav[a].links.includes(b)) { nav[a].links.push(b); nav[b].links.push(a); } };
  const ends: [number, number[]][] = []; for (const f of d.flights) { let last = -1; f.path.forEach((p, i) => { const n = node(p[0], p[1], p[2]); if (last >= 0) link(last, n); last = n; if (i === 0 || i === f.path.length - 1) ends.push([n, p]); }); }
  const groundRects = floors.get(Math.round(GROUND * 20))?.rects ?? [], spots: { x: number; y: number; z: number; level: number; top: boolean }[] = [], levels = [...floors.values()].sort((a, b) => a.y - b.y), byLevel: number[][] = levels.map(() => []);
  // furniture that cuts off a part of the building is taken out again, a piece at a time
  const run = (li: number) => { const L = levels[li], here = byLevel[li], y = L.y, obs: number[] = [], shut: { r: Rect; n: number }[] = [], region: Rect[] = [...L.rects];
    boxes.forEach((b, i) => { if (b.y1 > y + 0.04 && b.y0 < y + TALL && !(i < slabCount && b.y1 < y + 0.04)) obs.push(b.x0 - BODY, b.z0 - BODY, b.x1 + BODY, b.z1 + BODY); });
    for (const h of L.holes) obs.push(h[0] - 0.3, h[1] - 0.3, h[2] + 0.3, h[3] + 0.3);
    const ways: { w: Wall; h: Hole; n: number }[] = [];
    for (const w of d.walls) for (const h of w.holes) if (h.kind !== 'window' && Math.abs(h.y0 - y) < 0.1) {
      region.push(holeRect(w, h, 0.15)); const u = (h.u0 + h.u1) / 2, n = node(w.ax ? w.at : u, h.y0, w.ax ? u : w.at, h.door); here.push(n); ways.push({ w, h, n });
      if (h.kind === 'door') { shut.push({ r: holeRect(w, h, -w.t / 2 + 0.03), n }); }
    }
    const O = Float64Array.from(obs), inside = (x: number, z: number) => { for (let i = 0; i < region.length; i++) if (inR(region[i], x, z)) return true; return false; };
    const free = (x: number, z: number) => { for (let i = 0; i < O.length; i += 4) if (x > O[i] && x < O[i + 2] && z > O[i + 1] && z < O[i + 3]) return false; return inside(x, z); };
    const cross = (ax: number, az: number, bx: number, bz: number, x0: number, z0: number, x1: number, z1: number) => { let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az; if (Math.abs(dx) < 1e-9) { if (ax <= x0 || ax >= x1) return false; } else { let p = (x0 - ax) / dx, q = (x1 - ax) / dx; if (p > q) { const s = p; p = q; q = s; } if (p > t0) t0 = p; if (q < t1) t1 = q; if (t0 >= t1) return false; } if (Math.abs(dz) < 1e-9) return az > z0 && az < z1; let p = (z0 - az) / dz, q = (z1 - az) / dz; if (p > q) { const s = p; p = q; q = s; } return Math.max(t0, p) < Math.min(t1, q); };
    const walk = (a: PlanNode, b: PlanNode, ia = -1, ib = -1) => { for (let i = 0; i < O.length; i += 4) if (cross(a.x, a.z, b.x, b.z, O[i], O[i + 1], O[i + 2], O[i + 3])) return false; for (const s of shut) if (s.n !== ia && s.n !== ib && cross(a.x, a.z, b.x, b.z, s.r[0], s.r[1], s.r[2], s.r[3])) return false; const n = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 0.2); for (let i = 1; i < n; i++) if (!inside(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; };
    for (const { w, h, n } of ways) { const u = (h.u0 + h.u1) / 2, at = (s: number, dist: number): [number, number] => w.ax ? [w.at + s * dist, u] : [u, w.at + s * dist];
      for (const s of [-1, 1]) { const p = at(s, w.t / 2 + 0.5); if (Math.abs(y - GROUND) < 0.01 && w.out !== 0 && !groundRects.some(r => inR(r, p[0], p[1]))) { const q = at(s, w.t / 2 + 1.5); link(n, node(q[0], 0, q[1], -1, true)); continue; } let ok = false; for (const dist of [0.75, 0.9, 0.6, 1.1, 0.48]) { const q = at(s, w.t / 2 + dist); if (free(q[0], q[1])) { const m = node(q[0], y, q[1]); if (walk(nav[n], nav[m], n)) { here.push(m); link(n, m); ok = true; break; } nav.pop(); } } if (!ok) { const n = last ? -1 : blame(p[0], p[1], y); if (n >= 0) { drop = n; return; } } if (!ok) problems.push(`${d.type} ${d.variant}: way at ${p.map(v => v.toFixed(1))} y ${y.toFixed(1)} is blocked`); } }
    for (const [n, p] of ends) if (Math.abs(p[1] - y) < 0.05 && inside(p[0], p[2])) { here.push(n); if (!free(p[0], p[2])) { const n = last ? -1 : blame(p[0], p[2], y); if (n >= 0) { drop = n; return; } } if (!free(p[0], p[2])) problems.push(`${d.type} ${d.variant}: stairs end at ${p.map(v => v.toFixed(1))} is blocked`); }
    // a grid of free floor, the most open places first
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of L.rects) { x0 = Math.min(x0, r[0]); z0 = Math.min(z0, r[1]); x1 = Math.max(x1, r[2]); z1 = Math.max(z1, r[3]); }
    const nx = Math.ceil((x1 - x0) / CELL), nz = Math.ceil((z1 - z0) / CELL), mask = new Uint8Array(nx * nz).fill(0); for (const r of L.rects) { const i0 = Math.max(0, Math.floor((r[0] - x0) / CELL) - 1), i1 = Math.min(nx - 1, Math.ceil((r[2] - x0) / CELL)), j0 = Math.max(0, Math.floor((r[1] - z0) / CELL) - 1), j1 = Math.min(nz - 1, Math.ceil((r[3] - z0) / CELL)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inR(r, x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL)) mask[j * nx + i] = 1; }
    const stamp = (a: number, b: number, c: number, e: number) => { const i0 = Math.max(0, Math.ceil((a - x0) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((c - x0) / CELL - 0.5)), j0 = Math.max(0, Math.ceil((b - z0) / CELL - 0.5)), j1 = Math.min(nz - 1, Math.floor((e - z0) / CELL - 0.5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) mask[j * nx + i] = 0; };
    for (let i = 0; i < O.length; i += 4) stamp(O[i], O[i + 1], O[i + 2], O[i + 3]); for (const s of shut) stamp(s.r[0] - 0.13, s.r[1] - 0.13, s.r[2] + 0.13, s.r[3] + 0.13);
    // steps to the nearest blocked cell
    const far = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; far[q] = mask[q] ? Math.min(i && j ? Math.min(far[q - 1], far[q - nx], far[q - nx - 1]) + 1 : 1, 40) : 0; } for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const q = j * nx + i; if (mask[q]) far[q] = Math.min(far[q], i < nx - 1 && j < nz - 1 ? Math.min(far[q + 1], far[q + nx], far[q + nx + 1]) + 1 : 1); }
    const sees = (n: PlanNode, x: number, z: number, max: number) => { const ex = n.x - x, ez = n.z - z, L2 = Math.sqrt(ex * ex + ez * ez); if (L2 > max) return false; const k = Math.ceil(L2 / 0.2); for (let i = 1; i < k; i++) { const a = Math.floor((x + (n.x - x) * i / k - x0) / CELL), b = Math.floor((z + (n.z - z) * i / k - z0) / CELL); if (a < 0 || b < 0 || a >= nx || b >= nz) return i > k - 4; if (!mask[b * nx + a] && i < k - 1) return false; } return true; };
    const cells: number[] = []; for (let j = 0; j < nz; j++) for (let i = j & 1; i < nx; i += 2) if (mask[j * nx + i]) cells.push(j * nx + i); cells.sort((a, b) => far[b] - far[a] || a - b);
    let near = -1; for (const c of cells) { const x = x0 + (c % nx + 0.5) * CELL, z = z0 + (Math.floor(c / nx) + 0.5) * CELL; let seen = near >= 0 && sees(nav[near], x, z, 4.2); for (let k = here.length - 1; k >= 0 && !seen; k--) { const n = nav[here[k]], ex = n.x - x, ez = n.z - z; if (ex * ex + ez * ez < 17.65 && sees(n, x, z, 4.2)) { seen = true; near = here[k]; } } if (!seen) here.push(node(x, y, z, -1, false, 'cover')); }
    const pairs: [number, number, number][] = []; for (let i = 0; i < here.length; i++) for (let j = i + 1; j < here.length; j++) { const a = nav[here[i]], b = nav[here[j]], ex = a.x - b.x, ez = a.z - b.z; if (ex * ex + ez * ez > 72.3) continue; const D = Math.hypot(ex, ez); if (D < 8.5 && D > 0.05 && walk(a, b, here[i], here[j])) pairs.push([D, here[i], here[j]]); }
    pairs.sort((a, b) => a[0] - b[0]); for (const [D, a, b] of pairs) { let need = true; for (const c of nav[a].links) { const n = nav[c]; if (nav[b].links.includes(c) && Math.hypot(n.x - nav[a].x, n.z - nav[a].z) + Math.hypot(n.x - nav[b].x, n.z - nav[b].z) < D * 1.12 && Math.abs(n.y - y) < 0.2) { need = false; break; } } if (need) link(a, b); }
    // parts still cut off from each other are joined by the shortest way over the grid, with a node at each bend
    for (let round = 0; round < 40; round++) {
      const comp = new Map<number, number>(), mine = new Set(here); let groups = 0; for (const h of here) if (!comp.has(h)) { const st = [h]; comp.set(h, groups); while (st.length) for (const l of nav[st.pop()!].links) if (mine.has(l) && !comp.has(l)) { comp.set(l, groups); st.push(l); } groups++; } if (groups < 2) break;
      const cellOf = (n: PlanNode) => { const i = Math.floor((n.x - x0) / CELL), j = Math.floor((n.z - z0) / CELL); let best = -1, bd = 9; for (let b = j - 2; b <= j + 2; b++) for (let a = i - 2; a <= i + 2; a++) { if (a < 0 || b < 0 || a >= nx || b >= nz || !mask[b * nx + a]) continue; const D = Math.hypot(x0 + (a + 0.5) * CELL - n.x, z0 + (b + 0.5) * CELL - n.z); if (D < bd) { bd = D; best = b * nx + a; } } return best; };
      const from = new Int32Array(nx * nz).fill(-2), own = new Int32Array(nx * nz).fill(-1), goal = new Map<number, number>(), q: number[] = [], got = new Set<number>(); let done = false;
      { const g = 0; from.fill(-2); goal.clear(); q.length = 0; for (const h of here) { const c = cellOf(nav[h]); if (c < 0) continue; if (comp.get(h) === g) { if (from[c] === -2) { from[c] = -1; own[c] = h; q.push(c); } } else goal.set(c, h); }
        for (let k = 0; k < q.length; k++) { const c = q[k]; if (goal.has(c) && from[c] !== -1 && !got.has(comp.get(goal.get(c)!)!)) { got.add(comp.get(goal.get(c)!)!); const way: number[] = []; let e = c; while (e >= 0) { way.push(e); if (from[e] === -1) break; e = from[e]; } way.reverse(); const pt = (w: number) => ({ x: x0 + (w % nx + 0.5) * CELL, z: z0 + (Math.floor(w / nx) + 0.5) * CELL }), start = own[way[0]], end = goal.get(c)!; let last = start, i = 0; const probe: PlanNode = { x: 0, y, z: 0, links: [], door: -1, outside: false, kind: 'cover' };
            for (let guard = 0; guard < 60; guard++) { if (walk(nav[last], nav[end], last, end)) { link(last, end); break; } let j = way.length - 1; for (; j > i; j--) { Object.assign(probe, pt(way[j])); if (walk(nav[last], probe, last)) break; } if (j <= i) { if (last !== start || i) break; j = 0; Object.assign(probe, pt(way[0])); i = -1; if (!walk(nav[last], probe, last)) break; } const m = node(probe.x, y, probe.z, -1, false, 'cover'); here.push(m); link(last, m); last = m; i = j; }
            done = true; }
          const a = c % nx, b = Math.floor(c / nx); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = a + da, j = b + db, n = j * nx + i; if (i < 0 || j < 0 || i >= nx || j >= nz || !mask[n] || from[n] !== -2) continue; from[n] = c; q.push(n); } } }
      const size = new Map<number, number>(), lonely = (n: PlanNode) => { const m = d.rooms.find(m => Math.abs(m.y - y) < 0.1 && inR(m.r, n.x, n.z)); return !!m && !here.some(h => comp.get(h) === 0 && inR(m.r, nav[h].x, nav[h].z)); }; for (const h of here) size.set(comp.get(h)!, (size.get(comp.get(h)!) ?? 0) + (nav[h].kind === 'fixed' ? 9 : far[Math.max(0, cellOf(nav[h]))] > 2 || lonely(nav[h]) ? 2 : 1)); const needs = (h: number) => comp.get(h) !== 0 && size.get(comp.get(h)!)! > 1;
      if (done) continue; if (last || !here.some(needs)) break;   // a pocket behind furniture nobody has to get to
      // no way on foot: find the way that goes through the least furniture, and give up the first piece on it
      const cost = new Int16Array(nx * nz).fill(1), what = new Int32Array(nx * nz).fill(-1), mark = (a: number, b: number, c: number, e: number, v: number, n: number) => { for (let j = Math.max(0, Math.ceil((b - z0) / CELL - 0.5)); j <= Math.min(nz - 1, Math.floor((e - z0) / CELL - 0.5)); j++) for (let i = Math.max(0, Math.ceil((a - x0) / CELL - 0.5)); i <= Math.min(nx - 1, Math.floor((c - x0) / CELL - 0.5)); i++) { const q = j * nx + i; if (cost[q] < v) cost[q] = v; if (n >= 0) what[q] = n; } };
      boxes.forEach((b, i) => { if (b.y1 > y + 0.04 && b.y0 < y + TALL && !(i < slabCount && b.y1 < y + 0.04)) { const n = i >= firstItem ? owner[i - firstItem] : -1; mark(b.x0 - BODY, b.z0 - BODY, b.x1 + BODY, b.z1 + BODY, n >= 0 && removable(n) ? 9 : 9999, n); } }); for (const h of L.holes) mark(h[0] - 0.3, h[1] - 0.3, h[2] + 0.3, h[3] + 0.3, 9999, -1); for (const s of shut) mark(s.r[0] - 0.13, s.r[1] - 0.13, s.r[2] + 0.13, s.r[3] + 0.13, 9999, -1);
      const D = new Int32Array(nx * nz).fill(1e9), prev = new Int32Array(nx * nz).fill(-1), ring: number[][] = [[]]; for (const h of here) if (comp.get(h) === 0) { const c = cellOf(nav[h]); if (c >= 0) { D[c] = 0; ring[0].push(c); } } let hitAt = -1; const ends2 = new Set(here.filter(needs).map(h => { const n = nav[h]; return Math.min(nz - 1, Math.max(0, Math.floor((n.z - z0) / CELL))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((n.x - x0) / CELL))); }));
      for (let t = 0; t < ring.length && hitAt < 0; t++) for (const c of ring[t] ?? []) { if (D[c] !== t) continue; if (ends2.has(c)) { hitAt = c; break; } const a = c % nx, b = Math.floor(c / nx); for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = a + da, j = b + db, n = j * nx + i; if (i < 0 || j < 0 || i >= nx || j >= nz || cost[n] > 999 || D[n] <= t + cost[n]) continue; D[n] = t + cost[n]; prev[n] = c; (ring[D[n]] ??= []).push(n); } }
      for (let c = hitAt; c >= 0; c = prev[c]) if (cost[c] === 9 && what[c] >= 0) { drop = what[c]; return; }
      break;
    }
    // where loot may lie: the floor here, and what stands on it
    for (const c of cells) if (far[c] >= 1) spots.push({ x: x0 + (c % nx + 0.5) * CELL, y, z: z0 + (Math.floor(c / nx) + 0.5) * CELL, level: li, top: false });
    for (const [n, i] of d.items.entries()) { const top = dead.has(n) ? 0 : kindOf(i.k).top; if (top && Math.abs(i.y - y) < 0.05) { const [a, b] = turn(i.r, (i.v - 0.5) * (i.w - 0.4), i.k === 'pod' ? -0.5 : -i.d * 0.12); spots.push({ x: i.x + a, y: i.y + (i.k === 'pod' ? 0.75 : i.h), z: i.z + b, level: li, top: true }); } }
  };
  for (let li = 0; li < levels.length; li++) { const nodes = nav.length, faults = problems.length, places = spots.length; tries = 0;
    for (;;) { drop = -1; last = tries++ > 14; run(li); if (drop < 0) break; dead.add(drop); for (let i = 0; i < owner.length; i++) if (owner[i] === drop) boxes[firstItem + i].y0 = boxes[firstItem + i].y1 = -99; nav.length = nodes; problems.length = faults; spots.length = places; byLevel[li].length = 0; for (const n of nav) n.links = n.links.filter(l => l < nodes); } }
  if (dead.size) { d.items = d.items.filter((_i, n) => !dead.has(n)); let n = 0; for (const b of boxes) if (b.y1 > -90) boxes[n++] = b; boxes.length = n; }
  // drop what cannot be reached from outside
  const seen = new Uint8Array(nav.length), stack = nav.flatMap((n, i) => n.outside ? [i] : []); for (const i of stack) seen[i] = 1; while (stack.length) for (const n of nav[stack.pop()!].links) if (!seen[n]) { seen[n] = 1; stack.push(n); }
  nav.forEach((n, i) => { if (!seen[i] && n.kind === 'fixed') problems.push(`${d.type} ${d.variant}: cannot reach ${n.x.toFixed(1)}, ${n.y.toFixed(1)}, ${n.z.toFixed(1)}`); });
  const now = new Int32Array(nav.length).fill(-1); let c = 0; nav.forEach((_n, i) => { if (seen[i]) now[i] = c++; }); const kept = nav.filter((_n, i) => seen[i]); for (const n of kept) n.links = n.links.map(l => now[l]);
  return { type: d.type, variant: d.variant, mirror: flipped, w: d.w, d: d.d, theme, ys: d.ys, height: Math.max(d.height, d.ys[d.ys.length - 1]), walls: d.walls, slabs: d.slabs, flights: d.flights, rails: d.rails, roofs: d.roofs, rooms: d.rooms, items: d.items, boxes, doors, nav: kept, loot: pickLoot(d, spots, kept, boxes, levels.map(l => l.y), d.rng), windows, problems };
}

/** rooms people only walk through: nothing is promised there */ const PASSAGE = new Set(['corridor', 'landing', 'stairwell']);
/** one place for loot for every so many square metres of a room, at least one and at most `most` a room */ const ROOMY = { each: 34, most: 3 };
/** Where loot may lie: first something in every room, then more until the level has what its plan asks for. */
function pickLoot(d: Draft, spots: { x: number; y: number; z: number; level: number; top: boolean }[], nav: PlanNode[], boxes: PlanBox[], ys: number[], rng: Rng): number[][] {
  const out: number[][] = []; for (let i = spots.length - 1; i > 0; i--) { const j = rng.int(0, i); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  ys.forEach((y, li) => { const near = nav.filter(n => Math.abs(n.y - y) < 0.05); let want = 0, got = 0, tops = 0;
    const fill = (r: readonly number[] | null) => { for (const apart of [2.6, 1.5, 0.8]) for (const s of spots) { if (got >= want) break; if (s.level !== li || (r && (s.x < r[0] || s.x > r[2] || s.z < r[1] || s.z > r[3])) || (s.top && tops >= Math.ceil(want * 0.5)) || out.some(o => Math.abs(o[1] - s.y) < 2 && Math.hypot(o[0] - s.x, o[2] - s.z) < apart)) continue;
      if (!near.some(n => Math.hypot(n.x - s.x, n.z - s.z) < (s.top ? 2.6 : 4.2) && clear(boxes, n, s))) continue; if (boxes.some(b => s.x > b.x0 - 0.1 && s.x < b.x1 + 0.1 && s.z > b.z0 - 0.1 && s.z < b.z1 + 0.1 && b.y1 > s.y + 0.01 && b.y0 < s.y + 0.35)) continue;
      out.push([s.x, s.y, s.z]); got++; if (s.top) tops++; } };
    if (d.quota[li]) for (const m of d.rooms) { const area = (m.r[2] - m.r[0]) * (m.r[3] - m.r[1]); if (Math.abs(m.y - y) > 0.3 || PASSAGE.has(m.kind) || area < 3) continue; got = 0; want = Math.max(1, Math.min(ROOMY.most, Math.round(area / ROOMY.each))); fill(m.r); }
    got = out.filter(o => o[1] > y - 0.1 && o[1] < y + 2).length; want = d.quota[li] ?? 0; fill(null); });
  return out;
}
/** from eye height over a node down to the spot: is there anything in between? */
function clear(boxes: PlanBox[], n: PlanNode, s: { x: number; y: number; z: number }) {
  const ax = n.x, ay = n.y + 1.3, az = n.z, dx = s.x - ax, dy = s.y + 0.15 - ay, dz = s.z - az;
  for (const b of boxes) { let t0 = 0, t1 = 0.98; for (const [o, v, lo, hi] of [[ax, dx, b.x0, b.x1], [ay, dy, b.y0, b.y1], [az, dz, b.z0, b.z1]]) { if (Math.abs(v) < 1e-9) { if (o < lo || o > hi) { t0 = 2; break; } continue; } const p = (lo - o) / v, q = (hi - o) / v; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); if (t0 > t1) break; } if (t0 <= t1) return false; }
  return true;
}
