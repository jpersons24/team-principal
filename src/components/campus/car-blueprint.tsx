import type { CarPart, SaveGame } from "@/sim/types";
import styles from "./panels.module.css";

type State = "building" | "better" | "failed" | undefined;

/** Where each part is on the car, seen from above with the nose to the right. */
const AREAS: Record<CarPart, string> = {
  "front-wing":
    "M548 32H574V94L584 100V120L574 126V188H548V124L530 118V102L548 96z",
  "rear-wing": "M22 46H56V174H22z",
  sidepods:
    "M196 52C236 40 300 44 344 66L352 82H214zM214 138H352L344 154C300 176 236 180 196 168z",
  floor:
    "M120 66L190 46V54L208 84H214L210 138H208L190 166V174L120 154zM352 70L384 84V136L352 150L362 110z",
  engine: "M150 86H262L274 98V122L262 134H150z",
  cooling: "M226 60L300 56L322 72H240zM240 148H322L300 164L226 160z",
  gearbox: "M62 92H144V128H62z",
};

const LABELS: Record<CarPart, [text: string, x: number, y: number]> = {
  "rear-wing": ["Rear wing", 39, 14],
  gearbox: ["Gearbox", 103, 226],
  engine: ["Engine", 196, 226],
  sidepods: ["Sidepods", 290, 226],
  cooling: ["Cooling", 262, 14],
  floor: ["Floor", 140, 14],
  "front-wing": ["Front wing", 556, 14],
};

const stateOf = (save: SaveGame, part: CarPart): State => {
  if (save.partBuilds.some((build) => build.part === part)) return "building";
  const { made, failures } = save.parts[part];
  return failures > 0 ? "failed" : made > 0 ? "better" : undefined;
};

/**
 * The car from above, with the parts under way and those made better lit up.
 * The list under it says the same in words.
 */
export function CarBlueprint({ save }: { save: SaveGame }) {
  const parts = Object.keys(AREAS) as CarPart[];
  return (
    <svg viewBox="0 0 606 236" className={styles.blueprint} aria-hidden>
      <g className={styles.blueprintBody}>
        <path d="M56 104H64V116H56zM144 88L196 78H330L392 92L532 103V117L392 128L330 142H196L144 132z" />
        {[
          [88, 22, 78, 40],
          [88, 174, 78, 40],
          [430, 26, 66, 36],
          [430, 174, 66, 36],
        ].map(([x, y, width, height]) => (
          <rect key={`${x}-${y}`} {...{ x, y, width, height }} rx="7" />
        ))}
        <path d="M126 62V92M126 174V128M462 62V98M462 174V122" />
      </g>
      {parts.map((part) => (
        <path
          key={part}
          d={AREAS[part]}
          className={styles.area}
          data-state={stateOf(save, part)}
        />
      ))}
      <path
        d="M292 98H352C362 104 362 116 352 122H292C284 116 284 104 292 98z"
        className={styles.cockpit}
      />
      {parts.map((part) => {
        const [text, x, y] = LABELS[part];
        return (
          <text key={part} x={x} y={y} data-state={stateOf(save, part)}>
            {text}
          </text>
        );
      })}
    </svg>
  );
}

/** A ring filled up to a chance. The text next to it gives the number. */
export function ChanceRing({ chance }: { chance: number }) {
  return (
    <svg viewBox="0 0 40 40" className={styles.ring} aria-hidden>
      <circle cx="20" cy="20" r="16" />
      <circle
        cx="20"
        cy="20"
        r="16"
        pathLength="100"
        strokeDasharray={`${chance * 100} 100`}
        transform="rotate(-90 20 20)"
        data-grade={chance >= 0.85 ? "high" : chance < 0.65 ? "low" : undefined}
      />
    </svg>
  );
}
