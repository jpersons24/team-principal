import * as THREE from "three";
import type { BuildingId } from "../campus/buildings";
import { Kit, type Triple } from "../three/kit";
import { addPerson, buildCar } from "./car";
import { SITES } from "./layout";
import { windowBox, type Materials } from "./materials";

/** A building, standing around the middle of its plot. */
export interface Building {
  group: THREE.Group;
  /** Moves what moves, such as fans and lights. */
  update?: (seconds: number) => void;
}

type Build = (materials: Materials, level: number) => Building;

const parts = (...objects: THREE.Object3D[]) =>
  new THREE.Group().add(...objects);

/** A tower of glass floors, each turned a little from the one below. */
const hq: Build = (materials) => {
  const { shell, steel, dark, offices, hall, glass, cool, accent, lamp } =
    materials;
  const kit = new Kit();
  kit.add(hall, windowBox([5, 0.86, 4.6], 0.42, 0.86), [0, 0.43, 0]);
  kit.box(shell, [5.3, 0.14, 4.9], [0, 0.86, 0], 0, 0.04);
  kit.box(cool, [5.32, 0.02, 4.92], [0, 0.85, 0]);
  // The way in, under a roof of its own.
  kit.box(shell, [1.9, 0.08, 1], [0.5, 0.62, 2.6], 0, 0.03);
  kit.box(lamp, [1.7, 0.02, 0.8], [0.5, 0.6, 2.6]);
  for (const x of [-0.35, 1.35]) kit.rod(steel, [x, 0, 3], [x, 0.62, 3], 0.03);
  const floors = 13;
  const step = 0.6;
  for (let i = 0; i < floors; i++) {
    const turn = i * 0.1 - 0.5;
    const size = 3.15 - i * 0.075;
    const deep = size * 0.86;
    const y = 1 + i * step;
    kit.from([0, y, -0.1], turn);
    kit.add(
      offices,
      windowBox([size - 0.1, step, deep - 0.1], 0.2, step, i * 3),
      [0, step / 2, 0],
    );
    kit.box(shell, [size, 0.07, deep], [0, step - 0.07, 0], 0, 0.02);
    // The light under the edge of every floor.
    kit.box(
      i % 4 === 3 ? accent : cool,
      [size + 0.01, 0.014, deep + 0.01],
      [0, step - 0.075, 0],
    );
  }
  // Two lit fins climb the tower's corners and turn with it.
  const climb = (corner: number, material: THREE.Material) => {
    const way = Array.from({ length: floors + 1 }, (_, i) => {
      const size = 3.2 - i * 0.075;
      const turn = i * 0.1 - 0.5;
      const [x, z] = [(size / 2) * corner, size * 0.43 * corner];
      return new THREE.Vector3(
        x * Math.cos(turn) + z * Math.sin(turn),
        0.95 + i * step,
        z * Math.cos(turn) - x * Math.sin(turn) - 0.1,
      );
    });
    return kit
      .from()
      .add(
        material,
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(way), 60, 0.035, 6),
      );
  };
  climb(1, accent);
  climb(-1, steel);
  const top = 1 + floors * step;
  kit.from([0, top, -0.1], floors * 0.1 - 0.5);
  kit.add(glass, new THREE.BoxGeometry(1.9, 0.4, 1.6), [0, 0.2, 0]);
  kit.box(dark, [0.9, 0.34, 0.8], [0, 0, 0]);
  kit.rod(steel, [0.2, 0.3, 0], [0.2, 1.25, 0], 0.03);
  kit.from();
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 12, 8),
    materials.red.clone(),
  );
  beacon.position.set(0.27, top + 1.28, -0.2);
  return {
    group: parts(kit.build(), beacon),
    update: (seconds) => {
      const on = Math.max(0, Math.sin(seconds * 2.6)) ** 2;
      (beacon.material as THREE.MeshBasicMaterial).color
        .set("#ff1a10")
        .multiplyScalar(0.4 + on * 9);
    },
  };
};

