Each driver and each of four groups has a mood from 0 to 100, which starts at {{= eco.STARTING_MORALE}}. After a race, everything that happened adds to it or takes from it. Only the extremes matter: a mood of {{= mor.HAPPY}} or more helps, a mood below {{= mor.UNHAPPY}} hurts, and anything in between does nothing.

## What a mood does

| Who | Happy, {{= mor.HAPPY}} and up | Unhappy, under {{= mor.UNHAPPY}} |
| --- | --- | --- |
| Driver | 0.04 s a lap quicker, learns {{= P(mor.LEARNING_MOOD.happy)}} faster, asks 5% less | 0.12 s a lap slower, 30% more mistakes, learns {{= P(-mor.LEARNING_MOOD.unhappy)}} slower, asks 15% more |
| Race team | Strategist {{= S(mor.STRATEGIST_MOOD.happy)}}, engineers {{= S(mor.ENGINEER_MOOD.happy)}}, drivers learn {{= P(mor.TEACHING_MOOD.happy)}} faster | Strategist {{= S(mor.STRATEGIST_MOOD.unhappy)}}, engineers {{= S(mor.ENGINEER_MOOD.unhappy)}}, drivers learn {{= P(-mor.TEACHING_MOOD.unhappy)}} slower |
| Pit crew | {{= S(mor.CREW_MOOD.happy)}} skill | {{= S(mor.CREW_MOOD.unhappy)}} skill |
| Workshop | Parts are 3 points less risky | Parts are 5 points riskier |
| Office | New sponsors pay {{= P(mor.OFFICE_MOOD.happy)}} more | New sponsors pay {{= P(-mor.OFFICE_MOOD.unhappy)}} less |

An unhappy mood costs more than a happy one gains. Words on the screen: Inspired from 85, Happy from 70, Uneasy from 55, Worried from 40, Unhappy below that.

## What moves it after a race
**Results**, for each driver and for the race team. Every place better than the [[Facilities and Research#Expected place|expected place]] gives {{= mor.RESULT_MORALE.better}} and every place worse costs {{= mor.RESULT_MORALE.worse}}, from {{= S(mor.RESULT_MORALE.worst)}} to {{= S(mor.RESULT_MORALE.best)}} at most. The race team uses the average of both cars. A win adds {{= mor.RESULT_MORALE.win}} and a podium {{= mor.RESULT_MORALE.podium}}, for the pit crew too.

| Drivers | Mood |
| --- | --- |
| The car broke down | {{= S(mor.DRIVER_MORALE.brokeDown)}} |
| Crashed or was disqualified | {{= S(mor.DRIVER_MORALE.crashed)}} |
| Beat their teammate, or lost to them | ±{{= mor.DRIVER_MORALE.teammate}} |
| Was quicker than the number one driver | {{= S(mor.DRIVER_MORALE.aheadOfNumberOne)}} |
| Was told to let the teammate past | {{= S(mor.DRIVER_MORALE.letPast)}} |
| Only one of the two gets training | ±{{= mor.DRIVER_MORALE.training}} |

| Race team | Mood |
| --- | --- |
| Neither car finished | {{= S(mor.RACE_TEAM_MORALE.bothOut)}} |
| You took their advice, {{= mor.RACE_TEAM_MORALE.calls}} times or more | {{= S(mor.RACE_TEAM_MORALE.backed)}} |
| You went against it, {{= mor.RACE_TEAM_MORALE.calls}} times or more | {{= S(mor.RACE_TEAM_MORALE.overruled)}} |

| Pit crew | Mood |
| --- | --- |
| Every stop went well | {{= S(mor.PIT_CREW_MORALE.cleanStops)}} |
| Each slow stop, at most {{= S(mor.PIT_CREW_MORALE.worst)}} | {{= S(mor.PIT_CREW_MORALE.slowStop)}} |
| Each crashed car | {{= S(mor.PIT_CREW_MORALE.crash)}} |
| Extra practice | {{= S(staff.CREW_TRAINING.mood)}} |
| A better practice center | {{= S(mor.NEW_BUILDING)}} |

| Workshop | Mood |
| --- | --- |
| A part works | {{= S(mor.DEVELOPMENT_MORALE.works)}} |
| A part fails | {{= S(mor.DEVELOPMENT_MORALE.fails)}} |
| A part is being rushed | {{= S(mor.DEVELOPMENT_MORALE.rushing)}} |
| Two parts at once | {{= S(mor.DEVELOPMENT_MORALE.twoParts)}} |
| Nothing to do, though you could pay for a part | {{= S(mor.DEVELOPMENT_MORALE.idle)}} |
| A better workshop | {{= S(mor.NEW_BUILDING)}} |

| Office | Mood |
| --- | --- |
| Each sponsor bonus won | {{= S(mor.OFFICE_MORALE.bonus)}} |
| No bonus at all | {{= S(mor.OFFICE_MORALE.noBonus)}} |
| Money for fewer than {{= mor.OFFICE_MORALE.races}} races | {{= S(mor.OFFICE_MORALE.shortOfMoney)}} |
| In debt, or living on an investor’s money | {{= S(mor.OFFICE_MORALE.debt)}} |

Outside races, hiring, driver swaps and [[Inbox Events]] move moods as well.

## Feelings fade
After each race a mood moves back towards {{= eco.STARTING_MORALE}}: by {{= P(mor.FADING.good)}} of the distance from above and {{= P(mor.FADING.bad)}} from below. So a losing streak has a floor. At a mood of 30, {{= Math.trunc(30*mor.FADING.bad)}} points come back by themselves every race. In the winter, half of the distance is gone at once.

## What you can do
- Aim to get a group from just under {{= mor.HAPPY}} to just over it. Points in the middle buy nothing by themselves.
- Keep everyone above {{= mor.UNHAPPY}} first. For the pit crew, falling below it costs {{= -mor.CREW_MOOD.unhappy}} skill.
- Hire someone with a cool head for a team that often has bad days.

## In the code
- {{src/game/morale.ts#moraleAfterRace}} with the reasons above it, such as {{src/game/morale.ts#driverReasons}}
- {{src/game/morale.ts#withMorale}} applies moods to your cars.
- {{src/game/morale.ts#move}} lets feelings fade.
- {{src/data/morale.ts}} has the numbers, {{src/game/mood.ts#MOODS}} the words.
!check src/sim/race-pace.ts :: isLow(entry.morale) ? 0.12
!check src/game/mood.ts :: 85, { word: "Inspired"
!check src/game/mood.ts :: 55, { word: "Uneasy"
