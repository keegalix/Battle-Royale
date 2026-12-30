// Smoke grenades: clouds that hide exactly what the rules hide, from outside and inside. Also the grenades themselves while they fly.
import * as THREE from 'three';
import type { Frame, Stage } from '../../shared/view.ts';
import type { MatchState } from '../../shared/types.ts';
import { SMOKE } from '../../sim/balance.ts';
import { toon } from '../look/style.js';
import { PAINT } from '../look/materials.ts';
import { itemGeo } from '../models/loot.ts';
import { lin } from './data.ts';
import { between, CLOUDS, DRAG, FADE, Instances, GREY, NIGHT, type Puffs, RIM, RISE, rnd, WOB } from './pools.ts';

/** metres of full smoke at which each layer lies, from the deepest to the nearest. Each covers up to the next one, the deepest all the rest: so what stands behind 2.3 m is hidden, as in the rules (0.85 of 3 m, half a step further) */
const DEEP = [2.3, 1.9, 1.5], /** from further off, where only someone walking into it could show the difference */ AFAR = [2.2, 1.6], /** finer steps for the cloud you stand in */ WITHIN = [2.35, 2, 1.65, 1.3], LAYERS = 4, PALE = lin('#dedad0');
/** The billows a cloud is made of, as shares of its radius: which way (degrees round, degrees up), size, and how far out its top reaches. No top goes beyond 1.065, half a metre outside the ball of the rules, and the creases between them stay shallow enough to hide what the rules hide. The last four are the skirt on the ground */
const BILLOWS = [
  [20, 80, 0.44, 1.05], [75, 46, 0.42, 1.06], [150, 40, 0.5, 1.03], [235, 47, 0.45, 1.065], [320, 42, 0.48, 1.035],
  [10, 6, 0.46, 1.05], [62, 10, 0.37, 1.04], [112, 4, 0.47, 1.06], [168, 8, 0.4, 1.03], [215, 5, 0.45, 1.06], [268, 12, 0.42, 1.04], [312, 3, 0.43, 1.055],
  [38, -6, 0.22, 1.065], [140, -7, 0.24, 1.06], [190, -5, 0.21, 1.065], [290, -6, 0.23, 1.065],
] as const, UPPER = 5, COUNT = BILLOWS.length, /** the ball that closes what is between them: size, and how far below the middle */ CORE = 0.925, SINK = 0.065, REACH = 1.065, RAD = Math.PI / 180;
/** a ball with flat facets whose corners are shared, so that the graphics card works each out once; a little over 1, because facets cut the round off */
function ball(): THREE.BufferGeometry {
  const p = new THREE.IcosahedronGeometry(1.008, 3).attributes.position, at: number[] = [], index: number[] = [], seen = new Map<string, number>(); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = Math.round(x * 500) + ',' + Math.round(y * 500) + ',' + Math.round(z * 500); let k = seen.get(key); if (k === undefined) { k = at.length / 3; seen.set(key, k); at.push(x, y, z); } index.push(k); }
  const g = new THREE.BufferGeometry(), a = new THREE.Float32BufferAttribute(at, 3); g.setAttribute('position', a); g.setAttribute('normal', a); g.setIndex(index); return g;
}
const BALLS = `uniform vec4 uBall[${CLOUDS}]; uniform float uThick[${CLOUDS}]; uniform int uBalls;
  /* where the line of sight u goes into and out of a ball */ vec2 span(vec4 b, vec3 u) { float B = -dot(b.xyz, u), D = B * B - dot(b.xyz, b.xyz) + b.w * b.w, w = sqrt(max(D, 0.)), a = max(0., -B - w); return vec2(a, max(a, w - B)); }\n`;
