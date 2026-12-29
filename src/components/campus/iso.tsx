// Drawing helpers for the campus. The world is a grid: x runs down to the
// right, y down to the left and z straight up.

export type Point = [x: number, y: number, z?: number];

const UNIT_X = 26;
const UNIT_Y = 15;
const UNIT_Z = 28;

export function project([x, y, z = 0]: Point): [number, number] {
  return [(x - y) * UNIT_X, (x + y) * UNIT_Y - z * UNIT_Z];
}

export const toPoints = (points: Point[]) =>
  points
    .map((point) =>
      project(point)
        .map((n) => n.toFixed(1))
        .join(","),
    )
    .join(" ");

export function Shape({
  points,
  fill,
  className,
}: {
  points: Point[];
  fill: string;
  className?: string;
}) {
  return (
    <polygon points={toPoints(points)} fill={fill} className={className} />
  );
}

/** A flat patch on the ground, or on a roof when z is given. */
export function Flat({
  x,
  y,
  w,
  d,
  z = 0,
  fill,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  z?: number;
  fill: string;
}) {
  return (
    <Shape
      fill={fill}
      points={[
        [x, y, z],
        [x + w, y, z],
        [x + w, y + d, z],
        [x, y + d, z],
      ]}
    />
  );
}

export interface BoxColors {
  top: string;
  /** The wall facing down and to the left. */
  left: string;
  /** The wall facing down and to the right, in shade. */
  right: string;
}

export interface BoxShape {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  z?: number;
}

export function Box({
  x,
  y,
  w,
  d,
  h,
  z = 0,
  colors,
}: BoxShape & { colors: BoxColors }) {
  const top = z + h;
  return (
    <>
      <Shape
        fill={colors.left}
        points={[
          [x, y + d, z],
          [x + w, y + d, z],
          [x + w, y + d, top],
          [x, y + d, top],
        ]}
      />
      <Shape
        fill={colors.right}
        points={[
          [x + w, y, z],
          [x + w, y + d, z],
          [x + w, y + d, top],
          [x + w, y, top],
        ]}
      />
      <Flat x={x} y={y} w={w} d={d} z={top} fill={colors.top} />
    </>
  );
}

/** A grid of windows on one wall of a box. */
export function Windows({
  box: { x, y, w, d, h, z = 0 },
  wall,
  columns,
  rows,
  className,
}: {
  box: BoxShape;
  wall: "left" | "right";
  columns: number;
  rows: number;
  /** Class for the nth window, so some can light up at different times. */
  className: (index: number) => string;
}) {
  const length = wall === "left" ? w : d;
  const cellWidth = length / columns;
  const cellHeight = h / rows;
  const at = (along: number, up: number): Point =>
    wall === "left" ? [x + along, y + d, z + up] : [x + w, y + along, z + up];
  return Array.from({ length: columns * rows }, (_, i) => {
    const left = (i % columns) * cellWidth + cellWidth * 0.18;
    const right = left + cellWidth * 0.64;
    const bottom = Math.floor(i / columns) * cellHeight + cellHeight * 0.28;
    const top = bottom + cellHeight * 0.48;
    return (
      <polygon
        key={i}
        className={className(i + (wall === "left" ? 0 : 3))}
        points={toPoints([
          at(left, bottom),
          at(right, bottom),
          at(right, top),
          at(left, top),
        ])}
      />
    );
  });
}