/** The hall with the wind tunnel. Each level adds to the tunnel and the roof. */
const development: Build = (materials, level) => {
  const { shell, gray, dark, steel, orange, white, hall, lamp, cool, accent } =
    materials;
  const kit = new Kit();
  const [low, high] = [1.15, 2.55];
  // The wedge: low on the left, high on the right.
  const [left, right, deep] = [-4.9, 3.5, 3.7];
  const wedge = new THREE.Shape();
  wedge.moveTo(left, 0);
  wedge.lineTo(right, 0);
  wedge.lineTo(right, high);
  wedge.lineTo(left, low);
  kit.add(
    shell,
    new THREE.ExtrudeGeometry(wedge, { depth: deep, bevelEnabled: false }),
    [0, 0, -deep / 2 - 0.3],
  );
  const front = deep / 2 - 0.3;
  const roofAt = (x: number) =>
    low + ((x - left) / (right - left)) * (high - low);
  const slope = Math.atan2(high - low, right - left);
  // Roof, and the rows of glass that let light in.
  kit.add(
    materials.roof,
    new THREE.BoxGeometry(Math.hypot(right - left, high - low), 0.05, deep),
    [(left + right) / 2, (low + high) / 2 + 0.02, -0.3],
    [0, 0, slope],
  );
  for (let x = left + 1; x < right - 0.5; x += 1.12) {
    kit.add(
      dark,
      new THREE.BoxGeometry(0.5, 0.2, deep - 0.8),
      [x, roofAt(x) + 0.1, -0.3],
      [0, 0, slope],
    );
    kit.add(
      cool,
      new THREE.BoxGeometry(0.4, 0.02, deep - 0.95),
      [x, roofAt(x) + 0.215, -0.3],
      [0, 0, slope],
    );
  }
  // Workshop windows along the front, and an open door with a car behind it.
  kit.add(hall, windowBox([3.5, 0.62, 0.08], 0.5, 0.62), [-2.9, 0.66, front]);
  kit.box(dark, [1.7, 1.02, 0.06], [0.1, 0, front + 0.02]);
  kit.box(lamp, [1.52, 0.9, 0.02], [0.1, 0.02, front + 0.05]);
  kit.box(orange, [1.9, 0.09, 0.34], [0.1, 1.02, front + 0.14]);
  // An orange stripe along the top edge.
  kit.add(
    accent,
    new THREE.BoxGeometry(Math.hypot(right - left, high - low), 0.045, 0.03),
    [(left + right) / 2, (low + high) / 2 - 0.16, front + 0.02],
    [0, 0, slope],
  );
  kit.add(hall, windowBox([0.08, 0.42, 2.9], 0.36, 0.42, 4), [
    right,
    1.9,
    -0.3,
  ]);

  // The wind tunnel's fan, in a ring on the front.
  const hub: Triple = [2.35, 1.12, front + 0.1];
  kit.add(steel, new THREE.TorusGeometry(0.86, 0.07, 12, 48), hub);
  kit.add(
    dark,
    new THREE.CylinderGeometry(0.84, 0.84, 0.06, 40),
    [hub[0], hub[1], front + 0.02],
    [Math.PI / 2, 0, 0],
  );
  kit.add(cool, new THREE.TorusGeometry(0.76, 0.02, 8, 48), [
    hub[0],
    hub[1],
    front + 0.07,
  ]);
  const blades = new Kit();
  for (let i = 0; i < 9; i++) {
    const turn = (i / 9) * Math.PI * 2;
    blades.add(
      steel,
      new THREE.BoxGeometry(0.17, 0.56, 0.025),
      [-Math.sin(turn) * 0.42, Math.cos(turn) * 0.42, 0],
      [0.5, 0, turn],
    );
  }
  blades.add(white, new THREE.SphereGeometry(0.15, 20, 12), [0, 0, 0.03]);
  const fan = blades.build();
  fan.position.set(...hub);

  // Levels: first a tank for each, then the tunnel's big pipes join them.
  for (let i = 0; i < level; i++) {
    const z = -1.75 + i * 1.02;
    kit.add(
      i % 2 ? white : orange,
      new THREE.CylinderGeometry(0.42, 0.42, 2 + i * 0.22, 28),
      [4.5, 1 + i * 0.11, z],
    );
    kit.add(
      i % 2 ? white : orange,
      new THREE.SphereGeometry(0.42, 28, 10, 0, 7, 0, Math.PI / 2),
      [4.5, 2 + i * 0.22, z],
      [0, 0, 0],
      [1, 0.5, 1],
    );
    kit.add(
      accent,
      new THREE.TorusGeometry(0.43, 0.014, 6, 36),
      [4.5, 0.5, z],
      [Math.PI / 2, 0, 0],
    );
    kit.rod(steel, [3.4, 1.5, z], [4.3, 1.5, z], 0.1, 12);
    // Cooling on the roof.
    const x = -3.9 + i * 1.12;
    kit.box(gray, [0.56, 0.36, 0.7], [x, roofAt(x) + 0.02, -1.3], 0, 0.03);
    kit.add(dark, new THREE.CylinderGeometry(0.2, 0.2, 0.03, 20), [
      x,
      roofAt(x) + 0.4,
      -1.3,
    ]);
  }
  if (level >= 3) {
    // The tunnel now runs back around outside the hall.
    const way = new THREE.CatmullRomCurve3(
      [
        [-5, 0.75, -1.6],
        [-5.6, 0.75, -1.5],
        [-5.75, 0.75, -0.6],
        [-5.6, 0.75, 0.5],
        [-4.9, 0.75, 0.7],
      ].map((point) => new THREE.Vector3(...(point as Triple))),
    );
    kit.add(steel, new THREE.TubeGeometry(way, 40, 0.34, 20));
  }
  if (level >= 4) {
    // A second hall on the roof.
    kit.add(
      hall,
      windowBox([2.6, 0.62, 1.7], 0.43, 0.62, 2),
      [1.9, 2.72, -0.9],
    );
    kit.box(shell, [2.8, 0.1, 1.9], [1.9, 3.03, -0.9], 0, 0.03);
    kit.box(accent, [2.82, 0.02, 1.92], [1.9, 3.01, -0.9]);
  }
  addPerson(kit, orange, white, [-0.9, 0, front + 0.6], 0.4);
  addPerson(kit, white, orange, [-1.25, 0, front + 0.75], 1.4);
  const car = buildCar(materials, orange, white);
  car.position.set(0.15, 0.03, front + 0.75);
  return {
    group: parts(kit.build(), fan, car),
    update: (seconds) => {
      fan.rotation.z = -seconds * 3.4;
    },
  };
};

