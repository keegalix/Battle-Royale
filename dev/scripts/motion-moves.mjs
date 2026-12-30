// Every move of the body as rows of moments, from the side, the front or behind, at half speed. PART=walk|act|hands|rest  --out verification/motion-moves
import { film, flat, start } from './motion-lib.mjs';
const SIDE = [3.6, 1.1, 0], FRONT = [0.6, 1.2, -3.8], BACK = [1, 1.6, 3.8], THREE = [2.6, 1.3, -2.6];
const go = (gun, extra = '') => `at(flat[0], br.world.floor(flat[0], flat[1] + 0.6, flat[2], 0.3), flat[2], 0.6, -0.05); arm(${gun ? `'${gun}'` : 'null'}); br.me.stance = 'stand'; ${extra}`;
const walk = (mx, mz, s = false) => `i.mx = ${mx}; i.mz = ${mz}; i.sprint = ${s}`;
const PARTS = {
  walk: [
    ['walk, rifle, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1)]], from: 0.8, every: 0.07 }],
    ['walk, empty hands, side', { before: go(null), view: SIDE, moves: [[0, walk(0, 1)]], from: 0.8, every: 0.07 }],
    ['sprint, rifle, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1, true)]], from: 1, every: 0.055 }],
    ['sprint, pistol, front', { before: go('kestrel'), view: FRONT, moves: [[0, walk(0, 1, true)]], from: 1, every: 0.055 }],
    ['walk left, front', { before: go('falcon'), view: FRONT, moves: [[0, walk(-1, 0)]], from: 0.8, every: 0.07 }],
    ['walk backwards, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, -1)]], from: 0.8, every: 0.07 }],
    ['crouch walk, three quarters', { before: go('falcon', `br.me.stance = 'crouch';`), view: THREE, moves: [[0, walk(0, 1)]], from: 0.8, every: 0.09 }],
    ['start and stop, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1, true)], [0.7, walk(0, 0)]], every: 0.11 }],
  ],
  act: [
    ['roll, rifle, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1, true)], [0.6, `say({ k: 'roll' })`]], from: 0.55, every: 0.075 }],
    ['roll, empty hands, three quarters', { before: go(null), view: THREE, moves: [[0, walk(0, 1)], [0.5, `say({ k: 'roll' })`]], from: 0.45, every: 0.075 }],
    ['roll backwards, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, -1)], [0.4, `say({ k: 'roll' })`]], from: 0.35, every: 0.075 }],
    ['crouch and stand, side', { before: go('falcon'), view: SIDE, moves: [[0.05, `say({ k: 'stance', to: 'crouch' })`], [0.55, `say({ k: 'stance', to: 'stand' })`]], every: 0.09 }],
    ['lie down and crawl, side', { before: go('falcon'), view: SIDE, moves: [[0.05, `say({ k: 'stance', to: 'prone' })`], [0.8, walk(0, 1)]], every: 0.15 }],
    ['get up, side', { before: go('falcon', `br.me.stance = 'prone';`), view: SIDE, moves: [[0.05, `say({ k: 'stance', to: 'stand' })`]], every: 0.08 }],
    ['jump, running, side', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1)], [0.5, `say({ k: 'jump' })`]], from: 0.5, every: 0.09 }],
    ['turn on the spot, front', { before: go('falcon'), view: FRONT, moves: [[0, 'window.__s = setInterval(() => { br.me.intent.yaw += 0.03; }, 16)'], [1.1, 'clearInterval(window.__s)']], every: 0.12 }],
  ],
  hands: [
    ['blow, rifle, three quarters', { before: go('falcon'), view: THREE, moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 }],
    ['blow, pistol, three quarters', { before: go('kestrel'), view: THREE, moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 }],
    ['blow, fist, three quarters', { before: go(null), view: THREE, moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 }],
    ['reload, rifle, three quarters', { before: go('falcon'), view: [2.2, 1.4, -2], moves: [[0.05, `say({ k: 'reload' })`]], every: 0.19 }],
    ['shells, three quarters', { before: go('marsh', 'br.me.inv.weapons[0].mag = 2;'), view: [2.2, 1.4, -2], moves: [[0.05, `say({ k: 'reload' })`]], every: 0.12 }],
    ['bolt, three quarters', { before: go('goshawk'), view: [2.2, 1.4, -2], moves: [[0.05, 'i.aim = true'], [0.4, 'i.fire = true'], [0.5, 'i.fire = false']], from: 0.4, every: 0.11 }],
    ['burst from the hip, side', { before: go('sable'), view: SIDE, moves: [[0.05, 'i.fire = true'], [0.6, 'i.fire = false']], every: 0.07 }],
    ['throw, three quarters', { before: go(null, 'br.me.inv.throws.frag = 3;'), view: THREE, moves: [[0, `say({ k: 'hold', slot: 3 })`], [0.5, 'i.fire = true'], [0.7, 'i.fire = false']], from: 0.3, every: 0.08 }],
  ],
};
export default async api => { await start(api); api.log('flat', JSON.stringify(await flat(api))); await api.ev(`br.settings.firstPerson = br.rig.firstPerson = false; if (${+(process.env.SKIN ?? -1)} >= 0) br.me.skin = ${+(process.env.SKIN ?? 0)}; 0`); for (const p of (process.env.PART ?? 'walk,act,hands').split(',')) await film(api, p, PARTS[p]); };
