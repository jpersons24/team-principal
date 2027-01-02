import type { ReactNode } from "react";
import type { Rating } from "@/sim/types";
import { gradeOf } from "../ui/pieces";
import type { BuildingId } from "./buildings";
import styles from "./campus-map.module.css";
import {
  Box,
  Flat,
  GROUND,
  project,
  Shape,
  UNIT_X,
  UNIT_Y,
  UNIT_Z,
} from "./iso";
import type { Point } from "./iso";
import {
  CARBON,
  Drum,
  EDGE,
  Gradients,
  Monitor,
  ORANGE,
  Person,
  Plant,
  RaceCar,
  SHELL,
  STEEL,
  TireStack,
  WOOD,
} from "./props";

// What the player sees inside a building: a room with its two near walls cut
// away. Scenery only, so it is hidden from screen readers.

const SIZE = 7;
const HEIGHT = 4.6;
const WALL = 0.18;

/** Draws flat on a back wall: across to the right, down from the top. */
function OnWall({
  wall,
  across = 0,
  down = 0,
  children,
}: {
  wall: "left" | "right";
  across?: number;
  down?: number;
  children: ReactNode;
}) {
  const up = HEIGHT - down;
  const [x, y] = project(
    wall === "left" ? [0, SIZE - across, up] : [across, 0, up],
  );
  const slope = wall === "left" ? -UNIT_Y : UNIT_Y;
  return (
    <g transform={`matrix(${UNIT_X} ${slope} 0 ${UNIT_Z} ${x} ${y})`}>
      {children}
    </g>
  );
}

function Room({
  id,
  floor,
  walls,
  children,
}: {
  id: BuildingId;
  floor: [light: string, dark: string];
  walls: [left: string, right: string];
  children: ReactNode;
}) {
  return (
    <>
      <defs>
        <radialGradient id={`floor-${id}`} cx="0.5" cy="0.45" r="0.7">
          <stop offset="0" stopColor={floor[0]} />
          <stop offset="1" stopColor={floor[1]} />
        </radialGradient>
      </defs>
      <Box
        x={-WALL}
        y={-WALL}
        z={-0.45}
        w={SIZE + WALL}
        d={SIZE + WALL}
        h={0.45}
        colors={{ top: "#0b0e13", left: "#2b3440", right: "#171d25" }}
      />
      <g transform={GROUND}>
        <rect width={SIZE} height={SIZE} fill={`url(#floor-${id})`} />
        <path
          d={Array.from(
            { length: SIZE - 1 },
            (_, i) => `M${i + 1} 0V${SIZE}M0 ${i + 1}H${SIZE}`,
          ).join("")}
          stroke="#05080c"
          strokeOpacity=".16"
          strokeWidth=".03"
        />
      </g>
      <Shape
        fill={walls[0]}
        points={[
          [0, 0, 0],
          [0, SIZE, 0],
          [0, SIZE, HEIGHT],
          [0, 0, HEIGHT],
        ]}
      />
      <Shape
        fill={walls[1]}
        points={[
          [0, 0, 0],
          [SIZE, 0, 0],
          [SIZE, 0, HEIGHT],
          [0, 0, HEIGHT],
        ]}
      />
      <Flat
        x={-WALL}
        y={-WALL}
        w={SIZE + WALL}
        d={WALL}
        z={HEIGHT}
        fill="#6d8093"
      />
      <Flat
        x={-WALL}
        y={-WALL}
        w={WALL}
        d={SIZE + WALL}
        z={HEIGHT}
        fill="#8fa5b8"
      />
      {/* The ends of the walls, where they are cut. */}
      <Shape
        fill="#55677a"
        points={[
          [-WALL, SIZE, -0.45],
          [0, SIZE, -0.45],
          [0, SIZE, HEIGHT],
          [-WALL, SIZE, HEIGHT],
        ]}
      />
      <Shape
        fill="#323d4a"
        points={[
          [SIZE, -WALL, -0.45],
          [SIZE, 0, -0.45],
          [SIZE, 0, HEIGHT],
          [SIZE, -WALL, HEIGHT],
        ]}
      />
      {/* The light along the front, in the team's color. */}
      <polyline
        className={styles.roomEdge}
        points={[
          [0, SIZE, -0.45],
          [SIZE, SIZE, -0.45],
          [SIZE, 0, -0.45],
        ]
          .map((p) => project(p as Point).join(","))
          .join(" ")}
      />
      {children}
    </>
  );
}

