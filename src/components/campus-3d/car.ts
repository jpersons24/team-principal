import * as THREE from "three";
import { Kit, type Triple } from "../three/kit";
import type { Materials } from "./materials";

/** Turns meters into the campus's units. */
const METER = 0.26;

/** A rounded body that changes its width and height along the car. */
function hull(slices: [z: number, w: number, low: number, top: number][]) {
  const around = 14;
  const positions: number[] = [];
  const index: number[] = [];
  const power = (value: number) => Math.sign(value) * Math.abs(value) ** 0.7;
  slices.forEach(([z, w, low, top], j) => {
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2;
      positions.push(
        (w / 2) * power(Math.sin(angle)),
        (low + top) / 2 + ((top - low) / 2) * power(Math.cos(angle)),
        z,
      );
      if (j === slices.length - 1) continue;
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

/** A racing car that drives toward +z, standing on the ground. */
export function buildCar(
  materials: Materials,
  paint: THREE.Material,
  trim: THREE.Material,
): THREE.Group {
  const { dark, rubber, steel, red } = materials;
  const kit = new Kit().from([0, 0, 0], 0, METER);
  const box = (material: THREE.Material, size: Triple, at: Triple) =>
    kit.box(material, size, at);
  box(dark, [1.5, 0.06, 3.4], [0, 0.06, -0.2]);
  kit.add(
    paint,
    hull([
      [2.75, 0.14, 0.2, 0.3],
      [2.2, 0.3, 0.16, 0.46],
      [1.2, 0.5, 0.12, 0.66],
      [0.6, 0.72, 0.1, 0.72],
      [-0.3, 0.8, 0.1, 0.8],
      [-1.2, 0.62, 0.12, 0.86],
      [-2.3, 0.24, 0.2, 0.5],
    ]),
  );
  // Engine cover with the air intake.
  kit.add(
    trim,
    hull([
      [-0.42, 0.3, 0.7, 1.12],
      [-0.7, 0.3, 0.66, 1.12],
      [-1.5, 0.14, 0.6, 0.9],
      [-2.3, 0.05, 0.45, 0.6],
    ]),
  );
  for (const side of [-1, 1]) {
    kit.add(
      paint,
      hull([
        [0.55, 0.34, 0.24, 0.56],
        [0.1, 0.56, 0.14, 0.62],
        [-0.8, 0.5, 0.14, 0.56],
        [-1.9, 0.16, 0.16, 0.3],
      ]),
      [side * 0.5, 0, 0],
    );
    for (const [z, wide, high] of [
      [1.75, 0.34, 0.36],
      [-1.75, 0.42, 0.37],
    ]) {
      const at: Triple = [side * (1 - wide / 2), high, z];
      kit.add(rubber, new THREE.CylinderGeometry(high, high, wide, 22), at, [
        0,
        0,
        Math.PI / 2,
      ]);
      kit.add(
        steel,
        new THREE.CylinderGeometry(high * 0.55, high * 0.55, wide + 0.02, 14),
        at,
        [0, 0, Math.PI / 2],
      );
      kit.rod(dark, [side * 0.2, 0.3, z - 0.15], at, 0.03, 5);
      kit.rod(dark, [side * 0.2, 0.45, z + 0.15], at, 0.03, 5);
    }
    box(paint, [0.04, 0.3, 0.6], [side * 0.95, 0.08, 2.5]);
    box(trim, [0.04, 0.62, 0.55], [side * 0.5, 0.42, -2.35]);
    // The bar around the driver's head.
    kit.rod(dark, [side * 0.33, 0.78, -0.35], [side * 0.28, 0.98, 0.2], 0.03);
    kit.rod(dark, [side * 0.28, 0.98, 0.2], [0, 0.97, 0.55], 0.03);
  }
  kit.rod(dark, [0, 0.97, 0.55], [0, 0.68, 0.8], 0.03);
  box(paint, [1.9, 0.04, 0.34], [0, 0.1, 2.6]);
  box(dark, [1.9, 0.04, 0.2], [0, 0.2, 2.42]);
  box(paint, [1, 0.04, 0.34], [0, 0.96, -2.3]);
  box(dark, [1, 0.14, 0.03], [0, 0.84, -2.42]);
  box(dark, [0.94, 0.1, 0.5], [0, 0.14, -2.1]);
  kit.add(trim, new THREE.SphereGeometry(0.16, 14, 10), [0, 0.86, -0.08]);
  box(red, [0.1, 0.14, 0.04], [0, 0.34, -2.46]);
  return kit.build();
}

/** Someone in overalls, about as tall as a person next to the cars. */
export function addPerson(
  kit: Kit,
  suit: THREE.Material,
  head: THREE.Material,
  [x, y, z]: Triple,
  turn = 0,
): void {
  const size = METER * 1.05;
  const at = (right: number, up: number, front: number): Triple => [
    x + (right * Math.cos(turn) + front * Math.sin(turn)) * size,
    y + up * size,
    z + (front * Math.cos(turn) - right * Math.sin(turn)) * size,
  ];
  for (const side of [-1, 1]) {
    kit.rod(suit, at(side * 0.13, 0, 0), at(side * 0.1, 0.9, 0), 0.1 * size, 6);
    kit.rod(
      suit,
      at(side * 0.24, 1.42, 0),
      at(side * 0.3, 0.85, 0.12),
      0.07 * size,
      6,
    );
  }
  kit.add(
    suit,
    new THREE.CapsuleGeometry(0.2 * size, 0.42 * size, 4, 10),
    at(0, 1.16, 0),
  );
  kit.add(head, new THREE.SphereGeometry(0.15 * size, 12, 9), at(0, 1.68, 0));
}
