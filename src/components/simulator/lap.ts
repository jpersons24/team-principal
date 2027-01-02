import type { Circuit } from "@/data/circuits";

// A lap of a circuit in meters and seconds, worked out from its outline. It
// drives both the picture on the simulator's screen and the rig's movement.

/** Meters between two points of the lap, roughly. */
const STEP = 4;
/** Half the width of the road. */
export const HALF_ROAD = 6.5;
/** How far the car's center may go from the middle of the road. */
const LINE_LIMIT = HALF_ROAD - 1.3;
/** The tightest bend the car can drive, in 1/m. */
const TIGHTEST = 0.1;
const TOP_SPEED = 92;

export interface Lap {
  count: number;
  length: number;
  /** Seconds for the whole lap. */
  duration: number;
  /** The middle of the road. */
  x: Float64Array;
  z: Float64Array;
  /** Points to the right of the driving direction. */
  rightX: Float64Array;
  rightZ: Float64Array;
  /** Bend of the road in 1/m; above 0 is a right turn. */
  bend: Float64Array;
  /** The driven line, in meters to the right of the middle. */
  line: Float64Array;
  /** Bend of the driven line. */
  lineBend: Float64Array;
  speed: Float64Array;
  /** Seconds since the start of the lap, with the full lap as the last one. */
  time: Float64Array;
}

const wrap = (i: number, count: number) => ((i % count) + count) % count;

function smooth(values: Float64Array, passes: number): Float64Array {
  let from = values;
  for (let pass = 0; pass < passes; pass++) {
    const to = new Float64Array(from.length);
    for (let i = 0; i < from.length; i++) {
      to[i] =
        from[i] / 2 +
        (from[wrap(i - 1, from.length)] + from[wrap(i + 1, from.length)]) / 4;
    }
    from = to;
  }
  return from;
}

/** Points evenly spread over a closed line, in the line's own units. */
function spread(points: [number, number][], count: number) {
  const ends = [0];
  points.forEach(([x, y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    ends.push(ends[i] + Math.hypot(nextX - x, nextY - y));
  });
  const total = ends[points.length];
  const x = new Float64Array(count);
  const z = new Float64Array(count);
  let piece = 0;
  for (let i = 0; i < count; i++) {
    const at = (i / count) * total;
    while (ends[piece + 1] < at) piece++;
    const share = (at - ends[piece]) / (ends[piece + 1] - ends[piece] || 1);
    const [fromX, fromY] = points[piece];
    const [toX, toY] = points[(piece + 1) % points.length];
    x[i] = fromX + (toX - fromX) * share;
    z[i] = fromY + (toY - fromY) * share;
  }
  return { x, z, total };
}

function bends(x: Float64Array, z: Float64Array): Float64Array {
  const count = x.length;
  const result = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const before = wrap(i - 2, count);
    const after = wrap(i + 2, count);
    const inX = x[i] - x[before];
    const inZ = z[i] - z[before];
    const outX = x[after] - x[i];
    const outZ = z[after] - z[i];
    const turn = Math.atan2(inX * outZ - inZ * outX, inX * outX + inZ * outZ);
    result[i] = (2 * turn) / (Math.hypot(inX, inZ) + Math.hypot(outX, outZ));
  }
  return result;
}

/** Pulls the line tight within the road, like a driver cutting corners. */
function racingLine(
  x: Float64Array,
  z: Float64Array,
  rightX: Float64Array,
  rightZ: Float64Array,
  bend: Float64Array,
): Float64Array {
  const count = x.length;
  // Hugging the inside of a hairpin would make it tighter than a car can turn.
  const inside = bend.map((value) =>
    Math.min(LINE_LIMIT, 1 / Math.max(Math.abs(value), 1e-6) - 1 / TIGHTEST),
  );
  const line = new Float64Array(count);
  for (const reach of [12, 8, 5, 3, 2, 1]) {
    for (let pass = 0; pass < 60; pass++) {
      for (let i = 0; i < count; i++) {
        const a = wrap(i - reach, count);
        const b = wrap(i + reach, count);
        const middleX =
          (x[a] + rightX[a] * line[a] + x[b] + rightX[b] * line[b]) / 2;
        const middleZ =
          (z[a] + rightZ[a] * line[a] + z[b] + rightZ[b] * line[b]) / 2;
        const wanted =
          (middleX - x[i]) * rightX[i] + (middleZ - z[i]) * rightZ[i];
        line[i] =
          bend[i] > 0
            ? Math.max(-LINE_LIMIT, Math.min(inside[i], wanted))
            : Math.max(-inside[i], Math.min(LINE_LIMIT, wanted));
      }
    }
  }
  return smooth(line, 12);
}

