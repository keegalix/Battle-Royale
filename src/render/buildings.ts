// Buildings on screen. Outsides, room shells, furniture and door leaves lie in four batches (see facing.ts: only what is near, in view and turned towards the eye is in them). Furniture is made floor by floor when someone comes near and its place is used again later.
import * as THREE from 'three';
import type { BuildingType } from '../shared/buildings.ts';
import type { Building, World } from '../shared/types.ts';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import { getPlan, planOf, TYPES } from '../world/buildings/index.ts';
import type { Plan } from '../world/buildings/plan.ts';
import { Geo, rgb } from './buildingsGeo.ts';
import { Facing, pixel, sortFaces, WHOLE, type Shape } from './facing.ts';
import { caster, far, furniture, leaf, LEAF_H, LEAF_W, LEAVES, leafStyle, litDoor, lookOf, shell, sliced, type Look } from './buildingsShell.ts';
import { toon } from './look/style.js';
import { springTo } from './motion/ease.ts';

/** Metres. FINE: all the detail. ROOMS: skirting and trim indoors, where one looks in from outside. NEAR: real walls and rooms, but plain. Further away a hull with painted windows. FURN: furniture. HOLD: how much further before it changes back. */
const FINE = 30, ROOMS = 18, NEAR = 100, FURN = 34, HOLD = 7, LAMPS = 26;
/** Metres at which door leaves lose their relief, and then their panels. SMALL: parts thinner than this many pixels are left out and AFAR times that for the far version. ROOMY: corners there is room for in one batch of furniture, and PAGES: how many batches, together enough for some 35 floors of a tall house. New furniture makes the graphics driver copy a whole batch, so these are kept small */
const LEAF1 = 24, LEAF2 = 60, SMALL = 0.6, AFAR = 1.3, ROOMY = 68000, PAGES = 9;
const night = { value: 0 };
const GLOW = `#include <emissivemap_fragment>
  { float sh = vColor.a; if (sh > .02) { vec3 warm = vec3(1., .7, .38); if (sh > .72) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .72, .45), uNight * .7); totalEmissiveRadiance += warm * uNight * (sh - .3) * 1.15; } else totalEmissiveRadiance += diffuseColor.rgb * warm * sh * uNight * 1.1; } }`;
/** paint: colours on the vertices, and the fourth channel says what shines at night. Indoors the sun only comes in through openings, and there is less sky. */
function paint(indoors: boolean, leaves = false): THREE.MeshToonMaterial {
  const m = toon({ vertexColors: true }) as THREE.MeshToonMaterial; m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = s => { s.uniforms.uNight = night; if (leaves) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
  #ifdef USE_BATCHING_COLOR
    { int bw = textureSize(batchingColorTexture, 0).x, bi = int(getIndirectIndex(gl_DrawID)); vColor.a = max(vColor.a, texelFetch(batchingColorTexture, ivec2(bi % bw, bi / bw), 0).a); }
  #endif`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', GLOW);
    if (indoors) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `{ float sun = 0.;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 sc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; if (all(greaterThan(sc, vec3(0.))) && all(lessThan(sc, vec3(1.)))) sun = .85;
      #endif
      reflectedLight.directDiffuse *= sun; vec3 wn = inverseTransformDirection(normal, viewMatrix); irradiance = mix(irradiance, vec3(dot(irradiance, vec3(.3, .5, .2))), .55) * vec3(1.06, 1., .9) * (1.52 - .16 * wn.y + .15 * wn.x + .09 * wn.z); }
      #include <lights_fragment_end>`); else if (!leaves) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', PANES); };
  m.customProgramCacheKey = () => leaves ? 'leaves' : indoors ? 'rooms' : 'walls'; return m;
}
/** by day the panes of far houses take the soft light of the rooms behind them */
const PANES = `if (abs(vColor.a - .82) < .004 || abs(vColor.a - .012) < .004) { reflectedLight.directDiffuse *= 0.; irradiance = mix(irradiance, vec3(dot(irradiance, vec3(.3, .5, .2))), .55) * vec3(1.06, 1., .9) * 1.5; }
      #include <lights_fragment_end>`;
