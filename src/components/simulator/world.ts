import * as THREE from "three";
import { SPONSOR_NAMES } from "@/data/sponsors";
import { createRng } from "@/sim/rng";
import { HALF_ROAD, type Lap, type Moment } from "./lap";

// The circuit as the simulator's screen shows it: road, curbs, walls, trees or
// buildings, and sky, all built from the lap.

type Place = "forest" | "city" | "desert";

interface Setting {
  place: Place;
  night: boolean;
}

const SETTINGS: Record<string, Setting> = {
  monaco: { place: "city", night: false },
  miami: { place: "city", night: false },
  azerbaijan: { place: "city", night: false },
  spain: { place: "city", night: false },
  singapore: { place: "city", night: true },
  "las-vegas": { place: "city", night: true },
  qatar: { place: "desert", night: true },
  "abu-dhabi": { place: "desert", night: true },
};

interface Palette {
  high: string;
  low: string;
  glow: string;
  sun: string;
  sunPower: number;
  fill: string;
  ground: string;
  fillPower: number;
  grass: string;
  verge: string;
  fog: number;
}

const DAY: Palette = {
  high: "#1c5fae",
  low: "#cfe0ea",
  glow: "#ffe2b0",
  sun: "#ffe3b8",
  sunPower: 3.6,
  fill: "#a9cdf2",
  ground: "#5d6a4c",
  fillPower: 1.25,
  grass: "#4b7a2c",
  verge: "#7d8288",
  fog: 0.0011,
};

const NIGHT: Palette = {
  high: "#03060f",
  low: "#1b2a4c",
  glow: "#5a4a78",
  sun: "#dfeaff",
  sunPower: 2.5,
  fill: "#7f9ccf",
  ground: "#20242c",
  fillPower: 0.8,
  grass: "#33502c",
  verge: "#5c626b",
  fog: 0.0016,
};

/** Gentle hills. Long waves, so that the road and the ground stay together. */
export function heightAt(x: number, z: number): number {
  return (
    4.5 * Math.sin(x / 190 + 1.3) * Math.cos(z / 230) +
    3 * Math.sin((x + z) / 310 + 0.4)
  );
}

type Side = (point: number) => number;

