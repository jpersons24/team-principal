The real weather of a race is fixed before the start, lap by lap. Nobody in the game gets to see it. Your strategist and the rivals all act on forecasts and on how the track looks to them, and both can be wrong.

## Will it rain?
Each track has a chance of rain, from {{= P(Math.min(...cal.map(t=>t.rainChance)))}} to {{= P(Math.max(...cal.map(t=>t.rainChance)))}}. If it rains, there is one spell:
- It starts on any lap from 12 before the start to 3 before the end, all equally likely. Rain that began before the start always means a wet grid.
- It lasts from 6 laps up to 6 plus 60% of the race.
- Its strength varies from drizzle to downpour. Rain from the start is always enough to wet the track.

At Spa, that gives a {{= P(track("belgium").rainChance)}} chance of a rain spell. If the start is dry, {{= P(weather.chanceOfRainLater(track("belgium")))}} of such races still see rain later.

## From rain to a wet track
Wetness moves towards the rain. While it rains harder than the track is wet, the gap closes by about 30% a lap (20% to 40%, it differs by race). When the rain is lighter than that, the track dries by about 0.05 a lap (0.035 to 0.07). So a track gets wet in a few laps and takes many to dry.

> [!example]
> A soaked track at a wetness of 0.7 needs around {{= Math.ceil((0.7-tires.SLICKS_LIMIT)/0.05)}} laps without rain before slicks are quicker, and that can be {{= Math.ceil((0.7-tires.SLICKS_LIMIT)/0.07)}} or {{= Math.ceil((0.7-tires.SLICKS_LIMIT)/0.035)}} on another day.

What the sky shows: under 0.5 is light rain, under 0.75 is rain, and above that is heavy rain.

## The forecast
| | Far away | Within 5 to 10 laps |
| --- | --- | --- |
| Real rain shows up in the forecast | 85% | 95% |
| A dry race shows rain that never comes | 25% | 8% |

The percentage you see is worked out honestly from those odds and the track’s chance of rain. A real shower and a false alarm look the same. The laps on which it may start are a window that gets narrower as it comes closer: 1.5 laps either way, plus 0.15 for each lap it is still away.

Rain of {{= 65}}% or more counts when the game compares plans for you.

## Judging a wet track
No crew knows the exact wetness. Each team’s view is off by a typical `0.03 + (100 − strategist) × 0.0009`, which is {{= F(.03+40*.0009,3)}} at a skill of 60 and {{= F(.03+10*.0009,3)}} at 90. The error drifts slowly, over about 4 laps, so a team stays wrong for a while.

It shrinks to 45% of that once cars on slicks and cars on rain tires are out together, since their lap times give it away. **Comparing those times on the screen is your best evidence too.**

### The gap between tires
The race screen shows the average lap time on each kind of tires, and the gap between neighbors: wets against intermediates, and intermediates against slicks. If nobody is on intermediates, it compares wets with slicks.
```text
gap = average lap on the slower tires − average lap on the quicker tires
```
It uses the latest lap that at least half of the cars have finished. Laps with new tires from a stop do not count. The change since last lap compares only cars that stayed on the same tires. There is no gap after lap 1, after a lap behind the safety car, or while everyone is on one kind of tires.

A gap that shrinks lap after lap tells you the moment to change is coming. To judge a stop, multiply the gap by the laps you expect it to last and compare that with the time a stop costs.

> [!warning] The gap is evidence, not proof
> It compares the cars that happen to be on each kind of tires. Strong cars, worn tires, damage and traffic all move it, most of all when only one or two cars have changed.

Your drivers also say what they feel, once for each set of tires. A driver who is good in the wet is right more often.

## When crews change tires
A crew asks itself every lap whether other tires would win back the cost of a stop over the next 15 laps. Worn tires make a change more tempting.
- It **notices** with a chance of `25% + strategist ÷ 180` each lap: {{= P(.25+60/180)}} at a skill of 60 and {{= P(.25+90/180)}} at 90.
- Rivals also have a **nerve**: some jump as soon as it pays, others wait until the gain is 2.6 times the cost.
- You are asked at most once every 4 laps for each car.

## In the code
- {{src/sim/weather.ts#createWeather}} and {{src/sim/weather.ts#nextWetness}} make the real weather.
- {{src/sim/forecast.ts#rainAhead}} is the forecast, {{src/sim/forecast.ts#readTrack}} a crew’s view of the track.
- {{src/sim/race.ts#reviewStrategy}} decides on other tires.
- {{src/game/weather-outlook.ts}} and {{src/game/conditions.ts}} turn it into what you see.
- {{src/game/conditions.ts#gapsBetween}} works out the gap between kinds of tires.
- {{src/game/race-messages.ts#driverFeel}} is the driver on the radio.
!check src/sim/weather.ts :: Math.floor(rng() * (track.laps + 10)) - 12
!check src/sim/weather.ts :: Math.floor(6 + rng() * track.laps * 0.6)
!check src/sim/weather.ts :: const soaks = 0.2 + day() * 0.2; const dries = 0.035 + day() * 0.035;
!check src/sim/forecast.ts :: const SEEN_EARLY = 0.85;
!check src/sim/forecast.ts :: const FALSE_ALARMS = 0.25;
!check src/sim/forecast.ts :: const SEEN_CLOSE = 0.95; const FALSE_ALARMS_CLOSE = 0.08;
!check src/sim/forecast.ts :: 1.5 + Math.max(0, away) * 0.15
!check src/sim/forecast.ts :: (0.03 + (100 - strategist) * 0.0009) * (mixed ? WITH_PROOF : 1)
!check src/sim/forecast.ts :: const WITH_PROOF = 0.45;
!check src/sim/forecast.ts :: const SAME_VIEW = 4;
!check src/sim/weather.ts :: const SOAKS = 0.3; const DRIES = 0.05;
!check src/sim/weather.ts :: const WET_START = 0.25;
!check src/game/weather-outlook.ts :: const LIKELY = 65;
!check src/game/weather-outlook.ts :: return rain < 0.75 ? "Rain" : "Heavy rain";
!check src/sim/race.ts :: 0.25 + car.entry.strategist / 180;
!check src/sim/race.ts :: 0.6 + rngFor(seed, STREAM.gamble, car.index)() * 2;
