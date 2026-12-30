// Two drives of bots: one with the camera behind the car (from getting in to getting out), one from beside the road as it comes past. SEED, LEVEL, FILM=chase,road.
export default async ({ ready, ev, wait, record, until, log, ok }) => {
  const seed = +(process.env.SEED ?? 111), level = process.env.LEVEL ?? 'regular', want = (process.env.FILM ?? 'chase,road').split(','); await ready();
  const begin = () => ev(`br.begin({seed:${seed},difficulty:'${level}',hour:14,cycle:false,spectate:true});br.look(null);br.speed=8;0`);
  const say = () => ev(`(()=>{const m=br.match,p=m.pawns[__id],r=m.brains[__id]?.ride,v=p.vehicle>=0?m.vehicles[p.vehicle]:null;return m.time.toFixed(0)+' s '+p.name+' '+p.state+' '+(m.brains[__id]?.mood??'')+(v?' '+v.kind+' '+(v.speed*3.6).toFixed(0)+' km/h, point '+r.k+' of '+r.n+', health '+v.health.toFixed(0):'')})()`).then(log);
  if (want.includes('chase')) {
    await begin(); await until(`(()=>{const m=br.match,b=m.brains.find(b=>b&&b.ride.phase==='walk'&&b.ride.road.length>30&&!b.o.foe&&m.pawns[b.o.me.id].state==='ground'&&Math.hypot(b.ride.door.x-b.o.me.pos.x,b.ride.door.z-b.o.me.pos.z)<5);if(!b)return 0;window.__id=b.o.me.id;br.watching=__id;br.speed=1;return 1})()`, 180000, 'someone walks to a car');
    await wait(2500); if (!await ev(`br.match.pawns[__id].vehicle>=0`)) { log('did not get in: try another SEED'); ok(false, 'got in'); return; } await say(); await record('chase-start', () => wait(16000), 16); await say(); await ev('br.speed=3;0'); await until(`(()=>{const r=br.match.brains[__id]?.ride;return !r||r.phase!=='drive'||r.n-r.k<34})()`, 60000, 'nearly there'); await ev('br.speed=1;0'); await say(); await record('chase-end', () => wait(14000), 16); await say();
  }
  if (want.includes('road')) {
    await begin(); await until(`(()=>{const m=br.match,w=m.world;for(const b of m.brains){if(!b||b.ride.phase!=='drive'||m.time<+${process.env.AFTER ?? 60})continue;const r=b.ride,v=m.vehicles[r.car],k=r.k+34;if(v.speed<8||k+20>r.n)continue;const x=r.px[k],z=r.pz[k],dx=r.px[k+1]-r.px[k-1],dz=r.pz[k+1]-r.pz[k-1],l=Math.hypot(dx,dz)||1;for(const s of [1,-1]){const X=x-dz/l*8.5*s,Z=z+dx/l*8.5*s,y=w.ground(X,Z);if(w.waterLevel(X,Z)>y||w.floor(X,y+20,Z,0)>y+0.3||!w.clear({x:X,y:y+1.7,z:Z},{x:r.px[k-14],y:w.ground(r.px[k-14],r.pz[k-14])+1.2,z:r.pz[k-14]})||!w.clear({x:X,y:y+1.7,z:Z},{x:r.px[k+10],y:w.ground(r.px[k+10],r.pz[k+10])+1.2,z:r.pz[k+10]}))continue;window.__id=b.o.me.id;window.__i=setInterval(()=>br.look([X,y+1.7,Z],[v.pos.x,v.pos.y+0.9,v.pos.z],46),8);br.watching=__id;br.speed=1;return 1}}return 0})()`, 180000, 'someone drives with a clear place beside the road ahead');
    await say(); await record('road', () => wait(13000), 16); await say(); await ev('clearInterval(__i);0');
  } ok(true, 'filmed');
};