const MOUTHS = {
  high: "M-4 2C-2 5 2 5 4 2",
  middle: "M-4 3H4",
  low: "M-4 5C-2 2 2 2 4 5",
};

/** What somebody in the room thinks of the team. */
function Thought({ at, score }: { at: Point; score: Rating }) {
  const [x, y] = project(at);
  const grade = gradeOf(score);
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={styles.thought} data-grade={grade}>
        <path d="M-13 -18A13 13 0 1 1 6 -6.500L0 3L-4 -5.700A13 13 0 0 1 -13 -18z" />
        <g transform="translate(0 -19)">
          <path d="M-3.500 -4V-1.500M3.500 -4V-1.500" />
          <path d={MOUTHS[grade]} />
        </g>
      </g>
    </g>
  );
}

/** A large screen on a wall. */
function WallScreen({
  w,
  h,
  children,
}: {
  w: number;
  h: number;
  children?: ReactNode;
}) {
  return (
    <>
      <rect
        x={-0.08}
        y={-0.08}
        width={w + 0.16}
        height={h + 0.16}
        rx={0.08}
        fill="#0a0d12"
      />
      <rect
        width={w}
        height={h}
        rx={0.04}
        fill="#123247"
        className={styles.glow}
      />
      {children}
    </>
  );
}

function HqRoom() {
  return (
    <Room id="hq" floor={["#8b6446", "#49321f"]} walls={["#34495c", "#22303e"]}>
      <OnWall wall="left" across={0.7} down={0.6}>
        {/* The view over the valley. */}
        <rect x={-0.1} y={-0.1} width={5.8} height={3} fill="#0c1016" />
        <rect width={5.6} height={2.8} fill="#244a73" />
        <rect y={1.1} width={5.6} height={1.7} fill="#c8694a" />
        <rect y={0.75} width={5.6} height={0.6} fill="#7c5a78" />
        <circle cx={4} cy={1.55} r={0.42} fill="#ffd9a8" />
        <path
          d="M0 1.700L.8 1.300L1.700 1.800L2.700 1.250L3.900 1.900L4.800 1.500L5.600 1.800V2.800H0z"
          fill="#3a3a5c"
        />
        <path
          d="M0 2.200L1.200 1.900L2.600 2.300L4 2L5.600 2.300V2.800H0z"
          fill="#1a2336"
        />
        <path
          d="M.5 2.450H1.100M1.500 2.550H2.100M3.200 2.450H3.500M4.300 2.550H5"
          stroke="#ffd9a8"
          strokeWidth=".06"
        />
        <path
          d="M1.870 0V2.800M3.730 0V2.800"
          stroke="#0c1016"
          strokeWidth=".1"
        />
      </OnWall>
      <OnWall wall="right" across={0.7} down={0.7}>
        <WallScreen w={2.9} h={1.7}>
          <path
            d="M.25 1.400H2.650M.25 1H2.650M.25 .6H2.650"
            stroke="#2c5b78"
            strokeWidth=".02"
          />
          <path
            d="M.25 1.300L.7 1.050L1.100 1.150L1.600 .7L2.050 .8L2.600 .35"
            fill="none"
            stroke="#ff8152"
            strokeWidth=".07"
          />
        </WallScreen>
      </OnWall>
      <OnWall wall="right" across={4.3} down={0.9}>
        {[0, 1.1].map((y) => (
          <rect key={y} y={y + 0.75} width={2.1} height={0.09} fill="#a97a55" />
        ))}
        {[0.35, 1.05, 1.75].map((x, i) => (
          <g
            key={x}
            transform={`translate(${x} ${i === 1 ? 1.1 : 0})`}
            fill={i === 2 ? "#cfdce6" : "#e9b949"}
          >
            <path d="M-.22 .15H.22C.22 .45 .1 .5 .05 .55V.65H.16V.75H-.16V.65H-.05V.55C-.1 .5 -.22 .45 -.22 .15z" />
          </g>
        ))}
        {[0.2, 0.34, 0.48, 1.6, 1.74].map((x, i) => (
          <rect
            key={x}
            x={x}
            y={1.3}
            width={0.12}
            height={0.55}
            fill={["#ff5a1f", "#d8ecff", "#4f7d9c"][i % 3]}
          />
        ))}
      </OnWall>
      <g transform={GROUND}>
        <rect
          x={1.5}
          y={1.7}
          width={4.3}
          height={3.6}
          rx={0.2}
          fill="#8e3314"
        />
        <rect
          x={1.7}
          y={1.9}
          width={3.9}
          height={3.2}
          rx={0.1}
          fill="none"
          stroke="#ff8152"
          strokeWidth=".05"
        />
      </g>
      <Plant at={[0.6, 0.7]} />
      <Person at={[3.5, 2]} color="#e7edf3" size={1.25} />
      <Box x={2} y={2.7} w={3} d={1.3} h={0.85} colors={WOOD} />
      <Box x={2} y={2.7} z={0.85} w={3} d={1.3} h={0.08} colors={EDGE} />
      <Box x={2.3} y={3.1} z={0.93} w={0.75} d={0.5} h={0.04} colors={CARBON} />
      <Box
        x={2.3}
        y={3.06}
        z={0.95}
        w={0.75}
        d={0.05}
        h={0.45}
        colors={STEEL}
      />
      <RaceCar x={3.7} y={3.05} z={0.93} size={0.42} />
      {[2.5, 3.9].map((x) => (
        <g key={x}>
          <Box x={x} y={4.9} w={0.9} d={0.8} h={0.5} colors={CARBON} />
          <Box
            x={x}
            y={5.6}
            w={0.9}
            d={0.16}
            h={1.1}
            colors={{ top: "#4a586a", left: "#303a47", right: "#1b212a" }}
          />
        </g>
      ))}
      <Plant at={[6.3, 0.7]} />
    </Room>
  );
}

