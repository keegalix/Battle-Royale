// Draws the time of day: sky, stars, moon and the light. Ported from RC Flight Sim. The numbers come from daynight.js.
import * as THREE from 'three';
import { Clock, blank, lookAt, lightAt, sunAt, moonAt } from '../../shared/daynight.js';
export const FOG = 0.00105;
/** the shadows follow the sun in steps this large, in radians: between two steps their edges stand perfectly still. A 10 m tree moves its shadow by about 4 cm */ export const TURN = 0.004;
/** how far the light stands from what it shines on, metres */ const AWAY = 210;
const V = () => new THREE.Vector3(), sx = new THREE.Vector3(), sy = new THREE.Vector3(), off = new THREE.Vector3(), col = new THREE.Color(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class SkyView {
  constructor(renderer, scene, shadowPx = 2048, reach = 62) {
    this.reach = reach; this.shadowPx = shadowPx; this.fog = FOG;
    this.renderer = renderer; this.scene = scene; this.clock = new Clock(); this.look = blank(); this.night = 0; this.haze = new THREE.Color(); this.amb = new THREE.Color(1, 1, 1); this.dir = V(); this.sunDir = V(); this.moonDir = V(); this.d = [0, 1, 0]; this.c = [1, 1, 1]; this.was = null; this.out = 0; this.flat = []; this.masks = []; this.shadeDir = V().set(0, 1, 0); this.anchor = V(); this.centre = V(); this.density = FOG;
    scene.fog = new THREE.FogExp2(0, FOG); this.haze = scene.fog.color; const L = this.look, u = this.u = { sun: { value: this.sunDir }, moon: { value: this.moonDir }, haze: { value: this.haze }, mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, glowK: { value: 0 }, disc: { value: new THREE.Color() }, moonK: { value: 0 } };
    // a plain gradient with a big soft sun, and at night a flat moon
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun,moon,haze,mid,top,glow,disc; uniform float glowK,moonK; void main(){ vec3 r=normalize(d); float y=max(r.y,0.);
        vec3 c=mix(haze,mid,smoothstep(.02,.26,y)); c=mix(c,top,smoothstep(.18,.95,y));
        float s=max(dot(r,sun),0.); c=mix(c,glow,pow(s,5.)*glowK); c=mix(c,disc,smoothstep(.9966,.9972,s));
        if(moonK>0.){ float m=dot(r,moon); c+=vec3(.20,.28,.46)*moonK*(pow(max(m,0.),9.)*.10+pow(max(m,0.),180.)*.30); float e=smoothstep(.99868,.99876,m);
          if(e>0.){ vec3 a=normalize(cross(moon,vec3(0.,1.,0.))),b=cross(a,moon); vec2 q=vec2(dot(r,a),dot(r,b))/.0512; float k=smoothstep(.34,.31,length(q-vec2(.28,.3)))+smoothstep(.24,.21,length(q-vec2(-.38,.12)))+smoothstep(.3,.27,length(q-vec2(-.05,-.42)))+smoothstep(.13,.1,length(q-vec2(.5,-.25))); c=mix(c,mix(vec3(.93,.90,.78),vec3(.66,.67,.64),min(k,1.)*.75),e*moonK); } }
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.; gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` })); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
    { let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 1300, P = new Float32Array(n * 3), A = new Float32Array(n * 3), g = new THREE.BufferGeometry(), q = V();
      for (let i = 0; i < n; i++) { do q.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (q.lengthSq() > 1 || q.lengthSq() < 0.01); if (i % 3 === 0) q.y *= 0.22; q.normalize().multiplyScalar(4400).toArray(P, i * 3); const m = rnd() ** 5; A.set([0.5 + m * 0.75, 1.5 + m * 2.4, rnd()], i * 3); } // every third star belongs to a faint band across the sky
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('a', new THREE.BufferAttribute(A, 3));
      this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, px: { value: 1 } }, vertexShader: 'attribute vec3 a; uniform float k,t,px; varying vec4 c; void main(){ vec3 w=(modelMatrix*vec4(position,0.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w+cameraPosition,1.); gl_PointSize=a.y*px; c=vec4(mix(vec3(1.,.86,.7),vec3(.78,.87,1.),a.z),k*a.x*(.82+.18*sin(t*(1.5+a.z*3.)+a.z*60.))*smoothstep(.02,.22,normalize(w).y)); }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.2,d)); }' })); this.stars.frustumCulled = false; this.stars.visible = false; scene.add(this.stars); }
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(shadowPx); Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 420 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2; scene.add(sun, sun.target);
    // the light on the surfaces turns smoothly, its shadows in steps, so the shadow camera gets a place of its own
    const from = this.from = { matrixWorld: new THREE.Matrix4(), target: { matrixWorld: new THREE.Matrix4() } }, place = sun.shadow.updateMatrices; sun.shadow.updateMatrices = function () { place.call(this, from); };
    this.apply(true);
  }
  // materials that take no light get darker by hand. `mist` mixes in the colour of the horizon, `k` how much it follows the light
  unlit(mat, mist = 0) { this.flat.push({ mat, base: mat.color.clone(), mist }); this.was = null; return mat; }

  apply(all) {
    const h = this.clock.hour; if (!all && h === this.was) return; this.was = h; const L = lookAt(h, this.look), u = this.u, l = lightAt(h, L, this.d, this.c); this.dir.fromArray(this.d).normalize(); this.light = l; this.night = this.clock.night;
    this.sunDir.fromArray(sunAt(h, this.d)); this.moonDir.fromArray(moonAt(h, this.d)); this.haze.fromArray(L.haze); u.mid.value.fromArray(L.mid); u.top.value.fromArray(L.top); u.glow.value.fromArray(L.glow); u.glowK.value = L.glowK[0]; u.disc.value.fromArray(L.disc); u.moonK.value = clamp((this.night - 0.35) / 0.5, 0, 1) * (this.moonDir.y > -0.1 ? 1 : 0);
    this.sun.color.fromArray(this.c); this.sun.intensity = 1; this.hemi.color.fromArray(L.hs); this.hemi.groundColor.fromArray(L.hg); this.hemi.intensity = L.hemiI[0]; this.amb.fromArray(L.amb);
    if (this.cloud) { this.cloud.color.fromArray(L.cloud); this.cloud.emissive.fromArray(L.puff); } this.density = this.fog * (1 - 0.35 * this.night); this.sun.shadow.autoUpdate = l.k > 0 || !this.sun.shadow.map; // between sun and moon there is no light, so no shadows to draw
    this.paint();
    this.stars.visible = this.night > 0.3; this.stars.material.uniforms.k.value = clamp((this.night - 0.3) / 0.65, 0, 1); this.stars.rotation.set(0.7, h * 0.2618, 0);
  }
  // colours of what takes no light. The painted hills round the field fade away when you fly far out to sea, where they would show through the land
  paint() { for (const f of this.flat) { f.mat.color.copy(f.base).multiply(this.amb); if (f.mist) f.mat.color.lerp(this.haze, f.mist + (1 - f.mist) * this.out); } }
  // The shadow picture moves in whole texels, counted along its own sides from a point near the player, so edges do not crawl while the player walks or the hours pass.
  // Counted from the middle of the world the whole grid would slide under the player with every turn of the sun.
  update(t, focus, eye) {
    this.apply(); this.sky.position.copy(eye); this.stars.material.uniforms.t.value = t; const D = this.shadeDir, C = this.centre, step = this.reach * 2 / this.shadowPx;
    this.scene.fog.density = this.density * (1 - 0.55 * clamp((eye.y - 60) / 300, 0, 1)); // the air is clearer from high up
    if (D.distanceToSquared(this.dir) > TURN * TURN) { D.copy(this.dir); this.anchor.copy(C); }
    sx.set(D.z, 0, -D.x).normalize(); sy.crossVectors(D, sx); off.subVectors(focus, this.anchor); const a = Math.round(off.dot(sx) / step) * step, b = Math.round(off.dot(sy) / step) * step;
    C.copy(this.anchor).addScaledVector(sx, a).addScaledVector(sy, b).addScaledVector(D, off.dot(D)); this.sun.target.position.copy(C); this.sun.position.copy(C).addScaledVector(this.dir, AWAY);
    this.from.target.matrixWorld.setPosition(C); this.from.matrixWorld.setPosition(off.copy(C).addScaledVector(D, AWAY));
  }
}
