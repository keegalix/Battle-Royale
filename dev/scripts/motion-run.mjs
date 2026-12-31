// Running, looked at from all sides with everything in the hands. PART=behind|side|front|change|gear (rows of moments over one stride) or PART=live (a recording from the game camera: jog, sprint, turns, stop, with each kind of weapon; SLOW=0.25 for a quarter of the speed). --out verification/motion-run
import { film, flat, start } from './motion-lib.mjs';
const SIDE = [3.6, 1.1, 0], FRONT = [-1.1, 1.3, -3.8], BACK = [0.75, 2, 4.2];
const go = (gun, vest = 0, extra = '') => `at(flat[0], br.world.floor(flat[0], flat[1] + 0.6, flat[2], 0.3), flat[2], 0.6, -0.05); arm(${gun && gun !== 'frag' ? `'${gun}'` : 'null'}); br.me.stance = 'stand'; br.me.inv.vest = ${vest ? `{ id: 'vest${vest}', hp: 100 }` : 'null'}; br.me.inv.pack = ${vest ? `'pack${vest}'` : 'null'}; ${gun === 'frag' ? 'br.me.inv.throws.frag = 3; br.me.held = 3;' : ''} ${extra}`;
const walk = (mx, mz, s = false) => `i.mx = ${mx}; i.mz = ${mz}; i.sprint = ${s}`, ALL = [[null, 'empty hands'], ['kestrel', 'pistol'], ['wasp', 'SMG'], ['falcon', 'rifle'], ['marsh', 'shotgun'], ['goshawk', 'sniper'], ['frag', 'grenade']];
const strides = (view, list, vest = 0) => list.flatMap(([g, n]) => [[`jog, ${n}`, { before: go(g, vest), view, moves: [[0, walk(0, 1)]], from: 0.8, every: 0.06 }], [`sprint, ${n}`, { before: go(g, vest), view, moves: [[0, walk(0, 1, true)]], from: 1, every: 0.055 }]]);
const turning = (s, r) => `i.mx = 0; i.mz = 1; i.sprint = ${s}; clearInterval(window.__s); window.__s = setInterval(() => { br.me.intent.yaw += ${r} * br.speed; }, 16)`, still = 'clearInterval(window.__s); i.mx = i.mz = 0; i.sprint = false';
const PARTS = {
  behind: strides(BACK, [ALL[0], ALL[1], ALL[3], ALL[5]]), behind2: strides(BACK, [ALL[2], ALL[4], ALL[6]]), side: strides(SIDE, [ALL[0], ALL[1], ALL[3], ALL[5]]), front: strides(FRONT, [ALL[0], ALL[1], ALL[3], ALL[6]]), gear: strides(FRONT, [ALL[0], ALL[1], ALL[3]], 3).concat(strides(BACK, [ALL[0], ALL[3]], 3)),
  change: [
    ['sprint and stop, empty hands', { before: go(null), view: SIDE, moves: [[0, walk(0, 1, true)], [1, still]], from: 0.95, every: 0.07 }], ['jog and stop, rifle', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1)], [1, still]], from: 0.95, every: 0.07 }], ['start to sprint, rifle', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, 1, true)]], every: 0.07 }],
    ['sprint, hard turn, empty hands', { before: go(null), view: BACK, moves: [[0, walk(0, 1, true)], [0.8, turning(true, 0.05)], [1.5, still]], from: 0.8, every: 0.07 }], ['strafe, rifle', { before: go('falcon'), view: BACK, moves: [[0, walk(1, 0)]], from: 0.8, every: 0.06 }], ['backwards, rifle', { before: go('falcon'), view: SIDE, moves: [[0, walk(0, -1)]], from: 0.8, every: 0.06 }], ['slow walk, empty hands', { before: go(null), view: SIDE, moves: [[0, walk(0, 0.4)]], from: 0.8, every: 0.09 }],
  ],
  eyes: ALL.flatMap(([g, n]) => [[`first person, jog, ${n}`, { before: go(g) + 'br.settings.firstPerson = br.rig.firstPerson = true;', view: 'eye', moves: [[0, walk(0, 1)]], from: 0.8, every: 0.06 }], [`first person, sprint, ${n}`, { before: go(g) + 'br.settings.firstPerson = br.rig.firstPerson = true;', view: 'eye', moves: [[0, walk(0, 1, true)]], from: 1, every: 0.055 }]]).filter((_, i) => i < 8 || i > 11),
};
export default async api => {
  await start(api); await flat(api); await api.ev(`br.settings.firstPerson = br.rig.firstPerson = false; br.me.skin = ${+(process.env.SKIN ?? 0)}; 0`); const slow = +(process.env.SLOW ?? 1);
  for (const p of (process.env.PART ?? 'behind').split(',')) {
    if (p !== 'live') { await film(api, p, PARTS[p]); continue; }
    for (const [g, n] of (process.env.WITH ?? ',falcon').split(',').map(q => ALL.find(a => (a[0] ?? '') === q))) { await api.ev(go(g, +(process.env.VEST ?? 0)) + '; 0'); await api.wait(700); const act = async (code, s) => { await api.ev(`(() => { const i = br.me.intent; ${code} })(); 0`); await api.wait(s * 1000 / slow); };
      await api.record(`live-${g ?? 'empty'}${slow < 1 ? '-slow' : ''}`, async () => { await api.ev(`br.speed = ${slow}; 0`); await act(walk(0, 1), 1.6); await act(walk(0, 1, true), 1.8); await act(turning(true, 0.045), 0.9); await act('clearInterval(window.__s)', 0.5); await act(still, 0.8); await act(walk(1, 0), 0.7); await act(walk(0, -1), 0.8); await act(still, 0.5); await api.ev('br.speed = 1; 0'); }, 24); api.log(n); }
  }
};