function Workshop({ moods }: { moods: Rating[] }) {
  return (
    <Room
      id="development"
      floor={["#8297a8", "#3f4e5c"]}
      walls={["#3a4958", "#27323e"]}
    >
      <OnWall wall="left" across={0.5} down={0.9}>
        <rect width={3} height={2} rx={0.08} fill="#1a212a" />
        {/* Tools on their hooks. */}
        {[0.3, 0.7, 1.1, 1.5, 1.9, 2.3, 2.7].map((x, i) => (
          <g key={x} fill={i % 3 === 1 ? "#ff8152" : "#b9cad8"}>
            <rect
              x={x - 0.05}
              y={0.3}
              width={0.1}
              height={0.6 + (i % 3) * 0.12}
            />
            <circle cx={x} cy={0.28} r={0.12} />
            <rect x={x - 0.1} y={1.35} width={0.2} height={0.32} rx={0.03} />
          </g>
        ))}
      </OnWall>
      <OnWall wall="left" across={4.1} down={1.1}>
        <circle cx={1.2} cy={1.2} r={1.25} fill="#0c1016" />
        <circle
          cx={1.2}
          cy={1.2}
          r={1.15}
          fill="none"
          stroke="#d8ecff"
          strokeWidth=".08"
        />
        <g transform="translate(1.2 1.2)">
          <g className={styles.fan}>
            {Array.from({ length: 7 }, (_, i) => (
              <path
                key={i}
                d="M0 .15L.24 1.030L-.15 1.060z"
                fill="#8fb4cf"
                transform={`rotate(${(i * 360) / 7})`}
              />
            ))}
          </g>
          <circle r={0.2} fill="#e4f2ff" />
        </g>
      </OnWall>
      <OnWall wall="right" across={1.4} down={0.7}>
        <WallScreen w={4.2} h={2}>
          {/* The car from the side, with the air over it. */}
          <path
            d="M.5 1.450L.6 .9H.8V1.200L1.500 .95L1.900 .8L2.300 1L3.300 1.200L3.800 1.350V1.450z"
            fill="none"
            stroke="#d8ecff"
            strokeWidth=".05"
          />
          <circle
            cx={1.05}
            cy={1.45}
            r={0.24}
            fill="#123247"
            stroke="#d8ecff"
            strokeWidth=".05"
          />
          <circle
            cx={3.1}
            cy={1.45}
            r={0.24}
            fill="#123247"
            stroke="#d8ecff"
            strokeWidth=".05"
          />
          <path
            className={styles.air}
            d="M4.100 .9C3.200 .9 2.700 .6 1.900 .5S.7 .5 .1 .3M4.100 .6C3 .6 2.600 .35 1.900 .28S.7 .25 .1 .12"
            fill="none"
            stroke="#ff8152"
            strokeWidth=".05"
          />
        </WallScreen>
      </OnWall>
      <g transform={GROUND}>
        <rect x={1} y={2} width={5.2} height={3.1} rx={0.15} fill="#26303b" />
        <rect
          x={1.12}
          y={2.12}
          width={4.96}
          height={2.86}
          rx={0.1}
          fill="none"
          stroke="#ff5a1f"
          strokeWidth=".06"
        />
      </g>
      <Person at={[2.3, 1.5]} color="#d8ecff" size={1.2} delay={1} />
      {moods[0] !== undefined && (
        <Thought at={[2.3, 1.5, 2.1]} score={moods[0]} />
      )}
      <Box x={2} y={2.9} w={0.3} d={1.1} h={0.5} colors={STEEL} />
      <Box x={4.5} y={2.9} w={0.3} d={1.1} h={0.5} colors={STEEL} />
      <RaceCar x={1.3} y={2.6} z={0.5} size={1.75} />
      <Person at={[3.9, 5]} size={1.2} delay={2.2} />
      <Box x={0.3} y={5.3} w={0.9} d={1.3} h={1.1} colors={ORANGE} />
      {[0.25, 0.5, 0.75].map((z) => (
        <Shape
          key={z}
          fill="#7d240a"
          points={[
            [1.2, 5.4, z],
            [1.2, 6.5, z],
            [1.2, 6.5, z + 0.05],
            [1.2, 5.4, z + 0.05],
          ]}
        />
      ))}
      <Box x={2.1} y={5.6} w={1.5} d={0.9} h={0.6} colors={STEEL} />
      <Box x={2.3} y={5.75} z={0.6} w={1.1} d={0.6} h={0.5} colors={CARBON} />
      <TireStack at={[6, 5.9]} color="#ffc53d" />
      <TireStack at={[5.2, 6.2]} color="#f2f5f8" count={2} />
    </Room>
  );
}

