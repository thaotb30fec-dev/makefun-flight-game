# Ridgeline Run

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/thaotb30fec-dev/makefun-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/thaotb30fec-dev/makefun-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A low-altitude valley flight game for the make.fun best-flight-game bounty
(best-flight-game-20261126-0057). Fly a little prop plane down a winding
river valley between ridge walls, thread the glowing target rings, and reach
the ridge pass 10,000 m down the valley — with 3 lives, a lit instrument
cluster, and synth engine sound. Original game: its own idea, art, sounds
and names.

## How to play

Open `game/index.html` in a desktop browser (or run `node serve.ts` and open
http://localhost:8080). No network is needed; everything is static files.

- **← → / A D** — steer (bank and turn)
- **↑ ↓ / W S** — climb and descend
- **Shift** — throttle up, **Ctrl** — throttle down
- **Mouse** — move to steer, hold the button for throttle
- **Enter / Space / click** — start, restart
- **P** — pause, **M** — mute, **R** — restart

Fly through a glowing ring for 100 points (chaining rings builds a combo
multiplier). Every metre flown scores 1 point. Hitting a ridge costs a life;
3 crashes end the run. Clearing the pass at 10,000 m wins, with a time bonus.

The HUD shows altitude (feet), speed (knots) and heading (degrees), the
score, rings collected, lives, a throttle gauge, an artificial horizon, and
a progress bar to the pass. A flashing PULL UP warning appears when the
ground gets close.

## Shots

`shots.json` lists the four staged screenshots: title over the runway,
mid-flight through the rings, a low chase over the river, and the crash
screen. Each is staged by `game/src/shots.js`, which plays the real rules
forward with an autopilot from a fixed seed, so every shot is a frame of a
real game.

## Layout

- `main.ts` — entrypoint: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — tiny static server for local play-testing.
- `shots.json` — the four screenshot scenes and their query strings.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `game/index.html` — the page, a full-window canvas.
- `game/src/config.js` — every shared constant.
- `game/src/random.js` — seeded RNG and the terrain's value noise.
- `game/src/world.js` — the valley, the rings, the flight physics.
- `game/src/render.js` — the pseudo-3D chase view, the plane, the HUD.
- `game/src/input.js` — keyboard and mouse.
- `game/src/sound.js` — Web Audio synth: engine, wind, ring, crash.
- `game/src/shots.js` — autopilot staging for the screenshots.
- `game/src/main.js` — boot, the fixed-step loop, the four screens.

## License

MIT — see LICENSE.
