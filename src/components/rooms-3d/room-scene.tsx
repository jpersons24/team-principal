"use client";

import {
  Environment,
  Lightformer,
  MeshReflectorMaterial,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import type { Sky } from "../campus/backdrop";
import type { BuildingId } from "../campus/buildings";
import { film, floatOver, quiet } from "../three/camera";
import { disposeAll } from "../three/kit";
import { Stage } from "../three/stage";
import { buildDevelopment } from "./development";
import { buildHq } from "./hq";
import { buildMaterials, disposeMaterials } from "./materials";
import { buildPractice } from "./practice";
import type { BuildRoom } from "./room";
import { buildStaff } from "./staff";

/** The drivers have the simulator, which is a scene of its own. */
export type RoomId = Exclude<BuildingId, "drivers">;

const BUILD: Record<RoomId, BuildRoom> = {
  hq: buildHq,
  development: buildDevelopment,
  staff: buildStaff,
  practice: buildPractice,
};

const SHOT_SECONDS = 9;
/** A still picture shows the room after this many seconds. */
const STILL = 2;

export interface SceneProps {
  id: RoomId;
  trackId: string;
  sky: Sky;
  moving: boolean;
  /** What floats over the heads of those whose mood shows. */
  over: RefObject<(HTMLElement | null)[]>;
  onReady: () => void;
  onSlow: () => void;
}

function Inside({
  id,
  trackId,
  sky,
  moving,
  over,
  onReady,
  small,
}: SceneProps & { small: boolean }) {
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);
  const clock = useRef(0);
  const ready = useRef(false);

  const room = useMemo(() => {
    const materials = buildMaterials();
    const set = BUILD[id]({ materials, renderer: gl, trackId, sky, small });
    const { map } = set.floor;
    if (map) map.repeat.set(3, 3);
    return {
      ...set,
      free: () => {
        set.dispose?.();
        disposeAll(set.group);
        disposeMaterials(materials);
      },
    };
  }, [id, trackId, sky, small, gl]);
  useEffect(() => room.free, [room]);

  // While nothing moves, a change still needs one new picture.
  useEffect(() => invalidate());

  useFrame(({ camera, size }, passed) => {
    clock.current += moving ? Math.min(passed, 0.1) : 0;
    const now = moving ? clock.current : STILL;
    const { shots, heads, update } = room;
    film(
      camera as THREE.PerspectiveCamera,
      shots[moving ? Math.floor(now / SHOT_SECONDS) % shots.length : 0],
      moving ? quiet((now % SHOT_SECONDS) / SHOT_SECONDS) : 0.5,
    );
    camera.updateMatrixWorld();
    update?.(now);
    heads.forEach((head, i) => {
      const item = over.current[i];
      if (item) floatOver(item, head, camera, size);
    });
    if (!ready.current) {
      ready.current = true;
      onReady();
    }
  }, -2);

  const { color, shine, map } = room.floor;
  return (
    <>
      <primitive object={room.group} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[14, 14]} />
        {shine > 0 && !small ? (
          <MeshReflectorMaterial
            color={color}
            roughness={0.75}
            metalness={0.3}
            resolution={512}
            mixBlur={1.1}
            mixStrength={shine}
            blur={[260, 90]}
            depthScale={0.6}
            minDepthThreshold={0.3}
            maxDepthThreshold={1.3}
            mirror={0}
          />
        ) : (
          <meshStandardMaterial
            color={color}
            map={map ?? null}
            roughness={0.42}
            metalness={0.1}
          />
        )}
      </mesh>
      <ambientLight intensity={0.75 * room.glow.fill} color="#b4c6dd" />
      <spotLight
        position={[0.8, 6.5, 2.6]}
        angle={0.95}
        penumbra={0.9}
        intensity={130}
        color="#f0f5ff"
        castShadow
        shadow-mapSize={small ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-near={2.5}
      />
      <pointLight
        position={[-3.6, 2.6, 3]}
        intensity={16}
        color={room.glow.color}
      />
      <pointLight position={[2.8, 2.8, 2]} intensity={18} color="#cfe2ff" />
      <pointLight position={[0, 3.3, -2.6]} intensity={20} color="#dfeaff" />
    </>
  );
}

export default function RoomScene(props: SceneProps) {
  return (
    <Stage
      moving={props.moving}
      onSlow={props.onSlow}
      grain={0.07}
      edges={0.5}
      camera={{ position: [0, 2.4, 4.5], fov: 50, near: 0.1, far: 40 }}
    >
      {(small) => (
        <>
          <color attach="background" args={["#090b0f"]} />
          <Environment resolution={256} frames={1}>
            <color attach="background" args={["#0a0e14"]} />
            {[-2.4, 0, 2.4].map((x) => (
              <Lightformer
                key={x}
                intensity={4}
                color="#e6f1ff"
                position={[x, 4, 0]}
                rotation-x={Math.PI / 2}
                scale={[0.5, 7, 1]}
              />
            ))}
            <Lightformer
              intensity={1.6}
              color="#ff8a55"
              position={[-6, 2, 2]}
              rotation-y={Math.PI / 2}
              scale={[5, 1.2, 1]}
            />
            <Lightformer
              intensity={1.3}
              color="#cfe4ff"
              position={[6, 2, 2]}
              rotation-y={-Math.PI / 2}
              scale={[5, 1.6, 1]}
            />
            <Lightformer
              intensity={0.8}
              color="#cfe4ff"
              position={[0, 2, 7]}
              rotation-y={Math.PI}
              scale={[9, 2, 1]}
            />
          </Environment>
          <Inside {...props} small={small} />
        </>
      )}
    </Stage>
  );
}