function StaffRoom({ moods }: { moods: Rating[] }) {
  const row = (y: number, colors: string[]) => (
    <g key={y}>
      {colors.map((color, i) => (
        <Person
          key={i}
          at={[1.7 + i * 1.5, y - 0.35, 0.55]}
          color={color}
          headset
          seated
          size={1.2}
          delay={i * 1.3 + y}
        />
      ))}
      {colors.map((_, i) => (
        <g key={i}>
          <Box
            x={1.05 + i * 1.5}
            y={y}
            w={1.45}
            d={0.75}
            h={0.8}
            colors={SHELL}
          />
          <Monitor at={[1.25 + i * 1.5, y + 0.3, 0.8]} w={1} />
        </g>
      ))}
    </g>
  );
  return (
    <Room
      id="staff"
      floor={["#2f6668", "#163437"]}
      walls={["#33475a", "#212d3a"]}
    >
      <OnWall wall="left" across={0.7} down={0.7}>
        <WallScreen w={5.4} h={2.3}>
          <path
            d="M.6 1.600L1.300 .7L2.200 .5L2.500 .9L3.400 .8L4.600 .5L4.800 1L3.800 1.500L2.900 1.300L2.200 1.800L1.200 1.950z"
            fill="none"
            stroke="#8fd0ff"
            strokeWidth=".1"
            strokeLinejoin="round"
          />
          <circle cx={2.5} cy={0.9} r={0.12} fill="#ff5a1f" />
          <circle cx={3.9} cy={0.68} r={0.12} fill="#ff5a1f" />
          <circle cx={1.3} cy={0.7} r={0.09} fill="#f2f5f8" />
        </WallScreen>
      </OnWall>
      <OnWall wall="right" across={0.5} down={0.7}>
        {[0, 2.1, 4.2].map((x, i) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <WallScreen w={1.9} h={1.4}>
              {[0.25, 0.5, 0.75, 1, 1.2].map((y, n) => (
                <path
                  key={y}
                  d={`M.2 ${y}H${1.7 - ((n * 7 + i * 3) % 5) * 0.2}`}
                  stroke={n === i + 1 ? "#ff8152" : "#5f9dc4"}
                  strokeWidth=".08"
                />
              ))}
            </WallScreen>
          </g>
        ))}
      </OnWall>
      <Plant at={[0.5, 0.6]} />
      {row(2, ["#ff5a1f", "#d8ecff", "#ff5a1f"])}
      {moods[0] !== undefined && (
        <Thought at={[3.2, 1.65, 2.25]} score={moods[0]} />
      )}
      {row(4.3, ["#d8ecff", "#ff5a1f", "#d8ecff"])}
      <Person at={[6.2, 2.9]} color="#e7edf3" size={1.25} delay={3} />
      {moods[1] !== undefined && (
        <Thought at={[6.2, 2.9, 2.1]} score={moods[1]} />
      )}
      <Box x={0.25} y={5.5} w={0.8} d={1.2} h={1} colors={STEEL} />
      <Plant at={[6.4, 6.3]} />
    </Room>
  );
}

