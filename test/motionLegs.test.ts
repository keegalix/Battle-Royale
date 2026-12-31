// Legs under the body, whatever happens: a match at eight times the speed, pictures of a tenth of a second, people put somewhere else, someone else followed. Every foot is looked at in every picture.
import './motionDev.ts';
import { ok } from './check.ts';
import { put, testMatch, testWorld } from './coreWorld.ts';
import { stageFor } from './motionStage.ts';
import { B, DIM } from '../src/render/models/people.ts';
import { PLACE, ROW } from '../src/render/models/rig.ts';
const draw = process.argv.includes('draw') ? new (await import('./motionDraw.ts')).Sheet(10, 4) : null;
const LEG = DIM.thigh + DIM.shin, show = process.argv.includes('show');
/** pictures: how many simulation steps each one covers */
function run(name: string, steps: (i: number) => number, event: (i: number, m: ReturnType<typeof testMatch>, st: ReturnType<typeof stageFor>) => void, limit: number) {
  const m = testMatch(testWorld(), { players: 4 } as never), p = m.pawns[0]; m.pawns.forEach((q, i) => { put(q, i * 3, 0, 0); q.grounded = true; q.inv.weapons[0] = { id: 'falcon', mag: 5, attach: {}, mode: 'auto' }; q.held = 0; });
  const st = stageFor(m.world, m, 60); let t: { image: { data: Float32Array } } | null = null; st.scene.traverse(o => { const q = o as unknown as { geometry?: { attributes?: { position?: { count: number } } }; material: { onBeforeCompile(s: unknown): void } }; if (q.geometry?.attributes?.position?.count === 43152) { const s = { uniforms: {} as Record<string, { value: never }>, vertexShader: '', fragmentShader: '' }; q.material.onBeforeCompile(s); t = s.uniforms.rig.value; } });
  const D = t!.image.data; const since = [99, 99, 99, 99], sig = [0, 0, 0, 0]; let worst = 0, wide = 0, long = 0, at = '', bad = 0, seen = 0;
  for (let i = 0; i < 900; i++) { const phase = Math.floor(i / 60) % 8; event(i, m, st); const n = steps(i); st.pictureOf(n, () => { for (const q of m.pawns) { const I = q.intent; I.mz = phase === 3 ? 0 : phase === 5 ? -1 : 1; I.mx = phase === 2 ? 1 : phase === 6 ? -0.6 : 0; I.sprint = phase === 1 || phase === 4; I.yaw += phase === 4 ? 0.05 : 0.012; if (Math.abs(q.pos.x) > 60 || Math.abs(q.pos.z) > 60) put(q, 0, 0, 0); } });
    if (draw && name === 'normal speed') { const cells = [[3, 374], [0, 278]].find(([, a]) => i >= a && i < a + 20 && (i - a) % 2 === 0); if (cells) { const q = m.pawns[cells[0]]; draw.n = (cells[0] ? 0 : 20) + (i - cells[1]) / 2; draw.cell(D, q.id, q.yaw); draw.n += 9; draw.cell(D, q.id, q.yaw, 0); } }
    for (const q of m.pawns) { if (q.state !== 'ground' || !q.grounded || q.move.k !== 'none' || q.stance !== 'stand') { since[q.id] = 0; continue; } if ((since[q.id] += n) < 20) continue; /* a third of a second to get up out of a seat */ const o = q.id * ROW * 4; { let g = 0; for (let k = 0; k < 180; k++) g += D[o + k] * (k + 1); if (g === sig[q.id]) continue; sig[q.id] = g; } /* outside the picture: not worked out */ const J = (b: number, a: number) => D[o + b * 12 + a * 4 + 3]; void PLACE; seen++;
      for (const [th, ft] of [[B.thR, B.ftR], [B.thL, B.ftL]]) { const x = J(ft, 0) - J(th, 0), y = J(ft, 1) - J(th, 1), z = J(ft, 2) - J(th, 2), l = Math.hypot(x, y, z), a = Math.acos(Math.min(1, -y / l)), side = Math.hypot(x, z); if (!(l < LEG + 0.01)) long++; /* a leg folded under the body, with the heel thrown up at a run, may lean further than a straight one: it is not flung out */ if (a > limit + 0.35 * Math.max(0, Math.min(1, (0.62 - l) / 0.25))) bad++; if (side > wide) wide = side; if (a > worst) { worst = a; at = `picture ${i}, person ${q.id}, part ${phase}`; if (show) console.log(i, q.id, phase, (a*57.3).toFixed(0), 'horizontal', Math.hypot(x, z).toFixed(2), 'down', (-y).toFixed(2), 'speed', Math.hypot(q.vel.x, q.vel.z).toFixed(1), 'foot over ground', (J(ft, 1)).toFixed(2)); } } } }
  ok(!long && !bad && seen > 900, `${name}: a leg leans at most ${(worst * 57.3).toFixed(0)}° from upright (${at}), its foot at most ${wide.toFixed(2)} m to the side of the hip, never longer than its bones; ${bad} over ${(limit * 57.3).toFixed(0)}°, ${long} too long, of ${seen}`); if (show) console.log(worst);
}
/** 56 degrees */ const MOST = 0.98;
run('normal speed', () => 1, () => {}, MOST);
run('eight times the speed', () => 8, () => {}, MOST);
run('now and then a picture of a tenth of a second', i => i % 17 === 0 ? 6 : 1, () => {}, MOST);
run('only pictures of a tenth of a second', () => 6, () => {}, MOST);
run('put somewhere else, near and far', () => 1, (i, m) => { if (i % 90 === 45) put(m.pawns[i % 4], (i % 7) - 3, 0, (i % 11) - 5); if (i % 50 === 20) { const q = m.pawns[(i / 10) % 4 | 0]; put(q, q.pos.x + 0.9, 0, q.pos.z + 0.5); } }, MOST);
run('someone else is followed', i => i % 3 ? 1 : 8, (i, m, st) => { if (i % 80 === 40) (st.f as unknown as { me: unknown }).me = m.pawns[(i / 80 | 0) % 4]; }, MOST);
run('out of a car', () => 1, (i, m) => { const q = m.pawns[i % 4]; if (i % 60 === 30) { q.state = 'vehicle'; q.vehicle = -1; } for (const k of m.pawns) if (k.state === 'vehicle' && i % 60 === 50) { put(k, k.pos.x + 1.6, 0, k.pos.z + 0.4); k.state = 'ground'; k.grounded = true; } }, MOST);
draw?.save('/private/tmp/claude-501/s/383645665295/scratchpad/legs.png');
