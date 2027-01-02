Eleven rival teams race under the same rules as you on the track. Off the track they have no money, no staff to manage and no moods. Their cars simply get a little better during the season.

## The same as for you
- The same formula for lap times, tires, passing, trouble and pit stops
- The same weather, and no look at the future
- The same strategist, making plans with their own misjudgment
- The same incidents, where they follow their advice at once

## Different
| | Rivals | You |
| --- | --- | --- |
| Car during a season | Small gains by themselves | Parts and the workshop |
| Engine rating in a season | Stays the same | Engine updates |
| Driver ratings | Change only in the winter | Change after every race |
| Staff skill | Never changes | Experience, hiring and practice |
| Mood | Always {{= eco.STARTING_MORALE}}, so it does nothing | Moves after each race |
| Engineer’s bond | None | Up to {{= staff.BOND.most}} points |
| Pace orders | Hold, all race | Your call |
| Line-up | The same two drivers every season | Your call |
| Team orders | Never, unless wrong advice | Your call |

## How their cars improve
After each race except the last, aero and reliability both gain:
```text
gain = {{= tun.rivalGain}} + luck × {{= tun.rivalSpread}},  never below 0
```
The average works out at about 0.17 a race, or roughly {{= F(0.171*22,1)}} points a season. It differs by team and race, so the order can shift a little. A rating stops at 99.

Your car has to gain as much just to stand still. In the winter, rivals keep half of what they gained since 2026. See [[Winter and Next Season]].

## How strong they are
Ratings are estimates made for this game. They are listed in [[Teams and Drivers Table]]. Mercedes, McLaren, Ferrari and Red Bull are far ahead, and a gap of about 10 points of aero separates them from the next group.

> [!question] Do rivals cheat?
> No. They do not get extra pace when you lead, and they do not see the weather or your plans. A strong rival is simply a strong car with good people.

## In the code
- {{src/sim/season.ts#developRivals}} and {{src/game/winter.ts#rivalCar}}
- {{src/data/teams.ts#RIVAL_TEAMS}}
- {{src/sim/race.ts#wantsStop}}, {{src/sim/race.ts#avoidTraffic}} and {{src/sim/race.ts#waitForRain}} decide their stops.
!check src/sim/season.ts :: tuning.rivalGain + gaussian(rng) * tuning.rivalSpread
