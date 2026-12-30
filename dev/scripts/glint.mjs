// The sun's reflection on the lake and the sea, low and high sun.
export default async ({ ready, ev, wait, shot, log }) => {
  await ready();
  for (const h of [8, 13, 17.5]) {
    await ev(`br.begin({seed:31,hour:${h},cycle:false,start:'ground'})`); await wait(1500);
    const d = await ev('(l=>[l.x,l.y,l.z])(br.stage.lightDir)'); const s = Math.hypot(d[0], d[2]) || 1; log(h, d.map(v => v.toFixed(2)).join(' '));
    for (const [n, x, z, y] of [['lake', -568, -81, 14], ['sea', 1000, 700, 6]]) { const a = [x - d[0] / s * 30, y, z - d[2] / s * 30]; await ev(`br.look(${JSON.stringify(a)},[${a[0] + d[0] / s * 40},${y - Math.min(30, 40 * d[1] / s)},${a[2] + d[2] / s * 40}],70)`); await wait(500); await shot(`${n}-${h}`); }
  }
};
