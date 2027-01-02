The lab is a page that runs many races, seasons or whole games with changed settings and shows what comes out. It uses the same rules as the game, so its results tell you what a change would do before you make it.

## Where it is
The page is `/lab`. It exists during development and where `NEXT_PUBLIC_ENABLE_LAB` is `1`, and is hidden from the public game. The same experiments run from the command line with `npm run season`. Nothing from the lab ever reaches a save.

## What you can run
- **Races** on one track
- **Seasons** of 23 races with fixed teams
- **Full games** of several seasons, with money, sponsors, parts and winters, played by a made-up manager
- **One setting at several values**, to see how the results change

Each run uses all processor cores but one. The same settings and seed always give the same results.

## The made-up managers

| | Careful | Balanced | Spender |
| --- | --- | --- | --- |
| Keeps after signing everyone | {{= ["careful","balanced","spender"].map(p=>M(auto.POLICIES[p].keepAfterSigning)).join(" | ").replaceAll("$0K","Nothing")}} |
| Never spends below | {{= ["careful","balanced","spender"].map(p=>M(auto.POLICIES[p].reserve)).join(" | ").replaceAll("$0K","Nothing")}} |
| Riskiest part | {{= ["careful","balanced","spender"].map(p=>P(auto.POLICIES[p].mostRisk)).join(" | ")}} |
| Highest building level | {{= ["careful","balanced","spender"].map(p=>auto.POLICIES[p].highestFacility).join(" | ")}} |
| Best staff hired | {{= ["careful","balanced","spender"].map(p=>auto.POLICIES[p].highestSkill).join(" | ")}} |

They follow all advice in races, never edit a strategy and never rush a part. A good player should do better than any of them, so their results are a floor.

## The numbers behind a race
These are the settings that the lab can change and that the game reads from one place:

{{table:tuning}}

What they mean is written next to each one in {{src/sim/tuning.ts#Tuning}}. Prices can be scaled in the lab too, see {{src/game/prices.ts#GAME_PRICES}}. Other numbers sit next to the rule they belong to, and the notes point to them.

## Changing the balance
1. Try the value in the lab.
2. Change it in `src/data` or `src/sim/tuning.ts`.
3. Raise `RACE_RULES` if the same race now ends differently. See [[Saves and Replays]].
4. Run the tests. Several play whole seasons, and fail if the balance tips over.
5. Correct these notes where a test says that they no longer fit, and write them out again. The README says how.

## In the code
- {{src/lab/settings.ts}} has the controls and {{src/lab/simulate.ts}} runs the samples.
- {{src/sim/tuning.ts#withTuning}} and {{src/game/prices.ts#withPrices}} put the game’s values back afterwards.
- {{src/game/autoplay.ts#POLICIES}} and {{src/game/autoplay.ts#playGame}}
- {{scripts/season.ts}} is the command line.