export function buildLap(circuit: Circuit, lengthKm: number): Lap {
  const points = circuit.outline
    .split(" ")
    .map((point) => point.split(",").map(Number) as [number, number]);
  const length = lengthKm * 1000;
  const count = Math.round(length / STEP);
  const raw = spread(points, count);
  const scale = length / raw.total;
  const x = smooth(raw.x, 14).map((value) => value * scale);
  const z = smooth(raw.z, 14).map((value) => value * scale);

  const rightX = new Float64Array(count);
  const rightZ = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const alongX = x[wrap(i + 1, count)] - x[wrap(i - 1, count)];
    const alongZ = z[wrap(i + 1, count)] - z[wrap(i - 1, count)];
    const size = Math.hypot(alongX, alongZ);
    rightX[i] = -alongZ / size;
    rightZ[i] = alongX / size;
  }

  const bend = smooth(bends(x, z), 4);
  const line = racingLine(x, z, rightX, rightZ, bend);
  const lineX = x.map((value, i) => value + rightX[i] * line[i]);
  const lineZ = z.map((value, i) => value + rightZ[i] * line[i]);
  const lineBend = smooth(bends(lineX, lineZ), 4);

  // The tires hold more the faster the car goes, as the air presses it down.
  const speed = lineBend.map((bend) => {
    const left = Math.abs(bend) - 0.0045;
    return left <= 0 ? TOP_SPEED : Math.min(TOP_SPEED, Math.sqrt(20 / left));
  });
  const gap = (i: number) => {
    const j = wrap(i + 1, count);
    return Math.hypot(lineX[j] - lineX[i], lineZ[j] - lineZ[i]);
  };
  // Twice around, so that the end of the lap fits its start.
  for (let i = 2 * count - 1; i >= 0; i--) {
    const at = i % count;
    const next = speed[(at + 1) % count];
    const slowing = 15 + 0.005 * next * next;
    speed[at] = Math.min(
      speed[at],
      Math.sqrt(next * next + 2 * slowing * gap(at)),
    );
  }
  for (let i = 0; i < 2 * count; i++) {
    const at = i % count;
    const next = (at + 1) % count;
    const now = speed[at];
    const pull = Math.max(0, Math.min(12, 875 / now) - 0.00112 * now * now);
    speed[next] = Math.min(
      speed[next],
      Math.sqrt(now * now + 2 * pull * gap(at)),
    );
  }

  const time = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    time[i + 1] = time[i] + (2 * gap(i)) / (speed[i] + speed[(i + 1) % count]);
  }

  return {
    count,
    length,
    duration: time[count],
    x,
    z,
    rightX,
    rightZ,
    bend,
    line,
    lineBend,
    speed,
    time,
  };
}

export interface Moment {
  /** Where the car is, counted in points of the lap. */
  point: number;
  x: number;
  z: number;
  /** The direction the car drives in, with a length of 1. */
  alongX: number;
  alongZ: number;
  /** Meters per second. */
  speed: number;
  /** Meters per second squared; below 0 is braking. */
  push: number;
  /** Meters per second squared; above 0 turns right. */
  turn: number;
  /** Bend of the driven line, which the wheel follows. */
  bend: number;
  gear: number;
  /** 0 to 1 within the gear. */
  revs: number;
  /** 0 to 1. */
  onCurb: number;
}

const GEAR_TOPS = [24, 33, 42, 52, 62, 73, 84, 96];

/** What the car is doing at a time, which may run over many laps. */
export function momentAt(lap: Lap, seconds: number): Moment {
  const at = wrap(seconds, lap.duration);
  let low = 0;
  let high = lap.count;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (lap.time[middle] <= at) low = middle;
    else high = middle;
  }
  const share = (at - lap.time[low]) / (lap.time[high] - lap.time[low]);
  const point = low + share;
  const mix = (values: Float64Array, offset = 0) => {
    const from = values[wrap(low + offset, lap.count)];
    const to = values[wrap(low + offset + 1, lap.count)];
    return from + (to - from) * share;
  };
  const place = (offset: number): [number, number] => {
    const line = mix(lap.line, offset);
    return [
      mix(lap.x, offset) + mix(lap.rightX, offset) * line,
      mix(lap.z, offset) + mix(lap.rightZ, offset) * line,
    ];
  };
  const [x, z] = place(0);
  const [backX, backZ] = place(-2);
  const [frontX, frontZ] = place(3);
  const size = Math.hypot(frontX - backX, frontZ - backZ);

  const speed = mix(lap.speed);
  const bend = mix(lap.lineBend);
  const span = lap.length / lap.count;
  const push =
    (mix(lap.speed, 2) ** 2 - mix(lap.speed, -2) ** 2) / (2 * 4 * span);
  const gear = GEAR_TOPS.findIndex((top) => speed <= top) + 1;
  const bottom = gear === 1 ? 0 : GEAR_TOPS[gear - 2] * 0.72;
  const edge = Math.abs(mix(lap.line)) - (LINE_LIMIT - 0.5);
  return {
    point,
    x,
    z,
    alongX: (frontX - backX) / size,
    alongZ: (frontZ - backZ) / size,
    speed,
    push,
    turn: speed * speed * bend,
    bend,
    gear,
    revs: (speed - bottom) / (GEAR_TOPS[gear - 1] - bottom),
    onCurb:
      Math.abs(mix(lap.bend)) > 0.004 ? Math.max(0, Math.min(1, edge * 2)) : 0,
  };
}
