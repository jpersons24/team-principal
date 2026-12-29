import type { CSSProperties, ReactNode } from "react";
import { BUILDINGS, type BuildingId } from "./buildings";
import styles from "./campus-map.module.css";
import {
  Box,
  Flat,
  project,
  Shape,
  Windows,
  type BoxColors,
  type BoxShape,
  type Point,
} from "./iso";

const WIDTH = 17;
const DEPTH = 12;
const CASE_HEIGHT = 7.2;

const CONCRETE: BoxColors = {
  top: "#e6e2d3",
  left: "#c9c4b1",
  right: "#a39f8e",
};
const DARK: BoxColors = { top: "#56635e", left: "#46524d", right: "#36403c" };
const BRICK: BoxColors = { top: "#d98a62", left: "#b96b47", right: "#935236" };
const GLASS: BoxColors = { top: "#cfe3dd", left: "#6f9c96", right: "#547b77" };
const YELLOW: BoxColors = { top: "#f7c95f", left: "#dba434", right: "#b58425" };
const WHITE: BoxColors = { top: "#fbfaf4", left: "#e4e2d8", right: "#bfbdb2" };

/** Some windows stay on, some switch, some are dark until night. */
const windowClass = (i: number) =>
  `${styles.window} ${[styles.night, styles.late, styles.night, styles.flicker, styles.late][(i * 7) % 5]}`;

function Tree({ at: [x, y], size = 1 }: { at: Point; size?: number }) {
  const [cx, cy] = project([x, y]);
  return (
    <g>
      <ellipse
        cx={cx + 5}
        cy={cy + 1}
        rx={12 * size}
        ry={5 * size}
        fill="#2f5a34"
      />
      <rect
        x={cx - 1.5}
        y={cy - 12 * size}
        width={3}
        height={12 * size}
        fill="#6b4a32"
      />
      <ellipse
        cx={cx}
        cy={cy - 20 * size}
        rx={11 * size}
        ry={13 * size}
        fill="#3f7d45"
      />
      <ellipse
        cx={cx - 3 * size}
        cy={cy - 24 * size}
        rx={6.5 * size}
        ry={7 * size}
        fill="#5b9c57"
      />
    </g>
  );
}

/** Moves its contents back and forth, or along, between two grid points. */
function Mover({
  from,
  to,
  seconds,
  delay = 0,
  className,
  children,
}: {
  from: Point;
  to: Point;
  seconds: number;
  delay?: number;
  className: string;
  children: ReactNode;
}) {
  const [x1, y1] = project(from);
  const [x2, y2] = project(to);
  const style = {
    "--from": `translate(${x1}px, ${y1}px)`,
    "--to": `translate(${x2}px, ${y2}px)`,
    animationDuration: `${seconds}s`,
    animationDelay: `${-delay}s`,
  } as CSSProperties;
  return (
    <g className={className} style={style}>
      {children}
    </g>
  );
}

function Person({ color }: { color: string }) {
  return (
    <g>
      <ellipse cx={0} cy={0} rx={3.5} ry={1.6} fill="#00000040" />
      <rect x={-2.2} y={-9} width={4.4} height={9} rx={2} fill={color} />
      <circle cx={0} cy={-11} r={2.4} fill="#e8c39e" />
    </g>
  );
}

/** A race truck, drawn around the grid point it stands on. */
function Truck() {
  return (
    <g>
      <Box x={-1.5} y={-0.3} w={1.5} d={0.6} h={0.75} z={0.12} colors={WHITE} />
      <Shape
        fill="#e4572e"
        points={[
          [-1.5, 0.3, 0.3],
          [0, 0.3, 0.3],
          [0, 0.3, 0.48],
          [-1.5, 0.3, 0.48],
        ]}
      />
      <Box
        x={0.05}
        y={-0.28}
        w={0.45}
        d={0.56}
        h={0.55}
        z={0.12}
        colors={DARK}
      />
    </g>
  );
}

function RaceCar({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <Box x={x} y={y} w={1.3} d={0.3} h={0.14} z={0.08} colors={YELLOW} />
      <Box
        x={x + 1.2}
        y={y - 0.14}
        w={0.14}
        d={0.58}
        h={0.06}
        z={0.06}
        colors={DARK}
      />
      <Box
        x={x - 0.08}
        y={y - 0.1}
        w={0.14}
        d={0.5}
        h={0.28}
        z={0.08}
        colors={DARK}
      />
    </g>
  );
}

