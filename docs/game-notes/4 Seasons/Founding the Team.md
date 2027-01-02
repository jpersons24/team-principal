A new game begins with {{= M(eco.STARTING_BUDGET)}} and five choices: a sponsor, an engine, a technical director and two drivers. Together they set how fast the first car is and how long the money lasts. You can change your mind until you start the season.

## The engine

{{table:engines}}

Paid for the whole season at once. The ratings go straight into the car.

## The technical director
Five are on offer, with skills around 42, 52, 61, 70 and 80. Talent gets expensive quickly:
```text
salary = $8M × (skill ÷ 80) ^ 2.8        give or take 10%
```
| Skill | 42 | 52 | 61 | 70 | 80 |
| --- | --- | --- | --- | --- | --- |
| Salary | {{= [42,52,61,70,80].map(s=>M(Math.round(offers.directorSalary(s)/1e5)*1e5)).join(" | ")}} |
| First car’s aero | {{= [42,52,61,70,80].map(s=>opening.startingAero(s)).join(" | ")}} |

The first car’s aero is `56 + skill × 0.1`, so the best director starts only {{= opening.startingAero(80)-opening.startingAero(42)}} points ahead of the worst. They earn their pay over time, with better parts and more research. See [[Car Development]].

## The drivers
Ten of the 15 reserve drivers are on offer, two of each type:

{{table:driverTypes}}

Both seats are filled from the same pool. One driver can be made number one. See [[Driver Contracts and Swaps]].

## The sponsor
Five offers, one of each style, for up to the whole season. See [[Sponsors and Reputation]].

## What everyone starts with

| | |
| --- | --- |
| Reputation | {{= eco.STARTING_REPUTATION}} |
| Research | {{= fac.STARTING_RESEARCH}} points |
| Mood | {{= eco.STARTING_MORALE}} for everyone, {{= eco.STARTING_MORALE+eco.NUMBER_ONE_TEAMMATE_MORALE}} for a number two driver |
| Strategist, engineers, pit crew | Skills of {{= teams.SAMPLE_PLAYER_TEAM.staff.strategist}}, {{= teams.SAMPLE_PLAYER_TEAM.staff.raceEngineers.join(" and ")}}, and {{= teams.SAMPLE_PLAYER_TEAM.staff.pitCrew}} |
| Buildings | None |

## The budget
A choice that would put you over budget is refused, but one that saves money is always allowed. The screen shows how many races the money covers without prize money or a new sponsor. Each race costs {{= M(opening.newTeamCost())}}.

> [!example] The cheapest and the dearest
> The Honda engine and the weakest director leave about {{= M(eco.STARTING_BUDGET-8.5e6-Math.round(offers.directorSalary(42)/1e5)*1e5)}} for drivers and racing. Mercedes and the best director leave about {{= M(eco.STARTING_BUDGET-25e6-8e6)}}.

Your team takes the 12th place on the grid. A name already used by a rival is refused, and names can have up to {{= opening.TEAM_NAME_MAX}} characters.

## In the code
- {{src/game/offers.ts#createOffers}} makes everything on offer from the seed.
- {{src/game/opening.ts#budget}}, {{src/game/opening.ts#choose}} and {{src/game/opening.ts#createSaveGame}}
- {{src/data/economy.ts}} has the prices.
!check src/game/offers.ts :: [42, 52, 61, 70, 80].map((middle, i)
!check src/game/opening.ts :: Math.round(56 + directorSkill * 0.1);
!check src/game/offers.ts :: 8_000_000 * (skill / 80) ** 2.8
