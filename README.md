# Lumen Labyrinth

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/dita-nih/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/dita-nih/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game about carrying light through the dark. You are the Lantern
Keeper: each labyrinth hides a **golden key**, a locked **exit portal**,
scattered **stars** — and **wardens** that hunt your light.

- **A maze you can see** — ten seeded procedural labyrinths (Ember Deep to
  Heart of Light), each with its own palette, raised stone walls, and a warm
  lantern glow that follows you through fog of war.
- **A way out worth finding** — the exit portal pulses with light and stays
  chained until you carry the golden key. An edge arrow (gold for the key,
  cyan for the exit) always points the way.
- **A map that fills as you go** — your lantern reveals tiles permanently;
  the minimap fills in explored corridors, stars, wardens and your position,
  with an explored-percentage readout.
- **A run that is timed and counted** — every level has a countdown timer,
  a step counter, a star tally and a score. Finish fast with stars in hand
  for a ★★★ rating; progress and ratings are saved between visits.

## Play

- Move with **WASD / arrow keys**, click any tile to walk there, or use the
  on-screen arrows on touch devices.
- **P** pause · **R** restart · **M** mute · **H** help.
- Wardens patrol, then hunt by shortest path when you come near. A touch
  costs a life (three per level); a 🛡 shield blocks one strike.
- Power-ups: 🔆 brighter lantern · 👢 swift boots · 🛡 shield · ⏳ +15s.
- Sound is procedural WebAudio — no audio files, nothing to download.

## Run it

The game is static files with no build step and no network requests:

```sh
node serve.ts          # then open http://localhost:8080
# or open game/index.html in desktop Chrome directly
```

Hand the entry in (copies `game/` + `screenshots/` to the output folder and
writes `dossier.json` with the vendored make.fun library):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Requires Node 22+ for `main.ts`/`serve.ts`; the game itself is plain
HTML/canvas/JavaScript with zero dependencies.

## Layout

- `game/index.html` — page, HUD, minimap, screens
- `game/src/game.js` — maze generation, wardens, rendering, audio, input
- `main.ts` — entrypoint: copies the game out and builds the dossier
- `vendor/makefun-game.ts` — make.fun kit library (unchanged)
- `screenshots/` — four real renders of the game (`?shot=1..4` stages them)

## License

MIT — see `LICENSE`.