/** Three long floors, stacked across each other, with a garden on top. */
const staff: Build = ({
  shell,
  steel,
  wood,
  leaf,
  offices,
  hall,
  glass,
  lamp,
  accent,
  orange,
  white,
  dark,
}) => {
  const kit = new Kit();
  const slab = (
    size: Triple,
    at: Triple,
    glassed: THREE.Material,
    shift: number,
  ) => {
    const [w, h, d] = size;
    const [x, y, z] = at;
    kit.add(glassed, windowBox([w - 0.3, h, d - 0.3], 0.3, h, shift), [
      x,
      y + h / 2,
      z,
    ]);
    kit.box(shell, [w, 0.14, d], [x, y + h - 0.06, z], 0, 0.05);
    kit.box(shell, [w, 0.1, d], [x, y - 0.02, z], 0, 0.04);
    kit.box(lamp, [w - 0.12, 0.016, d - 0.12], [x, y + h - 0.075, z]);
  };
  slab([4.5, 0.95, 3.1], [-0.3, 0, 0.3], hall, 2);
  slab([4.7, 0.9, 2.3], [0.35, 1.02, -0.45], offices, 6);
  slab([2.7, 0.85, 3], [-0.9, 1.98, 0], offices, 9);
  // Posts carry the floor that sticks out.
  for (const z of [0.3, -1.3]) kit.rod(steel, [2.45, 0, z], [2.45, 1, z], 0.05);
  // The garden on the first roof.
  kit.box(wood, [1.9, 0.03, 0.9], [1, 1.04, 1.25]);
  for (const [x, z] of [
    [0.2, 1.5],
    [1.75, 1.1],
    [1.3, 1.55],
  ]) {
    kit.add(leaf, new THREE.IcosahedronGeometry(0.2, 1), [x, 1.24, z]);
  }
  kit.add(glass, new THREE.BoxGeometry(2, 0.22, 0.02), [1, 1.16, 1.78]);
  // The terrace on top, with umbrellas.
  kit.box(wood, [2.2, 0.03, 2.5], [-0.9, 2.9, 0]);
  for (const z of [-0.7, 0.6]) {
    kit.rod(steel, [-0.9, 2.9, z], [-0.9, 3.35, z], 0.018, 6);
    kit.add(z > 0 ? orange : white, new THREE.ConeGeometry(0.42, 0.16, 8), [
      -0.9,
      3.38,
      z,
    ]);
  }
  kit.box(dark, [0.9, 0.62, 0.05], [0.6, 0.02, 1.86]);
  kit.box(accent, [1.1, 0.04, 0.3], [0.6, 0.68, 1.95]);
  addPerson(kit, white, orange, [0.5, 0, 2.2], 2.4);
  addPerson(kit, orange, white, [0.8, 0, 2.3], -1.9);
  return { group: parts(kit.build()) };
};

