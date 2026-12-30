// Everything that stands about outdoors, the bridges, the quay and jetties, rails, wires and street lamps. Merged in squares of 32 m with a full and a plain version, sorted by the way the faces look (see facing.ts); what towers over the map is always there.
import * as THREE from 'three';
import { HALF, WORLD } from '../shared/constants.ts';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
import { islandData } from '../world/island.ts';
import { hash } from '../world/noise.ts';
import { PROP_KINDS, type PropName } from '../world/propkinds.ts';
import { sampler } from '../world/terrain.ts';
import { bridgeModel, deckModel, siteOf } from './bridges.ts';
import { cloth, forgetModels, newKit, propGeometry, sails, still, VARIANTS } from './propmodels.ts';
import { toon } from './look/style.js';
import { gustAt, WIND_GLSL, WIND, windOn } from './motion/wind.ts';
import { Facing, Heap, pixel, WHOLE, widths, type Shape } from './facing.ts';

/** Metres. NEAR: things in full, FAR: plain, then none. TOP: the same for what towers over the map. SMALL: parts thinner than this many pixels are left out. */
const SQ = 32, NEAR = 48, FAR = 400, TOP = 200, HOLD = 6, SMALL = 0.6,  NS = WORLD / SQ, NB = WORLD / 128;
/** Seen from anywhere. */
const TALL = new Set<PropName>(['towercrane', 'gantry', 'mast', 'lighthouse', 'windmill', 'ship', 'silo', 'radar', 'hopper', 'tank', 'arch', 'shipwreck', 'container2', 'billboard', 'flag', 'gun', 'statue']);
/** Runs of these follow the slope of the ground, upright. */
const RUN = new Set<PropName>(['fence', 'wall', 'hedge', 'picket', 'wire']);
/** These stay upright whatever the ground does: they have a foot that reaches into it. */
const UPRIGHT = new Set<PropName>(['pole', 'signals', 'sign', 'lamp', 'lantern', 'flag', 'statue', 'fountain', 'towercrane', 'gantry', 'mast', 'lighthouse', 'windmill', 'silo', 'arch', 'ruin', 'column', 'stone', 'lintel', 'signpost', 'railsign', 'crossing', 'ship', 'shipwreck', 'postbox', 'phonebox', 'hydrant', 'bin', 'billboard', 'well', 'gazebo', 'busstop', 'scaffold', 'radar', 'hopper', 'tank', 'guardhut', 'bunker', 'gun', 'lifeguard', 'beachhut', 'boxcar', 'flatcar', 'conveyor']);

