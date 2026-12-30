// A complete match in the exact copy people play, at normal speed, on a pretend Xbox controller only.
// node desktop/scripts/bundle.mjs && node dev/run.mjs dev/scripts/builtPad.mjs --app desktop/out --limit 1080
const A = 0, X = 2, DOWN = 13;
export default async ({ ev, until, shot, pad, press, wait, ok, log }) => {
  const words = 'document.body.innerText', text = async () => String(await ev(words)).replace(/\s+/g, ' '), min = t => ((Date.now() - t) / 60000).toFixed(1);
  const screen = () => ev(`document.getElementById('ui').dataset.screen`); await until(`document.getElementById('ui').dataset.screen==='home'`, 40000, 'the menu'); await wait(800); await press(DOWN); await wait(300); await shot('menu'); await press(12); await wait(300); await press(A); await wait(800); await shot('setup'); await press(A); await wait(1500); if (await screen() !== 'game') { await shot('stuck'); ok(false, 'a match starts, but the screen is ' + await screen()); return; } ok(true, 'the controller starts a match');
  await ev('(()=>{window.F=[];let l=performance.now();const f=t=>{F.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f);0})()');
  const t0 = Date.now(); let t = '', out = 0, k = 0, last = '', armed = 0, shots = 0, gone = 0;
  for (let i = 0; i < 40 && !/^.*\bJump\b/.test(t); i++) { await wait(700); t = await text(); } await wait(5000); await shot('plane'); await press(A); await wait(2500); await shot('fall'); await wait(4000); await press(A); await wait(5000); await shot('chute');
  while (Date.now() - t0 < 960000) {
    k++; t = await text();
    if (!out && /survived/i.test(t)) { out = 1; await pad({}); await shot('out'); log('out after', min(t0), 'min:', t.slice(0, 200)); await wait(1500); if (/Watch the rest/i.test(t)) { await press(DOWN); await wait(400); await press(A); await wait(1500); await shot('watching'); ok(await screen() === 'game', 'the controller chooses Watch the rest'); } }
    else if (!out) {
      const turn = k % 7 === 0 ? (k % 14 ? 0.8 : -0.8) : (k % 3 - 1) * 0.12; await pad({ axes: [0, -1, turn, 0] }); await wait(1500); await pad({}); if (/pick up|take|open/i.test(t) || k % 2) await press(X); if (k % 9 === 0) await press(A);
      if (!armed && !/Empty hands/i.test(t) && /\d+ \d+/.test(t)) { armed = 1; log('something in hand after', min(t0), 'min'); }
      if (armed && k % 10 === 0) { await pad({ rt: 1 }); await wait(350); if (shots++ < 4) await shot('fire' + shots); await pad({}); await pad({ lt: 1 }); await wait(500); if (shots < 4) await shot('aim' + shots); await pad({}); }
      if (k % 14 === 5) await shot('m' + min(t0));
    } else await wait(4000);
    const left = /(\d+)\s*left/i.exec(t)?.[1]; if (left && left !== last) { last = left; if (+left % 10 === 0 || +left < 4) log(min(t0), 'min,', left, 'left'); } gone = left ? 0 : gone + 1; if (out && (left === '1' || gone > 4)) break; if (!out && /winner/i.test(t)) break;
  }
  await wait(4000); t = await text(); await shot('end'); log('end after', min(t0), 'min:', t.slice(0, 260)); ok(last === '1' || /winner|won/i.test(t), 'the match ends with one winner');
  log(await ev('(()=>{const s=F.slice(5).sort((a,b)=>a-b),q=p=>+s[Math.floor((s.length-1)*p)].toFixed(1),n=v=>F.filter(x=>x>v).length;return JSON.stringify({pictures:F.length,p50:q(.5),p95:q(.95),p99:q(.99),worst:q(1),over20:n(20),over33:n(33),over100:n(100)})})()'));
  await press(A); await wait(4000); t = await text(); await shot('again'); ok(/50\s*left/i.test(t), 'the next match starts at once');
};
