// Where the triangles go at the heaviest views: every visible object, by its own triangle count. Shadow drawings come on top (listed as `shadow`).
export default async ({ ready, ev, wait, log, shot }) => {
  await ready(); await ev('br.begin({start:"ground",hour:14,cycle:false,seed:5});0'); await wait(800);
  const views = { port: [[640, 14, 560], [600, 4, 480]], city: [[300, 12, -120], [250, 6, -200]], town: [[-240, 8, 150], [-200, 3, 110]], plane: [[0, 380, 300], [0, 0, -100]] };
  for (const [name, [p, t]] of Object.entries(views)) {
    await ev(`(()=>{const m=br.me,p=${JSON.stringify(p)};m.pos.x=m.prev.x=p[0];m.pos.z=m.prev.z=p[2];m.pos.y=m.prev.y=br.world.ground(p[0],p[2])+.1;const g=${name === 'plane' ? 0 : 'br.world.ground(p[0],p[2])'};br.look([p[0],p[1]+g,p[2]],[${t[0]},${t[1]}+g,${t[2]}],70)})();0`); await wait(1200);
    log(name, JSON.stringify(await ev(`(()=>{const S=br.stage.scene,R=br.stage.renderer,o={},add=(k,n)=>{o[k]=(o[k]||0)+Math.round(n)};let sh=0;
      const path=x=>{const l=[];for(let q=x;q&&q!==S;q=q.parent)l.unshift(q.name||q.type+(q.parent?q.parent.children.indexOf(q):''));return l.slice(0,3).join('/')};
      S.traverseVisible(x=>{if(!x.isMesh||!x.geometry)return;const g=x.geometry,r=g.drawRange;let n=Math.min(g.index?g.index.count:(g.attributes.position||{count:0}).count,r.count===Infinity?1e12:r.count)/3;if(x.isInstancedMesh)n*=x.count;else if(g.isInstancedBufferGeometry)n*=Math.min(g.instanceCount,1e6);if(x.isBatchedMesh)n=(x._multiDrawCounts||[]).slice(0,x._multiDrawCount||0).reduce((a,b)=>a+b,0)/3;if(n>4000)add(path(x),n);if(x.castShadow)sh+=n});
      return {all:br.info().tris,calls:br.info().calls,shadow:Math.round(sh),by:Object.fromEntries(Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,10))}})()`))); await shot(name);
  }
};
