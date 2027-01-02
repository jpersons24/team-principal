import type { CSSProperties, ReactNode } from "react";
import { HIGHEST_LEVEL } from "@/data/facilities";
import { buildingById, type BuildingId } from "./buildings";
import styles from "./campus-map.module.css";
import {
  Box,
  Flat,
  GROUND,
  onLeftWall,
  project,
  Shape,
  Strip,
  toPoints,
  type BoxShape,
  type Point,
} from "./iso";
import {
  CARBON,
  EDGE,
  GLASS,
  Gradients,
  ORANGE,
  Person,
  Pine,
  RaceCar,
  SHELL,
  STEEL,
} from "./props";

const WIDTH = 18;
const DEPTH = 13;

function Defs() {
  return (
    <defs>
      <Gradients />
      <radialGradient id="floor-light">
        <stop offset="0" stopColor="#5f8aa8" stopOpacity="0.38" />
        <stop offset="1" stopColor="#5f8aa8" stopOpacity="0" />
      </radialGradient>
      <pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
        <path d="M1 0H0V1" fill="none" stroke="#2a3340" strokeWidth="0.025" />
      </pattern>
    </defs>
  );
}

/** The same rounded loop as TRACK, as a path for the cars to follow. */
const LOOP =
  "M3.55 .95H14.45A2.600 2.600 0 0 1 17.050 3.550V9.450A2.600 2.600 0 0 1 14.450 12.050H3.550A2.600 2.600 0 0 1 .95 9.450V3.550A2.600 2.600 0 0 1 3.550 .95z";

const TRACK = { x: 0.95, y: 0.95, width: 16.1, height: 11.1, rx: 2.6 };

/** Cars out testing on the track, drawn flat in two layers. */
function TestCars() {
  const cars = [
    { color: "#ff5a1f", dark: "#b93a0d", slow: false },
    { color: "#f2f5f8", dark: "#8fa5b8", slow: true },
  ];
  return cars.map(({ color, dark, slow }) =>
    [0.1, 0.22].map((z) => (
      <g
        key={`${color}-${z}`}
        transform={`translate(0 ${project([0, 0, z])[1]})`}
      >
        <g transform={GROUND}>
          <g
            className={`${styles.testCar} ${slow ? styles.slow : ""}`}
            style={{ offsetPath: `path("${LOOP}")` }}
          >
            <g transform="scale(1.5)">
              {z < 0.2 ? (
                <path
                  d="M-.42 -.17H-.2V-.1H.2V-.17H.38V.17H.2V.1H-.2V.17H-.42z"
                  fill="#0a0c10"
                />
              ) : (
                <>
                  <path
                    d="M-.44 -.13H-.36V-.06L.1 -.08L.42 -.03V-.14H.48V.14H.42V.03L.1 .08L-.36 .06V.13H-.44z"
                    fill={color}
                  />
                  <path d="M-.36 0H.42V.03L.1 .08L-.36 .06z" fill={dark} />
                </>
              )}
            </g>
          </g>
        </g>
      </g>
    )),
  );
}

/** Someone on their way from one building to the next, and back. */
function Walker({
  from,
  to,
  color,
  seconds,
  delay = 0,
}: {
  from: Point;
  to: Point;
  color: string;
  seconds: number;
  delay?: number;
}) {
  const [x1, y1] = project(from);
  const [x2, y2] = project(to);
  return (
    <g
      className={styles.walker}
      style={
        {
          "--dx": `${x2 - x1}px`,
          "--dy": `${y2 - y1}px`,
          animationDuration: `${seconds}s`,
          animationDelay: `${-delay}s`,
        } as CSSProperties
      }
    >
      <Person at={from} color={color} size={0.42} />
    </g>
  );
}

/** The team's name in lit letters along the front of the campus. */
function Sign({ name }: { name: string }) {
  const text = name.trim().toUpperCase();
  if (!text) return null;
  const size = Math.min(1.15, 13 / (text.length * 0.86));
  const layer = (back: number, className: string) => {
    const [x, y] = project([9, 12.62 - back, 0]);
    return (
      <text
        key={back}
        className={className}
        transform={`matrix(26 15 0 28 ${x} ${y})`}
        fontSize={size}
        textAnchor="middle"
      >
        {text}
      </text>
    );
  };
  return (
    <g aria-hidden>
      {[0.16, 0.12, 0.08, 0.04].map((back) => layer(back, styles.signSide))}
      {layer(0, styles.signFront)}
    </g>
  );
}

