// STUB: boxes. To be replaced.
import * as THREE from 'three';
import { PAINT } from './look/materials.ts';
import { Kit } from './look/kit.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lerp } from '../shared/math.ts';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
export function createCharacters(stage: Stage, _world: World): Layer {
  const k: any = new Kit(); k.box(0.5, 0.8, 0.3, 0, 1.1, 0, '#cf5a2c').box(0.3, 0.3, 0.3, 0, 1.65, 0, '#e8c39a').box(0.42, 0.7, 0.26, 0, 0.35, 0, '#2f5658').box(0.1, 0.1, 0.7, 0.2, 1.3, -0.4, '#2e2b2b');
  const m = new THREE.InstancedMesh(mergeGeometries(k.l), PAINT, 64), q = new THREE.Object3D(); m.castShadow = true; m.frustumCulled = false; stage.scene.add(m);
  return { update(f) { m.count = f.match.pawns.length; f.match.pawns.forEach((p, i) => { q.position.set(lerp(p.prev.x, p.pos.x, f.alpha), lerp(p.prev.y, p.pos.y, f.alpha), lerp(p.prev.z, p.pos.z, f.alpha)); q.rotation.y = p.yaw; q.updateMatrix(); m.setMatrixAt(i, q.matrix); }); m.instanceMatrix.needsUpdate = true; } };
}
