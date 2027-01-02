The winter pays out the championship, makes everyone a year older and lets you sign the whole team again. Your gains shrink, rivals move closer to where they started, and the next season begins on the same calendar.

## Can the team go on?
First the game looks for the cheapest way to race again: every sponsor with every pair of drivers, the cheapest engine and the cheapest director. If even that cannot pay for one race, **the team is over for good**. The season is then told like the credits of a film, and you can start a new team. Any other team can finish its winter.

The campus warns you from the third race on if you are heading that way. See [[Money and Prizes]].

## The money
```text
to spend = balance + championship payout − what you owe an investor − fees for drivers you let go
```
The payout runs from {{= M(winter.PLACE_MONEY[0])}} for the champions to {{= M(winter.PLACE_MONEY[11])}} for 12th.

## Signing for the new season
- **Sponsor**: five new offers, which go by your form and reputation at the end of the season. All old deals are over.
- **Engine**: the same five suppliers, moved up or down a little.
- **Director**: your own, plus five others. Yours asks for the usual pay of their skill if that is more than before.
- **Drivers**: your own two, who can always stay, plus ten without a seat.

The season starts once everyone is signed, the balance is not below zero and the first race is paid for.

## Your car
```text
aero        = starting aero of the director you sign + 50% of this season’s gain
engine      = new engine rating + 50% of the gain, only if you keep the supplier
reliability = new engine’s reliability + 50% of the gain
```
Each gain is measured from where the car started its season. Parts can therefore still pay off late in a season, for half of what they bring.

## What moves in a winter

| What | How |
| --- | --- |
| Engines | Power and reliability move by a typical {{= winter.ENGINE_SPREAD}} points from their 2026 rating, at most {{= winter.ENGINE_MOST}}. Each point of power changes the price by {{= P(winter.ENGINE_PRICE)}}. |
| Rival cars | They keep half of what they gained since 2026, give or take {{= winter.RIVAL_CAR_SPREAD}} |
| Drivers of rivals, and those without a seat | They age, see below |
| Your own two drivers | Do not age. Only results and training change them. |
| Moods | Halfway back to {{= eco.STARTING_MORALE}} |
| Staff | People who got better ask for more, unless they are loyal |

Engines move from their 2026 numbers each year and not from last year’s, so a weak supplier can be strong again next season.

## Aging

{{table:aging}}

Every rating also gets a random push with a typical size of {{= winter.AGING_SPREAD}}. Nobody goes past their potential, and nobody drops more than {{= winter.MOST_AGED}} points below 2026.

## What carries over

| Stays | Starts again |
| --- | --- |
| Money, research and reputation | Sponsors |
| Buildings, and upgrades under way | The counts of parts made and failed |
| Staff, their skill, and bonds with drivers who stay in their car | Progress of drivers towards the next point |
| Half of the car’s gains | The price of repeated training |
| Messages in the inbox | The championship tables |

Rival line-ups and the calendar are the same every season.

## In the code
- {{src/game/winter.ts#startWinter}}, {{src/game/winter.ts#leftAfterWinter}} and {{src/game/winter.ts#startNextSeason}}
- {{src/game/winter.ts#winterOffers}}, {{src/game/winter.ts#engineOffers}} and {{src/game/winter.ts#rivalCar}}
- {{src/game/winter.ts#aged}} makes drivers a year older.
- {{src/game/season-wrap.ts#seasonWrap}} writes the credits.
- {{src/data/winter.ts}} has the numbers.
!check src/data/winter.ts :: export const CAR_KEEPS = 0.5;
!check src/data/morale.ts :: export const AFTER_WINTER = 0.5;