function Ground() {
  const slab = { width: WIDTH, height: DEPTH, rx: 1.6 };
  const [, thickness] = project([0, 0, -0.55]);
  return (
    <>
      {/* The slab's edge: the same outline, stacked from the bottom up. */}
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i} transform={`translate(0 ${thickness * (1 - i / 9)})`}>
          <rect
            {...slab}
            transform={GROUND}
            fill={i === 0 ? "#ff5a1f" : "#0d1116"}
          />
        </g>
      ))}
      <g transform={GROUND}>
        <rect {...slab} className={styles.slab} />
        <rect {...slab} fill="url(#grid)" />
        <ellipse cx="4.4" cy="4.2" rx="5" ry="5" fill="url(#floor-light)" />
        <ellipse cx="11.7" cy="4.6" rx="5" ry="3.6" fill="url(#floor-light)" />
        <ellipse cx="9" cy="9" rx="4" ry="3.4" fill="url(#floor-light)" />

        {/* The test track that runs around the campus. */}
        <rect {...TRACK} className={styles.trackEdge} />
        <rect {...TRACK} className={styles.track} />
        <rect {...TRACK} className={styles.trackLine} />
        {/* Lit paths between the buildings. */}
        <path
          className={styles.path}
          d="M2 6.6H16M7.6 2V11M4.4 6.6V7.8M4.2 5.4V6.6M11.6 5.4V6.6M9.4 6.6V7.4M13.9 6.6V7.6"
        />
        <path pathLength="100" className={styles.pulse} d="M2 6.6H16" />
        <path
          pathLength="100"
          className={`${styles.pulse} ${styles.slow}`}
          d="M7.6 2V11"
        />

        {/* The marked-out pit box. */}
        <rect x="12" y="8.9" width="3.8" height="1.9" fill="#0c0f14" />
        <rect
          x="12.15"
          y="9.05"
          width="3.5"
          height="1.6"
          className={styles.pitBox}
        />
      </g>
    </>
  );
}

/** A tower of glass floors, each turned a little from the one below. */
function Hq() {
  const podium: BoxShape = { x: 2.3, y: 2.3, w: 3.8, d: 3.1, h: 0.55 };
  const floors = 10;
  return (
    <>
      <Box {...podium} colors={SHELL} />
      <Strip
        box={podium}
        wall="left"
        from={0.3}
        to={3.5}
        bottom={0.14}
        top={0.36}
        className={styles.lit}
      />
      <Strip
        box={podium}
        wall="right"
        from={0.3}
        to={2.8}
        bottom={0.14}
        top={0.36}
        className={styles.dim}
      />
      {Array.from({ length: floors }, (_, i) => {
        const sway = Math.sin(i * 0.62) * 0.3;
        const size = 2.5 - i * 0.055;
        const floor: BoxShape = {
          x: 2.9 + sway,
          y: 2.6 - sway * 0.6,
          w: size,
          d: size * 0.92,
          h: 0.4,
          z: 0.55 + i * 0.5,
        };
        const light = i % 3 === 1 ? styles.flicker : styles.lit;
        return (
          <g key={i}>
            <Box {...floor} colors={GLASS} />
            {i % 4 !== 3 && (
              <Strip
                box={floor}
                wall="left"
                from={0.25 + (i % 3) * 0.3}
                to={size - 0.2 - (i % 2) * 0.5}
                bottom={0.1}
                top={0.3}
                className={light}
              />
            )}
            {i % 3 !== 0 && (
              <Strip
                box={floor}
                wall="right"
                from={0.3}
                to={size * 0.6}
                bottom={0.1}
                top={0.3}
                className={styles.dim}
              />
            )}
            <Box
              {...floor}
              x={floor.x - 0.06}
              y={floor.y - 0.06}
              w={size + 0.12}
              d={size * 0.92 + 0.12}
              h={0.09}
              z={floor.z! + 0.4}
              colors={EDGE}
            />
          </g>
        );
      })}
      <Mast at={[4, 3.6, 5.6]} height={1.1} />
    </>
  );
}

