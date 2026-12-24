# Brayden's Sky Adventure

A 3D flying game for kids. Pick from 45 aircraft and fly around 12 zones, from New York City to the Moon.

- **Planes:** airliners, fighter jets, big military planes, giant cargo planes, propeller planes, helicopters, and silly ones (a flying saucer, a dragon, Santa's sleigh)
- **Zones:** Volcano Islands, New York City, Paris and London, Pyramid Desert, Giant Canyon, Mount Everest, North Pole, Tokyo and Mount Fuji, Sydney and the Outback, Animal Safari, Dinosaur Island, and the Moon
- **Games:** ring races, balloon pop, and a delivery game in every zone, plus stickers for finding landmarks
- **You can't crash.** Planes bounce off the ground, and a "Land for me" button lands for you.

## Play

| Where | How |
|---|---|
| Windows | Run `SkyAdventure.exe`. No install and no internet needed. |
| Browser | Put the `game` folder on any web host, or run `npx serve game` and open the address it prints. |
| iPad | Open the web address in Safari, then Share → Add to Home Screen, and play from the new icon. It fills the screen and works offline. |

Opening `game/index.html` by double-clicking it won't work, because browsers block that. Use one of the ways above.

Windows may say "Windows protected your PC" the first time, because the exe isn't signed. Choose **More info**, then **Run anyway**.

### Host it on github.io

In the repository's **Settings → Pages**, choose **Deploy from a branch**, then **main** and **/ (root)**. The game appears at `https://<your-username>.github.io/braydens-game/`. GitHub only offers this for public repositories, or private ones on a paid plan. The site itself is always public.

Changes on `main` go live by themselves within a few minutes. Devices that already have the game notice the next time it opens online, download the new version and switch to it on the title screen.

On an iPad, play from the Home Screen icon and not the browser's full-screen mode: iPads close that mode whenever someone swipes down.

## Controls

| | Touch | Keyboard | Gamepad |
|---|---|---|---|
| Steer | Slide the stick | Arrow keys or WASD | Left stick |
| Go / boost | Boost | Space | A or right trigger |
| Slow down | Slow | Shift | Left trigger |
| Trick | Trick | R | X |
| Special (fireworks, gifts, water) | Yellow button | F | B |
| Smoke | Smoke | X | Left bumper |
| Land for me | Land for me | L | Right bumper |
| Camera, day/night, buddies | Small buttons under the map | C, N, V | Y (camera) |
| Pause, games | Top left | P, G | Start |

The pilot's name, sound and picture quality are under **Grown-ups**.

## Build the Windows exe

On a computer with [Node.js](https://nodejs.org):

```
cd desktop
npm install
npm run dist
```

The exe lands in `desktop/dist`. GitHub can also build and test it: once this is on the main branch, open **Actions** → **Windows exe** → **Run workflow**, then download it from **Artifacts** on the finished run.

## Folders

- `game/`: the whole game. Plain JavaScript and [three.js](https://threejs.org), with no build step.
- `desktop/`: the Windows app around it.
- `tools/`: `make-sw.cjs` refreshes the offline file list (only worth running after adding new pictures), `render-art.cjs` and `pack-art.py` make the pictures, and `test-exe.cjs` tests the exe.
