import type { Forecast, SkyPhase } from "@/game/weather-outlook";
import type { Stint } from "@/sim/types";
import styles from "./race.module.css";
import { TIRE_LABELS } from "./tire";

interface Segment {
  /** Picks the color. */
  look: string;
  label: string;
  /** It may not happen. */
  maybe?: boolean;
  /** What it turns into on one of these laps, nobody knows which. */
  into?: string;
  endLap: number;
}

const TRACK_LABELS = { wet: "Soaked", intermediate: "Damp", slicks: "Dry" };

function Row({
  name,
  segments,
  laps,
}: {
  name: string;
  segments: Segment[];
  laps: number;
}) {
  return (
    <li>
      <span className={styles.rowName}>{name}</span>
      <span className={styles.rowBar}>
        {segments.map(({ look, label, maybe, into, endLap }, i) => {
          const from = segments[i - 1]?.endLap ?? 0;
          const range = `${label}, laps ${from + 1} to ${endLap}`;
          return (
            <span
              key={endLap}
              data-look={look}
              data-maybe={maybe || undefined}
              data-into={into}
              title={range}
              style={{
                left: `${(from / laps) * 100}%`,
                width: `${((endLap - from) / laps) * 100}%`,
              }}
            >
              {!into && <span aria-hidden>{label}</span>}
              <span className={styles.hidden}>{range}</span>
            </span>
          );
        })}
      </span>
    </li>
  );
}

const SKY_LOOKS = {
  "No rain": "clear",
  "Light rain": "drizzle",
  Rain: "rain",
  "Heavy rain": "storm",
};

const skySegment = ({ sky, chance, edge, endLap }: SkyPhase): Segment => {
  const rain = chance === null ? sky : `${sky} ${chance}%`;
  const look = SKY_LOOKS[sky];
  if (edge === "starts") {
    return { look: "clear", into: look, label: `${rain} may start`, endLap };
  }
  if (edge === "stops") {
    return { look, into: "clear", label: `${rain} may stop`, endLap };
  }
  return { look, label: rain, maybe: chance !== null, endLap };
};

/** The expected weather and each driver's tires, lined up lap by lap. */
export function RaceTimeline({
  forecast,
  laps,
  plans,
  now,
}: {
  forecast: Forecast;
  laps: number;
  plans: { id: string; name: string; stints: Stint[] }[];
  /** Laps done, during a race. */
  now?: number;
}) {
  // Every 10 laps, but not right next to the last one.
  const ticks = Array.from({ length: Math.ceil(laps / 10) }, (_, i) => i * 10)
    .slice(1)
    .filter((lap) => laps - lap >= 7);

  return (
    <div className={styles.timelineRows}>
      <span className={styles.lapName} aria-hidden>
        Lap
      </span>
      <div className={styles.lapLines} aria-hidden>
        {[...ticks, laps].map((lap) => (
          <span key={lap} style={{ left: `${(lap / laps) * 100}%` }}>
            <span>{lap}</span>
          </span>
        ))}
      </div>
      <ul>
        <Row name="Sky" segments={forecast.skies.map(skySegment)} laps={laps} />
        <Row
          name="Track"
          laps={laps}
          segments={forecast.track.map(({ tires, orTires, endLap }) => ({
            look: tires,
            into: orTires,
            label: orTires
              ? `${TRACK_LABELS[tires]} or ${TRACK_LABELS[orTires].toLowerCase()}`
              : TRACK_LABELS[tires],
            endLap,
          }))}
        />
        {plans.map(({ id, name, stints }) => (
          <Row
            key={id}
            name={name}
            laps={laps}
            segments={stints.map(({ compound, endLap }) => ({
              look: compound,
              label:
                compound === "intermediate" ? "Inter" : TIRE_LABELS[compound],
              endLap,
            }))}
          />
        ))}
      </ul>
      {now !== undefined && (
        <div className={styles.nowLine} aria-hidden>
          <span style={{ left: `${(now / laps) * 100}%` }} />
        </div>
      )}
    </div>
  );
}