function Mast({ at: [x, y, z = 0], height }: { at: Point; height: number }) {
  const [x1, y1] = project([x, y, z]);
  const [x2, y2] = project([x, y, z + height]);
  return (
    <>
      <line {...{ x1, y1, x2, y2 }} stroke="#8fa5b8" strokeWidth={1.5} />
      <circle cx={x2} cy={y2} r={2.6} className={styles.beacon} />
    </>
  );
}

/** Cooling units on a roof, one more for each level. */
function RoofUnits({ at: [x, y, z = 0], count }: { at: Point; count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <Box
      key={i}
      x={x + i * 0.62}
      y={y}
      z={z}
      w={0.45}
      d={0.5}
      h={0.4}
      colors={STEEL}
    />
  ));
}

/** A wedge-shaped hall with the wind tunnel's fan in its side. */
function Development({ level }: { level: number }) {
  const [x1, x2, y1, y2] = [8.7, 15.4, 2.4, 5.4];
  const [low, high] = [0.85, 2.2];
  const roofAt = (x: number) => low + ((x - x1) / (x2 - x1)) * (high - low);
  const box: BoxShape = { x: x1, y: y1, w: x2 - x1, d: y2 - y1, h: low };
  return (
    <>
      <Shape
        fill="url(#shell-left)"
        points={[
          [x1, y2, 0],
          [x2, y2, 0],
          [x2, y2, high],
          [x1, y2, low],
        ]}
      />
      <Shape
        fill="url(#shell-right)"
        points={[
          [x2, y1, 0],
          [x2, y2, 0],
          [x2, y2, high],
          [x2, y1, high],
        ]}
      />
      <Shape
        fill="url(#roof)"
        points={[
          [x1, y1, low],
          [x2, y1, high],
          [x2, y2, high],
          [x1, y2, low],
        ]}
      />
      {[9.9, 11, 12.1, 13.2, 14.3].map((x) => (
        <Shape
          key={x}
          fill="#0f1318"
          points={[
            [x, y1 + 0.4, roofAt(x)],
            [x + 0.45, y1 + 0.4, roofAt(x + 0.45)],
            [x + 0.45, y2 - 0.4, roofAt(x + 0.45)],
            [x, y2 - 0.4, roofAt(x)],
          ]}
        />
      ))}
      <polyline
        className={styles.edge}
        points={toPoints([
          [x1, y2, low],
          [x2, y2, high],
          [x2, y1, high],
        ])}
      />
      <Strip
        box={box}
        wall="left"
        from={0.4}
        to={3.9}
        bottom={0.28}
        top={0.6}
        className={styles.lit}
      />
      <Strip
        box={{ ...box, h: high }}
        wall="right"
        from={0.4}
        to={2.6}
        bottom={1.5}
        top={1.75}
        className={styles.dim}
      />
      <g transform={onLeftWall([14.1, y2, 0.98])}>
        <circle r="0.8" fill="#07090c" />
        <circle r="0.76" className={styles.fanRing} />
        <g className={styles.fan}>
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              d="M0 0.12 L0.16 0.68 L-0.1 0.7 z"
              fill="#8fb4cf"
              transform={`rotate(${(i * 360) / 7})`}
            />
          ))}
        </g>
        <circle r="0.13" fill="#e4f2ff" />
      </g>
      {/* Each level adds a tank at the back, and the last one a crane bay. */}
      {Array.from({ length: level }, (_, i) => (
        <Box
          key={i}
          x={8.75 + i * 0.75}
          y={2.5}
          z={roofAt(8.75 + i * 0.75)}
          w={0.5}
          d={0.5}
          h={0.9}
          colors={i % 2 === 0 ? ORANGE : EDGE}
        />
      ))}
    </>
  );
}

/** Three slabs, stacked off-center. */
function Staff() {
  const slabs: BoxShape[] = [
    { x: 2.4, y: 8, w: 3.6, d: 2.6, h: 0.85 },
    { x: 3, y: 7.8, w: 3.7, d: 2.1, h: 0.75, z: 0.95 },
    { x: 2.6, y: 8, w: 2.5, d: 2.2, h: 0.65, z: 1.8 },
  ];
  return slabs.map((slab, i) => (
    <g key={i}>
      <Box {...slab} colors={SHELL} />
      <Strip
        box={slab}
        wall="left"
        from={0.25}
        to={slab.w - 0.25}
        bottom={0.22}
        top={slab.h - 0.2}
        className={i === 1 ? styles.flicker : styles.lit}
      />
      <Strip
        box={slab}
        wall="right"
        from={0.25}
        to={slab.d - 0.25}
        bottom={0.22}
        top={slab.h - 0.2}
        className={styles.dim}
      />
      <polyline
        className={styles.edge}
        points={toPoints([
          [slab.x, slab.y + slab.d, (slab.z ?? 0) + slab.h],
          [slab.x + slab.w, slab.y + slab.d, (slab.z ?? 0) + slab.h],
          [slab.x + slab.w, slab.y, (slab.z ?? 0) + slab.h],
        ])}
      />
    </g>
  ));
}

