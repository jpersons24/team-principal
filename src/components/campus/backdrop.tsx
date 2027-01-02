import styles from "./backdrop.module.css";

/** The light over the valley. It changes from one race to the next. */
export type Sky = "dusk" | "night" | "dawn" | "snow";

const SKIES: Sky[] = ["dusk", "night", "dawn"];

export const skyAfter = (races: number): Sky => SKIES[races % SKIES.length];

const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: (i * 397) % 1600,
  y: ((i * 211) % 300) + 8,
  r: i % 7 === 0 ? 1.7 : 0.9,
}));

/** The valley the campus stands in, behind everything else. */
export function Backdrop({ sky }: { sky: Sky }) {
  return (
    <div className={styles.backdrop} data-sky={sky} aria-hidden>
      <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMin slice">
        <defs>
          <linearGradient id="valley-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.high} />
            <stop offset=".32" className={styles.middle} />
            <stop offset=".68" className={styles.low} />
          </linearGradient>
          <linearGradient id="valley-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className={styles.near} />
            <stop offset=".85" stopColor="#090b0f" />
          </linearGradient>
        </defs>
        <rect width="1600" height="470" fill="url(#valley-sky)" />
        <g className={styles.stars}>
          {STARS.map(({ x, y, r }) => (
            <circle key={x} cx={x} cy={y} r={r} />
          ))}
        </g>
        <path
          className={styles.far}
          d="M0 350C120 300 180 320 280 270S470 320 560 290S760 190 880 250S1060 310 1160 260S1360 220 1440 280S1560 300 1600 270V520H0z"
        />
        <path
          className={styles.mid}
          d="M0 400C140 350 260 400 380 360S640 330 760 372S1000 400 1120 350S1420 330 1600 380V560H0z"
        />
        {/* Floodlights of the circuit across the valley. */}
        {[150, 210, 1290, 1350, 1410].map((x, i) => (
          <g key={x}>
            <path
              d={`M${x} 412V${356 - (i % 2) * 8}`}
              stroke="#0c1016"
              strokeWidth="2.500"
            />
            <rect
              x={x - 9}
              y={348 - (i % 2) * 8}
              width="18"
              height="8"
              className={styles.lamp}
            />
          </g>
        ))}
        <path
          d="M0 430C260 380 420 440 700 410S1240 440 1600 405V900H0z"
          fill="url(#valley-floor)"
        />
      </svg>
      {sky === "snow" && (
        <>
          <span className={styles.snow} />
          <span className={`${styles.snow} ${styles.snowNear}`} />
        </>
      )}
    </div>
  );
}
