# Paper Isles 🏝️

An origami open world: fold-paper islands, a paper crane hero, drive the paper car, sail the paper boat. Built as an entry for the make.fun open world bounty.

[![competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

## How to open

Serve `game/` with any static HTTP server (e.g. `python3 -m http.server --directory game`) and open `http://localhost:8000` in desktop Chrome. No build step, no network requests.

## Controls

- **WASD / arrows** — walk (on foot), drive, sail
- **E** — talk to NPCs, enter/exit vehicles, interact
- **M** — toggle the fullscreen map

## Gameplay

- A 4000×3000 deterministic archipelago of folded paper: towns, forest, desert, lake, mountains, open sea
- 6 named landmarks: Foldspire Tower, Crane Monument, Sunken Ruins, Gullwing Light, Peak Shrine, Ribbon Bridge
- Quest chain of 5 tasks via NPC dialogue: visit landmarks, collect 3 paper shards, sail a strait by boat, drive a car route across the isles
- Paper car and paper boat with per-terrain speed (water blocks foot and car; the boat sails only)
- Always-on minimap, quest tracker with toasts, speedometer in vehicles, day/night tint, WebAudio synth
- Finish every task to cross the world — victory screen "WORLD CROSSED"

## Adding content

World layout, biomes and landmarks are data-driven in `game/js/world.js` (seeded generation); quests are a list in `game/js/quests.js` — append a task object to extend the chain without touching other files.

## License

MIT
