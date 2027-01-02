Every lap of every car is one sum. It starts with the track’s base lap time and adds the seconds lost to an imperfect car, driver, tires and conditions. The car that loses least over the race wins. Almost everything else in the game matters because it changes one of these terms.

## The sum
```text
lap time = base lap of the track
         + lost to car, driver, engineer and mood      (pace deficit)
         + track scale × ( tire wear + tire choice + wetness × 9 + laps left × 0.05 )
         + pace order
         + form on the day
         + damage
         + lap-to-lap variation
```
The **track scale** is the base lap divided by 90, so that a longer lap costs more time for the same weakness. `laps left × 0.05` is the fuel: the car gets {{= F(0.05)}} seconds a lap quicker with every lap it burns off.

A flat tire adds 7 seconds. The first lap adds 4 seconds for the standing start, 0.22 for each grid place, and a good or bad launch of about half a second.

## The pace deficit
This is the part you build up over a season.
```text
car     = aero weight × aero + (1 − aero weight) × engine
deficit = track scale × ( (100 − car)      × {{= tun.carPace}}
                        + (100 − pace)     × {{= tun.driverPace}}
                        + (100 − engineer) × 0.003 )
        + (100 − wet weather rating) × 0.04 × wetness
        + mood:  −0.04 if happy,  +0.12 if unhappy
```
- The **aero weight** differs by track, from {{= Math.min(...cal.map(t=>t.aeroWeight))}} at Monza to {{= Math.max(...cal.map(t=>t.aeroWeight))}} at Monaco. See [[Tracks Table]].
- A point of car is worth about twice a point of driver pace. See [[What a Rating Point Is Worth]].
- Happy means a mood of 70 or more, unhappy means below 40. See [[Team Morale]].

> [!example] A new team against the best
> On a 90 second lap with an aero weight of 0.6, a car with aero 62 and engine 85 rates {{= F(0.6*62+0.4*85,1)}} and loses {{= F((100-(0.6*62+0.4*85))*tun.carPace)}} seconds a lap. A Mercedes with 94 and 95 rates {{= F(0.6*94+0.4*95,1)}} and loses {{= F((100-(0.6*94+0.4*95))*tun.carPace)}}. Over 60 laps that gap alone is about {{= Math.round(60*((0.6*94+0.4*95)-(0.6*62+0.4*85))*tun.carPace)}} seconds.

## Pace orders

| Order | Time per lap | Tire wear | Risk of mistakes and breakdowns |
| --- | --- | --- | --- |
| Push | {{= tun.pushGain}} s quicker | ×{{= tun.pushWear}} | ×1.7 |
| Hold | as it is | ×1 | ×1 |
| Save | {{= tun.saveCost}} s slower | ×{{= tun.saveWear}} | ×0.6 |
| Defend | 0.1 s slower | ×1.15 | ×1.2, and rivals pass only a quarter as often |

A new pace order starts on the next lap. Rivals hold their pace all race. The one exception is a rival who is badly advised after a slow stop, and then pushes to the end.

## Luck
- **Form on the day** is drawn once per race for each car, with a typical size of {{= tun.dayForm}} seconds a lap. It explains a quiet weekend or a surprise. Your facilities and orders cannot change it.
- **Lap-to-lap variation** is typically `0.12 + (100 − consistency) × 0.006` seconds: {{= F(0.12+20*0.006)}} for a consistency of 80 and {{= F(0.12+5*0.006)}} for 95. It grows with the wetness of the track, up to double.

## Qualifying
Qualifying is one draw, not a session you can watch.
```text
time = pace deficit + half of the form on the day
     + luck × (0.1 + lap-to-lap variation) × (1 + 2 × wetness)
```
The quickest starts first. Everyone is assumed to run the same tires and fuel, so strategy plays no part in it.

## In the code
- {{src/sim/race.ts#racingLap}} adds up the lap.
- {{src/sim/race-pace.ts#paceDeficit}} works out the deficit.
- {{src/sim/race.ts#paceTime}} and {{src/sim/race.ts#PACE_RISK}} hold the pace orders.
- {{src/sim/race.ts#createRace}} runs qualifying.
- {{src/sim/tuning.ts#GAME_TUNING}} holds the numbers the lab can change.
!check src/sim/race.ts :: wetness * 9 + (track.laps - state.lap) * 0.05)
!check src/sim/race.ts :: if (car.puncture) time += 7;
!check src/sim/race.ts :: time += 4 + car.grid * 0.22 + gaussian(rng) * 0.5;
!check src/sim/race.ts :: (0.12 + (100 - entry.driver.ratings.consistency) * 0.006)
!check src/sim/race.ts :: push: 1.7, hold: 1, save: 0.6, defend: 1.2,
!check src/sim/race.ts :: car.form * 0.5 + luck * (0.1 + noise(car.entry)) * (1 + wetness * 2);
!check src/sim/race.ts :: const DEFENDED = 0.25;
!check src/sim/race-pace.ts :: entry.morale >= 70 ? -0.04 : isLow(entry.morale) ? 0.12 : 0;
!check src/sim/race-pace.ts :: (100 - entry.raceEngineer) * 0.003)
!check src/sim/race-pace.ts :: (100 - entry.driver.ratings.wetWeather) * 0.04 * wetness
!check src/sim/tires.ts :: return 1.15;
