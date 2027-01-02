A plan says which tires a car runs and on which lap it stops. The computer works one out by trying every sensible order of tires and adding up the time each would take. A weaker strategist adds an error to those sums, and so sometimes picks a plan that only looks best.

## How a plan is made
1. List every order of softs, mediums and hards with one to four stints that uses two kinds of tires.
2. Size the stints so that every set ends equally worn.
3. Add up the time lost: tire wear, slower compounds, and for every stop the pit lane, about {{= traffic.STOP_TIME}} seconds of standing still, and the usual traffic afterwards.
4. Add the strategist’s **misjudgment**: a random error with a typical size of `(100 − strategist) × 0.07` seconds. That is {{= F(40*0.07,1)}} seconds at a skill of 60 and {{= F(10*0.07,1)}} at 90.
5. Leave out plans with a later stint shorter than 4 laps, if there are others. If rain tires would only come off with fewer than 5 laps to go, the car stays on them to the flag.

The usual traffic costs `9 − 10 × overtaking` seconds, and at least 1: {{= F(traffic.usualTraffic(track("monaco")),1)}} at Monaco against {{= F(traffic.usualTraffic(track("italy")),1)}} at Monza. So tracks where passing is hard favor fewer stops.

## Three styles

| Style | What it is | Rivals who pick it |
| --- | --- | --- |
| Balanced | The quickest plan by the strategist’s sums | 65% |
| Safe | The fewest stops that keep every set at 95% wear or less | 20% |
| Aggressive | One stop more than balanced, the quickest of those, with three at most | 15% |

Each rival draws a style at the start. Your own cars begin on the plan you set.

## What you see before the race
The strategy page shows the fastest plan for each number of stops, worked out **without** the misjudgment. Moving each stop a lap at a time finds the best laps. The seconds next to each plan are what it should lose to the quickest one. They assume the usual traffic, no safety car and the weather as your strategist expects it.

You can edit a plan freely: up to 6 stints, any tires, any laps. A plan you edited is marked as your own, and the strategist no longer asks to move its stops around traffic.

## When plans change during a race

| Reason | Rivals | You |
| --- | --- | --- |
| **Traffic** after the stop | Move the stop up to 3 laps if it saves more than 1 second | Asked, up to 5 laps, once per set of tires |
| **Worn out** tires | Stop once wear passes 1.02, with 5 laps or more to go | Asked at 1.02, or 1.3 on your own plan, if stopping helps |
| **Second kind of tires** still due | Stop on the last possible lap | Asked, or else disqualified |
| **Still too wet** for the planned slicks | Wait | Asked |
| **Wrong tires** in the plan for the track | Take the right ones | Asked |
| **Rain on the way** just as a stop is due | Some wait up to 4 laps for it, if it is at least 50% likely | Your call |
| **Safety car** | Stop if the tires are over 30% worn and a stop is still due, or over 60% worn | Asked for each driver |

Rivals who gamble on rain do so with a chance of `35% + strategist ÷ 250`, or about {{= P(.35+80/250)}} at a skill of 80.

## How traffic is judged
For a stop within the next 5 laps on a dry track, the game runs all cars forward, each on its current tires. It sees who is in front after the stop, and how long it takes to get past them over 6 laps. Behind a slower car, yours runs 0.55 seconds back. Each lap adds up the chance to pass, and the car counts as past once that reaches 100%. Like a real pit wall, it knows nothing about when others will stop. As many of them do stop soon, only half of the feared loss above the average (1.1 seconds) is added to the usual traffic.

## In the code
- {{src/sim/strategy.ts#recommendPlans}} gives the three plans, {{src/sim/strategy.ts#evaluate}} times them.
- {{src/sim/strategy.ts#fastestPlans}} and {{src/game/fastest.ts#fastestByStops}} feed the strategy page.
- {{src/sim/race.ts#findProposal}} finds what to ask you, {{src/sim/race.ts#avoidTraffic}} and {{src/sim/race.ts#waitForRain}} move rivals’ stops.
- {{src/sim/traffic.ts#rejoinAfter}} works out where a car comes out.
- {{src/game/plan-editor.ts}} holds the edits you can make.
!check src/sim/strategy.ts :: (100 - entry.strategist) * 0.07
!check src/sim/strategy.ts :: c.wear <= 0.95
!check src/sim/strategy.ts :: const SHORTEST_STINT = 4;
!check src/sim/strategy.ts :: const FEWEST_DRY_LAPS = 5;
!check src/sim/strategy.ts :: const SEQUENCES = [1, 2, 3, 4]
!check src/sim/race.ts :: const WORTH_MOVING = 1;
!check src/sim/race.ts :: const LONGEST_WAIT = 4;
!check src/sim/traffic.ts :: const HELD_UP = 0.55;
!check src/sim/traffic.ts :: const LIKELY = 0.5;
!check src/sim/traffic.ts :: const AVERAGE_LOST = 1.1;
!check src/game/fastest.ts :: const MOST_STOPS = 3;
!check src/sim/race.ts :: roll < 0.65 ? "balanced" : roll < 0.85 ? "safe" : "aggressive";
!check src/sim/race.ts :: const TRAFFIC_WINDOW = 3;
!check src/sim/race.ts :: const TRAFFIC_WINDOW_ASKED = 5;
!check src/sim/race.ts :: const WORN_OUT = 1.02;
!check src/sim/race.ts :: const WORN_OUT_ON_OWN_PLAN = 1.3;
!check src/sim/race.ts :: nerve() < 0.35 + car.entry.strategist / 250
!check src/sim/race.ts :: const WORTH_WAITING = 50;
!check src/sim/race.ts :: remaining > 5 && car.tireWear > 0.3 && (stopStillDue || car.tireWear > 0.6);
!check src/game/plan-editor.ts :: export const MOST_STINTS = 6;
!check src/sim/traffic.ts :: const LOOK_AHEAD = 6;
!check src/sim/traffic.ts :: export const TRAFFIC_LAPS = 5;
!check src/sim/traffic.ts :: Math.max(1, 9 - 10 * track.overtaking);
