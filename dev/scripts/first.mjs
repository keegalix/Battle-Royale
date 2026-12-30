// Is the first moment of a match smooth, and is the menu clean after the rehearsal?
export default async ({ ready, ev, wait, ok, log, shot }) => {
  const t0 = Date.now(); await ready(); log('loading took', ((Date.now() - t0) / 1000).toFixed(1), 's'); await wait(600); await shot('menu');
  for (const start of ['plane', 'ground', 'plane']) {
    await ev(`(()=>{window.slow=[];window.n=0;let l=performance.now();window.stop=false;const f=t=>{const d=t-l;l=t;n++;if(d>25)slow.push([n,Math.round(d)]);if(!stop)requestAnimationFrame(f)};requestAnimationFrame(f);const a=performance.now();br.begin({seed:31,hour:15,cycle:false,start:'${start}'});window.took=performance.now()-a;0})()`);
    await wait(4000); const r = await ev('(stop=true,{begin:Math.round(took),pictures:n,slow})'); log(start, JSON.stringify(r)); ok(!r.slow.some(s => s[0] > 3 && s[1] > 50), start + ': no picture over 50 ms after the first three'); await wait(100);
  }
};
