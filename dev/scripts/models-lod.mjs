// The three details of people side by side, drawn with the game's own shader: units, gear, moves, and at the distances they are for. PICS=units-mid,moves-far picks
import { studio, look, FLOOR as F } from './models-lib.mjs';
export default async api => {
  await studio(api); const { wait, shot, ev } = api, Y = Math.PI, only = process.env.PICS?.split(','), want = n => !only || only.includes(n);
  const draw = sets => ev(`(() => { for (const o of window.__lod ?? []) br.stage.scene.remove(o); window.__lod = ${JSON.stringify(sets)}.map(([d, l]) => { const m = brModels.CROWD(l.map(f => ({ ...f, y: ${F} + (f.y ?? 0) })), d); br.stage.scene.add(m); return m; }); })(); 0`);
  const row = (z, gear, yaw, from = 0) => Array.from({ length: 6 }, (_, i) => ({ x: (i - 2.5) * 1.05, z, skin: from + i, gear, yaw }));
  await look(api, [0, F + 2.6, 7.4], [0, F + 0.75, -0.6], 40);
  for (const d of ['mid', 'far']) for (const [n, gear, yaw, from] of [['a', 0, Y + 0.3, 0], ['b', 0, Y + 0.3, 6], ['a-gear', 2, Y + 0.3, 0], ['b-gear', 3, Y + 0.3, 6], ['a-back', 3, 0.3, 0], ['b-back', 1, 0.3, 6]]) { const name = `units-${d}-${n}`; if (!want(name) && !want('units')) continue; await draw([[d, row(0.6, gear, yaw, from)], ['near', row(-1.6, gear, yaw, from)]]); await wait(350); await shot(name, 1700); }
  const moves = [{ stance: 'crouch' }, { stance: 'prone' }, { move: { k: 'roll', t: 0.2, total: 0.7, yaw: 1.2, rise: 0 } }, { move: { k: 'roll', t: 0.4, total: 0.7, yaw: 1.2, rise: 0 } }, { state: 'freefall', y: 0.9, grounded: false }, { state: 'swim', y: 0.6 }];
  for (const d of ['mid', 'far']) for (const [n, cam] of [['side', [0, F + 2.6, 7.4]], ['high', [3.5, F + 6, 4.5]]]) { const name = `moves-${d}-${n}`; if (!want(name) && !want('moves')) continue; await look(api, cam, [0, F + 0.6, -0.6], 40); const l = z => moves.map((m, i) => ({ x: (i - 2.5) * 1.35, z, skin: [0, 3, 7, 5, 2, 9][i], gear: i % 4, yaw: 1.2, ...m })); await draw([[d, l(0.8)], ['near', l(-1.6)]]); await wait(350); await shot(name, 1700); }
  // where one takes over from the other: left near, right the simpler one
  const pair = (d, z, n) => [['near', Array.from({ length: n }, (_, i) => ({ x: -(n - i) * 1.1, z, skin: i * 2, gear: i % 4, yaw: Y }))], [d, Array.from({ length: n }, (_, i) => ({ x: (i + 1) * 1.1, z, skin: i * 2, gear: i % 4, yaw: Y }))]];
  for (const [n, d, dist, fov] of [['at-30', 'mid', 30, 60], ['at-110', 'far', 110, 60], ['at-300', 'far', 300, 60], ['scope-500', 'mid', 500, 8.2], ['scope-300-far', 'far', 300, 8.2]]) { if (!want(n)) continue; await look(api, [0, F + 1.7, 0], [0, F + 1.1, -dist], fov); await draw(pair(d, -dist, 5)); await wait(350); await shot(n, 1700); }
};
