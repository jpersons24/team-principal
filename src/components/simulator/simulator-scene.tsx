"use client";

import {
  Environment,
  Lightformer,
  MeshReflectorMaterial,
  OrbitControls,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { CIRCUITS } from "@/data/circuits";
import { CALENDAR_2026 } from "@/data/tracks";
import { buildLap, momentAt, type Moment } from "./lap";
import { Stage } from "../three/stage";
import { buildRig, buildTeammate } from "./rig";
import { buildRoom } from "./room";
import { buildScreen } from "./screen";
import { buildWorld } from "./world";

export type View = "tour" | "behind" | "side" | "face" | "driver" | "free";

interface Shot {
  from: [number, number, number];
  to: [number, number, number];
  /** What the camera looks at. */
  at: [number, number, number];
  /** Angle that a square picture would cover, top to bottom. */
  angle: number;
}

// Each shot drifts from one place to another while it lasts.
const SHOTS: Record<Exclude<View, "tour" | "free">, Shot> = {
  behind: {
    from: [2.75, 2.75, 3.1],
    to: [1.75, 2.7, 3.6],
    at: [-0.1, 1.38, -0.7],
    angle: 52,
  },
  side: {
    from: [3.5, 1.35, 1.9],
    to: [3.05, 1.6, 2.7],
    at: [0, 1.25, -0.35],
    angle: 44,
  },
  face: {
    from: [-1.5, 1.72, -1.35],
    to: [-1.05, 1.86, -1.6],
    at: [0.04, 1.53, 0.15],
    angle: 36,
  },
  driver: {
    from: [0.62, 2.12, 0.86],
    to: [0.44, 2.06, 0.74],
    at: [-0.1, 1.42, -1.3],
    angle: 66,
  },
};
const TOUR: (keyof typeof SHOTS)[] = ["behind", "side", "driver", "face"];
const SHOT_SECONDS = 8;

const quiet = (share: number) => share * share * (3 - 2 * share);

/** Places the camera, and returns false when the player moves it. */
function aim(
  camera: THREE.PerspectiveCamera,
  view: View,
  clock: number,
): boolean {
  if (view === "free") return false;
  const shot =
    SHOTS[
      view === "tour"
        ? TOUR[Math.floor(clock / SHOT_SECONDS) % TOUR.length]
        : view
    ];
  const phase =
    view === "tour"
      ? (clock % SHOT_SECONDS) / SHOT_SECONDS
      : 0.5 - 0.5 * Math.cos((clock * Math.PI) / SHOT_SECONDS);
  const share = view === "tour" ? quiet(phase) : phase;
  camera.position.set(
    ...(shot.from.map((value, i) => value + (shot.to[i] - value) * share) as [
      number,
      number,
      number,
    ]),
  );
  // A tall box would cut off the sides, so it gets a wider angle.
  const half = Math.tan(THREE.MathUtils.degToRad(shot.angle / 2));
  const high = camera.aspect >= 1.15 ? half : (half * 1.15) / camera.aspect;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(high, 1.1)));
  camera.near = 0.1;
  camera.far = 40;
  camera.updateProjectionMatrix();
  camera.lookAt(...shot.at);
  return true;
}

export interface SceneProps {
  trackId: string;
  color: string;
  view?: View;
  playing?: boolean;
  /** Puts the other driver in the room too. */
  teammate?: boolean;
  /** What floats over the heads: the one in the rig, then the teammate. */
  over?: RefObject<(HTMLElement | null)[]>;
  /** Where in the lap to begin, in seconds. */
  startAt?: number;
  onMoment?: (moment: Moment, lapSeconds: number) => void;
  /** Called once when the device cannot keep up. */
  onSlow?: () => void;
  onReady?: () => void;
}

/** Keeps something on the page over a head, or hides it out of sight. */
function floatOver(
  item: HTMLElement,
  head: THREE.Object3D,
  camera: THREE.Camera,
  { width, height }: { width: number; height: number },
) {
  const at = head.getWorldPosition(new THREE.Vector3());
  at.y += 0.26;
  const away = at.distanceTo(camera.position);
  at.project(camera);
  const seen = at.z < 1 && Math.abs(at.x) < 0.92 && at.y > -0.9 && at.y < 0.98;
  item.style.opacity = seen && away > 1 ? "1" : "0";
  const left = ((at.x + 1) / 2) * width;
  const top = ((1 - at.y) / 2) * height;
  item.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
}

