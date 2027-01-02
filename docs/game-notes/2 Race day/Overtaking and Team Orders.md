Being quicker is not enough: a car has to get past. Each lap, a car that would finish the lap ahead of the one in front gets one try. The track, the speed difference and the two drivers decide the odds.

## The chance to pass
```text
chance = overtaking of the track
       × (0.2 + 0.6 × seconds quicker on this lap, at most 1.4)
       × (1 + (attacker’s racecraft − defender’s) × 0.01, from 0.5 to 1.5)
       × 0.25 if the car ahead defends
```
For two drivers with the same racecraft:

{{table:passing}}

- On **lap 1** every try has a 40% chance, whatever the track or the speed.
- A car that **stopped this lap**, has a flat tire, or lost more than 2.5 seconds to trouble is simply passed.
- A car that gets past can try the next one on the same lap.
- A car that **fails** finishes the lap 0.3 to 0.8 seconds behind. This is how a slow car holds up a train of faster ones.

## Contact
Each failed try can end in contact, with a chance of `0.2% + (100 − racecraft) × 0.01%`. That is {{= P(pace.contactChance(80),1)}} for a racecraft of 80. The attacker’s car is damaged, never the defender’s. See [[Incidents and Safety Cars]].

## Team orders
You can tell a driver to let their teammate past.
- It happens once the teammate is within {{= race.SWAP_GAP}} seconds at the start of a lap, with no roll of the dice.
- The driver who gave way then stays behind for 3 laps, however quick they are.
- The order is dropped if the car ahead stops or retires.
- It costs the driver {{= S(mor.DRIVER_MORALE.letPast)}} mood. See [[Team Morale]].

Without an order, teammates race each other under the same odds as anyone. When both your cars run right behind each other within a second, you are asked what to do, at most once in 20 laps. The strategist advises the order only if the car ahead has tires that are more than 25% more worn.

## What you can do
- **Defend** cuts rivals’ chances to a quarter. It costs 0.1 seconds a lap and 15% more wear, so it pays best near the end of a stint.
- Qualify well at tracks such as {{= cal.toSorted((a,b)=>a.overtaking-b.overtaking).slice(0,3).map(t=>t.grandPrix).join(", ")}}, where passing is rare.
- Train racecraft for the small steady gains in both directions. Each point is worth 1% of the odds.

## Racecraft also learns
Every try between rivals is recorded with its odds. Passing when it was unlikely, or holding off a pass that was likely, improves the rating. See [[Driver Learning and Training]].

## In the code
- {{src/sim/race-pace.ts#passChance}} and {{src/sim/race-pace.ts#contactChance}}
- {{src/sim/race.ts#resolvePasses}} runs the tries of a lap.
- {{src/sim/race.ts#letsPast}}, {{src/sim/race.ts#settleSwaps}} and {{src/sim/race.ts#checkTeammates}}
!check src/sim/race-pace.ts :: Math.min(1.4, 0.2 + advantage * 0.6) * Math.max(0.5, Math.min(1.5, 1 + racecraft * 0.01));
!check src/sim/race-pace.ts :: (0.002 + (100 - racecraft) * 0.0001)
!check src/sim/race.ts :: state.lap === 1 ? 0.4
!check src/sim/race.ts :: total(defender) + 0.3 + rng() * 0.5
!check src/sim/race.ts :: const SWAP_HOLDS = 3;
!check src/sim/race.ts :: state.lap - state.lastTeammateFight < 20
!check src/sim/race.ts :: front.tireWear - rear.tireWear > 0.25
!check src/sim/race.ts :: slow: lost > 2.5 || hadPuncture,
