# F1 team principal game: design doc

Dec 29, 2026 · @Jake

You run a brand-new Formula One team on the smallest budget on the grid, in the last year your financiers will back you. Survive the season, and better results bring better sponsors, staff and drivers.

The player’s team joins as the twelfth team, racing against all 11 real 2026 teams.

## Opening

The player names the team, sees the budget and the financiers’ ultimatum, then works through a pre-season checklist that doubles as the tutorial:

- Sign a primary sponsor from five offers, all from smaller companies
- Pick an engine supplier
- Hire a technical director
- Sign two drivers

Every choice spends from the same budget, so a better engine means cheaper drivers.

## Team campus map

The main screen is a navigable map of the team’s campus, with a building for each department. The player can click into any building at any time.

The map is a sleek, high-tech campus at night, seen from above at an angle: dark sculpted buildings with lit edges, on a floating platform circled by a test track. It is illustrated in 2D, not 3D, with small looping animations such as cars leaving light trails, a spinning wind tunnel fan and a pit box with start lights. Entering a building moves the view in close.

A menu of the buildings runs along the top. At the bottom right, the player sees the next race, how the last one went, and any upgrade that is under way or just finished, with the button that starts the race weekend.

During the opening, each checklist task takes the player to the building that handles it, so the tutorial also teaches the map:

| Building | What happens there | Checklist task |
| --- | --- | --- |
| HQ | Budget, sponsors, financiers, race and season reports | Sign a primary sponsor |
| Development building | Car upgrades, engine | Pick an engine supplier |
| Staff building | Hiring, morale | Hire a technical director |
| Driver building | Contracts, driver mood | Sign two drivers |

## Season loop

The season runs through the race calendar one race at a time. Between races the player can take as many or as few actions as they like, then goes to the next race when ready:

1. **Inbox:** deal with events, such as an unhappy driver or a crew member quitting
2. **Manage:** spend on the car, staff and sponsor deals
3. **Race:** pick a strategy, then manage the race live
4. **Settle up:** prize money and sponsor payments in, wages and repairs out; morale and reputation move

After the last race, HQ reviews the season and the financiers leave. From then on, sponsors and results pay for everything.

### Moving to a new season

There is no last season. Each winter repeats the pre-season checklist, with what the team already has as the first choice:

| What | In the winter |
| --- | --- |
| Money | Savings carry over, and the championship place pays out: $12M for 12th up to $60M for 1st |
| Engine | New ratings and prices every year. The supplier can change |
| Technical director | Stays for another year, or makes way for one of five others |
| Drivers | Stay while their contract lasts, and name a price to stay when it ends. Each can be replaced by one of five others |
| Primary sponsor | Five new offers that follow reputation and results |
| Race team and pit crew | Stay, and ask for more if they got better. Hired between races |
| Research, facilities, reputation | Carry over. Upgrades and training that are not done yet continue |
| Car | Keeps half of its gains. Engine gains are lost with a new supplier |

- **Letting a driver go** who still has a contract costs half their pay for each season left. For a driver who brings money, the team pays back half of it.
- **Rivals** keep their drivers, who get older: young ones improve and veterans slip. Their cars move up or down a little.
- **Debt** comes out of the championship payout.
- **Running costs** are $2.1M a race, plus the wages of the race team and the pit crew, $0.3M at first. In 288 simulated games of five seasons for each kind of player, no careful team ended, 2% of balanced and 14% of free-spending teams did, and 75% of teams that also bet on high-stakes sponsors (108 games). Free-spending teams nearly all need an investor in their first season.
- **The end of a team:** before the winter begins, savings and payout are held against the cheapest engine, technical director and two drivers, including release fees, and the cost of the first race. The best sponsor’s signing fee counts as income. A team that falls short is over for good.
- **The season wrap** closes a team that is over. The story of its last season rolls by like film credits, can be skipped, and ends with a way to start a new team.
- **A warning** appears from race 3 when a team is heading for a winter it cannot pay for, going by its latest races and its place.

### Later: a changing calendar

Every season has the same tracks for now. Later, more tracks such as Portimão can be added, and the calendar can change at random from season to season: some tracks are in one year and out the next. Each season then needs its own list of tracks in the save, as race dates, results and reports all refer to it.

## Systems

Version one is a full season with every system in its simplest form.