/** A strip that follows the road from one side offset to another. */
function strip(
  lap: Lap,
  from: Side,
  to: Side,
  {
    lift = 0,
    toLift = lift,
    repeat = 10,
    only = () => true,
    read: reading,
  }: {
    lift?: number | Side;
    toLift?: number | Side;
    /** Meters along the road that one picture covers. */
    repeat?: number;
    only?: (point: number) => boolean;
    /** For boards: whether their text runs with the cars or against them. */
    read?: 1 | -1;
  } = {},
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const pick = (value: number | Side, at: number) =>
    typeof value === "number" ? value : value(at);
  const span = lap.length / lap.count;
  for (let i = 0; i <= lap.count; i++) {
    const at = i % lap.count;
    for (const [side, high, u] of [
      [from(at), pick(lift, at), 0],
      [to(at), pick(toLift, at), 1],
    ]) {
      const x = lap.x[at] + lap.rightX[at] * side;
      const z = lap.z[at] + lap.rightZ[at] * side;
      positions.push(x, heightAt(x, z) + high, z);
      const along = (i * span) / repeat;
      if (reading) uvs.push(along * reading, u);
      else uvs.push(u, along);
    }
    if (i < lap.count && only(at) && only((at + 1) % lap.count)) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function picture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function speckle(
  pen: CanvasRenderingContext2D,
  random: () => number,
  count: number,
  tones: string[],
  size = 1.5,
) {
  const { width, height } = pen.canvas;
  for (let i = 0; i < count; i++) {
    pen.fillStyle = tones[Math.floor(random() * tones.length)];
    pen.fillRect(random() * width, random() * height, size, size);
  }
}

/** A picture of a wall with the sponsors' boards. */
function boards(accent: string, random: () => number) {
  return picture(2048, 64, (pen) => {
    const looks = [
      ["#eef1f4", "#10151d"],
      [accent, "#ffffff"],
      ["#10151d", "#eef1f4"],
      ["#1f6fd1", "#ffffff"],
    ];
    const wide = 2048 / 8;
    pen.textBaseline = "middle";
    pen.textAlign = "center";
    for (let i = 0; i < 8; i++) {
      const [fill, ink] = looks[i % looks.length];
      const name = SPONSOR_NAMES[Math.floor(random() * SPONSOR_NAMES.length)];
      pen.fillStyle = fill;
      pen.fillRect(i * wide, 0, wide + 1, 64);
      pen.fillStyle = ink;
      pen.font = "italic 900 40px Arial, sans-serif";
      pen.fillText(name.split(" ")[0].toUpperCase(), (i + 0.5) * wide, 34, 236);
    }
  });
}

function skyDome(palette: Palette, sun: THREE.Vector3, night: boolean) {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      high: { value: new THREE.Color(palette.high) },
      low: { value: new THREE.Color(palette.low) },
      glow: { value: new THREE.Color(palette.glow) },
      sun: { value: sun },
      night: { value: night ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 high, low, glow, sun;
      uniform float night;
      varying vec3 dir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      float cloud(vec2 p) {
        float sum = 0., size = .5;
        for (int i = 0; i < 5; i++) { sum += size * noise(p); p = p * 2.03 + 7.; size *= .5; }
        return sum;
      }
      void main() {
        vec3 d = normalize(dir);
        float rise = max(d.y, 0.);
        vec3 color = mix(low, high, pow(smoothstep(0., .55, rise), .6));
        float near = max(dot(d, sun), 0.);
        color += glow * (pow(near, 6.) * .3 + pow(near, 60.) * .5) * (1. - night * .7);
        color += vec3(1., .95, .85) * smoothstep(.9992, .9996, near) * 9. * (1. - night);
        vec2 p = d.xz / (rise + .12) * 1.1;
        float c = smoothstep(.5, .82, cloud(p)) * smoothstep(.02, .2, rise);
        color = mix(color, mix(vec3(1.02, .98, .94), low * .7, night), c * mix(.8, .5, night));
        float star = step(.9982, hash(floor(d.xz / (rise + .3) * 260.)));
        color += star * night * .6 * smoothstep(.1, .4, rise);
        gl_FragColor = vec4(color, 1.);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 24), material);
  dome.frustumCulled = false;
  return dome;
}

interface Spot {
  x: number;
  z: number;
  /** Turned around the upright axis. */
  turn: number;
  size: [number, number, number];
  color?: THREE.Color;
  /** Above the ground. */
  lift?: number;
}

function scatter(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  spots: Spot[],
  shadow = true,
): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const place = new THREE.Object3D();
  spots.forEach((spot, i) => {
    place.position.set(
      spot.x,
      heightAt(spot.x, spot.z) + (spot.lift ?? 0),
      spot.z,
    );
    place.rotation.set(0, spot.turn, 0);
    place.scale.set(...spot.size);
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
    if (spot.color) mesh.setColorAt(i, spot.color);
  });
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  // The instances lie all around the lap.
  mesh.frustumCulled = false;
  return mesh;
}

/** A tree of three rough, faceted tiers or one rough crown. */
export function treeTop(random: () => number, pointed: boolean) {
  const parts = pointed
    ? [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const cone = new THREE.ConeGeometry(0.3 * (1 - i / 8.5), 0.26, 16, 1);
        const points = cone.getAttribute("position");
        // Every second corner hangs lower and sticks out, like a branch.
        for (let k = 0; k < points.count; k++) {
          const around = Math.atan2(points.getX(k), points.getZ(k));
          const branch = Math.round((around / Math.PI) * 8 + 8) % 2;
          if (points.getY(k) > 0 || branch) continue;
          points.setXYZ(
            k,
            points.getX(k) * 0.66,
            points.getY(k) + 0.05,
            points.getZ(k) * 0.66,
          );
        }
        cone.rotateY(i * 1.3);
        cone.translate(0, 0.24 + i * 0.108, 0);
        return cone;
      })
    : [0, 1, 2, 3, 4, 5, 6].map((i) => {
        const ball = new THREE.IcosahedronGeometry(0.2 + random() * 0.09, 2);
        ball.translate(
          Math.cos(i * 2.4) * 0.07 * Math.sqrt(i) * 1.5,
          0.55 + ((i * 3) % 7) * 0.05,
          Math.sin(i * 2.4) * 0.07 * Math.sqrt(i) * 1.5,
        );
        return ball;
      });
  const positions: number[] = [];
  for (const part of parts) {
    const flat = part.index ? part.toNonIndexed() : part;
    positions.push(...flat.getAttribute("position").array);
  }
  // The same corner moves the same way in every face, so no gaps open.
  const shake = (value: number, seed: number) =>
    Math.sin(value * 91.7 + seed * 47.3) * 0.035;
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = positions.slice(i, i + 3);
    positions[i] += shake(x + y * 2 + z, 1);
    positions[i + 1] += shake(x * 2 - y + z, 2);
    positions[i + 2] += shake(x - y + z * 2, 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.computeVertexNormals();
  return geometry;
}

/** A racing car from behind, which is all the driver gets to see. */
function buildRival(): THREE.Group {
  const car = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({
    color: "#1f6fd1",
    roughness: 0.3,
  });
  const dark = new THREE.MeshStandardMaterial({
    color: "#14171c",
    roughness: 0.5,
  });
  const rubber = new THREE.MeshStandardMaterial({
    color: "#17181a",
    roughness: 0.9,
  });
  const band = new THREE.MeshBasicMaterial({ color: "#ffc53d" });
  const part = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    car.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) =>
    new THREE.BoxGeometry(w, h, d);
  part(box(1.5, 0.05, 3.5), dark, 0, 0.08, 0.1);
  /** A body part that narrows from front to back. */
  const wedge = (
    front: [number, number],
    back: [number, number],
    long: number,
  ) => {
    const geometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 24, 6);
    geometry.rotateX(Math.PI / 2);
    const points = geometry.getAttribute("position");
    for (let i = 0; i < points.count; i++) {
      const share = points.getZ(i) + 0.5;
      points.setXYZ(
        i,
        points.getX(i) * (front[0] + (back[0] - front[0]) * share),
        points.getY(i) * (front[1] + (back[1] - front[1]) * share),
        points.getZ(i) * long,
      );
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  part(wedge([0.25, 0.2], [0.85, 0.6], 2.4), paint, 0, 0.42, -1.5);
  part(wedge([0.85, 0.75], [0.3, 0.3], 2.3), paint, 0, 0.45, 0.8);
  part(wedge([0.36, 0.5], [0.1, 0.2], 1.5), paint, 0, 0.82, 0.55);
  for (const side of [-1, 1]) {
    part(wedge([0.6, 0.5], [0.2, 0.2], 1.9), paint, side * 0.48, 0.36, 0.55);
    for (const [z, wide, high] of [
      [1.72, 0.4, 0.36],
      [-1.75, 0.31, 0.355],
    ]) {
      const tire = new THREE.CylinderGeometry(high, high, wide, 40);
      tire.rotateZ(Math.PI / 2);
      part(tire, rubber, side * (1 - wide / 2), high, z);
      const mark = new THREE.TorusGeometry(high * 0.82, 0.012, 6, 40);
      mark.rotateY(Math.PI / 2);
      part(mark, band, side * (1 - wide - 0.002), high, z);
      const arm = part(box(0.75, 0.03, 0.06), dark, side * 0.45, 0.36, z);
      arm.rotation.z = side * 0.08;
    }
    part(box(0.03, 0.55, 0.55), paint, side * 0.48, 0.68, 2.05);
  }
  part(box(0.95, 0.03, 0.3), dark, 0, 0.9, 2.05);
  part(box(0.95, 0.16, 0.03), paint, 0, 0.87, 2.2);
  part(box(0.95, 0.03, 0.2), dark, 0, 0.5, 2.1);
  part(box(1.9, 0.04, 0.4), paint, 0, 0.14, -2.5);
  part(box(1.1, 0.22, 0.3), dark, 0, 0.2, 1.9);
  part(
    box(0.09, 0.13, 0.03),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#ff1a12").multiplyScalar(5),
    }),
    0,
    0.36,
    2.16,
  ).name = "light";
  return car;
}

