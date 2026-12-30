// Normal speed: are the legs sound while a computer player runs about, and when do long pictures happen?
export default async ({ ready, ev, wait, log, shot }) => {
  await ready();
  await ev(`(()=>{window.slow=[];let l=performance.now();const f=n=>{const d=n-l;l=n;if(d>45&&br.match)slow.push([+br.match.time.toFixed(1),Math.round(d),br.speed]);requestAnimationFrame(f)};requestAnimationFrame(f);br.begin({seed:31,hour:15,cycle:false});br.autopilot();br.speed=8;0})()`);
  for (let i = 0; i < 60; i++) { await wait(250); if (await ev('br.match.time>66')) break; }
  log('fast part, long pictures [match time, ms, speed]', JSON.stringify(await ev('slow')));
  await ev('br.speed=1;slow.length=0;0'); await wait(1500);
  // how far each picture's player moved, so that a stretched leg can be told from a lunge
  for (let i = 0; i < 10; i++) { await wait(700); const s = await ev('(()=>{const p=br.me,v=p.vel;return{t:+br.match.time.toFixed(1),stance:p.stance,move:p.move.k,v:+Math.hypot(v.x,v.z).toFixed(1),state:p.state}})()'); await shot('n' + i); log(i, JSON.stringify(s)); }
  log('normal part, long pictures (some are caused by taking the pictures)', JSON.stringify(await ev('slow')));
};