/** A cloud is painted in a few see-through layers, each a little deeper into the smoke along the line of sight. Whatever stands between two of them is covered by those in front of it: exactly as much as smokeBetween says, without any grid of dots. */
function cloudMaterial(): THREE.MeshToonMaterial {
  const m = toon({ transparent: true, depthWrite: true }) as THREE.MeshToonMaterial; m.userData = { ball: { value: new Float32Array(CLOUDS * 4) }, thick: { value: new Float32Array(CLOUDS) }, balls: { value: 0 }, floor: { value: new Float32Array(CLOUDS * 3) } };
  // A middle of one billow and its turn; B number of the ball, depth of this layer and of the one in front of it, 1 when the eye is inside, 2 when that cloud alone hides everything around; C how much the billows count (0 with the eye at the edge), depth of the layer behind; D its size, below 0 to see it from its inside
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uBall: m.userData.ball, uThick: m.userData.thick, uBalls: m.userData.balls, uFloor: m.userData.floor, uNight: NIGHT });
    const START = `/* where the smoke begins on this line of sight: at the skin of the billows */ float skin(vec2 q, float l, float w) { return max(0., q.x + w * (clamp(l - q.x, -1.2, 1.2) + .03 * (l - q.x))); }\n`;
    s.vertexShader = 'attribute vec4 iA, iB, iC, iD; flat varying vec4 vB; flat varying vec3 vC; varying vec3 vP;' + BALLS + START + `vec3 turnBy(vec3 v) { float c = cos(iA.w), s = sin(iA.w); return vec3(v.x * c + v.z * s, v.y, v.z * c - v.x * s); }\n`
      + s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turnBy(normal);').replace('#include <begin_vertex>', 'vec3 transformed = turnBy(position * iD.x) + iA.xyz;').replace('#include <project_vertex>', `#include <project_vertex>
      { int n = int(iB.x + .5); float l = length(mvPosition.xyz), k = max(uThick[n], .02); vec3 u = mvPosition.xyz / l; vec2 q = span(uBall[n], u); float a = skin(q, l, iC.x); vP = mvPosition.xyz; vB = iB; vC = iC.xyz; mvPosition.xyz = u * (min(a + iB.y / k, max(q.y, a) + .03)); gl_Position = projectionMatrix * mvPosition; }`);
    s.fragmentShader = 'flat varying vec4 vB; flat varying vec3 vC; varying vec3 vP; uniform vec3 uFloor[' + CLOUDS + ']; uniform float uNight;' + BALLS + START + `
      float cover(vec3 u) {
        int n = int(vB.x + .5); float k = max(uThick[n], .02); vec2 q = span(uBall[n], u); float from = skin(q, length(vP), vC.x), to = max(q.y, from), at = from + vB.y / k;
        // smoke in front of the ground: counted right up to it, so that no layer leaves an edge there
        vec3 w = (vec4(u, 0.) * viewMatrix).xyz, f = uFloor[n]; float g = (f.x * cameraPosition.x + f.y * cameraPosition.z + f.z - cameraPosition.y) / min(-1e-4, w.y - f.x * w.x - f.y * w.z);
        float a = min(vB.z == 0. ? from : at, to), b = vC.y == 0. ? to : max(a, min(g, min(from + vC.y / k, to)));
        // the last layer also closes the billows that stand out beyond the ball
        float more = vC.y == 0. ? max(0., .5 * uBall[n].w - (to - from)) * vC.x : 0., mine = b - a + more; if (mine < 1e-4) return 0.;
        float va = (a - from) * k / 3., vb = (b - from + more) * k / 3.; if (uBalls > 1) for (int i = 0; i < ${CLOUDS}; i++) { if (i >= uBalls) break; if (i == n) continue; vec2 o = span(uBall[i], u); float t = uThick[i] / 3.; va += max(0., min(a, o.y) - o.x) * t; vb += max(0., min(b, o.y) - o.x) * t; }
        float oa = smoothstep(.3, .85, va), ob = smoothstep(.3, .85, vb); if (oa > .995) return 1.; float left = (1. - ob) / (1. - oa); return uBalls == 1 ? 1. - left : 1. - pow(max(0., left), vB.w > 1.5 ? 1. : clamp(mine * k / 3. / max(vb - va, 1e-5), 0., 1.)); }\n`
      + s.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec3 look = normalize(vP), up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, face = normalize(cross(dFdx(vP), dFdy(vP))); vec4 ball = uBall[int(vB.x + .5)]; vec3 out1 = (vP - ball.xyz) / ball.w; float calm = max(min(vB.w, 1.), 1. - smoothstep(1.5, 5., length(vP)));
        // bright tops, darker undersides and creases, and darker towards the ground
        float tone = mix(.62, 1.13, smoothstep(-.4, .85, dot(face, up))) * mix(.68, 1., smoothstep(.86, 1.01, length(out1))) * mix(.84, 1., smoothstep(-.1, .55, dot(out1, up))); vec4 diffuseColor = vec4(vec3(${PALE.map(v => v.toFixed(3)).join(',')}) * mix(tone, .93 + .05 * dot(look, up), calm), cover(look));`).replace('#include <color_fragment>', '')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(face * .85 + out1 * .25 + up * .25, up, calm));')
        .replace('#include <opaque_fragment>', GREY);
  }; m.customProgramCacheKey = () => 'fx-cloud-layers'; return m;
}
export function createClouds(stage: Stage, puffs: Puffs): { update(f: Frame): void; reset(m: MatchState): void; burst(x: number, y: number, z: number): void } {
  const mat = cloudMaterial(), thick = mat.userData.thick.value as Float32Array, it = new Instances(ball(), mat, CLOUDS * LAYERS * (COUNT + 1)), w = new Float32Array(COUNT * 4), order = new Uint8Array(COUNT + 1).map((_, i) => i), dist = new Float32Array(COUNT + 1), place = new Float32Array((COUNT + 1) * 4), hidden = new Uint8Array(COUNT + 1), world = new Float32Array(CLOUDS * 4), v = new THREE.Vector3(), clouds = new Uint8Array(CLOUDS), away = new Float32Array(CLOUDS); it.mesh.renderOrder = 3.2; it.mesh.name = 'smoke clouds'; stage.scene.add(it.mesh);
  it.mesh.onBeforeRender = (_r, _s, cam) => { const b = mat.userData.ball.value as Float32Array, n = mat.userData.balls.value as number; for (let i = 0; i < n; i++) { v.set(world[i * 4], world[i * 4 + 1], world[i * 4 + 2]).applyMatrix4(cam.matrixWorldInverse); b[i * 4] = v.x; b[i * 4 + 1] = v.y; b[i * 4 + 2] = v.z; b[i * 4 + 3] = world[i * 4 + 3]; } };
  // grenades in the air and on the ground
  const shells = (['frag', 'smoke'] as const).map(id => { const g = itemGeo(id).clone(); g.computeBoundingBox(); const b = g.boundingBox!; g.translate(0, -(b.min.y + b.max.y) / 2, 0); const m = new THREE.InstancedMesh(g, PAINT, 12); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; stage.scene.add(m); return m; }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), E = new THREE.Euler(); let owed = 0;
  let turn = 0, n = 0;
  /** where the billows of cloud s are now, the nearest first: in each layer every spot is then painted about once */
  const arrange = (s: number, c: MatchState['smokes'][number], t: number, e: THREE.Vector3) => {
    turn = s * 1.7 + t * 0.035; const co = Math.cos(turn), si = Math.sin(turn);
    for (let i = 0; i <= COUNT; i++) { const o = i * 4, core = i === COUNT, x = core ? 0 : w[o], z = core ? 0 : w[o + 2], b = (core ? CORE : w[o + 3]) * c.r; place[o] = c.x + (x * co + z * si) * c.r; place[o + 1] = c.y + (core ? -SINK : w[o + 1]) * c.r; place[o + 2] = c.z + (z * co - x * si) * c.r; place[o + 3] = b; dist[i] = Math.hypot(place[o] - e.x, place[o + 1] - e.y, place[o + 2] - e.z) - b; order[i] = i; }
    // billows straight behind the middle cannot be seen
    const ex = (e.x - c.x) / away[s], ey = (e.y - c.y) / away[s], ez = (e.z - c.z) / away[s]; for (let i = 0; i < COUNT; i++) { const o = i * 4, x = place[o] - c.x, y = place[o + 1] - c.y, z = place[o + 2] - c.z, q = x * ex + y * ey + z * ez; hidden[i] = q < 0 && Math.sqrt(Math.max(0, x * x + y * y + z * z - q * q)) + place[o + 3] < c.r * 0.84 ? 1 : 0; }
    for (let i = 1; i <= COUNT; i++) { const v = order[i], q = dist[v]; let j = i - 1; while (j >= 0 && dist[order[j]] > q) { order[j + 1] = order[j]; j--; } order[j + 1] = v; }
  };
  /** layer y of cloud s. inside: 0 no, 1 yes, 2 yes and nothing else can be seen */
  const layer = (s: number, y: number, deep: readonly number[], parts: number, inside: number, near: number, t: number) => {
    const d = it.d; for (let k = 0; k < parts; k++) { const i = order[k], o = i * 4; if (parts > 1 && hidden[i]) continue; const j = n++ * 16; d[j] = place[o]; d[j + 1] = place[o + 1]; d[j + 2] = place[o + 2]; d[j + 3] = turn + i * 1.3 + t * (i & 1 ? 0.05 : -0.05); d[j + 4] = s; d[j + 5] = deep[y]; d[j + 6] = y < deep.length - 1 ? deep[y + 1] : 0; d[j + 7] = inside; d[j + 8] = near; d[j + 9] = y ? deep[y - 1] : 0; d[j + 12] = d[j + 13] = d[j + 14] = place[o + 3]; }
  };
  /** 0 with the eye at the edge, 1 from 1.5 m off */
  const nearness = (s: number, r: number) => Math.max(0, Math.min(1, (away[s] - r * (REACH + 0.01)) / 1.5));
  /** how many layers: more within 6 m of its skin */
  const layersOf = (s: number, r: number) => away[s] - r < 6 ? DEEP : AFAR;
  /** thick enough that nothing at all shows through its deepest layer */
  const solid = (s: number, r: number) => nearness(s, r) === 1 && r * thick[s] > 5.4;
  return {
    reset() { it.n = 0; it.send(); for (const s of shells) { s.count = 0; s.visible = false; } },
    burst(x, y, z) { for (let i = 0; i < 16; i++) { const a = rnd() * 6.28, v = between(2, 6), j = puffs.add(x, y + 0.1, z, Math.cos(a) * v, between(0.6, 3.5), Math.sin(a) * v, 0.15, between(0.7, 1.4), between(0.7, 1.3), 0.85, PALE); puffs.s[j + DRAG] = 3; puffs.s[j + RISE] = 0.4; puffs.s[j + RIM] = 0.8; } },
    update(f) {
      const l = f.match.smokes, count = Math.min(CLOUDS, l.length), first = l.length - count, e = f.eye; n = 0; mat.userData.balls.value = count; NIGHT.value = stage.night;
      // the billows swell, sink and wander slowly, each in its own time
      const t = f.t; if (count) for (let i = 0; i < COUNT; i++) { const o = BILLOWS[i], a = o[0] * RAD + 0.09 * Math.sin(t * 0.23 + i * 1.7), e = o[1] * RAD + 0.06 * Math.sin(t * 0.31 + i * 2.3), b = o[2] * (1 + 0.07 * Math.sin(t * 0.47 + i * 2.1)), k = o[3] - 0.01 * (1 + Math.sin(t * 0.39 + i * 1.3)) - b, j = i * 4; w[j] = Math.cos(a) * Math.cos(e) * k; w[j + 1] = Math.sin(e) * k; w[j + 2] = Math.sin(a) * Math.cos(e) * k; w[j + 3] = b; }
      for (let s = 0; s < count; s++) { const c = l[first + s]; world[s * 4] = c.x; world[s * 4 + 1] = c.y; world[s * 4 + 2] = c.z; world[s * 4 + 3] = c.r; thick[s] = Math.max(0, Math.min(1, c.t / 1.2, (c.life - c.t) / SMOKE.fade)); const q = Math.hypot(c.x - e.x, c.y - e.y, c.z - e.z); let j = s - 1; while (j >= 0 && away[clouds[j]] < q) { clouds[j + 1] = clouds[j]; j--; } clouds[j + 1] = s; away[s] = q; }
      // clouds from far to near, in each the deepest layer first
      let only = -1; for (let s = 0; s < count; s++) if ((l[first + s].r - away[s]) * thick[s] > 2.6) only = s;
      // what is solid comes first, the nearest cloud before those behind it: then nothing is painted where it cannot be seen
      if (only < 0) for (let h = count - 1; h >= 0; h--) { const s = clouds[h], c = l[first + s]; if (solid(s, c.r)) { arrange(s, c, t, e); layer(s, 0, layersOf(s, c.r), COUNT + 1, 0, 1, t); } }
      for (let h = 0; h < count; h++) {
        const s = clouds[h], c = l[first + s], fade = thick[s], inside = away[s] < c.r * (REACH + 0.01), deep = inside ? WITHIN : layersOf(s, c.r); if (only >= 0 && s !== only) continue;
        // the ground as a slope: under your feet inside, under the cloud outside
        { const W = f.world, G = mat.userData.floor.value as Float32Array, x = inside ? e.x : c.x, z = inside ? e.z : c.z, q = inside ? 2 : c.r * 0.7, g = W.ground(x, z); let X = (W.ground(x + q, z) - W.ground(x - q, z)) / (2 * q), Z = (W.ground(x, z + q) - W.ground(x, z - q)) / (2 * q), h = inside ? W.floor(e.x, e.y, e.z, 0.3) : g; if (h > g + 0.3) X = Z = 0; G[s * 3] = X; G[s * 3 + 1] = Z; G[s * 3 + 2] = h - X * x - Z * z; }
        const near = nearness(s, c.r), done = only < 0 && solid(s, c.r) ? 1 : 0; arrange(s, c, t, e); if (inside) { place[0] = c.x; place[1] = c.y; place[2] = c.z; place[3] = -c.r * 1.08; order[0] = 0; }
        for (let y = done; y < deep.length; y++) layer(s, y, deep, inside ? 1 : COUNT + 1, inside ? s === only ? 2 : 1 : 0, near, t);
        // wisps come off the tops and go with the wind
        if ((owed += f.dt * 9) > 1 && c.t > 1) { owed = 0; const i = Math.floor(rnd() * UPPER) * 4, l = Math.hypot(w[i], w[i + 1], w[i + 2]), q = (1 + w[i + 3] / l) * c.r * 1.02, x = w[i] * q, y = w[i + 1] * q, z = w[i + 2] * q, co = Math.cos(turn), si = Math.sin(turn), j = puffs.add(c.x + x * co + z * si + between(-0.8, 0.8), c.y + y - 0.1, c.z + z * co - x * si + between(-0.8, 0.8), 0, 0.3, 0, 0.16, between(0.4, 0.7), between(1.8, 2.8), 0.4 * fade, PALE); puffs.s[j + RISE] = between(0.35, 0.6); puffs.s[j + RIM] = 0.45; puffs.s[j + FADE] = 0.25; puffs.s[j + WOB] = 0.2; }
      } if (it.n || n) { it.n = n; it.send(); }
      const g = f.match.grenades; if (!g.length && !shells[0].visible && !shells[1].visible) return; shells[0].count = shells[1].count = 0; for (const o of g) { const m = shells[o.kind === 'frag' ? 0 : 1]; if (m.count >= 12) continue; const a = f.alpha, still = o.vel.x === 0 && o.vel.z === 0; P.set(o.prev.x + (o.pos.x - o.prev.x) * a, o.prev.y + (o.pos.y - o.prev.y) * a, o.prev.z + (o.pos.z - o.prev.z) * a); Q.setFromEuler(still ? E.set(1.57, o.id, 0) : E.set(o.fuse * 13 + o.id, o.id, o.fuse * 7)); m.setMatrixAt(m.count++, M.compose(P, Q, ONE)); } for (const m of shells) { m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
    },
  };
}
