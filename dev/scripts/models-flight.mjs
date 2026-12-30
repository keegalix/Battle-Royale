// A real match from the plane: what the player sees inside, the plane from beside and from the ground, the jump, and a recording of the flight
export default async api => {
  await api.ready(); const { ev, wait, shot } = api, plane = async t => api.log(t, JSON.stringify(await ev(`(() => { const m = br.match, a = m.plane; return { active: a.active, purpose: a.purpose, x: Math.round(a.pos.x), y: Math.round(a.pos.y), z: Math.round(a.pos.z), ramp: a.ramp, open: a.jumpOpen, me: m.pawns[m.player].state }; })()`)));
  // a camera that moves with the plane: p in the space of the plane
  await ev(`window.beside = p => { br.cam = c => { const a = br.match.plane, k = Math.cos(a.yaw), s = Math.sin(a.yaw); c.position.set(a.pos.x + k * p[0] + s * p[2], a.pos.y + p[1], a.pos.z - s * p[0] + k * p[2]); c.lookAt(a.pos.x, a.pos.y + 1.5, a.pos.z); c.fov = 50; c.updateProjectionMatrix(); }; };
    window.ground = (ahead, off, fov) => { const a = br.match.plane, dx = -Math.sin(a.yaw), dz = -Math.cos(a.yaw), x = a.pos.x + dx * ahead - dz * off, z = a.pos.z + dz * ahead + dx * off, y = Math.max(0, br.world.ground(x, z)) + 1.7; br.cam = c => { const b = br.match.plane.pos; c.position.set(x, y, z); c.lookAt(b.x, b.y, b.z); c.fov = fov; c.updateProjectionMatrix(); }; }; 0`);
  await ev(`br.begin({ seed: 5, start: 'plane', hour: 13, cycle: false, players: 50 }); br.speed = 1; br.stage.setQuality('high'); 0`); await wait(1200); await plane('start'); await shot('player-in-plane', 1600);
  await api.record('flight', async () => {
    await wait(1500); await ev(`beside([-38, 6, -16]); 0`); await wait(2500); await shot('beside', 1600); await ev(`br.look(null); br.speed = 5; 0`); await api.until('br.match.plane.jumpOpen', 60000); await ev(`br.speed = 1; 0`); await wait(1500); await shot('player-ramp-open', 1600);
    await ev(`ground(170, 60, 60); 0`); await wait(2500); await shot('from-ground', 1600); await wait(1500); await ev(`br.look(null); 0`); await wait(500); await plane('before the jump'); await api.tap('Space', 120); await wait(350); await shot('jumped', 1600); await wait(900); await shot('jumped-2', 1600); await plane('after the jump'); await wait(800);
  }, 16);
  api.log('frames', JSON.stringify(await ev('br.info()')));
};
