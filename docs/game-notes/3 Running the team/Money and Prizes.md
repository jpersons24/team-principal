Each race costs more than a slow team earns from it. Sponsors and prize money close part of the gap, and the championship payout at the end of the season pays for the next one. Spending is how you get faster, and running dry is how the game ends.

## What a race brings and costs

| Line | Amount |
| --- | --- |
| Prize money | By finishing place, for each car |
| Sponsor pay | The amount in each contract, every race |
| Sponsor bonus | When a car reaches the bonus finish |
| Running costs | {{= M(eco.RUNNING_COST_PER_RACE)}} |
| Staff wages | {{= M(Object.values(staff.STARTING_STAFF).reduce((s,p)=>s+p.wage,0))}} at the start, see [[Race Staff and Bonds]] |
| Facilities | Upkeep by level, see [[Facilities and Research]] |
| Repairs | {{= M(eco.REPAIR_COST.crash)}} for a crash, {{= M(eco.REPAIR_COST.breakdown)}} for a breakdown, {{= M(eco.REPAIR_COST.damage)}} for each time a car is damaged |
| Points bonuses | {{= M(1e5)}} to {{= M(3e5)}} to a driver for each points finish, as in the contract |

A new team pays {{= M(opening.newTeamCost())}} for each race before repairs, or {{= M(opening.newTeamCost()*cal.length)}} over a season of {{= cal.length}} races.

Repairs are paid for every incident, so a car that is damaged and later crashes costs both.

## Prize money for each race

{{table:prizes}}

Both cars earn. A car that retires or is disqualified gets nothing. Finishing 22nd and 24th brings {{= M(eco.PRIZE_MONEY[21]+eco.PRIZE_MONEY[23])}} and finishing 10th and 12th {{= M(eco.PRIZE_MONEY[9]+eco.PRIZE_MONEY[11])}}, so each place gained is worth real money long before you score points.

## Championship payout
Paid once, after the last race:

{{table:payout}}

There are 12 teams, so last place still brings {{= M(winter.PLACE_MONEY[11])}}.

## Paid once, up front
Engines, the technical director and both drivers are paid in full **when you sign them**, before the season starts. They never show up as a cost per race. You begin with {{= M(eco.STARTING_BUDGET)}} from the financiers. See [[Founding the Team]].

## How long the money lasts
The campus shows for how many races the money lasts. It counts what you have, what sponsors have promised, and the cost of each race. It leaves out prize money, bonuses and any contract you have yet to sign, so it is a careful guess.

From the third race of a season, the game also looks ahead to the winter. It takes your average over the last five races and warns you if you will not be able to pay for the cheapest team next year. See [[Winter and Next Season]].

## Running out
- **During a season**, a balance below zero means you cannot race until an investor steps in. See [[Investor Rescue Deal]].
- **After a season**, a team that cannot pay for the cheapest line-up and one race is over for good.

## In the code
- {{src/game/settle.ts#settleRace}} writes the money lines of a race.
- {{src/data/economy.ts#PRIZE_MONEY}}, {{src/data/winter.ts#PLACE_MONEY}} and {{src/data/economy.ts#REPAIR_COST}}
- {{src/game/opening.ts#racesFunded}} works out how long the money lasts.
- {{src/game/winter.ts#winterOutlook}} is the warning about next season.
- {{src/game/prices.ts#GAME_PRICES}} lets the lab try other prices.
!check src/game/winter.ts :: const RACES_TO_TELL = 3;
!check src/game/winter.ts :: const RECENT_RACES = 5;
