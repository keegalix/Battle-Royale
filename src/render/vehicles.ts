// Cars and boats: body, turning wheels on their springs, steering wheel, lamps. The wake is in wake.ts, smoke and flames in carSmoke.ts. The models are in models/cars.ts, their measures in models/vehicleShape.ts.
import * as THREE from 'three';
import type { Frame, Layer, Stage } from '../shared/view.ts';
import type { Vehicle, VehicleKind, World } from '../shared/types.ts';
import { toon } from './look/style.js';
import { Batch, tintable } from './models/batch.ts';
import { bodyGeo, brakeGeo, glassGeo, helmGeo, PAINTS, wheelGeo } from './models/cars.ts';
import { carried, newPlace, vehiclePlace } from './models/frames.ts';
import { VEHICLE_SHAPE } from './models/vehicleShape.ts';
import { createCarSmoke } from './carSmoke.ts';
import { createWake } from './wake.ts';
export { VEHICLE_SHAPE } from './models/vehicleShape.ts';

const KINDS: readonly VehicleKind[] = ['hatch', 'pickup', 'fourby', 'boat'], CARS = ['hatch', 'pickup', 'fourby'] as const, MAX = 48, NEAR = 55 /* m: full detail */, FAR = 420, GLASS = 130;

export function createVehicles(stage: Stage, world: World): Layer {
  const body = new Batch([...KINDS.flatMap(k => [[k, bodyGeo(k)], [k + ' far', bodyGeo(k, false)], ['helm ' + k, helmGeo(k)], ['brake ' + k, brakeGeo(k)]] as [string, THREE.BufferGeometry][]), ...CARS.flatMap(k => [['wheel ' + k, wheelGeo(k)], ['wheel ' + k + ' far', wheelGeo(k, false)]] as [string, THREE.BufferGeometry][])], MAX * 7);
  const pane = new Batch(KINDS.map(k => [k, glassGeo(k)]), MAX, tintable(toon({ vertexColors: true, transparent: true, opacity: 0.17 /* clear enough to see from 40 m whether somebody sits inside */, depthWrite: false }) as THREE.MeshToonMaterial));
  body.mesh.name = 'vehicles'; pane.mesh.name = 'vehicle glass'; body.mesh.castShadow = body.mesh.receiveShadow = true; pane.mesh.renderOrder = 3; stage.scene.add(body.mesh, pane.mesh);
  const key = Object.fromEntries(KINDS.map(k => [k, { hi: body.key(k), lo: body.key(k + ' far'), helm: body.key('helm ' + k), brake: body.key('brake ' + k), wheel: k === 'boat' ? -1 : body.key('wheel ' + k), wheelLo: k === 'boat' ? -1 : body.key('wheel ' + k + ' far'), glass: pane.key(k) }])) as Record<VehicleKind, { hi: number; lo: number; helm: number; brake: number; wheel: number; wheelLo: number; glass: number }>;
  const foam = createWake(stage, world), smoke = createCarSmoke(stage);
  const p = newPlace(), m = new Float32Array(16), sphere = new THREE.Sphere(), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), from = new THREE.Vector3(), to = new THREE.Vector3();
  /** turns the matrix about its own x, y or z: columns a and b */
  const spin = (a: number, b: number, w: number) => { const c = Math.cos(w), s = Math.sin(w); for (let i = 0; i < 3; i++) { const u = m[a + i], v = m[b + i]; m[a + i] = u * c + v * s; m[b + i] = v * c - u * s; } };
  const lamp = (x: number, y: number, z: number, r: number, g: number, b: number, size: number) => { const q = p.r; stage.glow.add(p.x + q[0] * x + q[1] * y + q[2] * z, p.y + q[3] * x + q[4] * y + q[5] * z, p.z + q[6] * x + q[7] * y + q[8] * z, r, g, b, size); };
  return {
    reset() { foam.reset(); smoke.reset(); },
    update(f: Frame) {
      const cam = stage.camera, glow = stage.glow, now = f.match.time; fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); body.begin(); pane.begin(); foam.update(f); smoke.update(f);
      for (const v of f.match.vehicles) {
        const dx = v.pos.x - f.eye.x, dy = v.pos.y - f.eye.y, dz = v.pos.z - f.eye.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) / f.zoom; if (d > FAR) continue; vehiclePlace(v, f.alpha, p); sphere.center.set(p.x, p.y + 1, p.z); sphere.radius = 4 + (d < 60 ? 6 : 0); if (!fr.intersectsSphere(sphere)) continue;
        const S = VEHICLE_SHAPE[v.kind], k = key[v.kind], hi = d < NEAR, fresh = v.health > 0 ? 1 : 0, c = PAINTS[v.paint % PAINTS.length], mine = f.me !== null && v.driver === f.me.id;
        if (v.kind === 'boat' && v.driver < 0) { const a = Math.sin(now * 0.9 + v.id) * 0.03, b = Math.sin(now * 0.7 + v.id * 2) * 0.018, r = p.r; p.y += Math.sin(now * 1.1 + v.id) * 0.03; for (let i = 0; i < 9; i += 3) { const x = r[i], y = r[i + 1], z = r[i + 2]; r[i] = x + y * a; r[i + 1] = y - x * a + z * b; r[i + 2] = z - y * b; } } // an empty boat rocks at its mooring
        carried(p, 0, 0, 0, m); body.put(hi ? k.hi : k.lo, m, c, fresh); if (fresh && d < GLASS && !(mine && f.firstPerson)) pane.put(k.glass, m);
        const stop = fresh === 1 && v.driver >= 0 && v.throttle * v.speed < -0.05; if (stop && v.kind !== 'boat') body.put(k.brake, m);
        for (let i = 0; i < S.wheels.length; i++) { const w = S.wheels[i]; carried(p, w.x, w.y + v.comp[i] - S.sag * (v.comp[i] > 0 || v.driver >= 0 ? 1 : 0), w.z, m); if (i < 2) spin(0, 8, v.steer); spin(4, 8, -v.spin[i]); body.put(hi ? k.wheel : k.wheelLo, m, c, fresh); }
        if (hi) { const h = S.helm; carried(p, h.x, h.y, h.z, m); spin(4, 8, -h.tilt); spin(0, 4, -v.steer * 1.6); body.put(k.helm, m, c, fresh); }
        if (!fresh || !glow.on) continue;
        if (v.lights) { for (const h of S.headlights) lamp(h.x, h.y, h.z - 0.08, 1.5, 1.3, 0.9, 0.9); for (const t of S.tail) lamp(t.x, t.y, t.z + 0.06, stop ? 2 : 0.8, stop ? 0.3 : 0.1, 0.06, stop ? 0.7 : 0.4);
          if (mine) { const q = p.r, y = S.headlights[0].y, z = S.headlights[0].z - 0.1; from.set(p.x + q[1] * y + q[2] * z, p.y + q[4] * y + q[5] * z, p.z + q[7] * y + q[8] * z); to.set(-q[2] - q[1] * 0.07, -q[5] - q[4] * 0.07, -q[8] - q[7] * 0.07); glow.spot(from, to, 1.5, 62, 0.86); } }
        else if (stop) for (const t of S.tail) lamp(t.x, t.y, t.z + 0.06, 2, 0.3, 0.06, 0.7);
      }
      body.end(); pane.end();
    },
  };
}
