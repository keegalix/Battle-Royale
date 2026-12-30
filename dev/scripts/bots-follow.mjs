// Follows bots with the camera: the landing, a house, a fight, the last circle. BOTS=landing,loot,fight,end picks some.
export default async ({ ready, ev, wait, record, until, log }) => {
  const want = (process.env.BOTS ?? 'landing,loot,fight,end').split(','), seed = +(process.env.SEED ?? 21), level = process.env.LEVEL ?? 'regular'; await ready();
  await ev(`br.begin({seed:${seed},difficulty:'${level}',hour:13,cycle:false,spectate:true});0`);
  const find = (js, ms = 60000) => until(`(()=>{const m=br.match,L=m.pawns.filter(p=>p.state!=='dead');const mood=p=>m.brains[p.id].mood;const f=(${js})(m,L,mood);if(!f)return 0;br.watching=f.id;return f.id+1})()`, ms, js), say = () => ev(`(()=>{const m=br.match,p=m.pawns[br.watching];return m.time.toFixed(0)+' s '+p.name+' '+m.brains[p.id].mood+' '+p.state+' left '+m.alive})()`).then(log), fast = v => ev(`br.speed=${v};0`);
  if (want.includes('landing')) { await fast(8); await find(`(m,L)=>L.find(p=>p.state==='chute'&&p.pos.y-m.world.ground(p.pos.x,p.pos.z)<60)`); await fast(1); await say(); await record('landing', () => wait(16000), 16); await say(); }
  if (want.includes('loot')) { await fast(4); await find(`(m,L,mood)=>L.find(p=>mood(p)==='search'&&Math.hypot(p.vel.x,p.vel.z)>2&&m.brains[p.id].o.legs.indoors)`); await fast(1); await say(); await record('loot', () => wait(18000), 16); await say(); }
  if (want.includes('fight')) { await fast(4); for (let i = 0; i < 2; i++) { await find(`(m,L,mood)=>L.find(p=>m.time>${100 + i * 30}&&m.brains[p.id].o.foe?.visible&&p.held>=0&&p.health>60)`); await fast(1); await say(); await record('fight' + i, () => wait(12000), 16); await say(); await fast(6); } }
  if (want.includes('end')) { await fast(12); await find(`(m,L)=>m.alive<=4&&L[0]`, 90000); await fast(1); await say(); await record('end', () => wait(16000), 16); await say(); }
};
