A team whose balance falls below zero during a season cannot race on by itself. Three investors offer to cover the debt. They keep the team alive until the season ends, and they get every dollar back with interest.

## What every deal does
1. The investor pays off the debt and adds {{= M(rescue.RESCUE.float)}} to spend.
2. You owe all of that plus {{= P(rescue.RESCUE.interest)}}.
3. After each race, a shortfall is covered by the investor, and added to what you owe with the same {{= P(rescue.RESCUE.interest)}}.
4. Anything above {{= M(rescue.RESCUE.float)}} after a race goes to the investor until you are even. Then they leave at once.
5. Whatever is still owed comes out of the championship payout in the winter.

So the deal buys time, but it never pays for another season.

> [!example]
> At a balance of {{= "−"+M(3e6)}} the investor pays {{= M(rescue.RESCUE.float+3e6)}}, and you owe {{= M((rescue.RESCUE.float+3e6)*(1+rescue.RESCUE.interest))}}.

## The three strings
You choose one. Names change, but the three kinds are always there.

| Kind | The string |
| --- | --- |
| A share | They keep {{= P(rescue.RESCUE.share)}} of all prize money for as long as you owe them. This does not pay off the debt. |
| A target | Finish {{= rescue.RESCUE.targetPlaces}} places better than the car should manage, {{= rescue.RESCUE.targetsPerRace}} times for each race that is left. Both cars count. Miss it, and what you still owe after the last race grows by {{= P(rescue.RESCUE.penalty)}}. |
| Their driver | A driver of theirs replaces your weaker one, free of pay, and cannot be replaced this season. |

Their driver is the weakest of eight drawn from those without a seat. The other driver loses {{= -staff.SWAP.teammate}} mood when their teammate goes, and the engineer starts again with the new one. See [[Driver Contracts and Swaps]].

If you pay the investor back before the season ends, a target no longer matters.

## Side effects
The office loses {{= -mor.OFFICE_MORALE.debt}} mood after every race you live on an investor’s money. See [[Team Morale]]. Reputation is not affected.

## In the code
- {{src/game/rescue.ts#needsRescue}}, {{src/game/rescue.ts#rescueOffers}}, {{src/game/rescue.ts#acceptRescue}} and {{src/game/rescue.ts#rescueAfterRace}}
- {{src/data/rescue.ts#RESCUE}} has the numbers.
!check src/game/rescue.ts :: freeDrivers(save, seed, save.season, 8);