function DriverRoom({ moods }: { moods: Rating[] }) {
  return (
    <Room
      id="drivers"
      floor={["#4a5186", "#22264a"]}
      walls={["#3b4370", "#272c4e"]}
    >
      <OnWall wall="left" across={0.6} down={0.8}>
        {/* A locker for each driver. */}
        {[0, 1.5].map((x, i) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <rect width={1.35} height={3.2} fill="#161a30" />
            <rect x={0.1} y={0.95} width={1.15} height={0.07} fill="#8fa5b8" />
            <path
              d="M.4 .9C.35 .5 .55 .3 .75 .3C1 .3 1.050 .6 1 .9z"
              fill={i ? "#f2f5f8" : "#ff5a1f"}
            />
            <path d="M.68 .5H1.020V.66H.7z" fill="#0a0d12" />
            <path
              d="M.4 1.300L.55 1.200H.8L.95 1.300V2.800H.72L.68 2.100L.63 2.800H.4z"
              fill="#ff5a1f"
            />
            <path d="M.4 1.650H.95V1.800H.4z" fill="#f2f5f8" />
          </g>
        ))}
      </OnWall>
      <OnWall wall="left" across={4.1} down={1}>
        <rect width={2.2} height={1.7} fill="#161a30" />
        <path
          d="M.3 1.300L.6 .6L1.200 .4L1.300 .7L1.900 .6L1.700 1.200L1.100 1.100L.8 1.400z"
          fill="none"
          stroke="#ff8152"
          strokeWidth=".09"
          strokeLinejoin="round"
        />
      </OnWall>
      {/* The screen that wraps around the simulator. */}
      <OnWall wall="right" across={1.1} down={0.7}>
        <WallScreen w={5} h={2.5}>
          <rect width={5} height={1.1} fill="#4f86b5" />
          <path
            d="M0 1.100L1.200 .8L2.400 1.050L3.800 .75L5 1.100V1.300H0z"
            fill="#2d5f58"
          />
          <rect y={1.2} width={5} height={1.3} fill="#2b5b46" />
          <path d="M2.400 1.200H2.700L4.100 2.500H.7z" fill="#39424e" />
          <path
            className={styles.road}
            d="M2.550 1.250V2.500"
            stroke="#f2f5f8"
            strokeWidth=".06"
          />
          <path
            d="M2.400 1.200L.7 2.500H.95L2.430 1.200zM2.700 1.200L4.100 2.500H3.850L2.670 1.200z"
            fill="#ff5a1f"
          />
        </WallScreen>
      </OnWall>
      <Drum at={[3.6, 3.3]} radius={1.7} h={0.25} colors={STEEL} />
      <Drum at={[3.6, 3.3, 0.25]} radius={1.45} h={0.15} colors={CARBON} />
      <g className={styles.rig}>
        <Box x={2.9} y={2.3} z={0.5} w={1.4} d={1.9} h={0.45} colors={ORANGE} />
        <Box x={3.1} y={1.6} z={0.5} w={1} d={0.7} h={0.3} colors={ORANGE} />
        <Person
          at={[3.6, 3.4, 0.75]}
          color="#f2f5f8"
          helmet
          seated
          size={1.1}
        />
        <Box x={3} y={4} z={0.95} w={1.2} d={0.2} h={0.7} colors={CARBON} />
      </g>
      {moods[0] !== undefined && (
        <Thought at={[3.6, 3.4, 2.3]} score={moods[0]} />
      )}
      <Person at={[1.3, 4.9]} size={1.25} delay={1.7} />
      {moods[1] !== undefined && (
        <Thought at={[1.3, 4.9, 2.1]} score={moods[1]} />
      )}
      <Box x={2.6} y={5.7} w={2.6} d={0.8} h={0.45} colors={EDGE} />
      <Box x={6} y={4.6} w={0.7} d={1.7} h={0.8} colors={SHELL} />
      <Monitor at={[6, 5.3, 0.8]} w={0.7} />
    </Room>
  );
}

