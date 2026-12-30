import { toon } from './style.js';
import type * as THREE from 'three';
/** The one material nearly everything uses: two-tone, colours painted on the vertices. Sharing it keeps shader programs few and lets geometry merge. */
export const PAINT = toon({ vertexColors: true }) as THREE.MeshToonMaterial;
