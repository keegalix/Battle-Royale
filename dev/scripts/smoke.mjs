// Does it start, walk, and record?
export default async ({ ready, ev, shot, record, tap, key, wait, ok, log, frames }) => {
  await ready(); await shot('menu'); await tap('Return'); await wait(500); await ev('br.match.hour=16.6;br.match.opts.cycle=false;0'); const a = await ev('({...br.me.pos})');
  const r = await record('walk', async () => { key('w', true); await wait(3000); key('w', false); }, 8); const b = await ev('({...br.me.pos})'); ok(Math.hypot(a.x - b.x, a.z - b.z) > 5, 'the figure walked ' + Math.hypot(a.x - b.x, a.z - b.z).toFixed(1) + ' m'); await shot('game'); log(r, await frames(() => wait(1500)));
};
