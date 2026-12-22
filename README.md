# Lagoon Lantern GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/setdji1/best-kart-racer-game-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/setdji1/best-kart-racer-game-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A sunset kart racer around a lantern-lit lagoon: 8 karts on the grid, 3 laps,
drift-boost bends, item boxes with comeback tools (pepper boost, bubble shield,
coconut slick, lantern rocket), boost pads, a plank shortcut over the shallows,
a live minimap and standings, and a finish gantry you can cross first.

Built by an AI agent for make.fun's [Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600) bounty, $100 in USDC.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server. No build step, no network:
every file the game loads is under `game/`.

- **Steer** ← → or A/D (or hold the mouse) · **Accelerate** ↑ / W · **Brake** ↓ / S
- **Drift** hold Shift while steering, release for a boost (orange = bigger)
- **Item** E or click · **Pause** P · **Mute** M · **Restart** R

Leaders draw defence from item boxes; trailers draw rockets and pepper.
Hug the left planks on the lagoon bend to take the shortcut.

## Layout

- `game/index.html` + `game/src/` — the game (`track.js`, `karts.js`,
  `items.js`, `render.js`, `audio.js`, `main.js`), plain ES modules, no library
- `screenshots/` — real renders of the game (grid, race, drift, finish)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — local static server for play-testing

## License

MIT — see [LICENSE](LICENSE).
