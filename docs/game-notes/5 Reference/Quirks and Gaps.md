Things in the code that may surprise you, or that differ from what the game or its documents suggest. None of them stops the game from working. They are listed so that you can decide which ones are on purpose.

## Text that promises more than the code does
- **A technical director’s temperament changes nothing.** “Loyal. Hard for a rival team to poach” and the others are only text. No rule reads them.
- **A “fallen star” is not easily unhappy.** The card says so, but their mood follows the same rules as everyone’s.
- **A veteran’s feedback does little.** It makes the engineer get to know them sooner, and counts for the overall rating. It does not improve setups or parts.
- **“Uneasy” sounds worse than it is.** The mood that everyone starts with shows as Uneasy, and has no effect at all.
- **The README says `src/db` holds the Supabase login and saves.** That is the plan for later. Today it only uses the browser’s own storage.

## Rules with an odd edge
- **A race can be replayed by reloading.** Nothing is saved until the end, and the seed stays the same. A player who reloads meets the same rain, the same grid and the same luck, and can use what they saw.
- **Letting a backed driver go costs money,** as the pay-off goes by the size of the amount they bring in.
- **A happy driver asks for 5% less, but a backed one never does.** Mood has no effect on what backers pay.
- **Your own drivers never age.** A 40-year-old keeps their ratings for as long as they drive for you and get results. Once they leave, they age like anyone else.
- **A seat-swap costs the bond.** An engineer knows a driver in one seat. If the two drivers trade cars in the winter, both engineers start again.
- **A rival told to push after a slow stop pushes to the end of the race,** and a rival whose advice is right never pushes at all.
- **Two cars in contact:** only the one that tried to pass is ever damaged.
- **The safety car freezes trouble.** No car can break down or have a flat tire while it is out.

## Where balance may drift
- **Rivals’ engines and drivers stand still during a season.** Only their aero and reliability improve. A player who works on the engine and the drivers gains on all of them at once.
- **Rivals’ staff never get better,** in any season. Yours do.
- **Reputation mostly rises.** A team that takes easy targets gets to the top of the scale in about four seasons in simulated games.

## For the lab only
The advice on the race screen takes half the pit loss under a safety car as given, in {{src/game/fastest.ts#fastestRest}} and {{src/game/what-if.ts#compare}}. The race itself reads `cheapStop` from the settings. They agree in the game, and would only differ if that setting is changed for good.

## Related
[[Rival Teams]], [[Saves and Replays]], [[Driver Contracts and Swaps]] and [[Team Morale]]
!check src/game/fastest.ts :: const saves = underSafetyCar(race) ? track.pitLoss / 2 : 0;
!check src/game/what-if.ts :: const saves = underSafetyCar(race) ? track.pitLoss / 2 : 0;