export function createProps(stage: Stage, world: World): Layer {
  const { plan, decks, land } = islandData(), g = world.ground, near = Array.from({ length: NS * NS }, () => [new Heap(), new Heap()]), tall = Array.from({ length: NB * NB }, () => [new Heap(), new Heap()]);
  const at = (x: number, z: number) => near[Math.min(NS - 1, Math.max(0, Math.floor((z + HALF) / SQ))) * NS + Math.min(NS - 1, Math.max(0, Math.floor((x + HALF) / SQ)))], big = (x: number, z: number) => tall[Math.min(NB - 1, Math.max(0, Math.floor((z + HALF) / 128))) * NB + Math.min(NB - 1, Math.max(0, Math.floor((x + HALF) / 128)))];
  const M = new THREE.Matrix4(), T = new THREE.Matrix4(), up = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3();
  // what the wind moves is drawn by itself: flags stream out with it, the mill turns faster in a gust
  const flags: THREE.Mesh[] = [], mills: THREE.Mesh[] = [], drape = toon({ vertexColors: true, side: THREE.DoubleSide }) as THREE.MeshToonMaterial, drapeShade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); drapeShade.onBeforeCompile = drape.onBeforeCompile = s => { windOn(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + WIND_GLSL).replace('#include <begin_vertex>', 'vec3 transformed = position; { vec2 p = modelMatrix[3].xz; float g = gustAt(p), x = position.x; transformed.z += flap(p, x) + .05 * sin(x * 3. + position.y * 2. - wind.w * 6.) * x * g; transformed.y -= x * x * .16 * (1. - g); transformed.x -= x * .06 * g; }'); }; drape.customProgramCacheKey = () => 'flag'; drapeShade.customProgramCacheKey = () => 'flag-shadow';
  const wide = new WeakMap<THREE.BufferGeometry, Float32Array>(), put = (h: Heap, o: THREE.BufferGeometry, m: THREE.Matrix4 | null, scale = 1) => { let w = wide.get(o); if (!w) wide.set(o, w = widths(o)); h.add(o, m, w, scale); };
  still.on = true;
  world.props.forEach((p, i) => {
    const kind = p.kind as PropName; if (!(kind in PROP_KINDS)) return; const v = Math.floor(hash(i, Math.round(p.x)) * VARIANTS), c = Math.cos(p.yaw), s = Math.sin(p.yaw), [fx, fz] = PROP_KINDS[kind].foot; let y = p.y; const free = Math.abs(g(p.x, p.z) - p.y) < 0.6;
    if (RUN.has(kind) && free) { const a = g(p.x - c * 2, p.z + s * 2), b = g(p.x + c * 2, p.z - s * 2); y = (a + b) / 2; M.makeRotationY(p.yaw).setPosition(p.x, y - 0.03, p.z); T.identity(); T.elements[1] = (b - a) / 4; M.multiply(T); }
    else { q.setFromAxisAngle(Y, p.yaw); if (free && !UPRIGHT.has(kind)) { const a = g(p.x - c * fx, p.z + s * fx), b = g(p.x + c * fx, p.z - s * fx), d = g(p.x - s * fz, p.z - c * fz), e = g(p.x + s * fz, p.z + c * fz); up.set(-(b - a) / (2 * fx) * c - (e - d) / (2 * fz) * s, 1, (b - a) / (2 * fx) * s - (e - d) / (2 * fz) * c).normalize(); if (up.y < 0.93) up.copy(Y); q2.setFromUnitVectors(Y, up); q.premultiply(q2); y = Math.min(g(p.x, p.z), (a + b + d + e) / 4) - 0.025; } else if (free) y = Math.min(p.y, g(p.x, p.z)) - 0.02; M.compose(pos.set(p.x, y, p.z), q, size.setScalar(p.scale)); }
    if (kind === 'flag' || kind === 'windmill') { const k = newKit(), mill = kind === 'windmill'; if (mill) sails(k, 0, 0); else cloth(k, true); const m = new THREE.Mesh(k.done(0), mill ? toon({ vertexColors: true }) as THREE.Material : drape); if (mill) m.position.set(0, 10.2, -3.25).applyMatrix4(M); else m.position.setFromMatrixPosition(M); m.rotation.y = p.yaw; m.scale.setScalar(p.scale); m.castShadow = m.receiveShadow = true; if (!mill) m.customDepthMaterial = drapeShade; m.name = mill ? 'isle-mill' : 'isle-flag'; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere!.radius += 1; stage.scene.add(m); (mill ? mills : flags).push(m); }
    const to = TALL.has(kind) ? big(p.x, p.z) : at(p.x, p.z); put(to[0], propGeometry(kind, v), M, p.scale); put(to[1], propGeometry(kind, v, true), M, p.scale);
  });
  // wires from pole to pole, hanging a little
  const wire = (a: THREE.Vector3, b: THREE.Vector3, r: number) => { const k = newKit(), P = (t: number): [number, number, number] => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 0.9, a.z + (b.z - a.z) * t]; for (let i = 0; i < 4; i++) k.rod(P(i / 4), P((i + 1) / 4), r, '#4a4442', 3); const o = k.done(0); put(at((a.x + b.x) / 2, (a.z + b.z) / 2)[0], o, null); o.dispose(); };
  const poles = world.props.filter(p => p.kind === 'pole'); for (let i = 1; i < poles.length; i++) { const a = poles[i - 1], b = poles[i]; if (Math.hypot(a.x - b.x, a.z - b.z) > 48) continue; const e = (p: typeof a, u: number) => new THREE.Vector3(p.x + Math.cos(p.yaw) * u, p.y + 7.84, p.z - Math.sin(p.yaw) * u), flip = Math.cos(a.yaw - b.yaw) < 0 ? -1 : 1; for (const u of [-1, 0.95]) wire(e(a, u), e(b, u * flip), 0.022); }
  // bridges, and other things to walk on
  const level = sampler(land.lev); for (const b of plan.bridges) { const s = siteOf(b, g, level), o = bridgeModel(b.style, s.site); M.makeRotationY(s.yaw).setPosition(s.x, s.y, s.z); const t = big(s.x, s.z); put(t[0], o, M); put(t[1], o, M); o.dispose(); }
  for (const d of decks.slice(plan.bridges.length)) { const o = deckModel(d, g); if (!o) continue; M.makeRotationY(d.yaw).setPosition(d.x, 0, d.z); const t = d.hz > 60 ? big(d.x, d.z) : at(d.x, d.z); put(t[0], o, M); put(t[1], o, M); o.dispose(); }
  // rails, laid from point to point and over the bridge
  for (const r of plan.roads) if (r.kind === 'rail') { const b = r.bridge !== undefined ? plan.bridges[r.bridge] : null, h = (i: number) => (b && r.span && i >= r.span[0] && i <= r.span[1] ? b.a.y + 0.1 : g(...r.pts[i])) + 0.1; for (let i = 0; i < r.pts.length - 1; i++) { const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], L = Math.hypot(bx - ax, bz - az), k = newKit(), yaw = Math.atan2(bx - ax, bz - az), tilt = Math.atan2(h(i) - h(i + 1), L); for (const e of [-0.72, 0.72]) k.box(0.09, 0.2, L + 0.09, e, 0, 0, '#8b8a86', tilt); const o = k.done(0), t = at((ax + bx) / 2, (az + bz) / 2); M.makeRotationY(yaw).setPosition((ax + bx) / 2, (h(i) + h(i + 1)) / 2, (az + bz) / 2); put(t[0], o, M); put(t[1], o, M); o.dispose(); } }
  still.on = false; forgetModels();
  const mat = toon({ vertexColors: true }) as THREE.Material; let px = 0;
  interface Square { full: Model | null; plain: Model | null; /** 0 full, 1 plain, 2 not at all */ level: number; d: number } interface Model { at: number; s: Shape }
  const squares: Square[] = [], ready = [...near, ...tall].map(v => v.map(h => h.build())), verts = ready.flat().reduce((n, q) => n + (q ? q.g.attributes.position.count : 0), 0);
  const all = new Facing(1, 6000, verts, 0, mat, b => { for (const q of squares) { if (q.level > 1) continue; const m = q.level ? q.plain : q.full; if (!m || !b.sees(m.s.x, m.s.y, m.s.z, m.s.r)) continue; b.shape(0, m.at, m.s, b.eye.x, b.eye.y, b.eye.z, q.d * px, !b.view); } });
  for (const v of ready) { const [full, plain] = v.map(q => { if (!q) return null; const at = all.add(q.g).at; q.g.dispose(); return { at, s: q.s }; }); squares.push({ full, plain, level: 2, d: 0 }); } all.place(new THREE.Matrix4()); all.mesh.castShadow = all.mesh.receiveShadow = true; all.mesh.name = 'isle-props'; stage.scene.add(all.mesh);
  // the graphics card has its copy after the first picture; the one in memory can go
  for (const k in all.mesh.geometry.attributes) all.mesh.geometry.attributes[k].onUpload(function (this: any) { this.array = new this.array.constructor(0); });
  stage.glow.set('lamps', world.lamps.map(l => l.reach > 30 ? [l.x, l.y, l.z, l.reach, 1.5, 1.25, 0.8, 7] : [l.x, l.y, l.z, l.reach, 1.05, 0.78, 0.42, 1.5]));
  return { update(f) {
    { const w = WIND.value, yaw = Math.atan2(-w.y, w.x); for (const m of flags) { m.rotation.y = yaw + 0.16 * Math.sin(w.w * 0.6 + m.position.x); m.visible = m.position.distanceToSquared(f.eye) < 700 * 700; } for (const m of mills) { m.rotation.z -= Math.min(f.dt, 0.1) * (0.35 + 0.9 * gustAt(m.position.x, m.position.z)); } }
    const e = f.eye, zoom = WHOLE.on ? 1e3 : Math.max(1, f.zoom, 0.7 / Math.tan(stage.camera.fov * Math.PI / 360)), k = zoom * [0.65, 0.85, 1][stage.quality], low = Math.max(0, e.y - 40); px = SMALL * pixel(stage.camera, stage.renderer.domElement.height);
    squares.forEach((q, i) => { const big = i >= NS * NS, w = big ? 128 : SQ, m = big ? NB : NS, n = big ? i - NS * NS : i, x = (n % m) * w - HALF, z = Math.floor(n / m) * w - HALF, dx = Math.max(x - e.x, 0, e.x - x - w), dz = Math.max(z - e.z, 0, e.z - z - w), h = Math.sqrt(dx * dx + dz * dz), d = (big ? h : Math.sqrt(h * h + low * low)) / k, keep = q.level === 0 ? HOLD : 0; q.d = big ? h : Math.sqrt(h * h + low * low); q.level = d < (big ? TOP : NEAR) + keep ? 0 : big || d < FAR ? 1 : 2; });
  } };
}

/** One thing on its own, for the asset viewer and the checks. Also 'bridge-iron', 'bridge-stone', 'bridge-truss', 'bridge-concrete' and 'bridge-wood'. */
export function propModel(kind: string, v = 0, far = false): THREE.Object3D {
  let g: THREE.BufferGeometry; if (kind.startsWith('bridge-')) { const { plan, isle, land } = islandData(), b = plan.bridges.find(q => q.style === kind.slice(7)); if (!b) throw new Error(`no such bridge: ${kind}`); g = bridgeModel(b.style, siteOf(b, isle.ground, sampler(land.lev)).site); } else { if (!(kind in PROP_KINDS)) throw new Error(`no such thing: ${kind}`); g = propGeometry(kind as PropName, v, far).clone(); }
  const m = new THREE.Mesh(g, toon({ vertexColors: true }) as THREE.Material); m.castShadow = m.receiveShadow = true; return m;
}
export const propKinds = (): string[] => [...Object.keys(PROP_KINDS), ...['iron', 'stone', 'truss', 'concrete', 'wood'].map(s => 'bridge-' + s)];
