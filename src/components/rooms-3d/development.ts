import * as THREE from "three";
import { Kit, type Triple } from "../three/kit";
import { screenMaterial } from "./materials";
import { buildPerson, CROUCHING, glance, STANDING } from "./people";
import { buildCarBody, buildWheel, HUBS } from "./race-car";
import { addScreen, addTires, buildShell, type BuildRoom } from "./room";

const WIDE = 11;
const HIGH = 4.3;
const DEEP = 9.5;
const LIFT = 0.42;

/** Air that flows over the car, as thin lines with a light running along. */
function buildAir() {
  const paths: Triple[][] = [];
  for (const x of [-0.62, -0.3, 0, 0.3, 0.62]) {
    const middle = Math.abs(x) < 0.2;
    const top = middle ? 1.12 : Math.abs(x) < 0.5 ? 0.98 : 0.72;
    for (const [k, above] of [0.03, 0.2].entries()) {
      paths.push([
        [x * 0.9, 0.42 + k * 0.28, 4.3],
        [x * 0.95, 0.4 + k * 0.28, 3.1],
        [x, 0.5 + above, 2],
        [x * 1.05, 0.74 + above, 0.9],
        [x * 1.08, top + above, -0.3],
        [x, top - 0.06 + above, -1.4],
        [x * 0.9, 1.05 + above * 1.4, -2.3],
        [x * 0.9, 1.35 + above * 1.6, -3.4],
      ]);
    }
  }
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `
      varying float along;
      varying float line;
      attribute float number;
      void main() {
        along = uv.x;
        line = number;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform float time;
      varying float along;
      varying float line;
      void main() {
        float run = fract(along * 1.4 - time * 0.42 + line * 0.37);
        float light = pow(run, 5.0) * 2.6 + 0.16;
        float ends = smoothstep(0.0, 0.14, along) * smoothstep(1.0, 0.8, along);
        vec3 tone = mix(vec3(0.25, 0.65, 1.0), vec3(1.0, 0.36, 0.12), smoothstep(0.25, 0.75, along));
        gl_FragColor = vec4(tone * light * ends, 1.0);
      }`,
  });
  const group = new THREE.Group();
  paths.forEach((points, i) => {
    const tube = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
      90,
      0.0065,
      5,
    );
    const count = tube.getAttribute("position").count;
    tube.setAttribute(
      "number",
      new THREE.Float32BufferAttribute(new Float32Array(count).fill(i), 1),
    );
    group.add(new THREE.Mesh(tube, material));
  });
  return { group, material };
}