| System | Version one | Later |
| --- | --- | --- |
| Money | Budget, wages, small sponsors | Bigger sponsor tiers, new investors |
| Car | Aero, engine and reliability ratings, parts to develop | Designing next season’s car |
| People | Two drivers, key staff, pit crew, morale | Commercial director, reserve driver, driver market |
| Events | 15 written events | Chains of events with lasting effects |
| Race | 2D track view, strategy, live decisions, incidents | Playable practice and qualifying, sprint races |

## Team finances

Money comes in from the financiers’ starting budget, sponsors and prize money. It goes out on wages, car development, the engine supply, travel and repairs. HQ shows the balance and how many races it will last.

### Sponsor slots

The team has one primary sponsor, signed before the first race. Room for a secondary sponsor opens after race 6, and for another after race 12. Secondary sponsors pay less, for shorter contracts.

### Sponsor offers

Before the first race, the player chooses a primary sponsor from five offers. Each offer mixes value, expectations and length differently. Pay is relative to the middle offer:

| Offer | Pay per race | Length | Target | Bonus for a good race |
| --- | --- | --- | --- | --- |
| Safe | 88% | 12 races | Finish most races | Small |
| Steady | 94% | 18 races | Three top-15 finishes | Small |
| Balanced | 100% | 12 races | Two top-15 finishes | Medium |
| Ambitious | 108% | 10 races | One top-12 finish | Large |
| High stakes | 118% | 6 races | One points finish | More than a race’s pay |

The sponsors and numbers change each time. Later contracts never run past the end of the season, and targets and signing fees shrink with them. A secondary place gets three offers of $150,000 to $250,000 a race for 3 to 6 races. The riskier ones pay less for certain and more as a bonus.

### What changes the offers

| What sponsors look at | Effect on pay |
| --- | --- |
| Last five races against what the car should manage | From 20% less to 25% more |
| Reputation | 1.25% for each point above or below a new team’s 20 |
| A faster car | Higher targets, and 5% more for each step |

Reputation moves when a contract ends. A primary sponsor’s target is worth 5 points if met and costs 15 if missed; for a secondary sponsor it is 2 and 5. This is the price of taking a risky deal and missing.

### Renewing or switching

Offers for the next contract arrive three races before a primary sponsor’s contract ends, and one race before a secondary sponsor’s does. The current sponsor makes one of them: 8% more pay if the target is met, 15% less if it is not. The other four come from new sponsors, and change after every race. The player gets the signing fee right away, and the new contract starts when the old one ends.

If the player signs nobody, a sponsor whose target was met renews on the same terms without a signing fee. Otherwise they leave, and the empty place can be filled at any time. Contracts cannot be left early.

### Running out of money

Running out of money does not end the game. An investor offers a rescue deal with strings attached. Before the next race can start, the player takes one of three:

| Deal | String attached |
| --- | --- |
| A share of the prize money | 25% of it, for as long as money is owed |
| Results | A number of finishes two places better than the car should manage. Missing it makes the debt 50% bigger |
| A seat for a friend | Their driver replaces the weaker one for the rest of the season |

- **The money:** the investor clears the debt and leaves the team $2M. They also pay any bill the team cannot pay until the season ends.
- **Paying back:** everything they put in, plus 10%. After each race they take what the team has above $2M, and the rest comes out of the championship payout. Once they are paid back, the deal is over.
- **The end of a team** works as before: a deal buys time, but a team that cannot fund the next season is still over.

## Drivers

The team runs two drivers, each with skill ratings, morale, a contract and room to grow.

### Signing drivers

The player chooses any two of ten real drivers, drawn from the pool below, with two of each of these types:

| Driver | Strength | Drawback |
| --- | --- | --- |
| Raw rookie | Cheap, high potential | Crashes often |
| Pay driver | Brings sponsor money | Slow |
| Steady veteran | Reliable, good feedback | Past their peak |
| Midfield regular | Solid at everything | Average salary, little upside |
| Fallen star | Very quick | Expensive, easily unhappy |

Contracts run in seasons, with a salary, a results bonus, and number one or equal status. Number one status makes a driver cheaper to sign but lowers their teammate’s morale. A driver can be replaced in the winter, for a fee if their contract has not ended.

### Replacing a driver during the season

Five drivers without a seat can step in between races, until the last two races. It costs more than waiting for the winter:

- Half of what the old driver still had coming, and the new one's pay for the races that are left
- 4 points of the teammate's mood, and number one status if the old driver had it
- The bond between the old driver and their race engineer

### Driver pool

Rival teams use their real 2026 race drivers. The player signs from the 15 reserve and test drivers those teams had in 2026:

| Driver | 2026 team | Background |
| --- | --- | --- |
| Leonardo Fornaroli | McLaren | 2025 Formula 2 champion |
| Pato O’Ward | McLaren | IndyCar race winner |
| Frederik Vesti | Mercedes | 2023 Formula 2 runner-up |
| Yuki Tsunoda | Red Bull, Racing Bulls | Five F1 seasons as a race driver |
| Ayumu Iwasa | Racing Bulls | Super Formula champion |
| Antonio Giovinazzi | Ferrari | Former F1 racer, sports car driver |
| Luke Browning | Williams | Formula 2 race winner |
| Jak Crawford | Aston Martin | 2025 Formula 2 runner-up |
| Stoffel Vandoorne | Aston Martin | Sports car driver for Peugeot |
| Jack Doohan | Haas | Started 2025 as an Alpine race driver |
| Ryo Hirakawa | Haas | Le Mans winner |
| Paul Aron | Alpine | Third in 2024 Formula 2 |
| Kush Maini | Alpine | Formula 2 driver |
| Zhou Guanyu | Cadillac | Former Sauber race driver |
| Colton Herta | Cadillac | Test driver, from IndyCar |