export interface World {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  sunFrom: THREE.Vector3;
  sky: THREE.Object3D;
  /** Places the car ahead, whose rear light blinks under braking. */
  chase: (rival: Moment, clock: number) => void;
  dispose: () => void;
}

export function buildWorld(lap: Lap, trackId: string, accent: string): World {
  const { place, night } = SETTINGS[trackId] ?? {
    place: "forest",
    night: false,
  };
  const palette: Palette = {
    ...(night ? NIGHT : DAY),
    ...(place === "desert" ? { grass: night ? "#5d5038" : "#b39a68" } : {}),
  };
  const random = createRng(
    [...trackId].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7) >>>
      0,
  );
  const scene = new THREE.Scene();
  const { count } = lap;
  const span = lap.length / count;
  const city = place === "city";

  scene.fog = new THREE.FogExp2(palette.low, palette.fog);
  const sunFrom = new THREE.Vector3(0.55, night ? 0.9 : 0.42, -0.6).normalize();
  const sky = skyDome(palette, sunFrom, night);
  scene.add(sky);

  const sun = new THREE.DirectionalLight(palette.sun, palette.sunPower);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -75;
  sun.shadow.camera.right = sun.shadow.camera.top = 75;
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.08;
  scene.add(sun, sun.target);
  scene.add(
    new THREE.HemisphereLight(palette.fill, palette.ground, palette.fillPower),
  );

  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    { cast = false, receive = true } = {},
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };

  // How far each side stays clear. Inside a bend, never past its center.
  const room = (side: 1 | -1) => {
    const width = new Float64Array(count);
    for (let i = 0; i < count; i++) {
      const bend = lap.bend[i] * side;
      const base = city ? 1.8 : 9;
      const outside = Math.min(city ? 4 : 13, Math.max(0, -bend) * 900);
      const limit = bend > 0 ? 0.75 / bend - HALF_ROAD : Infinity;
      width[i] = Math.max(0.8, Math.min(base + outside, limit));
    }
    for (let pass = 0; pass < 10; pass++) {
      for (let i = 0; i < count; i++) {
        const around =
          (width[(i + count - 1) % count] + width[(i + 1) % count]) / 2;
        width[i] = Math.min(width[i], (width[i] + around) / 2);
      }
    }
    return width;
  };
  const clear = { 1: room(1), [-1]: room(-1) } as Record<1 | -1, Float64Array>;

  /** True when a spot is this far from every part of the road but `near`. */
  const free = (x: number, z: number, gap: number, near = -1, reach = 0) => {
    for (let i = 0; i < count; i += 2) {
      const apart = Math.abs(i - near);
      if (near >= 0 && Math.min(apart, count - apart) < reach) continue;
      if ((lap.x[i] - x) ** 2 + (lap.z[i] - z) ** 2 < gap * gap) return false;
    }
    return true;
  };
  const spotAt = (point: number, side: number) => {
    const i = ((Math.round(point) % count) + count) % count;
    return {
      i,
      x: lap.x[i] + lap.rightX[i] * side,
      z: lap.z[i] + lap.rightZ[i] * side,
      /** Turns a model's front, which looks down -z, along the road. */
      turn: Math.atan2(-lap.rightZ[i], lap.rightX[i]) + 0,
    };
  };

  // Ground.
  const bounds = new THREE.Box2();
  for (let i = 0; i < count; i++) {
    bounds.expandByPoint(new THREE.Vector2(lap.x[i], lap.z[i]));
  }
  bounds.expandByScalar(900);
  const size = bounds.getSize(new THREE.Vector2());
  const center = bounds.getCenter(new THREE.Vector2());
  const ground = new THREE.PlaneGeometry(
    size.x,
    size.y,
    Math.ceil(size.x / 24),
    Math.ceil(size.y / 24),
  );
  ground.rotateX(-Math.PI / 2);
  ground.translate(center.x, 0, center.y);
  const spots = ground.getAttribute("position");
  const groundUv = ground.getAttribute("uv");
  for (let i = 0; i < spots.count; i++) {
    const x = spots.getX(i);
    const z = spots.getZ(i);
    spots.setY(i, heightAt(x, z) - 0.16);
    groundUv.setXY(i, x / 18, z / 18);
  }
  ground.computeVertexNormals();
  const turf = picture(256, 256, (pen) => {
    pen.fillStyle = city ? "#70757c" : palette.grass;
    pen.fillRect(0, 0, 256, 256);
    speckle(pen, random, 9000, ["#0000001c", "#ffffff12", "#0000002b"], 2);
  });
  add(ground, new THREE.MeshLambertMaterial({ map: turf }));

  // Mown stripes next to the road, or paving in a city.
  const band = (side: 1 | -1) =>
    strip(
      lap,
      side === 1 ? () => HALF_ROAD - 0.2 : (i) => -HALF_ROAD - clear[-1][i],
      side === 1 ? (i) => HALF_ROAD + clear[1][i] : () => -HALF_ROAD + 0.2,
      { lift: -0.05, repeat: 24 },
    );
  const verge = new THREE.MeshLambertMaterial({
    map: picture(256, 256, (pen) => {
      pen.fillStyle = city ? palette.verge : palette.grass;
      pen.fillRect(0, 0, 256, 256);
      if (!city) {
        pen.fillStyle = "#ffffff14";
        pen.fillRect(0, 0, 256, 128);
      }
      speckle(pen, random, 7000, ["#00000020", "#ffffff14"], 2);
    }),
  });
  add(band(1), verge);
  add(band(-1), verge);
  if (!city) {
    // Paved run-off on the outside of the bends.
    const paved = new THREE.MeshLambertMaterial({
      map: picture(128, 256, (pen) => {
        pen.fillStyle = "#8b9097";
        pen.fillRect(0, 0, 128, 256);
        speckle(pen, random, 3000, ["#00000022", "#ffffff18"]);
        pen.fillStyle = accent;
        pen.fillRect(0, 0, 128, 40);
        pen.fillStyle = "#e9edf1";
        pen.fillRect(0, 40, 128, 14);
      }),
    });
    for (const side of [1, -1] as const) {
      const edge: Side = () => side * (HALF_ROAD + 0.1);
      const far: Side = (i) =>
        side * (HALF_ROAD + Math.max(0.2, clear[side][i] - 2.5));
      const only = (i: number) => lap.bend[i] * side < -0.0035;
      add(
        strip(lap, side === 1 ? edge : far, side === 1 ? far : edge, {
          lift: -0.02,
          repeat: 15,
          only,
        }),
        paved,
      );
    }
  }

  // Road, with the darker line the cars have rubbed in.
  const asphalt = picture(512, 1024, (pen) => {
    pen.fillStyle = night ? "#50545b" : "#4c4f55";
    pen.fillRect(0, 0, 512, 1024);
    speckle(pen, random, 60000, ["#00000030", "#ffffff14", "#00000022"]);
    for (let i = 0; i < 26; i++) {
      pen.fillStyle = random() > 0.5 ? "#0000000c" : "#ffffff08";
      pen.fillRect(random() * 512, 0, 8 + random() * 50, 1024);
    }
    // A seam in the asphalt, which shows the speed.
    pen.fillStyle = "#00000030";
    pen.fillRect(0, 300, 512, 3);
    pen.fillRect(0, 810, 250, 3);
    pen.fillStyle = "#f3f5f7";
    pen.fillRect(9, 0, 8, 1024);
    pen.fillRect(495, 0, 8, 1024);
  });
  const roadMaterial = new THREE.MeshStandardMaterial({
    map: asphalt,
    roughness: night ? 0.55 : 0.8,
  });
  add(
    strip(
      lap,
      () => -HALF_ROAD,
      () => HALF_ROAD,
      { lift: 0, repeat: 24 },
    ),
    roadMaterial,
  );
  const rubber = picture(128, 16, (pen) => {
    const fade = pen.createLinearGradient(0, 0, 128, 0);
    for (const [stop, strength] of [
      [0, 0],
      [0.2, 0.5],
      [0.36, 0.75],
      [0.5, 0.35],
      [0.64, 0.75],
      [0.8, 0.5],
      [1, 0],
    ]) {
      fade.addColorStop(stop, `rgba(12,13,16,${strength})`);
    }
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 128, 16);
  });
  add(
    strip(
      lap,
      (i) => lap.line[i] - 1.5,
      (i) => lap.line[i] + 1.5,
      { lift: 0.012 },
    ),
    new THREE.MeshLambertMaterial({
      map: rubber,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );

  // Curbs, where the road bends.
  const curbs = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: picture(8, 128, (pen) => {
      pen.fillStyle = "#f4f6f8";
      pen.fillRect(0, 0, 8, 128);
      pen.fillStyle = "#d8232a";
      pen.fillRect(0, 0, 8, 64);
    }),
  });
  const bent = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    if (Math.abs(lap.bend[i]) < 0.0035) continue;
    for (let k = -4; k <= 4; k++) bent[(i + k + count) % count] = 1;
  }
  const curbed = (i: number) => bent[i] === 1;
  add(
    strip(
      lap,
      () => HALF_ROAD - 0.15,
      () => HALF_ROAD + 1.15,
      { lift: 0.02, toLift: 0.09, repeat: 2.6, only: curbed },
    ),
    curbs,
  );
  add(
    strip(
      lap,
      () => -HALF_ROAD - 1.15,
      () => -HALF_ROAD + 0.15,
      { lift: 0.09, toLift: 0.02, repeat: 2.6, only: curbed },
    ),
    curbs,
  );

  // Walls and the fence above them.
  const wallMaterial = new THREE.MeshLambertMaterial({
    map: boards(accent, random),
    side: THREE.DoubleSide,
  });
  const fence = new THREE.MeshLambertMaterial({
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    map: picture(128, 128, (pen) => {
      pen.strokeStyle = "#b9c2cc";
      pen.lineWidth = 2;
      for (let i = 0; i <= 128; i += 16) {
        pen.beginPath();
        pen.moveTo(i, 0);
        pen.lineTo(i, 128);
        pen.moveTo(0, i);
        pen.lineTo(128, i);
        pen.stroke();
      }
    }),
  });
  const posts: Spot[] = [];
  const steel = new THREE.Color("#8d97a3");
  for (const side of [1, -1] as const) {
    const edge: Side = (i) => side * (HALF_ROAD + clear[side][i]);
    const open = new Uint8Array(count);
    for (let i = 0; i < count; i++) {
      const spot = spotAt(i, edge(i));
      open[i] = free(spot.x, spot.z, HALF_ROAD + 1.5, i, 12) ? 1 : 0;
    }
    const only = (i: number) => open[i] === 1;
    add(
      strip(lap, edge, edge, {
        lift: 0,
        toLift: 1.1,
        repeat: 44,
        only,
        read: side === 1 ? -1 : 1,
      }),
      wallMaterial,
      { cast: true },
    );
    add(
      strip(lap, edge, edge, { lift: 1.05, toLift: 3.7, repeat: 2.6, only }),
      fence,
      { receive: false },
    );
    for (let i = 0; i < count; i += 2) {
      if (!only(i)) continue;
      const spot = spotAt(i, edge(i) + side * 0.12);
      posts.push({ ...spot, size: [0.09, 3.8, 0.09], color: steel });
    }
  }
  const block = new THREE.BoxGeometry(1, 1, 1);
  block.translate(0, 0.5, 0);
  const plain = new THREE.MeshLambertMaterial();
  scene.add(scatter(block, plain, posts));

  // Boards that count down to the heavy braking.
  const signs: Spot[] = [];
  for (let i = 0; i < count; i++) {
    const braking =
      lap.speed[i] > lap.speed[(i + 6) % count] + 6 &&
      lap.speed[i] >= lap.speed[(i + count - 2) % count] - 0.2 &&
      lap.speed[i] > 62;
    if (!braking) continue;
    const side = lap.bend[(i + 30) % count] > 0 ? -1 : 1;
    for (const meters of [150, 100, 50]) {
      const at = i - meters / span + 12;
      const near = ((Math.round(at) % count) + count) % count;
      const spot = spotAt(at, side * (HALF_ROAD + clear[side][near] - 0.35));
      for (let k = 0; k < meters / 50; k++) {
        signs.push({
          ...spot,
          size: [0.9, 0.22, 0.08],
          lift: 1.2 + k * 0.34,
          color: new THREE.Color("#ffffff"),
        });
      }
      signs.push({
        ...spot,
        size: [1.15, 1.25, 0.05],
        lift: 1.1,
        color: new THREE.Color("#10151d"),
      });
    }
    i += 30;
  }
  scene.add(scatter(block, plain, signs));

  // Floodlights.
  if (night || city) {
    const poles: Spot[] = [];
    const lamps: Spot[] = [];
    for (let i = 0; i < count; i += 11) {
      const side = (i / 11) % 2 ? 1 : -1;
      const out = side * (HALF_ROAD + clear[side][i] + 1.2);
      const spot = spotAt(i, out);
      if (!free(spot.x, spot.z, HALF_ROAD + 1, i, 10)) continue;
      poles.push({ ...spot, size: [0.22, 13, 0.22], color: steel });
      lamps.push({ ...spot, size: [3.2, 0.5, 0.9], lift: 12.8 });
    }
    scene.add(scatter(block, plain, poles));
    const lamp = new THREE.MeshBasicMaterial({
      color: new THREE.Color("#f2f7ff").multiplyScalar(night ? 7 : 1),
    });
    scene.add(scatter(block, lamp, lamps, false));
  }

  // Grandstands on the straights, and always by the finish line.
  const crowd = picture(512, 256, (pen) => {
    pen.fillStyle = "#3a4048";
    pen.fillRect(0, 0, 512, 256);
    const shirts = [accent, accent, "#e9edf1", "#1f6fd1", "#d8232a", "#ffc53d"];
    for (let row = 0; row < 16; row++) {
      for (let seat = 0; seat < 64; seat++) {
        if (random() < 0.14) continue;
        const x = seat * 8 + 1;
        const y = row * 16 + 2;
        pen.fillStyle = shirts[Math.floor(random() * shirts.length)];
        pen.fillRect(x, y + 5, 6, 9);
        pen.fillStyle = ["#e5b899", "#8a5a3c", "#c98f6b"][
          Math.floor(random() * 3)
        ];
        pen.fillRect(x + 1.5, y, 3, 5);
      }
    }
  });
  const stands: Spot[] = [];
  let last = -100;
  for (let i = 4; i < count; i++) {
    const straight = Math.abs(lap.bend[i]) < 0.0012;
    const wanted = i < 60 || i > count - 60 || (straight && random() < 0.05);
    if (!straight || !wanted || i - last < 11) continue;
    for (const side of [1, -1] as const) {
      if (side === -1 && random() < 0.5) continue;
      const spot = spotAt(i, side * (HALF_ROAD + clear[side][i] + 9));
      if (!free(spot.x, spot.z, HALF_ROAD + 14, i, 10)) continue;
      stands.push({
        ...spot,
        turn: spot.turn + (side === 1 ? 0 : Math.PI),
        size: [1, 1, 1],
      });
    }
    last = i;
  }
  const slope = new THREE.PlaneGeometry(40, 15);
  slope.rotateX(-0.56);
  slope.rotateY(-Math.PI / 2);
  slope.translate(0, 6, 0);
  scene.add(
    scatter(slope, new THREE.MeshLambertMaterial({ map: crowd }), stands),
  );
  const shell = (
    width: number,
    height: number,
    depth: number,
    at: [number, number, number],
    color: string,
  ) => {
    const box = new THREE.BoxGeometry(width, height, depth);
    box.translate(...at);
    return scatter(box, new THREE.MeshLambertMaterial({ color }), stands);
  };
  scene.add(
    shell(0.6, 14, 41, [7, 6, 0], "#c7ced6"),
    shell(15, 0.35, 42, [0, 13, 0], "#e9edf1"),
    shell(0.3, 1, 42, [-7.4, 12.8, 0], accent),
    shell(0.6, 2.2, 41, [-6.6, 0.9, 0], "#2a313b"),
  );

  // The gantry over the finish line, its checkered line and the grid.
  const line = spotAt(0, 0);
  const gantry = new THREE.Group();
  gantry.position.set(line.x, heightAt(line.x, line.z), line.z);
  gantry.rotation.y = line.turn;
  const beam = (
    w: number,
    h: number,
    d: number,
    at: [number, number, number],
    material: THREE.Material,
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(...at);
    mesh.castShadow = true;
    gantry.add(mesh);
  };
  const dark = new THREE.MeshLambertMaterial({ color: "#151a22" });
  const bright = new THREE.MeshLambertMaterial({ color: accent });
  const reach = HALF_ROAD + Math.min(clear[1][0], clear[-1][0]) - 0.4;
  beam(reach * 2, 1.5, 0.7, [0, 7, 0], dark);
  beam(reach * 2, 0.25, 0.75, [0, 7.9, 0], bright);
  beam(0.5, 7, 0.5, [-reach, 3.5, 0], dark);
  beam(0.5, 7, 0.5, [reach, 3.5, 0], dark);
  const red = new THREE.MeshBasicMaterial({
    color: new THREE.Color("#ff2a1f").multiplyScalar(3),
  });
  for (let i = -2; i <= 2; i++) beam(0.5, 0.5, 0.2, [i * 1.3, 7, 0.4], red);
  const check = new THREE.Mesh(
    new THREE.PlaneGeometry(HALF_ROAD * 2 - 0.6, 1.6),
    new THREE.MeshLambertMaterial({
      map: picture(256, 32, (pen) => {
        for (let i = 0; i < 64; i++) {
          pen.fillStyle = (i + (i >> 5)) % 2 ? "#10151d" : "#f3f5f7";
          pen.fillRect((i % 32) * 8, (i >> 5) * 16, 8, 16);
        }
      }),
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }),
  );
  check.rotation.x = -Math.PI / 2;
  check.position.y = 0.03;
  gantry.add(check);
  scene.add(gantry);

  // Trees, or towers in a city.
  const spread = (wanted: number, near: number, far: number, gap: number) => {
    const found: Spot[] = [];
    for (let i = 0; i < wanted; i++) {
      const at = Math.floor(random() * count);
      const side = random() < 0.5 ? 1 : -1;
      const out =
        HALF_ROAD + clear[side][at] + near + random() ** 2 * (far - near);
      const spot = spotAt(at, side * out);
      if (!free(spot.x, spot.z, gap + 5)) continue;
      const inStand = stands.some(
        (stand) => (stand.x - spot.x) ** 2 + (stand.z - spot.z) ** 2 < 26 ** 2,
      );
      if (!inStand) found.push({ ...spot, size: [1, 1, 1] });
    }
    return found;
  };
  if (city) {
    const windows = picture(256, 512, (pen) => {
      pen.fillStyle = night ? "#131924" : "#aab4be";
      pen.fillRect(0, 0, 256, 512);
      for (let y = 8; y < 512; y += 20) {
        for (let x = 6; x < 256; x += 20) {
          const lit = random() < (night ? 0.45 : 0.1);
          pen.fillStyle = night
            ? lit
              ? ["#ffd28a", "#fff0cf", "#9fc8ff"][Math.floor(random() * 3)]
              : "#0a0e16"
            : lit
              ? "#dcebf5"
              : "#4e6376";
          pen.fillRect(x, y, 14, 12);
        }
      }
    });
    const towers = spread(900, 12, 260, 24).map((spot) => {
      const wide = 12 + random() * 16;
      return {
        ...spot,
        size: [
          wide,
          14 + random() ** 2 * 75,
          wide * (0.7 + random() * 0.5),
        ] as [number, number, number],
        color: new THREE.Color().setHSL(
          0.07 + random() * 0.05,
          night ? 0 : 0.25,
          0.75 + random() * 0.25,
        ),
      };
    });
    scene.add(
      scatter(
        block,
        new THREE.MeshLambertMaterial({
          map: windows,
          ...(night
            ? {
                emissiveMap: windows,
                emissive: new THREE.Color("#ffffff"),
                emissiveIntensity: 1.1,
              }
            : {}),
        }),
        towers,
      ),
    );
  }
  const trees = spread(
    city ? 500 : place === "desert" ? 400 : 7500,
    city ? 2 : 5,
    city ? 20 : 220,
    city ? 9 : 15,
  );
  const pointed = ["austria", "belgium", "canada", "japan", "italy"].includes(
    trackId,
  );
  const crowns = trees.map((spot) => {
    const tall = (pointed ? 10 : 7) + random() * (city ? 2 : 8);
    const wide = tall * (0.75 + random() * 0.35);
    return {
      ...spot,
      turn: random() * 6,
      size: [wide, tall, wide] as [number, number, number],
      color: new THREE.Color().setHSL(
        0.22 + random() * 0.09,
        0.45,
        (night ? 0.07 : 0.085) + random() * 0.075,
      ),
    };
  });
  const trunk = new THREE.CylinderGeometry(0.02, 0.035, 0.6, 6);
  trunk.translate(0, 0.3, 0);
  scene.add(
    scatter(
      treeTop(random, pointed),
      new THREE.MeshLambertMaterial({ flatShading: true }),
      crowns,
    ),
    scatter(
      trunk,
      new THREE.MeshLambertMaterial({ color: "#4b382a" }),
      crowns.map((spot) => ({ ...spot, color: undefined })),
    ),
  );

  const rival = buildRival();
  scene.add(rival);
  const lamp = rival.getObjectByName("light")!;

  return {
    scene,
    sun,
    sunFrom,
    sky,
    chase: (moment, clock) => {
      const ahead = heightAt(
        moment.x + moment.alongX * 2,
        moment.z + moment.alongZ * 2,
      );
      const here = heightAt(moment.x, moment.z);
      rival.position.set(moment.x, here, moment.z);
      rival.rotation.set(
        Math.atan2(ahead - here, 2),
        Math.atan2(-moment.alongX, -moment.alongZ),
        0,
        "YXZ",
      );
      lamp.visible = moment.push > -6 || Math.sin(clock * 28) > 0;
    },
    dispose: () => {
      scene.traverse((item) => {
        if (!(item instanceof THREE.Mesh)) return;
        item.geometry.dispose();
        for (const material of [item.material].flat() as THREE.Material[]) {
          for (const value of Object.values(material)) {
            if (value instanceof THREE.Texture) value.dispose();
          }
          material.dispose();
        }
        if (item instanceof THREE.InstancedMesh) item.dispose();
      });
      sun.shadow.dispose();
    },
  };
}