/** A glass dome over the simulator, with a smaller one for each level. */
const drivers: Build = (materials, level) => {
  const { shell, steel, dark, glass, hall, lamp, cool, accent, orange, white } =
    materials;
  const kit = new Kit();
  const dome = (
    [x, y, z]: Triple,
    radius: number,
    ribs: number,
    thick: number,
  ) => {
    kit.add(
      glass,
      new THREE.SphereGeometry(radius, 48, 20, 0, 7, 0, Math.PI / 2),
      [x, y, z],
    );
    for (let i = 0; i < ribs; i++) {
      const turn = (i / ribs) * Math.PI;
      kit.add(
        steel,
        new THREE.TorusGeometry(radius, thick, 6, 40, Math.PI),
        [x, y, z],
        [0, turn, 0],
      );
    }
    for (const up of [0.34, 0.64, 0.88]) {
      kit.add(
        steel,
        new THREE.TorusGeometry(
          radius * Math.sqrt(1 - up * up),
          thick * 0.8,
          6,
          56,
        ),
        [x, y + radius * up, z],
        [Math.PI / 2, 0, 0],
      );
    }
  };
  kit.add(
    hall,
    new THREE.CylinderGeometry(2.05, 2.05, 0.5, 64, 1, true),
    [0, 0.25, 0],
  );
  kit.add(shell, new THREE.CylinderGeometry(2.3, 2.3, 0.13, 64), [0, 0.53, 0]);
  kit.add(
    accent,
    new THREE.TorusGeometry(2.31, 0.022, 8, 96),
    [0, 0.5, 0],
    [Math.PI / 2, 0, 0],
  );
  dome([0, 0.6, 0], 1.95, 8, 0.022);
  // The simulator inside: a screen that wraps around a car on legs.
  kit.add(
    cool,
    new THREE.CylinderGeometry(1.2, 1.2, 0.62, 40, 1, true, 2.3, 3.1),
    [0, 1.02, 0],
  );
  kit.add(dark, new THREE.CylinderGeometry(0.62, 0.72, 0.1, 32), [0, 0.64, 0]);
  for (let i = 0; i < 3; i++) {
    const turn = (i / 3) * Math.PI * 2;
    kit.rod(
      steel,
      [Math.cos(turn) * 0.5, 0.68, Math.sin(turn) * 0.5],
      [Math.cos(turn + 0.7) * 0.25, 0.92, Math.sin(turn + 0.7) * 0.25],
      0.03,
    );
  }
  const spots: [number, number][] = [
    [-2.1, 2.1],
    [2.1, 2.1],
    [2.2, -2],
    [-2.2, -2],
  ];
  for (const [x, z] of spots.slice(0, level)) {
    const [inX, inZ] = [x * 0.72, z * 0.72];
    kit.add(shell, new THREE.CylinderGeometry(0.72, 0.76, 0.24, 32), [
      x,
      0.12,
      z,
    ]);
    kit.add(
      accent,
      new THREE.TorusGeometry(0.735, 0.014, 6, 48),
      [x, 0.23, z],
      [Math.PI / 2, 0, 0],
    );
    dome([x, 0.24, z], 0.64, 5, 0.013);
    kit.add(lamp, new THREE.CylinderGeometry(0.3, 0.36, 0.2, 20), [x, 0.34, z]);
    kit.rod(shell, [inX, 0.2, inZ], [x, 0.2, z], 0.2, 12);
  }
  // The door, and two drivers in front of it.
  kit.box(dark, [0.7, 0.44, 0.1], [0.3, 0.02, 2.05]);
  addPerson(kit, orange, white, [0.05, 0, 2.5], 0.3);
  addPerson(kit, white, orange, [0.5, 0, 2.48], -0.5);
  const car = buildCar(materials, orange, white);
  car.position.set(0, 0.95, 0);
  car.scale.setScalar(0.72);
  return {
    group: parts(kit.build(), car),
    update: (seconds) => {
      car.rotation.set(
        Math.sin(seconds * 2.3) * 0.09,
        Math.PI * 1.25 + Math.sin(seconds * 0.9) * 0.16,
        Math.sin(seconds * 1.7) * 0.12,
      );
    },
  };
};

