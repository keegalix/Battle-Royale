// First person: the flash of every weapon from the hip and aimed, by day. PART=hip,ads,smoke,night
import { GUNS, range, save } from './fx-lib.mjs';
export default async api => {
  const { ev } = api, want = n => !process.env.PART || process.env.PART.split(',').includes(n); await range(api); await ev(`view(true); 0`);
  const all = async (name, aim, frames, hour) => { await ev(`br.match.hour = ${hour}; sheetOf(${GUNS.length * frames.length}, 4); 0`); for (const g of GUNS) await ev(`(async () => { at(R.x, R.y, R.z, 0, 0); gun('${g}', {}, 'single'); await shoot('${g}', ${JSON.stringify(frames)}, { aim: ${aim}, settle: ${aim ? 750 : 450} }); })()`); await save(api, name); };
  if (want('hip')) await all('hip', 0, [0], 13); if (want('ads')) await all('ads', 1, [0], 13); if (want('night')) await all('night', 0, [1], 23.5);
  const smoke = async (name, hour, first, list, aim = 0) => { await ev(`br.match.hour = ${hour}; view(${first}); sheetOf(${list.length * 5}, 5, 2400); 0`); for (const [g, n, a] of list) await ev(`(async () => { at(R.x, R.y, R.z, 0, 0); gun('${g}', ${JSON.stringify(a ?? {})}); await shoot('${g} ${n} s', [${n > 0.5 ? '40, 75, 130, 200, 270' : '5, 20, 40, 70, 110'}], { hold: ${n}, aim: ${aim}, settle: 800, zoom: ${first ? 1 : 1.7} }); await frames(60); })()`); await save(api, name); };
  const four = [['kestrel', 0.05], ['falcon', 0.05], ['falcon', 0.9], ['marsh', 0.05], ['goshawk', 0.05]];
  if (want('smoke')) { await smoke('smoke', 13, true, four); await smoke('smoke-aimed', 13, true, [['falcon', 0.9], ['marsh', 0.05], ['falcon', 0.9, { sight: 'reddot' }], ['falcon', 0.9, { sight: 'scope4' }]], 1); } if (want('smoke3')) { await smoke('smoke-third', 13, false, four.slice(1)); await smoke('smoke-night', 23.5, true, four.slice(1, 4)); await smoke('smoke-third-night', 23.5, false, four.slice(2, 4)); }
  api.log(JSON.stringify(await ev('br.info()')));
};
