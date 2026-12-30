// Flat rings on the ground from two triangles each: the shape is cut out in the pixel shader, so it is perfectly round from close by and costs next to nothing with hundreds of them.
import type * as THREE from 'three';

/** m: a square lying flat (x and z), a little more than `outer` to each side. Its material shows only the ring between the two radii, with soft edges */
export function pixelRing<T extends THREE.Mesh>(m: T, inner: number, outer: number): T {
  const p = m.material as THREE.Material; p.onBeforeCompile = s => {
    s.vertexShader = 'varying vec2 vFlat;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFlat = position.xz;');
    s.fragmentShader = 'varying vec2 vFlat;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float r = length(vFlat), w = max(fwidth(r), 1e-5); float a = clamp((r - ${inner.toFixed(4)}) / w + .5, 0., 1.) * clamp((${outer.toFixed(4)} - r) / w + .5, 0., 1.); a *= min(1., ${(outer - inner).toFixed(4)} / w); if (a < .01) discard; diffuseColor.a *= a; }`);
  }; p.customProgramCacheKey = () => `ring ${inner} ${outer}`; return m;
}
