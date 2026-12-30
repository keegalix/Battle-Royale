// The AC-130 from outside, below, behind and inside, ramp shut and open, day and night
export default async api => {
  await api.ready(); const { ev, wait, shot } = api, set = (hour, ramp, jump) => ev(`(() => { const m = br.match; m.hour = ${hour}; m.night = ${hour > 20 ? 1 : 0}; m.plane.ramp = ${ramp}; m.plane.jumpOpen = ${jump}; })(); 0`);
  await ev(`br.begin({ seed: 5, start: 'plane', hour: 13, cycle: false, players: 50 }); br.speed = 1; 0`); await wait(500); await ev(`br.speed = 0; br.ui.show('game'); document.getElementById('ui').style.display = 'none'; br.stage.setQuality('high'); 0`); await wait(200);
  const view = (p, t, fov = 50) => ev(`(() => { const a = br.match.plane, c = Math.cos(a.yaw), s = Math.sin(a.yaw), w = q => [a.pos.x + c * q[0] + s * q[2], a.pos.y + q[1], a.pos.z - s * q[0] + c * q[2]]; br.look(w(${JSON.stringify(p)}), w(${JSON.stringify(t)}), ${fov}); })(); 0`), snap = async (n, p, t, fov) => { await view(p, t, fov); await wait(250); await shot(n, 1600); };
  await set(13, 0, false); await snap('front', [-26, 7, -30], [0, 1.5, 0]); await snap('side', [-42, 3, 1], [0, 3, 0.5]); await snap('below', [14, -22, -14], [0, 1, 0]); await snap('top', [22, 22, 24], [0, 2, 0]); await snap('nose', [-9, 3, -20], [0, 1, -10]); await snap('guns', [-11, 2, 6], [-2, 0.6, 0]);
  await set(13, 1, true); await snap('rear', [7, 2.5, 26], [0, 1.2, 4]); await snap('rear-in', [0, 1.7, 15], [0, 1.2, 0], 60); await snap('bay', [0, 1.7, -7.5], [0, 1.2, 6], 70); await snap('bay-front', [0.3, 1.7, 4.6], [0, 1.1, -9], 70);
  await set(22.6, 0, false); await snap('night-bay', [0, 1.7, -7.5], [0, 1.2, 6], 70); await set(22.6, 1, true); await snap('night-rear', [9, 2.5, 26], [0, 1.2, 4]); api.log(JSON.stringify(await ev('br.info()')));
};
