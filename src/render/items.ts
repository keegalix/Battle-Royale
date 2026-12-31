// Loot lying about, the boxes people leave behind, and supply crates with parachute, beacon and coloured smoke.
import * as THREE from 'three';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { Crate, GroundItem, World } from '../shared/types.ts';
import { RARITY_COLOR, WEAPONS } from '../shared/items.ts';
import { RARITY } from '../sim/lootTables.ts';
import { Batch } from './models/batch.ts';
import { carried, newPlace, turned } from './models/frames.ts';
import type { Vec3 } from '../shared/math.ts';
import { pixelRing } from './models/ring.ts';
import { cargoChute, deathCrate, EVERY_ITEM, itemGeo, puff, supplyCrate } from './models/loot.ts';

const NEAR = 62, FAR = 72; // m: loot shrinks away between these two
const STOREY = 7, UPWARDS = 2.6; // m: what lies further above or below than this is behind floors, and counts as this many times further away
const FULL = 14, SLACK = 1.07, WIDE = Math.tan(35 * Math.PI / 180); // every detail within this many metres, times the zoom (1 at a field of view of 70 degrees); it is kept until a little further out, so that nothing flickers between two versions
const MAX = 1000, EACH = 0.2 /* s between two looks at what lies near */, BOXES = 160 /* m: boxes of the fallen are drawn this far */, ASIDE = 1.05 /* m: your own box is shown this far beside you */, PUFFS = 16, COLUMN = 15 /* s a puff of smoke lasts */;
/** what is remembered of a crate from the sky */
interface Drop { y: number; was: number; tick: number; landed: number; opened: number }