/** A row of garages, one more for each level, and a pit box to practice in. */
const practice: Build = (materials, level) => {
  const { shell, gray, dark, steel, orange, white, lamp, cool, accent } =
    materials;
  const kit = new Kit();
  const bays = 2 + level;
  const wide = 1.14;
  const long = bays * wide;
  // Grows from the left end of the plot to the right.
  const start = -3.5;
  const middle = start + long / 2;
  const back = -1.75;
  kit.box(shell, [long + 0.16, 1.16, 1.5], [middle, 0, back], 0, 0.03);
  kit.box(
    materials.roof,
    [long + 0.36, 0.1, 1.9],
    [middle, 1.16, back + 0.1],
    0,
    0.03,
  );
  kit.box(accent, [long + 0.3, 0.03, 0.02], [middle, 1.19, back + 1.06]);
  for (let i = 0; i < bays; i++) {
    const x = start + (i + 0.5) * wide;
    kit.box(dark, [wide - 0.1, 0.9, 0.04], [x, 0, back + 0.75]);
    kit.box(lamp, [wide - 0.22, 0.8, 0.03], [x, 0.03, back + 0.765]);
    kit.box(
      i % 2 ? white : orange,
      [wide - 0.1, 0.13, 0.05],
      [x, 0.9, back + 0.77],
    );
    // Tool benches and tire stacks as dark shapes against the light.
    kit.box(dark, [0.34, 0.3, 0.1], [x - 0.28, 0, back + 0.82]);
    for (let tire = 0; tire < 3; tire++) {
      kit.add(
        materials.rubber,
        new THREE.CylinderGeometry(0.1, 0.1, 0.09, 14),
        [x + 0.34, 0.05 + tire * 0.095, back + 0.95],
      );
    }
    kit.box(gray, [0.5, 0.26, 0.5], [x, 1.26, back - 0.2], 0, 0.03);
  }
  // A lookout for the coaches at the top level.
  if (level >= 4) {
    kit.add(materials.hall, windowBox([2, 0.55, 1.1], 0.33, 0.55, 3), [
      middle,
      1.55,
      back,
    ]);
    kit.box(shell, [2.2, 0.09, 1.3], [middle, 1.82, back], 0, 0.03);
  }

  // The box painted on the ground.
  const [boxX, boxZ] = [0.2, 1.1];
  kit.box(dark, [4.6, 0.02, 1.9], [boxX, 0.03, boxZ]);
  for (const z of [-0.86, 0.86]) {
    kit.box(accent, [4.3, 0.012, 0.05], [boxX, 0.05, boxZ + z]);
  }
  for (const x of [-2.15, 2.15]) {
    kit.box(accent, [0.05, 0.012, 1.77], [boxX + x, 0.05, boxZ]);
  }
  // The crew, around the car's wheels.
  for (const x of [-0.5, 0.5]) {
    for (const z of [-0.62, 0.62]) {
      addPerson(
        kit,
        orange,
        white,
        [boxX + x, 0.03, boxZ + z],
        z > 0 ? Math.PI : 0,
      );
      kit.add(
        materials.rubber,
        new THREE.CylinderGeometry(0.1, 0.1, 0.1, 16),
        [boxX + x + 0.24, 0.14, boxZ + z * 1.05],
        [Math.PI / 2, 0, 0],
      );
    }
  }
  addPerson(kit, white, orange, [boxX + 1.15, 0.03, boxZ], -Math.PI / 2);
  addPerson(kit, orange, white, [boxX - 1.05, 0.03, boxZ], Math.PI / 2);

  // The gantry with five starting lights.
  const gate = boxX + 2.15;
  for (const z of [-1.1, 1.1]) {
    kit.rod(steel, [gate, 0, boxZ + z], [gate, 1.5, boxZ + z], 0.045);
  }
  kit.box(dark, [0.14, 0.34, 2.3], [gate, 1.36, boxZ]);
  const bulbs = [0, 1, 2, 3, 4].map((i) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 16, 10),
      materials.red.clone(),
    );
    // They face the player as well as the car.
    bulb.position.set(gate + 0.06, 1.53, boxZ + (i - 2) * 0.4);
    return bulb;
  });
  for (let x = -3.3; x < 3.4; x += 0.7) {
    kit.box(cool, [0.3, 0.02, 0.04], [x, 0.03, 2.65]);
  }
  const car = buildCar(materials, orange, white);
  car.position.set(boxX, 0.05, boxZ);
  car.rotation.y = Math.PI / 2;
  return {
    group: parts(kit.build(), car, ...bulbs),
    update: (seconds) => {
      const now = seconds % 10;
      bulbs.forEach((bulb, i) => {
        const on = now > 1 + i * 0.9 && now < 7;
        (bulb.material as THREE.MeshBasicMaterial).color
          .set("#ff1a10")
          .multiplyScalar(on ? 7 : 0.08);
      });
      // Up on the jacks while the wheels are changed.
      const up = THREE.MathUtils.smoothstep(now, 7.2, 7.5);
      const down = THREE.MathUtils.smoothstep(now, 9.4, 9.6);
      car.position.y = 0.05 + (up - down) * 0.06;
    },
  };
};

