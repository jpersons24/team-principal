Your car has three ratings: aero, engine and reliability. Parts raise them. Each part takes money, research points and a few races, and has a chance of not working at all. The better the car already is, the less a part adds and the more it costs.

## The parts

{{table:parts}}

These are the numbers for a basic car, a director with a skill of 50 and no workshop.

## What a part really gives
```text
gain = base gain
     × 0.85 for each time this part worked before this season
     × (1 + (director − 50) × 0.006)
     × 1.2 with a level 3 workshop
     × room left

room left = ( (99 − rating) ÷ (99 − basic rating) ) ^ 0.6     at most 1
```
The basic ratings are {{= parts.BASIC_CAR.aero}} for aero, {{= parts.BASIC_CAR.engine}} for the engine and {{= parts.BASIC_CAR.reliability}} for reliability. Room left is the brake on a runaway leader:

| Aero | 62 | 70 | 80 | 90 | 95 |
| --- | --- | --- | --- | --- | --- |
| Share of the gain | {{= P(gparts.roomLeft("aero",62))}} | {{= P(gparts.roomLeft("aero",70))}} | {{= P(gparts.roomLeft("aero",80))}} | {{= P(gparts.roomLeft("aero",90))}} | {{= P(gparts.roomLeft("aero",95))}} |

## What it costs
The price goes up by {{= P(parts.AGAIN.cost)}} of the base for each time the part worked this season. It also rises with every point above the basic rating: {{= P(parts.DEARER.aero,1)}} for aero and reliability, and {{= P(parts.DEARER.engine)}} for the engine. Each failure in a row makes the next try {{= P(-parts.AFTER_FAILURE.cost)}} cheaper, to half price at most. The research points stay the same.

## The risk

| What changes it | Risk |
| --- | --- |
| Each failure in a row with this part | −8 points |
| Each point of director skill above 50 | −0.4 points, and the other way below it |
| Happy workshop | −3 points |
| Unhappy workshop | +5 points |
| Rushing | +15 points |
| Workshop at level 4 | Half |
| Simulator at level 4 | × {{= fac.SIMULATOR.parts.risk}} |

It always stays between {{= P(parts.RISK_LIMITS[0])}} and {{= P(parts.RISK_LIMITS[1])}}. Gain and risk are fixed **when you start**, so later changes to the team do not matter for a part that is under way. A part that fails adds nothing, and the money and research are gone.

## Rushing
A rushed part takes half the races, rounded up. It costs half as much again, is 15 points riskier, and takes {{= -mor.DEVELOPMENT_MORALE.rushing}} off the workshop’s mood for every race that it is being worked on.

## How many at once
One part at a time, and {{= parts.WORKSHOP.projects.most}} from workshop level {{= parts.WORKSHOP.projects.level}}. Parts that take {{= parts.WORKSHOP.faster.from}} races or more are done a race sooner from level {{= parts.WORKSHOP.faster.level}}. A part has to be ready before the last race, or it cannot be started. The workshop also adds a little aero by itself after each race. See [[Facilities and Research]].

## The technical director
The director makes the first car, adds to every part, lowers the risk and brings more research. They learn on the job:
```text
experience = (0.04 per race + 0.4 per part that works + 0.25 per part that fails)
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
!check src/data/car-parts.ts :: export const AFTER_FAILURE = { cost: -0.2, risk: -0.08 };
!check src/data/car-parts.ts :: export const EXPERIENCE = { race: 0.04, success: 0.4, failure: 0.25 };
!check src/data/car-parts.ts :: export const MOOD_RISK = { happy: -0.03, unhappy: 0.05 };
!check src/data/car-parts.ts :: gain: 0.006,
!check src/data/car-parts.ts :: risk: 0.004,
!check src/data/car-parts.ts :: cost: 1.5, /** Added to the risk. */ risk: 0.15,
!check src/data/car-parts.ts :: export const AGAIN = { cost: 0.3, gain: 0.85 };
