// The edge of the circle: a tall see-through curtain of flat triangles that drift upwards. Far away it can be made out against hills and sky; close by it opens up, so that people behind it stay visible.
import * as THREE from 'three';
import type { Frame, Stage } from '../../shared/view.ts';
import { shining } from './pools.ts';
import { lin } from './data.ts';
export function createCircle(stage: Stage): { update(f: Frame): void; reset(): void } {
  const g = new THREE.CylinderGeometry(1, 1, 1, 160, 1, true).translate(0, 0.5, 0), hot = lin('#ff7a3a'), u = { t: { value: 0 }, r: { value: 1 }, amb: { value: stage.amb }, haze: { value: stage.haze }, night: { value: 0 } };
  const m = shining(`uniform float r; varying vec3 w; varying vec2 q; void main() { vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; q = vec2(uv.x * floor(6.2831853 * r / 7. + .5), p.y / 6.06); gl_Position = projectionMatrix * viewMatrix * p; }`,
    `uniform float t, night; uniform vec3 amb, haze; varying vec3 w; varying vec2 q; float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    void main() { vec2 p = vec2(q.x, q.y - t * .06); float row = floor(p.y), x = p.x + mod(row, 2.) * .5, col = floor(x), fx = fract(x), fy = fract(p.y); bool up = abs(fx - .5) * 2. < 1. - fy; float id = h(vec2(col + (up ? 0. : (fx > .5 ? .5 : -.5)), row)); float glow = .5 + .5 * sin(t * 1.1 + id * 40.);
      float d = distance(w, cameraPosition), e = abs((up ? 1. - fy - abs(fx - .5) * 2. : abs(fx - .5) * 2. - 1. + fy)), line = 1. - smoothstep(.0, .05 + d * .00025, min(e, min(fy, 1.) + (up ? 0. : 1.))), high = 1. - smoothstep(20., 150., w.y - cameraPosition.y + 12.);
      float a = mix(.12, .36, smoothstep(12., 140., d)) * (.6 + .6 * glow * id) + line * .34 * (1. - smoothstep(180., 520., d)); a *= high * smoothstep(.6, 5., d); vec3 c = vec3(${hot.map(v => v.toFixed(3)).join(',')}) * mix(vec3(1.), amb, .35 * night) * (.75 + .5 * id); c = mix(c, vec3(1., .82, .5) * mix(vec3(1.), amb, .25 * night), line * .75 * (1. - smoothstep(60., 300., d))); c = mix(c, haze, .35 * smoothstep(300., 1800., d)); gl_FragColor = vec4(c, a);
    #include <colorspace_fragment>
    }`, { transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u }), o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = 'circle'; o.renderOrder = 3.5; o.visible = false; stage.scene.add(o);
  return { reset() { o.visible = false; }, update(f) { const z = f.match.zone; o.visible = z.phase !== 'idle' && z.r > 0.5 && z.r < 1500; if (!o.visible) return; const top = Math.max(150, f.eye.y + 150); u.t.value = f.t; u.r.value = 2 ** Math.ceil(Math.log2(Math.max(4, z.r))); u.night.value = stage.night; o.position.set(z.x, -4, z.z); o.scale.set(z.r, top + 4, z.r); } };
}
