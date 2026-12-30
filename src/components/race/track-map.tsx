"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CIRCUITS } from "@/data/circuits";
import { TEAM_COLORS } from "@/data/teams";
import { LAST_SECTOR } from "@/game/race-day";
import type { RaceEntry } from "@/sim/types";
import styles from "./race.module.css";
import type { RaceStore } from "./race-store";

const MARGIN = 60;
/** The pit lane runs this far inside the track. */
const PIT_OFFSET = 26;

type Point = [x: number, y: number];

function measure(outline: string) {
  const points = outline
    .split(" ")
    .map((pair) => pair.split(",").map(Number) as Point);
  points.push(points[0]);
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const [[ax, ay], [bx, by]] = [points[i - 1], points[i]];
    lengths.push(lengths[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  return { points, lengths, total: lengths[lengths.length - 1] };
}

/** Where a share of the lap is on the map, and which way the track heads. */
function locate(
  { points, lengths, total }: ReturnType<typeof measure>,
  distance: number,
) {
  const target = (distance - Math.floor(distance)) * total;
  let low = 0;
  let high = lengths.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (lengths[middle] <= target) low = middle;
    else high = middle;
  }
  const length = lengths[high] - lengths[low] || 1;
  const share = (target - lengths[low]) / length;
  const [[ax, ay], [bx, by]] = [points[low], points[high]];
  return {
    x: ax + (bx - ax) * share,
    y: ay + (by - ay) * share,
    dx: (bx - ax) / length,
    dy: (by - ay) / length,
  };
}

/** The circuit seen from above, with whatever is passed in drawn on it. */
export function CircuitMap({
  trackId,
  label,
  caution = false,
  children,
}: {
  trackId: string;
  label: string;
  caution?: boolean;
  children?: ReactNode;
}) {
  const { height, outline } = CIRCUITS[trackId];
  const start = useMemo(() => locate(measure(outline), 0), [outline]);
  const angle = (Math.atan2(start.dy, start.dx) * 180) / Math.PI;
  return (
    <svg
      className={styles.circuit}
      data-caution={caution || undefined}
      viewBox={`${-MARGIN} ${-MARGIN} ${1000 + MARGIN * 2} ${height + MARGIN * 2}`}
      role="img"
      aria-label={label}
    >
      <polygon className={styles.circuitGlow} points={outline} />
      <polygon className={styles.circuitEdge} points={outline} />
      <polygon className={styles.circuitRoad} points={outline} />
      <g transform={`translate(${start.x} ${start.y}) rotate(${angle})`}>
        <rect
          className={styles.finishLine}
          x={-3}
          y={-17}
          width={6}
          height={34}
        />
        <path className={styles.direction} d="M8 -46l44 10-44 10 9-10z" />
      </g>
      {children}
    </svg>
  );
}

/** Every car as a dot, moved directly each frame rather than through React. */
export function TrackMap({
  store,
  caution,
}: {
  store: RaceStore;
  caution: boolean;
}) {
  const { track, entries, playerDriverIds } = store.setup;
  const dots = useRef(new Map<string, SVGGElement>());
  const { outline } = CIRCUITS[track.id];

  useEffect(() => {
    const road = measure(outline);
    const area = road.points.slice(1).reduce((sum, [x, y], i) => {
      const [px, py] = road.points[i];
      return sum + px * y - x * py;
    }, 0);
    const inside = Math.sign(area) * PIT_OFFSET;
    return store.onFrame((placeOf) => {
      for (const [id, dot] of dots.current) {
        const { distance, status } = placeOf(id);
        const { x, y, dx, dy } = locate(road, distance);
        const aside = status === "pits" ? inside : 0;
        dot.setAttribute(
          "transform",
          `translate(${(x - dy * aside).toFixed(1)} ${(y + dx * aside).toFixed(1)})`,
        );
        if (dot.dataset.status !== status) dot.dataset.status = status;
      }
    });
  }, [store, outline]);

  const sectors = useMemo(() => {
    const road = measure(outline);
    return [1 / 3, LAST_SECTOR].map((share) => locate(road, share));
  }, [outline]);

  const isOwn = (entry: RaceEntry) =>
    playerDriverIds?.includes(entry.driver.id) ?? false;
  // Drawn last, so the player's cars are never hidden under a rival.
  const cars = entries.toSorted((a, b) => Number(isOwn(a)) - Number(isOwn(b)));

  return (
    <CircuitMap
      trackId={track.id}
      caution={caution}
      label={`Map of ${track.circuit} with a dot for each car`}
    >
      {sectors.map(({ x, y, dx, dy }, i) => (
        <g key={i} className={styles.sector}>
          <line
            x1={x - dy * 20}
            y1={y + dx * 20}
            x2={x + dy * 20}
            y2={y - dx * 20}
          />
          <text x={x + dy * 44} y={y - dx * 44}>
            S{i + 2}
          </text>
        </g>
      ))}
      {cars.map((entry) => {
        const { id, code } = entry.driver;
        const own = isOwn(entry);
        return (
          <g
            key={id}
            ref={(dot) => {
              if (dot) dots.current.set(id, dot);
              return () => {
                dots.current.delete(id);
              };
            }}
            className={styles.car}
            data-own={own || undefined}
          >
            <circle
              r={own ? 14 : 9}
              fill={own ? undefined : TEAM_COLORS[entry.teamId]}
            />
            {own && <text y={-24}>{code}</text>}
          </g>
        );
      })}
    </CircuitMap>
  );
}
