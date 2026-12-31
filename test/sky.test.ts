// The picture stands still while the hours pass: shadow edges, haze and lamps. No window needed, only the numbers that go to the graphics card.
import * as THREE from 'three';
import { Glow } from '../src/render/look/glow.js';
import { FOG, SkyView, TURN } from '../src/render/look/sky.js';
import { TICK } from '../src/shared/constants.ts';
import { ok } from './check.ts';
const sky: any = new SkyView(null, new THREE.Scene()), eye = new THREE.Vector3(600, 12, -400), focus = eye.clone(), P = new THREE.Vector3(), HOURS = [6.5, 7, 9.5, 12, 15, 17, 19, 21, 22.6, 2];
sky.sun.shadow.camera.updateProjectionMatrix(); // three.js does this when it first draws the shadows
const DAY = 24 / (12 * 60), picture = (h: number) => { sky.clock.hour = h; sky.apply(); sky.update(0, focus, eye); sky.sun.shadow.updateMatrices(sky.sun); };
/** where a point of the world lies in the shadow picture, in texels */ const at = (p: THREE.Vector3) => { const q = P.copy(p).applyMatrix4(sky.sun.shadow.matrix); return [q.x * sky.shadowPx, q.y * sky.shadowPx]; }, part = (x: number) => Math.abs(x - Math.round(x));
for (const h of HOURS) {
  const run = (walk: number, cycle: number) => { const mark = new THREE.Vector3(604, 14, -397); focus.set(600, 12, -400); picture(h); let slip = 0, jump = 0, turns = 0, was = at(mark), dir = sky.shadeDir.clone(), off = 0, light = 0, sun = sky.sun.position.clone().sub(sky.sun.target.position).normalize();
    for (let i = 1; i <= 600; i++) { focus.x += walk * 0.7; focus.z += walk * 0.5; picture(h + i * TICK * cycle); const now = at(mark), d = Math.max(part(now[0] - was[0]), part(now[1] - was[1])), s = sky.sun.position.clone().sub(sky.sun.target.position).normalize(); light = Math.max(light, s.distanceTo(sun)); sun = s;
      if (dir.equals(sky.shadeDir)) slip = Math.max(slip, d); else { turns++; jump = Math.max(jump, dir.distanceTo(sky.shadeDir)); dir = sky.shadeDir.clone(); } was = now; off = Math.max(off, sky.shadeDir.distanceTo(sky.dir)); }
    return { slip, jump, turns, off, light }; };
  const a = run(0, DAY), b = run(0.12, 0), c = run(0.12, DAY);
  ok(Math.max(a.slip, b.slip, c.slip) < 0.01, `${h} h: the shadow grid stays put between turns, standing and walking (${Math.max(a.slip, b.slip, c.slip).toFixed(5)} texel)`);
  ok(b.turns === 0 && a.turns > 5 && a.turns < 40 && a.jump < TURN * 1.3 && a.off <= TURN + 1e-9, `${h} h: ${a.turns} small turns in 10 s, never more than ${a.off.toFixed(4)} behind the sun`); ok(a.light < TURN / 2, `${h} h: the light on the surfaces turns smoothly (${a.light.toFixed(5)} a picture)`);
}
// what stands where the player is keeps its place in the grid even when the sun turns
{ focus.set(600, 12, -400); picture(15); let worst = 0; for (let i = 0; i < 600; i++) { const c = sky.centre.clone(), was = at(c).map(part); picture(15 + i * TICK * DAY); const now = at(c).map(part); worst = Math.max(worst, Math.abs(now[0] - was[0]), Math.abs(now[1] - was[1])); } ok(worst < 0.1, `the grid turns about the player (${worst.toFixed(3)} texel)`); }
{ const c = sky.sun.shadow.camera; picture(17); const d = P.copy(focus).applyMatrix4(sky.sun.shadow.matrix); ok(Math.max(Math.abs(d.x - 0.5), Math.abs(d.y - 0.5)) < 1 / sky.shadowPx && c.position.distanceTo(focus) < 211, 'the player stands in the middle of the shadow picture'); }
// between sun and moon nothing casts a shadow, so none are drawn
{ sky.sun.shadow.map = {}; let dark = 0; for (let h = 19; h < 21; h += 0.005) { picture(h); if (sky.light.k === 0) dark++; if (sky.sun.shadow.autoUpdate !== sky.light.k > 0) ok(false, 'shadows at ' + h); } ok(dark > 0, `no shadow picture in the dark between sun and moon (${dark} of 400)`); sky.sun.shadow.map = null; }
// haze: the same whether or not the hour moved since the last picture, thinner from high up, and back again on the ground
{ const fog = () => sky.scene.fog.density; eye.y = 200; picture(13); const a = fog(); let same = true; for (let i = 0; i < 200; i++) { picture(13); same &&= fog() === a; } ok(same && a < FOG * 0.8 && a > FOG * 0.7, 'haze from 200 m holds still at a fixed hour'); picture(13 + TICK * DAY); ok(Math.abs(fog() - a) < 1e-9, 'and when the hour moves on'); eye.y = 12; picture(13 + TICK * DAY); ok(Math.abs(fog() - FOG) < 1e-9, 'and is whole again back on the ground'); }
// lamps
{ const scene = new THREE.Scene(), g: any = new Glow(scene), cam = new THREE.PerspectiveCamera(60, 1.6, 0.1, 500), sent = () => { const nl = (THREE.ShaderLib as any).toon.uniforms.nl.value; return { n: nl[0], reach: Array.from({ length: nl[0] }, (_, i) => nl[(3 + i) * 4 + 3]) }; };
  g.set('x', Array.from({ length: 30 }, (_, i) => [Math.sin(i * 2.4) * i * 1.5, 3, Math.cos(i * 2.4) * i * 1.5, 7 + i / 100, 1, 0.8, 0.5, 1])); cam.updateMatrixWorld(); const eyes = new THREE.Vector3();
  const lamps = () => { const m = new Map<number, number>(); for (let i = 0; i < g.count; i++) if (g.w[i * 7 + 3] < 20) m.set(g.w[i * 7 + 3], g.w[i * 7 + 4]); return m; }, frame = () => { g.begin(1, false); g.finish(TICK, eyes); g.toView(cam); return lamps(); };
  const calm = frame(); for (let i = 0; i < 20; i++) g.flash(new THREE.Vector3(0, 1, -3), [1, 1, 1], 1, 0.075, 28); const shot = frame(); let dim = 0; for (const [k, v] of calm) dim = Math.max(dim, Math.abs(v - (shot.get(k) ?? 0))); ok(calm.size === 12 && dim === 0, `twenty shots leave all ${calm.size} lamps as they were`); ok(g.count === 18, 'and light up the street themselves');
  for (let i = 0; i < 10; i++) frame(); const all = lamps(), F = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), ray = new THREE.Vector3(), needed = new Set<number>();
  for (let i = 0; i < g.count; i++) { const j = i * 7, r = g.w[j + 3]; for (let k = 0; k < 4000; k++) { const u = 1 - 2 * (k + 0.5) / 4000, q = Math.sqrt(1 - u * u) * r * 0.98; if (F.containsPoint(ray.set(g.w[j] + Math.cos(k * 2.4) * q, g.w[j + 1] + u * r * 0.98, g.w[j + 2] + Math.sin(k * 2.4) * q))) { if (g.w[j + 4] > 0) needed.add(Math.fround(r)); break; } } }
  const s = sent(); ok([...needed].every(r => s.reach.includes(r)) && s.n < all.size, `only lights that reach into the picture are sent: ${s.n} of ${all.size}, ${needed.size} needed`); }
