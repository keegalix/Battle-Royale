// The twelve units in a row: front and back, bare and in looted gear, by day and at night, and close up.
import { studio, people, look, gun, gear, FLOOR as F } from './models-lib.mjs';
export default async api => {
  await studio(api); const { wait, shot, ev } = api; await ev('br.stage.scene.traverse(o => { if (o.isPoints) o.visible = false; }); 0');
  const row = (yaw, level) => Array.from({ length: 12 }, (_, i) => [i, { skin: i + (level < 0 ? 12 : 0), x: (i % 6 - 2.5) * 0.95, z: i < 6 ? 0 : 0, y: i < 6 ? 0 : -500, yaw, held: 0, inv: { weapons: [gun(['falcon', 'hornet', 'hornet', 'falcon', 'hornet', 'sable'][i % 6]), null, null], ...(level > 0 ? gear(level, level, 0) : {}) } }]);
  const six = (yaw, level, from) => row(yaw, level).map(([i, f]) => [i, { ...f, y: Math.floor(i / 6) === from ? 0 : -500 }]);
  await look(api, [0, F + 1.35, 6.4], [0, F + 0.98, 0], 36); const Y = Math.PI;
  const pics = [['front-a', Y + 0.25, 0, 0], ['front-b', Y + 0.25, 0, 1], ['back-a', 0.25, 0, 0], ['back-b', 0.25, 0, 1], ['gear2-a', Y + 0.25, 2, 0], ['gear2-b', Y + 0.25, 2, 1], ['gear3-a', Y + 0.4, 3, 0], ['gear3-b', Y + 0.4, 3, 1], ['gear1-a', Y - 0.3, 1, 0], ['gear1-b', Y - 0.3, 1, 1]], only = process.env.PICS?.split(',');
  for (const [n, yaw, lv, from] of pics) { if (only && !only.includes(n)) continue; await people(api, six(yaw, lv, from)); await wait(500); await shot(n, 1600); }
  if (!only || only.includes('close')) for (let u = 0; u < 12; u += 4) { await look(api, [0, F + 1.6, 2.3], [0, F + 1.42, 0], 32); await people(api, Array.from({ length: 4 }, (_, k) => [k, { skin: u + k, x: (k - 1.5) * 0.62, yaw: Y + 0.3, held: 0, inv: { weapons: [gun('falcon'), null, null] } }])); await wait(500); await shot('close-' + u, 1600); await people(api, Array.from({ length: 4 }, (_, k) => [k, { skin: u + k, x: (k - 1.5) * 0.62, yaw: Y + 0.3, held: 0, inv: { weapons: [gun('falcon'), null, null], ...gear(2, 1 + k % 3, 0) } }])); await wait(500); await shot('close-helmet-' + u, 1600); }
  await look(api, [0, F + 1.35, 6.4], [0, F + 0.98, 0], 36); if (only) return; await ev('br.match.hour = 23; 0'); await people(api, six(Y + 0.25, 0, 0)); await wait(500); await shot('night', 1600);
};
