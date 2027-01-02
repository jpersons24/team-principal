Your drivers get better or worse with their results. Every race is weighed as evidence: did the driver do better than their ratings and the car promised? Training adds points you pay for on top.

Only your own two drivers learn this way. Everyone else just gets a year older in the winter. See [[Winter and Next Season]].

## The ratings

| Rating | What it does in a race |
| --- | --- |
| Pace | Time on every lap |
| Consistency | Less variation between laps, and fewer mistakes |
| Tire management | Slower wear |
| Wet weather | Less time lost in the wet, and a better feel for the track |
| Racecraft | Better odds when passing and defending, and less contact |
| Feedback | Nothing in a race. The engineer gets to know the driver sooner |

**Overall** is the average of all six. **Potential** is the ceiling for it. You see a range of 7 points around a scouts’ guess, which can be 2 points off.

## What counts as evidence

| Rating | Goes up with | Goes down with |
| --- | --- | --- |
| Pace | Each place above expected: {{= form.PACE.perPlace}}. Beating the teammate: up to {{= form.PACE.teammate}}, more if the teammate was the favorite. A car {{= form.FAVORITE_GAP}} s a lap quicker is expected to win {{= P(1/(1+Math.exp(-1)))}} of the time | The opposite |
| Consistency | A race without mistakes: {{= form.CLEAN_RACE}} | A spin {{= form.MISTAKE.spin}}, damage {{= form.MISTAKE.damage}}, a crash {{= form.MISTAKE.crash}}. Half of that in the wet |
| Tire management | A long stint that uses {{= P(form.TIRES.longStint)}} to 100% of the tires: {{= form.TIRES.perLongStint}} | Each lap on worn-out tires {{= form.TIRES.perWornOutLap}}, a flat from wear {{= form.TIRES.puncture}} |
| Wet weather | As pace, but for wet laps, times {{= form.WET_WEIGHT}} | As pace |
| Racecraft | Winning fights that were unlikely: {{= form.RACECRAFT.duels}} for a race of typical luck | Losing likely ones, and contact {{= form.RACECRAFT.contact}} |

“Expected” here is the driver’s own: it compares cars, drivers and engineers with each car that finished. That is different from the [[Facilities and Research#Expected place|expected place]] of the car. Races a driver does not finish say nothing about their pace, and mistakes caused by others are not held against them.

## From evidence to points
```text
progress += evidence × speed for the age          at most 0.4 per race
at +1 the rating gains a point, at −1 it loses one
```

{{table:learning}}

Good races also count for more or less depending on:
- The driver’s mood: {{= S(mor.LEARNING_MOOD.happy*100)}}% if happy, {{= S(mor.LEARNING_MOOD.unhappy*100)}}% if unhappy
- The race team’s mood: {{= S(mor.TEACHING_MOOD.happy*100)}}% if happy, {{= S(mor.TEACHING_MOOD.unhappy*100)}}% if unhappy
- A simulator of level 1 or better: +{{= P(fac.SIMULATOR.learning.by)}}

**Limits**: a rating never loses more than {{= form.MOST_LOST}} points in a season. A point that would take the overall above the potential does not come. Progress starts from zero each season.

## Training
A driver works on one rating at a time, for {{= train.TRAINING_RACES}} races. It can be {{= Object.keys(train.PROGRAMS).map(k=>k.replace(/[A-Z]/g,c=>" "+c.toLowerCase())).join(", ").replace(/, (?=[^,]*$)/," or ")}}.

- **Cost**: {{= train.TRAINING_COST.research}} research and {{= M(train.TRAINING_COST.money)}}. Each repeat of the same rating by the same driver in a season adds {{= train.TRAINING_COST.researchMore}} research and {{= M(train.TRAINING_COST.moneyMore)}}.
- **Result**: always 1 point, and a chance of a second.

| Simulator level | 0 | 1 | 2 | 3 | 4 |
| --- | --- | --- | --- | --- | --- |
| Chance of a second point | {{= train.SECOND_POINT.map(p=>P(p)).join(" | ")}} |

Training cannot be started for a driver who has reached their potential. The chance of a second point stops there too. Training only one of your drivers pleases them by {{= mor.DRIVER_MORALE.training}} and costs the other {{= mor.DRIVER_MORALE.training}} mood every race.

## What you can do
- Young drivers gain about twice as fast as old ones, so results with a rookie pay off twice.
- Keep drivers happy. An unhappy driver in an unhappy race team learns {{= P(-(mor.LEARNING_MOOD.unhappy+mor.TEACHING_MOOD.unhappy))}} slower from good races, but just as fast from bad ones.
- Avoid stints past the end of the tires. Eight such laps in a race already take the most that one race can: 0.4 of a point of tire management.

## In the code
- {{src/game/driver-form.ts#evidenceFrom}} weighs a race, {{src/game/driver-form.ts#learn}} moves the ratings.
- {{src/game/training.ts#startTraining}} and {{src/game/training.ts#trainOn}}
- {{src/game/morale.ts#learningSpeed}}
- {{src/data/driver-form.ts}} and {{src/data/training.ts}} have the numbers.
!check src/data/driver-form.ts :: export const MOST_PER_RACE = 0.4;
!check src/game/offers.ts :: return [guess - 3, Math.min(99, guess + 3)];
