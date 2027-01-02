import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { CIRCUITS } from "@/data/circuits";
import { CALENDAR_2026 } from "@/data/tracks";
import { buildLap, momentAt } from "../simulator/lap";
import { Kit, type Triple } from "../three/kit";
import { screenMaterial } from "./materials";
import { buildPerson, glance, SEATED, STANDING, type Person } from "./people";
import { addPlant, addScreen, buildShell, type BuildRoom } from "./room";

const WIDE = 11;
const HIGH = 4.2;
const DEEP = 9.5;
const MAP = { wide: 4.4, high: 2.3, y: 2.35 };
const COLORS = [
  "#ff5a1f",
  "#58a6ff",
  "#ffc53d",
  "#4cc96c",
  "#e6f1ff",
  "#b15cff",
];

/** The circuit on the big screen, and where a car is on it. */
function buildMap(trackId: string) {
  const track = CALENDAR_2026.find(({ id }) => id === trackId)!;
  const lap = buildLap(CIRCUITS[trackId], track.lengthKm);
  const range = (values: Float64Array) => {
    const low = values.reduce((a, b) => Math.min(a, b));
    const high = values.reduce((a, b) => Math.max(a, b));
    return { middle: (low + high) / 2, size: high - low };
  };
  const x = range(lap.x);
  const z = range(lap.z);
  const scale = Math.min((MAP.wide - 0.9) / x.size, (MAP.high - 0.85) / z.size);
  const place = (atX: number, atZ: number): [number, number] => [
    (atX - x.middle) * scale,
    -(atZ - z.middle) * scale - 0.08,
  ];
  const pixels = 360;
  const shown = screenMaterial(MAP.wide * pixels, MAP.high * pixels, (pen) => {
    pen.strokeStyle = "#0f2c40";
    pen.lineWidth = 2;
    for (let i = 0; i < 20; i++) pen.strokeRect(i * 90, -5, 90, 1000);
    for (let i = 0; i < 12; i++) pen.strokeRect(-5, i * 90, 2000, 90);
    const draw = (color: string, width: number, from = 0, to = 1) => {
      pen.strokeStyle = color;
      pen.lineWidth = width;
      pen.beginPath();
      for (let i = Math.floor(from * lap.count); i <= to * lap.count; i += 4) {
        const [across, up] = place(lap.x[i % lap.count], lap.z[i % lap.count]);
        pen.lineTo(
          (across + MAP.wide / 2) * pixels,
          (MAP.high / 2 - up) * pixels,
        );
      }
      pen.stroke();
    };
    draw("#04101a", 38, 0, 1.01);
    draw("#8fd0ff", 17, 0, 1.01);
    draw("#ff8152", 17, 0.33, 0.66);
    pen.fillStyle = "#e6f1ff";
    pen.font = "800 62px Arial, sans-serif";
    pen.fillText(track.circuit.toUpperCase(), 50, 90, MAP.wide * pixels - 100);
  });
  return {
    shown,
    at: (seconds: number) => {
      const moment = momentAt(lap, seconds);
      return place(moment.x, moment.z);
    },
  };
}

const graphs = (seed: number) =>
  screenMaterial(512, 320, (pen) => {
    if (seed % 3 === 0) {
      for (let row = 0; row < 7; row++) {
        pen.fillStyle = COLORS[(row + seed) % COLORS.length];
        pen.fillRect(24, 26 + row * 40, 9, 26);
        pen.fillStyle = row === seed % 5 ? "#ff8152" : "#5f9dc4";
        pen.fillRect(50, 32 + row * 40, 120, 14);
        pen.fillRect(
          210,
          32 + row * 40,
          250 - ((row * 7 + seed * 3) % 6) * 30,
          14,
        );
      }
      return;
    }
    for (let line = 0; line < 3; line++) {
      pen.strokeStyle = "#163c54";
      pen.lineWidth = 2;
      pen.strokeRect(20, 20 + line * 98, 472, 84);
      pen.strokeStyle = ["#ff8152", "#8fd0ff", "#6fd58a"][(line + seed) % 3];
      pen.lineWidth = 5;
      pen.beginPath();
      for (let x = 0; x <= 60; x++) {
        const wave =
          Math.sin(x * 0.31 + seed * 2 + line) * 0.5 +
          Math.sin(x * 0.83 + seed + line * 3) * 0.3;
        pen.lineTo(24 + x * 7.7, 62 + line * 98 - wave * 36);
      }
      pen.stroke();
    }
  });

