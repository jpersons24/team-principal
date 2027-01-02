import * as THREE from "three";
import { treeTop } from "../simulator/world";
import { Kit, numbers, picture, type Triple } from "../three/kit";
import { FLAT, ROAD, SIGN, SITES, TRACK } from "./layout";
import type { Light } from "./light";
import type { Materials } from "./materials";

const wave = (x: number, z: number) =>
  Math.sin(x * 0.041 + 1.3) * Math.cos(z * 0.037 - 0.4) * 0.5 +
  Math.sin(x * 0.083 - z * 0.061 + 2.1) * 0.28 +
  Math.sin(x * 0.19 + z * 0.23) * 0.1 +
  Math.sin(x * 0.41 - z * 0.37) * 0.045;

/** The valley: flat where the campus is, with hills and then mountains. */
export function heightAt(x: number, z: number): number {
  const away = Math.hypot(x, z);
  const slope = THREE.MathUtils.smoothstep(away, FLAT, 120);
  const far = THREE.MathUtils.smoothstep(away, 90, 230);
  const ridge = 1 - Math.abs(Math.sin(x * 0.021 + z * 0.013 + wave(x, z)));
  return slope * (3 + wave(x, z) * 6.5) + far * (3 + ridge * 24);
}

function buildLand(light: Light): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(640, 640, 220, 220);
  geometry.rotateX(-Math.PI / 2);
  const points = geometry.getAttribute("position");
  const colors = new Float32Array(points.count * 3);
  const tones = [light.grass, light.hills, light.rock].map(
    (tone) => new THREE.Color(tone),
  );
  const tone = new THREE.Color();
  for (let i = 0; i < points.count; i++) {
    // Closer together in the middle, where the player looks.
    const [u, v] = [points.getX(i) / 320, points.getZ(i) / 320];
    const x = Math.sign(u) * Math.abs(u) ** 1.7 * 320;
    const z = Math.sign(v) * Math.abs(v) ** 1.7 * 320;
    const y = heightAt(x, z);
    points.setXYZ(i, x, y - 0.03, z);
    tone
      .copy(tones[0])
      .lerp(tones[1], THREE.MathUtils.smoothstep(y, 0.3, 4))
      .lerp(tones[2], THREE.MathUtils.smoothstep(y, 8, 22));
    tone.multiplyScalar(0.92 + wave(x * 7, z * 7) * 0.16);
    tone.toArray(colors, i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const land = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  land.receiveShadow = true;
  return land;
}

export interface Loop {
  length: number;
  /** Seconds for a lap. */
  duration: number;
  at: (seconds: number) => { place: THREE.Vector3; turn: number; lean: number };
}

const STEPS = 720;

/** The track as evenly spread points, with the speed a car has at each. */
function trackPoints() {
  const curve = new THREE.CatmullRomCurve3(
    TRACK.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
    "centripetal",
  );
  const points = curve.getSpacedPoints(STEPS).slice(0, STEPS);
  const length = curve.getLength();
  const gap = length / STEPS;
  const headings = points.map((point, i) => {
    const next = points[(i + 1) % STEPS];
    return Math.atan2(next.x - point.x, next.z - point.z);
  });
  const bend = headings.map((_, i) => {
    let turned = 0;
    for (let k = -6; k < 6; k++) {
      const a = headings[(i + k + STEPS) % STEPS];
      const b = headings[(i + k + 1 + STEPS) % STEPS];
      turned += Math.atan2(Math.sin(b - a), Math.cos(b - a));
    }
    return turned / (12 * gap);
  });
  const right = headings.map(
    (turn) => new THREE.Vector3(-Math.cos(turn), 0, Math.sin(turn)),
  );
  return { points, length, gap, headings, bend, right };
}

type Track = ReturnType<typeof trackPoints>;

function buildLoop({ points, gap, headings, bend, length }: Track): Loop {
  const speed = bend.map((value) =>
    Math.min(8.5, Math.sqrt(3.4 / Math.max(Math.abs(value), 0.01))),
  );
  for (let i = 2 * STEPS - 1; i >= 0; i--) {
    const next = speed[(i + 1) % STEPS];
    speed[i % STEPS] = Math.min(
      speed[i % STEPS],
      Math.sqrt(next * next + 2 * 7 * gap),
    );
  }
  for (let i = 0; i < 2 * STEPS; i++) {
    const now = speed[i % STEPS];
    const next = (i + 1) % STEPS;
    speed[next] = Math.min(speed[next], Math.sqrt(now * now + 2 * 3 * gap));
  }
  const time = [0];
  for (let i = 0; i < STEPS; i++) {
    time.push(time[i] + (2 * gap) / (speed[i] + speed[(i + 1) % STEPS]));
  }
  const duration = time[STEPS];
  return {
    length,
    duration,
    at: (seconds) => {
      const now = ((seconds % duration) + duration) % duration;
      let [low, high] = [0, STEPS];
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (time[middle] <= now) low = middle;
        else high = middle;
      }
      const share = (now - time[low]) / (time[high] - time[low]);
      const next = (low + 1) % STEPS;
      const turned = headings[next] - headings[low];
      return {
        place: points[low].clone().lerp(points[next], share),
        turn:
          headings[low] +
          Math.atan2(Math.sin(turned), Math.cos(turned)) * share,
        lean: bend[low] * speed[low] ** 2,
      };
    },
  };
}

