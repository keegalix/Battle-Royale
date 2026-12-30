// Buildings on screen. Outsides and room shells of all buildings lie in two batches (one draw call each, with only what is near and in view in it); furniture is made floor by floor when someone comes near and thrown away later; door leaves are instanced.
import * as THREE from 'three';
import type { BuildingType } from '../shared/buildings.ts';
import type { Building, World } from '../shared/types.ts';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import { getPlan, planOf, TYPES } from '../world/buildings/index.ts';
import type { Plan } from '../world/buildings/plan.ts';
import { Geo, rgb } from './buildingsGeo.ts';
import { caster, far, furniture, leaf, LEAF_H, LEAF_W, LEAVES, leafStyle, litDoor, lookOf, shell, sliced, type Look } from './buildingsShell.ts';
import { toon } from './look/style.js';
import { springTo } from './motion/ease.ts';

/** Metres. FINE: all the detail. NEAR: real walls and rooms, but plain. Further away a hull with painted windows. FURN: furniture. HOLD: how much further before it changes back. */
const FINE = 36, NEAR = 100, FURN = 34, HOLD = 7, KEEP = 34, LAMPS = 26;
const night = { value: 0 };
const GLOW = `#include <emissivemap_fragment>
  { float sh = vColor.a; if (sh > .02) { vec3 warm = vec3(1., .7, .38); if (sh > .72) { diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.9, .72, .45), uNight * .7); totalEmissiveRadiance += warm * uNight * (sh - .3) * 1.15; } else totalEmissiveRadiance += diffuseColor.rgb * warm * sh * uNight * 1.1; } }`;
/** paint: colours on the vertices, and the fourth channel says what shines at night. Indoors the sun only comes in through openings, and there is less sky. */
function paint(indoors: boolean, leaves = false): THREE.MeshToonMaterial {
  const m = toon({ vertexColors: true }) as THREE.MeshToonMaterial; m.shadowSide = THREE.DoubleSide;
  m.onBeforeCompile = s => { s.uniforms.uNight = night; if (leaves) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit;').replace('#include <color_vertex>', '#include <color_vertex>\n  vColor.a = max(vColor.a, aLit);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', GLOW);
    if (indoors) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `{ float sun = 0.;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec3 sc = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w; if (all(greaterThan(sc, vec3(0.))) && all(lessThan(sc, vec3(1.)))) sun = .85;
      #endif
      reflectedLight.directDiffuse *= sun; vec3 wn = inverseTransformDirection(normal, viewMatrix); irradiance = mix(irradiance, vec3(dot(irradiance, vec3(.3, .5, .2))), .55) * vec3(1.06, 1., .9) * (1.52 - .16 * wn.y + .15 * wn.x + .09 * wn.z); }
      #include <lights_fragment_end>`); };
  m.customProgramCacheKey = () => leaves ? 'leaves' : indoors ? 'rooms' : 'walls'; return m;
}
const OUTSIDE = paint(false), INSIDE = paint(true), LEAF = paint(false, true);
interface One { b: Building; p: Plan; L: Look; ext: number; ins: number; geo: number[]; rooms: number[]; level: number; cast: number; R: number; mid: number; mat: THREE.Matrix4; furn: Map<number, THREE.Mesh>; doors: { id: number; style: number; /** how far open 0..1, and how fast it moves */ x: number; v: number; lit: number; col: THREE.Color }[] }