function Hq() {
  const base: BoxShape = { x: 1.6, y: 1.4, w: 3.2, d: 3, h: 1.1 };
  const tower: BoxShape = { x: 2, y: 1.7, w: 2.3, d: 2.2, h: 3, z: 1.1 };
  return (
    <>
      <Box {...base} colors={CONCRETE} />
      <Windows
        box={base}
        wall="left"
        columns={5}
        rows={1}
        className={windowClass}
      />
      <Windows
        box={base}
        wall="right"
        columns={5}
        rows={1}
        className={windowClass}
      />
      <Box {...tower} colors={GLASS} />
      <Windows
        box={tower}
        wall="left"
        columns={4}
        rows={5}
        className={windowClass}
      />
      <Windows
        box={tower}
        wall="right"
        columns={4}
        rows={5}
        className={windowClass}
      />
      <Box x={2.5} y={2.2} w={0.9} d={0.8} h={0.35} z={4.1} colors={CONCRETE} />
    </>
  );
}

function Development() {
  const hall: BoxShape = { x: 8.6, y: 1.3, w: 5.8, d: 3, h: 1.35 };
  const saw = [0, 1, 2, 3];
  const step = hall.w / saw.length;
  const back = hall.y;
  const front = hall.y + hall.d;
  return (
    <>
      <Box {...hall} colors={CONCRETE} />
      {/* Factory roof: a sloped panel and a wall of glass for each bay. */}
      {saw.map((i) => {
        const x = hall.x + i * step;
        const low = hall.h;
        const high = hall.h + 0.75;
        return (
          <g key={i}>
            <Shape
              fill="#b3543a"
              points={[
                [x, back, low],
                [x + step, back, high],
                [x + step, front, high],
                [x, front, low],
              ]}
            />
            <Shape
              fill="#c9c4b1"
              points={[
                [x, front, low],
                [x + step, front, low],
                [x + step, front, high],
              ]}
            />
            <polygon
              className={`${styles.window} ${styles.late}`}
              points={[
                [x + step, back, low],
                [x + step, front, low],
                [x + step, front, high],
                [x + step, back, high],
              ]
                .map((p) => project(p as Point).join(","))
                .join(" ")}
            />
          </g>
        );
      })}
      <Windows
        box={{ ...hall, x: 8.7, w: 2.4 }}
        wall="left"
        columns={3}
        rows={1}
        className={windowClass}
      />
      <Shape
        fill="#46524d"
        points={[
          [11.7, front, 0],
          [13.7, front, 0],
          [13.7, front, 1],
          [11.7, front, 1],
        ]}
      />
    </>
  );
}

function Staff() {
  const lower: BoxShape = { x: 1.4, y: 7.9, w: 3.6, d: 2.7, h: 1.2 };
  const upper: BoxShape = { x: 1.4, y: 7.9, w: 2.3, d: 2.7, h: 1, z: 1.2 };
  return (
    <>
      <Box {...lower} colors={BRICK} />
      <Windows
        box={lower}
        wall="left"
        columns={5}
        rows={1}
        className={windowClass}
      />
      <Windows
        box={lower}
        wall="right"
        columns={4}
        rows={1}
        className={windowClass}
      />
      <Flat x={3.8} y={8} w={1.1} d={2.5} z={1.21} fill="#6fa565" />
      <Box {...upper} colors={BRICK} />
      <Windows
        box={upper}
        wall="left"
        columns={3}
        rows={1}
        className={windowClass}
      />
      <Windows
        box={upper}
        wall="right"
        columns={4}
        rows={1}
        className={windowClass}
      />
    </>
  );
}

function Drivers() {
  const hall: BoxShape = { x: 8, y: 7.9, w: 3, d: 2.3, h: 1.15 };
  const deck: BoxShape = { x: 8.4, y: 7.9, w: 2.6, d: 1.6, h: 0.75, z: 1.27 };
  return (
    <>
      <Box {...hall} colors={DARK} />
      <Windows
        box={hall}
        wall="left"
        columns={4}
        rows={1}
        className={windowClass}
      />
      <Windows
        box={hall}
        wall="right"
        columns={3}
        rows={1}
        className={windowClass}
      />
      <Box x={7.9} y={7.8} w={3.2} d={2.5} h={0.12} z={1.15} colors={YELLOW} />
      <Box {...deck} colors={WHITE} />
      <Windows
        box={deck}
        wall="left"
        columns={4}
        rows={1}
        className={windowClass}
      />
      <Windows
        box={deck}
        wall="right"
        columns={2}
        rows={1}
        className={windowClass}
      />
      <RaceCar x={8.7} y={10.8} />
    </>
  );
}

