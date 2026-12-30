// A picture of every screen, for looking at. node dev/run.mjs dev/scripts/uiScreens.mjs --out verification/ui [--size 1440x900]
export default async ({ ready, ev, shot, press, pad, wait, until, log }) => {
  await ready(); await pad({ axes: [0, -0.9, 0, 0] }); await wait(80); await pad({}); await until('br.ui.mapReady', 20000); await wait(2500); await shot('01-menu', 1280);
  await ev('br.ui.show("menu");0'); await press(0); await wait(300); await shot('02-setup'); await press(3); await wait(400); await shot('03-units'); await press(1); await press(1); await wait(200);
  await ev('br.ui.show("settings");0'); await wait(250); await shot('04-settings'); await press(5); await press(5); await shot('05-settings-pad'); await ev('br.ui.show("controls");0'); await wait(250); await shot('06-controls'); await press(5); await wait(200); await shot('07-controls-keys'); log(await ev('br.ui.screen'));
};
