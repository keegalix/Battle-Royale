// A whole match in the real game, played by the autopilot at speed 8: from the plane to the results.
export default async ({ ready, ev, wait, ok, log, shot }) => {
  await ready(); await ev('br.begin({seed:31,hour:15,cycle:true});br.autopilot();br.speed=8;br.times.frame.length=0;br.times.keep=true;0');
  const seen = {}, marks = [30, 75, 150, 240, 360, 480, 600]; let last = null; const t0 = Date.now();
  while (Date.now() - t0 < 125000) {
    await wait(700); const s = await ev('(()=>{const m=br.match,p=br.me;return m?{t:Math.round(m.time),phase:m.phase,alive:m.alive,me:p.state,place:p.place,kills:p.kills,hp:Math.round(p.health),screen:br.ui.screen,tris:br.info().tris,calls:br.info().calls}:null})()'); if (!s) break; last = s;
    for (const k of marks) if (s.t >= k && !seen[k]) { seen[k] = 1; await shot('t' + k); log(JSON.stringify(s)); }
    if (s.me === 'dead' && !seen.dead) { seen.dead = 1; await wait(400); await shot('out'); log('out', JSON.stringify(s)); await ev('br.host.spectate(0);0'); } if (s.phase === 'over') break;
  }
  await wait(2500); await shot('end'); log('end', JSON.stringify(last), await ev('br.ui.screen')); ok(last?.phase === 'over', 'the match has a winner');
  log(await ev('(()=>{const a=br.times.frame.slice(5).sort((x,y)=>x-y),q=p=>+a[Math.floor((a.length-1)*p)].toFixed(1);return JSON.stringify({pictures:a.length,p50:q(.5),p95:q(.95),p99:q(.99),worst:q(1)})})()'), '(at speed 8, other agents working)');
};
