# Isle Invent

Isle Invent is a small voxel sandbox that takes place on a floating sky island. A grassy 48 × 44 × 48 world is generated with a lumpy top, a cone of dirt and stone underneath, a handful of trees and a spring-fed pool, all hanging above the clouds. Everything is built from cubes you can dig out and put back.

There are five building block types — grass, dirt, stone, wood and leaves — plus a sixth slot holding the **coin machine**. You can walk, jump, sprint, swim in the pond and reshape the island as you please.

The twist is the coin machine. Placing one is free, but left-clicking a machine block doesn't break it: it fires the machine, and for thirty seconds sixteen golden coins orbit the whole island while a countdown sits in the top-right corner. Hit it again before the timer runs out to keep the coins flying.

The game is plain JavaScript and WebGL2 with no libraries, no build step and no assets — the terrain, water, sky and coins are all generated in code.

## How to run it

Point a modern desktop browser with WebGL2 support at `game/index.html` and the island loads straight from disk.

If your browser blocks something when opening the file from disk, serve the repository root instead and visit `/game/`:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/game/index.html>.

Click the page to capture the mouse and start playing. Press `Esc` to release it and pause.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Walk |
| Mouse | Look around |
| `Space` | Jump, or swim up in water |
| `Shift` | Sprint, or swim down in water |
| Left click | Break a block (or start a coin machine) |
| Right click | Place the selected block |
| `1` – `5` | Select grass, dirt, stone, wood or leaves |
| `6` | Select the coin machine |
| `Esc` | Release the mouse and pause |

The block palette along the bottom of the screen is also clickable.

## Screenshots

![The floating island seen from spawn](screenshots/01-island-view.jpg)
![Breaking a block out of the terrain](screenshots/02-block-breaking.jpg)
![Coins orbiting the island after starting a coin machine](screenshots/03-coin-machine.jpg)
![Swimming in the island pond](screenshots/04-swimming.jpg)

## License

Isle Invent is released under the MIT License. See [LICENSE](LICENSE) for the full text.

## make.fun badge

[![make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/sitiamara29/skyblock-voxel-sandbox/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/sitiamara29/skyblock-voxel-sandbox/reward.svg)](https://make.fun/bounty/make-minecraft-01)
