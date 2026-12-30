// The built game people play (no window.br in it): node desktop/scripts/bundle.mjs && node dev/run.mjs dev/scripts/built.mjs --app desktop/out
export default async ({ ev, until, shot, tap, wait, ok }) => {
  const words = 'document.body.innerText'; await until(`${words}.length>20&&!/Warming|Loading/i.test(${words})&&!!document.querySelector('nav')`, 40000, 'the menu'); await wait(800);
  ok(!/could not start/i.test(await ev(words)), 'the built game reaches the menu'); await tap('Return'); await wait(700); await tap('Return'); await wait(3500); ok(/eliminations/i.test(await ev(words)), 'a match is running'); await shot('match');
};