/** The control room: two rows of engineers in front of the big screens. */
export const buildStaff: BuildRoom = ({ materials, trackId }) => {
  const group = new THREE.Group();
  const kit = new Kit();
  const { dark, steel, shell, panel, accent, cool, leather, desk } = materials;
  const back = -DEEP / 2;
  buildShell(kit, materials, [WIDE, HIGH, DEEP], { lights: [-3.3, 3.3] });

  // The big screen with the next circuit, and one on each side of it.
  const map = buildMap(trackId);
  addScreen(
    kit,
    materials,
    map.shown,
    [MAP.wide, MAP.high],
    [0, MAP.y, back + 0.14],
  );
  kit.box(
    cool,
    [MAP.wide, 0.02, 0.02],
    [0, MAP.y - MAP.high / 2 - 0.08, back + 0.12],
  );
  const pictures = [0, 1, 2, 3, 4, 5].map(graphs);
  for (const side of [-1, 1]) {
    for (const [row, y] of [2.95, 1.76].entries()) {
      addScreen(
        kit,
        materials,
        pictures[(row * 2 + (side > 0 ? 1 : 0) + row) % 6],
        [1.8, 1.1],
        [side * 3.42, y, back + 0.42],
        side * -0.34,
      );
    }
  }

  const dots = COLORS.map((color, i) => {
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(i ? 0.045 : 0.07, 24),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(i ? 1.6 : 2.4),
      }),
    );
    group.add(dot);
    return dot;
  });

  // Desks: the second row stands a step higher.
  const people: { person: Person; seed: number }[] = [];
  const heads: THREE.Object3D[] = [];
  const rows: [z: number, up: number, seats: number[]][] = [
    [-1.55, 0, [-1.75, 0, 1.75]],
    [1.05, 0.28, [-1.75, 0, 1.75]],
  ];
  kit.box(dark, [6.6, 0.28, 2.9], [0, 0, 1.55], 0, 0.02);
  kit.box(accent, [6.6, 0.02, 0.02], [0, 0.24, 0.09]);
  rows.forEach(([z, up, seats], row) => {
    kit.box(desk, [5.9, 0.05, 0.85], [0, up + 0.72, z], 0, 0.02);
    kit.box(panel, [5.7, 0.72, 0.05], [0, up, z - 0.36], 0, 0.01);
    kit.box(accent, [5.7, 0.015, 0.012], [0, up + 0.62, z - 0.39]);
    for (const x of [-2.85, -0.88, 0.88, 2.85]) {
      kit.box(dark, [0.06, 0.72, 0.75], [x, up, z], 0, 0.01);
    }
    seats.forEach((x, i) => {
      for (const side of [-1, 1]) {
        addScreen(
          kit,
          materials,
          pictures[(i * 2 + row * 3 + (side > 0 ? 1 : 0)) % 6],
          [0.62, 0.38],
          [x + side * 0.34, up + 1.06, z - 0.18],
          side * -0.24,
        );
        kit.rod(
          dark,
          [x + side * 0.34, up + 0.77, z - 0.2],
          [x + side * 0.34, up + 0.9, z - 0.2],
          0.018,
        );
      }
      kit.box(dark, [0.42, 0.018, 0.14], [x, up + 0.77, z + 0.16], 0, 0.006);
      kit.box(
        dark,
        [0.06, 0.022, 0.1],
        [x + 0.32, up + 0.77, z + 0.17],
        0,
        0.01,
      );
      // The chair.
      const chair = z + 0.74;
      kit.box(leather, [0.5, 0.09, 0.48], [x, up + 0.43, chair], 0, 0.04);
      kit.add(
        leather,
        new RoundedBoxGeometry(0.46, 0.52, 0.07, 3, 0.03),
        [x, up + 0.84, chair + 0.25],
        [0.12, 0, 0],
      );
      kit.box(
        materials.suit,
        [0.3, 0.05, 0.02],
        [x, up + 0.98, chair + 0.3],
        0,
        0.008,
      );
      kit.rod(steel, [x, up + 0.07, chair], [x, up + 0.44, chair], 0.026);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        kit.rod(
          dark,
          [x, up + 0.09, chair],
          [x + Math.sin(a) * 0.27, up + 0.04, chair + Math.cos(a) * 0.27],
          0.017,
        );
      }
      const seed = row * 3 + i;
      const light = seed % 2 === 1;
      const person = buildPerson(
        materials,
        {
          top: light ? materials.pale : materials.suit,
          yoke: light ? materials.suit : materials.navy,
          legs: materials.cloth,
          head: "headset",
          skin: (seed * 3 + 1) % 4,
          hair: (seed * 5) % 4,
          longHair: seed % 3 === 1,
        },
        {
          ...SEATED,
          hands: [
            [0.13 + (seed % 2) * 0.13, 0.83, 0.5],
            [-0.14, 0.83, 0.5],
          ],
        },
      );
      person.group.position.set(x, up, chair);
      person.group.rotation.y = Math.PI;
      group.add(person.group);
      people.push({ person, seed });
    });
  });
  heads.push(people[1].person.head);

  // Who leads the office stands next to the first row.
  const chief = buildPerson(
    materials,
    {
      top: materials.navy,
      yoke: materials.suit,
      legs: materials.cloth,
      head: "headset",
      skin: 3,
      hair: 2,
    },
    {
      ...STANDING,
      hands: [
        [-0.07, 1.15, 0.2],
        [0.08, 1.18, 0.23],
      ],
    },
  );
  chief.group.position.set(3.75, 0, -1.15);
  chief.group.rotation.y = -2.2;
  heads.push(chief.head);
  group.add(chief.group);

  // Computers behind glass on the left, and plants.
  for (let i = 0; i < 4; i++) {
    const z = -2.6 + i * 0.85;
    const x = -WIDE / 2 + 0.46;
    kit.box(dark, [0.7, 2.2, 0.78], [x, 0, z], 0, 0.02);
    for (let k = 0; k < 9; k++) {
      kit.box(panel, [0.02, 0.15, 0.66], [x + 0.35, 0.18 + k * 0.215, z]);
      for (let n = 0; n < 5; n++) {
        kit.box(
          (k * 3 + n * 5 + i) % 7 === 0 ? accent : materials.green,
          [0.012, 0.016, 0.03],
          [x + 0.362, 0.25 + k * 0.215, z - 0.24 + n * 0.07],
        );
      }
    }
  }
  const right = WIDE / 2;
  addPlant(kit, materials, [right - 0.6, 0, back + 0.7], 1.15);
  addPlant(kit, materials, [-right + 0.7, 0, 1.6], 1.1);
  kit.box(panel, [0.6, 0.9, 2.2], [right - 0.36, 0, 0.9], 0, 0.02);
  kit.box(shell, [0.66, 0.04, 2.26], [right - 0.36, 0.9, 0.9], 0, 0.012);
  kit.box(dark, [0.34, 0.42, 0.3], [right - 0.36, 0.94, 0.4], 0, 0.04);
  for (let i = 0; i < 4; i++) {
    kit.add(shell, new THREE.CylinderGeometry(0.036, 0.03, 0.09, 20), [
      right - 0.36 - (i % 2) * 0.12,
      0.985,
      1 + i * 0.13,
    ] satisfies Triple);
  }
  group.add(kit.build());

  return {
    group,
    heads,
    shots: [
      {
        from: [-3.2, 2.75, 4.4],
        to: [-1.9, 2.6, 4.6],
        at: [0.35, 1.45, -2],
        angle: 50,
      },
      {
        from: [-2.3, 2.15, -3.7],
        to: [-1.3, 2.25, -3.9],
        at: [0.75, 0.95, -0.4],
        angle: 50,
      },
      {
        from: [4.5, 1.9, 1.9],
        to: [4.1, 2, 2.5],
        at: [-0.4, 1.4, -2.3],
        angle: 50,
      },
    ],
    floor: { color: "#1c3436", shine: 16 },
    glow: { color: "#58a6ff", fill: 1 },
    update: (clock) => {
      dots.forEach((dot, i) => {
        const [x, y] = map.at(20 + clock * 1.5 - i * 1.9);
        dot.position.set(x, MAP.y + y, back + 0.175 + (6 - i) * 0.001);
      });
      people.forEach(({ person, seed }) =>
        glance(person, clock, seed, [0, 0.06], 0.45),
      );
      glance(chief, clock, 9, [0, 0], 0.5);
    },
  };
};
