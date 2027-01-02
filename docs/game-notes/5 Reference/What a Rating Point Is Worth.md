One point of each rating, turned into seconds, so that you can compare an engine update with a new strategist. The figures are for a 90 second lap, an aero weight of 0.6 and a dry race of 57 laps.

| One point of | Per lap | Over a race | Note |
| --- | --- | --- | --- |
| Aero | {{= F(tun.carPace*.6,4)}} s | {{= F(tun.carPace*.6*57,1)}} s | From {{= F(tun.carPace*.2*57,1)}} s at Monza to {{= F(tun.carPace*.85*57,1)}} s at Monaco |
| Engine | {{= F(tun.carPace*.4,4)}} s | {{= F(tun.carPace*.4*57,1)}} s | The other way around |
| Driver pace | {{= F(tun.driverPace,4)}} s | {{= F(tun.driverPace*57,1)}} s | For one car |
| Race engineer | 0.003 s | {{= F(.003*57,2)}} s | For one car |
| Strategist | | Hard to put in seconds | 0.07 s less error in each plan, 0.3 points fewer wrong calls |
| Pit crew | | {{= F(.012*2+.0012*7.5*2,3)}} s with two stops | A bit more than half from quicker stops, the rest from fewer slow ones |
| Consistency | | | Fewer mistakes, see below |
| Tire management | | | About 0.3% less wear |
| Wet weather | 0.04 s on a soaked track | | Nothing in the dry |
| Racecraft | | | 1% of the odds to pass or defend |
| Reliability | | | 0.3 points fewer breakdowns per race |

Aero and engine count for **both** cars, so one point of aero does more than a point of driver pace.

## Mood in seconds
A happy driver gains {{= F(.04*57,1)}} seconds over the race, and an unhappy one loses {{= F(.12*57,1)}}. That is like {{= F(.12/tun.driverPace,1)}} points of pace.

## Consistency
One point takes `0.2% ÷ 20` off the chance of a mistake on each lap. Going from 75 to 85 lowers the chance of at least one mistake in a 57-lap race from {{= P(1-(1-.002*1.75)**57)}} to {{= P(1-(1-.002*1.25)**57)}}.

## Where to find out more
[[Lap Time]], [[Pit Stops and Repairs]], [[Incidents and Safety Cars]], [[Race Strategy]] and [[Overtaking and Team Orders]] have the formulas behind these. To measure a change over many races, use the [[Simulation Lab and Balance|simulation lab]].

## In the code
- {{src/sim/race-pace.ts#paceDeficit}}, {{src/sim/race.ts#pitStop}} and {{src/sim/race.ts#rollEvents}}
- {{src/game/autoplay.ts#SKILL_WORTH}} and {{src/game/autoplay.ts#WORTH}} are what the computer player assumes.