export function createItems(stage: Stage, world: World): Layer {
  const loot = new Batch(EVERY_ITEM.flatMap(id => [[id, itemGeo(id)], [id + ' far', itemGeo(id, true)]] as [string, THREE.BufferGeometry][]), MAX), big = new Batch([['death', deathCrate()], ['supply', supplyCrate()], ['chute', cargoChute()]], 40), smoke = new Batch([['puff', puff()]], PUFFS * 6);
  loot.mesh.receiveShadow = true; big.mesh.castShadow = big.mesh.receiveShadow = true; loot.mesh.name = 'loot'; big.mesh.name = 'crates'; smoke.mesh.name = 'crate smoke'; stage.scene.add(loot.mesh, big.mesh, smoke.mesh);
  const flat = (g: THREE.BufferGeometry, opacity: number) => { const m = new THREE.InstancedMesh(g, stage.unlit(new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 1), MAX); m.setColorAt(0, new THREE.Color()); m.frustumCulled = false; m.count = 0; m.renderOrder = 2; stage.scene.add(m); return m; };
  const ring = pixelRing(flat(new THREE.PlaneGeometry(2.04, 2.04).rotateX(-Math.PI / 2), 0.8), 0.86, 1), star = new THREE.BufferGeometry(); { const o: number[] = [], k = 0.13; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, b = a + Math.PI / 4, c = a - Math.PI / 4; o.push(0, 0, 0, Math.sin(c) * k, Math.cos(c) * k, 0, Math.sin(a), Math.cos(a), 0, 0, 0, 0, Math.sin(a), Math.cos(a), 0, Math.sin(b) * k, Math.cos(b) * k, 0); } star.setAttribute('position', new THREE.Float32BufferAttribute(o, 3)); }
  const glint = flat(star, 0.95); (glint.material as THREE.Material).side = THREE.DoubleSide;
  glint.name = 'loot glints'; ring.name = 'loot rings'; const key = new Map(EVERY_ITEM.map(id => [id, loot.key(id)])), wideOf = new Float32Array(MAX), kind = new Uint16Array(MAX), full = new Uint8Array(4096) /* by number: drawn in full last time */, frustum = new THREE.Frustum(), view = new THREE.Matrix4(), ball = new THREE.Sphere(), tone = new Map(EVERY_ITEM.map(id => [id, new THREE.Color(RARITY_COLOR[RARITY[id]])])), pale = new Map([...tone].map(([id, c]) => [id, c.clone().lerp(new THREE.Color('#ffffff'), 0.55)])), wide = new Map(EVERY_ITEM.map(id => [id, (WEAPONS as readonly string[]).includes(id) ? 0.5 : id.startsWith('pack') || id.startsWith('vest') ? 0.42 : 0.27]));
  const here: GroundItem[] = [], p = newPlace(), m = new Float32Array(16), drops = new Map<number, Drop>(), DEATH = big.key('death'), SUPPLY = big.key('supply'), CHUTE = big.key('chute'), PUFF = smoke.key('puff'), BOX = [0.35, 0.4, 0.27], tint = [1, 1, 1]; let wait = 0, size = 0;
  const sized = (s: number, sy = s) => { for (let i = 0; i < 3; i++) { m[i] *= s; m[4 + i] *= sy; m[8 + i] *= s; } };
  function lay(f: Frame) { // everything lying near, put down again a few times a second
    const e = f.eye; f.match.itemsNear(e.x, e.z, FAR, here); loot.begin(); const R = ring.instanceMatrix.array as Float32Array, C = ring.instanceColor!.array as Float32Array; let n = 0;
    for (let i = 0; i < here.length && n < MAX; i++) { const g = here[i], id = g.item.id, k = key.get(id); if (k === undefined) continue; const h = Math.abs(g.y - e.y), d = Math.hypot(g.x - e.x, h > STOREY ? STOREY + (h - STOREY) * UPWARDS : h, g.z - e.z), s = Math.min(1, (FAR - d) / (FAR - NEAR)); if (s <= 0.02) continue;
      turned(p, 0, g.yaw, 0); p.x = g.x; p.y = g.y; p.z = g.z; carried(p, 0, 0.012, 0, m); sized(s * 1.12); loot.put(k, m); kind[n] = k; const o = n * 16, w = wide.get(id)! * s; wideOf[n] = w * 1.7; R.fill(0, o, o + 16); R[o] = R[o + 5] = R[o + 10] = w; R[o + 12] = g.x; R[o + 13] = g.y + 0.02; R[o + 14] = g.z; R[o + 15] = 1; tone.get(id)!.toArray(C, n * 3); here[n++] = g; }
    here.length = n; loot.end(); ring.count = n; ring.instanceMatrix.needsUpdate = ring.instanceColor!.needsUpdate = true; ring.visible = n > 0;
  }
  /** what of it is in the picture right now, and in which version. Every picture, so that nothing is missing after a quick turn, and a scope brings the detail back at once */
  function look(f: Frame) {
    const cam = stage.camera, e = f.eye, zoom = Math.tan(cam.fov * Math.PI / 360) / WIDE; frustum.setFromProjectionMatrix(view.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); loot.pick();
    for (let i = 0; i < here.length; i++) { const g = here[i]; ball.center.set(g.x, g.y + 0.3, g.z); ball.radius = wideOf[i] + 0.35; if (!frustum.intersectsSphere(ball)) continue; const dx = g.x - e.x, dy = g.y - e.y, dz = g.z - e.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * zoom, q = g.id & 4095, near = d < FULL * (full[q] ? SLACK : 1); full[q] = near ? 1 : 0; loot.show(i, near ? kind[i] : kind[i] + 1); }
    loot.shown();
  }
  function sparkle(f: Frame) { // a small star that opens and closes above each thing, and a halo at night
    const c = f.stage.camera.matrixWorld.elements, G = glint.instanceMatrix.array as Float32Array, C = glint.instanceColor!.array as Float32Array, e = f.eye, glow = stage.glow; let n = 0;
    for (let i = 0; i < here.length; i++) { const g = here[i], w = (f.t * 0.42 + (g.id * 0.618) % 1) % 1, dx = g.x - e.x, dz = g.z - e.z, d = dx * dx + dz * dz; if (glow.on && d < 1600) { const q = tone.get(g.item.id)!; glow.add(g.x, g.y + (wide.get(g.item.id) === 0.42 ? 0.62 : 0.12), g.z, q.r * 0.5, q.g * 0.5, q.b * 0.5, 0.42); } if (w > 0.2 || d < 4) continue;
      const s = Math.sin(w / 0.2 * Math.PI) * (0.07 + Math.min(0.2, Math.sqrt(d) * 0.004)), o = n * 16, u = 0.7 + w * 3, a = Math.cos(u) * s, b = Math.sin(u) * s; for (let k = 0; k < 3; k++) { G[o + k] = c[k] * a + c[4 + k] * b; G[o + 4 + k] = c[4 + k] * a - c[k] * b; G[o + 8 + k] = c[8 + k] * s; } G[o + 3] = G[o + 7] = G[o + 11] = 0; G[o + 12] = g.x; G[o + 13] = g.y + 0.22; G[o + 14] = g.z; G[o + 15] = 1; pale.get(g.item.id)!.toArray(C, n * 3); n++; }
    glint.count = n; glint.visible = n > 0; if (n) glint.instanceMatrix.needsUpdate = glint.instanceColor!.needsUpdate = true;
  }
  /** The box of the player lies on top of them. While the camera rests on them it is shown beside them instead, where there is room; it still is where it was for everybody who takes from it */
  const beside = { id: -1, x: 0, y: 0, z: 0 }, o3 = { x: 0, y: 0, z: 0 }, d3 = { x: 0, y: 0, z: 0 };
  function aside(c: Crate, eye: Vec3) { // on the right of the picture and behind them, if it can be: the page is on the left
    const ex = c.x - eye.x, ez = c.z - eye.z, el = Math.hypot(ex, ez) || 1, first = (Math.cos(c.yaw) * (ex * 0.6 - ez) - Math.sin(c.yaw) * (ez * 0.6 + ex)) / el < 0 ? -1 : 1;
    beside.id = c.id; beside.x = c.x; beside.y = c.y; beside.z = c.z; if (world.waterLevel(c.x, c.z) > c.y - 0.3) return;
    for (let i = 0; i < 4; i++) { const a = c.yaw + (i > 1 ? 0.5 : 0), s = i % 2 ? -first : first, sx = Math.cos(a) * s, sz = -Math.sin(a) * s, x = c.x + sx * ASIDE, z = c.z + sz * ASIDE, y = world.floor(x, c.y, z, 0.4); o3.x = c.x; o3.z = c.z; o3.y = c.y + 0.35; d3.y = o3.y + (y - c.y) * 1.5 /* up or down with the ground */; d3.x = c.x + sx * (ASIDE + 0.5); d3.z = c.z + sz * (ASIDE + 0.5); if (Math.abs(y - c.y) > 0.45 || !world.clear(o3, d3)) continue; beside.x = x; beside.y = y; beside.z = z; return; }
  }
  function crates(f: Frame) {
    const M = f.match, now = M.time, e = f.eye, glow = stage.glow; big.begin(); smoke.begin();
    for (const c of M.crates.values()) { const dx = c.x - e.x, dz = c.z - e.z, d = Math.hypot(dx, dz);
      if (c.kind === 'death') { if (d > BOXES) continue; const s = Math.min(1, (now - c.bornAt) * 3, (BOXES - d) / 20); if (s <= 0.02) continue; turned(p, 0, c.yaw, 0); const own = f.me && f.me.state === 'dead' && c.bornAt === f.me.diedAt && c.name === f.me.name; if (own && beside.id !== c.id) aside(c, e); const q = own ? beside : c; p.x = q.x; p.y = q.y; p.z = q.z; carried(p, 0, 0, 0, m); sized(s); big.put(DEATH, m, BOX); if (glow.on && d < 60) glow.add(q.x, q.y + 0.5, q.z, 0.5, 0.42, 0.26, 0.5); continue; }
      let q = drops.get(c.id); if (!q) drops.set(c.id, q = { y: c.y, was: c.y, tick: M.tick, landed: c.falling ? NaN : now - 60, opened: -1 }); if (M.tick !== q.tick) { q.was = M.tick - q.tick > 4 ? c.y : q.y; q.y = c.y; q.tick = M.tick; } if (!c.falling && Number.isNaN(q.landed)) q.landed = now; if (!c.items.length && q.opened < 0) q.opened = now;
      const down = c.falling ? 0 : now - q.landed, sway = c.falling ? 1 : Math.max(0, 1 - down * 2), y = c.falling ? q.was + (q.y - q.was) * f.alpha : c.y; turned(p, Math.sin(now * 0.9 + c.id) * 0.07 * sway, c.yaw + (c.falling ? Math.sin(now * 0.23) * 0.4 : 0) * sway, Math.sin(now * 0.7) * 0.09 * sway); p.x = c.x; p.y = y; p.z = c.z; carried(p, 0, 0, 0, m); big.put(SUPPLY, m);
      if (c.falling || down < 2.2) { const k = c.falling ? 1 : Math.max(0.02, 1 - down / 2.2), breath = c.falling ? 1 + Math.sin(now * 2.1) * 0.02 : 1; carried(p, 0, 1.3 * (c.falling ? 1 : k), 0, m); sized(c.falling ? breath : 1 + (1 - k) * 0.5, k); if (k > 0.03) big.put(CHUTE, m); }
      if (now % 1 < 0.5) glow.add(c.x, y + 1.44, c.z, 2.2, 0.5, 0.35, 1.8); if (glow.on && d < 120 && !c.falling) glow.put(c.x, y + 1.8, c.z, 9, 0.8, 0.25, 0.14);
      const end = q.opened >= 0 ? now - q.opened : -1; if (d > 1800 || c.falling) continue; for (let i = 0; i < PUFFS; i++) { const u = (now / COLUMN + i / PUFFS) % 1, age = u * COLUMN; if (end >= 0 ? age < end : age > down) continue; // the smoke rises for as long as the crate is still full
        const s = (0.35 + 3.4 * Math.pow(u, 0.7)) * Math.min(1, (1 - u) * 4), l = u; turned(p, 0, i * 2.4 + u, 0); p.x = c.x + u * u * 11 + Math.sin(i * 2.1) * u * 1.2; p.y = y + 1.4 + u * 36; p.z = c.z + u * u * 5 + Math.cos(i * 1.7) * u * 1.2; carried(p, 0, 0, 0, m); sized(s); tint[0] = 0.74 + l * 0.12; tint[1] = 0.17 + l * 0.42; tint[2] = 0.07 + l * 0.4; const night = 1 - stage.night * 0.6; tint[0] *= night; tint[1] *= night; tint[2] *= night; smoke.put(PUFF, m, tint); } }
    big.end(); smoke.end();
  }
  return {
    reset() { drops.clear(); wait = 0; beside.id = -1; },
    update(f: Frame) { wait -= f.dt; if (wait <= 0 || size !== f.match.items.size) { wait = EACH; size = f.match.items.size; lay(f); } look(f); sparkle(f); crates(f); },
  };
}
