import {
  Box,
  GROUND,
  project,
  Shape,
  UNIT_X,
  UNIT_Y,
  type BoxColors,
  type Point,
} from "./iso";
import styles from "./campus-map.module.css";

// Things that stand on the campus and in its rooms.

export const SHELL: BoxColors = {
  top: "#3b4655",
  left: "url(#shell-left)",
  right: "url(#shell-right)",
};
export const GLASS: BoxColors = {
  top: "#31485a",
  left: "url(#glass-left)",
  right: "url(#glass-right)",
};
export const EDGE: BoxColors = {
  top: "#8fa5b8",
  left: "#e4f2ff",
  right: "#7f97ab",
};
export const CARBON: BoxColors = {
  top: "#20262f",
  left: "#171c23",
  right: "#0e1217",
};
export const TIRE: BoxColors = {
  top: "#46515f",
  left: "#2a313b",
  right: "#171c23",
};
export const ORANGE: BoxColors = {
  top: "#ff8152",
  left: "#ff5a1f",
  right: "#b93a0d",
};
export const STEEL: BoxColors = {
  top: "#a9bccb",
  left: "#7d93a6",
  right: "#4f6273",
};
export const WOOD: BoxColors = {
  top: "#a97a55",
  left: "#7d5539",
  right: "#553825",
};

/** The gradients that the campus and the rooms share. */
export function Gradients() {
  const gradients: [id: string, from: string, to: string][] = [
    ["shell-left", "#414d5e", "#212934"],
    ["shell-right", "#262e39", "#12171d"],
    ["glass-left", "#6a9abb", "#1f3646"],
    ["glass-right", "#345266", "#121f29"],
    ["dome", "#7fb0d2", "#172833"],
    ["roof", "#556577", "#2a3340"],
  ];
  return gradients.map(([id, from, to]) => (
    <linearGradient key={id} id={id} x1="0" y1="0" x2="0.25" y2="1">
      <stop offset="0" stopColor={from} />
      <stop offset="1" stopColor={to} />
    </linearGradient>
  ));
}

/** A race car seen from above, built up in thin layers. It points along x. */
export function RaceCar({
  x,
  y,
  z = 0,
  size = 1,
}: {
  x: number;
  y: number;
  z?: number;
  /** 1 is about two and a half units long. */
  size?: number;
}) {
  const body =
    "M2.55 .44L1.75 .36L1.4 .17L.75 .2L.3 .4L.05 .43V.57L.3 .6L.75 .8L1.4 .83L1.75 .64L2.55 .56z";
  const layer = (up: number, fill: string, d: string) => {
    const [dx, dy] = project([x, y, z + up * size]);
    return (
      <g key={up} transform={`translate(${dx} ${dy})`}>
        <path transform={`${GROUND} scale(${size})`} d={d} fill={fill} />
      </g>
    );
  };
  const block = (
    [bx, by, bz]: [number, number, number],
    [w, d, h]: [number, number, number],
    colors: BoxColors,
  ) => (
    <Box
      x={x + bx * size}
      y={y + by * size}
      z={z + bz * size}
      w={w * size}
      d={d * size}
      h={h * size}
      colors={colors}
    />
  );
  return (
    <g>
      {layer(0.05, "#262d37", "M1.8 .15H.35V.85H1.8z")}
      {block([0.2, -0.04, 0], [0.42, 0.2, 0.3], TIRE)}
      {block([1.9, -0.02, 0], [0.36, 0.2, 0.3], TIRE)}
      {[0.1, 0.12, 0.14, 0.16, 0.18, 0.2, 0.22, 0.24].map((up) =>
        layer(up, "#b93a0d", body),
      )}
      {layer(0.26, "#ff5a1f", body)}
      {layer(0.27, "#ff9a70", "M1.75 .4L2.55 .47V.5H1.75z")}
      {layer(0.275, "#f2f5f8", "M.75 .26L1.35 .24V.3L.75 .32z")}
      {layer(0.28, "#0a0c10", "M1.6 .5L1.35 .38H1.1V.62H1.35z")}
      {block([0.35, 0.44, 0.26], [0.7, 0.12, 0.18], ORANGE)}
      {block([2.45, 0, 0.06], [0.2, 1, 0.05], ORANGE)}
      {block([0.2, 0.84, 0], [0.42, 0.2, 0.3], TIRE)}
      {block([1.9, 0.82, 0], [0.36, 0.2, 0.3], TIRE)}
      {block([-0.05, 0.12, 0], [0.05, 0.05, 0.5], TIRE)}
      {block([-0.05, 0.83, 0], [0.05, 0.05, 0.5], TIRE)}
      {block([-0.1, 0.1, 0.5], [0.24, 0.8, 0.06], ORANGE)}
    </g>
  );
}

