// Smoke grenades: clouds that hide exactly what the rules hide, from outside and inside. Also the grenades themselves while they fly.
import * as THREE from 'three';
import type { Frame, Stage } from '../../shared/view.ts';
import type { MatchState } from '../../shared/types.ts';
import { SMOKE } from '../../sim/balance.ts';
import { toon } from '../look/style.js';
import { PAINT } from '../look/materials.ts';
import { itemGeo } from '../models/loot.ts';
import { lin } from './data.ts';
import { between, CLOUDS, DRAG, Instances, type Puffs, RIM, RISE, rnd } from './pools.ts';

/** metres of full smoke at which each layer lies, from the deepest to the nearest. The rules hide from 2.55 m on (0.85 of 3 m), so that is where the last one becomes solid */
const DEEP = [2.62, 2.1, 1.7, 1.3], /** finer steps for the cloud you stand in, so that no edges show on the ground at your feet */ WITHIN = [2.62, 2.2, 1.85, 1.5, 1.2], LAYERS = 5, PALE = lin('#dedad0');
/** share of the radius that the dents between the lumps go in: enough for the outline of a cloud, little enough to hide what the rules hide */
const DENT = 0.07;
/** One closed ball of rounded lumps of different sizes with flat facets, radius 1. Every facet is lit like the lump it belongs to; `crease` is 1 deep between two lumps. */
function cauliflower(): THREE.BufferGeometry {
  const LUMPS = 24, c: number[] = []; for (let i = 0; i < LUMPS; i++) { const y = 1 - 2 * (i + 0.5) / LUMPS, r = Math.sqrt(1 - y * y), a = i * 2.39996 + 0.5 * Math.sin(i * 5.1); c.push(Math.cos(a) * r, y, Math.sin(a) * r, 0.4 + 0.2 * ((i * 7) % 5) / 4); }
  let of = 0; const low = (x: number, y: number, z: number) => { let m = 9; for (let i = 0; i < LUMPS; i++) { const o = i * 4, l = Math.hypot(c[o], c[o + 1], c[o + 2]), d = Math.acos(Math.min(1, (x * c[o] + y * c[o + 1] + z * c[o + 2]) / l)) / c[o + 3]; if (d < m) { m = d; of = o; } } return Math.min(1, m * m); };
  // corners are pushed about a little, the same for all facets that share one, so that no regular net shows
  const g = new THREE.IcosahedronGeometry(1, 8), p = g.attributes.position, n = new Float32Array(p.count * 3), k = new Float32Array(p.count), A = new THREE.Vector3(), N = new THREE.Vector3(), jig = (v: number, q: number) => { const t = Math.sin(v * 12.9898 + q) * 43758.5453; return (t - Math.floor(t) - 0.5) * 0.1; }; g.deleteAttribute('uv');
  for (let i = 0; i < p.count; i += 3) {
    let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { A.fromBufferAttribute(p, i + j); const h = Math.round(A.x * 400) * 1.7 + Math.round(A.y * 400) * 3.1 + Math.round(A.z * 400) * 5.3; A.x += jig(h, 1); A.y += jig(h, 2); A.z += jig(h, 3); A.normalize(); x += A.x; y += A.y; z += A.z; A.multiplyScalar(1 - DENT * low(A.x, A.y, A.z)); p.setXYZ(i + j, A.x, A.y, A.z); }
    A.set(x, y, z).normalize(); const q = low(A.x, A.y, A.z), o = of, w = c[o + 3]; N.set((A.x - c[o]) / w, (A.y - c[o + 1]) / w, (A.z - c[o + 2]) / w).addScaledVector(A, 0.75).normalize(); for (let j = 0; j < 3; j++) { N.toArray(n, (i + j) * 3); k[i + j] = q; }
  } g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('crease', new THREE.BufferAttribute(k, 1)); return g;
}
const BALLS = `uniform vec4 uBall[${CLOUDS}]; uniform float uThick[${CLOUDS}]; uniform int uBalls;
  /* where the line of sight u goes into and out of a ball */ vec2 span(vec4 b, vec3 u) { float B = -dot(b.xyz, u), D = B * B - dot(b.xyz, b.xyz) + b.w * b.w, w = sqrt(max(D, 0.)), a = max(0., -B - w); return vec2(a, max(a, w - B)); }\n`;
