import { LIGHTS, type StartLights } from "@/game/start-lights";
import styles from "./race.module.css";

/** Five red lights above the track. The race starts when they go out. */
export function StartLightsPanel({ lights }: { lights: StartLights }) {
  if (lights === null) return null;
  const out = lights === "out";
  return (
    <div className={styles.startLights} data-out={out || undefined}>
      <div className={styles.gantry} aria-hidden>
        {Array.from({ length: LIGHTS }, (_, i) => (
          <span key={i} data-on={(!out && i < lights) || undefined}>
            <i />
            <i />
          </span>
        ))}
      </div>
      <p role="status">{out ? "Lights out!" : "Cars on the grid"}</p>
    </div>
  );
}