/** A flat band along the track between two distances from its middle. */
function band(
  { points, right, gap }: Track,
  from: number,
  to: number,
  y: number,
  only: (i: number) => boolean = () => true,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < STEPS; i++) {
    if (!only(i)) continue;
    const next = (i + 1) % STEPS;
    const corner = (k: number, side: number) =>
      points[k].clone().addScaledVector(right[k], side);
    const [a, b, c, d] = [
      corner(i, from),
      corner(i, to),
      corner(next, from),
      corner(next, to),
    ];
    for (const [point, u, v] of [
      [a, 0, i],
      [b, 1, i],
      [c, 0, i + 1],
      [b, 1, i],
      [d, 1, i + 1],
      [c, 0, i + 1],
    ] as [THREE.Vector3, number, number][]) {
      positions.push(point.x, y, point.z);
      uvs.push(u, (v * gap) / 1.2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      positions.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  return geometry;
}

const asphaltPicture = () => {
  const random = numbers(3);
  return picture(256, 256, (pen) => {
    pen.fillStyle = "#7d8087";
    pen.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      const tone = 90 + random() * 90;
      pen.fillStyle = `rgb(${tone} ${tone} ${tone} / .5)`;
      pen.fillRect(random() * 256, random() * 256, 2, 2);
    }
    // Rubber left on the line everyone drives.
    const line = pen.createLinearGradient(0, 0, 256, 0);
    line.addColorStop(0.2, "#0000");
    line.addColorStop(0.5, "#000a");
    line.addColorStop(0.8, "#0000");
    pen.fillStyle = line;
    pen.fillRect(0, 0, 256, 256);
  });
};

/** A soft spot of light on the ground. */
function lightPools(
  spots: [x: number, z: number, size: number][],
  tone: THREE.Color,
) {
  const texture = picture(128, 128, (pen) => {
    const soft = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
    soft.addColorStop(0, "#fff");
    soft.addColorStop(0.35, "#777");
    soft.addColorStop(1, "#000");
    pen.fillStyle = soft;
    pen.fillRect(0, 0, 128, 128);
  });
  const kit = new Kit();
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    color: tone,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  for (const [x, z, size] of spots) {
    kit.add(
      material,
      new THREE.PlaneGeometry(size, size),
      [x, 0.07, z],
      [-Math.PI / 2, 0, 0],
    );
  }
  return kit.build();
}

/** The team's name in solid letters, lit from the front. */
export function buildSign(name: string, font: string): THREE.Group {
  const group = new THREE.Group();
  const text = name.trim().toUpperCase();
  if (!text) return group;
  const face = `800 200px ${font}`;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.font = face;
  probe.fontStretch = "expanded";
  const wide = probe.measureText(text).width + 24;
  const letters = picture(Math.min(4096, Math.ceil(wide)), 220, (pen) => {
    pen.font = face;
    pen.fontStretch = "expanded";
    pen.fillStyle = "#fff";
    pen.textBaseline = "middle";
    pen.textAlign = "center";
    pen.fillText(text, pen.canvas.width / 2, 116, pen.canvas.width - 16);
  });
  letters.wrapS = letters.wrapT = THREE.ClampToEdgeWrapping;
  // The letters stand 1.5 high, unless a long name needs them smaller.
  const high = Math.min(1.9, (17.5 * 220) / wide);
  const shape = new THREE.PlaneGeometry((high * wide) / 220, high);
  const side = new THREE.MeshStandardMaterial({
    map: letters,
    alphaTest: 0.5,
    color: "#d8430f",
    roughness: 0.4,
    side: THREE.DoubleSide,
  });
  const front = new THREE.MeshBasicMaterial({
    map: letters,
    alphaTest: 0.5,
    color: new THREE.Color("#fff1ea").multiplyScalar(1.25),
  });
  const layers = 14;
  for (let i = 0; i <= layers; i++) {
    const layer = new THREE.Mesh(shape, i === layers ? front : side);
    layer.position.set(0, high * 0.4, i * 0.024);
    layer.castShadow = i === 0;
    group.add(layer);
  }
  group.position.set(SIGN[0], 0.16, SIGN[2]);
  return group;
}

export function buildGrounds(
  light: Light,
  materials: Materials,
  snowy: boolean,
): { group: THREE.Group; loop: Loop } {
  const group = new THREE.Group();
  const random = numbers(42);
  const track = trackPoints();
  group.add(buildLand(light));

  const kit = new Kit();
  const asphalt = new THREE.MeshStandardMaterial({
    map: asphaltPicture(),
    color: "#343b48",
    roughness: 0.92,
    envMapIntensity: 0.6,
  });
  const line = new THREE.MeshStandardMaterial({ color: "#f1f3f5" });
  const curb = new THREE.MeshStandardMaterial({ color: "#e0281e" });
  const verge = new THREE.MeshStandardMaterial({
    color: snowy ? "#d7e0e8" : "#8b7d68",
    roughness: 1,
  });
  const half = ROAD / 2;
  kit.add(verge, band(track, -half - 0.5, half + 0.5, 0.01));
  kit.add(asphalt, band(track, -half, half, 0.035));
  for (const side of [-1, 1]) {
    kit.add(
      line,
      band(track, side * (half - 0.07), side * (half - 0.02), 0.045),
    );
    // Curbs on the inside of each bend and on the way out of it.
    const bent = (i: number) => Math.abs(track.bend[i]) > 0.12;
    const place: [number, number] =
      side > 0 ? [half, half + 0.2] : [-half - 0.2, -half];
    kit.add(
      curb,
      band(
        track,
        ...place,
        0.05,
        (i) => bent(i) && Math.floor(i / 3) % 2 === 0,
      ),
    );
    kit.add(
      line,
      band(
        track,
        ...place,
        0.05,
        (i) => bent(i) && Math.floor(i / 3) % 2 === 1,
      ),
    );
  }
  // The finish line in squares, and a gantry over it.
  const finish = 40;
  const { points, right, headings } = track;
  for (let i = 0; i < 10; i++) {
    for (let k = 0; k < 2; k++) {
      const at = points[finish]
        .clone()
        .addScaledVector(right[finish], (i - 4.5) * (ROAD / 10));
      kit.add(
        (i + k) % 2 ? line : materials.rubber,
        new THREE.PlaneGeometry(ROAD / 10, 0.14),
        [
          at.x + Math.sin(headings[finish]) * k * 0.14,
          0.05,
          at.z + Math.cos(headings[finish]) * k * 0.14,
        ],
        [-Math.PI / 2, 0, headings[finish]],
      );
    }
  }

  // A guard rail around the outside.
  for (let i = 0; i < STEPS; i += 6) {
    const out = (k: number): Triple => {
      const at = points[k % STEPS]
        .clone()
        .addScaledVector(right[k % STEPS], half + 0.62);
      return [at.x, 0.2, at.z];
    };
    const inner = (k: number): Triple => {
      const at = points[k % STEPS]
        .clone()
        .addScaledVector(right[k % STEPS], -half - 0.62);
      return [at.x, 0.2, at.z];
    };
    const outside = Math.hypot(...out(i)) > Math.hypot(...inner(i));
    const rail = outside ? out : inner;
    kit.rod(materials.steel, rail(i), rail(i + 6), 0.045, 5);
    const [x, , z] = rail(i);
    kit.rod(materials.gray, [x, 0, z], [x, 0.24, z], 0.025, 4);
  }

  // Squares around the buildings and the walkways between them.
  const pave = (x: number, z: number, w: number, d: number, y = 0.02) => {
    const shape = new THREE.PlaneGeometry(w, d);
    const uv = shape.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (uv.getX(i) * w) / 4, (uv.getY(i) * d) / 4);
    }
    kit.add(materials.paving, shape, [x, y, z], [-Math.PI / 2, 0, 0]);
  };
  for (const { x, z, w, d } of Object.values(SITES)) pave(x, z, w, d, 0.03);
  pave(0.7, -0.45, 23.6, 1.7);
  pave(-3.05, -0.6, 1.1, 14.4, 0.025);
  pave(4, 3, 1.1, 6, 0.025);
  // Lights let into the edges of the walkway.
  for (let x = -10.6; x <= 12; x += 0.9) {
    for (const z of [-1.24, 0.34]) {
      kit.box(materials.cool, [0.34, 0.02, 0.05], [x, 0.03, z]);
    }
  }

  const pools: [number, number, number][] = [];
  // Street lights along the walkways.
  for (let x = -9.5; x <= 12; x += 4.2) {
    const z = -1.45;
    kit.rod(materials.dark, [x, 0, z], [x, 1.25, z], 0.03, 6);
    kit.rod(materials.dark, [x, 1.25, z], [x, 1.27, z + 0.4], 0.025, 6);
    kit.box(materials.lamp, [0.09, 0.03, 0.3], [x, 1.22, z + 0.35]);
    pools.push([x, z + 0.4, 4.2]);
  }
  // Floodlights around the track.
  for (const [x, z] of [
    [-15, -10.6],
    [-1, -11.6],
    [13, -11.8],
    [17.4, -1.4],
    [17.2, -8],
    [-15.6, 2],
    [-14.4, 9.8],
  ]) {
    const turn = Math.atan2(-x, -z);
    kit.from([x, 0, z], turn);
    kit.rod(materials.gray, [0, 0, 0], [0, 4.6, 0], 0.07, 8);
    kit.box(materials.dark, [1.5, 0.62, 0.1], [0, 4.5, 0]);
    for (let i = 0; i < 8; i++) {
      kit.box(
        materials.lamp,
        [0.28, 0.2, 0.04],
        [((i % 4) - 1.5) * 0.35, 4.58 + Math.floor(i / 4) * 0.28, 0.07],
      );
    }
    kit.from();
    pools.push([x * 0.84, z * 0.84, 11]);
  }

  // The low wall the name stands on.
  kit.box(materials.dark, [20.4, 0.18, 0.9], [SIGN[0], 0, SIGN[2] + 0.15]);
  kit.box(materials.accent, [20.4, 0.03, 0.03], [SIGN[0], 0.1, SIGN[2] + 0.61]);
  pools.push([SIGN[0] - 5, SIGN[2] + 1.4, 8], [SIGN[0] + 5, SIGN[2] + 1.4, 8]);

  // Trucks that carry the cars to the races.
  for (const [i, x] of [-1.6, -0.3].entries()) {
    kit.from([x, 0, -6.4]);
    kit.box(
      i ? materials.white : materials.orange,
      [0.66, 0.82, 3],
      [0, 0.22, 0],
      0,
      0.03,
    );
    kit.box(
      i ? materials.orange : materials.white,
      [0.67, 0.16, 3.01],
      [0, 0.42, 0],
    );
    kit.box(materials.dark, [0.6, 0.12, 3.9], [0, 0.12, 0.4]);
    kit.box(
      i ? materials.orange : materials.white,
      [0.64, 0.7, 0.66],
      [0, 0.2, 2.05],
      0,
      0.08,
    );
    kit.box(materials.rubber, [0.58, 0.26, 0.04], [0, 0.55, 2.38]);
    for (const z of [-1.1, -0.75, -0.4, 1.3, 2.05]) {
      kit.add(
        materials.rubber,
        new THREE.CylinderGeometry(0.13, 0.13, 0.68, 14),
        [0, 0.13, z],
        [0, 0, Math.PI / 2],
      );
    }
  }
  kit.from();

  group.add(kit.build());
  group.add(
    lightPools(
      pools,
      new THREE.Color("#ffdcae").multiplyScalar(0.34 * light.lamps ** 2),
    ),
  );

  // Trees: a few between the buildings, and woods on the hills.
  const near: [number, number, number][] = [
    [-2.1, -5.8, 1.5],
    [-2.3, -3.2, 1.2],
    [-10.6, -1.9, 1.3],
    [-10.8, 6.6, 1.4],
    [-3.9, 6.7, 1.2],
    [-3.9, 0.8, 1],
    [-10.4, 0.5, 1.5],
    [4, 0.9, 1],
    [12.3, 0.7, 1.2],
    [12.7, 5.6, 0.8],
    [11.9, -7.8, 1.5],
    [-10.9, -7.4, 1.6],
    [-3.6, -7.7, 1.3],
    [2.2, -7.9, 1.1],
    [7.5, 0.7, 0.8],
    [3.8, 0.8, 0.9],
  ];
  const pines: number[][] = near
    .filter((_, i) => i % 2)
    .map(([x, z, size]) => [x, z, size * 1.6]);
  const crowns: number[][] = near
    .filter((_, i) => i % 2 === 0)
    .map(([x, z, size]) => [x, z, size * 1.15]);
  for (let i = 0; i < 2600 && pines.length < 1500; i++) {
    const turn = random() * Math.PI * 2;
    const away = FLAT - 1 + random() ** 1.6 * 120;
    const [x, z] = [Math.sin(turn) * away, Math.cos(turn) * away];
    // Woods stand together, and leave the view from the front open.
    if (wave(x * 1.7 + 9, z * 1.7) < -0.12) continue;
    if (x + z > 14 && away < 62) continue;
    const pine = random() < 0.86;
    (pine ? pines : crowns).push([
      x,
      z,
      (pine ? 1.5 : 1.1) + random() * (pine ? 1.4 : 0.7),
    ]);
  }
  for (const [spots, pointed, tone] of [
    [pines, true, snowy ? "#c9d6df" : "#4c7a5a"],
    [crowns, false, snowy ? "#d8e2ea" : "#7a9a4e"],
  ] as [number[][], boolean, string][]) {
    const shape = treeTop(random, pointed);
    const trees = new THREE.InstancedMesh(
      shape,
      new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95 }),
      spots.length,
    );
    const place = new THREE.Object3D();
    const color = new THREE.Color();
    spots.forEach(([x, z, size], i) => {
      place.position.set(x, heightAt(x, z) - size * 0.1, z);
      place.rotation.y = random() * 7;
      place.scale.set(size, size * (0.9 + random() * 0.3), size);
      place.updateMatrix();
      trees.setMatrixAt(i, place.matrix);
      trees.setColorAt(
        i,
        color.set(tone).multiplyScalar(0.75 + random() * 0.5),
      );
    });
    trees.castShadow = trees.receiveShadow = true;
    trees.frustumCulled = false;
    group.add(trees);
  }

  // Lights of the towns in the valley.
  const towns = new Float32Array(320 * 3);
  for (let i = 0; i < 320; i++) {
    const town = [
      [-95, -52],
      [-60, -98],
      [-128, -14],
      [-20, -120],
    ][i % 4];
    const x = town[0] + (random() + random() - 1) * 26;
    const z = town[1] + (random() + random() - 1) * 26;
    towns.set([x, heightAt(x, z) + 0.5, z], i * 3);
  }
  const dots = new THREE.BufferGeometry();
  dots.setAttribute("position", new THREE.BufferAttribute(towns, 3));
  group.add(
    new THREE.Points(
      dots,
      new THREE.PointsMaterial({
        color: new THREE.Color("#ffc98a").multiplyScalar(2.2 * light.lamps),
        size: 0.62,
        fog: false,
      }),
    ),
  );
  return { group, loop: buildLoop(track) };
}
