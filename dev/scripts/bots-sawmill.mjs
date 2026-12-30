// The autopilot at the sawmill hall, seed 31 at 15:00, match time 67 to 81 s (same start as stride.mjs): does it stare at the ceiling? Notes pitch and stance 5 times a second.
export default async ({ ready, ev, wait, record, log }) => {
  await ready(); await ev(`br.begin({seed:31,hour:15,cycle:false});br.autopilot();br.speed=8;0`); for (let i = 0; i < 120; i++) { await wait(250); if (await ev('br.match.time>66')) break; }
  await ev(`br.speed=1;window.__n=[];window.__i=setInterval(()=>{const m=br.match,p=br.me;__n.push([m.time.toFixed(1),'pitch',p.pitch.toFixed(2),p.state,p.stance,p.pos.x.toFixed(0)+','+p.pos.y.toFixed(1)+','+p.pos.z.toFixed(0)].join(' '))},200);0`);
  await record('sawmill', () => wait(14000), 16); log(await ev(`clearInterval(__i);__n.join('\\n')`));
};
