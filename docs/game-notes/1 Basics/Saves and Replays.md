The save lives in your browser and nowhere else. It is written after every race and every purchase, and holds the whole team. There is no account, so another browser or device starts a new game, and clearing the site’s data deletes the save.

## What is stored

| Key in the browser | Holds |
| --- | --- |
| `team-principal:save` | The team and its season |
| `team-principal:save:v1` | An older copy, only read when there is no newer one |
| `team-principal:opening:v1` | The choices made while founding the team |

If the browser refuses to store anything, as in some private windows, the game goes on from memory until you close the tab. Two open tabs share one save. Each purchase reads the save again first, so the same money cannot be spent twice.

> [!warning] A race under way is not saved
> Only finished races count. Close or reload the page during a race and it starts again from the grid, with the same weather and the same luck. See [[Quirks and Gaps]].

## Old saves
Each save has a `schema` number, now {{= saves.SAVE_SCHEMA}}. When the shape of a save changes, a step is added that brings older ones up to date. The steps run one after another, so a save from any version can catch up.

- A save from a **newer** version is left alone, and you are asked to load the page again.
- A save that **makes no sense** is left alone too, and you can choose to start over.

Nothing is ever written on top of a save that could not be read.

## Replays
Storing every lap of a season would not fit in a browser. Instead, each finished race keeps a short record: the seed, the ratings of every car, your plans and your orders. Since luck comes from the seed, running the race again gives every lap back.

A record only works under the rules it was made with. `RACE_RULES`, now {{= rules.RACE_RULES}}, goes up whenever the same race would end differently. A replay whose results do not match what was stored is thrown away rather than shown.

## In the code
- {{src/db/local-store.ts#createLocalStore}} and {{src/db/local-save.ts}}
- {{src/game/save-upgrades.ts#upgradeSave}}, with the steps in {{src/game/save-upgrades.ts#STEPS}}
- {{src/game/race-record.ts#recordRace}} and {{src/game/race-record.ts#replayRace}}
- The README explains how to add a step: {{README.md}}
!check src/db/local-save.ts :: "team-principal:save:v1",
