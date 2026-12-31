// The moves away from the ground, and the end: falling, parachute and landing, water, being hit, going down. Every joint, 144 and 60 pictures a second. `draw` also puts them on a sheet to look at.
import './motionDev.ts';
import type { Action, Pawn, WeaponInst } from '../src/shared/types.ts';
import { B } from '../src/render/models/people.ts';
import { rigOf } from '../src/render/characters.ts';
import { hurt } from '../src/sim/damage.ts';
import { ok } from './check.ts';
import { box, put, testMatch, testWorld } from './coreWorld.ts';
import { stageFor } from './motionStage.ts';
import { report, watcher } from './motionWatch.ts';
import type { Match } from '../src/sim/match.ts';
type Beat = [number, string, (p: Pawn, m: Match) => void]; interface Film { at: number; every: number; from?: number }
const drawing = process.argv.includes('draw'), only = process.argv.find(a => a.startsWith('only='))?.slice(5), Sheet = drawing ? (await import('./motionDraw.ts')).Sheet : null, sheet = Sheet ? new Sheet(12, 12, 150) : null; let rows = 0, turning = 0, nose = 0; const names: string[] = [];
const stick = (mx: number, mz: number, sprint = false) => (p: Pawn) => { p.intent.mx = mx; p.intent.mz = mz; p.intent.sprint = sprint; }, act = (...a: Action[]) => (p: Pawn) => p.intent.actions.push(...a);
const gun = (p: Pawn, id: WeaponInst['id'] | null) => { p.inv.weapons = [id ? { id, mag: 5, attach: {}, mode: 'auto' } : null, null, null]; p.held = id ? 0 : -1; };
const island = () => testWorld({ ground: (_x, z) => z < -8 ? Math.max(-6, (z + 8) * 0.4) : 0, water: () => -0.8, boxes: [box(0, 16, 6, 2, 0, 1), ...Array.from({ length: 10 }, (_, i) => box(-12, -i * 0.3, 3, 0.3, 0, 0.18 * (i + 1))), box(-12, -4.6, 3, 3.6, 0, 1.8)] });
function play(name: string, set: (p: Pawn, m: Match) => void, list: Beat[], secs: number, films: Film[], limits: [number, number, number][], end?: (p: Pawn) => void) {
  if (only && !name.includes(only)) return;
  for (const [fps, place, turn] of limits) { const m = testMatch(island()), p = m.pawns[0], w = watcher(fps); put(p, 0, 0, 0); put(m.pawns[1], 60, 0, 60); p.grounded = true; gun(p, 'falcon'); set(p, m); const st = stageFor(m.world, m, fps); let k = 0, what = 'start', jump = false; const n = Math.round(secs * fps);
    let D: Float32Array | null = null; if (sheet && fps === 144) st.scene.traverse(o => { const q = o as unknown as { geometry?: { attributes?: { position?: { count: number } } }; material: { onBeforeCompile(s: unknown): void } }; if (q.geometry?.attributes?.position?.count === 43332) { const u = { uniforms: {} as Record<string, { value: { image: { data: Float32Array } } }>, vertexShader: '', fragmentShader: '' }; q.material.onBeforeCompile(u); D = u.uniforms.rig.value.image.data; } });
    for (let i = 0; i < n; i++) { const t = i / fps; p.intent.yaw += turning / fps; p.intent.pitch += Math.max(-2 / fps, Math.min(2 / fps, nose - p.intent.pitch)); st.picture(() => { while (k < list.length && m.time >= list[k][0]) { what = list[k][1]; jump = what.startsWith('!'); list[k][2](p, m); k++; } }); if (jump) { w.restart(); jump = false; } if (t > 0.3) w.look(st, p, `${what} +${(m.time - (list[k - 1]?.[0] ?? 0)).toFixed(2)}`);
      if (D) films.forEach((f, r) => { const c = Math.round((t - f.at) / f.every); if (c >= 0 && c < 12 && i === Math.round((f.at + c * f.every) * fps)) { sheet!.n = (rows + r) * 12 + c; sheet!.cell(D!, 0, p.yaw, f.from ?? Math.PI / 2, p.state === 'ground' || p.state === 'dead' ? m.world.floor(p.pos.x, p.pos.y + 0.5, p.pos.z, 0.2) : p.state === 'chute' ? Math.max(p.pos.y - 0.9, 0) : p.pos.y - 0.9); } }); }
    report(w, `${fps} pictures/s, ${name}`, place, turn); if (fps === 144) end?.(p); }
  films.forEach((_, i) => names.push(`row ${rows + i}: ${name}`)); rows += films.length;
}
const L: [number, number, number][] = [[144, 0.055, 0.3], [60, 0.16, 0.65]];
play('swimming', p => { put(p, 0, 0, -4); }, [[0.3, 'into the water', stick(0, 1)], [6.5, 'stop', stick(0, 0)], [8, 'crawl', stick(0, 1, true)], [10, 'sideways', stick(1, 0)], [11, 'under', p => { nose = -0.9; p.intent.mz = 1; p.intent.mx = 0; p.intent.actions.push({ k: 'stance', to: 'crouch' }); }], [13, 'up', () => { nose = 0.3; }], [15, 'back to the shore', () => { nose = 0; turning = 2.6; }], [15 + Math.PI / 2.6, 'to the shore', () => { turning = 0; }]], 26, [{ at: 4.6, every: 0.12 }, { at: 7.2, every: 0.06 }, { at: 8.8, every: 0.09 }, { at: 11.6, every: 0.12 }], L);
play('falling and the parachute', (p, m) => { put(p, 0, 70, 190); p.state = 'freefall'; p.grounded = false; p.vel.y = -40; m.body[0].fell = 2; }, [[0.5, 'fall', stick(0, 1)], [0.9, 'parachute', act({ k: 'chute' })], [3, 'to the side', stick(1, 0.5)], [4, 'pull', stick(0, -1)]], 16, [{ at: 0.7, every: 0.07 }, { at: 6.3, every: 0.07 }], [[144, 0.065, 0.3], [60, 0.16, 0.65]] /* coming down at 5 m/s stops the feet dead */, p => ok(p.state === 'ground', `landed (${p.state})`));
for (const [name, s] of [['hit from the front', [0, -10]], ['hit from the right', [10, 0]], ['hit from behind', [0, 10]]] as const) play(name, (p, m) => { put(m.pawns[1], s[0], 0, s[1]); m.pawns[1].grounded = true; }, [[0.6, 'hit', (p, m) => hurt(m, p, 24, m.pawns[1].id, 'falcon')], [1.1, 'hit again', (p, m) => hurt(m, p, 24, m.pawns[1].id, 'falcon')]], 2, name.endsWith('front') ? [{ at: 0.58, every: 0.04 }] : [], L);
for (const [name, set, s] of [['down, standing, from the front', stick(0, 0), [0, -10]], ['down, standing, from behind', stick(0, 0), [0, 10]], ['down, sprinting', stick(0, 1, true), [10, 0]], ['down, crouched', act({ k: 'stance', to: 'crouch' }), [-10, 0]], ['down, lying', act({ k: 'stance', to: 'prone' }), [0, -10]]] as const) play(name, (p, m) => { put(m.pawns[1], s[0], 0, s[1]); m.pawns[1].grounded = true; }, [[0.1, 'before', set], [1.2, 'down', (p, m) => hurt(m, p, 400, m.pawns[1].id, 'falcon')]], 3, [{ at: 1.18, every: 0.09 }], L, p => ok(p.state === 'dead', 'is down'));
if (sheet) { sheet.save('/private/tmp/claude-501/s/383645665295/scratchpad/states.png'); console.log(names.join('\n')); } void B; void rigOf;
