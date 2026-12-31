<div align="center">

<img src="desktop/build/icon.png" width="200" alt="Battle Royale app icon: a soldier under a striped parachute in front of a low sun">

# Battle Royale

**A single-player battle royale for Apple Silicon Macs.**<br>
You and 49 computer players, one island, one winner. No account, no internet.

[![Version](https://img.shields.io/github/package-json/v/keegalix/Battle-Royale?label=version&color=c8501e)](https://github.com/keegalix/Battle-Royale/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-e0a030)](LICENSE)
![Platform: macOS 13 or later](https://img.shields.io/badge/macOS-13%2B-2f6f7e?logo=apple&logoColor=white)
![Apple Silicon](https://img.shields.io/badge/Apple%20Silicon-arm64-2f6f7e)
![Xbox controller supported](https://img.shields.io/badge/controller-Xbox-7f9f4c)
![Plays offline](https://img.shields.io/badge/plays-offline-7f9f4c)

[**Download**](https://github.com/keegalix/Battle-Royale/releases/latest) ·
[Controls](#controls) ·
[The island](#the-island) ·
[Build it yourself](#build-it-yourself)

<img src="docs/images/hero.jpg" alt="Parachuting towards Kestrel City at golden hour, with other players coming down around you">

</div>

## The game

Fifty players jump from an AC-130 over a 2 km island. You land with empty hands, search the buildings for weapons and armour, and keep moving as the circle closes. The last one standing wins.

The other 49 play by your rules. They have the same health, do the same damage and know no more than you do. Raising the difficulty changes only their eyes, ears, aim and judgement.

- **A full match in about 15 minutes.** The circle closes in six stages, and the damage outside it grows with each one.
- **First or third person.** Switch at any time.
- **Twelve weapons and eight attachments**, from a pocket pistol to a .50 rifle that only arrives by supply drop.
- **Cars and boats.** About 60 of them are parked around the island, and the computer players drive too.
- **Any hour of the day.** Pick morning, midday, golden hour, dusk or night, or let the sun move while you play.
- **Made for a controller**, with rumble, adjustable aim assist and buttons you can change. Mouse and keyboard work just as well.
- **Free and open source**, with no ads, purchases or tracking.

<table>
<tr>
<td width="50%"><img src="docs/images/plane.jpg" alt="View from behind the AC-130 as it crosses the island"><br><b>Jump</b> anywhere along the flight path.</td>
<td width="50%"><img src="docs/images/firefight.jpg" alt="First-person view of a firefight on a street in Kestrel City"><br><b>Fight</b> through streets, houses and forest.</td>
</tr>
<tr>
<td><img src="docs/images/scope.jpg" alt="Three players in a street seen through an 8x scope"><br><b>Take aim</b> with red dots and 2x, 4x and 8x scopes.</td>
<td><img src="docs/images/driving.jpg" alt="Driving a red 4x4 along a country road towards a town"><br><b>Drive</b> to beat the circle.</td>
</tr>
<tr>
<td><img src="docs/images/supply-drop.jpg" alt="A player runs to a supply crate landing under three parachutes"><br><b>Race for supply drops</b>, and expect company.</td>
<td><img src="docs/images/night.jpg" alt="A street in Kestrel City at night with lit windows and street lamps"><br><b>Hide in the dark.</b> A lit torch gives you away.</td>
</tr>
</table>

## Install

You need a Mac with Apple Silicon (M1 or newer) and macOS 13 Ventura or later.

1. Download the `.dmg` from the [latest release](https://github.com/keegalix/Battle-Royale/releases/latest).
2. Open it and drag **Battle Royale** to **Applications**.
3. Open the game. The app is not notarized by Apple, so macOS blocks it the first time. Go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**. You only do this once.

If you would rather not run a downloaded app, you can [build it yourself](#build-it-yourself).

## Controls

The game shows the right buttons for whatever you are holding. You can change everything except Pause under **Controls** in the menu.

### On foot

| Action | Xbox controller | Keyboard and mouse |
| --- | --- | --- |
| Move / look | Left stick / right stick | `W` `A` `S` `D` / mouse |
| Fire or throw | `RT` | Left click |
| Aim | `LT` | Right click |
| Pick up, open doors, get in | `X` | `E` |
| Reload | `X` | `R` |
| Jump, climb, open the parachute | `A` | `Space` |
| Sprint | Press the left stick | `Shift` |
| Crouch | `B` | `C` |
| Lie down | Hold `B` | `Z` |
| Roll | `B` while sprinting, or twice while moving | `Ctrl` |
| Switch weapon | `Y` (hold for sidearm) | `Q`, or `1` `2` `3` |
| Grenades | `LB` | `G` |
| Heal | `RB` (hold to choose) | `H` (hold to choose) |
| Melee | Press the right stick | `F` |
| First or third person | Hold the right stick | `V` |
| Single or automatic fire | D-pad left | `B` |
| Torch | D-pad right | `T` |
| Backpack | D-pad up | `Tab` |
| Place a marker | D-pad down | `X` |
| Map | View | `M` |
| Pause | Menu | `Esc` |

### Driving

| Action | Xbox controller | Keyboard |
| --- | --- | --- |
| Accelerate | `RT` | `W` |
| Brake, reverse | `LT` | `S` |
| Steer | Left stick | `A` `D` |
| Handbrake | `A` | `Space` |
| Headlights | D-pad right | `T` |
| Get out | `X` | `E` |

## The island

There are 26 named places, five bridges and 230 buildings, and you can go inside every one. Richer places hold better loot and draw more players. Fort Ravenscar and Kestrel City are the most dangerous places to land.

<img src="docs/images/map.jpg" alt="The in-game map of the whole island, with place names, roads, the river and the flight path">

<table>
<tr>
<td width="50%"><img src="docs/images/kestrel-city.jpg" alt="Kestrel City from the air"><br><b>Kestrel City</b>: apartment blocks, offices and shops.</td>
<td width="50%"><img src="docs/images/port-brannock.jpg" alt="Port Brannock with red cranes and a cargo ship"><br><b>Port Brannock</b>: warehouses, cranes and a cargo ship.</td>
</tr>
<tr>
<td><img src="docs/images/fort-ravenscar.jpg" alt="Fort Ravenscar with watchtowers, barracks and hangars"><br><b>Fort Ravenscar</b>: the best loot on the island.</td>
<td><img src="docs/images/saltwick.jpg" alt="The seaside town of Saltwick with its beach and piers"><br><b>Saltwick</b>: a beach town with boats at the piers.</td>
</tr>
<tr>
<td><img src="docs/images/veil-falls.jpg" alt="A waterfall running into a river between cliffs"><br><b>Veil Falls</b>: quiet, green and short on loot.</td>
<td><img src="docs/images/gull-light.jpg" alt="A red and white lighthouse at sunset"><br><b>Gull Light</b>: a lighthouse on the south-west coast.</td>
</tr>
</table>

## Weapons and gear

| Class | Weapons | Ammo |
| --- | --- | --- |
| Pistol | Kestrel 9 | Light |
| Pistol | Bulldog .44 | Heavy |
| Submachine gun | Wasp, Hornet K | Light |
| Shotgun | Marsh 12, Drake Auto | Shells |
| Assault rifle | Falcon AR | Medium |
| Assault rifle | Sable 7 | Heavy |
| Marksman rifle | Heron DMR | Medium |
| Marksman rifle | Osprey | Heavy |
| Sniper rifle | Goshawk | Heavy |
| Sniper rifle | Condor .50 (supply drops only) | Heavy |

- **Attachments:** red dot, 2x, 4x and 8x scopes, suppressor, compensator, extended magazine and foregrip.
- **Armour:** vests, helmets and backpacks in three levels. Vests and helmets wear out as they take hits.
- **Healing:** bandages, medkits, energy drinks and adrenaline.
- **Grenades:** frag and smoke.

<table>
<tr>
<td width="50%"><img src="docs/images/backpack.jpg" alt="The backpack screen with items, armour and three weapons with their attachments"><br><b>The backpack</b>, where you fit attachments and drop what you don't need.</td>
<td width="50%"><img src="docs/images/third-person.jpg" alt="Third-person view of a firefight in Kestrel City"><br><b>Third person</b>, with your weapons carried on your back.</td>
</tr>
</table>

## Make it your match

| Difficulty | What to expect |
| --- | --- |
| **Recruit** | They notice you late, aim loosely and give you time to answer. |
| **Regular** | A fair fight. They loot, move and shoot back, and they do make mistakes. |
| **Veteran** | They hit what they aim at, use cover and smoke, and come after you. |
| **Elite** | Fast, accurate and patient. One mistake is usually enough. |

Choose from 12 units inspired by special forces around the world. They differ only in looks. The game also keeps your statistics: wins, best weapons and your recent matches, stored only on your Mac.

<table>
<tr>
<td width="50%"><img src="docs/images/setup.jpg" alt="The match setup screen with difficulty and time of day"></td>
<td width="50%"><img src="docs/images/units.jpg" alt="The unit selection screen with 12 special forces units"></td>
</tr>
</table>

## Build it yourself

You need an Apple Silicon Mac, [Node.js](https://nodejs.org) 24 or newer, and Git.

```sh
git clone https://github.com/keegalix/Battle-Royale.git
cd Battle-Royale
npm ci
cd desktop
npm ci
npm run dev
```

`npm run dev` builds the game and opens it. The first run also downloads Electron. To make an installer instead, run `npm run dist` in the same folder. The `.dmg` ends up in `desktop/dist`.

### How it is made

The game is written in TypeScript and drawn with [Three.js](https://threejs.org), bundled by [esbuild](https://esbuild.github.io) and packaged with [Electron](https://www.electronjs.org). The island, models and sounds are all made in code, so the repository has no 3D model, texture or audio files. The target is 60 frames per second on an M1 with 8 GB of memory.

| Folder | What is in it |
| --- | --- |
| [`src/sim`](src/sim) | The rules: movement, weapons, damage, loot, vehicles and the circle |
| [`src/ai`](src/ai) | How the computer players see, decide, fight and drive |
| [`src/world`](src/world) | The island, its roads and its buildings |
| [`src/render`](src/render) | Everything you see: models, animation, effects, sky and water |
| [`src/audio`](src/audio) | Synthesized sound |
| [`src/ui`](src/ui) and [`src/input`](src/input) | Menus, the display, controllers and keyboard |
| [`desktop`](desktop) | The Mac app |
| [`test`](test) and [`dev`](dev) | Tests, and tools that drive the real game |

The simulation runs without graphics, in plain Node, and a match is repeatable from its seed.

### Contributing

Bug reports, ideas and pull requests are welcome. For a bug, [open an issue](https://github.com/keegalix/Battle-Royale/issues) with your Mac model, macOS version and what you were doing.

Before you send a pull request, run these in the main folder:

```sh
npm run check   # type-check
npm test        # all tests, or: npm test loot
```

[CLAUDE.md](CLAUDE.md) describes the code rules, the art style and the performance budget.

## License

Battle Royale is released under the [MIT License](LICENSE), so you can play it, change it and share it. The interface uses the [Barlow](https://github.com/jpt/barlow) typeface, which has its own [SIL Open Font License](https://openfontlicense.org).

This is a work of fiction. The units are named after real ones, but the game is not affiliated with or endorsed by any of them.

<div align="center"><br>Made by khkstudios</div>
