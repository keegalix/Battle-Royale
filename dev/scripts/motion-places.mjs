// What the other films lack, in the real island: downhill, stairs, climbing, water, parachute, being hit, going down. --out verification/motion-places
import { film, flat, start } from './motion-lib.mjs';
const SIDE = [3.6, 1.1, 0], put = (p, extra = '') => `br.world && at(${p[0]}, ${p[1]}, ${p[2]}, ${p[3]}, -0.1); arm('falcon', { sight: 'scope4' }); Object.assign(br.me.inv, { vest: { id: 'vest2', count: 1, hp: 100 }, helmet: { id: 'helmet2', count: 1, hp: 100 }, pack: 'pack2' }); br.me.stance = 'stand'; ${extra}`;
const DOWN = [-30.98, 6.41, 80.25, 0], SHORE = [12.47, 6.12, -27.33, 0.785], STAIRS = JSON.parse(process.env.STAIRS || 'null');
export default async api => { await start(api); await flat(api); const F = await api.ev('flat'), C = [F[0], F[1], F[2], 0.6];
  const hit = (n, k) => `const q = br.match.pawns[1]; q.pos.x = p.pos.x - Math.sin(p.yaw) * ${k}; q.pos.z = p.pos.z - Math.cos(p.yaw) * ${k}; q.pos.y = p.pos.y - 30; p.lastHurtBy = q.id; p.lastHurt = br.match.time; ${n ? `p.health = 0; p.state = 'dead'; p.diedAt = br.match.time; p.vel.x = p.vel.z = 0; { const i = structuredClone(p.inv); i.weapons = [null, null, null]; i.vest = i.helmet = i.pack = null; p.inv = i; p.held = -1; }` : ''}`;
  const all = [
    ['walk downhill, side', { before: put(DOWN), view: SIDE, moves: [[0, 'i.mz = 1']], from: 0.8, every: 0.07 }],
    ['sprint downhill, side', { before: put(DOWN), view: SIDE, moves: [[0, 'i.mz = 1; i.sprint = true']], from: 1, every: 0.055 }],
    ['into the water and swim, side', { before: put(SHORE), view: [4.4, 1.6, 0], moves: [[0, 'i.mz = 1']], from: 1, every: 0.45 }],
    ['swim, three quarters', { before: put(SHORE), view: [2.8, 1.7, -2.8], look: 0.1, moves: [[0, 'i.mz = 1']], from: 7, every: 0.1 }],
    ['parachute and landing, side', { before: put(C, `br.me.pos.y += 14; br.me.prev.y = br.me.pos.y; br.me.state = 'chute'; br.me.grounded = false; br.me.vel.y = -5`), settle: 900, view: [6, 1.2, 0], look: 1.2, moves: [[0, 'i.mz = -1']], from: 1, every: 0.16 }],
    ['hit from the front, side', { before: put(C), view: SIDE, moves: [[0.05, hit(0, 9)]], every: 0.04 }],
    ['down while sprinting, side', { before: put(C), view: SIDE, moves: [[0, 'i.mz = 1; i.sprint = true'], [0.9, hit(1, -9)]], from: 0.85, every: 0.09 }],
    ['down from the front, three quarters', { before: put(C), view: [2.6, 1.3, -2.6], moves: [[0.1, hit(1, 9)]], from: 0.08, every: 0.09 }],
  ]; if (STAIRS) all.splice(2, 0, ['stairs up, behind', { before: put(STAIRS), view: [0.5, 1.5, 2.2], moves: [[0, 'i.mz = 0.6']], from: 0.2, every: 0.12 }]);
  const rows = process.env.ONLY ? all.filter(r => new RegExp(process.env.ONLY).test(r[0])) : all; await film(api, process.env.ONLY ? 'some' : 'places', rows); };