export function createBuildings(stage: Stage, world: World): Layer {
  const E = new Geo(), I = new Geo(), F = new Geo(), root = new THREE.Group(), all: One[] = [], outer: THREE.BufferGeometry[][] = [], inner = new Map<Plan, THREE.BufferGeometry[]>(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0); root.name = 'buildings'; stage.scene.add(root);
  const styles = new Map<string, number>(); void styles;
  for (const b of world.buildings) {
    const p = planOf(b.plot), L = lookOf(p, b.plot.seed), set: THREE.BufferGeometry[] = [], in2: THREE.BufferGeometry[] = []; for (const detail of [true, false]) { shell(E, I, p, L, detail); set.push(E.done()!); if (inner.has(p)) I.nv = I.ni = 0; else in2.push(I.done()!); } if (in2.length) { caster(F, p, L); in2.push(F.done()!); inner.set(p, in2); } far(F, p, L); set.push(F.done()!); outer.push(set);
    const mat = new THREE.Matrix4().compose(V.set(b.plot.x, b.plot.y, b.plot.z), Q.setFromAxisAngle(UP, b.plot.yaw), S.set(1, 1, 1));
    all.push({ b, p, L, ext: -1, ins: -1, geo: [], rooms: [], level: 2, cast: -1, R: Math.hypot(p.w, p.d) / 2, mid: p.height / 2, mat, furn: new Map(), doors: p.doors.map((d, i) => ({ id: b.doors[i].id, style: leafStyle(p, d.style), x: 0, v: 0, lit: litDoor(p, d), col: new THREE.Color(...rgb(L.door)) })) });
  }
  const size = (l: Iterable<THREE.BufferGeometry>) => { let v = 0, i = 0; for (const g of l) { v += g.getAttribute('position').count; i += g.index!.count; } return [v, i]; }, n = Math.max(1, all.length);
  const batch = (geos: THREE.BufferGeometry[], m: THREE.Material, cast: boolean) => { const [v, i] = size(geos), q = new THREE.BatchedMesh(n, Math.max(3, v), Math.max(3, i), m); q.frustumCulled = false; q.sortObjects = false; q.castShadow = cast; q.receiveShadow = true; root.add(q); return q; };
  const inn = [...inner.values()], walls = batch(outer.flat(), OUTSIDE, false), rooms = batch(inn.flatMap(l => l.slice(0, 2)), INSIDE, false), casts = batch(inn.map(l => l[2]), OUTSIDE, true), ids = new Map<Plan, number[]>(); for (const [p, l] of inner) ids.set(p, [rooms.addGeometry(l[0]), rooms.addGeometry(l[1]), casts.addGeometry(l[2])]);
  // the casters take part in the shadow map only: nothing of them is drawn in the picture itself
  casts.receiveShadow = false; const forShadow = casts.onBeforeRender; casts.onBeforeRender = function (this: any, r, s, c, g, m, q) { if (s) this._multiDrawCount = 0; else forShadow.call(this, r, s, c, g, m, q); } as typeof forShadow;
  all.forEach((o, i) => { o.geo = outer[i].map(g => walls.addGeometry(g)); o.ext = walls.addInstance(o.geo[2]); walls.setMatrixAt(o.ext, o.mat); o.rooms = ids.get(o.p)!; o.ins = rooms.addInstance(o.rooms[1]); rooms.setMatrixAt(o.ins, o.mat); rooms.setVisibleAt(o.ins, false); o.cast = casts.addInstance(o.rooms[2]); casts.setMatrixAt(o.cast, o.mat); casts.setVisibleAt(o.cast, false); }); outer.length = 0; inner.clear();

  // ---- furniture, shared by buildings with the same plan
  const made = new Map<string, { g: THREE.BufferGeometry | null; used: number }>(), key = (p: Plan, f: number) => `${p.type}${p.variant}${p.mirror ? 'm' : ''}/${f}`; let budget = 0, turn = 0, lampX = 1e9, lampZ = 0, lampY = 0;
  function furnish(o: One, f: number, show: boolean, now: number) {
    let m = o.furn.get(f); if (!show) { if (m) { root.remove(m); o.furn.delete(f); } return; } const k = key(o.p, f); let e = made.get(k); if (e) e.used = now; if (m) return;
    if (!e) { if (budget <= 0) return; budget--; furniture(F, o.p, f); made.set(k, e = { g: F.done(), used: now }); if (made.size > KEEP) for (const [q, v] of made) if (now - v.used > 8 && !all.some(a => [...a.furn.keys()].some(i => key(a.p, i) === q))) { v.g?.dispose(); made.delete(q); if (made.size <= KEEP) break; } }
    if (!e.g) return; m = new THREE.Mesh(e.g, INSIDE); m.matrixAutoUpdate = false; m.matrix.copy(o.mat); m.matrixWorldNeedsUpdate = true; m.receiveShadow = true; o.furn.set(f, m); root.add(m);
  }
  // ---- doors
  const leaves = LEAVES.map(s => { leaf(F, s); const g = F.done()!; g.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(700), 1)); const m = new THREE.InstancedMesh(g, LEAF, 700); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color(1, 1, 1)); root.add(m); return m; }); let doorsDirty = true;
  const white = new THREE.Color(1, 1, 1);
  function hangDoors(dt: number) {
    let moving = false; for (const o of all) if (o.level < 2) for (const d of o.doors) { const to = world.doors[d.id].open ? 1 : 0; if (d.x !== to || d.v !== 0) { springTo(d, to, 13, dt, to ? 0.86 : 1); if (Math.abs(d.x - to) < 0.0008 && Math.abs(d.v) < 0.01) { d.x = to; d.v = 0; } moving = true; } } if (!moving && !doorsDirty) return; doorsDirty = false; for (const l of leaves) l.count = 0;
    for (const o of all) if (o.level < 2) for (const d of o.doors) { const w = world.doors[d.id], l = leaves[d.style]; if (l.count >= 700) continue; l.setMatrixAt(l.count, M.compose(V.set(w.x, w.y + 0.004, w.z), Q.setFromAxisAngle(UP, w.yaw + w.swing * d.x * Math.PI / 2), S.set(1, (w.h - 0.008) / LEAF_H, (w.w - 0.008) / LEAF_W))); l.geometry.attributes.aLit.setX(l.count, d.lit); l.setColorAt(l.count++, d.style < 2 ? d.col : white); }
    for (const l of leaves) { l.visible = l.count > 0; l.instanceMatrix.needsUpdate = l.geometry.attributes.aLit.needsUpdate = true; if (l.instanceColor) l.instanceColor.needsUpdate = true; }
  }
  function lamps(x: number, y: number, z: number) {
    lampX = x; lampY = y; lampZ = z; const list: number[][] = []; for (const o of all) { const { plot } = o.b, D = Math.hypot(plot.x - x, plot.z - z) - o.R; if (D > LAMPS) continue; const c = Math.cos(plot.yaw), s = Math.sin(plot.yaw);
      for (const i of o.p.items) { const outside = i.k === 'walllamp'; if (i.k !== 'pendant' && i.k !== 'tube' && !outside) continue; if (Math.abs(plot.y + i.y - y - 1) > 4.5) continue; if (!outside && !o.p.rooms.some(m => m.lit && i.x > m.r[0] && i.x < m.r[2] && i.z > m.r[1] && i.z < m.r[3] && i.y > m.y && i.y < m.y + m.h)) continue; list.push([plot.x + i.x * c + i.z * s, plot.y + i.y + 0.05, plot.z - i.x * s + i.z * c, 6.5, ...(outside ? [0.85, 0.6, 0.34, 0.7] : [0.4, 0.28, 0.16, 0.26])]); } }
    list.sort((a, b) => Math.hypot(a[0] - x, (a[1] - y) * 2, a[2] - z) - Math.hypot(b[0] - x, (b[1] - y) * 2, b[2] - z)); stage.glow.set('rooms', list.slice(0, 24));
  }
  let first = true;
  return {
    reset() { for (const o of all) for (const d of o.doors) { d.x = world.doors[d.id].open ? 1 : 0; d.v = 0; } doorsDirty = true; },
    update(f: Frame) {
      night.value = stage.night; const c = stage.camera.position, z = Math.max(1, f.zoom), step = first ? 1 : 4; budget = 1; turn = (turn + 1) % step;
      for (let i = turn; i < all.length; i += step) { const o = all[i], { plot } = o.b, D = Math.max(0, Math.hypot(plot.x - c.x, plot.z - c.z) - o.R), up = c.y - plot.y - o.mid, d = Math.hypot(D, Math.max(0, Math.abs(up) - o.mid)) / z, lv = d < FINE + (o.level < 1 ? HOLD : 0) ? 0 : d < NEAR + (o.level < 2 ? HOLD : 0) ? 1 : 2;
        if (lv !== o.level) { if ((lv < 2) !== (o.level < 2)) { rooms.setVisibleAt(o.ins, lv < 2); casts.setVisibleAt(o.cast, lv < 2); doorsDirty = true; } o.level = lv; walls.setGeometryIdAt(o.ext, o.geo[lv]); if (lv < 2) rooms.setGeometryIdAt(o.ins, o.rooms[lv]); }
        const inside = D < 0.5, top = o.p.ys.length; for (let n = 0; n < top; n++) { const y = plot.y + o.p.ys[n] + 1.2 - c.y, show = d < FURN + (o.furn.has(n) ? HOLD : 0) && (inside ? Math.abs(y) < 5.2 : y < 0 ? -y < 4 + D * 0.7 : y < 1.6 + D * 0.42); furnish(o, n, show, f.t); } }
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
