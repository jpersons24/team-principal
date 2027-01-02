import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { BUILD } from "../campus-3d/buildings";
import { SITES } from "../campus-3d/layout";
import { buildValley } from "../campus-3d/valley";
import type { BuildingId } from "../campus/buildings";
import type { Sky } from "../campus/backdrop";
import { disposeAll, Kit, type Triple } from "../three/kit";
import { screenMaterial } from "./materials";
import { buildPerson, glance, STANDING } from "./people";
import { buildCarBody, buildWheel, HUBS } from "./race-car";
import { addPlant, addScreen, buildShell, type BuildRoom } from "./room";

const WIDE = 9;
const HIGH = 3.7;
const DEEP = 8;
const WINDOW = { wide: 8.6, high: 3.1, low: 0.28 };

/** The campus and its track, as they look from the top floor. */
function buildView(sky: Sky, renderer: THREE.WebGLRenderer, small: boolean) {
  const valley = buildValley(sky, renderer);
  const { light, group, materials, environment } = valley;
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.fog = new THREE.FogExp2(light.mist, 0.0062);
  scene.add(group);
  for (const id of ["development", "staff", "drivers", "practice"] as const) {
    const building = BUILD[id satisfies BuildingId](materials, 2).group;
    building.position.set(SITES[id].x, 0.03, SITES[id].z);
    group.add(building);
  }
  scene.add(new THREE.HemisphereLight(light.above, light.below, light.fill));
  const sun = new THREE.DirectionalLight(light.sunColor, light.sunPower);
  sun.position.set(...light.sun);
  const front = new THREE.DirectionalLight(light.above, light.fill * 0.9);
  front.position.set(-20, 18, -10);
  scene.add(sun, front);
  const camera = new THREE.PerspectiveCamera(
    44,
    WINDOW.wide / WINDOW.high,
    0.5,
    700,
  );
  camera.position.set(-7.4, 7.4, -5.4);
  camera.lookAt(8, 2.9, 5.2);
  const target = new THREE.WebGLRenderTarget(
    small ? 768 : 1536,
    small ? 277 : 554,
    { type: THREE.HalfFloatType, samples: 4 },
  );
  target.texture.generateMipmaps = false;
  return {
    texture: target.texture,
    draw: (clock: number) => {
      valley.update(clock);
      const before = renderer.getRenderTarget();
      const tone = renderer.toneMapping;
      const clears = renderer.autoClear;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      renderer.toneMapping = tone;
      renderer.autoClear = clears;
    },
    dispose: () => {
      valley.dispose();
      target.dispose();
    },
  };
}

/** A cup with two handles on a foot. */
function addCup(
  kit: Kit,
  metal: THREE.Material,
  foot: THREE.Material,
  at: Triple,
  size: number,
) {
  const [x, y, z] = at;
  const cup: [number, number][] = [
    [0, 0.1],
    [0.05, 0.1],
    [0.018, 0.13],
    [0.016, 0.2],
    [0.05, 0.24],
    [0.095, 0.31],
    [0.105, 0.42],
    [0.098, 0.42],
    [0.085, 0.31],
    [0, 0.26],
  ];
  kit.box(foot, [0.14 * size, 0.1 * size, 0.14 * size], at, 0, 0.008);
  kit.add(
    metal,
    new THREE.LatheGeometry(
      cup.map(([r, h]) => new THREE.Vector2(r * size, h * size)),
      32,
    ),
    [x, y, z],
  );
  for (const side of [-1, 1]) {
    kit.add(
      metal,
      new THREE.TorusGeometry(0.05 * size, 0.009 * size, 8, 20, Math.PI * 1.1),
      [x + side * 0.1 * size, y + 0.34 * size, z],
      [0, 0, side > 0 ? -Math.PI / 2 : Math.PI / 2],
    );
  }
}

function addArmchair(
  kit: Kit,
  cover: THREE.Material,
  metal: THREE.Material,
  at: Triple,
  turn: number,
) {
  kit.from(at, turn);
  kit.box(cover, [0.66, 0.16, 0.62], [0, 0.3, 0], 0, 0.06);
  kit.add(
    cover,
    new RoundedBoxGeometry(0.66, 0.52, 0.14, 3, 0.05),
    [0, 0.68, -0.29],
    [-0.16, 0, 0],
  );
  for (const side of [-1, 1]) {
    kit.box(cover, [0.1, 0.34, 0.62], [side * 0.36, 0.3, 0], 0, 0.045);
    for (const z of [-0.24, 0.24]) {
      kit.rod(metal, [side * 0.28, 0, z], [side * 0.28, 0.32, z], 0.014);
    }
  }
  kit.from();
}

