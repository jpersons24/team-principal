"use client";

import { useFrame, useThree } from "@react-three/fiber";
import {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import * as THREE from "three";
import type { Sky } from "../campus/backdrop";
import { BUILDINGS, type BuildingId } from "../campus/buildings";
import { disposeAll, Kit, numbers } from "../three/kit";
import { Stage } from "../three/stage";
import { BUILD, buildWorks, type Building } from "./buildings";
import { addPerson, buildCar } from "./car";
import { buildGrounds, buildSign } from "./grounds";
import { SITES } from "./layout";
import { buildSky, buildSnow, LIGHTS } from "./light";
import { buildMaterials, ORANGE } from "./materials";

export type Status = Partial<Record<BuildingId, "todo" | "done">>;

export interface SceneProps {
  sky: Sky;
  levels: Partial<Record<BuildingId, number>>;
  /** Where an upgrade is under way. */
  works: BuildingId[];
  status: Status;
  teamName: string;
  /** The building to fly to, or null for the whole campus. */
  focus: BuildingId | null;
  /** The building that is pointed at. */
  pointed: BuildingId | null;
  /** The part of the page the campus should fill. */
  area: RefObject<HTMLElement | null>;
  labels: RefObject<Partial<Record<BuildingId, HTMLElement | null>>>;
  /** Filled in by the scene: the building at a place in the window. */
  pick: RefObject<((x: number, y: number) => BuildingId | null) | null>;
  moving: boolean;
  /** Stops drawing, as the campus cannot be seen. */
  asleep: boolean;
  onReady: () => void;
  onSlow: () => void;
}

const IDS = BUILDINGS.map(({ id }) => id);
const ANGLE = 50;
/** What has to fit in the picture, in units across and up. */
const ACROSS = 33.5;
const UP = 24;
/** Where the player looks from: around and up, in radians. */
const AROUND = 0.83;
const RISE = 0.245;

/** A rounded outline on the ground around a plot. */
function outline(w: number, d: number, edge: number): THREE.BufferGeometry {
  const round = (x: number, y: number, r: number, path: THREE.Path) => {
    path.moveTo(-x + r, -y);
    path.lineTo(x - r, -y);
    path.quadraticCurveTo(x, -y, x, -y + r);
    path.lineTo(x, y - r);
    path.quadraticCurveTo(x, y, x - r, y);
    path.lineTo(-x + r, y);
    path.quadraticCurveTo(-x, y, -x, y - r);
    path.lineTo(-x, -y + r);
    path.quadraticCurveTo(-x, -y, -x + r, -y);
  };
  const shape = new THREE.Shape();
  round(w / 2, d / 2, 0.45, shape);
  if (edge > 0) {
    const hole = new THREE.Path();
    round(w / 2 - edge, d / 2 - edge, 0.45 - edge, hole);
    shape.holes.push(hole);
  }
  return new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

/** Everything that depends on the light: the valley, the track, the cars. */
function buildValley(sky: Sky, renderer: THREE.WebGLRenderer) {
  const light = LIGHTS[sky];
  const snowy = sky === "snow";
  const materials = buildMaterials(light, snowy);
  const group = new THREE.Group();
  const dome = buildSky(light);
  group.add(dome);
  // The sky lights everything and shows in the glass.
  const maker = new THREE.PMREMGenerator(renderer);
  const around = new THREE.Scene();
  around.add(dome.clone());
  const reflected = maker.fromScene(around, 0.01);
  maker.dispose();

  const { group: grounds, loop } = buildGrounds(light, materials, snowy);
  group.add(grounds);
  const snow = snowy ? buildSnow(numbers(9)) : null;
  if (snow) group.add(snow);

  const cars = [
    [materials.orange, materials.white],
    [materials.white, materials.orange],
    [materials.dark, materials.orange],
  ].map(([paint, trim]) => {
    const car = buildCar(materials, paint, trim);
    group.add(car);
    return car;
  });

  const walks: [from: number, to: number, z: number, seconds: number][] = [
    [-9, 10, -0.2, 46],
    [7, -6, -0.7, 34],
    [-2, 11, -0.45, 52],
    [3, -10, 0, 40],
  ];
  const walkers = walks.map((_, i) => {
    const kit = new Kit();
    addPerson(
      kit,
      i % 2 ? materials.white : materials.orange,
      i % 2 ? materials.orange : materials.dark,
      [0, 0, 0],
    );
    const person = kit.build();
    group.add(person);
    return person;
  });

  return {
    light,
    materials,
    group,
    environment: reflected.texture,
    update: (seconds: number) => {
      (dome.material as THREE.ShaderMaterial).uniforms.time.value = seconds;
      if (snow) {
        const { uniforms } = snow.material as THREE.ShaderMaterial;
        uniforms.time.value = seconds;
        uniforms.dot.value = renderer.getPixelRatio();
      }
      cars.forEach((car, i) => {
        const { place, turn, lean } = loop.at(
          seconds + 3 + (i * loop.duration) / 3 + i * 0.7,
        );
        car.position.set(place.x, 0.04, place.z);
        car.rotation.set(
          0,
          turn,
          THREE.MathUtils.clamp(lean * 0.01, -0.04, 0.04),
        );
      });
      walks.forEach(([from, to, z, time], i) => {
        const phase = ((seconds / time + i * 0.31) % 1) * 2;
        const share = phase < 1 ? phase : 2 - phase;
        walkers[i].position.set(
          from + (to - from) * share,
          0.03 + Math.abs(Math.sin(seconds * 5.5 + i)) * 0.018,
          z,
        );
        walkers[i].rotation.y =
          (Math.PI / 2) * Math.sign((to - from) * (1 - phase));
      });
    },
    dispose: () => {
      disposeAll(group);
      for (const material of Object.values(materials)) {
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) value.dispose();
        }
        material.dispose();
      }
      reflected.dispose();
    },
  };
}

