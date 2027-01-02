Nothing in the game is random in the usual sense. Every game begins with one random number, the seed, and all luck is worked out from it. The same seed with the same choices always gives the same game.

The clever part is that luck comes in separate streams. Each car has its own stream for each lap and each purpose, so calling one driver into the pits cannot change whether another one spins ten laps later.

## Why that matters
- **Your decisions have clean effects.** When you change an order, the lap is run again with the same luck. Only the consequences of your order differ.
- **Races can be replayed** from a small record instead of storing every lap. See [[Saves and Replays]].
- **The lab can compare fairly.** Two settings can be tried on the very same races.

> [!example] What this looks like in a race
> Your driver is going to draw a bad roll for a mistake on lap 30. Saving the tires lowers the chance that this roll counts, and pushing raises it. The roll itself does not change.

## How a stream is made
`rngFor(seed, ...keys)` mixes the seed with a few numbers that name the purpose. The result starts a small generator that gives numbers from 0 up to 1. `gaussian` turns two of those into a bell curve with an average of 0 and a standard deviation of 1.

Seeds are nested: the game’s seed gives a seed for each season, and that gives a seed for each race. The 2026 season uses the game’s own seed as it is.

## All streams
Inside a race, from the race’s seed:

| Key | Used for | Separate for each |
| --- | --- | --- |
| 1 | The weather | Race |
| 2 | Misjudged plans, and which style a rival picks | Car |
| 3 | Form on the day | Car |
| 4 | Qualifying | Car |
| 5 | Lap-to-lap variation, the launch, a flat tire giving up | Car and lap |
| 6 | Mistakes, breakdowns, punctures | Car and lap |
| 7 | Pit stops | Car and lap |
| 8 | Passing and contact | Car and lap |
| 9 | Safety cars | Lap |
| 10 | Whether advice is wrong | Incident and car |
| 11 | Whether a crew notices a change of weather | Car and lap |
| 12 | How long a wet track is expected to last | Team and lap |
| 13 | New plans during the race | Car and lap |
| 14 | Which part is damaged | Car and lap |
| 15 | Rivals who gamble on rain | Car |
| 300 to 304 | The rain forecast | Race |
| 310 | How a crew misjudges a wet track | Team |
| 320 | What your drivers feel in the wet | Car and lap |

Around the races, from the season’s seed:

| Key | Used for |
| --- | --- |
| 100, 101 | Race seeds, and how rivals develop |
| 200 to 203 | Sponsors, technical directors and drivers on offer, and your own drivers in the winter |
| 210 | A second point from training |
| 220, 221 | Sponsor offers and names |
| 230 | Whether a part works |
| 240, 241 | Candidates for a job and their names |
| 250 | Drivers without a seat |
| 260 | Investors |
| 270, 271 | Which event happens, and whether a risky answer goes wrong |
| 400, 410 to 412 | Season seeds, aging, engines and rival cars |

## What you can do with it
Choices that look random are settled by when you make them, not by how often you look. Offers and candidates stay the same until the next race or the next round of candidates, so closing and opening a screen never changes them. Whether a part works depends on the race it is finished after and on which part it is.

## In the code
- {{src/sim/rng.ts#createRng}}, {{src/sim/rng.ts#rngFor}} and {{src/sim/rng.ts#gaussian}}
- {{src/sim/race.ts#STREAM}} lists the keys inside a race.
- {{src/sim/season.ts#yearSeed}} and {{src/sim/season.ts#raceSeed}}
!check src/sim/race.ts ::   gamble: 15,
!check src/game/car-parts.ts :: 230, save.racesCompleted, index,
