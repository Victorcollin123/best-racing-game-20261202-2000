# DUSKLINE GP — Six Cars · Three Circuits · One Sunset

[![make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Victorcollin123/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Victorcollin123/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An original top-down 2D racing game for the [make.fun bounty "Make the best racing game"](https://make.fun/bounty/best-racing-game-20261202-2000): pick a circuit and a car, wait for the lights, and race five AI rivals over three laps at dusk — brake late, drift the corners, and win it in the last turn. Static files only, no network, no build step.

## The game

You are the sixth car on the grid, at the back, with three laps to fix that.

- **Three circuits, three characters** — Duskdale Ring (fast oval, brake late), Viper Switchbacks (snaking straights, carry speed), Helix Corkscrew (chicane + pinched hairpin, brake-turn-go). Every circuit is drawn from its own centreline, with kerbs on the corners and a checkered start/finish band.
- **Four cars, four silhouettes** — Comet (open-wheel dart, quickest launch), Falcon (balanced GT coupe), Badger (boxy tourer, sticks like glue), Wasp (sleek prototype, highest top speed). Acceleration, top speed, grip and steering all differ, and each car is drawn, not sprited.
- **A close field** — five AI rivals follow a racing line with per-driver skill and gentle rubber-banding, so the pack stays together and the race is decided late, not on lap one.
- **Real driving** — velocity-vector physics: steer hard at speed and the car genuinely slides, trailing tyre smoke and skid marks at a speed cost; run wide and grass bogs you down; scrape the wall and sparks fly with speed bleeding away. Corners reward braking early.
- **A start that feels like a start** — 3-2-1 lights, revving on the grid, GO. Live position (3rd/6), lap counter, race timer, best lap, speed readout and speed bar, lap and final-lap banners, and a results table with every driver's best lap, total and gap.
- **Feel** — synthesised WebAudio only (engine hum that follows speed, skid noise, countdown beeps, lap chime, finish fanfare), screen-shake-free but smoke-, spark- and dust-filled, with pause, help, title and results screens and an instant restart.
- **Screens** — title (click a circuit, click a car, start), countdown, race, pause, help, results. Best result is kept in localStorage.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Drive (up accelerate, down brake/reverse, left/right steer) |
| Mouse | Pick circuit / car, start, race again |
| Enter / Click | Start / play again |
| P / Esc | Pause / resume |
| H | Help |
| M | Mute / unmute |
| R | Instant restart |
| Q | Back to the menu |

## Play it

Serve `game/` with any static server and open `game/index.html` in desktop Chrome:

```sh
node serve.ts   # http://localhost:8080
```

## Structure

| File | Job |
| --- | --- |
| `game/src/config.js` | World, the three circuits, the four cars |
| `game/src/track.js` | Centreline geometry, nearest-point and lookahead queries |
| `game/src/car.js` | Car physics, wall scrape, off-track drag, the drawn silhouettes |
| `game/src/ai.js` | AI racing line, corner braking, rubber-banding |
| `game/src/world.js` | Grid, countdown, laps, positions, particles, collisions, results |
| `game/src/render.js` | Circuit, cars, HUD, title / help / pause / results screens |
| `game/src/audio.js` | Synthesised WebAudio: engine, skid, beeps, chimes |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/shots.js` | Deterministic screenshot scenes (`?shot=start\|race\|drift\|finish&seed=1`) |
| `game/src/main.js` | Boot, fixed-step loop, screen flow |
| `game/src/random.js` | Seeded random |