export const BUILD: Record<BuildingId, Build> = {
  hq,
  development,
  staff,
  drivers,
  practice,
};

/** A crane and scaffolding, for as long as an upgrade is being built. */
export function buildWorks(id: BuildingId, materials: Materials): Building {
  const { w, d, high } = SITES[id];
  const { orange, steel, gray, lamp, wood } = materials;
  const kit = new Kit();
  const top = high + 2.6;
  const [x, z] = [w / 2 - 0.35, d / 2 - 0.4];
  const post = (a: Triple, b: Triple, radius = 0.022) =>
    kit.rod(orange, a, b, radius, 5);
  const half = 0.13;
  for (const [sideX, sideZ] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ]) {
    post(
      [x + sideX * half, 0, z + sideZ * half],
      [x + sideX * half, top, z + sideZ * half],
      0.028,
    );
  }
  for (let y = 0; y < top - 0.2; y += 0.34) {
    const flip = Math.round(y / 0.34) % 2 ? 1 : -1;
    for (const side of [-1, 1]) {
      post(
        [x - half * flip, y, z + side * half],
        [x + half * flip, y + 0.34, z + side * half],
      );
      post(
        [x + side * half, y, z - half * flip],
        [x + side * half, y + 0.34, z + half * flip],
      );
    }
  }
  kit.box(gray, [0.8, 0.2, 0.8], [x, 0, z]);
  // Scaffolding along the front, with boards to walk on.
  const [left, right] = [-w / 2 + 0.5, -w / 2 + 0.5 + Math.min(4, w * 0.5)];
  const front = d / 2 - 0.5;
  const tall = Math.min(2.2, high * 0.6);
  for (let at = left; at <= right + 0.01; at += (right - left) / 5) {
    for (const deep of [front, front - 0.4]) {
      kit.rod(steel, [at, 0, deep], [at, tall + 0.2, deep], 0.02, 5);
    }
  }
  for (let y = 0.5; y <= tall; y += 0.56) {
    kit.box(
      wood,
      [right - left + 0.2, 0.03, 0.4],
      [(left + right) / 2, y, front - 0.2],
    );
    kit.rod(steel, [left, y + 0.25, front], [right, y + 0.25, front], 0.016, 5);
  }
  for (let i = 0; i < 4; i++) {
    kit.box(
      i % 2 ? orange : steel,
      [0.5, 0.12, 0.3],
      [right + 0.5, (i % 2) * 0.12, front - 0.5 - Math.floor(i / 2) * 0.4],
    );
  }

  const arm = new Kit();
  const reach = Math.min(5.2, w * 0.72);
  for (const y of [0, 0.24]) {
    arm.rod(orange, [-1.4, y, 0], [reach - y * 3, y, 0], 0.03, 5);
  }
  for (let at = -1.4; at < reach - 0.9; at += 0.3) {
    arm.rod(orange, [at, 0, 0], [at + 0.15, 0.24, 0], 0.016, 4);
    arm.rod(orange, [at + 0.15, 0.24, 0], [at + 0.3, 0, 0], 0.016, 4);
  }
  arm.rod(orange, [0, 0, 0], [0, 0.95, 0], 0.035, 5);
  arm.rod(steel, [0, 0.95, 0], [reach * 0.72, 0.24, 0], 0.012, 4);
  arm.rod(steel, [0, 0.95, 0], [-1.3, 0.2, 0], 0.012, 4);
  arm.box(gray, [0.42, 0.42, 0.3], [-1.25, -0.34, 0]);
  arm.box(lamp, [0.24, 0.22, 0.26], [0.22, -0.28, 0.14]);
  const hook = new Kit()
    .rod(steel, [0, 0, 0], [0, -1.5, 0], 0.012, 4)
    .box(orange, [0.9, 0.1, 0.2], [0, -1.62, 0])
    .build();
  const jib = parts(arm.build(), hook);
  jib.position.set(x, top, z);
  return {
    group: parts(kit.build(), jib),
    update: (seconds) => {
      // Swings to and fro over the building.
      jib.rotation.y = -2.35 + Math.sin(seconds * 0.16 + w) * 0.7;
      hook.position.x = reach * (0.55 + Math.sin(seconds * 0.23) * 0.25);
    },
  };
}