function Practice() {
  return (
    <>
      <Flat x={12.6} y={7.6} w={3.6} d={3.6} fill="#4c5653" />
      {/* The marked-out pit box, with a practice car waiting in it. */}
      {[
        { x: 13, y: 9.3, w: 2.8, d: 0.08 },
        { x: 13, y: 10.6, w: 2.8, d: 0.08 },
        { x: 13, y: 9.3, w: 0.08, d: 1.38 },
        { x: 15.72, y: 9.3, w: 0.08, d: 1.38 },
      ].map((line) => (
        <Flat key={`${line.x}-${line.y}-${line.w}`} {...line} fill="#f7c95f" />
      ))}
      <Box x={12.9} y={7.8} w={3} d={0.9} h={0.7} colors={WHITE} />
      <Box x={12.8} y={7.7} w={3.2} d={1.1} h={0.1} z={0.7} colors={BRICK} />
      <RaceCar x={13.7} y={9.85} />
      {(
        [
          [13.5, 9.6],
          [15.2, 9.6],
          [13.5, 10.5],
          [15.2, 10.5],
        ] satisfies Point[]
      ).map((spot) => {
        const [x, y] = project(spot);
        return (
          <g key={spot.join()} transform={`translate(${x} ${y})`}>
            <Person color="#e4572e" />
          </g>
        );
      })}
    </>
  );
}

/** Building art, with the grid point its name hangs over. */
const ART: Record<BuildingId, { Art: () => ReactNode; label: Point }> = {
  hq: { Art: Hq, label: [3.1, 2.8, 5.3] },
  development: { Art: Development, label: [11.5, 2.8, 3.1] },
  staff: { Art: Staff, label: [3, 9.2, 3.1] },
  drivers: { Art: Drivers, label: [9.5, 9, 3] },
  practice: { Art: Practice, label: [14.4, 8.3, 1.8] },
};

const LABEL_LINES: Record<BuildingId, string[]> = {
  hq: ["HQ"],
  development: ["Development"],
  staff: ["Staff"],
  drivers: ["Drivers"],
  practice: ["Pit practice"],
};

function BuildingLink({
  id,
  status,
}: {
  id: BuildingId;
  status?: "todo" | "done";
}) {
  const { Art, label } = ART[id];
  const [x, y] = project(label);
  const { name } = BUILDINGS.find((b) => b.id === id)!;
  const suffix = { todo: ", task waiting", done: ", task done" };
  return (
    <a
      href={`#${id}`}
      className={styles.building}
      aria-label={name + (status ? suffix[status] : "")}
    >
      <Art />
      <text x={x} y={y} className={styles.label}>
        {LABEL_LINES[id]}
      </text>
      {status === "todo" && (
        <path
          className={styles.pin}
          d={`M${x} ${y - 24} l-9 -13 a10.5 10.5 0 1 1 18 0 z`}
        />
      )}
    </a>
  );
}

/** The case is drawn in two halves, behind and in front of the campus. */
function GlassCase({ side }: { side: "back" | "front" }) {
  const corner = (x: number, y: number): [Point, Point] => [
    [x, y, 0],
    [x, y, CASE_HEIGHT],
  ];
  const lines: [Point, Point][] =
    side === "back"
      ? [
          corner(0, 0),
          [
            [0, 0, CASE_HEIGHT],
            [WIDTH, 0, CASE_HEIGHT],
          ],
          [
            [0, 0, CASE_HEIGHT],
            [0, DEPTH, CASE_HEIGHT],
          ],
        ]
      : [
          corner(WIDTH, 0),
          corner(0, DEPTH),
          corner(WIDTH, DEPTH),
          [
            [WIDTH, 0, CASE_HEIGHT],
            [WIDTH, DEPTH, CASE_HEIGHT],
          ],
          [
            [0, DEPTH, CASE_HEIGHT],
            [WIDTH, DEPTH, CASE_HEIGHT],
          ],
        ];
  return (
    <g className={styles.glass}>
      {side === "front" && (
        <Shape
          fill="#ffffff0d"
          points={[
            [1.2, DEPTH, CASE_HEIGHT],
            [3.4, DEPTH, CASE_HEIGHT],
            [2, DEPTH, 0],
            [0, DEPTH, 0],
            [0, DEPTH, 3],
          ]}
        />
      )}
      {lines.map(([a, b]) => {
        const [x1, y1] = project(a);
        const [x2, y2] = project(b);
        return <line key={[x1, y1, x2, y2].join()} {...{ x1, y1, x2, y2 }} />;
      })}
    </g>
  );
}

