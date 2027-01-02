import * as THREE from "three";
import { buildHead } from "../simulator/rig";
import { Kit, type Triple } from "../three/kit";
import type { Materials } from "./materials";

// People in meters, looking toward +z. Most of a person is one still shape; the
// head turns, and the arms of those at work follow their hands.

const THIGH = 0.45;
const SHIN = 0.44;
const UPPER_ARM = 0.29;
const FOREARM = 0.27;

export interface Pose {
  /** Where the hips are: up and forward. */
  hips: [up: number, front: number];
  /** How far the back bends forward, in radians. */
  lean: number;
  /** The ankles and hands, first the left ones, where x is positive. */
  feet: [Triple, Triple];
  hands: [Triple, Triple];
}

export const STANDING: Pose = {
  hips: [0.965, 0],
  lean: 0.02,
  feet: [
    [0.13, 0.08, 0.03],
    [-0.13, 0.08, -0.03],
  ],
  hands: [
    [0.25, 0.9, 0.1],
    [-0.25, 0.9, 0.08],
  ],
};

export const SEATED: Pose = {
  hips: [0.56, -0.05],
  lean: 0.1,
  feet: [
    [0.14, 0.08, 0.42],
    [-0.14, 0.08, 0.36],
  ],
  hands: [
    [0.14, 0.82, 0.42],
    [-0.16, 0.82, 0.42],
  ],
};

export const CROUCHING: Pose = {
  hips: [0.42, -0.12],
  lean: 0.42,
  feet: [
    [0.2, 0.08, 0.26],
    [-0.16, 0.08, -0.34],
  ],
  hands: [
    [0.12, 0.62, 0.55],
    [-0.12, 0.62, 0.5],
  ],
};

export interface Look {
  top: THREE.Material;
  /** Over the shoulders and on the upper arms. */
  yoke?: THREE.Material;
  legs: THREE.Material;
  /** Sleeves reach the hands, as on overalls. */
  longSleeves?: boolean;
  head: "helmet" | "headset" | "bare";
  skin?: number;
  hair?: number;
  longHair?: boolean;
}

export interface Person {
  group: THREE.Group;
  head: THREE.Group;
  /** Moves the hands, in the person's own space. Only for busy people. */
  reach: (hands: [Triple, Triple]) => void;
}

const vector = (at: Triple) => new THREE.Vector3(...at);
const triple = (at: THREE.Vector3): Triple => [at.x, at.y, at.z];

/** Where a knee or elbow is, between two ends that may be too far apart. */
function joint(
  from: THREE.Vector3,
  to: THREE.Vector3,
  first: number,
  second: number,
  toward: Triple,
): THREE.Vector3 {
  const way = to.clone().sub(from);
  const apart = Math.min(way.length(), (first + second) * 0.995);
  way.normalize();
  const along = (apart ** 2 + first ** 2 - second ** 2) / (2 * apart);
  const out = vector(toward);
  out.addScaledVector(way, -out.dot(way)).normalize();
  return from
    .clone()
    .addScaledVector(way, along)
    .addScaledVector(out, Math.sqrt(Math.max(0, first ** 2 - along ** 2)));
}

/** A rounded limb that gets thinner toward its end. */
function limb(
  kit: Kit,
  material: THREE.Material,
  from: THREE.Vector3,
  to: THREE.Vector3,
  thick: number,
  thin: number,
) {
  const way = to.clone().sub(from);
  const shape = new THREE.CylinderGeometry(thin, thick, way.length(), 14, 1);
  shape.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      way.clone().normalize(),
    ),
  );
  kit.add(material, shape, triple(from.clone().addScaledVector(way, 0.5)));
  kit.add(material, new THREE.SphereGeometry(thin, 14, 10), triple(to));
}

