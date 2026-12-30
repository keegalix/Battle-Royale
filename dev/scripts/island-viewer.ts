// The page behind island-models.mjs: every outdoor model, checked for faults and laid out on sheets.
import * as THREE from 'three';
import { createStage } from '../../src/render/stage.ts';
import { propKinds, propModel } from '../../src/render/props.ts';
import { treeModel } from '../../src/render/foliage.ts';
import { toon } from '../../src/render/look/style.js';
import { holes, loose } from '../holes.ts';
const stage = createStage(document.getElementById('view') as HTMLCanvasElement), { scene, camera } = stage; stage.setQuality('high'); stage.auto = false; stage.sky.fog = 0;
const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 48).rotateX(-Math.PI / 2), toon({ color: '#b9b98a' })); floor.receiveShadow = true; scene.add(floor);
const kinds = [...propKinds(), 'tree-0', 'tree-1', 'tree-2', 'tree-3'], make = (k: string, v = 0, far = false) => k.startsWith('tree-') ? treeModel(+k.slice(5) as 0, far) : propModel(k, v, far); let shown: THREE.Object3D[] = [];
Object.assign(window, { br: { ready: true }, isle: { kinds,
  check(list: string[], v: number, far: boolean) { const out: Record<string, unknown> = {}; for (const k of list) { const m = make(k, v, far), tris = (m as THREE.Mesh).geometry.attributes.position.count / 3; let h = holes(stage.renderer, m); const first = h.worst;
      // edge-on thin parts leave stray pixels whose share shrinks with finer pictures; a real hole keeps its share
      if (h.worst > 0.05) h = holes(stage.renderer, m, 2048); out[k] = { ...h, first, loose: tris > 9000 ? [] : loose(m), tris }; } return out; },
  /** models side by side, each scaled to fill its square. yaw and pitch of the view in radians */
  sheet(list: string[], cols: number, yaw: number, pitch: number, hour = 15, v = 0, far = false) {
    for (const o of shown) scene.remove(o); shown = []; const rows = Math.ceil(list.length / cols), S = 10; floor.visible = pitch > 0; const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), into = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), d = S / Math.max(0.35, Math.abs(Math.sin(pitch))) * 0.95;
    list.forEach((k, i) => { const m = make(k, v, far), b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), s = S * 0.82 / Math.max(b.getSize(new THREE.Vector3()).length() * 0.8, 0.1), g = new THREE.Group(); m.position.sub(new THREE.Vector3(c.x, 0, c.z)); g.add(m); g.scale.setScalar(s); g.position.addScaledVector(right, (i % cols - (cols - 1) / 2) * S).addScaledVector(into, ((rows - 1) / 2 - Math.floor(i / cols)) * d); scene.add(g); shown.push(g); });
    const D = 400, up = Math.sin(pitch), fl = Math.cos(pitch); camera.position.set(Math.sin(yaw) * fl * D, up * D + 2, Math.cos(yaw) * fl * D); camera.fov = Math.atan(Math.max(rows * S * 1.02, cols * S * innerHeight / innerWidth * 1.02) / 2 / D) * 360 / Math.PI; camera.near = 50; camera.lookAt(0, 2, 0); stage.resize(); for (let i = 0; i < 3; i++) { stage.begin(hour); stage.finish(0.016, new THREE.Vector3(), 1); } return list.length;
  } } });
