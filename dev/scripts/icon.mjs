// The app icon: a soldier under a parachute, made from the game's own models. Writes desktop/build/icon.png (1024). node dev/run.mjs dev/scripts/icon.mjs --out verification/icon
import fs from 'node:fs';
export default async ({ ready, ev, wait, until, log, tap }) => {
  await ready(); await ev(`br.begin({seed:5,start:'plane',hour:11,cycle:false,players:50,difficulty:'recruit'});br.speed=6;br.stage.setQuality('high');0`);
  await until('br.match.plane.jumpOpen', 60000); await ev('br.speed=1;0'); await wait(600); await ev(`br.me.intent.actions.push({k:'jump'});0`); await tap('Space', 120); await wait(2500); await tap('Space', 120); await wait(3500); log('state', await ev('br.me.state'));
  await ev('br.speed=0;0'); await wait(300);
  const url = await ev(`(async()=>{ const T=br.THREE,S=br.stage,R=S.renderer,me=br.me,n=2048,rt=new T.WebGLRenderTarget(n,n,{samples:4}); rt.texture.colorSpace=T.SRGBColorSpace;
    // everything but people and parachutes is hidden; the others are too far away to be in the picture
    const was=[]; S.scene.traverse(o=>{ if((o.isMesh||o.isPoints||o.isLine)&&o.visible){ const g=o.geometry; if(!g) return; const keep=g.getAttribute('part')||/chute|canopy|person|people|line/i.test(o.name+(o.parent?.name||'')); was.push([o,keep]); } });
    window.names=was.map(([o,k])=>[o.name,o.type,!!k,o.count??0,Object.keys(o.geometry.attributes).join()]);
    const yaw=me.intent.yaw+Math.PI+${process.env.TURN || 3.55}, c=new T.PerspectiveCamera(24,1,1,60), d=22; c.position.set(me.pos.x-Math.sin(yaw)*d,me.pos.y+${process.env.RISE || 2.5},me.pos.z-Math.cos(yaw)*d); c.lookAt(me.pos.x,me.pos.y+4.1,me.pos.z); c.updateMatrixWorld();
    window.iconCam=c; const fog=S.scene.fog.density; S.scene.fog.density=0; const col=new T.Color(),al=R.getClearAlpha(); R.getClearColor(col); R.setClearColor(0,0); const bg=S.scene.background; S.scene.background=null;
    const far=c.far; c.far=40; c.updateProjectionMatrix(); const hid=[]; for(const o of S.scene.children) if(o===S.sky.sky||o===S.sky.stars){hid.push([o,o.visible]);o.visible=false;}
    R.setRenderTarget(rt); R.clear(); R.render(S.scene,c); const px=new Uint8Array(n*n*4); R.readRenderTargetPixels(rt,0,0,n,n,px); R.setRenderTarget(null); for(const [o,v] of hid)o.visible=v; S.scene.fog.density=fog; R.setClearColor(col,al); S.scene.background=bg;
    const cut=document.createElement('canvas'); cut.width=cut.height=n; const q=cut.getContext('2d'),im=q.createImageData(n,n); for(let y=0;y<n;y++) im.data.set(px.subarray((n-1-y)*n*4,(n-y)*n*4),y*n*4); q.putImageData(im,0,0);
    const e=document.createElement('canvas'); e.width=e.height=1024; const g=e.getContext('2d'); const box=()=>{g.beginPath();g.roundRect(100,90,824,824,185);};
    g.save(); g.shadowColor='rgba(0,0,0,.32)'; g.shadowBlur=22; g.shadowOffsetY=11; box(); g.fillStyle='#d9763a'; g.fill(); g.restore(); g.save(); box(); g.clip();
    const s=g.createLinearGradient(0,90,0,760); s.addColorStop(0,'#2f6f7c'); s.addColorStop(.55,'#e9a35b'); s.addColorStop(1,'#f3cf95'); g.fillStyle=s; g.fillRect(100,90,824,824);
    g.fillStyle='#fff0cf'; g.beginPath(); g.arc(512,610,236,0,7); g.fill();
    const hill=(c,p)=>{g.fillStyle=c;g.beginPath();g.moveTo(100,914);for(const [x,y] of p)g.lineTo(x,y);g.lineTo(924,914);g.fill();};
    hill('#c98a5b',[[100,770],[214,704],[318,762],[420,730],[540,790],[668,704],[790,764],[924,716]]); hill('#7d8f78',[[100,820],[250,776],[400,836],[560,800],[720,836],[924,780]]);
    // a small town and trees along the front hill
    g.fillStyle='#3c5a55'; const B=[[150,64,46],[204,92,40],[250,54,52],[640,70,44],[690,110,46],[742,84,40],[788,56,56]]; for(const [x,h,w] of B) g.fillRect(x,862-h,w,h+20); hill('#3c5a55',[[100,856],[300,846],[512,868],[724,844],[924,858]]); for(const [x,h] of [[330,70],[366,92],[404,64],[560,60],[594,84],[868,78],[128,58]]){g.beginPath();g.moveTo(x-22,870);g.lineTo(x,870-h);g.lineTo(x+22,870);g.fill();}
    // the lines are shortened and the soldier enlarged row by row, so that both can be read at a small size
    const d2=q.getImageData(0,0,n,n).data; let y0=n,y1=0,wide=0,cx=n/2; for(let y=0;y<n;y+=2){let a=-1,b=-1;for(let x=0;x<n;x+=2)if(d2[(y*n+x)*4+3]>90){if(a<0)a=x;b=x;} if(a>=0){y0=Math.min(y0,y);y1=y;wide=Math.max(wide,b-a);}}
    const top=y0+(y1-y0)*.235, knot=y0+(y1-y0)*.705, big=${process.env.BIG || 2.1}, short=${process.env.SHORT || .42}, k=${process.env.WIDE || 730}/wide; let sum=0,cnt=0; for(let x=0;x<n;x++) if(d2[((knot|0)*n+x)*4+3]>90){sum+=x;cnt++;} if(cnt)cx=sum/cnt;
    let out=${process.env.Y || 128}; g.filter='brightness(1.12) saturate(1.08)'; for(let y=y0;y<y1;){ const t=Math.max(0,Math.min(1,(y-top)/(knot-top))),h=1+(big-1)*t*t, v=y<top?1:y<knot?short+(big-short)*Math.pow(t,6):big, step=1/(k*v), w=n*k*h; g.drawImage(cut,0,y,n,Math.max(1,step),${process.env.X || 512}-cx*k*h,out,w,1.25); out+=1; y+=step; } g.filter='none'; window.bottom=out; g.restore(); return [e.toDataURL('image/png'),cut.toDataURL('image/png')]; })()`);
  fs.mkdirSync('verification/icon', { recursive: true }); fs.writeFileSync('verification/icon/icon.png', Buffer.from(url[0].split(',')[1], 'base64')); fs.writeFileSync('verification/icon/cut.png', Buffer.from(url[1].split(',')[1], 'base64')); log(JSON.stringify(await ev('names')).slice(0, 1500));
};
