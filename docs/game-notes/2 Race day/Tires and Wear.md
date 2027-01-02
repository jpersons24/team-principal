Each set of tires starts quick and gets slower as it wears. Softs are quickest and wear out first, hards are slow and last. The whole of race strategy comes from that trade.

## The five tires

| Tire | Lasts about | Slower than a fresh soft | Made for |
| --- | --- | --- | --- |
| Soft | {{= tun.softLife}} km | | Dry track |
| Medium | {{= tun.mediumLife}} km | {{= tun.mediumOffset}} s a lap | Dry track |
| Hard | {{= tun.hardLife}} km | {{= tun.hardOffset}} s a lap | Dry track |
| Intermediate | 170 km | 1 s or more | Damp track |
| Wet | 190 km | 1 s or more | Standing water |

## How fast they wear
```text
wear per lap = lap length ÷ tire life
             × tire wear of the track
             × (1.25 − tire management × 0.003)
             × surface × pace order
```
- A driver with **tire management** 90 wears them {{= P(1-(1.25-.27)/(1.25-.21))}} slower than one with 70.
- **Surface**: slicks barely suffer in the rain, down to half on a soaked track. Intermediates and wets on a nearly dry track (wetness under 0.2) overheat and wear 2.5 times as fast.
- **Pace order**: see [[Lap Time]].

How far a set goes before it is worn out, for a driver with tire management 80 who holds their pace:

{{table:stints}}

## What wear costs
```text
seconds per lap = 0.7 × wear + 1.3 × wear² + 8 × (wear past 1)
```
Wear runs from 0 for a new set to 1 for a worn one. This is then multiplied by the track scale.

| Wear | 0.25 | 0.5 | 0.75 | 1 | 1.1 | 1.25 |
| --- | --- | --- | --- | --- | --- | --- |
| Seconds a lap | {{= F(tires.wearPenalty(.25))}} | {{= F(tires.wearPenalty(.5))}} | {{= F(tires.wearPenalty(.75))}} | {{= F(tires.wearPenalty(1))}} | {{= F(tires.wearPenalty(1.1))}} | {{= F(tires.wearPenalty(1.25))}} |

Past 1 the tire falls off a cliff. Above 0.85 the chance of a flat tire climbs as well, see [[Incidents and Safety Cars]].

## The wrong tires for the track
Wetness runs from 0, bone dry, to 1, standing water. Each tire loses time away from its best conditions.

| Wetness | Softs | Intermediates | Wets | Best |
| --- | --- | --- | --- | --- |
| 0 | {{= F(tires.compoundPenalty("soft",0))}} | {{= F(tires.compoundPenalty("intermediate",0))}} | {{= F(tires.compoundPenalty("wet",0))}} | Slicks |
| 0.1 | {{= F(tires.compoundPenalty("soft",.1))}} | {{= F(tires.compoundPenalty("intermediate",.1))}} | {{= F(tires.compoundPenalty("wet",.1))}} | Slicks |
| 0.2 | {{= F(tires.compoundPenalty("soft",.2))}} | {{= F(tires.compoundPenalty("intermediate",.2))}} | {{= F(tires.compoundPenalty("wet",.2))}} | Intermediates |
| 0.45 | {{= F(tires.compoundPenalty("soft",.45))}} | {{= F(tires.compoundPenalty("intermediate",.45))}} | {{= F(tires.compoundPenalty("wet",.45))}} | Intermediates |
| 0.75 | {{= F(tires.compoundPenalty("soft",.75))}} | {{= F(tires.compoundPenalty("intermediate",.75))}} | {{= F(tires.compoundPenalty("wet",.75))}} | Even |
| 1 | {{= F(tires.compoundPenalty("soft",1))}} | {{= F(tires.compoundPenalty("intermediate",1))}} | {{= F(tires.compoundPenalty("wet",1))}} | Wets |

Seconds lost per lap, before the track scale. The switch from slicks to intermediates comes at a wetness of {{= tires.SLICKS_LIMIT}}, and to wets at {{= tires.INTERMEDIATE_LIMIT}}. Slicks at a wetness above 0.2 also make mistakes far more likely.

## The two-tire rule
A dry race needs two different dry compounds. Once a car has used intermediates or wets, the rule is gone. Your strategist warns you on the last lap a stop is possible. Refuse, and the driver is **disqualified**: last place, no points and no prize money. Rivals always stop in time.

## What you can do
- Save the tires to stretch a stint to a better lap for a stop. It costs {{= tun.saveCost}} seconds a lap and makes them last {{= P(1/tun.saveWear-1)}} longer.
- Push on fresh tires just before or after a stop, when the extra wear matters least.
- Train tire management on tracks that are hard on tires. See [[Driver Learning and Training]].

## In the code
- {{src/sim/tires.ts#wearPerLap}}, {{src/sim/tires.ts#wearPenalty}} and {{src/sim/tires.ts#compoundPenalty}}
- {{src/sim/tires.ts#bestCompoundClass}} picks the kind of tire for a track.
- {{src/sim/strategy.ts#isLegal}} and {{src/sim/race.ts#isDisqualified}} hold the two-tire rule.
!check src/sim/tires.ts :: (0.7 * wear + 1.3 * wear ** 2 + Math.max(0, wear - 1) * 8)
!check src/sim/tires.ts :: 1.25 - entry.driver.ratings.tireManagement * 0.003
!check src/sim/tires.ts :: isDry(compound) ? 1 - wetness * 0.5 : wetness < 0.2 ? 2.5 : 1;
!check src/sim/tires.ts :: case "intermediate": return 170; case "wet": return 190;
