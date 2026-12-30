// Cars and boats: body, turning wheels on their springs, steering wheel, lamps, smoke, wake. The models are in models/cars.ts, their measures in models/vehicleShape.ts.
import * as THREE from 'three';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { Vehicle, VehicleKind, World } from '../shared/types.ts';
import { toon } from './look/style.js';
import { Batch, tintable } from './models/batch.ts';
import { bodyGeo, brakeGeo, glassGeo, helmGeo, PAINTS, wheelGeo } from './models/cars.ts';
import { carried, newPlace, vehiclePlace } from './models/frames.ts';
import { puff } from './models/loot.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
export { VEHICLE_SHAPE } from './models/vehicleShape.ts';

const KINDS: readonly VehicleKind[] = ['hatch', 'pickup', 'fourby', 'boat'], CARS = ['hatch', 'pickup', 'fourby'] as const, MAX = 48, NEAR = 55 /* m: full detail */, FAR = 420, GLASS = 130, FOAM = 160;

export function createVehicles(stage: Stage, _world: World): Layer {
  const body = new Batch([...KINDS.flatMap(k => [[k, bodyGeo(k)], [k + ' far', bodyGeo(k, false)], ['helm ' + k, helmGeo(k)], ['brake ' + k, brakeGeo(k)]] as [string, THREE.BufferGeometry][]), ...CARS.flatMap(k => [['wheel ' + k, wheelGeo(k)], ['wheel ' + k + ' far', wheelGeo(k, false)]] as [string, THREE.BufferGeometry][])], MAX * 7);
  const pane = new Batch(KINDS.map(k => [k, glassGeo(k)]), MAX, tintable(toon({ vertexColors: true, transparent: true, opacity: 0.34, depthWrite: false }) as THREE.MeshToonMaterial)), smoke = new Batch([['puff', puff()]], 120);
  body.mesh.castShadow = body.mesh.receiveShadow = true; pane.mesh.renderOrder = 3; stage.scene.add(body.mesh, pane.mesh, smoke.mesh);
  const key = Object.fromEntries(KINDS.map(k => [k, { hi: body.key(k), lo: body.key(k + ' far'), helm: body.key('helm ' + k), brake: body.key('brake ' + k), wheel: k === 'boat' ? -1 : body.key('wheel ' + k), wheelLo: k === 'boat' ? -1 : body.key('wheel ' + k + ' far'), glass: pane.key(k) }])) as Record<VehicleKind, { hi: number; lo: number; helm: number; brake: number; wheel: number; wheelLo: number; glass: number }>;
  const foam = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2), stage.unlit(new THREE.MeshBasicMaterial({ color: '#f6efdf', transparent: true, opacity: 0.5, depthWrite: false }), 1), FOAM); foam.frustumCulled = false; foam.visible = false; foam.renderOrder = 2; stage.scene.add(foam);
  const F = new Float32Array(FOAM * 5) /* x, y, z, age, size */; F.fill(99); let fi = 0, foamT = 0;
  const p = newPlace(), m = new Float32Array(16), sphere = new THREE.Sphere(), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), from = new THREE.Vector3(), to = new THREE.Vector3(), tint = [0, 0, 0], PUFF = smoke.key('puff');
  /** turns the matrix about its own x, y or z: columns a and b */
  const spin = (a: number, b: number, w: number) => { const c = Math.cos(w), s = Math.sin(w); for (let i = 0; i < 3; i++) { const u = m[a + i], v = m[b + i]; m[a + i] = u * c + v * s; m[b + i] = v * c - u * s; } };
  const lamp = (x: number, y: number, z: number, r: number, g: number, b: number, size: number) => { const q = p.r; stage.glow.add(p.x + q[0] * x + q[1] * y + q[2] * z, p.y + q[3] * x + q[4] * y + q[5] * z, p.z + q[6] * x + q[7] * y + q[8] * z, r, g, b, size); };
  function smoking(f: Frame, v: Vehicle, d: number) { // grey when nearly wrecked, black when burnt out
    const dead = v.health <= 0, n = dead ? 9 : v.health < 18 ? 7 : 4, life = dead ? 5 : 2.6, e = VEHICLE_SHAPE[v.kind].engine, q = p.r, x = p.x + q[0] * e.x + q[1] * e.y + q[2] * e.z, y = p.y + q[3] * e.x + q[4] * e.y + q[5] * e.z, z = p.z + q[6] * e.x + q[7] * e.y + q[8] * e.z, k = dead ? 0.09 : v.health < 18 ? 0.2 : 0.55; if (d > 260) return; m.fill(0); m[15] = 1;
    for (let i = 0; i < n; i++) { const u = (f.match.time / life + i / n + v.id * 0.37) % 1, s = (0.12 + u * (dead ? 1.3 : 0.7)) * Math.min(1, (1 - u) * 3.5), a = i * 2.3; m[0] = m[10] = Math.cos(a) * s; m[2] = -(m[8] = Math.sin(a) * s); m[5] = s; m[12] = x + Math.sin(i * 1.9) * 0.25 * u + u * u * 1.6 - v.vel.x * u * life * 0.8; m[13] = y + u * (dead ? 7 : 3.4); m[14] = z + Math.cos(i * 2.7) * 0.25 * u + u * u * 0.8 - v.vel.z * u * life * 0.8; const c = (k + u * 0.12) * (1 - stage.night * 0.6); tint[0] = c; tint[1] = c * 0.97; tint[2] = c * 0.93; smoke.put(PUFF, m, tint); }
  }
  function wake(f: Frame) {
    foamT -= f.dt; const go = foamT <= 0; if (go) foamT = 0.06; let n = 0; if (go) for (const v of f.match.vehicles) { if (v.kind !== 'boat' || Math.abs(v.speed) < 2) continue; vehiclePlace(v, f.alpha, p); const q = p.r; for (const s of [-0.5, 0.5]) { const o = fi++ % FOAM * 5; F[o] = p.x + q[0] * s + q[2] * 2.9; F[o + 1] = p.y + 0.03; F[o + 2] = p.z + q[6] * s + q[8] * 2.9; F[o + 3] = 0; F[o + 4] = Math.min(1, Math.abs(v.speed) / 12); } }
    const M = foam.instanceMatrix.array as Float32Array; for (let i = 0; i < FOAM; i++) { const o = i * 5, a = F[o + 3]; if (a > 2.6) continue; F[o + 3] = a + f.dt; const u = a / 2.6, s = (0.22 + u * 1.1) * F[o + 4] * Math.min(1, (1 - u) * 1.6), j = n++ * 16; M.fill(0, j, j + 16); M[j] = M[j + 10] = s; M[j + 5] = 1; M[j + 12] = F[o]; M[j + 13] = F[o + 1]; M[j + 14] = F[o + 2]; M[j + 15] = 1; }
    foam.count = n; foam.visible = n > 0; if (n) foam.instanceMatrix.needsUpdate = true;
  }
  return {
    reset() { F.fill(99); },
    update(f: Frame) {
      const cam = stage.camera, glow = stage.glow, now = f.match.time; fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); body.begin(); pane.begin(); smoke.begin(); wake(f);
      for (const v of f.match.vehicles) {
        const dx = v.pos.x - f.eye.x, dy = v.pos.y - f.eye.y, dz = v.pos.z - f.eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) / f.zoom; if (d > FAR) continue; vehiclePlace(v, f.alpha, p); sphere.center.set(p.x, p.y + 1, p.z); sphere.radius = 4 + (d < 60 ? 6 : 0); if (!fr.intersectsSphere(sphere)) continue;
        const S = VEHICLE_SHAPE[v.kind], k = key[v.kind], hi = d < NEAR, fresh = v.health > 0 ? 1 : 0, c = PAINTS[v.paint % PAINTS.length], mine = f.me !== null && v.driver === f.me.id;
        if (v.kind === 'boat' && v.driver < 0) { const a = Math.sin(now * 0.9 + v.id) * 0.03, b = Math.sin(now * 0.7 + v.id * 2) * 0.018, r = p.r; p.y += Math.sin(now * 1.1 + v.id) * 0.03; for (let i = 0; i < 9; i += 3) { const x = r[i], y = r[i + 1], z = r[i + 2]; r[i] = x + y * a; r[i + 1] = y - x * a + z * b; r[i + 2] = z - y * b; } } // an empty boat rocks at its mooring
        carried(p, 0, 0, 0, m); body.put(hi ? k.hi : k.lo, m, c, fresh); if (fresh && d < GLASS && !(mine && f.firstPerson)) pane.put(k.glass, m);
        const stop = fresh === 1 && v.driver >= 0 && v.throttle * v.speed < -0.05; if (stop && v.kind !== 'boat') body.put(k.brake, m);
        for (let i = 0; i < S.wheels.length; i++) { const w = S.wheels[i]; carried(p, w.x, w.y + v.comp[i] - S.sag * (v.comp[i] > 0 || v.driver >= 0 ? 1 : 0), w.z, m); if (i < 2) spin(0, 8, v.steer); spin(4, 8, -v.spin[i]); body.put(hi ? k.wheel : k.wheelLo, m, c, fresh); }
        if (hi) { const h = S.helm; carried(p, h.x, h.y, h.z, m); spin(4, 8, -h.tilt); spin(0, 4, v.steer * 3.2); body.put(k.helm, m, c, fresh); }
        if (v.health < 35 && v.kind !== 'boat' || v.health <= 0) smoking(f, v, d); if (!fresh || !glow.on) continue;
        if (v.lights) { for (const h of S.headlights) lamp(h.x, h.y, h.z - 0.08, 1.5, 1.3, 0.9, 0.9); for (const t of S.tail) lamp(t.x, t.y, t.z + 0.06, stop ? 2 : 0.8, stop ? 0.3 : 0.1, 0.06, stop ? 0.7 : 0.4);
          if (mine) { const q = p.r, y = S.headlights[0].y, z = S.headlights[0].z - 0.1; from.set(p.x + q[1] * y + q[2] * z, p.y + q[4] * y + q[5] * z, p.z + q[7] * y + q[8] * z); to.set(-q[2] - q[1] * 0.07, -q[5] - q[4] * 0.07, -q[8] - q[7] * 0.07); glow.spot(from, to, 1.5, 62, 0.86); } }
        else if (stop) for (const t of S.tail) lamp(t.x, t.y, t.z + 0.06, 2, 0.3, 0.06, 0.7);
      }
      body.end(); pane.end(); smoke.end();
    },
  };
}
