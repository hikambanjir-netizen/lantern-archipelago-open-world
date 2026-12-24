# 🏮 Lantern Archipelago — Courier of the Drowned Roads

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/hikambanjir-netizen/lantern-archipelago-open-world/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/hikambanjir-netizen/lantern-archipelago-open-world/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open-world courier RPG in the browser. Seven towns across six island biomes —
harbor, pine forest, wheat plains, snow peak, desert oasis, swamp and volcano
shore — connected by timber causeways over the straits and by open water you can
sail. Take delivery contracts from guild givers, race the bell on foot, horseback
or under sail, gather fallen sky-shards, discover landmarks, fight wolves and
slimes, and relight the seven **Great Lanterns** to win.

![Port Lantern at golden hour](screenshots/1-cover.jpg)

## Features

- **A real open world** — 168×124-tile seeded archipelago, hand-placed towns and
  landmarks, roads and bridges carved between them; cross it however you like.
- **Courier loop** — accept a parcel in one town, deliver it to another before
  the bell for a speed bonus; coins, XP, levels, a shop with permanent upgrades
  (scarlet sail, causeway boots, lantern-heart), inns to rest at.
- **Two mounts** — call your horse on land, launch your boat beside water,
  beach it at any shore.
- **Living world** — 30 named NPCs with dialogue, sheep, deer, gulls and fish,
  day/night cycle with lantern glow, rain and mist, fireflies, chimney smoke,
  a rotating windmill, a sweeping lighthouse beam, waterfalls.
- **Cartography** — minimap, compass with objective diamond, dotted route trail,
  and a full map (M) with fog of war, dashed route and a courier ledger.
- **Combat & collection** — sword swings, wolf packs and slimes with loot,
  42 sky-shards, 8 discoverable landmarks, game-over rescue and a win ending.
- **Generated audio** — WebAudio plucked-string theme that changes at night,
  plus synthesized effects. No assets, no network: every pixel and note is code.
- **Autosave** — progress persists in `localStorage`.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows / hold mouse | Walk, ride or sail |
| Shift | Sprint |
| E | Talk · accept / deliver · light a Great Lantern · shop · rest |
| F | Mount horse · launch / beach boat |
| Space / J / click | Sword swing |
| M | Full map |
| Q | Courier journal (quest log) |
| H | Help |
| P / Esc | Pause |
| N | Mute |

## Run it

Static files, no build step:

```sh
python3 -m http.server 8080 --directory game
# open http://localhost:8080
```

Hand-in program (Node 22): copies `game/` + `screenshots/` to `/output` and
writes `dossier.json` via the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshot scenes are deterministic: `game/index.html?shot=cover|map|night|wilds`
stages real game state (position, hour, weather, contract, UI) for each shot.

## Layout

- `game/src/world.js` — seeded terrain, biomes, towns, roads, spawns, quests
- `game/src/render.js` — canvas renderer: terrain, buildings, characters, light
- `game/src/ui.js` — HUD, compass, minimap, full map, dialogue, shop, screens
- `game/src/main.js` — game state, input, simulation, interactions, shot scenes
- `game/src/audio.js` — generated music and sound effects
- `game/src/rng.js` — deterministic RNG and fractal noise

MIT licensed. Built for the make.fun open-world bounty:
https://make.fun/bounty/best-open-world-game-20261224-0000
