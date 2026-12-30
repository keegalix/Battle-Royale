// For the scripts in dev/scripts only: lets a script put single models on show and check every one of them.
import * as THREE from 'three';
import * as W from './weapons.ts';
import { PAINT } from '../look/materials.ts';
import { SLOTS, coloursOf, kitOf, worn } from './units.ts';
import { canopyGeo, personGeo, type Detail } from './people.ts';
import { advance, newAround, newRig, poseOf } from './pose.ts';
import { Crowd, ROW, RigTexture, rigMaterials } from './rig.ts';
import { EVERY_ITEM, cargoChute, deathCrate, itemGeo, supplyCrate } from './loot.ts';
import { bodyGeo, wheelGeo, wholeVehicle } from './cars.ts';
import { PLANE, planeBody, planeDoor, planeRamp, propeller } from './plane.ts';
import { createAircraft } from '../aircraft.ts';
import { createItems } from '../items.ts';
import { createVehicles } from '../vehicles.ts';
import type { Pawn } from '../../shared/types.ts';
declare const __DEV__: boolean;
export const show = (o: Record<string, unknown>) => { if (__DEV__) Object.assign(((globalThis as any).brModels ??= {}), o); };
/** one person as an ordinary mesh, in the pose and kit the game would give them */
function still(skin: number, level: number, hi: Detail | true, state: Pawn['state'] = 'ground') {
  const p = { id: 0, skin, state, stance: 'stand', pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw: 0, pitch: 0, body: 0, grounded: true, ads: 0, kickPitch: 0, kickYaw: 0, lastShot: -99, diedAt: 0, held: -1, busy: { k: 'none' }, intent: { mx: 0, mz: 0, fire: false, sprint: false }, inv: { weapons: [null, null, null], vest: level ? { id: 'vest' + level } : null, helmet: level ? { id: 'helmet' + level } : null, pack: level ? 'pack' + level : null } } as unknown as Pawn;
  const r = newRig(0), kit = { a: 0, b: 0 }, g = personGeo(hi), P = g.getAttribute('position'), N = g.getAttribute('normal'), C = g.getAttribute('color'), Q = g.getAttribute('part'), pos: number[] = [], nor: number[] = [], col: number[] = [], pal = coloursOf(skin).map(h => new THREE.Color(h)); poseOf(r, p, newAround(), [1, 0, 0, 0, 1, 0, 0, 0, 1]); kitOf(p, kit);
  for (let i = 0; i < P.count; i++) { const k = Q.getZ(i), b = Q.getY(i) * 12, m = r.m; if (!worn(k, kit.a, kit.b)) continue; for (const [A, w, o] of [[P, 1, pos], [N, 0, nor]] as const) { const x = A.getX(i), y = A.getY(i), z = A.getZ(i); for (let q = 0; q < 12; q += 4) o.push(m[b + q] * x + m[b + q + 1] * y + m[b + q + 2] * z + w * m[b + q + 3]); } const s = pal[Q.getX(i)], one = Q.getX(i) ? s : { r: 1, g: 1, b: 1 }; col.push(C.getX(i) * one.r, C.getY(i) * one.g, C.getZ(i) * one.b); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return o;
}
void SLOTS;
/** people drawn as in the game, with the shader of rig.ts, in a chosen detail: [{ x, z, y, yaw, skin, gear, ...fields of a pawn }] */
function crowd(list: any[], d: Detail | true) {
  const t = new RigTexture(list.length), c = new Crowd(personGeo(d), list.length, rigMaterials(t), true), kit = { a: 0, b: 0 }; c.begin();
  list.forEach((f, i) => {
    const { x = 0, y = 0, z = 0, yaw = 0, skin = i, gear = 0, pack = gear, ...rest } = f, g = (n: string, l: number) => l ? { id: n + l } : null, C = Math.cos(yaw), N = Math.sin(yaw), R = [C, 0, N, 0, 1, 0, -N, 0, C];
    const p = { id: i, skin, state: 'ground', stance: 'stand', pos: { x: 0, y: 0, z: 0 }, prev: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, yaw, pitch: 0, body: yaw, grounded: true, ads: 0, kickPitch: 0, kickYaw: 0, lastShot: -99, lastHurt: -99, diedAt: 0, held: 0, vehicle: -1, busy: { k: 'none' }, move: { k: 'none', t: 0, total: 1, yaw: 0, rise: 0 }, intent: { mx: 0, mz: 0, yaw, pitch: 0, fire: false, sprint: false }, inv: { weapons: [{ id: 'falcon', mag: 1, attach: {}, mode: 'single' }, null, null], vest: g('vest', gear), helmet: g('helmet', gear), pack: pack ? 'pack' + pack : null }, ...rest } as unknown as Pawn;
    const r = newRig(i), w = newAround(); w.yaw = w.body = yaw; for (let q = 0; q < 40; q++) { w.t = w.now = q * 0.05; w.dt = 0.05; advance(r, p, 0, 0, 0.05, w); poseOf(r, p, w, R); } t.data.set(r.m, i * ROW * 4); t.colours(i, coloursOf(skin)); kitOf(p, kit); t.place(i, x, y, z, 1, kit.a, kit.b); c.put(i);
  }); t.tex.needsUpdate = true; c.end(); return c.mesh;
}
/** every model that can be checked for faults, by name */
export const EVERY: Record<string, () => THREE.BufferGeometry | THREE.Object3D> = {};
for (const id of W.ALL_WEAPONS) { EVERY['plain ' + id] = () => W.weaponPlain(id); EVERY['plain ' + id + ' ext'] = () => W.weaponPlain(id, true); EVERY['far gun ' + id + ' ext'] = () => W.weaponFar(id, true); }
for (const id of EVERY_ITEM) if (!(W.ALL_WEAPONS as readonly string[]).includes(id)) EVERY['item ' + id] = () => itemGeo(id); 
for (const id of EVERY_ITEM) { EVERY['far item ' + id] = () => itemGeo(id, true); if ((W.ALL_WEAPONS as readonly string[]).includes(id)) EVERY['lying ' + id] = () => itemGeo(id); }
EVERY['death crate'] = deathCrate; EVERY['supply crate'] = supplyCrate; EVERY['cargo chute'] = cargoChute; EVERY.canopy = canopyGeo as () => THREE.BufferGeometry;
for (let u = 0; u < 12; u++) { for (const l of [0, 1, 2, 3]) EVERY[`person ${u} gear ${l}`] = () => still(u, l, true); for (const l of [0, 1, 2, 3]) EVERY[`mid person ${u} gear ${l}`] = () => still(u, l, 'mid'); EVERY[`far person ${u}`] = () => still(u, u % 4, 'far'); } for (const v of [12, 13, 16, 19, 21, 22, 28]) EVERY[`person ${v}`] = () => still(v, 0, true); EVERY['person jumping'] = () => still(0, 1, true, 'freefall');
for (const [n, o] of [['shut', 0], ['open', 1]] as const) EVERY['plane ' + n] = () => { const g = new THREE.Group(), r = new THREE.Mesh(planeRamp(), PAINT), d = new THREE.Mesh(planeDoor(), PAINT); r.position.set(...PLANE.ramp); d.position.set(...PLANE.door); r.rotation.x = o * PLANE.rampTurn; d.rotation.x = o * PLANE.doorTurn; g.add(new THREE.Mesh(planeBody(), PAINT), r, d); return g; };
for (const k of ['hatch', 'pickup', 'fourby', 'boat'] as const) { EVERY['vehicle ' + k] = () => wholeVehicle(k, PAINT, false); EVERY['far vehicle ' + k] = () => bodyGeo(k, false); if (k !== 'boat') EVERY['wheel ' + k] = () => wheelGeo(k); }
EVERY['plane prop'] = propeller; for (const id of W.ALL_WEAPONS) EVERY['optic ' + id] = () => W.weaponParts(id, true, true).body;
show({ CROWD: crowd, ...W, PAINT, EVERY, ITEM_IDS: EVERY_ITEM, LAYERS: { aircraft: createAircraft, vehicles: createVehicles, loot: createItems } });
