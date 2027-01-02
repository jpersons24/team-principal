import * as THREE from "three";
import { quiet } from "../three/camera";
import { Kit, type Triple } from "../three/kit";
import { ORANGE } from "./materials";
import {
  buildPerson,
  CROUCHING,
  glance,
  STANDING,
  type Person,
} from "./people";
import { buildCarBody, buildWheel, HUBS } from "./race-car";
import { addScreen, addTires, buildShell, type BuildRoom } from "./room";

const WIDE = 11.5;
const HIGH = 4.2;
const DEEP = 11;
/** Seconds from one practice stop to the next. */
const ROUND = 9;
/** When the clock on the wall starts and stops. */
const START = 1;
const END = 3.9;
const RAISED = 0.13;

/** 0 before a moment, 1 after another one, and smooth in between. */
const between = (time: number, from: number, to: number) =>
  quiet(THREE.MathUtils.clamp((time - from) / (to - from), 0, 1));

/** How high the car is, in a round. */
const lift = (time: number) =>
  RAISED * (between(time, START, 1.3) - between(time, 3.65, END));

/**
 * Where the wheel is on its way from a carrier's hands onto the car: 0 to 1.
 * The wheel that comes off runs the same way back.
 */
const taken = (time: number) => between(time, 1.75, 2.55);
const given = (time: number) => between(time, 2.2, 3.05);
/** Whether the gun is on the nut. */
const gun = (time: number) =>
  between(time, 1.15, 1.4) -
  between(time, 1.7, 1.9) +
  between(time, 3, 3.2) -
  between(time, 3.55, 3.8);

interface Corner {
  side: number;
  hub: Triple;
  wheels: THREE.Group[];
  carriers: Person[];
  gunner: Person;
  tool: THREE.Group;
}

