// Loose triangles collected per square of the map, and one draw call that shows only the squares in view.
import * as THREE from 'three';

const c = new THREE.Color();
/** Hex colour to linear light, for vertex colours. */
export const lin = (hex: string): [number, number, number] => { c.set(hex); return [c.r, c.g, c.b]; };
export type RGB = readonly number[];
export class Soup {
  p: number[] = []; c: number[] = [];
  /** One triangle with one colour. The fourth channel is free for the shader. */
  tri(ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number, col: RGB, a = 1) { this.p.push(ax, ay, az, bx, by, bz, cx, cy, cz); const r = Math.min(255, col[0] * 255), g = Math.min(255, col[1] * 255), b = Math.min(255, col[2] * 255), k = a * 255; this.c.push(r, g, b, k, r, g, b, k, r, g, b, k); }
  /** Adds a finished geometry, moved into place. */
  add(g: THREE.BufferGeometry, m: THREE.Matrix4 | null, tint: RGB | null = null, a = 1) { const P = g.attributes.position, C = g.attributes.color, ix = g.index, n = ix ? ix.count : P.count, v = new THREE.Vector3(); for (let i = 0; i < n; i++) { const k = ix ? ix.getX(i) : i; v.fromBufferAttribute(P as THREE.BufferAttribute, k); if (m) v.applyMatrix4(m); this.p.push(v.x, v.y, v.z); for (let q = 0; q < 3; q++) this.c.push(Math.min(255, C.array[k * C.itemSize + q] * (tint ? tint[q] : 1) * 255)); this.c.push(a * 255); } }
  get tris() { return this.p.length / 9; }
  geometry(up = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.p.length / 3, P = new Float32Array(this.p), N = new Int8Array(n * 4);
    for (let i = 0; i < n; i += 3) { const j = i * 3, ux = P[j + 3] - P[j], uy = P[j + 4] - P[j + 1], uz = P[j + 5] - P[j + 2], vx = P[j + 6] - P[j], vy = P[j + 7] - P[j + 1], vz = P[j + 8] - P[j + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1; if (up && y < 0) { x = -x; y = -y; z = -z; } for (let q = 0; q < 3; q++) { N[(i + q) * 4] = x / l * 127; N[(i + q) * 4 + 1] = y / l * 127; N[(i + q) * 4 + 2] = z / l * 127; } }
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); return g;
  }
}

/** Many separate pieces of world geometry drawn in one go. Each piece can have several versions; `show(i, version)` picks one, or -1 for none. */
export class Pieces {
  mesh: THREE.BatchedMesh; private ids: number[][] = []; private inst: number[] = []; private now: number[] = []; tris = 0;
  constructor(pieces: (THREE.BufferGeometry | null)[][], material: THREE.Material) {
    let verts = 0; for (const p of pieces) for (const g of p) if (g) verts += g.attributes.position.count; const some = pieces.flat().find(g => g && g.attributes.position.count);
    this.mesh = new THREE.BatchedMesh(Math.max(1, pieces.length), Math.max(3, verts), 0, material); this.mesh.sortObjects = false; this.mesh.frustumCulled = false; const eye = new THREE.Matrix4(); this.tris = verts / 3;
    if (some) for (const p of pieces) { const ids = p.map(g => g && g.attributes.position.count ? this.mesh.addGeometry(g) : -1); this.ids.push(ids); const first = ids.find(i => i >= 0); if (first === undefined) { this.inst.push(-1); this.now.push(-1); continue; } const i = this.mesh.addInstance(first); this.mesh.setMatrixAt(i, eye); this.inst.push(i); this.now.push(ids.indexOf(first)); }
    for (const p of pieces) for (const g of p) g?.dispose();
    // the graphics card has its copy after the first frame; the one in memory can go. Bounds are worked out first
    if (some) for (const ids of this.ids) for (const id of ids) if (id >= 0) this.mesh.getBoundingSphereAt(id, new THREE.Sphere());
    for (const k in this.mesh.geometry.attributes) (this.mesh.geometry.attributes[k] as THREE.BufferAttribute).onUpload(function (this: any) { this.array = new this.array.constructor(0); });
  }
  show(i: number, v: number) { if (this.now[i] === v || this.inst[i] < 0) return; const id = v < 0 ? -1 : this.ids[i][v]; if (id < 0) this.mesh.setVisibleAt(this.inst[i], false); else { this.mesh.setGeometryIdAt(this.inst[i], id); this.mesh.setVisibleAt(this.inst[i], true); } this.now[i] = v; }
}
