import type { CSSProperties, ReactNode } from "react";
import { BUILDINGS, type BuildingId } from "./buildings";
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
  type BoxColors,
  type BoxShape,
  type Point,
} from "./iso";

const WIDTH = 18;
const DEPTH = 13;

// Gradients are defined once in <Defs>.
const SHELL: BoxColors = {
  top: "#3b4655",
  left: "url(#shell-left)",
  right: "url(#shell-right)",
};
const GLASS: BoxColors = {
  top: "#31485a",
  left: "url(#glass-left)",
  right: "url(#glass-right)",
};
const EDGE: BoxColors = { top: "#8fa5b8", left: "#e4f2ff", right: "#7f97ab" };
const CARBON: BoxColors = { top: "#20262f", left: "#171c23", right: "#0e1217" };
const TIRE: BoxColors = { top: "#46515f", left: "#2a313b", right: "#171c23" };
const ORANGE: BoxColors = { top: "#ff8152", left: "#ff5a1f", right: "#b93a0d" };

function Defs() {
  const gradients: [id: string, from: string, to: string][] = [
    ["shell-left", "#36404e", "#1b212a"],
    ["shell-right", "#212832", "#0f1318"],
    ["glass-left", "#5f8aa8", "#1d3140"],
    ["glass-right", "#2f4a5d", "#101b24"],
    ["dome", "#6f9dbd", "#14212c"],
    ["roof", "#4c5a6b", "#262e39"],
  ];
  return (
    <defs>
      {gradients.map(([id, from, to]) => (
        <linearGradient key={id} id={id} x1="0" y1="0" x2="0.25" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
      ))}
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

const TRACK = { x: 0.95, y: 0.95, width: 16.1, height: 11.1, rx: 2.6 };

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
        <rect {...slab} fill="#171c24" />
        <rect {...slab} fill="url(#grid)" />
        <ellipse cx="4.4" cy="4.2" rx="5" ry="5" fill="url(#floor-light)" />
        <ellipse cx="11.7" cy="4.6" rx="5" ry="3.6" fill="url(#floor-light)" />
        <ellipse cx="9" cy="9" rx="4" ry="3.4" fill="url(#floor-light)" />

        {/* The test track that runs around the campus. */}
        <rect {...TRACK} className={styles.trackEdge} />
        <rect {...TRACK} className={styles.track} />
        <rect {...TRACK} className={styles.trackLine} />
        <rect
          {...TRACK}
          pathLength="100"
          className={`${styles.trail} ${styles.white}`}
        />
        <rect {...TRACK} pathLength="100" className={styles.trail} />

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

function Pine({ at: [x, y], size = 1 }: { at: Point; size?: number }) {
  const [cx, cy] = project([x, y]);
  const half = 7 * size;
  const height = 26 * size;
  return (
    <g>
      <path
        d={`M${cx} ${cy - height}L${cx - half} ${cy - 3}L${cx} ${cy + 1}z`}
        fill="#2c5a55"
      />
      <path
        d={`M${cx} ${cy - height}L${cx + half} ${cy - 3}L${cx} ${cy + 1}z`}
        fill="#16302f"
      />
    </g>
  );
}

/** A race car seen from above, built up in thin layers. It points along x. */
function RaceCar({ x, y }: { x: number; y: number }) {
  const body =
    "M2.55 .44L1.75 .36L1.4 .17L.75 .2L.3 .4L.05 .43V.57L.3 .6L.75 .8L1.4 .83L1.75 .64L2.55 .56z";
  const layer = (z: number, fill: string, d: string) => {
    const [dx, dy] = project([x, y, z]);
    return (
      <g key={z} transform={`translate(${dx} ${dy})`}>
        <path transform={GROUND} d={d} fill={fill} />
      </g>
    );
  };
  const wheel = (dx: number, dy: number, w: number) => (
    <Box x={x + dx} y={y + dy} w={w} d={0.2} h={0.3} colors={TIRE} />
  );
  return (
    <g>
      {layer(0.05, "#262d37", "M1.8 .15H.35V.85H1.8z")}
      {wheel(0.2, -0.04, 0.42)}
      {wheel(1.9, -0.02, 0.36)}
      {[0.1, 0.14, 0.18, 0.22].map((z) => layer(z, "#b93a0d", body))}
      {layer(0.26, "#ff5a1f", body)}
      {layer(0.27, "#ff9a70", "M1.75 .4L2.55 .47V.5H1.75z")}
      {layer(0.28, "#0a0c10", "M1.6 .5L1.35 .38H1.1V.62H1.35z")}
      <Box
        x={x + 0.35}
        y={y + 0.44}
        w={0.7}
        d={0.12}
        h={0.18}
        z={0.26}
        colors={ORANGE}
      />
      <Box x={x + 2.45} y={y} w={0.2} d={1} h={0.05} z={0.06} colors={ORANGE} />
      {wheel(0.2, 0.84, 0.42)}
      {wheel(1.9, 0.82, 0.36)}
      <Box x={x - 0.05} y={y + 0.12} w={0.05} d={0.05} h={0.5} colors={TIRE} />
      <Box x={x - 0.05} y={y + 0.83} w={0.05} d={0.05} h={0.5} colors={TIRE} />
      <Box
        x={x - 0.1}
        y={y + 0.1}
        w={0.24}
        d={0.8}
        h={0.06}
        z={0.5}
        colors={ORANGE}
      />
    </g>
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

/** A wedge-shaped hall with the wind tunnel's fan in its side. */
function Development() {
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

/** The simulator dome. */
function Drivers() {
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
    </g>
  );
}

function Practice() {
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
      <RaceCar x={12.45} y={9.35} />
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
  Art: () => ReactNode;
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

function BuildingLink({
  id,
  status,
  works,
}: {
  id: BuildingId;
  status?: "todo" | "done";
  /** An upgrade is under way. */
  works: boolean;
}) {
  const { Art, label, roof, plot } = SITES[id];
  const [x, y] = project(roof);
  const { name } = BUILDINGS.find((b) => b.id === id)!;
  const suffix = { todo: ", task waiting", done: ", task done" };
  return (
    <a
      href={`#${id}`}
      className={styles.site}
      data-status={status}
      aria-label={
        name +
        (status ? suffix[status] : "") +
        (works ? ", upgrade under way" : "")
      }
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
      <Art />
      {works && <Works plot={plot} />}
      <g className={styles.callout}>
        <line x1={x} y1={y} x2={x} y2={y - 26} />
        <circle cx={x} cy={y - 26} r={status === "todo" ? 5 : 2.5} />
        <text x={x} y={y - 38}>
          {label}
        </text>
      </g>
    </a>
  );
}

const VIEW = { x: -362, y: -152, width: 854, height: 652 };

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
}: {
  status?: Partial<Record<BuildingId, "todo" | "done">>;
  /** Where an upgrade is under way. */
  building?: BuildingId[];
  /** The building to zoom in on, or null for the whole campus. */
  focus?: BuildingId | null;
  labels?: boolean;
}) {
  const site = (id: BuildingId) => (
    <BuildingLink id={id} status={status[id]} works={building.includes(id)} />
  );
  return (
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
      className={styles.map}
      data-unlabeled={focus !== null || !labels || undefined}
      role="group"
      aria-label="Campus map"
    >
      <Defs />
      <g className={styles.camera} style={cameraFor(focus)}>
        <Ground />
        {/* Drawn from the back of the campus to the front. */}
        <Pine at={[7.2, 2.2]} size={0.9} />
        <Pine at={[7.9, 2.9]} size={1.1} />
        {site("hq")}
        {site("development")}
        <Pine at={[7, 4.6]} />
        <Pine at={[2.2, 6.1]} size={0.8} />
        <Pine at={[15.9, 6]} size={0.9} />
        <Pine at={[7.2, 7.4]} size={0.8} />
        {site("staff")}
        {site("drivers")}
        {site("practice")}
        <Pine at={[7.3, 10.7]} />
        <Pine at={[11.4, 10.9]} size={0.9} />
        <Pine at={[2.6, 11.2]} size={0.8} />
      </g>
    </svg>
  );
}
