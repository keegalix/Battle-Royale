// A complete match in the exact copy people play, at normal speed, with real keys only (that copy has no window.br).
// node desktop/scripts/bundle.mjs && node dev/run.mjs dev/scripts/builtRound.mjs --app desktop/out --limit 1080
export default async ({ ev, until, shot, tap, key, wait, ok, log }) => {
  const words = 'document.body.innerText', text = async () => String(await ev(words));
  await until(`${words}.length>20&&!!document.querySelector('nav')`, 40000, 'the menu'); await wait(800); await shot('menu'); await tap('Return'); await wait(700); await shot('setup'); await tap('Return'); await wait(1500);
  await ev('(()=>{window.F=[];window.T0=performance.now();let l=T0;const f=t=>{F.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f);0})()');
  await shot('plane'); await wait(12000); await tap('Space'); await wait(1500); await shot('fall'); const t0 = Date.now(), min = () => ((Date.now() - t0) / 60000).toFixed(1); let out = 0, k = 0, last = '';
  while (Date.now() - t0 < 960000) {
    if (!out) { await key('W', true); await wait(2600); await key('W', false); await tap(k % 3 ? 'F' : 'E'); if (k % 4 === 1) await tap('Space'); } else await wait(5000);
    const t = await text(), left = /(\d+)\s*left/i.exec(t)?.[1]; k++; if (!out && k % 12 === 3) await shot('m' + min());
    if (!out && /survived/i.test(t)) { out = 1; await shot('out'); log('out after', min(), 'min:', t.replace(/\s+/g, ' ').slice(0, 160)); if (/Watch the rest/i.test(t)) { await tap('Down'); await wait(300); await tap('Return'); await wait(1500); await shot('watching'); } }
    if (left && left !== last) { last = left; if (+left % 10 === 0 || +left < 4) log(min(), 'min,', left, 'left'); }
    if (out && (/winner|wins|won/i.test(t) || left === '1')) break;
  }
  await wait(4000); await shot('end'); const t = await text(); log('end after', min(), 'min:', t.replace(/\s+/g, ' ').slice(0, 260)); ok(last === '1' || /winner|wins|won/i.test(t), 'the match ends with one winner');
  log(await ev('(()=>{const s=F.slice(5).sort((a,b)=>a-b),q=p=>+s[Math.floor((s.length-1)*p)].toFixed(1),n=v=>F.filter(x=>x>v).length;return JSON.stringify({pictures:F.length,p50:q(.5),p95:q(.95),p99:q(.99),worst:q(1),over20:n(20),over33:n(33),over100:n(100)})})()'));
  await tap('Return'); await wait(4000); await shot('again'); ok(/eliminations|left/i.test(await text()), 'the next match starts');
};
