import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Lap, Moment } from "./lap";
import type { Screen } from "./screen";

// The hall around the rig: walls with light strips, a ring of light above the
// driver, and the engineers' desks with the lap on their monitors.

type Triple = [number, number, number];

const WIDTH = 15;
const DEPTH = 15;
const HEIGHT = 5.4;

export interface Room {
  group: THREE.Group;
  update: (moment: Moment, clock: number) => void;
  dispose: () => void;
}

function monitorPicture(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return { pen: canvas.getContext("2d")!, texture, width, height };
}

export function buildRoom(
  lap: Lap,
  accent: string,
  light: Screen["light"],
): Room {
  const group = new THREE.Group();
  const made: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(item: T): T => {
    made.push(item);
    return item;
  };

  const wall = keep(
    light(
      new THREE.MeshStandardMaterial({
        color: "#3a4557",
        roughness: 0.8,
        metalness: 0.1,
      }),
      { soft: 0.35, shine: 0.1, blur: 6 },
    ),
  );
  const panel = keep(
    light(
      new THREE.MeshStandardMaterial({
        color: "#2a3240",
        roughness: 0.55,
        metalness: 0.3,
      }),
      { soft: 0.35, shine: 0.25, blur: 5 },
    ),
  );
  const metal = keep(
    light(
      new THREE.MeshStandardMaterial({
        color: "#39424f",
        roughness: 0.4,
        metalness: 0.8,
      }),
      { soft: 0.2, shine: 0.6, blur: 4 },
    ),
  );
  const white = keep(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#dcecff").multiplyScalar(3.2),
    }),
  );
  const colored = keep(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accent).multiplyScalar(3),
    }),
  );

  const put = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    at: Triple,
    turn: Triple = [0, 0, 0],
    parent: THREE.Object3D = group,
    shadow = true,
  ) => {
    const mesh = new THREE.Mesh(keep(geometry), material);
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, round = 0.03) =>
    new RoundedBoxGeometry(w, h, d, 3, round);

  // Walls and ceiling.
  put(new THREE.PlaneGeometry(WIDTH, HEIGHT), wall, [
    0,
    HEIGHT / 2,
    -DEPTH / 2,
  ]);
  put(
    new THREE.PlaneGeometry(WIDTH, HEIGHT),
    wall,
    [0, HEIGHT / 2, DEPTH / 2],
    [0, Math.PI, 0],
  );
  for (const side of [-1, 1]) {
    put(
      new THREE.PlaneGeometry(DEPTH, HEIGHT),
      wall,
      [(side * WIDTH) / 2, HEIGHT / 2, 0],
      [0, -side * (Math.PI / 2), 0],
    );
  }
  put(
    new THREE.PlaneGeometry(WIDTH, DEPTH),
    panel,
    [0, HEIGHT, 0],
    [Math.PI / 2, 0, 0],
  );

  // Padded panels with slits of light between them, around the back half.
  const padding = box(1.36, 3.7, 0.14, 0.05);
  const slit = box(0.035, 3.7, 0.04, 0.01);
  for (let i = -5; i <= 5; i++) {
    const x = i * 1.5;
    put(padding, panel, [x, 2.15, DEPTH / 2 - 0.08]);
    if (i < 5) {
      put(
        slit,
        i % 3 === 0 ? colored : white,
        [x + 0.75, 2.15, DEPTH / 2 - 0.05],
        [0, 0, 0],
        group,
        false,
      );
    }
    for (const side of [-1, 1]) {
      const wallX = side * (WIDTH / 2 - 0.08);
      put(padding, panel, [wallX, 2.15, x], [0, Math.PI / 2, 0]);
      if (i < 5) {
        put(
          slit,
          i % 3 === 0 ? colored : white,
          [side * (WIDTH / 2 - 0.05), 2.15, x + 0.75],
          [0, Math.PI / 2, 0],
          group,
          false,
        );
      }
    }
  }

  // The ring of light, and the beams that carry it and the projectors.
  put(
    new THREE.TorusGeometry(1.75, 0.035, 12, 128),
    white,
    [0, 4.55, 0.2],
    [Math.PI / 2, 0, 0],
    group,
    false,
  );
  put(
    new THREE.TorusGeometry(1.75, 0.085, 12, 128),
    metal,
    [0, 4.64, 0.2],
    [Math.PI / 2, 0, 0],
    group,
    false,
  );
  for (const z of [-2.6, 0.2, 3]) {
    put(box(WIDTH, 0.14, 0.14), metal, [0, 5, z], [0, 0, 0], group, false);
  }
  for (const x of [-2.6, 2.6]) {
    put(box(0.14, 0.14, DEPTH), metal, [x, 5.15, 0], [0, 0, 0], group, false);
  }
  const lens = keep(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color("#bfe0ff").multiplyScalar(6),
    }),
  );
  for (const x of [-1, 0, 1]) {
    const projector = new THREE.Group();
    projector.position.set(x * 2.1, 4.66, -1.15 + Math.abs(x) * 0.5);
    projector.rotation.y = -x * 0.95;
    group.add(projector);
    put(box(0.56, 0.24, 0.66, 0.05), panel, [0, 0, 0], [0, 0, 0], projector);
    put(
      new THREE.CylinderGeometry(0.075, 0.09, 0.1, 32),
      metal,
      [0.1, -0.02, -0.36],
      [Math.PI / 2, 0, 0],
      projector,
    );
    put(
      new THREE.CircleGeometry(0.05, 32),
      lens,
      [0.1, -0.02, -0.415],
      [0, Math.PI, 0],
      projector,
      false,
    );
  }

  // The engineers' desks, left and right behind the rig.
  const map = monitorPicture(640, 400);
  const trace = monitorPicture(640, 400);
  const numbers = monitorPicture(640, 400);
  for (const { texture } of [map, trace, numbers]) keep(texture);
  const glass = (texture: THREE.Texture) =>
    keep(
      new THREE.MeshBasicMaterial({
        map: texture,
        color: new THREE.Color(1.35, 1.35, 1.35),
      }),
    );
  const shown = [
    glass(map.texture),
    glass(trace.texture),
    glass(numbers.texture),
  ];
  for (const side of [-1, 1]) {
    const desk = new THREE.Group();
    desk.position.set(side * 3.5, 0, 2.5);
    // The people at the desk look past the monitors, at the rig.
    desk.rotation.y = side * 0.62;
    group.add(desk);
    put(box(2.5, 0.07, 0.85), metal, [0, 0.76, 0.1], [0, 0, 0], desk);
    put(box(2.4, 0.7, 0.08), panel, [0, 0.38, -0.25], [0, 0, 0], desk);
    for (const x of [-1.15, 1.15]) {
      put(box(0.08, 0.74, 0.7), panel, [x, 0.37, 0.1], [0, 0, 0], desk);
    }
    put(
      box(2.3, 0.02, 0.02, 0.005),
      colored,
      [0, 0.66, -0.3],
      [0, 0, 0],
      desk,
      false,
    );
    for (const x of [-1, 0, 1]) {
      const stand = new THREE.Group();
      stand.position.set(x * 0.77, 1.16, -0.1 + Math.abs(x) * 0.07);
      stand.rotation.y = -x * 0.2;
      desk.add(stand);
      put(box(0.74, 0.48, 0.035, 0.012), panel, [0, 0, 0], [0, 0, 0], stand);
      put(
        new THREE.PlaneGeometry(0.71, 0.444),
        shown[(x + 1 + (side === 1 ? 1 : 0)) % 3],
        [0, 0, 0.0185],
        [0, 0, 0],
        stand,
        false,
      );
      put(
        box(0.05, 0.3, 0.04, 0.01),
        metal,
        [0, -0.25, -0.03],
        [0, 0, 0],
        stand,
      );
      put(
        box(0.24, 0.015, 0.16, 0.006),
        metal,
        [0, -0.36, 0],
        [0, 0, 0],
        stand,
      );
      put(
        box(0.42, 0.016, 0.14, 0.006),
        panel,
        [x * 0.77, 0.805, 0.3],
        [0, 0, 0],
        desk,
      );
    }
    // Chairs.
    for (const x of [-0.55, 0.55]) {
      const chair = new THREE.Group();
      chair.position.set(x, 0, 1);
      chair.rotation.y = x * 0.5;
      desk.add(chair);
      put(box(0.5, 0.09, 0.48, 0.04), panel, [0, 0.48, 0], [0, 0, 0], chair);
      put(
        box(0.46, 0.66, 0.08, 0.04),
        panel,
        [0, 0.87, 0.24],
        [0.12, 0, 0],
        chair,
      );
      put(
        new THREE.CylinderGeometry(0.03, 0.03, 0.4, 16),
        metal,
        [0, 0.26, 0],
        [0, 0, 0],
        chair,
      );
      put(
        new THREE.CylinderGeometry(0.27, 0.3, 0.05, 5),
        metal,
        [0, 0.05, 0],
        [0, 0, 0],
        chair,
      );
    }
  }

  // Steps up to the cockpit.
  const steps = new THREE.Group();
  steps.position.set(-1.62, 0, 0.35);
  group.add(steps);
  put(box(0.5, 0.26, 0.8), panel, [-0.28, 0.13, 0], [0, 0, 0], steps);
  put(box(0.3, 0.52, 0.8), panel, [0.1, 0.26, 0], [0, 0, 0], steps);
  put(
    box(0.012, 0.012, 0.76, 0.004),
    colored,
    [-0.05, 0.505, 0],
    [0, 0, 0],
    steps,
    false,
  );
  put(
    box(0.012, 0.012, 0.76, 0.004),
    colored,
    [-0.53, 0.245, 0],
    [0, 0, 0],
    steps,
    false,
  );

  // What stays the same on the monitors is worked out once.
  let left = Infinity;
  let right = -Infinity;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < lap.count; i++) {
    left = Math.min(left, lap.x[i]);
    right = Math.max(right, lap.x[i]);
    low = Math.min(low, lap.z[i]);
    high = Math.max(high, lap.z[i]);
  }
  const scale = Math.min(560 / (right - left), 300 / (high - low));
  const mapX = (x: number) => 320 + (x - (left + right) / 2) * scale;
  const mapY = (z: number) => 212 + (z - (low + high) / 2) * scale;

  const clear = ({ pen, width, height }: typeof map, title: string) => {
    pen.fillStyle = "#070b12";
    pen.fillRect(0, 0, width, height);
    pen.fillStyle = accent;
    pen.fillRect(18, 16, 6, 24);
    pen.fillStyle = "#c9d5e2";
    pen.font = "800 22px Arial, sans-serif";
    pen.textAlign = "left";
    pen.textBaseline = "middle";
    pen.fillText(title, 34, 29);
  };
  const drawMap = (moment: Moment) => {
    clear(map, "TRACK");
    const { pen } = map;
    pen.lineJoin = "round";
    pen.beginPath();
    for (let i = 0; i <= lap.count; i += 3) {
      const at = i % lap.count;
      pen.lineTo(mapX(lap.x[at]), mapY(lap.z[at]));
    }
    pen.closePath();
    pen.lineWidth = 9;
    pen.strokeStyle = "#33435a";
    pen.stroke();
    pen.lineWidth = 3;
    pen.strokeStyle = "#dfe9f3";
    pen.stroke();
    pen.fillStyle = accent;
    pen.beginPath();
    pen.arc(mapX(moment.x), mapY(moment.z), 11, 0, 7);
    pen.fill();
    map.texture.needsUpdate = true;
  };
  const drawTrace = (moment: Moment) => {
    clear(trace, "SPEED AND G");
    const { pen } = trace;
    pen.strokeStyle = "#182233";
    pen.lineWidth = 2;
    for (let y = 70; y < 390; y += 45) {
      pen.beginPath();
      pen.moveTo(18, y);
      pen.lineTo(622, y);
      pen.stroke();
    }
    const now = Math.floor(moment.point);
    const line = (color: string, value: (i: number) => number) => {
      pen.strokeStyle = color;
      pen.lineWidth = 4;
      pen.beginPath();
      for (let k = 0; k <= 200; k++) {
        const i = (now - 200 + k + lap.count) % lap.count;
        pen.lineTo(18 + k * 3.02, value(i));
      }
      pen.stroke();
    };
    line(accent, (i) => 240 - (lap.speed[i] / 92) * 165);
    line(
      "#5cc8ff",
      (i) =>
        318 -
        THREE.MathUtils.clamp(lap.speed[i] ** 2 * lap.lineBend[i], -50, 50) *
          1.2,
    );
    trace.texture.needsUpdate = true;
  };
  const drawNumbers = (moment: Moment) => {
    clear(numbers, "CAR");
    const { pen } = numbers;
    pen.textAlign = "right";
    pen.fillStyle = "#ffffff";
    pen.font = "900 110px Arial, sans-serif";
    pen.fillText(String(Math.round(moment.speed * 3.6)), 300, 130);
    pen.fillStyle = accent;
    pen.fillText(String(moment.gear), 590, 130);
    pen.font = "700 24px Arial, sans-serif";
    pen.fillStyle = "#8b9bb0";
    pen.fillText("KM/H", 300, 200);
    pen.fillText("GEAR", 590, 200);
    const bar = (y: number, color: string, share: number) => {
      pen.fillStyle = "#152033";
      pen.fillRect(34, y, 572, 30);
      pen.fillStyle = color;
      pen.fillRect(34, y, 572 * THREE.MathUtils.clamp(share, 0, 1), 30);
    };
    bar(240, "#ffc53d", moment.revs);
    bar(288, "#22c26b", moment.push / 8);
    bar(336, "#e23b3b", -moment.push / 40);
    numbers.texture.needsUpdate = true;
  };

  let drawnAt = -1;
  let turn = 0;
  return {
    group,
    update: (moment, clock) => {
      if (drawnAt < 0) {
        drawMap(moment);
        drawTrace(moment);
        drawNumbers(moment);
      } else if (clock >= drawnAt && clock - drawnAt < 0.04) return;
      else [drawMap, drawTrace, drawNumbers][turn++ % 3](moment);
      drawnAt = clock;
    },
    dispose: () => made.forEach((item) => item.dispose()),
  };
}
