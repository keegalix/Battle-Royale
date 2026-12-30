// Full-size views through the red dot against the sky and the ground, day and night
import { studio, gun, FLOOR as F } from './models-lib.mjs';
export default async api => {
  await studio(api, { start: { outfit: 0 } }); const { wait, shot, ev } = api; await ev(`br.rig.firstPerson = true; br.look(null); 0`);
  for (const [n, id, pitch, night] of [['falcon-sky', 'falcon', 0.25, 0], ['falcon-ground', 'falcon', -0.15, 0], ['kestrel-sky', 'kestrel', 0.25, 0], ['falcon-night', 'falcon', 0.1, 1]]) { const w = [null, null, null]; w[id === 'kestrel' ? 2 : 0] = gun(id, { sight: 'reddot' });
    await ev(`(() => { const p = br.me; br.match.hour = ${night ? 23 : 13}; br.match.night = ${night}; Object.assign(p, { state: 'ground', stance: 'stand', yaw: 0, pitch: ${pitch}, body: 0, grounded: true, ads: 1, kickYaw: 0, kickPitch: 0, held: ${id === 'kestrel' ? 2 : 0}, busy: { k: 'none' }, vehicle: -1, lastShot: -99, skin: 0 }); p.intent.pitch = ${pitch}; p.intent.yaw = 0; p.inv.weapons = ${JSON.stringify(w)}; p.pos.x = p.prev.x = p.pos.z = p.prev.z = 0; p.pos.y = p.prev.y = ${F}; })(); 0`); await wait(700); await shot(n, 1600); }
};