function Ground() {
  const layer = (top: number, bottom: number, left: string, right: string) => (
    <Box
      x={0}
      y={0}
      w={WIDTH}
      d={DEPTH}
      z={bottom}
      h={top - bottom}
      colors={{ top: "#6fa565", left, right }}
    />
  );
  return (
    <>
      {layer(-1, -1.6, "#8d8672", "#6f6957")}
      {layer(-0.25, -1, "#6b4a32", "#523826")}
      {layer(0, -0.25, "#4f8a4b", "#3d6e3c")}
      <Flat x={0} y={5.2} w={WIDTH} d={1.5} fill="#59635f" />
      <Flat x={5.8} y={6.7} w={1.4} d={DEPTH - 6.7} fill="#59635f" />
      {Array.from({ length: 11 }, (_, i) => (
        <Flat
          key={i}
          x={0.5 + i * 1.5}
          y={5.92}
          w={0.7}
          d={0.07}
          fill="#d9d6c5"
        />
      ))}
      {/* Paths from the road to each door. */}
      <Flat x={2.9} y={4.4} w={0.6} d={0.8} fill="#cfc6a8" />
      <Flat x={11.7} y={4.3} w={2} d={0.9} fill="#8b918a" />
      <Flat x={2.7} y={6.7} w={0.6} d={1.2} fill="#cfc6a8" />
      <Flat x={9.2} y={6.7} w={0.6} d={1.2} fill="#cfc6a8" />
      <Flat x={13.9} y={6.7} w={1.2} d={0.9} fill="#4c5653" />
      <ellipse
        cx={project([6.7, 2.4])[0]}
        cy={project([6.7, 2.4])[1]}
        rx={34}
        ry={18}
        fill="#5fa3a8"
      />
      <ellipse
        cx={project([6.7, 2.4])[0] - 6}
        cy={project([6.7, 2.4])[1] - 4}
        rx={16}
        ry={6}
        fill="#8cc5c4"
      />
    </>
  );
}

const PADDING = 14;
const [LEFT] = project([0, DEPTH]);
const [RIGHT] = project([WIDTH, 0]);
const [, TOP] = project([0, 0, CASE_HEIGHT]);
const [, BOTTOM] = project([WIDTH, DEPTH, -1.6]);
const VIEW_BOX = [
  LEFT - PADDING,
  TOP - PADDING,
  RIGHT - LEFT + PADDING * 2,
  BOTTOM - TOP + PADDING * 2,
].join(" ");

export function CampusMap({
  status = {},
}: {
  status?: Partial<Record<BuildingId, "todo" | "done">>;
}) {
  const building = (id: BuildingId) => (
    <BuildingLink id={id} status={status[id]} />
  );
  return (
    <svg
      viewBox={VIEW_BOX}
      className={styles.map}
      role="group"
      aria-label="Campus map"
    >
      <GlassCase side="back" />
      <Ground />

      {/* Drawn from the back of the case to the front. */}
      <Tree at={[0.7, 0.8]} size={1.1} />
      <Tree at={[5.6, 0.7]} />
      <Tree at={[7.7, 0.8]} size={1.2} />
      <Tree at={[15.8, 0.8]} />
      {building("hq")}
      {building("development")}
      <Tree at={[0.8, 4.4]} size={0.9} />
      <Tree at={[7.7, 4.2]} size={0.8} />
      <Tree at={[15.9, 3.6]} size={1.1} />

      <Mover
        className={styles.drive}
        from={[1.6, 5.55]}
        to={[16.4, 5.55]}
        seconds={26}
      >
        <Truck />
      </Mover>
      <Mover
        className={styles.walk}
        from={[3.2, 6.45]}
        to={[9.5, 6.45]}
        seconds={34}
      >
        <Person color="#f7c95f" />
      </Mover>
      <Mover
        className={styles.walk}
        from={[12.4, 6.5]}
        to={[10, 6.5]}
        seconds={19}
        delay={6}
      >
        <Person color="#cfe3dd" />
      </Mover>
      <Mover
        className={styles.walk}
        from={[3.2, 4.5]}
        to={[3.2, 5.1]}
        seconds={9}
        delay={3}
      >
        <Person color="#e4572e" />
      </Mover>

      <Tree at={[0.6, 7.3]} />
      <Tree at={[7.5, 7.2]} size={0.7} />
      {building("staff")}
      {building("drivers")}
      {building("practice")}
      <Mover
        className={styles.walk}
        from={[6.5, 7.4]}
        to={[6.5, 11.4]}
        seconds={22}
        delay={9}
      >
        <Person color="#fbfaf4" />
      </Mover>
      <Tree at={[0.8, 11.2]} size={1.1} />
      <Tree at={[4.9, 11.3]} size={0.9} />
      <Tree at={[11.9, 11.3]} />
      <Tree at={[16.5, 11.5]} size={0.8} />

      <GlassCase side="front" />
    </svg>
  );
}