/** The simulator dome, with a smaller one for each level. */
function Drivers({ level }: { level: number }) {
  const [cx, cy] = project([9.4, 9.2]);
  const base = 1.72 * Math.SQRT2;
  const [baseX, baseY] = [base * 26, base * 15];
  const [rx, ry, height] = [56, 32, 52];
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <path
        d={`M${-baseX} -9V0A${baseX} ${baseY} 0 0 0 ${baseX} 0V-9z`}
        fill="url(#shell-left)"
      />
      <ellipse cy={-9} rx={baseX} ry={baseY} fill="#3b4655" />
      <path
        className={styles.edge}
        d={`M${-baseX} -9A${baseX} ${baseY} 0 0 0 ${baseX} -9`}
      />
      <g transform="translate(0 -9)">
        <path
          d={`M${-rx} 0A${rx} ${ry} 0 0 0 ${rx} 0A${rx} ${height} 0 0 0 ${-rx} 0z`}
          fill="url(#dome)"
        />
        {[0.32, 0.62, 0.86].map((up) => {
          const around = Math.sqrt(1 - up ** 2);
          return (
            <path
              key={up}
              className={styles.rib}
              d={`M${-rx * around} ${-height * up}A${rx * around} ${ry * around} 0 0 0 ${rx * around} ${-height * up}`}
            />
          );
        })}
        {[-62, -36, -12, 12, 36, 62].map((degrees) => {
          const angle = (degrees * Math.PI) / 180;
          const x = rx * Math.sin(angle);
          const y = ry * Math.cos(angle);
          return (
            <path
              key={degrees}
              className={styles.rib}
              d={`M${x.toFixed(1)} ${y.toFixed(1)}Q${x.toFixed(1)} ${(y - height * 0.95).toFixed(1)} 0 ${-height}`}
            />
          );
        })}
        <path
          className={styles.flicker}
          d={`M${-rx * 0.8} ${ry * 0.6 - 2}A${rx} ${ry} 0 0 0 ${rx * 0.8} ${ry * 0.6 - 2}V${ry * 0.6 - 10}A${rx} ${ry} 0 0 1 ${-rx * 0.8} ${ry * 0.6 - 10}z`}
        />
      </g>
      {[
        [-66, 20],
        [-34, 38],
        [34, 38],
        [66, 20],
      ]
        .slice(0, level)
        .map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <ellipse rx="17" ry="9.500" fill="#212934" />
            <path
              d="M-14 0A14 8 0 0 0 14 0A14 17 0 0 0 -14 0z"
              fill="url(#dome)"
            />
            <path
              d="M-13 1A14 8 0 0 0 13 1V-2A14 8 0 0 1 -13 -2z"
              className={styles.lit}
            />
          </g>
        ))}
    </g>
  );
}

function Practice({ level }: { level: number }) {
  const garage: BoxShape = { x: 12, y: 7.6, w: 3.8, d: 0.9, h: 1 };
  return (
    <>
      <Box {...garage} colors={SHELL} />
      {[0.2, 1.4, 2.6].map((from) => (
        <Strip
          key={from}
          box={garage}
          wall="left"
          from={from}
          to={from + 1}
          bottom={0}
          top={0.7}
          className={styles.lit}
        />
      ))}
      <RoofUnits at={[12.3, 7.8, 1]} count={level} />
      <RaceCar x={12.45} y={9.35} />
      {[
        [12.5, 9.15],
        [14.6, 9.15],
        [12.5, 10.75],
        [14.6, 10.75],
      ].map(([x, y], i) => (
        <Person key={i} at={[x, y]} size={0.42} helmet delay={i * 0.8} />
      ))}
      <Box x={15.45} y={9} w={0.1} d={0.1} h={1.5} colors={EDGE} />
      <Box x={15.45} y={10.65} w={0.1} d={0.1} h={1.5} colors={EDGE} />
      <Box x={15.41} y={9} w={0.18} d={1.75} h={0.2} z={1.5} colors={CARBON} />
      {/* Start lights: they come on one by one, then go out together. */}
      {[0, 1, 2, 3, 4].map((i) => {
        const [x, y] = project([15.59, 9.25 + i * 0.32, 1.6]);
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={2.7}
            className={styles.startLight}
            style={{ animationDelay: `${i * 0.7 - 9}s` }}
          />
        );
      })}
    </>
  );
}

