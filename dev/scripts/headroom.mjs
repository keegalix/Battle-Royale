// How much room is left? Uncapped frame times in the heaviest places, at the size given with --size.
export default async ({ ready, ev, wait, log }) => {
  await ready();
  const spots = [['city drive', [148, -286], 15], ['street', [172, -245], 15], ['house', [194, -251], 15], ['port', [700, 560], 15], ['city night', [172, -245], 22], ['forest', [-650, 500], 15]];
  for (const [n, [x, z], h] of spots) {
    await ev(`br.begin({seed:31,hour:${h},cycle:false,start:'ground'});(p=>{const y=br.world.ground?br.world.ground(${x},${z}):p.pos.y;p.pos.x=p.prev.x=${x};p.pos.z=p.prev.z=${z};p.pos.y=p.prev.y=y+.2})(br.me);0`); await wait(1500);
    const r = await ev(`new Promise(ok=>{const a=[];let l=performance.now(),k=0,cpu=0;const f=t=>{const n=performance.now();a.push(n-l);l=n;br.me.intent.yaw+=.012;cpu+=br.times.sim+br.times.draw;if(++k<500)requestAnimationFrame(f);else{a.shift();a.sort((x,y)=>x-y);const q=p=>+a[Math.floor((a.length-1)*p)].toFixed(1);const i=br.info();ok({p50:q(.5),p95:q(.95),p99:q(.99),worst:q(1),cpu:+(cpu/k).toFixed(1),ratio:br.stage.ratio,tris:i.tris,calls:i.calls})}};requestAnimationFrame(f)})`); log(n, JSON.stringify(r));
  }
};