function Hall({
  trackId,
  color,
  view = "tour",
  playing = true,
  startAt = 0,
  teammate = false,
  over,
  onMoment,
  onReady,
  panelPixels,
}: SceneProps & { panelPixels: number }) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const clock = useRef(0);
  const ready = useRef(false);

  const parts = useMemo(() => {
    const track = CALENDAR_2026.find(({ id }) => id === trackId)!;
    const lap = buildLap(CIRCUITS[trackId], track.lengthKm);
    const world = buildWorld(lap, trackId, color);
    const screen = buildScreen(world, color, panelPixels);
    const rig = buildRig(color, screen.light);
    const room = buildRoom(lap, color, screen.light);
    const other = teammate ? buildTeammate(color, screen.light) : null;
    if (other) {
      other.group.position.set(1.25, 0, -2.5);
      other.group.rotation.y = 2.3;
    }
    return { lap, world, screen, rig, room, other };
  }, [trackId, color, panelPixels, teammate]);

  useEffect(
    () => () => {
      const { world, screen, rig, room, other } = parts;
      for (const part of [world, screen, rig, room, other]) {
        part?.dispose();
      }
    },
    [parts],
  );

  // While paused, a new camera or color still needs one new picture.
  useEffect(() => invalidate());

  // Before the floor's reflection and the room are drawn.
  useFrame(({ camera, size }, passed) => {
    const step = playing ? Math.min(passed, 0.1) : 0;
    clock.current += step;
    const seconds = startAt + clock.current;
    const moment = momentAt(parts.lap, seconds);
    parts.rig.move(moment, ready.current ? step || 1 : 0, clock.current);
    parts.room.update(moment, clock.current);
    parts.world.chase(
      momentAt(parts.lap, seconds + 0.5 + 0.17 * Math.sin(seconds / 7)),
      seconds,
    );
    parts.screen.draw(gl, moment);
    aim(camera as THREE.PerspectiveCamera, view, clock.current);
    parts.other?.watch(
      parts.rig.head.getWorldPosition(new THREE.Vector3()),
      clock.current,
    );
    camera.updateMatrixWorld();
    [parts.rig.head, parts.other?.head].forEach((head, i) => {
      const item = over?.current[i];
      if (item && head) floatOver(item, head, camera, size);
    });
    onMoment?.(moment, seconds % parts.lap.duration);
    if (!ready.current) {
      ready.current = true;
      onReady?.();
    }
  }, -2);

  return (
    <>
      <primitive object={parts.screen.mesh} />
      <primitive object={parts.rig.group} />
      <primitive object={parts.room.group} />
      {parts.other && <primitive object={parts.other.group} />}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[15, 15]} />
        <MeshReflectorMaterial
          color="#1b2028"
          roughness={0.75}
          metalness={0.35}
          resolution={1024}
          mixBlur={1.1}
          mixStrength={22}
          blur={[260, 90]}
          depthScale={0.6}
          minDepthThreshold={0.3}
          maxDepthThreshold={1.3}
          mirror={0}
        />
      </mesh>
      {view === "free" && (
        <OrbitControls
          target={[0, 1.4, -0.3]}
          minDistance={1.6}
          maxDistance={5.6}
          maxPolarAngle={1.52}
          enablePan={false}
        />
      )}
    </>
  );
}

export default function SimulatorScene(props: SceneProps) {
  const { color, onSlow, playing = true } = props;
  return (
    <Stage
      moving={playing}
      onSlow={onSlow}
      camera={{ position: [1.95, 2.5, 4.5], fov: 50, near: 0.1, far: 40 }}
    >
      {(small) => (
        <>
          <color attach="background" args={["#090b0f"]} />
          <ambientLight intensity={0.8} color="#9fb6d6" />
          <spotLight
            position={[0.4, 4.9, 1.2]}
            angle={0.62}
            penumbra={0.85}
            intensity={70}
            color="#e6f0ff"
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-bias={-0.0004}
            shadow-normalBias={0.02}
          />
          <spotLight
            position={[-3.6, 3.4, 3.6]}
            angle={0.6}
            penumbra={1}
            intensity={45}
            color={color}
          />
          <spotLight
            position={[4.2, 3.6, 2.6]}
            angle={0.6}
            penumbra={1}
            intensity={32}
            color="#8fc4ff"
          />
          <pointLight position={[0, 3.6, 5]} intensity={26} color="#b9d3f5" />
          <Environment resolution={256} frames={1}>
            <color attach="background" args={["#05070a"]} />
            <Lightformer
              form="ring"
              intensity={5}
              color="#e6f1ff"
              position={[0, 4, 0.4]}
              rotation-x={Math.PI / 2}
              scale={3.4}
            />
            <Lightformer
              intensity={2.4}
              color={color}
              position={[-6, 2, 3]}
              rotation-y={Math.PI / 2}
              scale={[0.3, 4, 1]}
            />
            <Lightformer
              intensity={2}
              color="#cfe4ff"
              position={[6, 2, 2]}
              rotation-y={-Math.PI / 2}
              scale={[0.3, 4, 1]}
            />
            <Lightformer
              intensity={1.6}
              color="#cfe4ff"
              position={[1.5, 2, 6]}
              rotation-y={Math.PI}
              scale={[0.3, 4, 1]}
            />
          </Environment>
          <Hall {...props} panelPixels={small ? 640 : 1280} />
        </>
      )}
    </Stage>
  );
}