type Valley = ReturnType<typeof buildValley>;

interface Plot {
  id: BuildingId;
  line: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  fill: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  block: THREE.Mesh;
  /** 0 to 1 while it is pointed at. */
  shine: number;
}

/** Lights up the plot that is pointed at, and those with a task waiting. */
function lightPlots(
  plots: Plot[],
  pointed: BuildingId | null,
  status: Status,
  now: number,
  /** Null to change at once. */
  step: number | null,
) {
  for (const plot of plots) {
    const on = plot.id === pointed;
    const todo = status[plot.id] === "todo";
    plot.shine =
      step === null
        ? Number(on)
        : THREE.MathUtils.damp(plot.shine, on ? 1 : 0, 12, step);
    const call = todo ? 0.75 + Math.sin(now * 2.6) * 0.45 : 0;
    plot.line.material.color
      .set(todo || on ? ORANGE : "#9fc4e6")
      .multiplyScalar(0.5 + call * 2 + plot.shine * 3.5);
    plot.line.material.opacity = Math.min(1, 0.35 + call + plot.shine);
    plot.fill.material.color
      .set(ORANGE)
      .multiplyScalar(plot.shine * 0.42 + call * 0.08);
  }
}

function moveLabel(label: HTMLElement, left: number, top: number) {
  label.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
}

const disposeShapes = (root: THREE.Object3D) =>
  root.traverse((item) => {
    if (item instanceof THREE.Mesh) item.geometry.dispose();
  });