const OUTSIDE = paint(false), INSIDE = paint(true), LEAF = paint(false, true);
interface Leaf { id: number; style: number; /** how far open 0..1, and how fast it moves */ x: number; v: number; lit: number; col: THREE.Color; inst: number }
interface Model { at: number; s: Shape }
interface One { i: number; /** all of it, and the closed body that nothing behind can be seen past, as x0 y0 z0 x1 y1 z1; hid: stands wholly behind another house */ box: number[]; body: number[] | null; hid: boolean; /** its rooms without skirting and trim */ bare: boolean; b: Building; p: Plan; L: Look; /** outside and rooms: with all detail, plain, and from afar (no rooms) */ out: Model[]; rooms: Model[]; level: number; cast: number; R: number; mid: number; c: number; s: number; /** metres to its outline */ d: number; mat: THREE.Matrix4; furn: Map<number, Slot>; doors: Leaf[] }
/** the furniture of one floor in memory: `first` corner and how many, `at` in the index */
interface Slot { page: number; at: number; verts: number; first: number; key: string; s: Shape; used: number; users: number }

/** The box of a house whose four outside walls are whole, a little smaller than it is; null for open and winding ones. */
function bodyOf(p: Plan): number[] | null {
  if (['barn', 'hangar', 'warehouse', 'watchtower', 'boathouse', 'church'].includes(p.type)) return null;
  const W = p.walls.filter(w => w.out !== 0 && w.y0 < p.ys[p.ys.length - 1] + 1), top = Math.min(...p.roofs.map(r => r.y), ...p.slabs.filter(s => s.kind === 'roof').map(s => s.y)), out = [1e9, 1e9, -1e9, -1e9]; if (top > 99) return null;
  for (const w of W) { const a = w.ax; out[a ? 0 : 1] = Math.min(out[a ? 0 : 1], w.at); out[a ? 2 : 3] = Math.max(out[a ? 2 : 3], w.at); }
  for (const [ax, at] of [[1, out[0]], [0, out[1]], [1, out[2]], [0, out[3]]]) { let area = 0; for (const w of W) if (w.ax === ax && Math.abs(w.at - at) < 0.05) area += (w.b - w.a) * Math.max(0, Math.min(w.y1, top) - Math.max(w.y0, 0)); if (area < (ax ? out[3] - out[1] : out[2] - out[0]) * top * 0.97) return null; }
  return [out[0] + 0.25, -3, out[1] + 0.25, out[2] - 0.25, top - 0.25, out[3] - 0.25];
}
/** Does the part of b from x0 to x1 and from y0 to y1 stand behind a, seen from e? What a solid box hides from a point is convex, so it is enough to ask for the corners. */
function behind(a: One, b: One, e: THREE.Vector3, x0: number, x1: number, y0: number, y1: number): boolean {
  const A = a.body!, B = b.box, p = a.b.plot, q = b.b.plot, ex = (e.x - p.x) * a.c - (e.z - p.z) * a.s, ey = e.y - p.y, ez = (e.x - p.x) * a.s + (e.z - p.z) * a.c; if (ex > A[0] - 0.6 && ex < A[3] + 0.6 && ez > A[2] - 0.6 && ez < A[5] + 0.6 && ey < A[4] + 1) return false;
  for (let i = 0; i < 8; i++) { const lx = i & 1 ? x1 : x0, ly = (i & 2 ? y1 : y0) + q.y - p.y, lz = i & 4 ? B[5] + 0.15 : B[2] - 0.15, wx = lx * b.c + lz * b.s + q.x - p.x, wz = -lx * b.s + lz * b.c + q.z - p.z, dx = wx * a.c - wz * a.s - ex, dy = ly - ey, dz = wx * a.s + wz * a.c - ez;
    let t0 = 0, t1 = 1; for (let k = 0; k < 3; k++) { const o = k === 0 ? ex : k === 1 ? ey : ez, d = k === 0 ? dx : k === 1 ? dy : dz; if (Math.abs(d) < 1e-7) { if (o < A[k] || o > A[k + 3]) return false; continue; } const u = (A[k] - o) / d, v = (A[k + 3] - o) / d; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 > t1) return false; }
  return true;
}

