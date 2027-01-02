Your car has three ratings: aero, engine and reliability. Parts raise them. Each part takes money, research points and a few races, and has a chance of not working at all. The better the car already is, the less a part adds and the more it costs.

## The parts

{{table:parts}}

These are the numbers for a basic car, a director with a skill of 50 and no workshop.

## What a part really gives
```text
gain = base gain
     × {{= parts.AGAIN.gain}} for each time this part worked before this season
     × (1 + (director − 50) × {{= parts.DIRECTOR_PARTS.gain}})
     × {{= parts.WORKSHOP.better.gain}} with a level {{= parts.WORKSHOP.better.level}} workshop
     × room left

room left = ( (99 − rating) ÷ (99 − basic rating) ) ^ 0.6     at most 1
```
The basic ratings are {{= parts.BASIC_CAR.aero}} for aero, {{= parts.BASIC_CAR.engine}} for the engine and {{= parts.BASIC_CAR.reliability}} for reliability. Room left is the brake on a runaway leader:

| Aero | 62 | 70 | 80 | 90 | 95 |
| --- | --- | --- | --- | --- | --- |
| Share of the gain | {{= P(gparts.roomLeft("aero",62))}} | {{= P(gparts.roomLeft("aero",70))}} | {{= P(gparts.roomLeft("aero",80))}} | {{= P(gparts.roomLeft("aero",90))}} | {{= P(gparts.roomLeft("aero",95))}} |

## What it costs
The price goes up by {{= P(parts.AGAIN.cost)}} of the base for each time the part worked this season. It also rises with every point above the basic rating: {{= P(parts.DEARER.aero,1)}} for aero, {{= P(parts.DEARER.reliability,1)}} for reliability and {{= P(parts.DEARER.engine)}} for the engine. Each failure in a row makes the next try {{= P(-parts.AFTER_FAILURE.cost)}} cheaper, to half price at most. The research points stay the same.

## The risk

| What changes it | Risk |
| --- | --- |
| Each failure in a row with this part | {{= S(parts.AFTER_FAILURE.risk*100)}} points |
| Each point of director skill above 50 | {{= S(-parts.DIRECTOR_PARTS.risk*100)}} points, and the other way below it |
| Happy workshop | {{= S(parts.MOOD_RISK.happy*100)}} points |
| Unhappy workshop | {{= S(parts.MOOD_RISK.unhappy*100)}} points |
| Rushing | {{= S(parts.RUSH.risk*100)}} points |
| Workshop at level {{= parts.WORKSHOP.safer.level}} | × {{= parts.WORKSHOP.safer.risk}} |
| Simulator at level 4 | × {{= fac.SIMULATOR.parts.risk}} |

It always stays between {{= P(parts.RISK_LIMITS[0])}} and {{= P(parts.RISK_LIMITS[1])}}. Gain and risk are fixed **when you start**, so later changes to the team do not matter for a part that is under way. A part that fails adds nothing, and the money and research are gone.

## Rushing
A rushed part takes {{= P(parts.RUSH.races)}} of the races, rounded up. It costs {{= parts.RUSH.cost}} times as much, is {{= F(parts.RUSH.risk*100)}} points riskier, and takes {{= -mor.DEVELOPMENT_MORALE.rushing}} off the workshop’s mood for every race that it is being worked on.

## How many at once
One part at a time, and {{= parts.WORKSHOP.projects.most}} from workshop level {{= parts.WORKSHOP.projects.level}}. Parts that take {{= parts.WORKSHOP.faster.from}} races or more are done a race sooner from level {{= parts.WORKSHOP.faster.level}}. A part has to be ready before the last race, or it cannot be started. The workshop also adds a little aero by itself after each race. See [[Facilities and Research]].

## The technical director
The director makes the first car, adds to every part, lowers the risk and brings more research. They learn on the job:
```text
experience = ({{= parts.EXPERIENCE.race}} per race + {{= parts.EXPERIENCE.success}} per part that works + {{= parts.EXPERIENCE.failure}} per part that fails)
           × (99 − skill) ÷ 40
```
A full point of experience is a point of skill. A more skilled director asks for more pay in the winter. Their temperament is only a line of text and changes nothing.

## What is kept
In the winter you keep {{= P(winter.CAR_KEEPS)}} of what the car gained. Engine work is lost if you change supplier. The counts of parts made and failed start again. See [[Winter and Next Season]].

## What you can do
- Aero helps on every track and matters most at tracks with a high aero weight. The engine matters most at Monza. See [[Tracks Table]].
- Keep the workshop busy. An idle workshop loses {{= -mor.DEVELOPMENT_MORALE.idle}} mood a race if you could have started something.
- After a failure, try the same part again. It is cheaper and safer.

## In the code
- {{src/game/car-parts.ts#planPart}} works out gain, cost and risk.
- {{src/game/car-parts.ts#roomLeft}}, {{src/game/car-parts.ts#developParts}} and {{src/game/car-parts.ts#experienced}}
- {{src/data/car-parts.ts#CAR_PARTS}} and the numbers below it.
!check src/game/car-parts.ts :: return limit(share, [0, 1]) ** 0.6;
!check src/game/car-parts.ts :: by * Math.max(0, (BEST - director.skill) / 40);
!check src/game/car-parts.ts :: Math.max(0.5, 1 + failures * AFTER_FAILURE.cost),
