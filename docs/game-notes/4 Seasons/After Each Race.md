When a race is over, one function turns the results into a new save. The order matters, because some steps use the team as it was during the race and others use what an earlier step has changed.

## The order

| Step | What happens | More |
| --- | --- | --- |
| 1 | A message you did not answer takes its last choice | [[Inbox Events]] |
| 2 | Prize money, sponsor pay and bonuses come in | [[Money and Prizes]] |
| 3 | Running costs, wages, upkeep, repairs and points bonuses go out | [[Money and Prizes]] |
| 4 | An investor takes their share, covers a shortfall or is paid back | [[Investor Rescue Deal]] |
| 5 | Sponsor deals move on, and reputation changes | [[Sponsors and Reputation]] |
| 6 | Research points are added up | [[Facilities and Research]] |
| 7 | Buildings are a race further | [[Facilities and Research]] |
| 8 | Parts are a race further, and finished ones work or fail | [[Car Development]] |
| 9 | The workshop adds its aero | [[Facilities and Research]] |
| 10 | Staff learn, and engineers get to know their drivers | [[Race Staff and Bonds]] |
| 11 | Drivers learn from the race, then training moves on | [[Driver Learning and Training]] |
| 12 | Moods change, now that everything else is known | [[Team Morale]] |
| 13 | Rivals improve, except after the last race | [[Rival Teams]] |
| 14 | There may be a new message | [[Inbox Events]] |

## Worth knowing
- **The level during the race counts.** A workshop that opens now adds aero from the next race on. Research goes by the cars as they raced.
- **Upkeep** is paid for the buildings you had during the race.
- **Your answers count.** How often you backed or overruled the advice goes into the race team’s mood.
- **Everything is settled once.** If another tab has finished the same race already, the second result is ignored.

The results screen shows each of these with its reason. They all come from the same record of the race, so the screen and the save cannot disagree.

## The championship
Points from both cars count for the team. Ties go to whoever has more wins, then more second places, and so on.

## In the code
- {{src/game/settle.ts#settleRace}} is the function.
- {{src/sim/season.ts#standings}} and {{src/game/settle.ts#championship}} make the tables.
- {{src/components/race/race-results.tsx}} shows the results.
