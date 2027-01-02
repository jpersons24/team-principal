The race stops when something happens that only you can settle. Each prompt comes with advice. The advice is usually right, but a weaker strategist gets it wrong more often, and no advice can see the future.

## The prompts

| Prompt | Choices | Asked when |
| --- | --- | --- |
| Damage | Repair, carry on, retire | A mistake or contact broke something |
| Flat tire | Pit, nurse it round, retire | Debris, or worn tires |
| Car trouble | Slow down, carry on, retire | The engine or gearbox gives a warning |
| Safety car | Pit, stay out | It has just been called, for each driver |
| Change of weather | Change tires, wait | Other tires should win back the stop |
| Slow stop | Push, settle down | The crew made an error |
| Teammates fighting | Let them race, team order | Your cars are within a second |
| Strategy | Agree, keep the plan | The strategist wants to leave the plan. See [[Race Strategy]] |

Rivals face the same incidents. They always follow their own strategist’s advice at once.

## How good the advice is
Each piece of advice is wrong with a chance of `(100 − strategist) × 0.3%`: {{= P(40*.003)}} at a skill of 60, and {{= P(10*.003)}} at 90. Wrong advice is the first other choice on the list that is not to retire.

That applies to trouble with the car, teammates and slow stops. For every prompt about a **stop**, the game does more: it tries each answer on a copy of the race and adds up the time of the plan that follows. The choice marked as advised is the quickest one by that sum, so the numbers on the card and the advice always agree.

These sums include tire wear, slower compounds, the stop, the traffic it is likely to meet, repairs, a flat tire, and the cheaper stop under a safety car. They assume the driver sticks to the plan. They know nothing of safety cars or rain that have yet to come, nor that wear makes trouble more likely.

Differences under 1 second are called about the same. On a damp track or in the rain it takes 5 seconds, and the card says “could be faster” in place of a number.

## When you call a stop yourself
The strategist compares your call with staying out, and with the best other tires if those are clearly quicker. The race waits for your answer. A call that should lose 12 seconds or more is called a big mistake.

## Your answers are remembered
- Answering a prompt as advised counts as backing the team. Anything else counts as overruling it.
- When you call a stop yourself, only an answer against the strategist’s advice counts. Agreeing with them does not.
- After the race, at least two of one kind, and more of it than of the other, moves the race team’s mood: {{= S(mor.RACE_TEAM_MORALE.backed)}} for trust and {{= S(mor.RACE_TEAM_MORALE.overruled)}} for going against them. See [[Team Morale]].

## If both your cars are out
The news stays on the screen for 2.5 seconds, and then the rest of the race is worked out at once.

## In the code
- {{src/sim/race.ts#askForDecision}} and {{src/sim/race.ts#decide}}
- {{src/game/what-if.ts#weighAnswers}} and {{src/game/what-if.ts#weighCall}} do the sums.
- {{src/game/race-messages.ts#describeDecision}} and {{src/game/race-messages.ts#describeCall}} write the cards.
- {{src/components/race/race-store.ts#answerDoubt}} and the answers next to it count how you took the advice.
!check src/sim/race.ts :: (100 - car.entry.strategist) * 0.003;
!check src/game/what-if.ts :: const FLAT_TIRE = 7;
!check src/game/what-if.ts :: isUnsettled(race) ? 5 : 1;
!check src/game/race-messages.ts :: const BIG_MISTAKE = 12;
!check src/components/race/race-store.ts :: const BOTH_OUT = 2500;
