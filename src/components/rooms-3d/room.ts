import * as THREE from "three";
import type { Sky } from "../campus/backdrop";
import type { Shot } from "../three/camera";
import { Kit, type Triple } from "../three/kit";
import type { Materials } from "./materials";

/** What a room is built from. */
export interface RoomPlan {
  materials: Materials;
  renderer: THREE.WebGLRenderer;
  /** The next circuit. */
  trackId: string;
  sky: Sky;
  small: boolean;
}

/** The inside of a building, in meters. The player looks toward -z. */
export interface RoomSet {
  group: THREE.Group;
  /** Those whose mood shows, in the order of the moods. */
  heads: THREE.Object3D[];
  shots: [Shot, ...Shot[]];
  /** What the floor is made of. A shine of 0 reflects nothing. */
  floor: { color: string; shine: number; map?: THREE.Texture | null };
  /** Lights next to the ones every room has. */
  glow: { color: string; fill: number };
  update?: (clock: number) => void;
  dispose?: () => void;
}

export type BuildRoom = (plan: RoomPlan) => RoomSet;

/** Three walls and a ceiling. The side toward the player stays open. */
export function buildShell(
  kit: Kit,
  { wall, panel, dark, ceiling, accent, cool }: Materials,
  [wide, high, deep]: Triple,
  {
    back = true,
    lights = [-2.4, 0, 2.4],
  }: {
    /** False leaves the back wall out. */
    back?: boolean;
    /** Where strips of light run along the ceiling. */
    lights?: number[];
  } = {},
): void {
  const thick = 0.2;
  const rows = [0.16, (high - 0.3) / 2 + 0.16];
  const tall = (high - 0.3) / 2 - 0.05;
  for (const side of [-1, 1]) {
    const x = side * (wide / 2 + thick / 2);
    kit.box(wall, [thick, high, deep], [x, 0, 0]);
    const count = Math.round(deep / 1.7);
    for (let i = 0; i < count; i++) {
      const z = -deep / 2 + ((i + 0.5) * deep) / count;
      for (const y of rows) {
        kit.box(
          panel,
          [0.06, tall, deep / count - 0.05],
          [side * (wide / 2 - 0.02), y, z],
          0,
          0.02,
        );
      }
    }
    kit.box(accent, [0.02, 0.025, deep], [side * (wide / 2 - 0.06), 0.1, 0]);
  }
  if (back) {
    kit.box(wall, [wide, high, thick], [0, 0, -deep / 2 - thick / 2]);
    const count = Math.round(wide / 1.7);
    for (let i = 0; i < count; i++) {
      const x = -wide / 2 + ((i + 0.5) * wide) / count;
      for (const y of rows) {
        kit.box(
          panel,
          [wide / count - 0.05, tall, 0.06],
          [x, y, -deep / 2 + 0.02],
          0,
          0.02,
        );
      }
    }
    kit.box(accent, [wide, 0.025, 0.02], [0, 0.1, -deep / 2 + 0.06]);
  }
  // The wall behind the player only shows from the inside.
  const behind = deep / 2;
  const facing: Triple = [0, Math.PI, 0];
  kit.add(
    wall,
    new THREE.PlaneGeometry(wide, high),
    [0, high / 2, behind],
    facing,
  );
  for (let i = 0; i < 6; i++) {
    for (const y of rows) {
      kit.add(
        panel,
        new THREE.PlaneGeometry(wide / 6 - 0.06, tall),
        [-wide / 2 + ((i + 0.5) * wide) / 6, y + tall / 2, behind - 0.03],
        facing,
      );
    }
  }
  kit.add(
    accent,
    new THREE.PlaneGeometry(wide, 0.025),
    [0, 0.11, behind - 0.05],
    facing,
  );
  kit.box(ceiling, [wide + 0.4, 0.2, deep], [0, high, 0]);
  for (let z = -deep / 2 + 0.9; z < deep / 2; z += 1.5) {
    kit.box(ceiling, [wide, 0.16, 0.09], [0, high - 0.16, z]);
  }
  for (const x of lights) {
    kit.box(dark, [0.26, 0.08, deep * 0.74], [x, high - 0.3, -0.3], 0, 0.02);
    kit.box(cool, [0.16, 0.02, deep * 0.72], [x, high - 0.315, -0.3]);
  }
}

/** A flat screen whose middle is at a place, turned around the vertical. */
export function addScreen(
  kit: Kit,
  materials: Materials,
  shown: THREE.Material,
  [wide, high]: [number, number],
  [x, y, z]: Triple,
  turn = 0,
): void {
  const front = (away: number): Triple => [
    x + Math.sin(turn) * away,
    y,
    z + Math.cos(turn) * away,
  ];
  kit.box(
    materials.dark,
    [wide + 0.05, high + 0.05, 0.045],
    [x, y - high / 2 - 0.025, z],
    turn,
    0.015,
  );
  kit.add(shown, new THREE.PlaneGeometry(wide, high), front(0.025), [
    0,
    turn,
    0,
  ]);
}

/** A plant in a pot, with leaves that hang over. */
export function addPlant(
  kit: Kit,
  materials: Materials,
  [x, y, z]: Triple,
  size = 1,
): void {
  kit.add(
    materials.shell,
    new THREE.CylinderGeometry(0.2 * size, 0.15 * size, 0.4 * size, 28),
    [x, y + 0.2 * size, z],
  );
  kit.add(
    materials.cloth,
    new THREE.CylinderGeometry(0.18 * size, 0.18 * size, 0.02, 24),
    [x, y + 0.4 * size, z],
  );
  const leaves = 26;
  for (let i = 0; i < leaves; i++) {
    const around = i * 2.4;
    const steep = 0.25 + (i / leaves) * 0.95;
    const long = (0.95 - (i % 5) * 0.08) * size;
    const leaf = new THREE.PlaneGeometry(0.13 * size, long, 2, 8);
    leaf.translate(0, long / 2, 0);
    const at = leaf.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      const share = at.getY(k) / long;
      at.setX(k, at.getX(k) * Math.sin(Math.PI * (0.12 + share * 0.88)) * 1.1);
      at.setZ(k, share ** 2 * 0.3 * size + Math.abs(at.getX(k)) * 0.5);
    }
    leaf.computeVertexNormals();
    leaf.rotateX(steep).rotateY(around);
    kit.add(materials.leaf, leaf, [x, y + 0.4 * size, z]);
  }
}

/** Tires lying on each other. */
export function addTires(
  kit: Kit,
  materials: Materials,
  ring: THREE.Material,
  [x, y, z]: Triple,
  count: number,
): void {
  for (let i = 0; i < count; i++) {
    const at = y + 0.16 + i * 0.325;
    const turned: Triple = [Math.PI / 2, 0, 0];
    kit.add(
      materials.rubber,
      new THREE.TorusGeometry(0.265, 0.1, 14, 44),
      [x, at, z],
      turned,
      [1, 1, 1.55],
    );
    kit.add(materials.dark, new THREE.CylinderGeometry(0.2, 0.2, 0.26, 32), [
      x,
      at,
      z,
    ]);
    kit.add(
      materials.steel,
      new THREE.TorusGeometry(0.19, 0.01, 8, 36),
      [x, at + 0.13, z],
      turned,
    );
    kit.add(
      ring,
      new THREE.TorusGeometry(0.276, 0.007, 6, 48),
      [x, at + 0.153, z],
      turned,
    );
  }
}
