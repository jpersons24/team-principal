The game is a Next.js app in TypeScript that runs entirely in the browser. The rules are plain functions that take a save and return a new one. Nothing in them knows about React, which is why the same rules run in the game, in the tests and in the [[Simulation Lab and Balance|simulation lab]].

| Folder | What it holds | May depend on |
| --- | --- | --- |
| `src/sim` | The race simulation: laps, tires, weather, strategy. Also the types of a save. | Nothing else |
| `src/data` | Numbers and names: prices, tracks, drivers, teams, facilities | `src/sim` types |
| `src/game` | The rules around a race: money, sponsors, parts, morale, winter, and the live race | `src/sim`, `src/data` |
| `src/db` | Keeping the save in this browser | `src/game` |
| `src/lab` | Running many races or games at once to test the balance | `src/game`, `src/sim` |
| `src/components` | Everything you see | All of the above |
| `scripts` | `npm run season`, the same experiments from the command line | `src/game`, `src/sim` |
| `docs/game-notes` | The source of these notes, turned into this folder by `npm run notes` | All of the above |

## Where to change what

| To change | Look in |
| --- | --- |
| How much the car, driver or tires matter | {{src/sim/tuning.ts}} |
| Prices, prize money, starting budget | {{src/data/economy.ts}} |
| Parts and what they give | {{src/data/car-parts.ts}} |
| Buildings | {{src/data/facilities.ts}} |
| Sponsor deals and reputation | {{src/data/sponsors.ts}} |
| Moods | {{src/data/morale.ts}} |
| Wages, candidates, traits | {{src/data/staff.ts}} |
| How drivers learn | {{src/data/driver-form.ts}}, {{src/data/training.ts}} |
| Payout, aging, next year’s cars | {{src/data/winter.ts}} |
| Messages in the inbox | {{src/game/event-list.ts}} |
| Tracks | {{src/data/tracks.ts}} |
| Chances inside a race that have no named setting | {{src/sim/race.ts}} |

> [!warning] A change to the race means a new rules number
> If the same race would end differently than before, `RACE_RULES` in {{src/sim/rules.ts#RACE_RULES|rules.ts}} has to go up. Otherwise old races would be replayed under new rules. A test fails as a reminder. See [[Saves and Replays]].

## How a race is put together
1. {{src/sim/season.ts#createEntries}} lists both cars of every team with their ratings.
2. For your two cars, the bond with the engineer, the facilities and the mood are added, in that order, in {{src/game/race-day.ts#nextRace}}.
3. {{src/sim/race.ts#createRace}} makes the weather, the plans and the grid.
4. {{src/sim/race.ts#advanceLap}} runs one lap at a time until the flag.
5. {{src/sim/race.ts#createReport}} turns the finished race into tables.

The design document, {{docs/design-doc.md}}, says what the game is meant to become. These notes say what the code does today.