/** The office on the top floor, with the whole campus outside. */
export const buildHq: BuildRoom = ({ materials, renderer, sky, small }) => {
  const group = new THREE.Group();
  const kit = new Kit();
  const { dark, steel, walnut, leather, rug, shell, accent, warm } = materials;
  const back = -DEEP / 2;
  buildShell(kit, materials, [WIDE, HIGH, DEEP], {
    back: false,
    lights: [-2.9, 2.9],
  });

  const view = buildView(sky, renderer, small);
  kit.add(
    new THREE.MeshBasicMaterial({ map: view.texture }),
    new THREE.PlaneGeometry(WINDOW.wide + 1.2, WINDOW.high + 0.43),
    [0, WINDOW.low + WINDOW.high / 2, back - 0.35],
  );
  kit.box(dark, [WIDE, WINDOW.low, 0.3], [0, 0, back]);
  kit.box(dark, [WIDE, 0.4, 0.3], [0, HIGH - 0.32, back]);
  kit.box(accent, [WIDE, 0.02, 0.02], [0, WINDOW.low - 0.05, back + 0.16]);
  for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) {
    kit.box(dark, [0.07, HIGH, 0.16], [x, 0, back + 0.02]);
  }

  // The desk stands on a rug and looks into the room.
  kit.box(rug, [5, 0.025, 3.7], [-0.1, 0, -0.5], 0, 0.01);
  kit.box(accent, [4.7, 0.006, 0.03], [-0.1, 0.023, 1.1]);
  kit.box(walnut, [2.7, 0.07, 1.05], [0, 0.72, -1.15], 0, 0.02);
  kit.box(dark, [2.5, 0.05, 0.9], [0, 0.67, -1.15]);
  for (const side of [-1, 1]) {
    kit.box(walnut, [0.09, 0.69, 0.95], [side * 1.2, 0, -1.15], 0, 0.02);
  }
  kit.box(walnut, [2.3, 0.45, 0.04], [0, 0.22, -0.82]);
  kit.box(accent, [2.3, 0.015, 0.01], [0, 0.3, -0.795]);
  // A laptop, papers and a lamp.
  kit.box(steel, [0.36, 0.014, 0.25], [-0.72, 0.79, -1.2], 0.2, 0.005);
  kit.add(
    steel,
    new THREE.BoxGeometry(0.36, 0.24, 0.01),
    [-0.74, 0.91, -1.05],
    [0.25, 0.2, 0],
  );
  kit.box(shell, [0.21, 0.012, 0.3], [-0.2, 0.79, -1.2], -0.15);
  kit.box(shell, [0.21, 0.012, 0.3], [-0.16, 0.8, -1.23], 0.1);
  kit.add(
    dark,
    new THREE.CylinderGeometry(0.09, 0.1, 0.02, 24),
    [-1.12, 0.8, -1.35],
  );
  kit.rod(dark, [-1.12, 0.8, -1.35], [-1.16, 1.18, -1.4], 0.01);
  kit.rod(dark, [-1.16, 1.18, -1.4], [-0.88, 1.3, -1.25], 0.01);
  kit.add(
    dark,
    new THREE.ConeGeometry(0.1, 0.12, 24, 1, true),
    [-0.86, 1.27, -1.24],
  );
  kit.add(warm, new THREE.SphereGeometry(0.035, 12, 9), [-0.86, 1.24, -1.24]);

  // The chair behind it.
  kit.from([0.55, 0, -2.05], 0.35);
  kit.box(leather, [0.56, 0.11, 0.54], [0, 0.44, 0], 0, 0.05);
  kit.add(
    leather,
    new RoundedBoxGeometry(0.52, 0.8, 0.1, 3, 0.045),
    [0, 0.94, -0.27],
    [-0.12, 0, 0],
  );
  kit.rod(steel, [0, 0.08, 0], [0, 0.45, 0], 0.03);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    kit.rod(
      steel,
      [0, 0.1, 0],
      [Math.sin(a) * 0.3, 0.05, Math.cos(a) * 0.3],
      0.018,
    );
  }
  for (const side of [-1, 1]) {
    kit.box(dark, [0.06, 0.04, 0.34], [side * 0.31, 0.66, 0], 0, 0.015);
    kit.rod(steel, [side * 0.28, 0.47, 0], [side * 0.31, 0.67, 0], 0.012);
  }
  kit.from();

  addArmchair(kit, leather, steel, [-0.95, 0.02, 0.85], Math.PI - 0.35);
  addArmchair(kit, leather, steel, [0.95, 0.02, 0.85], Math.PI + 0.35);

  // Trophies on the right.
  const right = WIDE / 2;
  kit.box(walnut, [0.06, 2.7, 3.4], [right - 0.08, 0.4, -1.6], 0, 0.01);
  for (const [row, y] of [0.5, 1.15, 1.8, 2.45].entries()) {
    kit.box(walnut, [0.42, 0.045, 3.3], [right - 0.3, y, -1.6], 0, 0.01);
    kit.box(warm, [0.02, 0.012, 3.2], [right - 0.13, y - 0.014, -1.6]);
    for (let i = 0; i < 5; i++) {
      const z = -2.95 + i * 0.67;
      const at: Triple = [right - 0.3, y + 0.045, z];
      if ((i + row) % 3 === 2) {
        for (let k = 0; k < 6; k++) {
          const tall = 0.25 + ((k * 7 + i + row) % 4) * 0.025;
          kit.box(
            [materials.orange, shell, materials.navy, steel][(k + i) % 4],
            [0.2, tall, 0.035],
            [at[0], at[1], z - 0.12 + k * 0.042],
          );
        }
      } else if (row < 3) {
        addCup(
          kit,
          (i * 2 + row) % 3 === 1 ? steel : materials.gold,
          dark,
          at,
          1.1 - ((i + row) % 2) * 0.25,
        );
      }
    }
  }

  // The season's money on the left.
  const money = screenMaterial(1024, 576, (pen) => {
    pen.strokeStyle = "#1c4560";
    pen.lineWidth = 2;
    for (let y = 130; y <= 500; y += 74) {
      pen.beginPath();
      pen.moveTo(60, y);
      pen.lineTo(964, y);
      pen.stroke();
    }
    const heights = [150, 190, 176, 240, 222, 290, 268, 330, 352];
    heights.forEach((high, i) => {
      pen.fillStyle = i === heights.length - 1 ? "#ff5a1f" : "#2f6f95";
      pen.fillRect(84 + i * 98, 500 - high, 58, high);
    });
    pen.strokeStyle = "#ffb08c";
    pen.lineWidth = 7;
    pen.beginPath();
    heights.forEach((high, i) => pen.lineTo(113 + i * 98, 470 - high));
    pen.stroke();
    pen.fillStyle = "#e6f1ff";
    pen.font = "800 46px Arial, sans-serif";
    pen.fillText("SEASON BUDGET", 60, 80);
  });
  addScreen(
    kit,
    materials,
    money,
    [2.5, 1.4],
    [-right + 0.1, 1.95, -1.5],
    Math.PI / 2,
  );
  kit.box(walnut, [0.5, 0.6, 2.6], [-right + 0.32, 0, -1.5], 0, 0.02);
  kit.box(
    materials.orange,
    [0.16, 0.24, 0.2],
    [-right + 0.34, 0.6, -0.5],
    0.3,
    0.02,
  );
  addPlant(kit, materials, [-right + 0.6, 0, back + 0.65], 1.25);
  addPlant(kit, materials, [right - 0.6, 0, 0.75], 1.15);

  // A model of the car on the desk.
  const model = new THREE.Group();
  model.add(buildCarBody(materials));
  HUBS.forEach((hub, i) => {
    const wheel = buildWheel(materials, i < 2, materials.white);
    wheel.position.set(...hub);
    wheel.rotation.y = i % 2 ? Math.PI : 0;
    model.add(wheel);
  });
  model.scale.setScalar(0.135);
  model.position.set(0.62, 0.83, -1.05);
  model.rotation.y = 1.1;
  kit.box(dark, [0.4, 0.04, 0.84], [0.62, 0.79, -1.05], 1.1, 0.012);
  group.add(model);

  // The team principal looks out over the campus.
  const boss = buildPerson(
    materials,
    {
      top: materials.pale,
      yoke: materials.suit,
      legs: materials.cloth,
      longSleeves: true,
      head: "bare",
      skin: 0,
      hair: 1,
    },
    {
      ...STANDING,
      hands: [
        [-0.03, 0.98, -0.17],
        [0.03, 1, -0.15],
      ],
    },
  );
  boss.group.position.set(-1.35, 0, -2.75);
  boss.group.rotation.y = Math.PI - 0.45;
  group.add(boss.group, kit.build());

  return {
    group,
    heads: [],
    shots: [
      {
        from: [2.7, 2.35, 4.1],
        to: [1.5, 2.2, 4.3],
        at: [-0.25, 0.98, -1.5],
        angle: 50,
      },
      {
        from: [-1.9, 1.55, 1.6],
        to: [-1.1, 1.5, 1.35],
        at: [0.5, 1.05, -1.9],
        angle: 48,
      },
      {
        from: [-2.9, 1.9, -0.9],
        to: [-2.4, 1.85, -1.1],
        at: [0.2, 1.45, -4.4],
        angle: 48,
      },
    ],
    floor: { color: "#ffffff", shine: 0, map: materials.wood.map },
    glow: { color: "#ffd2a0", fill: 1 },
    update: (clock) => {
      view.draw(clock);
      glance(boss, clock, 1, [0, 0.05], 0.5);
    },
    dispose: () => {
      view.dispose();
      disposeAll(model);
    },
  };
};
