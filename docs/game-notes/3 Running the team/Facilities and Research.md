Racing earns research points. Money and research together pay for parts, training and buildings. The three buildings on the campus give lasting advantages, and they stay yours over the winter.

## Research points
After each race:
```text
points = {{= fac.RESEARCH.distance}} for each car that covers the whole distance, and less if it stops early
       + {{= fac.RESEARCH.perPlace}} for each place better than expected, at most {{= fac.RESEARCH.mostForPlaces}} for each car
       + the director’s share: skill ÷ 100 × {{= P(fac.DIRECTOR_RESEARCH)}} of the above
```
Two cars that finish exactly as expected, with a director of 60, bring {{= Math.round(2*fac.RESEARCH.distance*(1+gfac.directorBoost(60)))}} points. The most is {{= Math.round(2*(fac.RESEARCH.distance+fac.RESEARCH.mostForPlaces)*(1+gfac.directorBoost(60)))}}. A new team begins with {{= fac.STARTING_RESEARCH}}.

Finishing matters more than it seems: a car that retires halfway brings {{= fac.RESEARCH.distance/2}} points instead of {{= fac.RESEARCH.distance}}, and nothing for its place.

### Expected place
Several rules compare your results with what the car should manage. It looks at the cars only, at the aero weight of the track:
```text
expected place = 2 × (teams with a faster car) + 2
```
The slowest of 12 cars is expected to come {{= 2*11+2}}th and the fastest 2nd. Drivers, staff and luck are not in it, so better people beat it more often. It decides research points, sponsor form, moods and the targets in a rescue deal.

## The buildings

{{table:facilities}}

Upgrades cost the same research at each building. Up to {{= fac.MOST_BUILDS}} can be under way at once, in different buildings. Building time counts in races, so an upgrade that is not done by the last race carries on in the next season.

## What they do

### Workshop
| Level | Gives |
| --- | --- |
| Every level | Aero after each race: {{= fac.AERO_PER_RACE.slice(1).join(", ")}} at levels 1 to {{= fac.HIGHEST_LEVEL}}, times the room left |
| {{= parts.WORKSHOP.faster.level}} | Parts that take {{= parts.WORKSHOP.faster.from}} races or more are done a race sooner |
| {{= parts.WORKSHOP.projects.level}} | {{= parts.WORKSHOP.projects.most}} parts at once |
| {{= parts.WORKSHOP.better.level}} | Parts bring {{= P(parts.WORKSHOP.better.gain-1)}} more |
| {{= parts.WORKSHOP.safer.level}} | {{= P(1-parts.WORKSHOP.safer.risk)}} less risk |

Rivals gain about {{= 0.17}} aero a race, so a level 1 workshop roughly keeps pace with them by itself on a basic car.

### Driver simulator
| Level | Gives |
| --- | --- |
| Every level | +{{= fac.SIMULATOR_BONUS.consistency}} consistency for both drivers, +{{= fac.SIMULATOR_BONUS.raceEngineer}} skill for both engineers, and a better chance of a second point from training |
| 1 | Drivers learn {{= P(fac.SIMULATOR.learning.by)}} faster from good races |
| 2 | Another +{{= fac.SIMULATOR.motion.consistency}} consistency |
| 3 | Another +{{= fac.SIMULATOR.setups.raceEngineer}} engineer skill |
| 4 | Parts fail {{= P(1-fac.SIMULATOR.parts.risk)}} less often |

The bonuses count in races only. They do not change the rating on the driver’s card.

### Pit crew practice center
| Level | Gives |
| --- | --- |
| Every level | +{{= fac.PRACTICE_BONUS}} crew skill in races |
| 1 | Every stop {{= fac.PRACTICE.quicker.seconds}} s quicker |
| 2 | {{= P(1-fac.PRACTICE.cleaner.errors)}} fewer slow stops |
| 3 | The crew learns {{= fac.PRACTICE.learning.speed}} times as fast |
| {{= fac.PRACTICE.pressure.level}} | A bad mood no longer hurts the stops |

No rating goes above 99 because of a building. Opening a better workshop or practice center also lifts the mood of its people by {{= mor.NEW_BUILDING}}.

## What you can do
Upkeep is small next to the price, so a building pays back over many races. The earlier in a season you build, the more races it works for. The cheapest upgrades, such as the first practice center for {{= M(fac.FACILITIES.practice.cost[0])}}, cost the same {{= fac.RESEARCH_COST[0]}} research as the workshop. Research is usually what holds you back early on.

## In the code
- {{src/game/facilities.ts#researchFrom}} and {{src/game/facilities.ts#expectedPlace}}
- {{src/game/facilities.ts#withFacilities}} applies the bonuses to your two cars.
- {{src/game/facilities.ts#developCar}} adds the workshop’s aero.
- {{src/data/facilities.ts}} has every level, price and effect.
!check src/game/facilities.ts :: return 2 * teams.filter((t) => speed(t) > own).length + 2;
