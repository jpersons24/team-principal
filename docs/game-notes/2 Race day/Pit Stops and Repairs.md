A stop costs the time to drive through the pit lane plus the time the car stands still. The track sets the first part, and your pit crew the second.

## The time a stop takes
```text
time lost = pit loss of the track   (half of it under a safety car)
          + 2.1
          + (100 − crew skill) × 0.012
          − 0.15 with a practice center
          + a little luck, 0.24 on average
          + 3 to 12 seconds if something goes wrong
          + repairs, if any
```
| Crew skill | Usual stop | Chance of a slow stop |
| --- | --- | --- |
| 50 | {{= F(2.1+50*.012+.24)}} s | {{= P(.015+50*.0012,1)}} |
| 60 | {{= F(2.1+40*.012+.24)}} s | {{= P(.015+40*.0012,1)}} |
| 75 | {{= F(2.1+25*.012+.24)}} s | {{= P(.015+25*.0012,1)}} |
| 90 | {{= F(2.1+10*.012+.24)}} s | {{= P(.015+10*.0012,1)}} |

The better crew is only a few tenths quicker. What it really buys is **fewer disasters**: a slow stop costs 7.5 seconds on average. A practice center of level 2 cuts that chance by another {{= P(1-fac.PRACTICE.cleaner.errors)}}. See [[Facilities and Research]].

The crew’s mood counts as well: {{= S(mor.CREW_MOOD.happy)}} skill when happy and {{= S(mor.CREW_MOOD.unhappy)}} when unhappy. See [[Team Morale]].

After a slow stop you can tell the driver to push or to settle down. The strategist advises settling down.

## Calling a car in
- An order to stop on this lap has to come before the car’s **last third** of the lap. Later than that, it stops a lap later.
- No stops on the final lap.
- You can change the tires for a stop until the car is in the pits, and take a call back until its last sector.
- If you call a stop the strategist doubts, the race waits and shows what it would cost. See [[Pit Wall Decisions]].

## Which tires go on
A planned stop uses the plan’s tires. For a stop that was not planned, the strategist makes a new plan from that lap on, and takes its first tires. If you edited the plan, the crew fits your next set as long as it suits the track and lasts.

## Repairs
Damage costs time every lap until it is fixed, and only a pit stop can do that. All damage is worked on at once, so the longest job sets the time.

| Part | Loss left after the repair | Extra seconds |
| --- | --- | --- |
| Front wing | None, it is replaced | {{= repairs.repairSeconds("front wing")}} |
| Sidepod | {{= P(repairs.lossAfter({part:"sidepod",loss:1}))}} | {{= repairs.repairSeconds("sidepod")}} |
| Floor | {{= P(repairs.lossAfter({part:"floor",loss:1}))}} | {{= repairs.repairSeconds("floor")}} |
| Engine | {{= P(repairs.lossAfter({part:"engine",loss:1}))}} | {{= repairs.repairSeconds("engine")}} |
| Gearbox | {{= P(repairs.lossAfter({part:"gearbox",loss:1}))}} | {{= repairs.repairSeconds("gearbox")}} |

At any stop the crew repairs the car if that wins back more time than it takes before the flag. If you choose to repair in answer to damage, it is done either way. A patched part cannot be improved again.

An engine or gearbox only costs time if you told the driver to slow down to save it. A repair gives back half of that time, but the raised chance of a breakdown stays. See [[Incidents and Safety Cars]].

## In the code
- {{src/sim/race.ts#pitStop}} and {{src/sim/race.ts#chooseTires}}
- {{src/sim/repairs.ts#REPAIRS}}, {{src/sim/repairs.ts#isWorthwhile}}
- {{src/game/race-day.ts#callIn}}, {{src/game/race-day.ts#nextCall}} and {{src/game/race-day.ts#LAST_SECTOR}}
!check src/sim/race.ts :: 2.1 + weakness * 0.012 - faster + Math.abs(gaussian(rng)) * 0.3 + (error ? 3 + rng() * 9 : 0) + repairTime;
!check src/sim/race.ts :: (0.015 + weakness * 0.0012) * tuning.slowStops * errors
