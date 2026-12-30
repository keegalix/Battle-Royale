// STUB: a flat field. To be replaced.
import * as THREE from 'three';
import { toon } from './look/style.js';
import type { Layer, Stage } from '../shared/view.ts';
import type { World } from '../shared/types.ts';
export function createTerrain(stage: Stage, _world: World): Layer { const m = new THREE.Mesh(new THREE.PlaneGeometry(2048, 2048).rotateX(-Math.PI / 2), toon({ color: '#8f9f6d' })); m.position.y = 2; m.receiveShadow = true; stage.scene.add(m); return { update() {} }; }