/** A crane and scaffolding, for as long as an upgrade is being built. */
function Works({ plot: { x, y, w, d } }: { plot: Site["plot"] }) {
  const front = y + d - 0.15;
  const [left, right] = [x + 0.3, x + Math.min(3, w * 0.55)];
  const poles = Array.from(
    { length: 5 },
    (_, i) => left + ((right - left) * i) / 4,
  );
  const line = (from: Point, to: Point) => {
    const [x1, y1] = project(from);
    const [x2, y2] = project(to);
    return { x1, y1, x2, y2 };
  };
  const [cx, cy, top] = [x + w - 0.35, y + d - 0.35, 4.1];
  const [hookX, hookY] = project([cx - 2.1, cy, 2.7]);
  return (
    <g className={styles.works}>
      {poles.map((at) => (
        <line key={at} {...line([at, front, 0], [at, front, 1.5])} />
      ))}
      {[0.5, 1, 1.5].map((z) => (
        <line key={z} {...line([left, front, z], [right, front, z])} />
      ))}
      <g className={styles.crane}>
        <line {...line([cx, cy, 0], [cx, cy, top + 0.5])} />
        <line {...line([cx + 0.9, cy, top], [cx - 2.9, cy, top])} />
        <line {...line([cx, cy, top + 0.5], [cx - 2.4, cy, top])} />
        <line {...line([cx, cy, top + 0.5], [cx + 0.8, cy, top])} />
      </g>
      <line {...line([cx - 2.1, cy, top], [cx - 2.1, cy, 2.7])} />
      <rect x={hookX - 7} y={hookY} width={14} height={8} fill="#ff5a1f" />
      <circle
        cx={project([cx, cy, top + 0.5])[0]}
        cy={project([cx, cy, top + 0.5])[1]}
        r={2.6}
        className={styles.beacon}
      />
    </g>
  );
}

interface Site {
  Art: (props: { level: number }) => ReactNode;
  label: string;
  /** Where the label's line meets the building. */
  roof: Point;
  /** The plot, lit up when the building is pointed at. */
  plot: { x: number; y: number; w: number; d: number };
}

const SITES: Record<BuildingId, Site> = {
  hq: {
    Art: Hq,
    label: "HQ",
    roof: [4, 3.6, 6.7],
    plot: { x: 2, y: 2, w: 4.4, d: 3.7 },
  },
  development: {
    Art: Development,
    label: "Development",
    roof: [13.4, 3.4, 1.9],
    plot: { x: 8.4, y: 2.1, w: 7.3, d: 3.6 },
  },
  staff: {
    Art: Staff,
    label: "Staff",
    roof: [3.4, 8.8, 2.45],
    plot: { x: 2.1, y: 7.5, w: 4.9, d: 3.4 },
  },
  drivers: {
    Art: Drivers,
    label: "Drivers",
    roof: [9.4, 9.2, 2.15],
    plot: { x: 7.9, y: 7.4, w: 3.3, d: 3.6 },
  },
  practice: {
    Art: Practice,
    label: "Pit practice",
    roof: [12.7, 8, 1],
    plot: { x: 11.7, y: 7.3, w: 4.4, d: 3.8 },
  },
};

/** What a screen reader says for a building on the map. */
export function buildingLabel(
  id: BuildingId,
  status: "todo" | "done" | undefined,
  works: boolean,
): string {
  const suffix = { todo: ", task waiting", done: ", task done" };
  return (
    buildingById(id).name +
    (status ? suffix[status] : "") +
    (works ? ", upgrade under way" : "")
  );
}

