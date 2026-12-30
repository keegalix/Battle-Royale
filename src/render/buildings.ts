// STUB: every collision box, drawn. To be replaced.
import * as THREE from 'three';
import { Kit } from './look/kit.js';
import { PAINT } from './look/materials.ts';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
export function createBuildings(stage: Stage, world: World): Layer { const k: any = new Kit(); for (const b of world.buildings) for (const q of b.boxes) k.box(q.hx * 2, q.hy * 2, q.hz * 2, q.x, q.y, q.z, '#f3e8d0', 0, q.yaw); if (k.l.length) { const m = new THREE.Mesh(mergeGeometries(k.l), PAINT); m.castShadow = m.receiveShadow = true; stage.scene.add(m); } return { update() {} }; }
