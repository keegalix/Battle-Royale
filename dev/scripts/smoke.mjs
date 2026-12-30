// Does it start through the real menu, fly, walk, and record?
export default async ({ ready, ev, shot, record, tap, key, wait, ok, log, frames }) => {
  await ready(); await shot('menu'); await tap('Return'); await wait(600); await shot('before'); await tap('Return'); await wait(2500);
  ok(await ev('!!br.match&&br.match.phase==="drop"&&br.match.plane.active&&br.me.state==="plane"'), 'the menu starts a match in the plane'); await shot('plane');
  await ev('br.begin({start:"ground",hour:16.6,cycle:false,seed:5});0'); await wait(1200); const a = await ev('({...br.me.pos})');
  const r = await record('walk', async () => { key('w', true); await wait(3000); key('w', false); }, 8); const b = await ev('({...br.me.pos})'); ok(Math.hypot(a.x - b.x, a.z - b.z) > 5, 'the figure walked ' + Math.hypot(a.x - b.x, a.z - b.z).toFixed(1) + ' m'); await shot('game'); log(r, await frames(() => wait(1500)));
};
