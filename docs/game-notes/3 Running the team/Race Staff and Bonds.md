Four people decide how well race day goes: a strategist, two race engineers and the pit crew. They earn a wage for each race, get better with experience, and can be replaced between races.

## What each one does

| Job | Skill at the start | What skill does |
| --- | --- | --- |
| Strategist | {{= teams.SAMPLE_PLAYER_TEAM.staff.strategist}} | Better plans, better advice, and a truer view of a wet track |
| Race engineer 1 and 2 | {{= teams.SAMPLE_PLAYER_TEAM.staff.raceEngineers.join(" and ")}} | Lap time for their own driver |
| Pit crew | {{= teams.SAMPLE_PLAYER_TEAM.staff.pitCrew}} | Quicker stops and fewer slow ones |

See [[What a Rating Point Is Worth]] to compare them.

## Wages
```text
usual wage = base × (skill ÷ 60) ^ {{= staff.WAGE_GROWTH}}
```
{{table:wages}}

These are for each race. In the winter, people who got better ask for the usual wage of their new skill. Nobody’s pay goes down.

## Hiring
Five candidates apply for each job, with skills around {{= staff.CANDIDATES.skills.join(", ")}}, give or take {{= staff.CANDIDATES.spread}}. Others take their place every {{= staff.MARKET_RACES}} races. Signing one costs {{= staff.SIGNING_RACES}} races of their wage at once.

Whoever had the job leaves without a pay-off. Replacing the strategist or an engineer costs the race team {{= -staff.LET_GO_MORALE}} mood. A new pit crew brings its own mood, which starts at {{= eco.STARTING_MORALE}}.

Each candidate has one trait:

{{table:traits}}

“People person” only comes with engineers. The cool head gives back up to {{= staff.COOL_HEAD}} points of a bad race to their own group, the race team or the pit crew.

## Getting better
```text
experience per race = {{= staff.STAFF_EXPERIENCE}} × (95 − skill) ÷ 40
```
At a skill of 60 that is a point every {{= Math.round(1/(staff.STAFF_EXPERIENCE*35/40))}} races, and at 80 one every {{= Math.round(1/(staff.STAFF_EXPERIENCE*15/40))}}. A quick learner takes half as long. So does any pit crew with a practice center of level 3.

**Extra practice** for the pit crew costs {{= M(staff.CREW_TRAINING.money)}}, takes {{= staff.CREW_TRAINING.races}} races and brings {{= staff.CREW_TRAINING.skill}} points. It costs {{= -staff.CREW_TRAINING.mood}} mood after each of those races. No one learns past {{= staff.MOST_SKILL}}.

## The bond between engineer and driver
Each race together brings an engineer and their driver closer:
```text
bond per race = {{= staff.BOND.perRace}} × (0.5 + feedback ÷ 150)          {{= staff.TRAIT_SPEED}} times that for a people person
```
A full bond of 100 is worth {{= staff.BOND.most}} points of engineer skill. With a feedback of 80 it takes about {{= Math.ceil(100/(4*(0.5+80/150)))}} races. It goes back to zero when either of the two is replaced, or when the drivers change cars with each other.

## When someone leaves
A strategist or engineer can leave through a message in the inbox. A stand-in takes over with a skill of {{= ev.STAND_IN.skill}}, or less if the one who left was worse. See [[Inbox Events]].

## Order of the bonuses
In a race, an engineer’s skill is the base, plus the bond, plus the simulator, plus or minus the race team’s mood. Each step stops at 99.

## In the code
- {{src/game/staff.ts#candidates}}, {{src/game/staff.ts#hire}} and {{src/game/staff.ts#usualWage}}
- {{src/game/staff.ts#staffAfterRace}} handles experience, practice and bonds.
- {{src/game/staff.ts#withBond}} adds the bond for a race.
- {{src/data/staff.ts}} has the numbers.
!check src/game/staff.ts :: const bondSpeed = (feedback: Rating) => 0.5 + feedback / 150;
!check src/game/staff.ts :: Math.max(0, (MOST_SKILL - before) / 40);
