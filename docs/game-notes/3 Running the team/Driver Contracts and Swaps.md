You always have two drivers under contract. A contract fixes the pay for a season, the number of seasons, a bonus for each points finish, and whether the driver is your number one.

## What a driver costs
In the first season, the price goes by the type of driver:

{{table:driverTypes}}

From the first winter on, it goes by ability:
```text
ability = (pace + overall) ÷ 2
salary  = {{= M(winter.SALARY.base)}} × e ^ ( (ability − {{= winter.SALARY.from}}) × {{= winter.SALARY.growth}} )     give or take 8%
```
| Ability | 72 | 75 | 78 | 81 | 84 |
| --- | --- | --- | --- | --- | --- |
| Salary | {{= [72,75,78,81,84].map(a=>M(Math.round(winter.SALARY.base*Math.exp((a-winter.SALARY.from)*winter.SALARY.growth)/1e5)*1e5)).join(" | ")}} |

- Drivers who are {{= winter.YOUNG.upTo}} or younger ask for {{= P(winter.YOUNG.share)}} of it.
- The label “fallen star” only stays on a driver with an ability of {{= winter.STAR_FROM}} or more. Below that they count as an all-rounder, which changes the length of the contract and not the pay. From 33 on, every driver but a backed one is a veteran.
- Nobody asks for less than {{= M(4e5)}}.
- A **backed driver** brings money for as long as their ability is under {{= winter.BACKED_UP_TO}}. After that they ask for pay like anyone else.
- Seasons in a contract go by type: 2 for rookies and all-rounders, 1 for the others.

The whole salary is paid when the season’s line-up is signed. A backed driver’s money comes in at the same moment.

## Number one status
One driver can be promised it. They take {{= P(eco.NUMBER_ONE_DISCOUNT)}} less pay, and a backed driver brings {{= P(eco.NUMBER_ONE_DISCOUNT)}} more. The other driver starts with {{= S(eco.NUMBER_ONE_TEAMMATE_MORALE)}} mood. Each time the other one finishes ahead, they win the usual +1 for beating their teammate but lose it again for still being second in line.

The status changes nothing in a race by itself. It gives no faster car and no automatic team orders.

## Keeping a driver
At the end of a contract your driver always makes an offer to stay. A happy driver asks 5% less than usual, and an unhappy one 15% more. A driver with seasons left stays at the same pay. Letting them go anyway costs {{= P(winter.RELEASE_SHARE)}} of their pay for every season left.

## Replacing a driver during a season
{{= staff.SWAP.offers}} drivers without a seat are on offer, and they change every {{= staff.MARKET_RACES}} races. A swap costs:
- **The old driver’s pay-off**: half of their pay for the rest of the contract.
- **The new driver’s pay** for the races that are left.
- **Mood**: {{= S(staff.SWAP.teammate)}} for the driver who stays.
- **The engineer’s bond** starts again. See [[Race Staff and Bonds]].
- Training the old driver was doing is lost.

The new driver is on a contract to the end of the season. Backers bring nothing during a season. It cannot be done with fewer than {{= staff.SWAP.races}} races to go, or to the driver an investor insists on.

> [!tip] A backed driver is paid off too
> The pay-off goes by the size of the amount, whichever way it was paid. Letting go of a driver who brought you money costs as much as one you paid the same.

## In the code
- {{src/game/winter.ts#salaryOf}}, {{src/game/winter.ts#typeOf}} and {{src/game/winter.ts#ownOffer}}
- {{src/game/driver-swap.ts#payOff}}, {{src/game/driver-swap.ts#stepInOffers}} and {{src/game/driver-swap.ts#replaceDriver}}
- {{src/game/opening.ts#driverCost}} takes off the number one discount.
- {{src/data/economy.ts#DRIVER_TYPES}} and {{src/data/winter.ts#SALARY}}
!check src/game/winter.ts :: mood >= 70 ? 0.95 : mood < 40 ? 1.15 : 1;
!check src/game/winter.ts :: salaryAt(usual * share * between(rng, 0.92, 1.08))
!check src/game/winter.ts :: 400_000,
!check src/game/winter.ts :: const ability = ({ ratings }: Driver) => (ratings.pace + overall(ratings)) / 2;