Audi had no official reserve driver. Sources: [Motor Sport Magazine](https://www.motorsportmagazine.com/articles/single-seaters/f1/2026-f1-reserve-drivers-the-hopefuls-on-standby-for-each-gp-team/), [Formula1 Pro](https://formula1pro.com/f1-team-reserve-drivers-in-the-2026-season/).

### Ratings

Each driver is rated from 0 to 100 on pace, consistency, tire management, wet weather, racecraft and feedback. Racecraft decides who wins a fight for a place, and how often one ends in contact. The average is their overall rating. Potential is the highest overall rating they can reach; the player sees only an estimate of it.

### Improving over time

Every race moves the ratings of the player's two drivers towards the next point up or down. It usually takes a few races to change one, and only by a point at a time.

| Rating | Goes up with | Goes down with |
| --- | --- | --- |
| Pace | Beating the expected finish or their teammate in the dry | Finishing below them |
| Consistency | Clean races | Spins, damage and crashes they caused |
| Tire management | Long stints that stop before the tires are worn out | Laps on worn-out tires, and the punctures they cause |
| Wet weather | Beating the expected finish or their teammate in the rain | Finishing below them |
| Racecraft | Passing and defending more than expected | Losing those fights, and contact |

- **Expected finish** comes from the ratings of every car and driver that finished, so breakdowns do not count and a driver in the slowest car can still do well or badly.
- **Age** matters: young drivers gain more and lose less, and veterans the other way around.
- **Potential** caps the overall rating.
- **Limit:** bad results take a rating at most 3 points below where it began the season.
- **Morale** changes how fast drivers learn from good races: 10% faster when the driver is happy, 25% slower when unhappy, and a little more for the race team’s mood.
- **Later:** ratings that change for rivals too.

### Training

Each driver can train one rating at a time: pace, tire management, wet weather or racecraft. Consistency comes from the simulator instead.

- **Cost:** 15 research points and $0.4M. Each repeat of a program by the same driver adds 10 points and $0.2M.
- **Time:** 3 races
- **Result:** 1 point, with a chance of a second that grows from 10% to 70% with the simulator's level. Potential still caps the overall rating.

## Staff

Staff are invented people. Four key roles and the pit crew each run one part of the team:

| Role | What they do | What a better one gives you |
| --- | --- | --- |
| Technical director | Leads car development | Faster upgrades that work more often |
| Strategist | Plans tires and pit stops | Better race plans and reactions to safety cars or rain |
| Race engineer, one per driver | Sets up the car and guides the driver on the radio | More pace, fewer mistakes, faster driver improvement |
| Pit crew | Changes tires, hired and trained as one group | Quicker stops with fewer errors |

### Hiring

The player picks the technical director before the first race. The team starts with a basic strategist, two race engineers and a pit crew, and can upgrade each one when money allows. There are five candidates per role, from poor to very good, and new ones every four races.

- **Wages** are paid after every race and grow faster than skill: 84 costs a bit over twice as much as 60. Signing someone costs four races of their wage.
- **In the winter**, people who got better ask for what others would pay them.
- **Letting someone go** costs the race team 3 points of mood. A new pit crew brings its own mood.

| Temperament | What it does |
| --- | --- |
| Professional | Nothing special |
| Quick learner | Gains skill twice as fast |
| Loyal | Never leaves for a rival or asks for more |
| People person | Engineers only: gets close to a driver twice as fast |
| Cool head | Takes the edge off a bad race for the people around them |

### Skill and chemistry

Each person, and the pit crew as a group, has one skill rating from 0 to 100 that grows with experience. Race engineers also build chemistry with their driver. It rises with every race together and resets if either one leaves, so replacing an engineer has a cost. A full bond adds 6 to the engineer's skill, and drivers with good feedback are quicker to get to know.

Money can also go to pit crew training, which raises their skill but adds to their workload: $0.3M and two races for 2 points of skill, at 3 points of mood a race.

## Car development

The car has three ratings from 0 to 100: aero, engine and reliability. The player raises them by choosing specific parts to develop, each with a cost, a build time and a chance of failing.

| Part | Raises | Cost vs. front wing | Build time | Chance of failing |
| --- | --- | --- | --- | --- |
| Front wing | Aero, small | 1x | 1 race | 15% |
| Rear wing | Aero, small | 1.2x | 2 races | 15% |
| Sidepods | Aero, medium | 2x | 3 races | 25% |
| Floor | Aero, large | 3x | 4 races | 35% |
| Engine update from the supplier | Engine, medium | 2.5x | 3 races | 10% |
| Cooling | Reliability, medium | 1.5x | 2 races | 15% |
| Gearbox | Reliability, large | 2x | 3 races | 20% |

### Choosing and building

A new team starts with 8 research points, too few for anything. The first part or training comes within reach after the first race or two.

The development team works on one part at a time, or two once the design office is built. Parts cost money and research points: $0.7M and 10 points for a front wing, $2.1M and 30 points for a floor.

- **Good cars** gain less from a part and pay more for it, so a rich team cannot run away.
- **The same part again** costs 30% more each time and gains 15% less. This starts over every season.
- **Rushing** a part takes half the races, rounded up. It costs 50% more, adds 15 points to the chance of failing, and tires the development team after every race it takes. A part that takes one race cannot be rushed.

### When a part fails

A failed part adds nothing, and the money is gone. The team learns from it, so trying the same part again is cheaper and safer. The technical director’s skill, the development team’s morale and the development building all lower the chance of failing.

### The technical director

A skilled director gets more out of every part, with less chance of failing. Their own skill grows with experience: a little after every race, more after a part that works, and somewhat after one that fails. The better they are, the slower it grows.

### Tracks and rivals

- **Tracks** weigh the ratings differently: engine counts most at Monza, aero at Monaco. The player can time parts for the races they suit.
- **Rivals** improve all season, so a team that stops developing falls back.
- **Reliability** sets the chance of breaking down in a race.
- **Next season**, the car keeps about half of its gains.

## Facilities

The player can upgrade three facilities as the team grows. Each starts at a basic level and has four upgrades, with every upgrade costing more and taking longer than the last.

| Upgrade | Development building | Pit crew practice center | Driver simulator |
| --- | --- | --- | --- |
| Start | Small workshop | Marked-out pit box in the car park | Basic desktop simulator |
| 1 | Better machinery: big parts take a race less | Practice car: quicker stops | Full cockpit: drivers learn faster |
| 2 | Design office: two projects at once | Gym and trainers: fewer errors | Motion platform: more consistency |
| 3 | Wind tunnel: parts bring 20% more | Video analysis: skill grows faster | Real track models: better race setups |
| 4 | Advanced research lab: parts fail half as often | Full pit lane replica: holds up under pressure | Car-matched simulator: tests upgrades before they are built |

The practice center is a fifth building on the campus map. The simulator sits in the driver building.

Each facility also gives a simpler bonus that grows with every level:

- **Development building:** the car gains a little aero after every race, on top of its parts
- **Driver simulator:** more consistent drivers and better race engineers, 4 and 5 points a level
- **Pit crew practice center:** a more skilled pit crew, 6 points a level

### Research points

Research points unlock an upgrade, and money builds it. The team earns points in every race:

| Source | Points |
| --- | --- |
| Distance covered | Up to 10 for each car |
| Beating the place expected of the car | 2 for each place, up to 10 for each car that finishes |
| Technical director | Adds half their skill as a percentage, so a skill of 80 adds 40% |

The expected place comes from the car's ratings, so a slow car can still earn well. Car parts and training use the same points, so they compete with facilities.

### How upgrades work

- **Cost:** 60, 120, 220 and 360 research points for the four levels, plus money that depends on the facility
- **Build time:** 2, 4, 6 and 8 races for the four levels
- **Running costs:** each level adds to the bill for every race, so growing too fast can sink the team
- **Limit:** two upgrades can be under way at once, in different facilities
- **Permanence:** levels carry over from season to season, unlike most car parts

The main choice is between a car upgrade that helps now and a facility that pays off over the rest of the season and beyond.

## Morale

How the player runs the team, and the decisions they make, move morale up or down. Overall team morale combines the separate scores below it.

A new team starts at 60 on every score.

Every score runs from 0 to 100, and the player sees both the number and its color:

- **Green, 70 to 100:** happy, with a small performance bonus
- **Yellow, 40 to 69:** uneasy, with no bonus and occasional complaints
- **Red, 0 to 39:** unhappy, with a performance penalty and a risk of people quitting

| Morale | What moves it | What it affects |
| --- | --- | --- |
| Each driver | Results, car quality, treatment against their teammate | Pace, mistakes, how fast they learn, willingness to stay |
| Development team, with the technical director | Budget, workload, upgrades that work | Speed and quality of upgrades |
| Race team: strategist and race engineers | Results, whether the player backs their calls | Strategy quality, driver improvement |
| Pit crew | Workload, staffing, blame after errors | Pit stop time and errors |
| Office staff | Job security, wages | Sponsor deals |

Every score moves after each race, and the race summary and the buildings say by how much and why:

- **Results** count against what the car should manage, so a slow team can be happy and a fast one unhappy. Podiums and wins lift everyone who was at the track.
- **Treatment:** a driver minds being told to let their teammate past, being quicker than the number one driver, and being the only one without training.
- **Money:** the office likes sponsor bonuses, and worries about debt, a shrinking budget and races without a bonus.
- **Advice:** the race team likes a player who follows it, and minds one who mostly does not.
- **Feelings fade:** each score moves back towards 60 after every race, faster from below, and halfway over the winter. A losing streak has a floor because of it, and a few normal races end it.
- **People:** letting someone go, extra practice and the answers to events move moods too. A cool head softens a bad race.

## Events

After half of the races, someone writes to the player. The message waits in the inbox at HQ, with two or three answers that show what each one does and how likely it is to go wrong. If the next race comes first, the last answer happens by itself. It never costs money.

There are fifteen events. Some follow from how the team is doing, and are more likely when they fit:

| Event | When |
| --- | --- |
| A driver wants a word | Their mood is low |
| A wheel gunner hands in their notice | The pit crew's mood is low |
| A rival calls one of your people | They are good, or the race team is unhappy |
| What went wrong with the part? | A part just failed |
| Everyone asks about a pit stop | One was botched in the last race |
| A sponsor is not amused | Three races without a bonus |
| A party | A finish well above the car |
| The drivers are not speaking | They finished close together |
| A photo of your new part, the flu | Parts are under way |
| An open day, a bargain, a film crew, the heating, a letter from a fan | At any time |

The same event does not come back within twelve races.

## Race day

When the player goes to a race, the campus map gives way to a 2D animated track with a moving dot for each car. The race runs faster than real time, and the player manages it from the pit wall.

A race takes about ten minutes to play at normal game speed, with 2× and 3× for less and 0.5× for more time to think. Once both of the player's cars are out, the rest of the race is simulated at once and the results come up.

### Before the race

Qualifying is simulated from car, driver and track, and sets the grid. The page then shows the fastest strategy on paper with one, two and three stops, which of them is the fastest overall, and how many seconds the others lose to it. On a wet track there can be fewer.

The player picks one of them for each driver, and can change it right there: the tires of a stint, the lap of a stop, or the number of stints. Changes stay with the strategy they were made to, so the player can look at the others and come back. The race keeps to an edited plan for as long as it suits the track.

Every plan weighs the time lost as tires wear against the time a stop costs, including the traffic a driver usually comes out in. Safety cars and rain can change the times. The page also says roughly how many stops the rivals are thinking of, but never gives away what a single rival will do.

The strategy page lines up the expected weather, the state of the track and each driver's tires on one timeline. The forecast shows when rain may come, how heavy it could be and how likely it is. It never names the lap: where the colors fade into each other, the rain could start or stop, or the track could call for other tires, on any of those laps. Rain in the forecast may not come at all, and a few showers come without warning. The window gets narrower as the rain gets closer. The sky and the track are each one bar that says nothing while it is dry. The same timeline stays on screen during the race.

On a wet track, the plans start on the tires the conditions call for and include the change to slicks when the strategist expects the track to dry. In the last laps before a planned stop, the strategist looks at the cars the driver would come out behind, and may want to move the stop to avoid traffic. The player is asked first, and the stop moves by up to five laps. Rivals do it on their own, by up to three. Plans the player has edited are left alone.

After any stop that was not planned, the strategist makes a new plan for the rest of the race.

Planned stops go ahead without a question. The team asks before anything else, and the player agrees or keeps the plan:

- Tires that are worn out before their stop
- Another lap for a stop, to avoid traffic
- A track that is still too wet for a planned change to slicks, or rain that makes the planned tires wrong
- The last chance to stop for the second kind of tires that a dry race needs; a driver who refuses is disqualified

When the player starts the race, the cars go to the grid and five red lights come on one by one. The race begins when they go out, after a different wait each time.

### Judging the weather

Rain starts and stops at any point of a lap, builds up over a few laps, and comes and goes in strength. How fast the track soaks and dries differs from race to race. Nobody knows any of this ahead, neither the player's strategist nor the rivals.

- **How wet the track is** is each team's own judgment. It can be wrong, and a better strategist is closer. The player sees a range and words such as “damp”, not a percentage.
- **Lap times** are the best evidence. The screen compares typical laps on slicks, intermediates and wets, and all teams judge better once both kinds are out on the track.
- **Drivers** say on the radio when their tires stop working. They are sometimes a little early or late.
- **Rivals** weigh the same things: the sky, their tires, how worn they are and the cost of a stop. Some jump at the first drops, others wait, and some put off a planned stop when rain is close.
- **Advice** about stops has no seconds while the track is changing, only how sure the strategist is.

### During the race

The screen shows the track, weather, how the track looks, lap times by tires, running order, tire wear, gaps and messages from the race engineers. The player can pause or change speed at any time, and can always:

- Box a driver and choose the tires. A call before the last of the lap's three sectors means a stop at the end of that same lap, and the tires can be changed until the car enters the pit lane
- See each driver's current strategy and edit it: add, remove or move stops and change the tires
- Tell a driver to push, hold pace, save the car or defend. Defending makes it harder for the car behind to pass, but wears the tires faster
- Give team orders, such as letting a teammate past. The order stands until the teammate is through, which happens as soon as they are within two seconds. The driver then stays behind for three laps

Each driver has a panel with their tires and the life left in them, the gaps, lap times, orders and strategy, all in view at once. On a laptop or larger screen the whole race fits on one page without scrolling.

The panel always shows where a stop should put the driver, and behind whom. It also shows the fastest way to finish the race from the current lap, and how far off it the driver's own plan is. Each driver's last lap time comes with the change from the lap before.

Gaps, trends and the place after a stop are taken whenever a car passes a line between two of the three sectors, and stand until the next one. After the first and second sector, the last lap shows how the lap under way compares so far.

### Incidents

The race pauses when something needs a decision. The strategist or race engineer gives advice, and the player makes the call.

| Incident | What raises the chance | The decision |
| --- | --- | --- |
| Crash involving the player’s car | Pushing, low consistency, low morale | Repair in the pits, carry on damaged or retire |
| Crash elsewhere, safety car | Track, weather | Pit now for a cheap stop or hold position |
| Flat tire | Worn tires, debris | Pit now or nurse the car round |
| Engine or gearbox trouble | Low reliability, pushing | Slow down to finish or risk a breakdown |
| Rain, or a drying track | Track and season | Change tires now or wait |
| Slow or botched pit stop | Low pit crew skill or morale | Push to recover or settle |
| Teammates fighting | Close pace, poor morale | Let them race or give a team order |

Every choice about a stop shows the tires that go on or stay on, the plan that follows, and the time it should gain or lose against the best other choice. The advice goes by those times. They are estimates: they assume the driver sticks to that plan, and cannot know about safety cars or rain to come. The strategy on the race screen changes as soon as the player decides.

A call to the pits gets the same treatment. The race pauses, the strategist says what they think, and nothing happens until the player picks: the stop, the same stop for better tires if there are any, or staying out.

Every safety car has a cause that the radio and the prompt name. A crash always brings one out, unless the race is almost over. A car that broke down or debris on the track may do so. Rivals react to it as well. Tracks with walls close by, such as street circuits, turn more mistakes into crashes. A race has about one safety car on average.

Under a safety car nobody passes, other than cars that go into the pits. The strategist gives advice for each driver separately, as a stop costs about half the usual time.

Any stop also repairs a damaged car, unless too few laps are left to win back the time. A front wing is replaced, which takes about seven seconds and brings back full speed. A sidepod, floor, engine or gearbox can only be patched up in four or five seconds, so it keeps costing a little time each lap. The driver’s panel says what is damaged, what it costs and what a stop would do about it.

Most races should have two or three incidents, so each one matters.

### After the race

A summary shows the results, the balance before and after the race, both championship tables, research points, prize money, sponsor targets, repair bill, driver experience and morale changes. The player then returns to the campus map.

## Race data

The simulation records every lap for all 24 cars, and the player views it as reports inside the game. The reports live in HQ on the campus map and help the player see how a race went, what could have been different and what to improve.

### Reports in HQ

- **Race reports:** one for each race so far, opening on a short summary with the tables below behind tabs
- **Season report:** running totals across all races, including standings, points per race, average finish, pit stop times, reliability, and spending against results
- **Tables:** every table can be sorted, filtered by driver, team or lap, and used to compare two drivers side by side
- **Export:** a button on any table saves it as a CSV or Excel file, and a full race or season can be saved as one Excel file

### What each race report holds

| Table | One row per | What it holds |
| --- | --- | --- |
| Results | Driver | Grid, finish, gap, fastest lap, stops, points, reason for retiring |
| Laps | Driver per lap | Lap time, position, gaps, tire type and age, pace setting |
| Pit stops | Stop | Lap, tires on and off, stop time, errors, places lost |
| Incidents | Incident | Lap, drivers, cause, advice given, decision made, time gained or lost |
| Conditions | Lap | Weather, track state, safety car |
| Strategy | Driver | Planned stops against actual stops |
| Car and driver ratings | Driver | Ratings and morale at the start of the race |

- **Rivals:** their race data is complete, but their ratings are estimates, as they would be for a real team
- **Replays:** each race saves its random seed, so it can be rerun from its report with a different strategy to test what would have changed, without affecting the season

## Technical approach

- **Stack:** a Next.js web app in TypeScript and React, with no game engine
- **Simulation:** plain TypeScript, separate from the interface, with seeded randomness so any race can be replayed and tested
- **Saves:** stored in Supabase so the game follows the player across devices, with a local copy in the browser
- **Season data:** teams, drivers and races in one config file; the [2026 calendar](https://www.formula1.com/en/racing/2026) ran 23 races, Australia to Abu Dhabi
- **Names:** real ones are fine for private play; a public release would need invented ones

## Hosting and components

The game is a Next.js app on Vercel, with Supabase for login and saves, so the player can switch devices at any time. The race simulation runs in the browser, so no game server is needed.

| Component | Tool | What it does |
| --- | --- | --- |
| Web app | Next.js, React, TypeScript | Campus map, race day, reports |
| Simulation | Plain TypeScript module | Races, development, morale, money |
| Login | Supabase Auth | Keeps each save tied to its owner |
| Database | Supabase Postgres | Saves and race data |
| Local copy | Browser storage | Keeps the game playable if the connection drops |
| Code and checks | GitHub, GitHub Actions | Version control, tests on every change |
| Hosting | Vercel | Builds and serves the live site |

### Database tables

| Table | One row per | What it holds |
| --- | --- | --- |
| profiles | Player | Display name, settings |
| saves | Saved game | Team name, season, current race, full game state, version number |
| race\_results | Driver per race | Finish, points, stops; feeds the season report |
| race\_data | Race | Laps, pit stops, incidents, conditions and seed, stored as one JSON record |

- **Security:** row level security on every table, so a player can only reach their own data
- **Saving:** the game saves after every race and every decision between races; a race in progress restarts if the player changes device
- **Conflicts:** each save has a version number, so an old tab cannot overwrite newer progress
- **Older saves:** each save has a schema number, and one upgrade step for each change of its shape. A save from a newer version of the game is left alone
- **Race records:** a save keeps the seed, the ratings at the start, the plans and the player's orders for each race of the season. That is enough to run the race again and see every lap, for as long as the simulation's rules stay the same. The saved results always count

### Cost and limits

Both services are free at this size, but the free Supabase plan has two catches. Projects pause after a week without use and need restarting by hand, and there are no automatic backups. Supabase Pro removes both from $25 a month. The plan below adds a save download as a free backup.

Sources: [Supabase pricing](https://supabase.com/pricing), [Vercel Hobby plan](https://vercel.com/docs/plans/hobby)

## Build plan

The work runs in nine phases, from an empty project to the live site. Each phase ends with something that works, and the next one starts only when it does.

### Phase 1: Project setup

- [x] Create the Next.js project with TypeScript
- [x] Add linting, formatting and a test runner
- [x] Set up folders for the simulation, game data, interface and database code
- [x] Build a placeholder home page
- [x] Run it locally, then run the tests and a production build

**Done when:** the page opens locally and the tests and build pass.

### Phase 2: GitHub

- [x] Create a public GitHub repository and push the project
- [x] Write a README with setup steps
- [x] Add GitHub Actions to run linting, tests and the build on every pull request
- [x] Protect the main branch and create an issue for each task in this plan

**Done when:** a pull request runs its checks and merges.

### Phase 3: Simulation core

- [x] Define types for teams, drivers, cars, tracks, sponsors and saves
- [x] Enter the 2026 teams, drivers and 23 races as data files
- [x] Build the lap-by-lap race simulation with seeded randomness
- [x] Add tire wear, pit stops, reliability, weather and incidents
- [x] Record the full race data for reports
- [x] Simulate hundreds of races to check that results are believable

**Done when:** a full season runs from the command line and the same seed always gives the same result.

### Phase 4: First playable game

- [x] Build team naming and the opening checklist
- [x] Build the campus map with clickable buildings
- [x] Build sponsor, driver, engine and technical director choices
- [x] Build race day: track view, strategy, live decisions and incidents
- [x] Show results and money, then move to the next race
- [x] Save to the browser for now

**Done when:** one player can start a team and finish a season on one device.

### Phase 5: Database and login

- [ ] Create the Supabase project, and run a local copy for development
- [ ] Write the tables as migration files kept in GitHub
- [ ] Add row level security, with tests that one player cannot read another’s data
- [ ] Add login and logout
- [ ] Move saves to Supabase, with version checks and the local copy as fallback
- [ ] Store race data after each race

**Done when:** two different browsers, signed in to one account, share the same game.

### Phase 6: Management depth

- [x] Car development
- [x] Staff hiring, skill and chemistry
- [x] Morale and between-race events
- [x] Facility upgrades
- [x] Sponsor renewals, secondary sponsors and the rescue deal
- [x] Driver improvement and the move to a new season

**Done when:** every version one system in this doc is playable.

### Phase 7: Reports

- [ ] Build race reports and the season report in HQ
- [ ] Add sorting, filtering and driver comparison
- [ ] Add CSV and Excel export
- [ ] Add race reruns with a different strategy

**Done when:** exported numbers match the tables on screen.

### Phase 8: Polish and testing

- [ ] Refine the campus artwork and animations
- [ ] Balance money, difficulty and incident rates over many simulated seasons
- [ ] Test on laptop, tablet and phone
- [x] Add automated tests that play from team creation through the first race
- [ ] Add save download and restore as a backup

**Done when:** a full season plays through with no serious bugs.

### Phase 9: Live deployment

- [ ] Create a separate production Supabase project and apply the migrations
- [ ] Connect the GitHub repository to Vercel
- [ ] Add the production Supabase keys to Vercel, and check no secret key reaches the browser
- [ ] Deploy to a preview address and test login, saving and one race
- [ ] Set the live site address in Supabase login settings
- [ ] Turn off new sign-ups, so the game stays private
- [ ] Deploy the main branch to production, and add a custom domain if wanted
- [ ] Play one race on the live site, then continue it on a second device

**Done when:** the live game works on two devices, and merging to main updates the site automatically.
