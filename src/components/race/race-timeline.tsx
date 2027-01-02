import type { Forecast, SkyPhase } from "@/game/weather-outlook";
import type { Stint } from "@/sim/types";
import styles from "./race.module.css";
import { TIRE_LABELS } from "./tire";

/** Laps over which the color changes where the forecast has no doubt. */
const SHORT_BLEND = 3;

interface Segment {
  /** Picks the color. */
  look: string;
  label: string;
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
        {segments.map(({ look, label, endLap }, i) => {
          const from = segments[i - 1]?.endLap ?? 0;
          const range = `${label}, laps ${from + 1} to ${endLap}`;
          return (
            <span
              key={endLap}
              data-look={look}
              title={range}
              style={{
                left: `${(from / laps) * 100}%`,
                width: `${((endLap - from) / laps) * 100}%`,
              }}
            >
              <span aria-hidden>{label}</span>
              <span className={styles.hidden}>{range}</span>
            </span>
          );
        })}
      </span>
    </li>
  );
}

/** One color for each part, fading into the next around the lap it changes. */
function blend(segments: Segment[], laps: number): string {
  const stops: string[] = [];
  const add = (look: string, lap: number) =>
    stops.push(`var(--${look}) ${((lap / laps) * 100).toFixed(2)}%`);
  segments.forEach(({ look, into, endLap }, i) => {
    const [before, after] = [segments[i - 1], segments[i + 1]];
    const from = before?.endLap ?? 0;
    if (into) {
      // The parts on both sides have set the colors already, if there are any.
      if (!before || before.into) add(look, from);
      if (!after || after.into) add(into, endLap);
      return;
    }
    const fade = Math.min(SHORT_BLEND / 2, (endLap - from) / 3);
    add(look, before && !before.into ? from + fade : from);
    add(look, after && !after.into ? endLap - fade : endLap);
  });
  return `linear-gradient(to right, ${stops.join(", ")})`;
}

/** Nothing to report, so the bar says nothing. */
const QUIET = ["clear", "slicks"];

/** The sky or the track: a single bar whose color follows the forecast. */
function WeatherRow({
  name,
  segments,
  laps,
}: {
  name: string;
  segments: Segment[];
  laps: number;
}) {
  /** Room for a word. The color has to do for anything shorter. */
  const isWide = (length: number) => length / laps >= 0.15;
  return (
    <li>
      <span className={styles.rowName}>{name}</span>
      <span
        className={styles.weatherBar}
        style={{ background: blend(segments, laps) }}
      >
        {segments.map(({ look, label, into, endLap }, i) => {
          const from = segments[i - 1]?.endLap ?? 0;
          const range = `${label}, laps ${from + 1} to ${endLap}`;
          return (
            <span
              key={endLap}
              title={range}
              style={{
                left: `${(from / laps) * 100}%`,
                width: `${((endLap - from) / laps) * 100}%`,
              }}
            >
              {!into && !QUIET.includes(look) && isWide(endLap - from) && (
                <span aria-hidden>{label}</span>
              )}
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
  return { look, label: rain, endLap };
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
        <WeatherRow
          name="Sky"
          laps={laps}
          segments={forecast.skies.map(skySegment)}
        />
        <WeatherRow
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
