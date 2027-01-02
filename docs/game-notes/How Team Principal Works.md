These notes explain every mechanism in the code that drives how Team Principal plays: what it does in plain words, the formula behind it, the numbers, and where to find it in the code.

> [!tip] How to read them
> Each note starts with the idea in plain English. Formulas and tables follow for when you want the details, and every note ends with links to the exact lines of code. New to the game? Read [[The Game Loop]], [[Lap Time]] and [[Money and Prizes]] first.

## The whole game on one page

```mermaid
flowchart TD
  Found["Found the team"] --> Campus["Between races: parts, buildings, people, sponsors, inbox"]
  Campus --> Race["Race day: grid, strategy, laps, decisions"]
  Race --> Settle["After the race: money, research, skills, moods"]
  Settle -->|"races left"| Campus
  Settle -->|"season over"| Winter["Winter: payout, new contracts, new car"]
  Winter -->|"can pay"| Campus
  Winter -->|"cannot pay"| End["The team is over"]
```

## Basics
- [[The Game Loop]]: what happens in what order
- [[Code Map]]: which folder does what
- [[Randomness and Seeds]]: why the same choice gives the same luck
- [[Saves and Replays]]: what is stored, and how old saves keep working

## Race day
- [[Lap Time]]: the formula everything else feeds into
- [[Tires and Wear]]
- [[Race Strategy]]: how plans are made, for you and the rivals
- [[Pit Stops and Repairs]]
- [[Weather and Forecasts]]
- [[Overtaking and Team Orders]]
- [[Incidents and Safety Cars]]
- [[Pit Wall Decisions]]: every prompt, and how the advice is chosen
- [[The Live Race Clock]]: how laps turn into moving dots

## Running the team
- [[Money and Prizes]]
- [[Sponsors and Reputation]]
- [[Investor Rescue Deal]]
- [[Car Development]]
- [[Facilities and Research]]
- [[Driver Learning and Training]]
- [[Driver Contracts and Swaps]]
- [[Race Staff and Bonds]]
- [[Team Morale]]
- [[Inbox Events]]

## Seasons
- [[Founding the Team]]
- [[After Each Race]]: everything that is worked out once the flag falls
- [[Winter and Next Season]]
- [[Rival Teams]]

## Reference
- [[Tracks Table]]
- [[Teams and Drivers Table]]
- [[What a Rating Point Is Worth]]: every rating compared in seconds
- [[Simulation Lab and Balance]]: how the numbers are tuned and tested
- [[Quirks and Gaps]]: things that may surprise you, or differ from what the game says
- [[Rules Glossary]]

> [!info] Which version this describes
> The notes describe the code at the commit named at the top of each note. Their source is in `docs/game-notes` in the repository, where a test fails once a number or a rule that they quote has changed. Make lasting changes there. The notes in Obsidian are written from it with `npm run notes`.
