import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Moment } from "./lap";
import type { Screen } from "./screen";

// The moving rig: six legs, the cockpit of a racing car on top, and the driver.
// Everything looks toward -z, where the middle of the screen is.

type Triple = [number, number, number];

/** Height of the cockpit's floor above the room's when the rig rests. */
const DECK = 0.78;

/** A surface from a function of two numbers between 0 and 1. */
function surface(
  place: (u: number, v: number) => Triple,
  across: number,
  down: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++) {
    for (let i = 0; i <= across; i++) {
      positions.push(...place(i / across, j / down));
      uvs.push(i / across, j / down);
      if (i === across || j === down) continue;
      const a = j * (across + 1) + i;
      const b = a + across + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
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

// Slices of the cockpit from the nose to the back: where, half the width, the
// underside, the top, and how far the top is open for the driver (in radians).
const SLICES: [number, number, number, number, number][] = [
  [-2.12, 0.06, 0.2, 0.29, 0],
  [-2.05, 0.11, 0.17, 0.33, 0],
  [-1.7, 0.16, 0.13, 0.42, 0],
  [-1.3, 0.215, 0.09, 0.52, 0],
  [-0.95, 0.27, 0.06, 0.6, 0],
  [-0.68, 0.315, 0.05, 0.655, 0],
  [-0.56, 0.335, 0.045, 0.67, 0.5],
  [-0.4, 0.36, 0.04, 0.675, 0.86],
  [-0.05, 0.4, 0.035, 0.69, 0.98],
  [0.25, 0.42, 0.035, 0.73, 0.98],
  [0.42, 0.42, 0.04, 0.77, 0.8],
  [0.52, 0.415, 0.045, 0.79, 0],
  [0.8, 0.37, 0.06, 0.78, 0],
  [1.15, 0.27, 0.09, 0.7, 0],
];

function sliceAt(share: number): number[] {
  const at = share * (SLICES.length - 1);
  const i = Math.min(SLICES.length - 2, Math.floor(at));
  const t = at - i;
  const points = [
    SLICES[Math.max(0, i - 1)],
    SLICES[i],
    SLICES[i + 1],
    SLICES[Math.min(SLICES.length - 1, i + 2)],
  ];
  return points[1].map((value, k) => {
    const [a, b, c, d] = points.map((slice) => slice[k]);
    // The opening has no business overshooting; the rest runs smoothly.
    if (k === 4) return b + (c - b) * t * t * (3 - 2 * t);
    return (
      value +
      (t *
        (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) /
        2
    );
  });
}

const bulge = (value: number, power: number) =>
  Math.sign(value) * Math.abs(value) ** power;

/** A point of the cockpit's skin; `inset` moves it inward for the lining. */
function skin(along: number, around: number, inset = 0): Triple {
  const [z, half, bottom, top, open] = sliceAt(along);
  const angle = open + around * (Math.PI * 2 - open * 2);
  const middle = (top + bottom) / 2;
  const tall = (top - bottom) / 2 - inset;
  return [
    (half - inset) * bulge(Math.sin(angle), 0.72),
    middle + tall * bulge(Math.cos(angle), 0.72),
    z,
  ];
}

/** Paint for the cockpit: the picture runs along it, with the nose at v 0. */
function paint(accent: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 2048;
  const pen = canvas.getContext("2d")!;
  // The canvas has v 1, the back, at its top.
  const y = (along: number) => 2048 * (1 - along);
  const fill = (color: string, points: [number, number][]) => {
    pen.fillStyle = color;
    pen.beginPath();
    points.forEach(([u, v], i) =>
      i ? pen.lineTo(u * 1024, y(v)) : pen.moveTo(u * 1024, y(v)),
    );
    pen.fill();
  };
  pen.fillStyle = accent;
  pen.fillRect(0, 0, 1024, 2048);
  // Both sides get the same shapes, mirrored around the underside at u 0.5.
  for (const side of [(u: number) => u, (u: number) => 1 - u]) {
    const shape = (color: string, points: [number, number][]) =>
      fill(
        color,
        points.map(([u, v]) => [side(u), v]),
      );
    shape("#0d1118", [
      [0.5, 0],
      [0.33, 0],
      [0.33, 0.55],
      [0.2, 0.84],
      [0.17, 1],
      [0.5, 1],
    ]);
    shape("#f3f6f9", [
      [0.33, 0],
      [0.308, 0],
      [0.308, 0.55],
      [0.175, 0.84],
      [0.145, 1],
      [0.17, 1],
      [0.2, 0.84],
      [0.33, 0.55],
    ]);
  }
  // White tip.
  pen.fillStyle = "#f3f6f9";
  pen.fillRect(0, y(0.1), 1024, 2048 * 0.1);
  pen.fillStyle = "#0d1118";
  pen.fillRect(0, y(0.115), 1024, 2048 * 0.015);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A helmet point: around from the front (0), up from the middle, in radians. */
function helmetAt(around: number, rise: number, grow = 1): Triple {
  const side = Math.sin(around) * Math.cos(rise);
  const front = Math.cos(around) * Math.cos(rise);
  const high = Math.sin(rise);
  // A chin bar in front, and a neck that is cut off flat.
  const chin =
    high < 0 ? Math.max(0, front) ** 2 * Math.min(1, -high * 3) * 0.028 : 0;
  return [
    side * 0.128 * grow,
    Math.max(high * 0.143, -0.118) * grow,
    -(front * (front > 0 ? 0.158 : 0.15) + chin) * grow,
  ];
}

function helmetPaint(accent: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#f3f6f9";
  pen.fillRect(0, 0, 1024, 512);
  // u 0.5 is the front; v 1, the crown, is at the top of the canvas.
  pen.fillStyle = accent;
  pen.fillRect(0, 0, 1024, 92);
  for (const flip of [1, -1]) {
    const line = (color: string, points: [number, number][]) => {
      pen.fillStyle = color;
      pen.beginPath();
      points.forEach(([x, at], i) => {
        const place = 512 + flip * x;
        if (i) pen.lineTo(place, at);
        else pen.moveTo(place, at);
      });
      pen.fill();
    };
    line(accent, [
      [512, 230],
      [300, 300],
      [150, 400],
      [150, 512],
      [512, 512],
    ]);
    line("#10151d", [
      [512, 190],
      [290, 268],
      [130, 392],
      [150, 402],
      [300, 302],
      [512, 232],
    ]);
    line("#10151d", [
      [512, 92],
      [0, 92],
      [0, 112],
      [512, 112],
    ]);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Stretches a part of length 1, which points up, between two places. */
function stretch(part: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3) {
  const way = to.clone().sub(from);
  const size = way.length();
  part.position.copy(from);
  part.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    way.divideScalar(size),
  );
  part.scale.set(1, size, 1);
}

function rod(top: number, bottom: number, sides = 20) {
  const geometry = new THREE.CylinderGeometry(top, bottom, 1, sides);
  geometry.translate(0, 0.5, 0);
  return geometry;
}

type Light = Screen["light"];

const put = (
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  at: Triple = [0, 0, 0],
  turn: Triple = [0, 0, 0],
) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
};

const box = (w: number, h: number, d: number, round = 0.02) =>
  new RoundedBoxGeometry(w, h, d, 4, round);

/** A helmet with its visor, around the middle of the head. */
export function buildHead(accent: string, light: Light, matte: THREE.Material) {
  const head = new THREE.Group();
  put(
    head,
    surface(
      (u, v) => helmetAt((u - 0.5) * Math.PI * 2, (v - 0.5) * Math.PI),
      72,
      48,
    ),
    light(
      new THREE.MeshPhysicalMaterial({
        map: helmetPaint(accent),
        roughness: 0.28,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
        side: THREE.DoubleSide,
      }),
      { blur: 1.5, shine: 0.9 },
    ),
  );
  const visorPart = (from: number, to: number, wide: number, grow: number) =>
    surface(
      (u, v) =>
        helmetAt((u - 0.5) * wide, from + v * (to - from), grow) as Triple,
      48,
      16,
    );
  put(
    head,
    visorPart(-0.24, 0.52, 2.55, 1.012),
    light(
      new THREE.MeshPhysicalMaterial({
        color: "#07090d",
        roughness: 0.08,
        metalness: 0.4,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        side: THREE.DoubleSide,
      }),
      { blur: 0.3, shine: 3.2, soft: 0.2 },
    ),
  );
  put(head, visorPart(0.4, 0.56, 2.6, 1.02), matte);
  for (const side of [-1, 1]) {
    put(
      head,
      new THREE.CylinderGeometry(0.02, 0.022, 0.014, 20),
      matte,
      [side * 0.124, 0.02, -0.035],
      [0, 0, Math.PI / 2],
    );
  }
  // A small wing at the back of the helmet.
  put(
    head,
    box(0.09, 0.012, 0.05, 0.005),
    matte,
    [0, 0.07, 0.148],
    [0.3, 0, 0],
  );
  return head;
}

function dispose(group: THREE.Group) {
  group.traverse((item) => {
    if (!(item instanceof THREE.Mesh)) return;
    item.geometry.dispose();
    const material = item.material as THREE.MeshStandardMaterial;
    material.map?.dispose();
    material.dispose();
  });
}

export interface Teammate {
  group: THREE.Group;
  head: THREE.Object3D;
  /** Turns the head toward a place in the room. */
  watch: (at: THREE.Vector3, clock: number) => void;
  dispose: () => void;
}

/** The other driver, who stands and watches with folded arms. */
export function buildTeammate(accent: string, light: Light): Teammate {
  const group = new THREE.Group();
  const cloth = (color: string) =>
    light(new THREE.MeshStandardMaterial({ color, roughness: 0.78 }), {
      shine: 0.1,
      blur: 6,
    });
  const matte = cloth("#1a1e25");
  const white = cloth("#eef1f5");
  const color = cloth(accent);
  const limb = (
    material: THREE.Material,
    from: Triple,
    to: Triple,
    thick: number,
    thin: number,
  ) => {
    const part = put(group, rod(thin, thick), material);
    stretch(part, new THREE.Vector3(...from), new THREE.Vector3(...to));
    put(group, new THREE.SphereGeometry(thin, 20, 14), material, to);
  };
  for (const side of [-1, 1]) {
    put(group, box(0.1, 0.09, 0.27, 0.035), matte, [side * 0.12, 0.045, -0.04]);
    limb(
      white,
      [side * 0.12, 0.07, 0],
      [side * 0.11, 0.5, -0.015],
      0.055,
      0.068,
    );
    limb(
      white,
      [side * 0.11, 0.5, -0.015],
      [side * 0.09, 0.93, 0],
      0.07,
      0.092,
    );
    // A stripe in the team's color down the leg.
    put(group, box(0.012, 0.74, 0.05, 0.005), color, [side * 0.187, 0.52, 0]);
    put(group, new THREE.SphereGeometry(0.083, 24, 18), color, [
      side * 0.185,
      1.4,
      0,
    ]);
    const elbow: Triple = [side * 0.27, 1.14, -0.06];
    limb(color, [side * 0.195, 1.39, 0], elbow, 0.066, 0.052);
    limb(white, elbow, [side * -0.07, 1.17 + side * 0.03, -0.21], 0.05, 0.036);
    put(group, box(0.1, 0.05, 0.06, 0.022), matte, [
      side * -0.13,
      1.18 + side * 0.03,
      -0.2,
    ]);
  }
  put(
    group,
    new THREE.CapsuleGeometry(0.15, 0.24, 10, 28),
    color,
    [0, 1.24, 0],
  ).scale.set(1.2, 1, 0.82);
  put(
    group,
    new THREE.CapsuleGeometry(0.14, 0.08, 10, 28),
    white,
    [0, 0.98, 0],
  ).scale.set(1.16, 1, 0.84);
  put(
    group,
    new THREE.CylinderGeometry(0.168, 0.168, 0.045, 32),
    matte,
    [0, 1.03, 0],
  ).scale.z = 0.74;
  put(group, rod(0.07, 0.09), matte, [0, 1.42, 0]).scale.y = 0.12;
  const head = buildHead(accent, light, matte);
  head.position.set(0, 1.64, 0);
  group.add(head);
  return {
    group,
    head,
    watch: (at, clock) => {
      const way = group.worldToLocal(at.clone()).sub(head.position);
      head.rotation.set(
        Math.sin(clock * 0.7) * 0.05 - 0.05,
        THREE.MathUtils.clamp(Math.atan2(-way.x, -way.z), -1.1, 1.1) +
          Math.sin(clock * 0.43) * 0.12,
        0,
        "YXZ",
      );
    },
    dispose: () => dispose(group),
  };
}

export interface Rig {
  group: THREE.Group;
  head: THREE.Object3D;
  /** Moves everything to a moment, or eases toward it over some seconds. */
  move: (moment: Moment, seconds: number, clock: number) => void;
  dispose: () => void;
}

export function buildRig(accent: string, light: Light, detail = 1): Rig {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const carbon = light(
    new THREE.MeshPhysicalMaterial({
      color: "#15181d",
      roughness: 0.38,
      metalness: 0.3,
      clearcoat: 0.6,
      clearcoatRoughness: 0.25,
    }),
    { blur: 3.5, soft: 0.5, shine: 0.55 },
  );
  const matte = light(
    new THREE.MeshStandardMaterial({ color: "#1a1e25", roughness: 0.85 }),
    { shine: 0.12, blur: 6 },
  );
  const steel = light(
    new THREE.MeshStandardMaterial({
      color: "#c8d0d9",
      roughness: 0.22,
      metalness: 0.95,
    }),
    { blur: 2, soft: 0.2, shine: 2 },
  );
  const color = light(
    new THREE.MeshPhysicalMaterial({
      color: accent,
      roughness: 0.35,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      side: THREE.DoubleSide,
    }),
    { blur: 2.5 },
  );
  const shiny = light(
    new THREE.MeshPhysicalMaterial({
      map: paint(accent),
      roughness: 0.36,
      metalness: 0.1,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
    }),
    { blur: 1.8, soft: 0.45, shine: 0.8 },
  );
  const suit = light(
    new THREE.MeshStandardMaterial({ color: "#eef1f5", roughness: 0.8 }),
    { shine: 0.1, blur: 6 },
  );
  const suitColor = light(
    new THREE.MeshStandardMaterial({ color: accent, roughness: 0.75 }),
    { shine: 0.1, blur: 6 },
  );

  const tube = (points: Triple[], radius: number, closed = false) =>
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(
        points.map((point) => new THREE.Vector3(...point)),
        closed,
      ),
      Math.round(72 * detail),
      radius,
      14,
      closed,
    );

  // The base on the floor.
  put(
    group,
    new THREE.CylinderGeometry(1.22, 1.3, 0.1, 64),
    carbon,
    [0, 0.05, 0],
  );
  put(
    group,
    new THREE.CylinderGeometry(0.72, 0.78, 0.05, 64),
    matte,
    [0, 0.12, 0],
  );
  const halo = new THREE.MeshBasicMaterial({
    color: new THREE.Color(accent).multiplyScalar(3.5),
  });
  const ring = put(
    group,
    new THREE.TorusGeometry(1.262, 0.009, 8, 128),
    halo,
    [0, 0.102, 0],
    [Math.PI / 2, 0, 0],
  );
  ring.castShadow = false;

  // The six legs. Each joins the base and the deck at neighboring corners.
  const legs = [0, 1, 2, 3, 4, 5].map((i) => {
    const pair = Math.floor(i / 2) * ((Math.PI * 2) / 3) + Math.PI / 6;
    const side = i % 2 ? 1 : -1;
    const low = pair + side * 0.2;
    const high = pair + side * (Math.PI / 3 - 0.17);
    const from = new THREE.Vector3(
      Math.cos(low) * 1.04,
      0.17,
      Math.sin(low) * 1.04,
    );
    const to = new THREE.Vector3(
      Math.cos(high) * 0.62,
      -0.1,
      Math.sin(high) * 0.74,
    );
    const outer = put(group, rod(0.056, 0.064), carbon);
    const collar = put(group, rod(0.068, 0.068), color);
    const inner = put(group, rod(0.03, 0.03), steel);
    put(group, new THREE.SphereGeometry(0.085, 24, 16), steel, [
      from.x,
      from.y,
      from.z,
    ]);
    put(body, new THREE.SphereGeometry(0.062, 24, 16), steel, [
      to.x,
      to.y,
      to.z,
    ]);
    return { from, to, outer, collar, inner };
  });

  // The deck the legs carry.
  put(body, box(1.02, 0.09, 1.9, 0.04), carbon, [0, -0.05, -0.1]);
  put(body, box(0.5, 0.07, 1.1, 0.03), carbon, [0, -0.04, -1.35]);
  for (const x of [-0.515, 0.515]) {
    const strip = put(body, box(0.012, 0.018, 1.7, 0.005), halo, [
      x,
      -0.045,
      -0.1,
    ]);
    strip.castShadow = false;
  }

  // The cockpit: painted skin, dark lining and a padded edge.
  const fine = Math.round(150 * detail);
  put(
    body,
    surface((u, v) => skin(v, u), Math.round(96 * detail), fine),
    shiny,
  );
  const lining = light(
    new THREE.MeshStandardMaterial({
      color: "#0e1116",
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
    { soft: 0.2, shine: 0.05, blur: 6 },
  );
  put(
    body,
    surface((u, v) => skin(0.46 + v * 0.38, u, 0.028), 48, 48),
    lining,
  );
  const lip: Triple[] = [];
  for (let i = 0; i <= 26; i++) {
    lip.push(skin(0.405 + (i / 26) * 0.425, 0, 0.008));
  }
  for (let i = 26; i >= 0; i--) {
    lip.push(skin(0.405 + (i / 26) * 0.425, 1, 0.008));
  }
  put(body, tube(lip, 0.021, true), matte);
  // Headrest pads on both sides and behind the helmet.
  for (const side of [-1, 1]) {
    put(
      body,
      box(0.07, 0.11, 0.46, 0.03),
      matte,
      [side * 0.285, 0.735, 0.21],
      [0, side * 0.06, side * 0.16],
    );
  }
  put(body, box(0.48, 0.15, 0.12, 0.045), matte, [0, 0.76, 0.46]);

  // The back is closed, with a light that shows the rig is running.
  const cap = (along: number) => {
    const outline = new THREE.Shape();
    for (let i = 0; i < 64; i++) {
      const [x, y] = skin(along, i / 64);
      if (i) outline.lineTo(x, y);
      else outline.moveTo(x, y);
    }
    return new THREE.ShapeGeometry(outline);
  };
  put(body, cap(1), carbon, [0, 0, 1.147]);
  // The nose's tip looks the other way; its outline is the same mirrored.
  put(body, cap(0), suit, [0, 0, -2.117], [0, Math.PI, 0]);
  put(body, box(0.26, 0.3, 0.05, 0.02), matte, [0, 0.4, 1.155]);
  for (let i = -2; i <= 2; i++) {
    put(body, box(0.2, 0.016, 0.02, 0.005), carbon, [
      0,
      0.4 + i * 0.045,
      1.185,
    ]);
  }
  put(body, box(0.05, 0.1, 0.03, 0.01), halo, [0, 0.62, 1.155]).castShadow =
    false;

  // The air intake behind the driver's head.
  const intake = (u: number, v: number, inset = 0): Triple => {
    const angle = u * Math.PI * 2;
    const half = 0.13 - v * 0.1 - inset;
    const top = 1.12 - v * v * 0.43;
    const bottom = 0.68;
    const tall = (top - bottom) / 2 - inset;
    return [
      half * bulge(Math.sin(angle), 0.8),
      (top + bottom) / 2 + tall * bulge(Math.cos(angle), 0.8),
      0.52 + v * 0.58 - (1 - v) * 0.06 * Math.cos(angle),
    ];
  };
  put(
    body,
    surface((u, v) => intake(u, v), 48, 24),
    color,
  );
  put(
    body,
    surface((u, v) => intake(u, v * 0.3, 0.014), 48, 8),
    lining,
  );
  const mouth: Triple[] = [];
  for (let i = 0; i < 28; i++) mouth.push(intake(i / 28, 0, 0.004));
  put(body, tube(mouth, 0.011, true), carbon);

  // The halo that protects the driver's head.
  put(
    body,
    tube(
      [
        [-0.36, 0.75, 0.46],
        [-0.355, 0.88, 0.34],
        [-0.325, 0.965, 0.1],
        [-0.25, 0.985, -0.2],
        [-0.12, 0.975, -0.42],
        [0, 0.97, -0.48],
        [0.12, 0.975, -0.42],
        [0.25, 0.985, -0.2],
        [0.325, 0.965, 0.1],
        [0.355, 0.88, 0.34],
        [0.36, 0.75, 0.46],
      ],
      0.026,
    ),
    carbon,
  );
  put(
    body,
    tube(
      [
        [0, 0.97, -0.48],
        [0, 0.9, -0.55],
        [0, 0.78, -0.63],
        [0, 0.64, -0.7],
      ],
      0.02,
    ),
    carbon,
  );

  // Mirrors.
  for (const side of [-1, 1]) {
    put(
      body,
      tube(
        [
          [side * 0.31, 0.62, -0.5],
          [side * 0.4, 0.69, -0.51],
          [side * 0.47, 0.72, -0.5],
        ],
        0.008,
      ),
      carbon,
    );
    put(body, box(0.15, 0.06, 0.045, 0.02), color, [side * 0.52, 0.735, -0.5]);
    put(body, new THREE.PlaneGeometry(0.13, 0.044), steel, [
      side * 0.52,
      0.735,
      -0.476,
    ]);
  }

  // The driver.
  const driver = new THREE.Group();
  body.add(driver);
  put(
    driver,
    new THREE.CapsuleGeometry(0.155, 0.2, 10, 28),
    suitColor,
    [0, 0.42, 0.25],
    [0.45, 0, 0],
  ).scale.set(1.12, 1, 0.8);
  for (const side of [-1, 1]) {
    put(driver, new THREE.SphereGeometry(0.083, 24, 18), suitColor, [
      side * 0.18,
      0.56,
      0.22,
    ]);
    // Shoulder straps.
    put(
      driver,
      tube(
        [
          [side * 0.075, 0.64, 0.33],
          [side * 0.085, 0.63, 0.2],
          [side * 0.08, 0.53, 0.09],
          [side * 0.05, 0.38, 0.04],
        ],
        0.019,
      ),
      matte,
    );
  }
  // The collar that holds the head.
  put(
    driver,
    tube(
      [
        [-0.11, 0.6, 0.12],
        [-0.135, 0.65, 0.24],
        [-0.08, 0.68, 0.36],
        [0.08, 0.68, 0.36],
        [0.135, 0.65, 0.24],
        [0.11, 0.6, 0.12],
      ],
      0.027,
    ),
    carbon,
  );
  put(driver, rod(0.078, 0.1), matte, [0, 0.57, 0.22]).scale.y = 0.14;

  const head = buildHead(accent, light, matte);
  head.position.set(0, 0.78, 0.2);
  driver.add(head);

  // The steering wheel, with its own small screen.
  const column = new THREE.Group();
  column.position.set(0, 0.585, -0.22);
  column.rotation.x = -0.32;
  body.add(column);
  put(
    column,
    new THREE.CylinderGeometry(0.022, 0.03, 0.3, 16),
    matte,
    [0, 0, -0.17],
    [Math.PI / 2, 0, 0],
  );
  const wheel = new THREE.Group();
  column.add(wheel);
  const plate = new THREE.Shape();
  plate.moveTo(-0.1, 0.082);
  plate.lineTo(0.1, 0.082);
  plate.quadraticCurveTo(0.125, 0.078, 0.122, 0.04);
  plate.lineTo(0.095, -0.03);
  plate.quadraticCurveTo(0.08, -0.085, 0.04, -0.085);
  plate.lineTo(-0.04, -0.085);
  plate.quadraticCurveTo(-0.08, -0.085, -0.095, -0.03);
  plate.lineTo(-0.122, 0.04);
  plate.quadraticCurveTo(-0.125, 0.078, -0.1, 0.082);
  put(
    wheel,
    new THREE.ExtrudeGeometry(plate, {
      depth: 0.018,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 3,
      curveSegments: 12,
    }),
    carbon,
    [0, 0, -0.012],
  );
  for (const side of [-1, 1]) {
    put(
      wheel,
      tube(
        [
          [side * 0.112, 0.082, 0],
          [side * 0.142, 0.062, 0.004],
          [side * 0.148, 0, 0.006],
          [side * 0.135, -0.062, 0.004],
          [side * 0.1, -0.082, 0],
        ],
        0.0165,
      ),
      matte,
    );
    put(wheel, box(0.05, 0.04, 0.006, 0.003), color, [
      side * 0.1,
      0.035,
      -0.035,
    ]);
  }
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 192;
  const pen = canvas.getContext("2d")!;
  const shown = new THREE.CanvasTexture(canvas);
  shown.colorSpace = THREE.SRGBColorSpace;
  const display = put(
    wheel,
    new THREE.PlaneGeometry(0.112, 0.067),
    new THREE.MeshBasicMaterial({
      map: shown,
      color: new THREE.Color(1.5, 1.5, 1.5),
    }),
    [0, 0.022, 0.0115],
  );
  display.castShadow = false;
  const lights = Array.from({ length: 13 }, (_, i) => {
    const mesh = put(
      wheel,
      box(0.01, 0.007, 0.006, 0.002),
      new THREE.MeshBasicMaterial(),
      [(i - 6) * 0.0135, 0.072, 0.011],
    );
    mesh.castShadow = false;
    return mesh.material as THREE.MeshBasicMaterial;
  });
  const buttons = [
    "#22c26b",
    "#1f8fe0",
    "#ffc53d",
    "#e23b3b",
    "#f2f5f8",
    "#b15cff",
  ];
  buttons.forEach((tone, i) => {
    const side = i % 2 ? 1 : -1;
    const row = Math.floor(i / 2);
    put(
      wheel,
      new THREE.CylinderGeometry(0.0075, 0.0085, 0.01, 16),
      new THREE.MeshStandardMaterial({
        color: tone,
        emissive: tone,
        emissiveIntensity: 0.5,
      }),
      [side * (0.083 - row * 0.014), 0.05 - row * 0.036, 0.013],
      [Math.PI / 2, 0, 0],
    );
  });
  for (const x of [-0.035, 0, 0.035]) {
    put(
      wheel,
      new THREE.CylinderGeometry(0.011, 0.012, 0.012, 20),
      steel,
      [x, -0.05, 0.014],
      [Math.PI / 2, 0, 0],
    );
  }

  // Hands hold the wheel, and the arms follow them.
  const arms = ([-1, 1] as const).map((side) => {
    const hand = new THREE.Group();
    hand.position.set(side * 0.147, 0.002, 0.006);
    wheel.add(hand);
    put(hand, box(0.05, 0.085, 0.056, 0.024), matte, [side * 0.006, 0, 0.012]);
    for (let i = 0; i < 4; i++) {
      put(
        hand,
        new THREE.CapsuleGeometry(0.0105, 0.03, 4, 10),
        matte,
        [side * -0.012, 0.03 - i * 0.02, 0.02],
        [0.1, 0, Math.PI / 2],
      );
    }
    put(
      hand,
      new THREE.CapsuleGeometry(0.0115, 0.032, 4, 10),
      matte,
      [side * -0.016, 0.043, 0.022],
      [0, 0, side * 0.9],
    );
    const upper = put(body, rod(0.05, 0.066), suitColor);
    const lower = put(body, rod(0.034, 0.05), suit);
    const elbow = put(body, new THREE.SphereGeometry(0.052, 20, 16), suitColor);
    const cuff = put(body, rod(0.038, 0.04), matte);
    return { side, hand, upper, lower, elbow, cuff };
  });

  const state = { heave: 0, pitch: 0, roll: 0, yaw: 0, sway: 0, wheel: 0 };
  let drawnAt = -1;

  const drawDisplay = (moment: Moment) => {
    pen.fillStyle = "#05080d";
    pen.fillRect(0, 0, 320, 192);
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillStyle = "#ffffff";
    pen.font = "900 120px Arial, sans-serif";
    pen.fillText(String(moment.gear), 160, 104);
    pen.font = "800 40px Arial, sans-serif";
    pen.fillStyle = accent;
    pen.fillText(String(Math.round(moment.speed * 3.6)), 56, 60);
    pen.fillStyle = "#6fd58a";
    pen.fillText((moment.turn / 9.81).toFixed(1), 264, 60);
    pen.fillStyle = "#223044";
    pen.fillRect(14, 150, 84, 14);
    pen.fillRect(222, 150, 84, 14);
    pen.fillStyle = "#e23b3b";
    pen.fillRect(14, 150, 84 * Math.min(1, Math.max(0, -moment.push / 40)), 14);
    pen.fillStyle = "#22c26b";
    pen.fillRect(222, 150, 84 * Math.min(1, Math.max(0, moment.push / 8)), 14);
    shown.needsUpdate = true;
  };

  const ease = (key: keyof typeof state, to: number, rate: number) => {
    state[key] += (to - state[key]) * rate;
  };

  const reachOut = () => {
    body.updateMatrixWorld(true);
    const toBody = body.matrixWorld.clone().invert();
    for (const { side, hand, upper, lower, elbow, cuff } of arms) {
      const shoulder = new THREE.Vector3(side * 0.19, 0.55, 0.2);
      const wrist = hand
        .localToWorld(new THREE.Vector3(side * 0.01, -0.018, 0.055))
        .applyMatrix4(toBody);
      const way = wrist.clone().sub(shoulder);
      const apart = Math.min(way.length(), 0.47);
      const bend = Math.sqrt(0.24 ** 2 - (apart / 2) ** 2);
      const out = new THREE.Vector3(side * 0.75, -0.65, 0.1);
      out.addScaledVector(way, -out.dot(way) / way.lengthSq()).normalize();
      const joint = shoulder
        .clone()
        .addScaledVector(way, 0.5)
        .addScaledVector(out, bend);
      stretch(upper, shoulder, joint);
      stretch(lower, joint, wrist);
      elbow.position.copy(joint);
      stretch(cuff, wrist.clone().lerp(joint, 0.2), wrist);
    }
    for (const { from, to, outer, collar, inner } of legs) {
      const top = body.localToWorld(to.clone());
      const way = top.clone().sub(from).normalize();
      const sleeve = from.clone().addScaledVector(way, 0.36);
      stretch(outer, from, sleeve);
      stretch(collar, from.clone().addScaledVector(way, 0.33), sleeve);
      stretch(inner, from, top);
    }
  };

  const move = (moment: Moment, seconds: number, clock: number) => {
    const jump = seconds <= 0;
    const quick = jump ? 1 : 1 - Math.exp(-seconds * 7);
    const fast = jump ? 1 : 1 - Math.exp(-seconds * 16);
    const quicken = Math.min(1, moment.speed / 70);
    // A rig leans against the turn, so that the driver feels pressed outward.
    ease(
      "roll",
      THREE.MathUtils.clamp(moment.turn * 0.0042, -0.16, 0.16),
      quick,
    );
    ease(
      "pitch",
      THREE.MathUtils.clamp(moment.push * 0.0034, -0.15, 0.06),
      quick,
    );
    ease("yaw", THREE.MathUtils.clamp(-moment.bend * 4, -0.13, 0.13), quick);
    ease(
      "sway",
      THREE.MathUtils.clamp(-moment.turn * 0.0016, -0.06, 0.06),
      quick,
    );
    ease("wheel", THREE.MathUtils.clamp(-moment.bend * 42, -1.9, 1.9), fast);
    const hum =
      Math.sin(clock * 71) * 0.0011 +
      Math.sin(clock * 43 + 1) * 0.0016 +
      Math.sin(clock * 11.3) * 0.004;
    const rumble = moment.onCurb * Math.sin(clock * 96) * 0.006;
    state.heave = (hum + rumble) * quicken;
    body.position.set(state.sway, DECK + state.heave, moment.push * -0.0012);
    body.rotation.set(
      state.pitch + Math.sin(clock * 37) * 0.0012 * quicken,
      state.yaw,
      state.roll + rumble * 0.6,
      "YXZ",
    );
    wheel.rotation.z = state.wheel;
    // The head leans into the turn and nods under braking.
    head.rotation.set(
      -state.pitch * 0.9,
      THREE.MathUtils.clamp(-moment.bend * 9, -0.32, 0.32) * 0.9,
      -state.roll * 1.3,
    );
    head.position.x = state.roll * -0.1;
    reachOut();

    const lit = Math.max(0, (moment.revs - 0.25) / 0.72) * lights.length;
    lights.forEach((material, i) => {
      const tone = i < 5 ? "#21ff7a" : i < 10 ? "#ff2a1f" : "#4a5bff";
      material.color.set(tone).multiplyScalar(i < lit ? 4 : 0.06);
    });
    if (jump || clock - drawnAt > 0.07 || clock < drawnAt) {
      drawnAt = clock;
      drawDisplay(moment);
    }
  };

  return { group, head, move, dispose: () => dispose(group) };
}
