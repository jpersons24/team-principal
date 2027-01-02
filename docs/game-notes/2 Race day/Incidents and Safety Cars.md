On every racing lap each car rolls for three kinds of trouble: a breakdown, a mistake and a flat tire. Better reliability, a steadier driver and fresher tires lower the odds. Pushing raises the first two.

## Breakdowns
```text
chance per race = (1.5% + (100 − reliability) × 0.3%) × pace order risk
```
| Reliability | 65 | 73 | 80 | 90 |
| --- | --- | --- | --- | --- |
| Chance in a race, holding pace | {{= P(.015+35*.003,1)}} | {{= P(.015+27*.003,1)}} | {{= P(.015+20*.003,1)}} | {{= P(.015+10*.003,1)}} |

Half of these end the race on the spot. The other half are **car trouble**, a warning with three answers:

| Answer | What it costs | Risk of stopping for good |
| --- | --- | --- |
| Slow down | 1.2 s a lap | 0.4% a lap |
| Carry on | Nothing | 2.5% a lap |
| Retire | The race | |

Over 20 laps, carrying on means a {{= P(1-.975**20)}} chance to stop, and slowing down {{= P(1-.996**20)}}. The usual risk comes on top. The engineer advises slowing down, unless there are 5 laps or fewer to go. The trouble is with the engine 60% of the time, and else with the gearbox.

## Mistakes
```text
chance per lap = 0.2% × (0.5 + (100 − consistency) ÷ 20)
               × pace order risk
               × (1 + 4 × wetness, and 5 more on slicks above a wetness of 0.2)
               × 5 on lap 1
               × 1.3 if the driver is unhappy
```
On a dry track at normal pace, a consistency of 80 gives {{= P(.002*1.5,2)}} a lap, or about {{= P(1-(1-.002*1.5)**60)}} over 60 laps. A consistency of 95 gives {{= P(.002*.75,2)}} a lap.

What happens depends on the track’s safety car factor, which stands for how close the walls are:
- **Crash**, out of the race: {{= tun.crashShare}} × the factor. That is {{= P(track("singapore").safetyCarChance*tun.crashShare)}} of mistakes in Singapore and {{= P(track("hungary").safetyCarChance*tun.crashShare)}} in Hungary.
- **Damage**: another 25%.
- **Spin**: the rest, losing 3 to 12 seconds.

## Damage
Damage comes from a mistake or from contact while passing. It costs 2 to 8 seconds at once and then 0.3 to 1.5 seconds a lap. It hits the front wing half of the time, a sidepod 30% and the floor 20%. What a repair does is in [[Pit Stops and Repairs]]. The engineer advises a stop only if it wins back the whole stop before the end.

## Flat tires
The chance is 0.025% a lap from debris, and climbs by 1% a lap for each full tire of wear past 0.85. At a wear of 1 that is {{= P(.00025+.15*.01,2)}} a lap. A flat tire costs 6 to 18 seconds at once and 7 seconds a lap until the stop, with a 12% chance each lap that it fails and ends the race. The advice is to stop, unless there are 2 laps or fewer left.

## Safety cars
| What happened | Chance of a safety car |
| --- | --- |
| A crash | Always |
| A car broke down on the track | 30% of the track’s factor |
| Damage or a flat tire | 12% of the factor |
| Nothing in particular, per race | 10% of the factor |

It never comes out in the last two laps. It stays for 2 to 4 laps for debris, and 3 to 5 for a stopped car.

While it is out:
- The field slows down to about 1.35 times the usual lap and closes up to 0.9 seconds apart.
- Nobody passes, except that cars which stop lose places.
- Time in the pit lane is **halved**. Cars that reach the pits after it is called get this too, on the same lap.
- Tires wear at under a third of the usual rate.
- No car breaks down, makes a mistake or gets a flat tire.

The time you built up is gone, and so is the time you lost. That makes a safety car a gift to those at the back.

> [!info] How often it happens
> In 460 simulated races (20 seasons, seeds 2026 to 2045, made with `npm run season -- --stats 20` on the commit of these notes), 68% had a safety car, 18% had rain, and 1.7 cars retired in each race. This is a measurement and not a rule, so it shifts whenever the balance does.

## In the code
- {{src/sim/race.ts#rollEvents}} rolls for trouble, {{src/sim/race.ts#damageCar}} adds damage.
- {{src/sim/race.ts#checkSafetyCar}}, {{src/sim/race.ts#safetyCarLap}} and {{src/sim/race.ts#holdOrder}}
- {{src/sim/race.ts#askForDecision}} gives the advice, and sometimes gets it wrong.
!check src/sim/race.ts :: (0.015 + (100 - entry.car.reliability) * 0.003) / track.laps
!check src/sim/race.ts :: severity < 0.5 || car.failureChance > 0
!check src/sim/race.ts :: loss: 1.2 }); car.failureChance = 0.004;
!check src/sim/race.ts :: car.failureChance = 0.025;
!check src/sim/race.ts :: 0.002 * (0.5 + (100 - entry.driver.ratings.consistency) / 20)
!check src/sim/race.ts :: (1 + wetness * 4 + (onWrongTires ? 5 : 0)) * (state.lap === 1 ? 5 : 1) * (isLow(entry.morale) ? 1.3 : 1)
!check src/sim/race.ts :: outcome < 0.25 + track.safetyCarChance * tuning.crashShare
!check src/sim/race.ts :: const loss = 0.3 + size * 1.2;
!check src/sim/race.ts :: const lost = 2 + size * 6;
!check src/sim/race.ts :: (0.00025 + Math.max(0, car.tireWear - 0.85) * 0.01)
!check src/sim/race.ts :: const lost = 6 + size * 12;
!check src/sim/race.ts :: rng() < 0.12
!check src/sim/race.ts :: likely(0.3)
!check src/sim/race.ts :: likely(0.12),
!check src/sim/race.ts :: likely(0.1 / track.laps)
!check src/sim/race.ts :: found.reason === "debris" ? 2 : 3; state.safetyCarLaps = laps + Math.floor(rng() * 3);
!check src/sim/race.ts :: track.baseLap * (1.35 + lapsDown) + 0.9 * i
!check src/sim/race.ts :: state.lap >= track.laps - 1) return false;
!check src/sim/repairs.ts :: roll < 0.5 ? "front wing" : roll < 0.8 ? "sidepod" : "floor"