function Garage({ moods }: { moods: Rating[] }) {
  const crew: Point[] = [
    [2, 1.9],
    [4.9, 1.9],
  ];
  const front: Point[] = [
    [2, 5],
    [4.9, 5],
  ];
  return (
    <Room
      id="practice"
      floor={["#56606c", "#252c35"]}
      walls={["#3f4b58", "#29323c"]}
    >
      <OnWall wall="left" across={0.5} down={0.9}>
        {[0, 1.1].map((y) => (
          <g key={y}>
            <rect y={y + 0.95} width={6} height={0.08} fill="#8fa5b8" />
            {["#ff5757", "#ffc53d", "#f2f5f8", "#4cc96c", "#58a6ff"].map(
              (color, i) => (
                <g
                  key={color}
                  transform={`translate(${0.6 + i * 1.2} ${y + 0.45})`}
                >
                  <circle r={0.48} fill="#12171e" />
                  <circle
                    r={0.36}
                    fill="none"
                    stroke={color}
                    strokeWidth=".07"
                  />
                  <circle r={0.2} fill="#55677a" />
                </g>
              ),
            )}
          </g>
        ))}
      </OnWall>
      <OnWall wall="right" across={0.5} down={0.8}>
        <rect width={6} height={0.75} fill="#ff5a1f" />
        <path
          d="M0 .75L.75 0H1.100L.35 .75zM1 .75L1.750 0H2.100L1.350 .75z"
          fill="#b93a0d"
        />
        <rect y={1} width={6} height={2.8} fill="#1b222b" />
        <path
          d="M0 1.400H6M0 1.800H6M0 2.200H6M0 2.600H6M0 3H6M0 3.400H6"
          stroke="#2f3a46"
          strokeWidth=".04"
        />
      </OnWall>
      <g transform={GROUND}>
        <rect x={0.9} y={2} width={5.4} height={2.9} fill="#1b2129" />
        <rect
          x={1}
          y={2.1}
          width={5.2}
          height={2.7}
          fill="none"
          stroke="#f2f5f8"
          strokeWidth=".08"
        />
        <path d="M5.300 2.100V4.800" stroke="#ff5a1f" strokeWidth=".1" />
      </g>
      {crew.map((at, i) => (
        <Person key={i} at={at} helmet size={1.2} delay={i * 1.1} />
      ))}
      <RaceCar x={1.2} y={2.55} size={1.75} />
      <Person at={[6.3, 3.4]} color="#d8ecff" helmet size={1.2} delay={2.6} />
      {front.map((at, i) => (
        <Person key={i} at={at} helmet size={1.2} delay={i + 0.6} />
      ))}
      {moods[0] !== undefined && (
        <Thought at={[6.3, 3.4, 2.1]} score={moods[0]} />
      )}
      <TireStack at={[0.8, 6.2]} color="#ff5757" />
      <TireStack at={[1.8, 6.3]} color="#ffc53d" count={2} />
      <TireStack at={[6.2, 6.2]} color="#f2f5f8" count={3} />
    </Room>
  );
}

const ROOMS: Record<BuildingId, (props: { moods: Rating[] }) => ReactNode> = {
  hq: HqRoom,
  development: Workshop,
  staff: StaffRoom,
  drivers: DriverRoom,
  practice: Garage,
};

/** The inside of a building, and how the people in it feel, if known. */
export function RoomView({
  id,
  moods = [],
}: {
  id: BuildingId;
  moods?: Rating[];
}) {
  const Scene = ROOMS[id];
  return (
    <svg viewBox="-206 -160 412 400" className={styles.room} aria-hidden>
      <defs>
        <Gradients />
      </defs>
      <Scene moods={moods} />
    </svg>
  );
}
