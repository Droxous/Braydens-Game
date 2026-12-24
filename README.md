# Sky Adventure

A 3D game for kids: fly, drive and sail. Pick from 45 aircraft, 16 cars and 12 boats, and explore 15 maps, from New York City to Toy Land and the Moon.

- **Planes:** airliners, fighter jets, big military planes, giant cargo planes, propeller planes, helicopters, and silly ones (a flying saucer, a dragon, Santa's sleigh)
- **Cars:** race car, police car, ambulance, fire truck, monster truck, school bus, ice cream truck, dump truck, tank, moon rover, a dinosaur car and more
- **Boats:** speedboat, jet ski, pirate ship, cruise ship, submarine, hovercraft, a giant rubber duck and more
- **Every map has a road and a boat route.** One button swaps between plane, car and boat on the spot. Cars float and boats grow wheels, so nobody gets stuck.
- **Maps:** Volcano Islands, Super Speedway, Treasure Islands, Toy Land, New York City, Paris and London, Pyramid Desert, Giant Canyon, Mount Everest, North Pole, Tokyo and Mount Fuji, Sydney and the Outback, Animal Safari, Dinosaur Island, and the Moon
- **Games:** races, balloon pop, and a delivery game on every map, plus stickers for finding landmarks
- **Rescue missions:** every plane, car and boat has its own job. The fire truck puts out fires, the ambulance picks people up, the school bus collects kids.
- **Build your own track:** in Toy Land, draw a road with a finger, add loops, jumps and toys, then race on it. Three tracks are kept.
- **Paint shop:** colors, patterns, stickers and a number for every plane, car and boat
- **Weather:** sun, rain, snow and thunderstorms, with puddles, rainbows and snowmen
- **Two players:** split screen on a computer. Race, pop balloons, play tag or just explore, with two controllers, one controller and the keyboard, or one shared keyboard.
- **You can't crash.** Everything bounces, and a "Land for me" button lands for you.

## Play

| Where | How |
|---|---|
| Windows | Run `SkyAdventure.exe`. No install and no internet needed. |
| Browser | Put the `game` folder on any web host, or run `npx serve game` and open the address it prints. |
| iPad | Open the web address in Safari, then Share → Add to Home Screen, and play from the new icon. It fills the screen and works offline. |

Opening `game/index.html` by double-clicking it won't work, because browsers block that. Use one of the ways above.

Windows may say "Windows protected your PC" the first time, because the exe isn't signed. Choose **More info**, then **Run anyway**.

### Host it on github.io

In the repository's **Settings → Pages**, choose **Deploy from a branch**, then **main** and **/ (root)**. The game appears at `https://<your-username>.github.io/<repository-name>/`. GitHub only offers this for public repositories, or private ones on a paid plan. The site itself is always public.

Changes on `main` go live by themselves within a few minutes. Devices that already have the game notice the next time it opens online, download the new version and switch to it on the title screen.

On an iPad, play from the Home Screen icon and not the browser's full-screen mode: iPads close that mode whenever someone swipes down.

## Controls

| | Touch | Keyboard | Gamepad |
|---|---|---|---|
| Steer | Slide the stick | Arrow keys or WASD | Left stick |
| Turbo | Turbo | Space | A or right trigger |
| Slow down, back up | Slow / Back | Shift | Left trigger |
| Trick | Trick | R | X |
| Special (fireworks, siren, cannon, gifts) | Yellow button | F | B |
| Swap plane, car, boat | Green button | V | Left bumper |
| Smoke | Menu → Smoke | X | |
| Land for me | Land for me | L | Right bumper |
| Camera | Camera button | C | Y |
| Day/night, weather, buddies | Menu | N, K, B | |
| Start this ride's job | Heart button | J | |
| Menu, games | Menu (top left) | Esc | Start |
| Main menu | Menu → Main menu | H | |

The pilot's name, sound and picture quality are under **Grown-ups**. The name is "Captain" until you type one, and it stays on that device.

### Two players

**2 players** is on the title screen on computers. It is hidden on iPads and phones, where half a screen is too small.

| | Blue, shared keyboard | Red, shared keyboard | Controller |
|---|---|---|---|
| Steer | WASD | Arrow keys | Left stick |
| Turbo | Space | Enter | A or right trigger |
| Trick | E | . | X |
| Special | Q | / | B |
| Pause | Esc | Esc | Start |

With one controller, the other player gets the whole keyboard (Space, R and F). The round yellow button between the two cards swaps who has what. The faster ride is slowed down a little, so any two rides can race each other.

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
- `tools/`: `make-sw.cjs` refreshes the offline file list (run it after adding files), `render-art.cjs` and `pack-art.py` make the pictures, and `test-exe.cjs` tests the exe.