/** Someone from the team, seen from far enough away to have no face. */
export function Person({
  at,
  color = "#ff5a1f",
  headset = false,
  helmet = false,
  seated = false,
  size = 1,
  delay = 0,
}: {
  at: Point;
  color?: string;
  headset?: boolean;
  /** In place of a bare head. */
  helmet?: boolean;
  seated?: boolean;
  size?: number;
  /** Seconds, so people do not all move together. */
  delay?: number;
}) {
  const [x, y] = project(at);
  const hip = seated ? -8 : -17;
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${size})`}>
      {!seated && (
        <>
          <ellipse rx="11" ry="5.5" fill="#05080c" opacity=".45" />
          <path d={`M-5.500 ${hip}H-.5V0H-5z`} fill="#242c37" />
          <path d={`M.5 ${hip}H5.500L5 1H.5z`} fill="#171c23" />
        </>
      )}
      <g className={styles.person} style={{ animationDelay: `${-delay}s` }}>
        <path
          d={`M-7.500 ${hip + 2}C-8.500 ${hip - 12} -7 ${hip - 18} 0 ${hip - 18}S8.500 ${hip - 12} 7.500 ${hip + 2}z`}
          fill={color}
        />
        <path
          d={`M1.500 ${hip + 2}V${hip - 18}C7.500 ${hip - 17.5} 8.500 ${hip - 12} 7.500 ${hip + 2}z`}
          fill="#05080c"
          opacity=".3"
        />
        <circle
          cy={hip - 23}
          r={helmet ? 7 : 5.6}
          fill={helmet ? "#f2f5f8" : "#d3bba8"}
        />
        {!helmet && (
          <path
            d={`M-5.800 ${hip - 23}A5.800 5.800 0 0 1 5.800 ${hip - 23}C3 ${hip - 26} -3 ${hip - 26} -5.800 ${hip - 23}z`}
            fill="#2a2524"
          />
        )}
        {helmet && (
          <path
            d={`M-6.500 ${hip - 25}H6.500V${hip - 20.5}H-6.500z`}
            fill="#12171e"
          />
        )}
        {headset && (
          <>
            <path
              d={`M-6 ${hip - 22}A6.300 6.800 0 0 1 6 ${hip - 22}`}
              fill="none"
              stroke="#f2f5f8"
              strokeWidth="1.8"
            />
            <rect
              x="-7.800"
              y={hip - 24.5}
              width="3.500"
              height="5.500"
              rx="1.500"
              fill="#f2f5f8"
            />
          </>
        )}
      </g>
    </g>
  );
}

/** A circle on the ground with this radius is an ellipse with these. */
const round = (radius: number) => ({
  rx: radius * UNIT_X * Math.SQRT2,
  ry: radius * UNIT_Y * Math.SQRT2,
});

/** Tires lying on top of each other, with the color of their compound. */
export function TireStack({
  at: [x, y, z = 0],
  count = 3,
  radius = 0.36,
  color,
}: {
  at: Point;
  count?: number;
  radius?: number;
  color: string;
}) {
  const { rx, ry } = round(radius);
  return Array.from({ length: count }, (_, i) => {
    const [cx, low] = project([x, y, z + i * 0.3]);
    const [, high] = project([x, y, z + i * 0.3 + 0.26]);
    return (
      <g key={i}>
        <path
          d={`M${cx - rx} ${high}V${low}A${rx} ${ry} 0 0 0 ${cx + rx} ${low}V${high}z`}
          fill="#1b2129"
        />
        <ellipse cx={cx} cy={high} rx={rx} ry={ry} fill="#343e4b" />
        <ellipse
          cx={cx}
          cy={high}
          rx={rx * 0.76}
          ry={ry * 0.76}
          fill="none"
          stroke={color}
          strokeWidth={1.8}
        />
        <ellipse cx={cx} cy={high} rx={rx * 0.5} ry={ry * 0.5} fill="#10141a" />
      </g>
    );
  });
}

/** A drum: a stool, a pot or a turntable. */
export function Drum({
  at: [x, y, z = 0],
  radius,
  h,
  colors,
}: {
  at: Point;
  radius: number;
  h: number;
  colors: BoxColors;
}) {
  const { rx, ry } = round(radius);
  const [cx, low] = project([x, y, z]);
  const [, high] = project([x, y, z + h]);
  return (
    <>
      <path
        d={`M${cx - rx} ${high}V${low}A${rx} ${ry} 0 0 0 ${cx + rx} ${low}V${high}z`}
        fill={colors.left}
      />
      <path
        d={`M${cx} ${high}V${low + ry}A${rx} ${ry} 0 0 0 ${cx + rx} ${low}V${high}z`}
        fill={colors.right}
      />
      <ellipse cx={cx} cy={high} rx={rx} ry={ry} fill={colors.top} />
    </>
  );
}

export function Pine({
  at: [x, y],
  size = 1,
  snow = false,
}: {
  at: Point;
  size?: number;
  snow?: boolean;
}) {
  const [cx, cy] = project([x, y]);
  const half = 7 * size;
  const height = 26 * size;
  return (
    <g>
      <path
        d={`M${cx} ${cy - height}L${cx - half} ${cy - 3}L${cx} ${cy + 1}z`}
        fill={snow ? "#d5e4ef" : "#2f6660"}
      />
      <path
        d={`M${cx} ${cy - height}L${cx + half} ${cy - 3}L${cx} ${cy + 1}z`}
        fill={snow ? "#7f9aae" : "#173634"}
      />
    </g>
  );
}

/** A house plant in a pot. */
export function Plant({ at: [x, y] }: { at: Point }) {
  const [cx, cy] = project([x, y, 0.5]);
  return (
    <>
      <Drum at={[x, y]} radius={0.24} h={0.5} colors={EDGE} />
      <g transform={`translate(${cx} ${cy})`} fill="#2f7d63">
        <path d="M0 2C-6 -12 -18 -16 -22 -12C-16 -4 -8 2 0 2z" />
        <path d="M0 2C6 -12 18 -18 22 -12C16 -4 8 2 0 2z" fill="#1f5646" />
        <path d="M0 2C-8 -16 -8 -30 0 -38C8 -30 8 -16 0 2z" />
        <path d="M0 2C8 -16 8 -30 0 -38z" fill="#1f5646" />
      </g>
    </>
  );
}

/** A screen on a desk, turned to whoever sits behind it along y. */
export function Monitor({
  at: [x, y, z = 0],
  w = 0.9,
}: {
  at: Point;
  w?: number;
}) {
  return (
    <>
      <Box
        x={x + w / 2 - 0.06}
        y={y}
        z={z}
        w={0.12}
        d={0.1}
        h={0.2}
        colors={CARBON}
      />
      <Box x={x} y={y} z={z + 0.16} w={w} d={0.08} h={0.55} colors={CARBON} />
      <Shape
        className={styles.screen}
        fill="#8fd0ff"
        points={[
          [x + 0.05, y + 0.08, z + 0.22],
          [x + w - 0.05, y + 0.08, z + 0.22],
          [x + w - 0.05, y + 0.08, z + 0.66],
          [x + 0.05, y + 0.08, z + 0.66],
        ]}
      />
    </>
  );
}
