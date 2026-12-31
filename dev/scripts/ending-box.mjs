// Your own box beside you once you are out: in the open, along a wall, indoors, on a slope. The box of the match stays where it fell. And a close look at the packs and boots.
import { lib } from './ending-lib.mjs';
export default async api => {
  const { ev, wait, shot, ok, log, ready, until } = api, L = lib(api); await ready(); await until('br.ui.mapReady', 20000); await api.pad({});
  const PLACES = { open: `const n=w.nearestWalkable(60,300);to(p,n.x,n.y,n.z,.6);`, ...Object.fromEntries([['apartment', 4], ['apartment', 11], ['office', 9], ['house', 3], ['shop', 2]].map(([t, k]) => [`in-${t}-${k}`, `const b=w.buildings.find(b=>b.type==='${t}')??w.buildings[${k}],l=b.nav.filter(n=>!n.outside),n=l[${k}%l.length];to(p,n.x,n.y,n.z,.6);`])), wall: `const b=w.buildings.find(b=>b.type==='apartment'),n=b.nav.find(n=>n.outside);to(p,n.x,n.y,n.z,.6);`, slope: `let best=null,s=0;for(let i=0;i<900;i++){const n=w.nearestWalkable((i*37%1400)-700,(i*91%1400)-700);if(!n)continue;const g=Math.hypot(w.ground(n.x+1,n.z)-w.ground(n.x-1,n.z),w.ground(n.x,n.z+1)-w.ground(n.x,n.z-1))/2;if(g>s&&g<.6){s=g;best=n}}to(p,best.x,best.y,best.z,.6);` };
  for (const [name, code] of Object.entries(PLACES)) {
    await L.start({ hour: 13, players: 12 }, code); await L.run(`p.inv.pack='pack3';p.inv.vest={id:'vest2',count:1,hp:100};`); await wait(700); await L.shot(7); await L.until('dead'); await wait(2300); await shot(`box-${name}`);
    const c = await L.get(`[...m.crates.values()].filter(c=>c.name===p.name).map(c=>Math.hypot(c.x-p.pos.x,c.z-p.pos.z))[0]`); ok(c < 0.01, `${name}: the box of the match is where it fell`);
  }
  log('errors', api.errors.length);
};