export function createBuildings(stage: Stage, world: World): Layer {
  const E = new Geo(), I = new Geo(), F = new Geo(), root = new THREE.Group(), all: One[] = [], outer: THREE.BufferGeometry[][] = [], inner = new Map<Plan, THREE.BufferGeometry[]>(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4(); root.name = 'buildings'; stage.scene.add(root);
  for (const b of world.buildings) {
    const p = planOf(b.plot), L = lookOf(p, b.plot.seed), set: THREE.BufferGeometry[] = [], in2: THREE.BufferGeometry[] = []; for (const detail of [true, false]) { shell(E, I, p, L, detail); set.push(E.done()!); if (inner.has(p)) I.nv = I.ni = 0; else in2.push(I.done()!); } if (in2.length) { caster(F, p, L); in2.push(F.done()!); inner.set(p, in2); } far(F, p, L); set.push(F.done()!); outer.push(set);
    const mat = new THREE.Matrix4().compose(V.set(b.plot.x, b.plot.y, b.plot.z), Q.setFromAxisAngle(UP, b.plot.yaw), S.set(1, 1, 1));
    set[0].computeBoundingBox(); const bb = set[0].boundingBox!; all.push({ i: all.length, box: [...bb.min.toArray(), ...bb.max.toArray()], body: bodyOf(p), hid: false, bare: true, b, p, L, out: [], rooms: [], level: 2, cast: -1, R: Math.hypot(p.w, p.d) / 2, mid: p.height / 2, c: Math.cos(b.plot.yaw), s: Math.sin(b.plot.yaw), d: 1e9, mat, furn: new Map(), doors: p.doors.map((d, i) => ({ id: b.doors[i].id, style: leafStyle(p, d.style), x: 0, v: 0, lit: litDoor(p, d), col: new THREE.Color(...rgb(L.door)), inst: -1 })) });
  }
  const size = (l: Iterable<THREE.BufferGeometry>) => { let v = 0, i = 0; for (const g of l) { v += g.getAttribute('position').count; i += g.index!.count; } return [v, i] as const; }, n = Math.max(1, all.length), inn = [...inner.values()];
  /** tall houses are sorted by height as well: ceilings above the eye, floors below it */
  const cuts = (p: Plan) => p.ys.length > 4 ? p.ys.filter((_, i) => i && i % 2 === 0).map(y => y - 0.1) : [];
  let px = 0.001, wide = 1; const local = (o: One, e: THREE.Vector3) => { const x = e.x - o.b.plot.x, z = e.z - o.b.plot.z; V.set(x * o.c - z * o.s, e.y - o.b.plot.y, x * o.s + z * o.c); }, seen = (b: Facing, o: One) => b.sees(o.b.plot.x, o.b.plot.y + o.mid, o.b.plot.z, Math.hypot(o.R, o.mid) + 1.2);
  const batch = (geos: THREE.BufferGeometry[], m: THREE.Material, draws: number, fill: (b: Facing) => void) => { const [v, i] = size(geos), q = new Facing(n, draws, v, i, m, fill); q.mesh.receiveShadow = true; root.add(q.mesh); return q; };
  const walls = batch(outer.flat(), OUTSIDE, 4000, b => { for (const o of all) if (seen(b, o)) { local(o, b.eye); const k = o.hid ? 2 : o.level, m = o.out[k]; b.shape(o.i, m.at, m.s, V.x, V.y, V.z, o.d * px * (k > 1 ? AFAR : 1)); } });
  const rooms = batch(inn.flatMap(l => l.slice(0, 2)), INSIDE, 4000, b => { for (const o of all) if (o.level < 2 && !o.hid && seen(b, o)) { local(o, b.eye); const m = o.rooms[o.bare ? 1 : 0]; b.shape(o.i, m.at, m.s, V.x, V.y, V.z, o.d * px); } }); walls.mesh.name = 'outsides'; rooms.mesh.name = 'rooms';
  const model = (b: Facing, g: THREE.BufferGeometry, c: number[]): Model => { const s = sortFaces(g, c); return { at: b.add(g).at, s }; };
  // what throws the shadow takes part in the shadow map only: nothing of it is drawn in the picture itself
  const [cv, ci] = size(inn.map(l => l[2])), casts = new THREE.BatchedMesh(n, Math.max(3, cv), Math.max(3, ci), OUTSIDE), ids = new Map<Plan, { rooms: Model[]; cast: number }>(); casts.frustumCulled = casts.sortObjects = false; casts.castShadow = true; casts.name = 'casters'; root.add(casts); for (const [p, l] of inner) ids.set(p, { rooms: [model(rooms, l[0], cuts(p)), model(rooms, l[1], cuts(p))], cast: casts.addGeometry(l[2]) });
  const forShadow = casts.onBeforeRender; casts.onBeforeRender = function (this: any, r, s, c, g, m, q) { if (s) this._multiDrawCount = 0; else forShadow.call(this, r, s, c, g, m, q); } as typeof forShadow;
  all.forEach((o, i) => { o.out = outer[i].map((g, k) => model(walls, g, k < 2 ? cuts(o.p) : [])); const q = ids.get(o.p)!; o.rooms = q.rooms; walls.place(o.mat); rooms.place(o.mat); o.cast = casts.addInstance(q.cast); casts.setMatrixAt(o.cast, o.mat); casts.setVisibleAt(o.cast, false); }); outer.length = 0; inner.clear();

  // ---- furniture, shared by buildings with the same plan
  const slots: Slot[] = [], RATIO = 1.6, stocks = Array.from({ length: PAGES }, (_, page) => new Facing(n, 600, ROOMY, ROOMY * RATIO, INSIDE, b => { for (const o of all) if (o.furn.size && !o.hid && seen(b, o)) { local(o, b.eye); const q = o.b.plot; for (const f of o.furn.values()) { const m = f.s; if (f.page === page && b.sees(q.x + m.x * o.c + m.z * o.s, q.y + m.y, q.z - m.x * o.s + m.z * o.c, m.r)) b.shape(o.i, f.at, m, V.x, V.y, V.z, o.d * px); } } }));
  { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); q.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(12), 4, true)); q.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(12), 4, true)); q.setIndex([0, 1, 2]); for (const k of stocks) { k.add(q); for (const o of all) k.place(o.mat); k.mesh.receiveShadow = true; k.mesh.name = 'furniture'; root.add(k.mesh); } q.dispose(); }
  /** puts a finished geometry into a gap of the batch. What nobody has looked at for longest makes way */
  function store(k: string, g: THREE.BufferGeometry, now: number): Slot | null {
    const src = g.index!.array, v = Math.max(g.attributes.position.count, Math.ceil(src.length / RATIO)) + 1, s = sortFaces(g); let first = -1, i = 0, page = 0; if (v > ROOMY) return null;
    // slots are in order of page and place
    for (;;) { for (page = 0, i = 0; page < PAGES && first < 0; page++) { let from = 0; for (; ; i++) { const e = i < slots.length && slots[i].page === page ? slots[i] : null, to = e ? e.first : ROOMY; if (to - from >= v) { first = from; break; } if (!e) break; from = e.first + e.verts; } } if (first >= 0) { page--; break; } let old = -1; for (let q = 0; q < slots.length; q++) if (!slots[q].users && (old < 0 || slots[q].used < slots[old].used)) old = q; if (old < 0) return null; slots.splice(old, 1); }
    const dst = stocks[page].mesh.geometry; const at = Math.ceil(first * RATIO); for (const a of ['position', 'normal', 'color']) { const d = dst.attributes[a], l = g.attributes[a].array; d.array.set(l, first * d.itemSize); d.addUpdateRange(first * d.itemSize, l.length); d.needsUpdate = true; } const ix = dst.index, A = ix.array; for (let q = 0; q < src.length; q++) A[at + q] = src[q] + first; ix.addUpdateRange(at, src.length); ix.needsUpdate = true; const e: Slot = { page, at, verts: v, first, key: k, s, used: now, users: 0 }; slots.splice(i, 0, e); return e;
  }
  const bare = new Set<string>(), key = (p: Plan, f: number) => `${p.type}${p.variant}${p.mirror ? 'm' : ''}/${f}`; let budget = 0, turn = 0, short = 0, lampX = 1e9, lampZ = 0, lampY = 0;
  function furnish(o: One, f: number, show: boolean, now: number) {
    const m = o.furn.get(f); if (!show) { if (m) { m.users--; m.used = now; o.furn.delete(f); } return; } if (m) return; const k = key(o.p, f); if (bare.has(k)) return; let e = slots.find(s => s.key === k) ?? null;
    if (!e) { if (budget <= 0) return; budget--; furniture(F, o.p, f); const g = F.done(); if (!g) { bare.add(k); return; } e = store(k, g, now); g.dispose(); if (!e) { short++; return; } } e.users++; o.furn.set(f, e);
  }
  // ---- doors: in full, with their panels painted on, and plain. The fourth colour channel says how much a leaf shines at night
  const count = Math.max(1, all.reduce((v, o) => v + o.doors.length, 0)), kinds = LEAVES.flatMap((s, i) => [2, 1, 0].map(k => { leaf(F, s, k); const g = F.done()!, sz = sortFaces(g); return { g, i, sz }; })), [lv, li] = size(kinds.map(k => k.g));
  const leaves = new Facing(count, count, lv, li, LEAF, b => { for (const o of all) if (o.level < 2 && !o.hid && o.doors.length && seen(b, o)) { const k = WHOLE.on || o.d / wide < LEAF1 ? 0 : o.d / wide < LEAF2 ? 1 : 2; for (const d of o.doors) { const m = hung[d.style * 3 + k]; b.range(d.inst, m.at, m.n); } } }), hung = kinds.map(k => ({ at: leaves.add(k.g).at, n: k.g.index!.count })); leaves.mesh.receiveShadow = true; leaves.mesh.name = 'leaves'; root.add(leaves.mesh); for (const k of kinds) k.g.dispose();
  const hang = (d: Leaf) => { const w = world.doors[d.id]; M.compose(V.set(w.x, w.y + 0.004, w.z), Q.setFromAxisAngle(UP, w.yaw + w.swing * d.x * Math.PI / 2), S.set(1, (w.h - 0.008) / LEAF_H, (w.w - 0.008) / LEAF_W)); leaves.mesh.setMatrixAt(d.inst, M); }, white = new THREE.Color(1, 1, 1);
  for (const o of all) for (const d of o.doors) { d.inst = leaves.place(M.identity()); leaves.mesh.setColorAt(d.inst, d.style < 2 ? d.col : white); leaves.mesh._colorsTexture.image.data[d.inst * 4 + 3] = d.lit; hang(d); }
  function hangDoors(dt: number) { for (const o of all) for (const d of o.doors) { const to = world.doors[d.id].open ? 1 : 0; if (d.x === to && d.v === 0) continue; if (o.level > 1) { d.x = to; d.v = 0; } else { springTo(d, to, 13, dt, to ? 0.86 : 1); if (Math.abs(d.x - to) < 0.0008 && Math.abs(d.v) < 0.01) { d.x = to; d.v = 0; } } hang(d); } }
  function lamps(x: number, y: number, z: number) {
    lampX = x; lampY = y; lampZ = z; const list: number[][] = []; for (const o of all) { const { plot } = o.b, D = Math.hypot(plot.x - x, plot.z - z) - o.R; if (D > LAMPS) continue; const c = Math.cos(plot.yaw), s = Math.sin(plot.yaw);
      for (const i of o.p.items) { const outside = i.k === 'walllamp'; if (i.k !== 'pendant' && i.k !== 'tube' && !outside) continue; if (Math.abs(plot.y + i.y - y - 1) > 4.5) continue; if (!outside && !o.p.rooms.some(m => m.lit && i.x > m.r[0] && i.x < m.r[2] && i.z > m.r[1] && i.z < m.r[3] && i.y > m.y && i.y < m.y + m.h)) continue; list.push([plot.x + i.x * c + i.z * s, plot.y + i.y + 0.05, plot.z - i.x * s + i.z * c, 6.5, ...(outside ? [0.85, 0.6, 0.34, 0.7] : [0.4, 0.28, 0.16, 0.26])]); } }
    list.sort((a, b) => Math.hypot(a[0] - x, (a[1] - y) * 2, a[2] - z) - Math.hypot(b[0] - x, (b[1] - y) * 2, b[2] - z)); stage.glow.set('rooms', list.slice(0, 24));
  }
  /** do houses in front hide everything between two heights? The left and the right half may stand behind different ones */
  const covered = (o: One, e: THREE.Vector3, y0: number, y1: number) => { const B = o.box, m = (B[0] + B[3]) / 2; for (let h = 0; h < 2; h++) { let hit = false; for (const a of all) if (a.body && a !== o && a.d < o.d && a.d < 90 && behind(a, o, e, h ? m : B[0] - 0.15, h ? B[3] + 0.15 : m, y0, y1)) { hit = true; break; } if (!hit) return false; } return true; };
  let first = true;
  if (typeof __DEV__ !== 'undefined' && __DEV__) (globalThis as any).brBuildings.stats = () => ({ outsides: walls.pieces, rooms: rooms.pieces, furniture: stocks.reduce((v, k) => v + k.pieces, 0), leaves: leaves.pieces, short, full: Math.round(slots.reduce((v, q) => v + (q.users ? q.verts : 0), 0) / ROOMY / PAGES * 100) + '%', bodies: all.filter(o => o.body).length, hid: all.filter(o => o.hid).length, near: all.filter(o => o.level < 2).length, floors: all.reduce((v, o) => v + o.furn.size, 0) });
  return {
    reset() { for (const o of all) for (const d of o.doors) { d.x = world.doors[d.id].open ? 1 : 0; d.v = 0; hang(d); } },
    update(f: Frame) {
      night.value = stage.night; const c = stage.camera.position, step = first ? 1 : 4; budget = 1; turn = (turn + 1) % step; px = SMALL * pixel(stage.camera, stage.renderer.domElement.height);
      // a scope, or any narrow view, brings things nearer
      const z = WHOLE.on ? 1e3 : Math.max(1, f.zoom, 0.7 / Math.tan(stage.camera.fov * Math.PI / 360));
      for (let i = 0; i < all.length; i++) { const o = all[i], { plot } = o.b, D = Math.max(0, Math.hypot(plot.x - c.x, plot.z - c.z) - o.R), up = c.y - plot.y - o.mid; wide = z; o.d = Math.hypot(D, Math.max(0, Math.abs(up) - o.mid)); if (i % step !== turn) continue; const d = o.d / z, lv = d < FINE + (o.level < 1 ? HOLD : 0) ? 0 : d < NEAR + (o.level < 2 ? HOLD : 0) ? 1 : 2;
        o.bare = d > ROOMS + (o.bare ? 0 : 4); if (lv !== o.level) { if ((lv < 2) !== (o.level < 2)) casts.setVisibleAt(o.cast, lv < 2); o.level = lv; }
        const inside = D < 0.5, top = o.p.ys.length; for (let n = 0; n < top; n++) { const y = plot.y + o.p.ys[n] + 1.2 - c.y, show = (WHOLE.on ? o.d : d) < FURN + (o.furn.has(n) ? HOLD : 0) && (inside ? Math.abs(y) < 5.2 : y < 0 ? -y < 4 + D * 0.7 : y < 1.6 + D * 0.42); furnish(o, n, show, f.t); } }
      // a house that stands wholly behind another needs no rooms: what little may show through two windows in line is its closed far version
      for (const o of all) { o.hid = false; if (o.level > 1 || WHOLE.on || o.d < 1) continue; const B = o.box; o.hid = covered(o, c, Math.max(B[1], -0.3), B[4] + 0.15); }
      first = false; hangDoors(f.dt);
      if (stage.night > 0.02) { if (Math.hypot(c.x - lampX, (c.y - lampY) * 3, c.z - lampZ) > 7) lamps(c.x, c.y, c.z); } else if (lampX < 1e8) { stage.glow.set('rooms', null); lampX = 1e9; }
    },
  };
}
/** One finished building by itself, front towards -z, with its doors shut. topFloor: everything above that floor is cut away. For the asset viewer; its geometry is the caller's to dispose of. */
export function buildingModel(type: BuildingType, seed: number, topFloor?: number): THREE.Object3D {
  return modelOf(planOf({ type, x: 0, y: 0, z: 0, yaw: 0, place: 0, seed }), seed, topFloor);
}
export function modelOf(plan: Plan, seed: number, topFloor?: number): THREE.Object3D {
  let p = plan; const L = lookOf(p, seed), g = new THREE.Group(), E = new Geo(), I = new Geo(), F = new Geo(), add = (b: THREE.BufferGeometry | null, m: THREE.Material, cast: boolean, name: string) => { if (!b) return; const q = new THREE.Mesh(b, m); q.castShadow = cast; q.receiveShadow = true; q.name = name; g.add(q); };
  if (topFloor !== undefined && topFloor < p.ys.length - 1) p = sliced(p, topFloor); shell(E, I, p, L); for (let f = 0; f < p.ys.length + 1; f++) furniture(F, p, f); add(E.done(), OUTSIDE, true, 'outside'); add(I.done(), INSIDE, false, 'rooms'); add(F.done(), INSIDE, false, 'furniture');
  for (const d of p.doors) { const s = leafStyle(p, d.style), G = new Geo(); leaf(G, LEAVES[s]); const b = G.done()!; if (s < 2) { const c = b.getAttribute('color'), k = rgb(L.door); for (let i = 0; i < c.count; i++) c.setXYZ(i, c.getX(i) * k[0], c.getY(i) * k[1], c.getZ(i) * k[2]); } b.scale(1, (d.h - 0.008) / LEAF_H, (d.w - 0.008) / LEAF_W); b.rotateY(d.yaw); b.translate(d.x, d.y + 0.004, d.z); add(b, OUTSIDE, false, 'door'); }
  return g;
}
declare const __DEV__: boolean;
if (typeof __DEV__ !== 'undefined' && __DEV__) (globalThis as any).brBuildings = { modelOf, buildingModel, getPlan, planOf, TYPES };
