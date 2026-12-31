// The run, judged by numbers and by eye: hips, chest, weapon and feet over whole strides at every pace and with everything in the hands. `draw` saves strips of one stride seen from the side, behind and the front.
import './motionDev.ts';
import { rigOf } from '../src/render/characters.ts';
import { B, OUTER, personGeo } from '../src/render/models/people.ts';
import { PLACE } from '../src/render/models/rig.ts';
import { worn } from '../src/render/models/units.ts';
import type { WeaponId } from '../src/shared/items.ts';
import type { Pawn } from '../src/shared/types.ts';
import { ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { stageFor } from './motionStage.ts';
export interface Kit { gun?: WeaponId | null; frag?: boolean; vest?: 0 | 1 | 2 | 3; pack?: 0 | 1 | 2 | 3 }
/** someone alone on a flat field with this in their hands, and the picture data of their bones */
export function runner(k: Kit, fps = 60) {
  const m = testMatch(testWorld(), { players: 2 } as never), p = m.pawns[0]; put(p, 0, 0, 0); p.grounded = true; put(m.pawns[1], 400, 0, 400); p.inv.weapons = [null, null, null]; p.held = -1;
  if (k.gun) { const slot = k.gun === 'kestrel' || k.gun === 'bulldog' ? 2 : 0; p.inv.weapons[slot] = { id: k.gun, mag: 5, attach: {}, mode: 'auto' }; p.held = slot; } if (k.frag) { p.inv.throws.frag = 3; p.held = 3; } if (k.vest) p.inv.vest = { id: `vest${k.vest}`, hp: 100 } as unknown as Pawn['inv']['vest']; if (k.pack) p.inv.pack = `pack${k.pack}` as Pawn['inv']['pack'];
  const st = stageFor(m.world, m, fps); let D: Float32Array | null = null; st.scene.traverse(o => { const q = o as unknown as { geometry?: { attributes?: { position?: { count: number } } }; material: { onBeforeCompile(s: unknown): void } }; if (!D && q.geometry?.attributes?.position?.count === 43332) { const u = { uniforms: {} as Record<string, { value: { image: { data: Float32Array } } }>, vertexShader: '', fragmentShader: '' }; q.material.onBeforeCompile(u); D = u.uniforms.rig.value.image.data; } });
  return { m, p, st, D: D! as Float32Array };
}
export type Run = ReturnType<typeof runner>;
// ---- numbers: arms against legs, hips and shoulders against each other, nothing in the vest
if (!process.argv.includes('draw') && process.argv[1].endsWith('motionRun.test.ts')) {
  const g = personGeo(true), P = g.getAttribute('position').array, Q = g.getAttribute('part').array, X = Array.from({ length: 6 }, () => Array<number>(6).fill(0)); // how deep the front of someone in the thickest vest is, by place on the chest: 8 cm squares
  { const q = runner({ vest: 3, pack: 3 }); q.st.picture(); const o = PLACE * 4, a = q.D[o + 4], b = q.D[o + 5]; for (let i = 0; i < P.length; i += 3) { const bone = Q[i + 1]; if (bone !== B.chest && bone !== B.outer || !worn(Q[i + 2], a, b)) continue; const z = -P[i + 2] * (bone === B.outer ? OUTER[3] : 1), x = Math.floor((P[i] + 0.24) / 0.08), y = Math.floor(P[i + 1] / 0.08); if (z > 0.05 && x >= 0 && x < 6 && y >= 0 && y < 6) X[y][x] = Math.max(X[y][x], z); } }
  for (const [name, k, carry] of [['empty hands', {}, false], ['empty hands, thickest vest', { vest: 3, pack: 3 }, false], ['pistol', { gun: 'kestrel' }, true], ['pistol, thickest vest', { gun: 'kestrel', vest: 3, pack: 3 }, true], ['SMG, thickest vest', { gun: 'wasp', vest: 3, pack: 3 }, true], ['rifle', { gun: 'falcon' }, true], ['rifle, thickest vest', { gun: 'falcon', vest: 3, pack: 3 }, true], ['shotgun, thickest vest', { gun: 'marsh', vest: 3, pack: 3 }, true], ['sniper, thickest vest', { gun: 'goshawk', vest: 3, pack: 3 }, true]] as [string, Kit, boolean][]) for (const sprint of [false, true]) {
    const q = runner(k), r = rigOf(0), M = r.m, go = () => { q.p.intent.mz = 1; q.p.intent.sprint = sprint; }; for (let i = 0; i < 200; i++) q.st.picture(go); let low = 9, high = 0, sum = 0, sumA = 0, sumL = 0, deep = 0, where = '', miss = 0, hipT = 0, chT = 0;
    for (let i = 0; i < 90; i++) { q.st.picture(go); const z = (b: number) => M[b * 12 + 11], y = M[7]; low = Math.min(low, y); high = Math.max(high, y); const arm = z(B.haR) - z(B.haL), leg = z(B.ftR) - z(B.ftL); sum += arm * leg; sumA += arm * arm; sumL += leg * leg; hipT = Math.max(hipT, Math.abs(Math.asin(M[1]))); chT = Math.max(chT, Math.abs(Math.asin(M[B.chest * 12 + 1]))); miss = Math.max(miss, r.miss);
      for (const h of [B.haR, B.haL]) for (const [hx, hy] of [[0, 0], [0, -0.06], [0, -0.11]]) { const a = h * 12, c = B.chest * 12, w0 = M[a] * hx + M[a + 1] * hy + M[a + 3] - M[c + 3], w1 = M[a + 4] * hx + M[a + 5] * hy + M[a + 7] - M[c + 7], w2 = M[a + 8] * hx + M[a + 9] * hy + M[a + 11] - M[c + 11], lx = M[c] * w0 + M[c + 4] * w1 + M[c + 8] * w2, ly = M[c + 1] * w0 + M[c + 5] * w1 + M[c + 9] * w2, lz = M[c + 2] * w0 + M[c + 6] * w1 + M[c + 10] * w2, cell = X[Math.floor(ly / 0.08)]?.[Math.floor((lx + 0.24) / 0.08)] ?? 0; if (lz < 0 && cell > 0 && k.vest && cell + lz > deep) { deep = cell + lz; where = `${h === B.haR ? 'right' : 'left'} at ${lx.toFixed(2)} ${ly.toFixed(2)}`; } } }
    const against = sum / Math.sqrt(sumA * sumL), free = !carry || k.gun === 'kestrel' && sprint; ok((!free || against < -0.6) && deep < 0.01 && miss < 0.015 && high - low > 0.03 && high - low < 0.11, `${sprint ? 'sprint' : 'jog'}, ${name}: hips rise and fall ${((high - low) * 100).toFixed(1)} cm and drop ${(hipT * 57.3).toFixed(0)}°, shoulders dip ${(chT * 57.3).toFixed(0)}°${free ? `, arms against legs ${against.toFixed(2)}` : `, hands within ${(miss * 100).toFixed(1)} cm of the weapon`}${k.vest ? `, hands in the vest by ${(deep * 100).toFixed(1)} cm ${where}` : ''}`);
  }
}
if (process.argv.includes('draw')) {
  const { Sheet } = await import('./motionDraw.ts'), out = process.argv[process.argv.indexOf('draw') + 1] ?? 'run', which = (process.argv[process.argv.indexOf('draw') + 2] ?? 'empty').split(','), near = process.argv.includes('near'), S = near ? 230 : 190;
  const KITS: Record<string, Kit> = { empty: {}, vest: { vest: 3, pack: 3 }, pistol: { gun: 'kestrel' }, smg: { gun: 'wasp' }, rifle: { gun: 'falcon' }, shotgun: { gun: 'marsh' }, sniper: { gun: 'goshawk' }, frag: { frag: true }, riflevest: { gun: 'falcon', vest: 3, pack: 3 }, pistolvest: { gun: 'kestrel', vest: 3, pack: 3 } };
  const GO: Record<string, (p: Pawn, i: number) => void> = { jog: p => { p.intent.mz = 1; }, sprint: p => { p.intent.mz = 1; p.intent.sprint = true; }, slow: p => { p.intent.mz = 0.45; }, back: p => { p.intent.mz = -1; }, left: p => { p.intent.mx = -1; }, slant: p => { p.intent.mx = 0.7; p.intent.mz = 0.7; } };
  const paces = (process.argv[process.argv.indexOf('draw') + 3] ?? 'jog,sprint').split(','), views = (process.argv[process.argv.indexOf('draw') + 4] ?? 'side,behind').split(','), n = 8, sh = new Sheet(n, which.length * paces.length * views.length, S), FROM: Record<string, number> = { side: Math.PI / 2, behind: 0.12, front: Math.PI - 0.35, three: 0.8 };
  for (const w of which) for (const pace of paces) for (const v of views) { const k = KITS[w], q = runner(k), r = rigOf(0); for (let i = 0; i < 100; i++) q.st.picture(() => GO[pace](q.p, i)); let next = 0, was = r.phase; for (let i = 0; i < 200 && was <= r.phase; i++) { was = r.phase; q.st.picture(() => GO[pace](q.p, i)); }
    const cells: number[] = []; for (let i = 0; next < n && i < 400; i++) { if (r.phase >= next / n && !(next === 0 && r.phase > 0.5)) { sh.cell(q.D, 0, q.p.yaw, FROM[v], 0, { near, gun: k.gun ? r.gun : undefined, id: k.gun ?? undefined }); cells.push(r.phase); next++; } q.st.picture(() => GO[pace](q.p, i)); } while (cells.length < n) { sh.n++; cells.push(0); } }
  sh.save(`/private/tmp/claude-501/s/383645665295/scratchpad/${out}.png`);
}
