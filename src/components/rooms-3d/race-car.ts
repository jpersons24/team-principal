import * as THREE from "three";
import { Kit, picture, type Triple } from "../three/kit";
import type { Materials } from "./materials";

// A racing car in meters, seen from close by. It points toward +z and stands
// on the ground. The wheels are apart, so that the pit crew can change them.

/** Where the wheels are: to the side, up and along. Front ones first. */
export const HUBS: Triple[] = [
  [0.8, 0.36, 1.72],
  [-0.8, 0.36, 1.72],
  [0.77, 0.36, -1.62],
  [-0.77, 0.36, -1.62],
];

/** Along the car, half the width, the underside, the top, how boxy it is. */
type Slice = [z: number, w: number, low: number, top: number, boxy: number];

/** A smooth skin over slices. In its picture, v runs along the car. */
function hull(slices: Slice[], steps = 6): THREE.BufferGeometry {
  const around = 40;
  const rows = (slices.length - 1) * steps;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const at = Math.min(slices.length - 1.0001, j / steps);
    const i = Math.floor(at);
    const t = at - i;
    const near = [i - 1, i, i + 1, i + 2].map(
      (k) => slices[Math.min(slices.length - 1, Math.max(0, k))],
    );
    const [z, w, low, top, boxy] = near[1].map((b, k) => {
      const [a, , c, d] = near.map((slice) => slice[k]);
      return (
        b +
        (t *
          (c -
            a +
            t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) /
          2
      );
    });
    for (let n = 0; n <= around; n++) {
      const angle = (n / around) * Math.PI * 2;
      const curve = (value: number) =>
        Math.sign(value) * Math.abs(value) ** boxy;
      positions.push(
        Math.max(0.004, w) * curve(Math.sin(angle)),
        (low + top) / 2 + ((top - low) / 2) * curve(Math.cos(angle)),
        z,
      );
      uvs.push(n / around, j / rows);
      if (j === rows || n === around) continue;
      const a = j * (around + 1) + n;
      const b = a + around + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/** A wing: a thin plate with a curve in it, that bends up toward its ends. */
function wing(
  wide: number,
  deep: number,
  curve: number,
  rise = 0,
): THREE.BufferGeometry {
  const shape = new THREE.BoxGeometry(wide, 0.014, deep, 28, 1, 6);
  const at = shape.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const back = 0.5 - at.getZ(i) / deep;
    const out = Math.abs(at.getX(i)) / (wide / 2);
    at.setY(i, at.getY(i) + curve * back ** 2 + rise * out ** 3);
  }
  shape.computeVertexNormals();
  return shape;
}

/** Team colors: orange on top, white lines and a dark underside. */
function livery(number: string) {
  return picture(1024, 2048, (pen) => {
    const fill = (color: string, points: [number, number][]) => {
      for (const side of [(u: number) => u, (u: number) => 1 - u]) {
        pen.fillStyle = color;
        pen.beginPath();
        points.forEach(([u, v]) => pen.lineTo(side(u) * 1024, (1 - v) * 2048));
        pen.fill();
      }
    };
    pen.fillStyle = "#ff5a1f";
    pen.fillRect(0, 0, 1024, 2048);
    fill("#11151b", [
      [0.5, 0],
      [0.36, 0],
      [0.34, 0.4],
      [0.28, 0.62],
      [0.2, 1],
      [0.5, 1],
    ]);
    fill("#f3f6f9", [
      [0.36, 0],
      [0.34, 0.4],
      [0.28, 0.62],
      [0.2, 1],
      [0.165, 1],
      [0.255, 0.62],
      [0.32, 0.4],
      [0.34, 0],
    ]);
    pen.fillStyle = "#f3f6f9";
    pen.fillRect(0, 2048 * 0.93, 1024, 2048 * 0.07);
    // The number on the nose, read from the front.
    pen.save();
    pen.fillStyle = "#f3f6f9";
    pen.font = "900 150px Arial, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    for (const u of [0, 1]) {
      pen.save();
      pen.translate(u * 1024, 2048 * 0.74);
      pen.scale(1.5, 1);
      pen.fillText(number, 0, 0);
      pen.restore();
    }
    pen.restore();
  });
}

/** A wheel whose outside looks to +x, around its own middle. */
export function buildWheel(
  materials: Materials,
  front: boolean,
  ring: THREE.Material,
): THREE.Group {
  const kit = new Kit();
  const half = front ? 0.155 : 0.2;
  const flat: Triple = [0, 0, -Math.PI / 2];
  const profile: [number, number][] = [
    [0.235, -half + 0.01],
    [0.3, -half],
    [0.338, -half + 0.014],
    [0.357, -half + 0.05],
    [0.36, 0],
    [0.357, half - 0.05],
    [0.338, half - 0.014],
    [0.3, half],
    [0.235, half - 0.01],
  ];
  kit.add(
    materials.rubber,
    new THREE.LatheGeometry(
      profile.map(([r, y]) => new THREE.Vector2(r, y)),
      56,
    ),
    [0, 0, 0],
    flat,
  );
  for (const side of [-1, 1]) {
    kit.add(
      ring,
      new THREE.RingGeometry(0.292, 0.306, 56),
      [side * (half + 0.002), 0, 0],
      [0, (side * Math.PI) / 2, 0],
    );
  }
  kit.add(
    materials.dark,
    new THREE.CylinderGeometry(0.238, 0.238, half * 2 - 0.05, 40),
    [0, 0, 0],
    flat,
  );
  // Spokes, the rim's edge and the nut.
  kit.add(
    materials.steel,
    new THREE.TorusGeometry(0.236, 0.007, 8, 48),
    [half - 0.018, 0, 0],
    [0, Math.PI / 2, 0],
  );
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2;
    kit.add(
      materials.panel,
      new THREE.BoxGeometry(0.018, 0.19, 0.03),
      [half - 0.022, Math.cos(angle) * 0.13, Math.sin(angle) * 0.13],
      [angle, 0, 0],
    );
  }
  kit.add(
    materials.orange,
    new THREE.CylinderGeometry(0.032, 0.04, 0.06, 6),
    [half - 0.005, 0, 0],
    flat,
  );
  return kit.build();
}

