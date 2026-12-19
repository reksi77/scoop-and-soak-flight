# Scoop & Soak — Canyon Fireline

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/reksi77/scoop-and-soak-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/reksi77/scoop-and-soak-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**6 fires · 3 lakes · 1 water bomber.** You fly Tanker 7, a red-and-white
twin-engine airtanker on floats, over a canyon valley of pine forest, a
winding river and three scoop lakes. Skim a lake low and slow to fill the
belly tank, climb, line up the glowing drop ring over a wildfire, and let
3,000 litres fall — leading the wind and your own airspeed, because the
water keeps both. Heat cooks your hull low over a fire, fuel burns every
minute, and the canyon strip is the only place to refuel and repair.

Built for the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200).
Plain static HTML/CSS/JS, no libraries, no network: open `game/index.html`
offline, or serve locally with `node serve.ts` and visit
<http://localhost:8080>. `node main.ts` packages `game/` + `screenshots/`
and writes `dossier.json` (locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`).

## How to fly

| Control | Action |
|---|---|
| ← → or A / D | Bank and turn (mouse also steers) |
| ↑ ↓ or W / S | Pitch — climb and dive |
| Shift / Ctrl | Throttle up / down |
| Space | Drop the water tank |
| P · M · R | Pause · mute · restart sortie |
| 1 / 2 / 3 | Buy an upgrade between sorties |
| Enter / click | Start, next sortie |

## The job — 3 sorties, 6 fires

1. **Save the Lookout** — two fires climbing toward the tower; scoop Mirror Lake. Wind 7 kt.
2. **Protect the Village** — wind pushes two fires at the roofs; Heron Lake is your water. Wind ~13 kt.
3. **Night Ember Storm** — dark, gusting 18 kt, two ember fires north. Fly the instruments.

## Systems, with numbers

- **Flight model** — throttle/pitch/bank with energy trading: nose-up bleeds
  knots, diving gains them; **stall below 62 kt** (shudder, nose drops);
  a full tank adds weight, drag and wallow; turn rate follows bank and speed.
- **Scoop loop** — skim a lake under ~40 ft and **118 kt** to fill at
  1,500 L/s up to **3,000 L**, with spray, wake and rising drag.
- **Physical drops** — the curtain falls under gravity carrying your velocity
  and drifting with the wind; splash radius grows with litres; a direct soak
  can kill a fire in one pass, a glancing one only shrinks it — and fires
  creep back if ignored. Points scale with soak, +500 for a fire out.
- **Heat + hull** — low inside a fire's column damages the hull up to
  15%/s; land on the strip to repair. Hull 0 or terrain impact ends the run.
- **Fuel + landing** — burn rises with throttle; landing needs the strip,
  under **102 kt**, aligned and level. Refuel/repair while rolling.
- **Upgrades between sorties** — Bigger Tank +1,500 L (600 pts), Heat Shield
  halves heat damage (500 pts), Strong Engine +22% climb power (700 pts).
- **Instruments** — ALT ft / SPD kt / HDG° big numerals, compass tape,
  artificial horizon, vertical-speed, throttle/fuel/tank/hull bars, valley
  minimap (lakes, strip, village, fires, heading arrow), mission panel,
  target arrow with distance, stall/heat/low-fuel warnings.
- **World** — projected heightfield canyon (walls past 1,400 ft), river,
  3 named lakes, pine forest, lookout tower, village, lit airstrip, smoke
  columns, embers, day → dusk → night palettes across the sorties.
- **Audio** — fully synthesised WebAudio: engine drone tracking throttle,
  wind rush tracking airspeed, scoop splash, drop whoosh, fire hiss,
  stall/heat alarms. M mutes.

## Source layout — one job per file

- `game/src/main.js` — game shell, fixed-step loop, sortie flow, `?shot=` states
- `game/src/world-terrain.js` — valley heightfield, lakes, river, runway, forest
- `game/src/flight-model.js` — throttle/pitch/bank, stall, scoop, heat, landing
- `game/src/missions-fires.js` — 3 sorties, 6 fires, physical drops, upgrades
- `game/src/render-scene.js` — sky, projected terrain, fires, rings, spray
- `game/src/render-plane.js` — Tanker 7 herself, banking in chase view
- `game/src/hud-instruments.js` — instruments, minimap, panels, screens
- `game/src/input-controls.js` — keyboard + mouse
- `game/src/audio-synth.js` — synthesised engine/wind/effects
- `main.ts` — packages the entry and writes the dossier; `serve.ts` — local server

Screenshots are real renders of the game via its deterministic
`?shot=cover|scoop|night|landing` states (see `shots.json`).

MIT licensed — see `LICENSE`.
