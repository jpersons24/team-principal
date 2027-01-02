The game alternates between two modes. Between races you spend money, research points and attention. In a race you make calls while the clock runs. Each race changes the team, and the changed team goes to the next race.

## One season
1. **Before the first race** you sign a sponsor, an engine, a technical director and two drivers. See [[Founding the Team]].
2. **{{= cal.length}} times over**: prepare on the campus, qualify, pick a strategy, race, and see the results.
3. **After the last race** the championship payout comes in and the winter begins. See [[Winter and Next Season]].

There is no last season. The game goes on until a team cannot pay for another one.

## Between two races
Nothing on the campus moves with real time. You can take as long as you like, and the only clock is the number of races. A part that takes three races is ready after three races.

| What you can do | What it costs | Note |
| --- | --- | --- |
| Develop a car part | Money and research | [[Car Development]] |
| Upgrade a building | Money and research | [[Facilities and Research]] |
| Train a driver | Money and research | [[Driver Learning and Training]] |
| Hire staff, or train the pit crew | Money | [[Race Staff and Bonds]] |
| Sign a sponsor | Nothing, it pays a fee | [[Sponsors and Reputation]] |
| Replace a driver | Money and mood | [[Driver Contracts and Swaps]] |
| Answer a message | Depends on the answer | [[Inbox Events]] |
| Take an investor’s deal | Only when you are in debt | [[Investor Rescue Deal]] |

Two things can wait for you. An unanswered message answers itself with its last choice when the next race is settled. A team with a balance below zero cannot race until it has taken an investor’s deal.

## On race day
1. **Qualifying** is worked out at once and sets the grid. See [[Lap Time]].
2. **Strategy**: you pick a plan for each driver. See [[Race Strategy]].
3. **The race** runs for about ten minutes at normal speed. It stops for your decisions. See [[Pit Wall Decisions]].
4. **The results** are settled: money, research, skills and moods. See [[After Each Race]].

## What feeds what

```mermaid
flowchart LR
  Results["Race results"] --> Prize["Prize money"]
  Results --> Research["Research points"]
  Results --> Skill["Driver ratings"]
  Results --> Mood["Morale"]
  Results --> Form["Sponsor pay and reputation"]
  Prize --> Money
  Form --> Money
  Money --> Car["Parts, buildings, people"]
  Research --> Car
  Skill --> Pace["Faster laps"]
  Mood --> Pace
  Car --> Pace
  Pace --> Results
```

Success feeds success, so several brakes keep it in check. Gains get smaller as the car improves, parts cost more on a good car, sponsors ask more of a faster one, and the winter takes back half of what the car gained.

## In the code
- {{src/components/game.tsx|game.tsx}} decides which screen to show: opening, campus, race, winter or the end.
- {{src/game/race-day.ts#nextRace}} builds the next race from the save.
- {{src/game/settle.ts#settleRace}} applies a finished race to the save.
- {{src/game/winter.ts#startWinter}} closes a season.
