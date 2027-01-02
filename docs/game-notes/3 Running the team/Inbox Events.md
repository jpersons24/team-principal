Between races, something happens now and then: a driver wants to talk, a part turns up on the internet, the heating gives up. You pick an answer in the inbox. Each answer has a price, and some can go wrong.

## When something happens
- After every race except the last there is a {{= P(ev.EVENT_CHANCE)}} chance of a message.
- Events that fit the situation are put in a hat, each with its **weight**. An event with weight 4 comes up twice as often as one with weight 2.
- The same event rests for {{= ev.EVENT_REST}} races.
- The inbox keeps the last {{= ev.INBOX_SIZE}} messages.

## Answering
You cannot pick an answer that costs more than you have. If you do not answer before the next race is over, the **last choice** happens by itself. The last choice never costs money, but it is often the worst for the mood.

Whether a risky answer goes wrong is fixed by the seed when the message arrives. Reloading and trying again gives the same outcome.

## All events
Moods are in points out of 100. “Workshop” is the development team.

{{table:events}}

## In the code
- {{src/game/event-list.ts#EVENTS}} has every event with its conditions, text and effects.
- {{src/game/events.ts#happen}} picks one, {{src/game/events.ts#answerMessage}} and {{src/game/events.ts#applyEffects}} settle it.
- To add one, add it to the list. Keep the last choice free of charge. These notes will then need a line on when it fits.
!check src/game/event-list.ts :: moodOf(save, d) < UNHAPPY + 8
!check src/game/event-list.ts :: skillOf(save, role) >= 68 || save.morale.raceTeam < UNHAPPY) && skillOf(save, role) >= 58,
!check src/game/event-list.ts :: race.research.expected - r.position >= 6
!check src/game/event-list.ts :: second.position - first.position > 3
!check src/game/event-list.ts :: save.morale.raceTeam >= HAPPY ? 0.15 : 0.45,
