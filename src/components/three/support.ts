"use client";

import { useSyncExternalStore, type ComponentType } from "react";

// Whether this device shows the 3D scenes. Everyone else keeps the drawings.

type Answer = {
  /** Show 3D at all. */
  show: boolean;
  /** Let it move. */
  moving: boolean;
  /** Show the drawings, as this device will not show 3D. */
  drawn: boolean;
};

/** Until the browser has been asked, neither is shown. */
const UNKNOWN: Answer = { show: false, moving: false, drawn: false };
const MOVING = "(prefers-reduced-motion: no-preference)";

let answer: Answer | null = null;
/** A scene could not keep up, so none is shown until the next visit. */
let slow = false;
const listeners = new Set<() => void>();

/** Whether there is a graphics card that can draw this. */
export function canDraw(): boolean {
  const canvas = document.createElement("canvas");
  // Without a graphics card the processor would draw it, far too slowly.
  const context = canvas.getContext("webgl2", {
    failIfMajorPerformanceCaveat: true,
  });
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}

/** Whether the device has the power, and its owner does not save data. */
export function strongEnough(): boolean {
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  return (
    !device.connection?.saveData &&
    (device.deviceMemory ?? 8) >= 4 &&
    device.hardwareConcurrency >= 4
  );
}

function look(): Answer {
  if (!answer) {
    const show = !slow && strongEnough() && canDraw();
    answer = {
      show,
      moving: show && matchMedia(MOVING).matches,
      drawn: !show,
    };
  }
  return answer;
}

function change() {
  answer = null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const motion = matchMedia(MOVING);
  motion.addEventListener("change", change);
  return () => {
    listeners.delete(listener);
    motion.removeEventListener("change", change);
  };
}

export function giveUp3D(): void {
  slow = true;
  change();
}

/** Falls back to the drawings when a scene's code cannot be loaded. */
export const orDrawn = <Props>(
  scene: Promise<{ default: ComponentType<Props> }>,
): Promise<{ default: ComponentType<Props> }> =>
  scene.catch(() => {
    giveUp3D();
    return { default: () => null };
  });

export const use3D = (): Answer =>
  useSyncExternalStore(subscribe, look, () => UNKNOWN);