/** The car without its wheels. */
export function buildCarBody(materials: Materials, number = "7"): THREE.Group {
  const { carbon, white, orange, steel, rubber, red, dark } = materials;
  const paint = new THREE.MeshPhysicalMaterial({
    map: livery(number),
    roughness: 0.3,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: THREE.DoubleSide,
  });
  const kit = new Kit();
  const tube = (
    material: THREE.Material,
    points: Triple[],
    radius: number,
    steps = 40,
  ) =>
    kit.add(
      material,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
        steps,
        radius,
        10,
      ),
    );

  // The floor: wide next to the cockpit, narrow at both ends.
  const plan = new THREE.Shape();
  plan.moveTo(0.28, 1.15);
  plan.bezierCurveTo(0.6, 1.1, 0.74, 0.95, 0.78, 0.7);
  plan.lineTo(0.78, -0.75);
  plan.bezierCurveTo(0.76, -1.15, 0.52, -1.2, 0.48, -1.5);
  plan.lineTo(0.46, -2.1);
  plan.lineTo(-0.46, -2.1);
  plan.lineTo(-0.48, -1.5);
  plan.bezierCurveTo(-0.52, -1.2, -0.76, -1.15, -0.78, -0.75);
  plan.lineTo(-0.78, 0.7);
  plan.bezierCurveTo(-0.74, 0.95, -0.6, 1.1, -0.28, 1.15);
  kit.add(
    carbon,
    new THREE.ExtrudeGeometry(plan, { depth: 0.03, bevelEnabled: false }),
    [0, 0.09, 0],
    [Math.PI / 2, 0, 0],
  );

  // The cockpit, from its back to the tip of the nose.
  kit.add(
    paint,
    hull([
      [-2.05, 0.05, 0.24, 0.38, 0.9],
      [-1.6, 0.13, 0.16, 0.52, 0.8],
      [-1, 0.25, 0.1, 0.68, 0.7],
      [-0.4, 0.34, 0.08, 0.73, 0.62],
      [0.1, 0.35, 0.08, 0.69, 0.6],
      [0.6, 0.32, 0.1, 0.67, 0.6],
      [1.1, 0.26, 0.14, 0.63, 0.62],
      [1.7, 0.19, 0.19, 0.53, 0.66],
      [2.25, 0.135, 0.19, 0.39, 0.72],
      [2.62, 0.1, 0.18, 0.28, 0.8],
      [2.72, 0.02, 0.2, 0.24, 1],
    ]),
  );
  // The engine cover behind the air intake, with its fin.
  kit.add(
    white,
    hull([
      [-2.15, 0.02, 0.42, 0.52, 0.9],
      [-1.7, 0.06, 0.4, 0.68, 0.9],
      [-1.1, 0.13, 0.45, 0.89, 0.85],
      [-0.6, 0.17, 0.5, 1.0, 0.8],
      [-0.42, 0.155, 0.56, 1.01, 0.8],
      [-0.36, 0.135, 0.68, 1, 0.8],
    ]),
  );
  kit.add(
    dark,
    new THREE.SphereGeometry(1, 24, 16),
    [0, 0.865, -0.362],
    [0, 0, 0],
    [0.105, 0.095, 0.03],
  );
  const fin = new THREE.Shape();
  fin.moveTo(0.7, 0.95);
  fin.lineTo(2.02, 0.84);
  fin.lineTo(2.1, 0.5);
  fin.lineTo(1, 0.6);
  kit.add(
    orange,
    new THREE.ExtrudeGeometry(fin, { depth: 0.012, bevelEnabled: false }),
    [-0.006, 0, 0],
    [0, Math.PI / 2, 0],
  );

  // The opening for the driver, and the padding around it.
  kit.add(
    rubber,
    new THREE.SphereGeometry(1, 32, 20),
    [0, 0.655, 0.14],
    [0.03, 0, 0],
    [0.235, 0.055, 0.43],
  );
  kit.add(
    dark,
    new THREE.TorusGeometry(0.24, 0.026, 10, 44),
    [0, 0.695, 0.13],
    [Math.PI / 2 + 0.03, 0, 0],
    [1, 1.75, 1],
  );
  tube(
    dark,
    [
      [0.27, 0.72, -0.42],
      [0.285, 0.9, -0.2],
      [0.26, 0.955, 0.12],
      [0.17, 0.955, 0.42],
      [0, 0.95, 0.56],
      [-0.17, 0.955, 0.42],
      [-0.26, 0.955, 0.12],
      [-0.285, 0.9, -0.2],
      [-0.27, 0.72, -0.42],
    ],
    0.03,
    70,
  );
  tube(
    dark,
    [
      [0, 0.95, 0.56],
      [0, 0.84, 0.68],
      [0, 0.64, 0.84],
    ],
    0.02,
  );

  for (const side of [-1, 1]) {
    kit.add(
      paint,
      hull([
        [-1.55, 0.05, 0.16, 0.26, 0.9],
        [-1, 0.14, 0.14, 0.42, 0.75],
        [-0.4, 0.21, 0.15, 0.55, 0.62],
        [0.1, 0.235, 0.18, 0.61, 0.58],
        [0.42, 0.225, 0.26, 0.625, 0.56],
        [0.56, 0.2, 0.32, 0.61, 0.56],
      ]),
      [side * 0.49, 0, 0],
      [0, side * 0.03, 0],
    );
    kit.add(
      dark,
      new THREE.SphereGeometry(1, 24, 16),
      [side * 0.5, 0.465, 0.555],
      [0, 0, 0],
      [0.175, 0.115, 0.03],
    );
    // Mirrors.
    kit.rod(dark, [side * 0.33, 0.62, 0.5], [side * 0.55, 0.76, 0.5], 0.008, 6);
    kit.box(orange, [0.17, 0.06, 0.05], [side * 0.56, 0.74, 0.5], 0, 0.02);
    // Front wing.
    kit.add(
      orange,
      new THREE.BoxGeometry(0.014, 0.24, 0.5),
      [side * 0.945, 0.19, 2.42],
      [0, side * 0.08, side * 0.06],
    );
    kit.rod(
      dark,
      [side * 0.09, 0.24, 2.5],
      [side * 0.11, 0.13, 2.55],
      0.014,
      6,
    );
    // Rear wing.
    kit.box(orange, [0.014, 0.58, 0.5], [side * 0.49, 0.42, -2.16], 0, 0.006);
    kit.box(white, [0.016, 0.1, 0.5], [side * 0.49, 0.86, -2.16], 0, 0.007);
    kit.rod(
      dark,
      [side * 0.07, 0.35, -1.95],
      [side * 0.07, 0.86, -2.1],
      0.014,
      6,
    );
    // Suspension: two triangles and a rod for each wheel.
    for (const z of [1.72, -1.62]) {
      const ahead = Math.sign(z);
      const inside = ahead > 0 ? 0.15 : 0.12;
      for (const [y, out] of [
        [0.25, 0.24],
        [0.45, 0.47],
      ]) {
        for (const spread of [-0.24, 0.2]) {
          kit.rod(
            carbon,
            [side * inside, y + 0.03, z + spread * ahead],
            [side * 0.68, out, z],
            0.013,
            6,
          );
        }
      }
      kit.rod(
        carbon,
        [side * inside, 0.48, z + 0.04],
        [side * 0.68, 0.24, z],
        0.011,
        6,
      );
      kit.add(
        dark,
        new THREE.CylinderGeometry(0.17, 0.17, 0.09, 28),
        [side * 0.62, 0.36, z],
        [0, 0, Math.PI / 2],
      );
      kit.add(
        steel,
        new THREE.CylinderGeometry(0.14, 0.14, 0.02, 32),
        [side * 0.685, 0.36, z],
        [0, 0, Math.PI / 2],
      );
      kit.rod(steel, [side * 0.6, 0.36, z], [side * 0.83, 0.36, z], 0.028, 12);
    }
  }
  const plates: [THREE.Material, number, number, number, number, number][] = [
    [white, 0.095, 2.6, 0.2, 0.02, 0.03],
    [orange, 0.13, 2.43, 0.17, 0.045, 0.05],
    [carbon, 0.185, 2.29, 0.14, 0.055, 0.06],
  ];
  for (const [material, y, z, deep, curve, rise] of plates) {
    kit.add(material, wing(1.88, deep, curve, rise), [0, y, z]);
  }
  kit.add(carbon, wing(0.97, 0.3, 0.05), [0, 0.86, -2.07]);
  kit.add(orange, wing(0.97, 0.16, 0.09), [0, 0.93, -2.27], [0.25, 0, 0]);
  kit.add(carbon, wing(0.9, 0.16, 0.04), [0, 0.42, -2.12]);
  kit.add(carbon, wing(0.86, 0.5, 0.17), [0, 0.1, -2.05]);
  kit.box(red, [0.07, 0.11, 0.03], [0, 0.29, -2.2]);
  kit.box(orange, [0.13, 0.045, 0.07], [0, 1.02, -0.5], 0, 0.015);
  return kit.build();
}