/** A body through slices: height, half the width and depth, and forward. */
function trunk(slices: [number, number, number, number][]) {
  const around = 24;
  const positions: number[] = [];
  const index: number[] = [];
  const curve = (value: number) => Math.sign(value) * Math.abs(value) ** 0.82;
  slices.forEach(([y, w, d, z], j) => {
    for (let i = 0; i < around; i++) {
      const angle = (i / around) * Math.PI * 2;
      positions.push(
        w * curve(Math.sin(angle)),
        y,
        z + d * curve(Math.cos(angle)),
      );
      if (j === slices.length - 1) continue;
      const a = j * around + i;
      const b = j * around + ((i + 1) % around);
      index.push(a, b, a + around, b, b + around, a + around);
    }
  });
  const shape = new THREE.BufferGeometry();
  shape.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}

/** Head, hair and maybe a headset. The middle of the head is the origin. */
function face(materials: Materials, look: Look): THREE.Group {
  const kit = new Kit();
  const skin = materials.skin[(look.skin ?? 0) % materials.skin.length];
  const hair = materials.hair[(look.hair ?? 0) % materials.hair.length];
  const ball = (
    material: THREE.Material,
    at: Triple,
    size: Triple,
    detail = 24,
  ) =>
    kit.add(
      material,
      new THREE.SphereGeometry(1, detail, Math.round(detail * 0.7)),
      at,
      [0, 0, 0],
      size,
    );
  ball(skin, [0, 0.015, 0], [0.083, 0.112, 0.1]);
  ball(skin, [0, -0.055, 0.022], [0.062, 0.062, 0.075]);
  ball(skin, [0, -0.012, 0.102], [0.013, 0.022, 0.018], 10);
  for (const side of [-1, 1]) {
    ball(skin, [side * 0.085, -0.005, -0.005], [0.012, 0.027, 0.018], 10);
    ball(
      materials.cloth,
      [side * 0.031, 0.014, 0.09],
      [0.0095, 0.007, 0.008],
      10,
    );
    kit.add(
      hair,
      new THREE.BoxGeometry(0.032, 0.007, 0.012),
      [side * 0.032, 0.035, 0.094],
      [0, side * 0.25, side * -0.08],
    );
  }
  ball(
    materials.skin[((look.skin ?? 0) + 1) % 3],
    [0, -0.058, 0.09],
    [0.022, 0.005, 0.008],
    10,
  );
  // Hair: a cap that leaves the face free.
  kit.add(
    hair,
    new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
    [0, 0.026, -0.012],
    [-0.42, 0, 0],
    [0.094, 0.118, 0.11],
  );
  if (look.longHair) {
    ball(hair, [0, -0.03, -0.065], [0.082, 0.11, 0.055]);
    ball(hair, [0, -0.13, -0.085], [0.045, 0.1, 0.035], 16);
  }
  if (look.head === "headset") {
    kit.add(
      materials.cloth,
      new THREE.TorusGeometry(0.108, 0.011, 8, 28, Math.PI),
      [0, 0.02, -0.005],
      [0, 0, 0],
      [0.95, 1.12, 1.6],
    );
    for (const side of [-1, 1]) {
      kit.add(
        materials.cloth,
        new THREE.CylinderGeometry(0.04, 0.044, 0.034, 20),
        [side * 0.1, 0.005, -0.005],
        [0, 0, Math.PI / 2],
      );
      kit.add(
        materials.suit,
        new THREE.CylinderGeometry(0.023, 0.023, 0.037, 16),
        [side * 0.101, 0.005, -0.005],
        [0, 0, Math.PI / 2],
      );
    }
    kit.rod(materials.cloth, [0.1, -0.015, 0.02], [0.045, -0.07, 0.105], 0.005);
    ball(materials.cloth, [0.04, -0.07, 0.107], [0.013, 0.009, 0.009], 10);
  }
  return kit.build();
}

/** The helmet of the simulator's driver, in as few pieces as possible. */
function helmet(materials: Materials): THREE.Group {
  const group = new THREE.Group();
  const head = buildHead("#ff5a1f", (material) => material, materials.cloth);
  head.rotation.y = Math.PI;
  group.add(head);
  return group;
}

