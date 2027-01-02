// Drawing helpers for the campus. The world is a grid: x runs down to the
// right, y down to the left and z straight up.

export type Point = [x: number, y: number, z?: number];

export const UNIT_X = 26;
export const UNIT_Y = 15;
export const UNIT_Z = 28;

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

/** A strip of glass or light along one wall of a box. */
export function Strip({
  box: { x, y, w, d, z = 0 },
  wall,
  from = 0,
  to,
  bottom,
  top,
  className,
}: {
  box: BoxShape;
  wall: "left" | "right";
  /** Where the strip starts and ends along the wall. */
  from?: number;
  to?: number;
  /** Height above the foot of the box. */
  bottom: number;
  top: number;
  className: string;
}) {
  const end = to ?? (wall === "left" ? w : d);
  const at = (along: number, up: number): Point =>
    wall === "left" ? [x + along, y + d, z + up] : [x + w, y + along, z + up];
  return (
    <polygon
      className={className}
      points={toPoints([
        at(from, bottom),
        at(end, bottom),
        at(end, top),
        at(from, top),
      ])}
    />
  );
}

/** Lets plain SVG shapes be drawn flat on the ground, in grid units. */
export const GROUND = `matrix(${UNIT_X} ${UNIT_Y} ${-UNIT_X} ${UNIT_Y} 0 0)`;

/** The same for a left-facing wall, with the origin at the given point. */
export function onLeftWall(origin: Point): string {
  const [x, y] = project(origin);
  return `matrix(${UNIT_X} ${UNIT_Y} 0 ${-UNIT_Z} ${x} ${y})`;
}