function BuildingLink({
  id,
  status,
  works,
  level,
}: {
  id: BuildingId;
  status?: "todo" | "done";
  /** An upgrade is under way. */
  works: boolean;
  /** How far it has been built up. Left out for those that cannot be. */
  level?: number;
}) {
  const { Art, label, roof, plot } = SITES[id];
  const [x, y] = project(roof);
  return (
    <a
      href={`#${id}`}
      className={styles.site}
      data-status={status}
      aria-label={buildingLabel(id, status, works)}
    >
      <Flat {...plot} fill="transparent" />
      <rect
        transform={GROUND}
        x={plot.x}
        y={plot.y}
        width={plot.w}
        height={plot.d}
        rx={0.35}
        className={styles.plot}
      />
      <Art level={level ?? 0} />
      {works && <Works plot={plot} />}
      <g className={styles.callout}>
        <line x1={x} y1={y} x2={x} y2={y - 26} />
        <circle cx={x} cy={y - 26} r={status === "todo" ? 5 : 2.5} />
        <text x={x} y={y - 38}>
          {label}
        </text>
        {level !== undefined &&
          Array.from({ length: HIGHEST_LEVEL }, (_, i) => (
            <rect
              key={i}
              x={x - HIGHEST_LEVEL * 6 + i * 12 + 1}
              y={y - 66}
              width={10}
              height={4}
              className={i < level ? styles.levelOn : styles.levelOff}
            />
          ))}
      </g>
    </a>
  );
}

const VIEW = { x: -362, y: -160, width: 854, height: 672 };

/** Moves the view so a building fills the frame. */
function cameraFor(focus: BuildingId | null): CSSProperties {
  if (!focus) return { transform: "none" };
  const { plot } = SITES[focus];
  const lift = focus === "hq" ? 2.6 : 0.8;
  const [x, y] = project([plot.x + plot.w / 2, plot.y + plot.d / 2, lift]);
  const [cx, cy] = [VIEW.x + VIEW.width / 2, VIEW.y + VIEW.height / 2];
  const zoom = focus === "hq" ? 2.3 : 2.7;
  return {
    transform: `translate(${cx - x * zoom}px, ${cy - y * zoom}px) scale(${zoom})`,
  };
}

export function CampusMap({
  status = {},
  building = [],
  focus = null,
  labels = true,
  levels = {},
  teamName = "",
  winter = false,
}: {
  status?: Partial<Record<BuildingId, "todo" | "done">>;
  /** Where an upgrade is under way. */
  building?: BuildingId[];
  /** The building to zoom in on, or null for the whole campus. */
  focus?: BuildingId | null;
  labels?: boolean;
  /** How far each building has been built up. */
  levels?: Partial<Record<BuildingId, number>>;
  /** For the sign in front. */
  teamName?: string;
  /** Snow on the ground. */
  winter?: boolean;
}) {
  const site = (id: BuildingId) => (
    <BuildingLink
      id={id}
      status={status[id]}
      works={building.includes(id)}
      level={levels[id]}
    />
  );
  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
      className={styles.map}
      data-unlabeled={focus !== null || !labels || undefined}
      data-winter={winter || undefined}
      role="group"
      aria-label="Campus map"
    >
      <Defs />
      <g className={styles.camera} style={cameraFor(focus)}>
        <Ground />
        <TestCars />
        {/* Drawn from the back of the campus to the front. */}
        <Pine at={[7.2, 2.2]} size={0.9} snow={winter} />
        <Pine at={[7.9, 2.9]} size={1.1} snow={winter} />
        {site("hq")}
        {site("development")}
        <Pine at={[7, 4.6]} snow={winter} />
        <Pine at={[2.2, 6.1]} size={0.8} snow={winter} />
        <Pine at={[15.9, 6]} size={0.9} snow={winter} />
        <Pine at={[7.2, 7.4]} size={0.8} snow={winter} />
        <Walker from={[3, 6.6]} to={[13, 6.6]} color="#ff5a1f" seconds={38} />
        <Walker
          from={[12, 6.75]}
          to={[6, 6.75]}
          color="#d8ecff"
          seconds={27}
          delay={9}
        />
        {site("staff")}
        {site("drivers")}
        <Walker
          from={[7.6, 10.2]}
          to={[7.6, 7]}
          color="#ff5a1f"
          seconds={19}
          delay={4}
        />
        {site("practice")}
        <Pine at={[7.3, 10.7]} snow={winter} />
        <Pine at={[11.4, 10.9]} size={0.9} snow={winter} />
        <Pine at={[2.6, 11.2]} size={0.8} snow={winter} />
        <Sign name={teamName} />
      </g>
    </svg>
  );
}
