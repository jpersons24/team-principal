The {{= cal.length}} races and the numbers that set each track apart. Dates, lengths and lap counts are real. Everything else is an estimate made for this game. Every season uses the same calendar. The Bahrain Grand Prix is run at Sepang in Malaysia, which is why it has so much rain.

{{table:tracks}}

## What the columns do
- **Base lap**: a perfect car and driver on fresh softs, on a dry track with no fuel. Longer laps also make every weakness cost more.
- **Pit loss**: the time spent in the pit lane, before the stop itself. See [[Pit Stops and Repairs]].
- **Aero weight**: how much of the car’s speed comes from aero. The rest comes from the engine. See [[Lap Time]].
- **Overtaking**: the base chance to pass. See [[Overtaking and Team Orders]].
- **Tire wear**: how fast tires go, where 1 is average. See [[Tires and Wear]].
- **Rain**: the chance of a spell of rain. See [[Weather and Forecasts]].
- **Safety car factor**: how close the walls are. It raises the share of mistakes that end in a crash, and the chance that other trouble brings out the safety car. It is not itself the chance of a safety car. See [[Incidents and Safety Cars]].

## Which tracks suit which car
- **Aero counts most**: {{= cal.toSorted((a,b)=>b.aeroWeight-a.aeroWeight).slice(0,4).map(t=>`${t.grandPrix} (${t.aeroWeight})`).join(", ")}}
- **The engine counts most**: {{= cal.toSorted((a,b)=>a.aeroWeight-b.aeroWeight).slice(0,4).map(t=>`${t.grandPrix} (${t.aeroWeight})`).join(", ")}}
- **Hardest to pass**: {{= cal.toSorted((a,b)=>a.overtaking-b.overtaking).slice(0,4).map(t=>`${t.grandPrix} (${t.overtaking})`).join(", ")}}
- **Most rain**: {{= cal.toSorted((a,b)=>b.rainChance-a.rainChance).slice(0,4).map(t=>`${t.grandPrix} (${P(t.rainChance)})`).join(", ")}}

The average aero weight is {{= F(cal.reduce((s,t)=>s+t.aeroWeight,0)/cal.length)}}, so over a season a point of aero is worth a little more than a point of engine.

## In the code
- {{src/data/tracks.ts#ROWS}}
- {{src/data/circuits.ts}} has the outlines for the map, which change nothing in a race.