/** The workshop: the car on its stand, with the wind tunnel behind it. */
export const buildDevelopment: BuildRoom = ({ materials }) => {
  const group = new THREE.Group();
  const kit = new Kit();
  const { dark, steel, orange, panel, accent, cool, carbon, white, shell } =
    materials;
  const back = -DEEP / 2;
  const side = WIDE / 2;
  buildShell(kit, materials, [WIDE, HIGH, DEEP], { lights: [-2.1, 0, 2.1] });

  // The car on its stand.
  const car = new THREE.Group();
  car.add(buildCarBody(materials));
  const ring = new THREE.MeshStandardMaterial({ color: "#ffc53d" });
  HUBS.forEach((hub, i) => {
    // One front wheel is off, to work on the brake.
    if (i === 0) return;
    const wheel = buildWheel(materials, i < 2, ring);
    wheel.position.set(...hub);
    wheel.rotation.y = i % 2 ? Math.PI : 0;
    car.add(wheel);
  });
  const air = buildAir();
  car.add(air.group);
  car.position.y = LIFT - 0.06;
  const bay = new THREE.Group();
  bay.position.set(0.35, 0, -0.5);
  bay.rotation.y = 0.5;
  bay.add(car);
  const stand = new Kit();
  stand.box(dark, [2.9, 0.05, 6], [0, 0, 0], 0, 0.02);
  for (const s of [-1, 1]) {
    stand.box(accent, [0.03, 0.012, 5.8], [s * 1.38, 0.046, 0]);
    stand.box(accent, [2.79, 0.012, 0.03], [0, 0.046, s * 2.9]);
  }
  for (const z of [1.05, -1.1]) {
    stand.box(panel, [1.15, 0.06, 0.3], [0, 0.05, z], 0, 0.015);
    for (const x of [-0.42, 0.42]) {
      stand.rod(steel, [x, 0.08, z], [x, LIFT, z], 0.045, 14);
    }
    stand.box(steel, [1, 0.05, 0.2], [0, LIFT - 0.06, z], 0, 0.01);
  }
  bay.add(stand.build());
  group.add(bay);

  // The wind tunnel's fan in the back wall.
  const middle: Triple = [-2.9, 2.05, back + 0.1];
  kit.add(
    dark,
    new THREE.CylinderGeometry(1.62, 1.62, 0.1, 64),
    [middle[0], middle[1], back + 0.07],
    [Math.PI / 2, 0, 0],
  );
  kit.add(steel, new THREE.TorusGeometry(1.58, 0.09, 16, 80), [
    middle[0],
    middle[1],
    back + 0.2,
  ]);
  kit.add(cool, new THREE.TorusGeometry(1.43, 0.016, 8, 80), [
    middle[0],
    middle[1],
    back + 0.2,
  ]);
  const blades = new Kit();
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    const blade = new THREE.BoxGeometry(0.34, 1.16, 0.025, 2, 8, 1);
    const at = blade.getAttribute("position");
    for (let k = 0; k < at.count; k++) {
      const out = at.getY(k) / 1.16 + 0.5;
      const twist = 0.95 - out * 0.5;
      const x = at.getX(k) * (0.6 + out * 0.5);
      at.setX(k, x * Math.cos(twist) + out * 0.1);
      at.setZ(k, at.getZ(k) + x * Math.sin(twist));
    }
    blade.computeVertexNormals();
    blade.translate(0, 0.8, 0);
    blades.add(panel, blade, [0, 0, 0], [0, 0, angle]);
  }
  blades.add(
    orange,
    new THREE.SphereGeometry(0.26, 32, 20),
    [0, 0, 0.04],
    [0, 0, 0],
    [1, 1, 0.7],
  );
  const fan = blades.build();
  fan.position.set(middle[0], middle[1], back + 0.3);
  group.add(fan);
  // Bars in front of it.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    const [x, y] = [Math.cos(a) * 1.55, Math.sin(a) * 1.55];
    kit.rod(
      dark,
      [middle[0] - x, middle[1] - y, back + 0.56],
      [middle[0] + x, middle[1] + y, back + 0.56],
      0.014,
    );
  }

  // The car from the side on a screen, with the air over it.
  const study = screenMaterial(1400, 720, (pen) => {
    pen.strokeStyle = "#12344a";
    pen.lineWidth = 2;
    for (let x = 0; x < 1400; x += 70) pen.strokeRect(x, -5, 70, 740);
    for (let y = 0; y < 720; y += 72) pen.strokeRect(-5, y, 1410, 72);
    for (let i = 0; i < 9; i++) {
      const y = 120 + i * 34;
      pen.strokeStyle = `hsl(${205 - i * 21} 90% 62%)`;
      pen.lineWidth = 5;
      pen.beginPath();
      pen.moveTo(0, y + 40);
      pen.bezierCurveTo(380, y + 50, 480, y - 26 + i * 5, 720, y - 40 + i * 4);
      pen.bezierCurveTo(900, y - 20, 1050, y - 70, 1400, y - 60);
      pen.stroke();
    }
    pen.fillStyle = "#0b2233";
    pen.strokeStyle = "#e6f1ff";
    pen.lineWidth = 7;
    pen.beginPath();
    for (const [x, y] of [
      [150, 540],
      [330, 505],
      [560, 450],
      [640, 385],
      [700, 380],
      [760, 330],
      [1000, 400],
      [1120, 440],
      [1130, 330],
      [1240, 330],
      [1240, 530],
      [1150, 575],
      [180, 575],
    ]) {
      pen.lineTo(x, y);
    }
    pen.closePath();
    pen.fill();
    pen.stroke();
    for (const x of [360, 1070]) {
      pen.beginPath();
      pen.arc(x, 530, 72, 0, 7);
      pen.fill();
      pen.stroke();
    }
    pen.fillStyle = "#e6f1ff";
    pen.font = "800 44px Arial, sans-serif";
    pen.fillText("AERO", 40, 70);
    pen.fillStyle = "#ff8152";
    pen.fillText("RUN 42", 200, 70);
  });
  addScreen(kit, materials, study, [3.9, 2], [1.35, 2.35, back + 0.1]);

  // Cabinets along the back, below the screen.
  for (let i = 0; i < 4; i++) {
    const x = -0.15 + i * 1.02;
    kit.box(orange, [1, 0.86, 0.55], [x, 0.06, back + 0.38], 0, 0.02);
    for (const y of [0.16, 0.36, 0.56, 0.74]) {
      kit.box(dark, [0.9, 0.012, 0.01], [x, y - 0.03, back + 0.66]);
      kit.box(steel, [0.5, 0.022, 0.03], [x, y + 0.07, back + 0.67], 0, 0.008);
    }
  }
  kit.box(dark, [4.15, 0.05, 0.62], [1.38, 0.92, back + 0.38], 0, 0.015);
  kit.box(carbon, [0.5, 0.16, 0.3], [0.2, 0.97, back + 0.35], 0.3, 0.03);
  kit.box(shell, [0.3, 0.22, 0.24], [2.6, 0.97, back + 0.35], -0.2, 0.02);

  // Tools on the left wall.
  const left = -side + 0.1;
  kit.box(dark, [0.05, 1.7, 3.6], [left, 1.15, -1], 0, 0.02);
  for (let i = 0; i < 13; i++) {
    const z = -2.6 + i * 0.27;
    const long = 0.3 + ((i * 5) % 4) * 0.07;
    const tone = i % 4 === 1 ? orange : steel;
    kit.box(tone, [0.02, long, 0.035], [left + 0.04, 2.6 - long, z], 0, 0.008);
    kit.add(
      tone,
      new THREE.TorusGeometry(0.035, 0.013, 8, 18),
      [left + 0.04, 2.62, z],
      [0, Math.PI / 2, 0],
    );
    if (i % 2) {
      kit.rod(orange, [left + 0.05, 1.42, z], [left + 0.05, 1.6, z], 0.02, 10);
      kit.rod(steel, [left + 0.05, 1.6, z], [left + 0.05, 1.86, z], 0.007, 6);
    }
  }
  kit.box(panel, [0.75, 0.9, 3.6], [-side + 0.45, 0, -1], 0, 0.02);
  kit.box(steel, [0.8, 0.05, 3.7], [-side + 0.47, 0.9, -1], 0, 0.01);
  kit.box(orange, [0.3, 0.2, 0.42], [-side + 0.5, 0.95, -2], 0.2, 0.03);

  // Spare wings on the right wall.
  for (const [i, y] of [1.1, 1.8, 2.5].entries()) {
    const x = side - 0.42;
    for (const z of [-2.1, -0.3]) {
      kit.rod(steel, [side, y, z], [x - 0.15, y, z], 0.018);
    }
    kit.box(
      [orange, white, carbon][i],
      [0.42, 0.025, 2.1],
      [x, y + 0.03, -1.2],
      0,
      0.01,
    );
    kit.box(
      [white, orange, orange][i],
      [0.2, 0.025, 2.05],
      [x - 0.1, y + 0.1, -1.2],
      0,
      0.01,
    );
    for (const z of [-2.25, -0.15]) {
      kit.box(carbon, [0.5, 0.24, 0.02], [x, y, z], 0, 0.008);
    }
  }
  addTires(kit, materials, ring, [side - 0.7, 0, 1.3], 3);
  addTires(kit, materials, materials.white, [side - 0.75, 0, 2.15], 2);

  // The wheel that is off lies next to the car.
  const loose = buildWheel(materials, true, ring);
  loose.rotation.z = Math.PI / 2;
  loose.position.set(3.1, 0.17, 1.1);
  group.add(loose);

  // A trolley with a laptop.
  kit.from([-2.5, 0, 1.25], 0.7);
  kit.box(orange, [0.7, 0.62, 0.48], [0, 0.14, 0], 0, 0.03);
  for (const y of [0.24, 0.4, 0.56]) {
    kit.box(dark, [0.6, 0.012, 0.01], [0, y, 0.243]);
  }
  kit.box(dark, [0.76, 0.04, 0.54], [0, 0.76, 0], 0, 0.015);
  for (const x of [-0.28, 0.28]) {
    for (const z of [-0.18, 0.18]) {
      kit.add(
        materials.rubber,
        new THREE.CylinderGeometry(0.06, 0.06, 0.04, 16),
        [x, 0.07, z],
        [0, 0, Math.PI / 2],
      );
    }
  }
  kit.box(steel, [0.36, 0.015, 0.25], [0, 0.8, 0.02], 0, 0.005);
  kit.from();

  const shirt = {
    top: materials.pale,
    yoke: materials.suit,
    legs: materials.cloth,
  };
  // Who leads the development stands with a tablet in front of the car.
  const lead = buildPerson(
    materials,
    { ...shirt, head: "headset", skin: 1, hair: 0, longHair: true },
    {
      ...STANDING,
      hands: [
        [0.13, 1.12, 0.3],
        [-0.12, 1.1, 0.28],
      ],
    },
  );
  const tablet = new Kit();
  tablet.add(
    dark,
    new THREE.BoxGeometry(0.28, 0.2, 0.012),
    [0, 1.15, 0.33],
    [-0.9, 0, 0],
  );
  tablet.add(
    screenMaterial(256, 180, (pen) => {
      pen.fillStyle = "#2f9fe0";
      for (let i = 0; i < 6; i++)
        pen.fillRect(24 + i * 36, 150 - i * 18, 22, i * 18 + 10);
    }),
    new THREE.PlaneGeometry(0.25, 0.17),
    [0, 1.156, 0.336],
    [-0.9 + Math.PI, 0, 0],
  );
  lead.group.add(tablet.build());
  lead.group.position.set(-1.45, 0, 0.75);
  lead.group.rotation.y = 1.25;

  const mechanic = buildPerson(
    materials,
    {
      top: materials.navy,
      yoke: materials.suit,
      legs: materials.cloth,
      head: "bare",
      skin: 0,
      hair: 1,
    },
    CROUCHING,
    true,
  );
  // Next to the brake without a wheel, and turned toward it.
  const spot = bay.localToWorld(new THREE.Vector3(1.62, 0, 1.72));
  bay.updateMatrixWorld();
  spot.set(1.62, 0, 1.72).applyMatrix4(bay.matrixWorld);
  mechanic.group.position.copy(spot);
  mechanic.group.rotation.y = bay.rotation.y - Math.PI / 2;

  const watcher = buildPerson(
    materials,
    { ...shirt, head: "bare", skin: 2, hair: 0 },
    {
      ...STANDING,
      hands: [
        [-0.06, 1.14, 0.2],
        [0.08, 1.17, 0.22],
      ],
    },
  );
  watcher.group.position.set(3.1, 0, -2.6);
  watcher.group.rotation.y = -1.1;
  group.add(lead.group, mechanic.group, watcher.group, kit.build());

  return {
    group,
    heads: [lead.head],
    shots: [
      {
        from: [-2.5, 2.5, 4.5],
        to: [-1.2, 2.3, 4.7],
        at: [0, 0.95, -0.7],
        angle: 50,
      },
      {
        from: [3.9, 1.5, 3.3],
        to: [3.4, 1.7, 3.7],
        at: [0.1, 0.9, -0.1],
        angle: 46,
      },
      {
        from: [-3.7, 2.1, -3.1],
        to: [-3.2, 2.3, -3.5],
        at: [0.4, 0.75, 0],
        angle: 50,
      },
    ],
    floor: { color: "#39424d", shine: 20 },
    glow: { color: "#ff5a1f", fill: 1 },
    update: (clock) => {
      fan.rotation.z = -clock * 2.1;
      air.material.uniforms.time.value = clock;
      glance(lead, clock, 2, [0, 0.16], 0.45);
      glance(watcher, clock, 5, [0, 0.05], 0.5);
      glance(mechanic, clock, 8, [0, 0.05], 0.12);
      const work = Math.sin(clock * 3.1) * 0.035;
      mechanic.reach([
        [0.1, 0.72 + work, 0.5],
        [-0.1, 0.62, 0.48 + work * 0.4],
      ]);
    },
  };
};