function World({
  sky,
  levels,
  works,
  status,
  teamName,
  focus,
  pointed,
  area,
  labels,
  pick,
  moving,
  onReady,
  small,
}: SceneProps & { small: boolean }) {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  const valley: Valley = useMemo(() => buildValley(sky, gl), [sky, gl]);
  useEffect(() => valley.dispose, [valley]);

  const levelKey = IDS.map((id) => levels[id] ?? 0).join();
  const buildings = useMemo(
    () =>
      levelKey.split(",").map((level, i) => {
        const building = BUILD[IDS[i]](valley.materials, Number(level));
        const { x, z } = SITES[IDS[i]];
        building.group.position.set(x, 0.03, z);
        return building;
      }),
    [levelKey, valley],
  );
  useEffect(
    () => () => buildings.forEach(({ group }) => disposeShapes(group)),
    [buildings],
  );

  const workKey = works.join();
  const sites: Building[] = useMemo(
    () =>
      workKey
        .split(",")
        .filter(Boolean)
        .map((id) => {
          const site = buildWorks(id as BuildingId, valley.materials);
          const { x, z } = SITES[id as BuildingId];
          site.group.position.set(x, 0.03, z);
          return site;
        }),
    [workKey, valley],
  );
  useEffect(
    () => () => sites.forEach(({ group }) => disposeShapes(group)),
    [sites],
  );

  const sign = useMemo(
    () => buildSign(teamName, getComputedStyle(document.body).fontFamily),
    [teamName],
  );
  useEffect(() => () => disposeAll(sign), [sign]);

  // The plots: an outline that lights up, and a block that can be clicked.
  const plots = useMemo(
    () =>
      IDS.map((id) => {
        const { x, z, w, d, high } = SITES[id];
        const line = new THREE.Mesh(
          outline(w + 0.1, d + 0.1, 0.07),
          new THREE.MeshBasicMaterial({ transparent: true }),
        );
        const fill = new THREE.Mesh(
          outline(w, d, 0),
          new THREE.MeshBasicMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          }),
        );
        line.position.set(x, 0.055, z);
        fill.position.set(x, 0.05, z);
        const block = new THREE.Mesh(new THREE.BoxGeometry(w, high, d));
        block.position.set(x, high / 2, z);
        block.visible = false;
        block.updateMatrixWorld();
        block.name = id;
        return { id, line, fill, block, shine: 0 };
      }),
    [],
  );
  useEffect(
    () => () =>
      plots.forEach(({ line, fill, block }) =>
        [line, fill, block].forEach(disposeAll),
      ),
    [plots],
  );

  useImperativeHandle(pick, () => {
    const ray = new THREE.Raycaster();
    const blocks = plots.map(({ block }) => block);
    return (x, y) => {
      const box = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((x - box.left) / box.width) * 2 - 1,
          1 - ((y - box.top) / box.height) * 2,
        ),
        camera,
      );
      const [hit] = ray.intersectObjects(blocks);
      return hit ? (hit.object.name as BuildingId) : null;
    };
  }, [camera, gl, plots]);

  // Where the pointer is, from -1 to 1, so the view leans along a little.
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const follow = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", follow);
    return () => window.removeEventListener("pointermove", follow);
  }, []);

  const clock = useRef(0);
  const ready = useRef(false);
  const view = useRef({
    at: new THREE.Vector3(),
    away: 0,
    around: AROUND,
    rise: RISE,
    leanX: 0,
    leanY: 0,
  });

  // While nothing moves, a change still needs one new picture.
  useEffect(() => invalidate());

  useFrame((_, passed) => {
    const step = moving ? Math.min(passed, 0.1) : 0;
    clock.current += step;
    const now = clock.current;
    valley.update(now);
    for (const { update } of [...buildings, ...sites]) update?.(now);

    lightPlots(plots, pointed, status, now, moving ? step : null);

    // The campus fills its part of the page; the valley runs on behind it all.
    const canvas = gl.domElement.getBoundingClientRect();
    const box = area.current?.getBoundingClientRect() ?? canvas;
    const shown = focus === null && box.width > 0 ? box : canvas;
    const spread = 2 * Math.tan(THREE.MathUtils.degToRad(ANGLE / 2));
    const fit = Math.max(
      (ACROSS * size.height) / (shown.width * spread),
      (UP * size.height) / (shown.height * spread),
    );
    const site = focus && SITES[focus];
    const wanted = {
      x: site ? site.x : 0.6,
      y: site ? site.high * 0.5 : 2.6,
      z: site ? site.z : 0.2,
      away: site ? 6.5 + Math.max(site.w * 0.6, site.high * 0.95) : fit,
      around: AROUND + (site ? 0.12 : Math.sin(now * 0.075) * 0.07),
      rise: site ? 0.24 : RISE + Math.sin(now * 0.051) * 0.012,
    };
    const eye = view.current;
    const first = !ready.current;
    if (first) {
      eye.at.set(wanted.x, wanted.y, wanted.z);
      // Arrives from a little higher and farther away.
      eye.away = wanted.away * (moving ? 1.28 : 1);
      eye.around = wanted.around - (moving ? 0.16 : 0);
      eye.rise = wanted.rise + (moving ? 0.1 : 0);
    }
    const ease = moving ? 1 - Math.exp(-step * (site ? 4.6 : 2.4)) : 1;
    eye.at.x += (wanted.x - eye.at.x) * ease;
    eye.at.y += (wanted.y - eye.at.y) * ease;
    eye.at.z += (wanted.z - eye.at.z) * ease;
    eye.away += (wanted.away - eye.away) * ease;
    eye.around += (wanted.around - eye.around) * ease;
    eye.rise += (wanted.rise - eye.rise) * ease;
    const follow = moving ? 1 - Math.exp(-step * 3) : 0;
    eye.leanX += (pointer.current.x * 0.06 - eye.leanX) * follow;
    eye.leanY += (pointer.current.y * 0.022 - eye.leanY) * follow;
    const around = eye.around - eye.leanX;
    const rise = eye.rise + eye.leanY;
    camera.position.set(
      eye.at.x + Math.sin(around) * Math.cos(rise) * eye.away,
      eye.at.y + Math.sin(rise) * eye.away,
      eye.at.z + Math.cos(around) * Math.cos(rise) * eye.away,
    );
    camera.lookAt(eye.at);
    camera.setViewOffset(
      size.width,
      size.height,
      canvas.left + canvas.width / 2 - (shown.left + shown.width / 2),
      canvas.top + canvas.height / 2 - (shown.top + shown.height / 2),
      size.width,
      size.height,
    );
    camera.updateMatrixWorld();

    const point = new THREE.Vector3();
    for (const id of IDS) {
      const label = labels.current[id];
      if (!label) continue;
      const { x, z, tip } = SITES[id];
      point.set(x + tip[0], tip[1], z + tip[2]).project(camera);
      const left = canvas.left - box.left + ((point.x + 1) / 2) * size.width;
      const top = canvas.top - box.top + ((1 - point.y) / 2) * size.height;
      moveLabel(label, left, top);
    }
    if (first) {
      ready.current = true;
      onReady();
    }
  }, -2);

  const { light } = valley;
  const [sunX, sunY, sunZ] = light.sun;
  const pixels = small ? 1024 : 4096;
  return (
    <>
      <primitive object={valley.environment} attach="environment" />
      <fogExp2 attach="fog" args={[light.mist, 0.0062]} />
      <primitive object={valley.group} />
      {[...buildings, ...sites].map(({ group }) => (
        <primitive key={group.uuid} object={group} />
      ))}
      {plots.map(({ id, line, fill, block }) => (
        <group key={id}>
          <primitive object={line} />
          <primitive object={fill} />
          <primitive object={block} />
        </group>
      ))}
      <primitive object={sign} />
      <hemisphereLight args={[light.above, light.below, light.fill]} />
      <directionalLight
        position={[sunX, sunY, sunZ]}
        intensity={light.sunPower}
        color={light.sunColor}
        castShadow
        shadow-mapSize={[pixels, pixels]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={10}
        shadow-camera-far={140}
      />
      {/* From behind the player, so that the fronts do not go dark. */}
      <directionalLight
        position={[18, 16, 34]}
        intensity={light.fill * 0.7}
        color={light.above}
      />
      <pointLight
        position={[-2, 3.4, 7.2]}
        intensity={26 * light.lamps}
        distance={16}
        color="#ffd9ae"
      />
      <pointLight
        position={[9, 3.6, 7]}
        intensity={26 * light.lamps}
        distance={16}
        color="#ffe3c4"
      />
      <pointLight
        position={[1, 3.4, -0.6]}
        intensity={22 * light.lamps}
        distance={16}
        color="#cfe4ff"
      />
    </>
  );
}

export default function CampusScene(props: SceneProps) {
  const { moving, asleep, onSlow } = props;
  return (
    <Stage
      moving={moving && !asleep}
      onSlow={onSlow}
      glow={0.6}
      grain={0.05}
      edges={0.45}
      camera={{ fov: ANGLE, near: 1, far: 700 }}
      style={{ pointerEvents: "none" }}
      aria-hidden
    >
      {(small) => <World {...props} small={small} />}
    </Stage>
  );
}
