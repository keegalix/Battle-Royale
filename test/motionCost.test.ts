// What fifty people cost: time per picture for working out every pose, and memory made while doing so. node --expose-gc test/motionCost.test.ts
import './motionDev.ts';
import { ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { stageFor } from './motionStage.ts';
import { createCharacters } from '../src/render/characters.ts';
const m = testMatch(testWorld(), { players: 50 } as never), n = m.pawns.length; m.pawns.forEach((p, i) => { put(p, (i % 10) * 3 - 15, 0, -Math.floor(i / 10) * (i % 3 ? 4 : 18) - 4); p.grounded = true; p.inv.weapons[0] = { id: (['falcon', 'marsh', 'goshawk'] as const)[i % 3], mag: 5, attach: {}, mode: 'auto' }; p.held = 0; p.intent.mz = 1; p.intent.yaw = i; });
const st = stageFor(m.world, m, 60), layer = createCharacters({ scene: st.scene, camera: st.camera, renderer: { getContext: () => ({ depthRange() {} }) } } as never, m.world); let sum = 0, k = 0, worst = 0; for (let i = 0; i < 400; i++) { st.picture(() => { for (const p of m.pawns) p.intent.yaw += 0.03; }); const t = performance.now(); layer.update(st.f); const d = performance.now() - t; if (i > 150) { sum += d; k++; worst = Math.max(worst, d); } }
const mean = sum / k; ok(n >= 50 && mean < 1.5, `${n} people: ${mean.toFixed(2)} ms per picture, worst ${worst.toFixed(2)}`);
const gc = (globalThis as { gc?: () => void }).gc; if (gc) { gc(); const a = process.memoryUsage().heapUsed; for (let i = 0; i < 600; i++) layer.update(st.f); const b = process.memoryUsage().heapUsed; console.log(`     ${((b - a) / 600).toFixed(0)} bytes made per picture`); }
// the limit on people in full detail: whoever is in the middle of the picture has it, few others do, and nobody switches back and forth while the crowd walks about
type M = { geometry: { attributes: { position: { count: number }; row: { array: Float32Array } }; instanceCount: number }; visible: boolean };
{ const [near, mid] = [43152, 3558].map(k => (st.scene as unknown as { children: M[] }).children.find(o => o.geometry?.attributes?.position?.count === k)!), has = (o: M, k: number) => o.visible && o.geometry.attributes.row.array.subarray(0, o.geometry.instanceCount).includes(k);
  const level = new Int8Array(n), at = new Int32Array(n).fill(-999); let quick = 0, turns = 0, most = 0, sum = 0; for (let i = 0; i < 1800; i++) { st.picture(() => { for (const p of m.pawns) p.intent.yaw += 0.01 * (p.id % 5 - 2) * (p.id ? 1 : 0.5); }); layer.update(st.f); const c = near.visible ? near.geometry.instanceCount : 0; most = Math.max(most, c); sum += c; for (let k = 0; k < n; k++) { const l = has(near, k) ? 1 : has(mid, k) ? 2 : 0; if (l && level[k] && l !== level[k]) { turns++; if (i - at[k] < 45) quick++; at[k] = i; } level[k] = l; } }
  ok(quick === 0, `thirty seconds of fifty people milling about: ${turns} changes of detail, ${quick} of them straight back again`); ok(most > 0 && most <= 9, `at most ${most} people in full detail, ${(sum / 1800).toFixed(1)} on average`); }
