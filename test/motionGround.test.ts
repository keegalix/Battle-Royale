// Is the body really on the ground? The lowest point of the drawn figure (its middle model) while rolling, crouching, lying, standing. It may neither float nor sink.
import './motionDev.ts';
import { ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { stageFor } from './motionStage.ts';
import { personGeo } from '../src/render/models/people.ts';
import { ROW, PLACE } from '../src/render/models/rig.ts';
import type { Pawn } from '../src/shared/types.ts';
const g = personGeo('mid'), P = g.getAttribute('position').array, Q = g.getAttribute('part').array, show = process.argv.includes('show');
for (const [name, before, act, from, to, high, low] of [
  ['roll', (p: Pawn) => { p.intent.mz = 1; }, (p: Pawn) => p.intent.actions.push({ k: 'roll' }), 0.12, 0.8, 0.07, 0.07],
  ['roll backwards', (p: Pawn) => { p.intent.mz = -1; }, (p: Pawn) => p.intent.actions.push({ k: 'roll' }), 0.12, 0.8, 0.07, 0.07],
  ['crouch', () => {}, (p: Pawn) => p.intent.actions.push({ k: 'stance', to: 'crouch' }), 0, 1, 0.03, 0.05],
  ['lie down', () => {}, (p: Pawn) => p.intent.actions.push({ k: 'stance', to: 'prone' }), 0, 1.2, 0.05, 0.08],
  ['run', (p: Pawn) => { p.intent.mz = 1; }, () => {}, 0, 1, 0.12 /* both feet leave the ground */, 0.05],
] as const) {
  const m = testMatch(testWorld(), { players: 2 } as never), p = m.pawns[0]; put(p, 0, 0, 0); p.grounded = true; p.inv.weapons[0] = { id: 'falcon', mag: 5, attach: {}, mode: 'auto' }; p.held = 0; put(m.pawns[1], 40, 0, 40);
  const st = stageFor(m.world, m, 60), tex = (() => { let t: { uniform?: unknown; image: { data: Float32Array } } | null = null; st.scene.traverse(o => { const q = o as unknown as { material?: { onBeforeCompile?: (s: unknown) => void; customProgramCacheKey?: () => string } }; if (!t && (o as unknown as { geometry?: { attributes?: { position?: { count: number } } } }).geometry?.attributes?.position?.count === 43152 && q.material?.customProgramCacheKey?.() === 'rig') { const s = { uniforms: {} as Record<string, { value: never }>, vertexShader: '', fragmentShader: '' }; q.material.onBeforeCompile!(s); if (s.uniforms.rig) t = s.uniforms.rig.value; } }); return t!; })();
  for (let i = 0; i < 40; i++) st.picture(() => before(p)); const which = new Map<number, number>(); let up = -9, down = 9, atUp = 0, atDown = 0; act(p); const row: string[] = [];
  for (let i = 0; i < to * 60; i++) { st.picture(() => before(p)); const D = tex.image.data; let y = 9; for (let k = 0; k < P.length; k += 3) { if (Q[k + 2] > 0) continue; const b = Q[k + 1] * 12 + 4; const h = D[b] * P[k] + D[b + 1] * P[k + 1] + D[b + 2] * P[k + 2] + D[b + 3]; if (h < (which.get(Q[k + 1]) ?? 9)) which.set(Q[k + 1], h); y = Math.min(y, h); } y += D[PLACE * 4 + 1]; if (i % 3 === 0) row.push(`${(i / 60).toFixed(2)}:${(y * 100).toFixed(0)}`); if (i / 60 < from || i / 60 > 0.7) continue; if (y > up) { up = y; atUp = i / 60; } if (y < down) { down = y; atDown = i / 60; } }
  void ROW; ok(up < high && down > -low, `${name}: lowest point between ${(down * 100).toFixed(1)} cm (at ${atDown.toFixed(2)} s) and ${(up * 100).toFixed(1)} cm (at ${atUp.toFixed(2)} s) over the ground`); if (show) console.log('    ', row.join(' '), '\n      lowest by bone', [...which].filter(q => q[1] < 0).map(q => `${q[0]}:${(q[1] * 100).toFixed(1)}`).join(' '));
}
if (process.argv.includes('draw')) { // two rows for each roll, from the side: every fourth picture
  const { Sheet } = await import('./motionDraw.ts'), s = new Sheet(13, 2);
  for (const dir of [1, -1]) { const m = testMatch(testWorld(), { players: 2 } as never), p = m.pawns[0]; put(p, 0, 0, 0); p.grounded = true; p.inv.weapons[0] = { id: 'falcon', mag: 5, attach: {}, mode: 'auto' }; p.held = 0; put(m.pawns[1], 40, 0, 40); const st = stageFor(m.world, m, 60); let D: Float32Array | null = null; st.scene.traverse(o => { const q = o as unknown as { geometry?: { attributes?: { position?: { count: number } } }; material: { onBeforeCompile(s: unknown): void } }; if (q.geometry?.attributes?.position?.count === 43152) { const u = { uniforms: {} as Record<string, { value: { image: { data: Float32Array } } }>, vertexShader: '', fragmentShader: '' }; q.material.onBeforeCompile(u); D = u.uniforms.rig.value.image.data; } });
    for (let i = 0; i < 40; i++) st.picture(() => { p.intent.mz = dir; }); p.intent.actions.push({ k: 'roll' }); for (let i = 0; i < 52; i++) { st.picture(() => { p.intent.mz = dir; }); if (i % 4 === 0) s.cell(D!, 0, p.yaw); } }
  s.save('/private/tmp/claude-501/s/383645665295/scratchpad/roll.png');
}
