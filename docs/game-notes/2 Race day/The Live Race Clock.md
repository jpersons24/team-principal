The simulation works out a whole lap for everyone at once. What you watch is that lap played back against a clock. When you give an order, the game goes back to the start of the lap it affects and works it out again.

## Playing a lap back
Each car’s lap has a start time, an end time and a few points in between, such as the entry of the pit lane at {{= P(race.PIT_ENTRY)}} of the lap. The dot is placed between those points. A race that is under way is therefore always up to one lap ahead of what you see, and the game keeps what it knows a secret until it shows:
- Messages about a car appear once that car has finished the lap or has stopped.
- Rain that starts halfway around a lap is announced halfway.
- Gaps are measured at three lines around the track, as on a real timing screen.

## Giving an order
1. The order is added to the lap it is for. That is the current one if there is still time, and else the next.
2. The race is copied back to the start of that lap and run again with the new order.
3. Everything already seen stays as it was. Only the road ahead changes.

Because luck comes in separate streams, the rerun gives everyone else the same luck. See [[Randomness and Seeds]]. The last 5 laps are kept for this, so that cars several laps down can still get orders.

## Speed
A race takes about 10 minutes at normal speed, whatever the track. You can choose half, normal, double or triple speed, or pause. The clock also stops for prompts and while the tab is in the background.

The five start lights are for show. How long they stay on differs by race, but the race itself knows nothing of them.

## The finish
Cars take the flag at the end of the lap they are on when the winner finishes. Cars behind by a lap or more have run fewer laps, and are ranked by laps first and time second. Retired cars come after all finishers, by the laps they managed, and disqualified cars come last.

Points go to the first ten: {{= race.POINTS.join(", ")}}. There is no point for the fastest lap and there are no sprint races.

## In the code
- {{src/game/race-day.ts#playOn}} moves the clock, {{src/game/race-day.ts#runAgain}} reruns a lap.
- {{src/game/race-day.ts#placeOf}} says where a car is.
- {{src/components/race/race-store.ts#RaceStore}} ties it to the browser.
- {{src/sim/race.ts#createReport}} makes the results.
- {{src/game/start-lights.ts#lightsAt}} runs the lights.
!check src/game/race-day.ts :: const LAPS_KEPT = 5;
!check src/components/race/race-store.ts :: const RACE_LENGTH = 600;
!check src/components/race/race-store.ts :: export const SPEEDS = [0.5, 1, 2, 3] as const;
!check src/game/race-day.ts :: export const SECTORS = 3;