/** A cloud is painted in a few see-through layers, each a little deeper into the smoke along the line of sight. Whatever stands between two of them is covered by those in front of it: exactly as much as smokeBetween says, without any grid of dots. */
function cloudMaterial(): THREE.MeshToonMaterial {
  const m = toon({ transparent: true, depthWrite: true }) as THREE.MeshToonMaterial; m.userData = { ball: { value: new Float32Array(CLOUDS * 4) }, thick: { value: new Float32Array(CLOUDS) }, balls: { value: 0 } };
  // A place and turn, B: number of the ball, depth of this layer and of the one in front of it, 1 when the eye is inside, 2 when that cloud alone hides everything around; D size, below 0 to see it from its inside
  m.onBeforeCompile = s => {
    s.uniforms.uBall = m.userData.ball; s.uniforms.uThick = m.userData.thick; s.uniforms.uBalls = m.userData.balls;
    s.vertexShader = 'attribute vec4 iA, iB, iD; attribute float crease; flat varying vec4 vB; flat varying vec3 vC; varying float vAway; ' + BALLS + 'vec3 turnBy(vec3 v) { float c = cos(iA.w), s = sin(iA.w); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }\n' + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turnBy(normal);').replace('#include <begin_vertex>', 'vec3 transformed = turnBy(position * iD.xyz) + iA.xyz;').replace('#include <project_vertex>', `#include <project_vertex>
      { int n = int(iB.x + .5); float l = length(mvPosition.xyz), k = max(uThick[n], .02); vec3 u = mvPosition.xyz / l; vec2 q = span(uBall[n], u); vAway = l; vB = iB; vC = vec3(turnBy(normal).y, crease, 0.); mvPosition.xyz = u * (min(q.x + iB.y / k, q.y + .03) + .05 * clamp((l - q.x) / (2.4 * uBall[n].w), 0., 1.)); gl_Position = projectionMatrix * mvPosition; }`);
    s.fragmentShader = 'flat varying vec4 vB; flat varying vec3 vC; varying float vAway; ' + BALLS + `
      float cover(vec3 u) { int n = int(vB.x + .5); float k = max(uThick[n], .02); vec2 q = span(uBall[n], u); float b = min(q.x + vB.y / k, q.y), a = min(q.x + vB.z / k, q.y), va = 0., vb = 0.; if (b - a < 1e-4) return 0.;
        if (uBalls == 1) { va = (a - q.x) / 3. * uThick[n]; vb = (b - q.x) / 3. * uThick[n]; } else for (int i = 0; i < ${CLOUDS}; i++) { if (i >= uBalls) break; vec2 o = span(uBall[i], u); float t = uThick[i] / 3.; va += max(0., min(a, o.y) - o.x) * t; vb += max(0., min(b, o.y) - o.x) * t; } float oa = smoothstep(.3, .85, va), ob = smoothstep(.3, .85, vb), mine = (b - a) / 3. * uThick[n] / max(vb - va, 1e-5); if (oa > .995) return 1.; float left = (1. - ob) / (1. - oa); return uBalls == 1 ? 1. - left : 1. - pow(max(0., left), vB.w > 1.5 ? 1. : clamp(mine, 0., 1.)); }\n`
      + s.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 look = -normalize(vViewPosition); float calm = max(min(vB.w, 1.), 1. - smoothstep(1.5, 5., vAway)); vec4 diffuseColor = vec4(vec3(${PALE.map(v => v.toFixed(3)).join(',')}) * mix((.86 + .14 * vC.x) * (1. - .2 * vC.y), .93 + .05 * (vec4(look, 0.) * viewMatrix).y, calm), cover(look));`).replace('#include <color_fragment>', '')
        // lit as one round thing with the facets of its lumps on it, bright above and darker below. From inside it is an even haze
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec4 b = uBall[int(vB.x + .5)]; vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; normal = normalize(mix((look * vAway - b.xyz) / b.w * .3 + normal * .8 + up * .35, up, calm)); }');
  }; m.customProgramCacheKey = () => 'fx-cloud-layers'; return m;
}
export function createClouds(stage: Stage, puffs: Puffs): { update(f: Frame): void; reset(m: MatchState): void; burst(x: number, y: number, z: number): void } {
  const mat = cloudMaterial(), it = new Instances(cauliflower(), mat, CLOUDS * LAYERS), world = new Float32Array(CLOUDS * 4), v = new THREE.Vector3(), clouds = new Uint8Array(CLOUDS), away = new Float32Array(CLOUDS); it.mesh.renderOrder = 3.2; it.mesh.name = 'smoke clouds'; stage.scene.add(it.mesh);
  it.mesh.onBeforeRender = (_r, _s, cam) => { const b = mat.userData.ball.value as Float32Array, n = mat.userData.balls.value as number; for (let i = 0; i < n; i++) { v.set(world[i * 4], world[i * 4 + 1], world[i * 4 + 2]).applyMatrix4(cam.matrixWorldInverse); b[i * 4] = v.x; b[i * 4 + 1] = v.y; b[i * 4 + 2] = v.z; b[i * 4 + 3] = world[i * 4 + 3]; } };
  // grenades in the air and on the ground
  const shells = (['frag', 'smoke'] as const).map(id => { const g = itemGeo(id).clone(); g.computeBoundingBox(); const b = g.boundingBox!; g.translate(0, -(b.min.y + b.max.y) / 2, 0); const m = new THREE.InstancedMesh(g, PAINT, 12); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; stage.scene.add(m); return m; }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(); let owed = 0;
  return {
    reset() { it.n = 0; it.send(); for (const s of shells) { s.count = 0; s.visible = false; } },
    burst(x, y, z) { for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, v = between(2, 6), j = puffs.add(x, y + 0.1, z, Math.cos(a) * v, between(0.6, 3.5), Math.sin(a) * v, 0.15, between(0.7, 1.4), between(0.7, 1.3), 0.85, PALE); puffs.s[j + DRAG] = 3; puffs.s[j + RISE] = 0.4; puffs.s[j + RIM] = 0.8; } },
    update(f) {
      const l = f.match.smokes, d = it.d, count = Math.min(CLOUDS, l.length), first = l.length - count, thick = mat.userData.thick.value as Float32Array, e = f.eye; let n = 0; mat.userData.balls.value = count;
      for (let s = 0; s < count; s++) { const c = l[first + s]; world[s * 4] = c.x; world[s * 4 + 1] = c.y; world[s * 4 + 2] = c.z; world[s * 4 + 3] = c.r; thick[s] = Math.max(0, Math.min(1, c.t / 1.2, (c.life - c.t) / SMOKE.fade)); const q = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z); let j = s - 1; while (j >= 0 && away[clouds[j]] < q) { clouds[j + 1] = clouds[j]; j--; } clouds[j + 1] = s; away[s] = q; }
      // clouds from far to near, in each the deepest layer first
      let only = -1; for (let s = 0; s < count; s++) if ((l[first + s].r - away[s]) * thick[s] > 2.6) only = s;
      for (let h = 0; h < count; h++) {
        const s = clouds[h], c = l[first + s], fade = thick[s], inside = away[s] < c.r * (1 - DENT * 0.5), deep = inside ? WITHIN : DEEP; if (only >= 0 && s !== only) continue;
        for (let y = 0; y < deep.length; y++) { const j = n++ * 16; d[j] = c.x; d[j + 1] = c.y; d[j + 2] = c.z; d[j + 3] = s * 1.7 + f.t * 0.035; d[j + 4] = s; d[j + 5] = deep[y]; d[j + 6] = y < deep.length - 1 ? deep[y + 1] : 0; d[j + 7] = inside ? s === only ? 2 : 1 : 0; d[j + 12] = d[j + 13] = d[j + 14] = inside ? -c.r * 1.08 : c.r; }
        if ((owed += f.dt * 9) > 1 && c.t > 1) { owed = 0; const a = rnd() * 6.28, e = between(0.15, 1.35), q = c.r * 0.94, j = puffs.add(c.x + Math.cos(a) * Math.cos(e) * q, c.y + Math.sin(e) * q, c.z + Math.sin(a) * Math.cos(e) * q, Math.cos(a) * 0.3, 0.2, Math.sin(a) * 0.3, 0.7, 1.5, 2.2, 0.26 * fade, PALE); puffs.s[j + RISE] = 0.3; puffs.s[j + RIM] = 0.3; }
      } if (it.n || n) { it.n = n; it.send(); }
      const g = f.match.grenades; if (!g.length && !shells[0].visible && !shells[1].visible) return; shells[0].count = shells[1].count = 0; for (const o of g) { const m = shells[o.kind === 'frag' ? 0 : 1]; if (m.count >= 12) continue; const a = f.alpha, still = o.vel.x === 0 && o.vel.z === 0; P.set(o.prev.x + (o.pos.x - o.prev.x) * a, o.prev.y + (o.pos.y - o.prev.y) * a, o.prev.z + (o.pos.z - o.prev.z) * a); Q.setFromEuler(still ? E.set(1.57, o.id, 0) : E.set(o.fuse * 13 + o.id, o.id, o.fuse * 7)); m.setMatrixAt(m.count++, M.compose(P, Q, ONE)); } for (const m of shells) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
    },
  };
}
