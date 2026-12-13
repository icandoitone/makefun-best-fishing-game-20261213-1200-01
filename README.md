[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/icandoitone/makefun-best-fishing-game-20261213-1200-01/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/icandoitone/makefun-best-fishing-game-20261213-1200-01/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

# 🏮 Emberlight Harbour — Mira's Last Cast

A complete, original fishing game for the browser. You are **Mira, the
lantern-keeper** of Emberlight Harbour, and you have one dusk — 150 seconds of
fading light — to fish from the pier before the lanterns burn low. Somewhere in
the deep channel swims the **Old Ember Koi**, and every harbour story says it
only rises at last light.

Everything is drawn on canvas and every sound is synthesized with WebAudio:
no assets, no libraries, no network requests. Open `game/index.html` (or run
`node serve.ts` and visit http://localhost:8080) and fish.

![Title screen](screenshots/1-title.jpg)

## How to play

1. **Aim** with the mouse (or ← →). The dotted arc previews your cast; the
   shallows are safe, the moorings are busy, the deep channel is where the
   rare things live.
2. **Cast** by holding SPACE or the mouse button to charge power, then
   releasing to throw.
3. **Wait and watch the bobber.** Small dips are a fish tasting the bait —
   strike then and it bolts. The big dip with the red **!** is the bite:
   press SPACE / click to hook it, fast.
4. **Reel against the tension meter.** Hold to reel in, release to ease off.
   Push the meter into the red and the line snaps; let it go slack too long
   and the fish shakes the hook. When it gathers itself, a **surge** is
   coming — ease off or lose everything.
5. **Fill the catch log.** Nine species from Lantern Sprat to the legendary
   Old Ember Koi, each with its own weight, price and fight. Catch streaks
   multiply your points. When the sun is gone, the day's worth is tallied:
   every species, every kilo, every coin.

## Controls

| Input | Action |
|---|---|
| Mouse move / ← → | Aim the cast |
| Hold SPACE / mouse, release | Charge power, cast |
| SPACE / click on the big dip | Strike and hook the fish |
| Hold / release SPACE / mouse | Reel in / ease off (tension!) |
| 1 · 2 · 3 | Bait: Garden Worm · Glow Shrimp · Golden Corn |
| P or Esc | Pause |
| M | Mute |
| R | Restart the dusk |
| Enter / click | Start, or fish another dusk |

## Features

- **Full fishing loop** — aim, power cast, nibble-vs-bite timing, and a
  tension-meter reel-in with surges, line snaps and slack escapes.
- **Nine species** with rarity tiers (common → legendary), weight ranges,
  coin values and distinct silhouettes: sprat, mullet, bream, ink squid,
  ember mackerel, velvet ray, dusk tuna, glass eel, and the glowing
  Old Ember Koi.
- **Three baits and three depth zones** that reshape the odds: glow shrimp
  draws the deep rarities, golden corn keeps streaks alive.
- **Streak multiplier, catch log and species collection** (x / 9), and an
  end-of-day tally showing exactly what the day was worth.
- **A living dusk** — the sun sinks as your 150 seconds burn down, the moon
  rises, stars come out, the lighthouse beam sweeps, lanterns reflect on the
  water, and fish shadows cruise beneath the surface.
- **Synthesized sound** — harbour wash, cast whoosh, splashes, nibble blips,
  the bite alarm, reel clicks, line creaks, and a catch chime. M to mute.
- **Best day** saved in `localStorage`. Pause, restart, keyboard + mouse.

## Layout

- `game/` — the static game (`index.html` + `src/main.js`), no build step.
- `screenshots/` — four real renders: title, the bite, reeling the koi, and
  the day's-worth tally.
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes
  `dossier.json` via `vendor/makefun-game.ts`).
- `serve.ts` — tiny local server: `node serve.ts`.

MIT licensed. Tight lines. 🎣
