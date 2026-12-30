// First person, every move of the hands as rows of moments. PART=guns|work  --out verification/motion-eyes
import { film, flat, start } from './motion-lib.mjs';
const go = (gun, extra = '') => `at(flat[0], br.world.floor(flat[0], flat[1] + 0.6, flat[2], 0.3), flat[2], 0.6, -0.03); arm(${gun ? `'${gun}'` : 'null'}); br.me.stance = 'stand'; ${extra}`, walk = (mx, mz, s = false) => `i.mx = ${mx}; i.mz = ${mz}; i.sprint = ${s}`, eye = o => ({ view: 'eye', ...o });
const PARTS = {
  guns: [
    ['falcon, reload', eye({ before: go('falcon'), moves: [[0.05, `say({ k: 'reload' })`]], every: 0.2 })],
    ['kestrel, reload', eye({ before: go('kestrel'), moves: [[0.05, `say({ k: 'reload' })`]], every: 0.17 })],
    ['marsh, shells', eye({ before: go('marsh', 'br.me.inv.weapons[0].mag = 3;'), moves: [[0.05, `say({ k: 'reload' })`]], every: 0.12 })],
    ['bulldog, reload', eye({ before: go('bulldog', 'br.me.inv.weapons[2].mag = 1;'), moves: [[0.05, `say({ k: 'reload' })`]], every: 0.22 })],
    ['goshawk, shot and bolt', eye({ before: go('goshawk'), moves: [[0.05, 'i.fire = true'], [0.15, 'i.fire = false']], every: 0.12 })],
    ['falcon, aim and fire', eye({ before: go('falcon', `arm('falcon', { sight: 'reddot' });`), moves: [[0.05, 'i.aim = true'], [0.45, 'i.fire = true'], [0.8, 'i.fire = false']], every: 0.08 })],
    ['sable, from the hip', eye({ before: go('sable'), moves: [[0.05, 'i.fire = true'], [0.6, 'i.fire = false']], every: 0.06 })],
  ],
  work: [
    ['walk', eye({ before: go('falcon'), moves: [[0, walk(0, 1)]], from: 0.8, every: 0.08 })],
    ['sprint', eye({ before: go('falcon'), moves: [[0, walk(0, 1, true)]], from: 0.3, every: 0.08 })],
    ['roll', eye({ before: go('falcon'), moves: [[0, walk(0, 1)], [0.3, `say({ k: 'roll' })`]], from: 0.3, every: 0.075 })],
    ['blow, rifle', eye({ before: go('falcon'), moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 })],
    ['blow, pistol', eye({ before: go('kestrel'), moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 })],
    ['blow, fist', eye({ before: go(null), moves: [[0.05, `say({ k: 'melee' })`]], every: 0.05 })],
    ['jump', eye({ before: go('falcon'), moves: [[0.05, `say({ k: 'jump' })`]], every: 0.09 })],
    ['throw', eye({ before: go(null, 'br.me.inv.throws.frag = 3;'), moves: [[0, `say({ k: 'hold', slot: 3 })`], [0.5, 'i.fire = true'], [0.6, 'i.fire = false']], from: 0.3, every: 0.08 })],
  ],
};
export default async api => { await start(api); await flat(api); await api.ev(`br.settings.firstPerson = br.rig.firstPerson = true; 0`); for (const p of (process.env.PART ?? 'guns').split(',')) await film(api, p, PARTS[p], { ratio: 0.8 }); };
