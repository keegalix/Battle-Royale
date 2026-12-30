// All weapons from the side, detailed and plain, and the attachments.
import { studio, put, look, FLOOR } from './models-lib.mjs';
export default async api => {
  await studio(api); const { wait, shot, ev } = api, Y = FLOOR + 40;
  await ev('floorMesh.visible = false; 0');
  const grid = `(hi, ry, dy) => { const l = []; brModels.ALL_WEAPONS.forEach((id, i) => { const g = brModels.weaponParts(id, hi), x = (i % 3 - 1) * 1.25, y = ${Y} + (1.5 - Math.floor(i / 3)) * 0.5, C = id === 'bulldog' ? brModels.CYLINDER : [0, 0, 0]; const off = id === 'condor' ? 0.35 : brModels.WEAPON_SHAPE[id].hold === 'pistol' ? 0.05 : 0.13; const sh = (g2, c) => { const q = g2.clone().translate(c[0], c[1], c[2] + off); return q; }; l.push([sh(g.body, [0,0,0]), x, y, 0, 0, ry, 0], [sh(g.act, C), x, y, 0, 0, ry, 0]); if (g.mag) l.push([sh(g.mag, [0,0,0]), x, y, 0, 0, ry, 0]); }); return l; }`;
  await look(api, [0, Y, 6], [0, Y, 0], 19); await put(api, grid, true, -Math.PI / 2); await wait(400); await shot('side', 1600);
  await put(api, grid, true, Math.PI / 2 + 0.5); await wait(200); await shot('back', 1600); await put(api, grid, false, -Math.PI / 2 - 0.3); await wait(200); await shot('plain', 1600);
  await put(api, `() => Object.keys({ reddot: 1, scope2: 1, scope4: 1, scope8: 1, suppressor: 1, compensator: 1, extmag: 1, grip: 1 }).map((id, i) => [brModels.attachmentGeo(id), (i % 4 - 1.5) * 0.34, ${Y} + (i < 4 ? 0.09 : -0.12), 0, 0, -Math.PI / 2 - 0.6, 0])`); await look(api, [0, Y + 0.15, 2.2], [0, Y, 0], 24); await wait(200); await shot('fittings', 1400);
  api.log(await ev(`JSON.stringify(brModels.ALL_WEAPONS.map(id => { const n = g => g ? g.getAttribute('position').count / 3 : 0, a = brModels.weaponParts(id); return id + ' ' + (n(a.body) + n(a.act) + n(a.mag)) + '/' + n(brModels.weaponPlain(id)); }))`));
};