/** The garage where the crew practices pit stops, over and over. */
export const buildPractice: BuildRoom = ({ materials }) => {
  const group = new THREE.Group();
  const kit = new Kit();
  const { dark, steel, orange, white, panel, accent, rubber } = materials;
  const back = -DEEP / 2;
  const side = WIDE / 2;
  buildShell(kit, materials, [WIDE, HIGH, DEEP], { lights: [-2.6, 0, 2.6] });

  const tone = (color: string) =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const rings = {
    red: tone("#ff3b3b"),
    yellow: tone("#ffc53d"),
    white: tone("#f2f5f8"),
    green: tone("#3ec46a"),
    blue: tone("#4b9bff"),
  };

  // The box on the floor.
  const paint = new THREE.MeshBasicMaterial({ color: "#c9d0d8" });
  for (const s of [-1, 1]) {
    kit.box(paint, [0.07, 0.004, 7], [s * 1.5, 0, 0]);
    kit.box(paint, [3.07, 0.004, 0.07], [0, 0, s * 3.5]);
  }
  kit.box(accent, [2.9, 0.005, 0.07], [0, 0, 2.95]);
  for (const [x, , z] of HUBS) {
    kit.box(accent, [0.05, 0.005, 0.5], [x * 1.42, 0, z]);
  }

  const car = new THREE.Group();
  car.add(buildCarBody(materials));
  group.add(car);

  const overalls = {
    top: materials.suit,
    yoke: materials.navy,
    legs: materials.suit,
    longSleeves: true,
    head: "helmet" as const,
  };
  const corners: Corner[] = HUBS.map((hub, i) => {
    const s = Math.sign(hub[0]);
    const front = i < 2;
    const wheels = [rings.yellow, rings.red].map((ring) => {
      const wheel = buildWheel(materials, front, ring);
      wheel.rotation.y = s > 0 ? 0 : Math.PI;
      group.add(wheel);
      return wheel;
    });
    const carriers = [1, -1].map(() => {
      const person = buildPerson(
        materials,
        overalls,
        {
          hips: [0.66, -0.14],
          lean: 0.52,
          feet: [
            [0.2, 0.08, 0.16],
            [-0.2, 0.08, -0.22],
          ],
          hands: STANDING.hands,
        },
        true,
      );
      group.add(person.group);
      return person;
    });
    const gunner = buildPerson(materials, overalls, CROUCHING, true);
    gunner.group.rotation.y = -s * (Math.PI / 2);
    gunner.group.position.set(s * 1.83, 0, hub[2]);
    group.add(gunner.group);

    // The wheel gun, which points along +z.
    const parts = new Kit();
    parts.rod(orange, [0, 0, -0.2], [0, 0, 0.06], 0.05, 20);
    parts.rod(steel, [0, 0, 0.06], [0, 0, 0.2], 0.032, 18);
    parts.rod(dark, [0, 0, -0.1], [0, -0.2, -0.13], 0.024, 12);
    parts.rod(dark, [0, 0, -0.2], [0, 0, -0.25], 0.04, 18);
    const tool = parts.build();
    gunner.group.add(tool);
    // Its hose runs up to the gantry.
    kit.add(
      rubber,
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 1.95, 0.33, hub[2]),
          new THREE.Vector3(s * 2.35, 0.12, hub[2] + 0.25),
          new THREE.Vector3(s * 2.7, 0.5, hub[2] + 0.3),
          new THREE.Vector3(s * 2.75, 2, hub[2] + 0.2),
          new THREE.Vector3(s * 2.6, 3.3, hub[2]),
        ]),
        40,
        0.014,
        8,
      ),
    );
    return { side: s, hub, wheels, carriers, gunner, tool };
  });
  // The gantry over the box.
  for (const s of [-1, 1]) {
    kit.box(panel, [0.12, 0.12, 7.4], [s * 2.6, 3.28, 0], 0, 0.02);
    for (const z of [-3, 3])
      kit.rod(dark, [s * 2.6, 3.3, z], [s * 2.6, HIGH, z], 0.03);
    for (const [, , z] of HUBS.slice(s > 0 ? 0 : 1).filter(
      (_, i) => i % 2 === 0,
    )) {
      kit.add(
        dark,
        new THREE.CylinderGeometry(0.15, 0.15, 0.09, 28),
        [s * 2.6, 3.24, z],
        [0, 0, Math.PI / 2],
      );
    }
  }

  // Jacks at both ends, and who works them.
  const jacks = [1, -1].map((end) => {
    const person = buildPerson(
      materials,
      overalls,
      {
        ...STANDING,
        hips: [0.88, -0.1],
        lean: 0.25,
        feet: [
          [0.17, 0.08, 0.2],
          [-0.15, 0.08, -0.2],
        ],
      },
      true,
    );
    const nose = end > 0 ? 2.75 : 2.3;
    person.group.position.set(0, 0, end * (nose + 1.3));
    person.group.rotation.y = end > 0 ? Math.PI : 0;
    const parts = new Kit();
    parts.rod(orange, [0, 0, 0], [0, 0, -1], 0.024, 12);
    parts.rod(dark, [-0.24, 0, -1], [0.24, 0, -1], 0.02, 12);
    parts.box(steel, [0.3, 0.05, 0.3], [0, -0.03, 0.14], 0, 0.02);
    for (const x of [-0.16, 0.16]) {
      parts.add(
        rubber,
        new THREE.CylinderGeometry(0.07, 0.07, 0.04, 20),
        [x, -0.02, 0],
        [0, 0, Math.PI / 2],
      );
    }
    const jack = parts.build();
    // In the person's space, where the car is at +z.
    jack.position.set(0, 0.1, 1.3);
    person.group.add(jack);
    group.add(person.group);
    return { person, jack };
  });

  // Who leads the crew watches the clock.
  const chief = buildPerson(
    materials,
    {
      ...overalls,
      top: materials.pale,
      yoke: materials.suit,
      legs: materials.cloth,
      head: "headset",
      skin: 1,
      hair: 0,
    },
    {
      ...STANDING,
      hands: [
        [0.1, 1.13, 0.29],
        [-0.13, 1.1, 0.27],
      ],
    },
  );
  const board = new Kit();
  board.add(
    dark,
    new THREE.BoxGeometry(0.24, 0.32, 0.012),
    [0, 1.15, 0.33],
    [-0.9, 0, 0],
  );
  board.add(
    materials.shell,
    new THREE.BoxGeometry(0.21, 0.28, 0.006),
    [0, 1.157, 0.325],
    [-0.9, 0, 0],
  );
  chief.group.add(board.build());
  chief.group.position.set(3.15, 0, 0.1);
  chief.group.rotation.y = -Math.PI / 2;
  group.add(chief.group);

  // The clock on the back wall.
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 256;
  const pen = canvas.getContext("2d")!;
  const shown = new THREE.CanvasTexture(canvas);
  shown.colorSpace = THREE.SRGBColorSpace;
  addScreen(
    kit,
    materials,
    new THREE.MeshBasicMaterial({
      map: shown,
      color: new THREE.Color(1.7, 1.7, 1.7),
    }),
    [3.3, 1.1],
    [0, 2.9, back + 0.14],
  );
  let drawn = "";
  const drawClock = (time: number) => {
    const text =
      time < START ? "0.00" : (Math.min(time, END) - START).toFixed(2);
    if (text === drawn) return;
    drawn = text;
    pen.fillStyle = "#080b10";
    pen.fillRect(0, 0, 768, 256);
    pen.fillStyle = time >= END ? "#3dff8b" : ORANGE;
    pen.font = "900 220px Arial, sans-serif";
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(text, 384, 140);
    shown.needsUpdate = true;
  };

  // A roller door below it, with a stripe in the team's color.
  kit.box(dark, [5.2, 2.15, 0.06], [0, 0, back + 0.07]);
  for (let i = 0; i < 15; i++) {
    kit.box(
      panel,
      [5, 0.125, 0.05],
      [0, 0.03 + i * 0.14, back + 0.11],
      0,
      0.02,
    );
  }
  for (const s of [-1, 1]) {
    kit.box(orange, [0.16, 2.25, 0.16], [s * 2.62, 0, back + 0.1], 0, 0.02);
    kit.box(accent, [0.03, 2.1, 0.02], [s * 2.62, 0.08, back + 0.19]);
  }
  kit.box(orange, [5.4, 0.16, 0.16], [0, 2.16, back + 0.1], 0, 0.02);

  // Tires on racks along the walls.
  const order = [rings.red, rings.yellow, rings.white, rings.green, rings.blue];
  for (const s of [-1, 1]) {
    const x = s * (side - 0.42);
    for (const [row, y] of [0.35, 1.2, 2.05].entries()) {
      for (const out of [-0.18, 0.18]) {
        kit.rod(steel, [x + out, y, -4.2], [x + out, y, 1.2], 0.022);
      }
      for (let i = 0; i < 6; i++) {
        const z = -3.85 + i * 0.82;
        kit.add(
          rubber,
          new THREE.TorusGeometry(0.265, 0.1, 12, 40),
          [x, y + 0.37, z],
          [0, Math.PI / 2, 0],
          [1, 1, 1.6],
        );
        kit.add(
          dark,
          new THREE.CylinderGeometry(0.2, 0.2, 0.24, 28),
          [x, y + 0.37, z],
          [0, 0, Math.PI / 2],
        );
        kit.add(
          order[(i + row * 2 + (s > 0 ? 1 : 0)) % 5],
          new THREE.TorusGeometry(0.276, 0.01, 6, 44),
          [x - s * 0.155, y + 0.37, z],
          [0, Math.PI / 2, 0],
        );
      }
    }
    for (const z of [-4.2, -1.5, 1.2]) {
      for (const out of [-0.22, 0.22]) {
        kit.rod(dark, [x + out, 0, z], [x + out, 2.9, z], 0.026);
      }
    }
  }
  addTires(kit, materials, rings.red, [-side + 0.8, 0, 2.2], 3);
  addTires(kit, materials, rings.white, [side - 0.8, 0, 2.2], 2);
  kit.box(orange, [0.9, 0.95, 0.55], [-3.6, 0, back + 0.5], 0, 0.03);
  kit.box(white, [0.94, 0.05, 0.6], [-3.6, 0.95, back + 0.5], 0, 0.015);
  group.add(kit.build());

  const moveCorner = (
    { side: s, hub, wheels, carriers, gunner, tool }: Corner,
    time: number,
    turn: number,
    up: number,
  ) => {
    const even = turn % 2 === 0;
    // One wheel comes off as the other goes on. Next round they swap jobs.
    wheels.forEach((wheel, i) => {
      const comesOff = (i === 0) === even;
      const onCar = comesOff ? 1 - taken(time) : given(time);
      // Each wheel stays with the same carrier, one on each side of the gun.
      const along = i === 0 ? 1 : -1;
      const hold: Triple = [s * 1.42, 0.5, hub[2] + along * 0.8];
      const out = Math.min(1, (1 - onCar) * 2.2);
      const aside = quiet(
        THREE.MathUtils.clamp((1 - onCar - 0.18) / 0.82, 0, 1),
      );
      wheel.position.set(
        hub[0] + (hold[0] - hub[0]) * out,
        THREE.MathUtils.lerp(hub[1] + up, hold[1], aside),
        THREE.MathUtils.lerp(hub[2], hold[2], aside),
      );
      const carrier = carriers[i];
      const busy = comesOff
        ? between(time, 1, 1.6)
        : 1 - between(time, 3.15, 3.8);
      const near = comesOff ? busy * (1 - taken(time)) : given(time) * busy;
      const person = carrier.group;
      person.position.set(
        s * THREE.MathUtils.lerp(2.08, 1.72, near),
        0,
        hub[2] + along * THREE.MathUtils.lerp(0.86, 0.5, near),
      );
      person.rotation.y = -s * (Math.PI / 2) + s * along * near * 0.35;
      person.updateMatrixWorld();
      const grip = (ahead: number): Triple => {
        const at = person.worldToLocal(
          group.localToWorld(
            new THREE.Vector3(
              wheel.position.x + s * 0.05,
              wheel.position.y,
              wheel.position.z + ahead * 0.37,
            ),
          ),
        );
        return [at.x, at.y, at.z];
      };
      const rest: [Triple, Triple] = [
        [0.24, 0.72, 0.42],
        [-0.24, 0.72, 0.42],
      ];
      // The left hand is at +x, which is toward -z or +z by side.
      const hands = [grip(s), grip(-s)];
      const mixed = hands.map((at, k) =>
        at.map((value, n) => THREE.MathUtils.lerp(rest[k][n], value, busy)),
      ) as [Triple, Triple];
      carrier.reach(mixed);
      carrier.head.rotation.x = 0.3;
    });

    const on = gun(time);
    const shake = on > 0.95 ? Math.sin(time * 90) * 0.004 : 0;
    const reachTo = 0.42 + on * 0.24;
    tool.position.set(shake, hub[1] + up * on + 0.02, reachTo);
    gunner.reach([
      [0.05, hub[1] + 0.02 + up * on, reachTo + 0.03],
      [-0.03, hub[1] - 0.1 + up * on, reachTo - 0.12],
    ]);
    gunner.head.rotation.x = 0.25;
  };

  const update = (clock: number) => {
    const turn = Math.floor(clock / ROUND);
    const time = clock - turn * ROUND;
    const up = lift(time);
    car.position.y = up;
    for (const corner of corners) moveCorner(corner, time, turn, up);
    for (const { person, jack } of jacks) {
      const down = up / RAISED;
      const angle = 0.72 - down * 0.24;
      jack.rotation.x = angle;
      const y = 0.1 + Math.sin(angle);
      const z = 1.3 - Math.cos(angle);
      person.reach([
        [0.19, y, z],
        [-0.19, y, z],
      ]);
      person.head.rotation.x = 0.2;
    }
    glance(chief, clock, 4, [0, 0.12], 0.5);
    drawClock(time);
  };

  return {
    group,
    heads: [chief.head],
    shots: [
      {
        from: [-3.1, 3.05, 5.1],
        to: [-1.9, 2.85, 5.25],
        at: [0.25, 0.75, -0.2],
        angle: 50,
      },
      {
        from: [-4.1, 2.15, 3.6],
        to: [-4, 2.3, 2.6],
        at: [-0.7, 0.55, 1],
        angle: 46,
      },
      {
        from: [4.3, 2.3, 4.6],
        to: [3.7, 2.5, 5],
        at: [0, 0.8, -0.3],
        angle: 50,
      },
    ],
    floor: { color: "#333b45", shine: 16 },
    glow: { color: ORANGE, fill: 1 },
    update,
  };
};
