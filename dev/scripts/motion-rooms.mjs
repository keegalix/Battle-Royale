// The player from over the shoulder on the stairs, in rooms and with the back to a wall, in every type of building: is the person in the drawn picture, solid and large enough to recognise? --out verification/motion-rooms
import { start, cell, save, person } from './motion-lib.mjs';
export default async api => {
  const { ev, wait, log } = api; await start(api); await ev(`arm('falcon'); br.rig.firstPerson = br.settings.firstPerson = false; for (const d of br.world.doors) br.world.setDoor(d.id, true); 0`);
  const spots = await ev(`(() => { const out = [], w = br.world; for (const t of [...new Set(w.buildings.map(b => b.type))]) { const b = w.buildings.find(b => b.type === t), face = (a, c) => Math.atan2(-(c.x - a.x), -(c.z - a.z)), inn = b.nav.filter(n => !n.outside); if (!inn.length) continue;
    const s = inn.find(n => n.links.some(l => b.nav[l] && Math.abs(b.nav[l].y - n.y) > 0.5)), r = inn[inn.length - 1]; if (s) { const up = s.links.map(l => b.nav[l]).filter(n => Math.abs(n.y - s.y) > 0.5).map(n => face(s, n))[0]; out.push([t + ' stairs', s.x, s.y, s.z, up]); } out.push([t + ' room', r.x, r.y, r.z, 1]);
    // the back against a wall: from the middle of a room as far back as people can go
    const q = inn[Math.floor(inn.length / 2)], g = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(a => { let d = 0; while (d < 6 && w.clear({ x: q.x, y: q.y + 1.2, z: q.z }, { x: q.x + Math.sin(a) * (d + 0.4), y: q.y + 1.2, z: q.z + Math.cos(a) * (d + 0.4) })) d += 0.05; return [d, a]; }).sort((a, b) => a[0] - b[0])[0]; out.push([t + ' back to a wall', q.x + Math.sin(g[1]) * g[0], q.y, q.z + Math.cos(g[1]) * g[0], g[1]]); } return out; })()`);
  const cols = 6; await ev(`(() => { const c = window.__c = document.createElement('canvas'); c.width = 2000; c.height = Math.ceil(${spots.length} / ${cols}) * ${2000 / cols * 0.625}; })(); 0`); let bad = 0;
  for (let i = 0; i < spots.length; i++) { const [n, x, y, z, a] = spots[i]; await ev(`at(${x}, br.world.floor(${x}, ${y} + 0.3, ${z}, 0.4), ${z}, ${a}, -0.1); 0`); await wait(650); const p = await person(api), good = p.visible > 0.6 && p.share > 0.02 && p.solid > 0.99; if (!good) bad++; log(good ? 'ok  ' : 'FAIL', n, JSON.stringify(p)); await cell(api, i, n, cols); }
  await save(api, 'rooms'); log(bad ? 'FAIL' : 'ok  ', `${spots.length - bad} of ${spots.length} places show the person whole and solid`);
};
