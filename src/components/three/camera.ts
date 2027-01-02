import * as THREE from "three";
import type { Triple } from "./kit";

/** A view that drifts from one place to another while it lasts. */
export interface Shot {
  from: Triple;
  to: Triple;
  /** What the camera looks at. */
  at: Triple;
  /** Angle that a square picture would cover, top to bottom. */
  angle: number;
}

/** Starts and ends slowly. */
export const quiet = (share: number) => share * share * (3 - 2 * share);

/** Places the camera at a share of the way through a shot. */
export function film(
  camera: THREE.PerspectiveCamera,
  { from, to, at, angle }: Shot,
  share: number,
): void {
  camera.position.set(
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  );
  // A tall box would cut off the sides, so it gets a wider angle.
  const half = Math.tan(THREE.MathUtils.degToRad(angle / 2));
  const high = camera.aspect >= 1.15 ? half : (half * 1.15) / camera.aspect;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.min(high, 1.1)));
  camera.near = 0.1;
  camera.far = 40;
  camera.updateProjectionMatrix();
  camera.lookAt(...at);
}

/** Keeps something on the page over a head, or hides it out of sight. */
export function floatOver(
  item: HTMLElement,
  head: THREE.Object3D,
  camera: THREE.Camera,
  { width, height }: { width: number; height: number },
): void {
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