const SHOULDER = 0.45;

export function buildPerson(
  materials: Materials,
  look: Look,
  pose: Pose,
  /** Gives the arms joints, so that `reach` can move them. */
  busy = false,
): Person {
  const group = new THREE.Group();
  const kit = new Kit();
  const { top, legs, yoke = top } = look;
  const skin = materials.skin[(look.skin ?? 0) % materials.skin.length];
  const glove = look.head === "helmet" ? materials.cloth : skin;
  const [up, front] = pose.hips;
  /** A place on the upper body, which bends at the hips. */
  const body = (x: number, y: number, z: number) =>
    new THREE.Vector3(
      x,
      up + y * Math.cos(pose.lean) - z * Math.sin(pose.lean),
      front + y * Math.sin(pose.lean) + z * Math.cos(pose.lean),
    );
  const onBody = (
    material: THREE.Material,
    shape: THREE.BufferGeometry,
    at: Triple = [0, 0, 0],
  ) => kit.add(material, shape, triple(body(...at)), [pose.lean, 0, 0]);

  onBody(
    legs,
    trunk([
      [-0.1, 0.02, 0.02, 0],
      [-0.09, 0.13, 0.1, 0],
      [-0.03, 0.172, 0.122, 0],
      [0.05, 0.163, 0.115, 0],
      [0.1, 0.15, 0.108, 0],
    ]),
  );
  onBody(
    materials.cloth,
    trunk([
      [0.075, 0.157, 0.113, 0],
      [0.11, 0.155, 0.111, 0],
    ]),
  );
  onBody(
    top,
    trunk([
      [0.08, 0.152, 0.108, 0],
      [0.18, 0.152, 0.106, 0.004],
      [0.3, 0.172, 0.118, 0.01],
      [0.39, 0.19, 0.117, 0.006],
      [0.435, 0.184, 0.104, 0],
      [0.47, 0.145, 0.085, -0.004],
      [0.5, 0.085, 0.068, -0.004],
      [0.52, 0.055, 0.056, 0],
    ]),
  );
  if (yoke !== top) {
    onBody(
      yoke,
      trunk([
        [0.335, 0.181, 0.1205, 0.01],
        [0.39, 0.193, 0.1195, 0.006],
        [0.435, 0.187, 0.1065, 0],
        [0.47, 0.148, 0.0875, -0.004],
        [0.5, 0.088, 0.0705, -0.004],
        [0.515, 0.06, 0.06, 0],
      ]),
    );
  }
  // A badge, and the collar around the neck.
  onBody(
    yoke === top ? materials.pale : materials.cloth,
    new THREE.BoxGeometry(0.07, 0.025, 0.006),
    [0.075, 0.36, 0.126],
  );
  limb(kit, skin, body(0, 0.47, 0), body(0, 0.6, 0.012), 0.052, 0.049);

  for (const i of [0, 1] as const) {
    const side = i === 0 ? 1 : -1;
    const hip = body(side * 0.095, -0.02, 0);
    const ankle = vector(pose.feet[i]);
    const knee = joint(hip, ankle, THIGH, SHIN, [side * 0.15, 0.1, 1]);
    limb(kit, legs, hip, knee, 0.088, 0.062);
    limb(kit, legs, knee, ankle, 0.062, 0.045);
    const [x, y, z] = pose.feet[i];
    kit.box(
      materials.cloth,
      [0.095, 0.085, 0.27],
      [x, y - 0.08, z + 0.055],
      0,
      0.035,
    );
    kit.box(
      materials.pale,
      [0.1, 0.02, 0.275],
      [x, y - 0.08, z + 0.055],
      0,
      0.009,
    );
    kit.add(
      yoke,
      new THREE.SphereGeometry(0.067, 20, 16),
      triple(body(side * 0.166, SHOULDER - 0.05, 0)),
    );
  }

  const lower = look.longSleeves ? top : skin;
  const bends = ([0, 1] as const).map((i) => {
    const side = i === 0 ? 1 : -1;
    const shoulder = body(side * 0.172, SHOULDER - 0.055, 0);
    return (hand: Triple) => {
      const wrist = vector(hand);
      const way = wrist.clone().sub(shoulder);
      const far = (UPPER_ARM + FOREARM) * 0.995;
      if (way.length() > far) {
        wrist.copy(shoulder).addScaledVector(way.normalize(), far);
      }
      const elbow = joint(shoulder, wrist, UPPER_ARM, FOREARM, [
        side * 0.55,
        -0.8,
        -0.45,
      ]);
      return { shoulder, elbow, wrist };
    };
  });

  let reach: Person["reach"] = () => {};
  if (busy) {
    const bar = (thick: number, thin: number) =>
      new THREE.CylinderGeometry(thin, thick, 1, 12).translate(0, 0.5, 0);
    const mesh = (shape: THREE.BufferGeometry, material: THREE.Material) => {
      const part = new THREE.Mesh(shape, material);
      part.castShadow = true;
      group.add(part);
      return part;
    };
    const arms = bends.map((bend) => ({
      bend,
      first: mesh(bar(0.064, 0.05), yoke),
      second: mesh(bar(0.047, 0.036), lower),
      elbow: mesh(new THREE.SphereGeometry(0.05, 12, 9), lower),
      hand: mesh(new THREE.SphereGeometry(0.052, 12, 9), glove),
    }));
    const upward = new THREE.Vector3(0, 1, 0);
    const span = (part: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3) => {
      const way = to.clone().sub(from);
      part.position.copy(from);
      part.scale.y = way.length();
      part.quaternion.setFromUnitVectors(upward, way.normalize());
    };
    reach = (hands) =>
      arms.forEach(({ bend, first, second, elbow, hand }, i) => {
        const at = bend(hands[i]);
        span(first, at.shoulder, at.elbow);
        span(second, at.elbow, at.wrist);
        elbow.position.copy(at.elbow);
        hand.position.copy(at.wrist);
      });
    reach(pose.hands);
  } else {
    bends.forEach((bend, i) => {
      const { shoulder, elbow, wrist } = bend(pose.hands[i]);
      const sleeve = look.longSleeves
        ? elbow
        : shoulder.clone().lerp(elbow, 0.72);
      limb(kit, yoke, shoulder, sleeve, 0.064, 0.052);
      if (!look.longSleeves) limb(kit, skin, sleeve, elbow, 0.043, 0.041);
      limb(kit, lower, elbow, wrist, 0.045, 0.034);
      const ahead = wrist
        .clone()
        .add(wrist.clone().sub(elbow).normalize().multiplyScalar(0.045));
      kit.add(
        glove,
        new THREE.SphereGeometry(1, 14, 10),
        triple(ahead),
        [0.3, 0, 0],
        [0.036, 0.03, 0.058],
      );
    });
  }

  group.add(kit.build());
  const head =
    look.head === "helmet" ? helmet(materials) : face(materials, look);
  head.position.copy(body(0, 0.69, 0.025));
  group.add(head);
  return { group, head, reach };
}

/** Small turns of the head, different for everyone. */
export function glance(
  { head }: Person,
  clock: number,
  seed: number,
  /** Where they mostly look: to the side and down. */
  [side, down]: [number, number] = [0, 0],
  wide = 0.3,
): void {
  const slow =
    Math.sin(clock * 0.31 + seed * 2.1) + Math.sin(clock * 0.53 + seed);
  head.rotation.set(
    down + Math.sin(clock * 0.47 + seed * 1.7) * 0.06,
    side + slow * 0.5 * wide,
    Math.sin(clock * 0.37 + seed * 3) * 0.03,
    "YXZ",
  );
}
