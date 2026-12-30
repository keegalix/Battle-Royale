// A bot plays the player's match at eight times the speed, to the end: the whole game holds together from the plane to the results.
export default async ({ ready, ev, shot, wait, log, ok, errors }) => {
  await ready(); await ev(`br.begin({seed:21,difficulty:'regular',hour:13,cycle:false});br.autopilot();br.speed=8;0`); let last = '', n = 0; const t0 = Date.now();
  while (Date.now() - t0 < 140000) { await wait(1000); const s = await ev(`(()=>{const m=br.match,p=br.me;return{t:m.time|0,alive:m.alive,phase:m.phase,state:p.state,hp:p.health|0,kills:p.kills,place:p.place,gun:p.inv.weapons.map(g=>g?g.id:'-').join(' '),sim:br.times.sim.toFixed(1)}})()`); if (n % 5 === 0) log(JSON.stringify(s)); if (n === 5 || n === 14 || n === 30) await shot('auto-' + n); if (s.state === 'dead' && last !== 'dead') await shot('auto-out'); last = s.state; n++; if (s.phase === 'over') { log(JSON.stringify(s)); await wait(1500); await shot('auto-end'); break; } }
  ok(await ev(`br.match.phase`) === 'over', 'the match was played to the end'); ok(!errors.length, 'no errors ' + errors.slice(0, 3));
};
