// Turning round at once: the loot behind you must be there in the very next picture, not after the next rebuild of the list. Prints how many things are drawn in that picture and half a second later
import { start } from './buildings-budget.mjs';
export default async api => {
  const { ev, wait } = api; await start(api);
  const count = `(() => { let n = 0; br.stage.scene.traverse(o => { if (o.name === 'loot') n = o._multiDrawCount; }); return n; })()`;
  let bad = 0, least = 1e9; for (let i = 0; i < 6; i++) { const a = i * 1.05, d = [Math.sin(a) * 10, Math.cos(a) * 10], at = s => `br.look([172, 15, -245], [${172 + d[0] * s}, 13, ${-245 + d[1] * s}], 70)`; await ev(at(1) + '; 0'); await wait(500);
    const first = await ev(`new Promise(r => { ${at(-1)}; requestAnimationFrame(() => requestAnimationFrame(() => r(${count}))); })`); await wait(500); const later = await ev(count); least = Math.min(least, later); if (first !== later) bad++; console.log('turn', i, 'next picture', first, 'later', later); }
  console.log(bad || !least ? `FAIL ${bad} turns differ, at least ${least} things in view` : 'ok   nothing pops in after a turn');
};
