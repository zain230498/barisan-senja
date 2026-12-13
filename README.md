# barisan-senja

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zain230498/barisan-senja/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zain230498/barisan-senja/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Barisan Senja — Taklukkan Teluk** is an original turn-based tactics game
set in an Indonesian archipelago at dusk. Lead the teal Senja banner against
the ember-red Bara across three stages: a river crossing, villages between
hills, and the fort at Teluk Senja. It plays offline in a desktop browser
from its own static files — no network, no build step, no libraries.

## How to play

- Click a teal unit: blue tiles are its movement range, red frames are
  enemies it can strike, green frames are allies a healer can mend.
- Move first, then act: attack, heal, capture a village, seize the fort,
  or wait. Undo is available until the unit acts.
- Before attacking, read the **combat forecast**: damage, hit %, crit %,
  weapon-triangle and terrain effects, and whether the enemy counterattacks.
  Click the target again to commit, right-click to cancel.
- Six classes with a counter triangle — Pedang > Tombak > Kuda > Pedang —
  plus Pemanah (range 2–3), Meriam Bambu (range 2–4, splash damage), and
  Tabib (healer, range 1–2). Both armies field the same six classes.
- Terrain matters: forest and hills protect, height and flanking add
  damage, rivers block movement except at bridges, villages and the fort
  heal their occupier each turn.
- Win by routing the Bara or seizing the fort. Lose if your banner falls.
- The enemy AI focus-fires wounded units, hunts healers and ranged units,
  respects matchups, uses cover, retreats to healing ground, and heals its
  own. Press **T** to see the danger zone it threatens next phase.
- Shortcuts: Enter ends the turn, Space selects the next unit, Esc cancels,
  H shows help, M mutes the synthesised sound.

## Run it

Open `game/index.html` in a desktop browser, or serve it locally
(the local server is only a convenience for play-testing; the game
itself needs no server and makes no network requests):

```sh
node serve.ts
# then open http://localhost:8080
```

## Layout

- `game/index.html` — the page (1280×720 canvas).
- `game/src/config.js` — terrain, unit classes, and the three stage maps.
- `game/src/board.js` — movement ranges, paths, attack rings, danger zone.
- `game/src/combat.js` — forecasts, hit/crit resolution, splash, counters.
- `game/src/ai.js` — enemy planning: target scoring, healing, retreats.
- `game/src/render.js` — painted terrain, unit figures, HUD, forecast card.
- `game/src/audio.js` — synthesised WebAudio sounds, no audio files.
- `game/src/main.js` — state, input, turn flow, and animation.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the
  output and writes `dossier.json` with the vendored make.fun library.
- `screenshots/` — real renders of the game, cover first.

## License

MIT — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
