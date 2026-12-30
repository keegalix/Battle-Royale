// Many different models in one draw call. Each frame: begin(), put() whatever should be seen, end().
// Built on three's BatchedMesh, whose lists are filled in directly (three is pinned to 0.170), so nothing is looped over that is not drawn.
import * as THREE from 'three';
import { toon } from '../look/style.js';

const CHUNK = (THREE.ShaderChunk as any).color_vertex as string;
/** Toon paint that understands colour slots: slot 1 takes the colour of the instance, and `fresh` 0 turns everything to soot. */
export const TINT = toon({ vertexColors: true }) as THREE.MeshToonMaterial;
export const tintable = <T extends THREE.Material>(m: T): T => {
  m.onBeforeCompile = s => { s.vertexShader = 'attribute float slot;\n' + s.vertexShader.replace('#include <color_vertex>', CHUNK.replace('vColor.xyz *= batchingColor.xyz;', `
    { int bw = textureSize(batchingColorTexture, 0).x, bi = int(getIndirectIndex(gl_DrawID)); float fresh = texelFetch(batchingColorTexture, ivec2(bi % bw, bi / bw), 0).a; if (slot > .5) vColor.xyz *= batchingColor; vColor.xyz = mix(vec3(.028, .024, .022) + vColor.xyz * .05, vColor.xyz, fresh); }`)); };
  m.customProgramCacheKey = () => 'tint'; return m;
};
tintable(TINT);

const WHITE = [1, 1, 1] as const;
export class Batch {
  readonly mesh: THREE.BatchedMesh; readonly max: number; n = 0;
  private id = new Map<string, number>(); private start: number[] = []; private count: number[] = []; private b: any; private mat: Float32Array; private tint: Float32Array; private last = -1; private ind: ArrayLike<number> & { [i: number]: number };
  constructor(geos: [string, THREE.BufferGeometry][], max: number, material: THREE.Material = TINT) {
    let v = 0; for (const g of geos) v += g[1].getAttribute('position').count; const b = this.b = this.mesh = new THREE.BatchedMesh(max, v, 1, material) as any; this.max = max;
    for (const [name, g] of geos) { this.id.set(name, this.start.length); const i = b.addGeometry(g), r = b._geometryInfo[i]; this.start.push(r.start ?? r.vertexStart); this.count.push(r.count ?? r.vertexCount); }
    b.addInstance(0); b.setColorAt(0, new THREE.Color(1, 1, 1)); b.frustumCulled = false; b.perObjectFrustumCulled = false; b.sortObjects = false; b.onBeforeRender = () => {}; b.onBeforeShadow = () => {};
    this.mat = b._matricesTexture.image.data; this.tint = b._colorsTexture.image.data; const ind = this.ind = b._indirectTexture.image.data; for (let i = 0; i < max; i++) ind[i] = i; b._indirectTexture.needsUpdate = true; b._multiDrawCount = 0; b.visible = false;
  }
  key(name: string) { const i = this.id.get(name); if (i === undefined) throw new Error('no model called ' + name); return i; }
  has(name: string) { return this.id.has(name); }
  begin() { this.n = 0; }
  /** m: 16 numbers, column by column, as in THREE.Matrix4.elements. Returns false when full */
  put(key: number, m: ArrayLike<number>, c: ArrayLike<number> = WHITE, fresh = 1): boolean {
    const i = this.n; if (i >= this.max) return false; this.n++; const M = this.mat, o = i * 16; for (let k = 0; k < 16; k++) M[o + k] = m[k]; const T = this.tint, t = i * 4; T[t] = c[0]; T[t + 1] = c[1]; T[t + 2] = c[2]; T[t + 3] = fresh;
    this.b._multiDrawStarts[i] = this.start[key]; this.b._multiDrawCounts[i] = this.count[key]; return true;
  }
  /** instead of all that was put, draws some of it for this picture: pick(), show() for each, shown(). Places and colours stay as they were put */
  pick() { this.b._multiDrawCount = 0; }
  /** i: the how manieth that was put. key: which model it takes this time */
  show(i: number, key: number) { const b = this.b, k = b._multiDrawCount++; b._multiDrawStarts[k] = this.start[key]; b._multiDrawCounts[k] = this.count[key]; this.ind[k] = i; }
  shown() { const b = this.b; b.visible = b._multiDrawCount > 0; if (b.visible) b._indirectTexture.needsUpdate = true; }
  end() { const b = this.b, n = this.n; b._multiDrawCount = n; b.visible = n > 0; if (!n && !this.last) return; this.last = n; b._matricesTexture.needsUpdate = true; b._colorsTexture.needsUpdate = true; }
}
