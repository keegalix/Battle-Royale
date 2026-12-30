// The display during play, backpack, map, scopes, driving, the plane, out and results. --out verification/ui [--size 1440x900]
export default async ({ ready, ev, shot, press, pad, wait, until, log, ok }) => {
  const run = s => ev(`(()=>{const m=br.match,p=br.me,w=br.world;${s}})();0`), look = p => run(`p.intent.pitch=p.pitch=${p};`);
  await ready(); await until('br.ui.mapReady', 20000); await pad({ axes: [0, 0.9, 0, 0] }); await wait(60); await pad({});
  await ev(`br.begin({start:'ground',seed:5,hour:11,cycle:false,players:50});0`); await wait(300);
  const arm = `const W=(id,mag,attach={},mode='single')=>({id,mag,attach,mode});p.inv.weapons=[W('m4',23,{sight:'scope4',mag:'extmag'},'auto'),W('awm',5),null];p.held=0;`;
  log(await ev(`JSON.stringify(Object.keys(br.me.inv.ammo))+JSON.stringify(br.me.inv.attachments)+[...new Set([...br.match.items.values()].map(g=>g.item.id))].join(' ')`));
  await run(`const g=[...m.items.values()].find(g=>g.item.weapon&&[...m.items.values()].filter(h=>Math.hypot(h.x-g.x,h.z-g.z)<2.5).length>3)||[...m.items.values()][0];p.pos.x=p.prev.x=g.x;p.pos.z=p.prev.z=g.z+1.3;p.pos.y=p.prev.y=g.y;p.intent.yaw=p.yaw=0;p.intent.pitch=p.pitch=-0.5;`); await wait(600); await shot('10-loot'); log(await ev('JSON.stringify(br.prompts)+br.me.state'));
  await press(12); await wait(400); await shot('11-bag'); await press(1); await wait(200); await press(8); await wait(600); await shot('12-map'); await press(1); await wait(200); await press(9); await wait(300); await shot('13-pause'); await press(1); await wait(300); ok(await ev('br.ui.screen') === 'game', 'back in play by pad');
};
