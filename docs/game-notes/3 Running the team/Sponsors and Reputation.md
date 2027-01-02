Sponsors are the steadiest income there is. Each contract pays for every race, with a bonus for good finishes and a target to meet by the end. Meeting targets raises your reputation, and reputation raises what every later sponsor offers.

> [!question] Does reputation matter?
> Yes, but only in one way: **it changes what sponsors pay**. Each point above {{= eco.STARTING_REPUTATION}} adds {{= P(spon.PAY_PER_REPUTATION,2)}} to new offers, up to {{= P(spon.MOST_FOR_REPUTATION)}} at {{= eco.STARTING_REPUTATION+spon.MOST_FOR_REPUTATION/spon.PAY_PER_REPUTATION}} points. Each point below takes the same off. It has no effect on drivers, staff, races or engines. The game shows it as a number from 0 to 100, with no words such as “bad” or “good” attached.

## How reputation changes

| What happens | Reputation |
| --- | --- |
| Primary sponsor’s target met when the deal ends | {{= S(spon.REPUTATION_CHANGE.primary.met)}} |
| Primary sponsor’s target missed | {{= S(spon.REPUTATION_CHANGE.primary.missed)}} |
| Secondary sponsor’s target met | {{= S(spon.REPUTATION_CHANGE.secondary.met)}} |
| Secondary sponsor’s target missed | {{= S(spon.REPUTATION_CHANGE.secondary.missed)}} |
| Some answers to messages | −2 to +2, see [[Inbox Events]] |

It starts at {{= eco.STARTING_REPUTATION}} and carries over between seasons. Results on the track do not change it directly, and debt does not either.

## Places on the car
- **One primary sponsor.** A balanced one pays {{= M(spon.PRIMARY_SPONSOR_PAY)}} a race to a new team.
- **Two secondary sponsors**, from about {{= M(spon.SECONDARY_SPONSOR_PAY)}} a race. The first place opens after race {{= spon.SECONDARY_UNLOCKS[0]}} and the second after race {{= spon.SECONDARY_UNLOCKS[1]}}. Both close again each winter.

## The kinds of deal

{{table:sponsors}}

- **Pay** varies by 3% either way and the **bonus**, a share of the pay, by 10%.
- The **signing fee** is {{= P(spon.SIGNING_FEE[0])}} to {{= P(spon.SIGNING_FEE[1])}} of the pay over the whole deal, and comes at once.
- **Finishes needed** counts both cars, so one race can give two. A 12-race Safe deal needs {{= 12*.75}} finishes of any kind.
- The bonus is for reaching a finish of that level, or 15th at worst, in a race.
- Each offer shows its real numbers before you sign.

## What changes the offers
```text
pay = usual pay × (1 + form + reputation + faster car + office mood)
```
| Part | How it is worked out | Range |
| --- | --- | --- |
| Form | {{= P(spon.FORM.perPlace)}} for each place better than the car should manage, averaged over the last {{= spon.FORM.races}} races | {{= P(spon.FORM.worst)}} to +{{= P(spon.FORM.best)}} |
| Reputation | See above | {{= P((0-eco.STARTING_REPUTATION)*spon.PAY_PER_REPUTATION)}} to +{{= P(spon.MOST_FOR_REPUTATION)}} |
| Faster car | {{= P(spon.FASTER_CAR.pay)}} for every {{= spon.FASTER_CAR.places}} places your car should finish above {{= spon.FASTER_CAR.usual}}nd | 0 to +{{= P(spon.FASTER_CAR.pay*spon.FASTER_CAR.most)}} |
| Office mood | Happy {{= S(mor.OFFICE_MOOD.happy*100)}}%, unhappy {{= S(mor.OFFICE_MOOD.unhappy*100)}}% | |

A faster car also makes every target **harder**, by one place for each step. Targets that count any finish stay as they are.

“Better than the car should manage” compares your result with the cars alone. See [[Facilities and Research#Expected place|Expected place]].

## When a deal ends
Offers for the next deal arrive {{= spon.NOTICE.primary}} races before a primary contract ends, and {{= spon.NOTICE.secondary}} race before a secondary one. The current sponsor is among them, at {{= S((spon.CURRENT_SPONSOR.met-1)*100)}}% if its target is met by then and {{= S((spon.CURRENT_SPONSOR.missed-1)*100)}}% if not.

If you sign nothing, a sponsor whose target you met renews on the same terms. One whose target you missed leaves, and the place is empty until you sign someone. All deals end with the season.

## What you can do
- Take targets you will surely meet. Missing a primary target costs three times what meeting one brings.
- Check the target again a few races before the end. A single finish can be worth 20 points of reputation.
- Sign as soon as a place is empty. Every race without a sponsor is pay you never get.

## In the code
- {{src/game/sponsors.ts#appeal}} adds up what sponsors think of you.
- {{src/game/sponsors.ts#makeOffer}}, {{src/game/sponsors.ts#sponsorTalks}} and {{src/game/sponsors.ts#signSponsor}}
- {{src/game/sponsors.ts#sponsorsAfterRace}} ends, renews and replaces deals.
- {{src/data/sponsors.ts}} has every number.
!check src/game/sponsors.ts :: target: { position: Math.min(15 - terms.harder, position), times: 1 },
!check src/game/sponsors.ts :: between(rng, 0.97, 1.03),
