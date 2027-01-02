import * as THREE from "three";
import { numbers, picture } from "../three/kit";
import type { Light } from "./light";

export const ORANGE = "#ff5a1f";

/** Windows across and up in the picture of a facade. */
const WINDOWS = 16;

/** Rows of windows, some of them lit, with dark frames between. */
function windows(seed: number, lit: number) {
  const random = numbers(seed);
  return picture(1024, 1024, (pen) => {
    pen.fillStyle = "#000";
    pen.fillRect(0, 0, 1024, 1024);
    const cell = 1024 / WINDOWS;
    for (let y = 0; y < WINDOWS; y++) {
      // Lights are on in stretches, as rooms are wider than one window.
      let on = random() < lit;
      let tone = 0;
      for (let x = 0; x < WINDOWS; x++) {
        if (random() < 0.34) on = random() < lit;
        if (random() < 0.4) tone = random();
        const bright = on ? 0.55 + random() * 0.45 : 0.04 + random() * 0.05;
        const [r, g, b] = tone < 0.62 ? [255, 208, 150] : [196, 224, 255];
        const shade = pen.createLinearGradient(0, y * cell, 0, (y + 1) * cell);
        const color = (k: number) =>
          `rgb(${r * bright * k} ${g * bright * k} ${b * bright * k})`;
        shade.addColorStop(0, color(1));
        shade.addColorStop(1, color(0.45));
        pen.fillStyle = shade;
        pen.fillRect(x * cell + 3, y * cell + 2, cell - 6, cell - 4);
        // Desks and people as dark shapes low in the window.
        if (on && random() < 0.5) {
          pen.fillStyle = "#0008";
          pen.fillRect(
            x * cell + 8 + random() * 20,
            y * cell + cell * (0.55 + random() * 0.15),
            10 + random() * 18,
            cell * 0.45,
          );
        }
      }
    }
  });
}

/** Paving with joints, for the squares around the buildings. */
function paving() {
  const random = numbers(5);
  return picture(512, 512, (pen) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const tone = 205 + random() * 40;
        pen.fillStyle = `rgb(${tone} ${tone} ${tone})`;
        pen.fillRect(x * 64, y * 64, 64, 64);
      }
    }
    pen.strokeStyle = "#8a8a8a";
    pen.lineWidth = 2;
    for (let i = 0; i <= 8; i++) {
      pen.strokeRect(i * 64, -4, 64, 520);
      pen.strokeRect(-4, i * 64, 520, 64);
    }
  });
}

export function buildMaterials(light: Light, snowy: boolean) {
  const glowing = (color: string, power: number) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power),
    });
  const facade = (seed: number, lit: number, power: number) =>
    new THREE.MeshPhysicalMaterial({
      color: "#1b2b3c",
      roughness: 0.12,
      metalness: 0.55,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.5,
      emissive: "#ffffff",
      emissiveMap: windows(seed, lit),
      emissiveIntensity: power * light.lamps,
    });
  const pave = paving();
  return {
    shell: new THREE.MeshStandardMaterial({
      color: "#dfe5ec",
      roughness: 0.42,
      metalness: 0.15,
    }),
    gray: new THREE.MeshStandardMaterial({
      color: "#77828f",
      roughness: 0.55,
      metalness: 0.3,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: "#1b2028",
      roughness: 0.45,
      metalness: 0.5,
    }),
    roof: new THREE.MeshStandardMaterial({
      color: snowy ? "#eef3f8" : "#39424e",
      roughness: 0.8,
    }),
    steel: new THREE.MeshStandardMaterial({
      color: "#b9c4cf",
      roughness: 0.25,
      metalness: 0.9,
    }),
    orange: new THREE.MeshPhysicalMaterial({
      color: ORANGE,
      roughness: 0.32,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    }),
    white: new THREE.MeshPhysicalMaterial({
      color: "#f4f6f9",
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.1,
    }),
    rubber: new THREE.MeshStandardMaterial({
      color: "#121315",
      roughness: 0.85,
    }),
    wood: new THREE.MeshStandardMaterial({ color: "#8d6440", roughness: 0.7 }),
    leaf: new THREE.MeshStandardMaterial({
      color: snowy ? "#dfe8ee" : "#3f6b3c",
      roughness: 0.9,
    }),
    /** Glass with many lit windows. */
    offices: facade(11, 0.66, 1.5),
    /** Glass with rooms that are lit all along. */
    hall: facade(23, 0.95, 1.7),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#8fc0e0",
      roughness: 0.05,
      metalness: 0.2,
      transparent: true,
      opacity: 0.28,
      envMapIntensity: 2.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    paving: new THREE.MeshStandardMaterial({
      map: pave,
      color: snowy ? "#dfe7ee" : "#8d949d",
      roughness: 0.6,
      metalness: 0.05,
    }),
    lamp: glowing("#ffe6c0", 2.4 * light.lamps),
    cool: glowing("#d5e9ff", 2 * light.lamps),
    accent: glowing(ORANGE, 2.6 * light.lamps),
    red: glowing("#ff1a10", 4),
  };
}

export type Materials = ReturnType<typeof buildMaterials>;

/** A box whose windows are this wide and high. */
export function windowBox(
  [w, h, d]: [number, number, number],
  wide: number,
  high: number,
  shift = 0,
): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(w, h, d);
  const uv = box.getAttribute("uv");
  // Six faces of four corners: right, left, top, bottom, front and back.
  for (let i = 0; i < 24; i++) {
    const face = Math.floor(i / 4);
    const across = face < 2 ? d : w;
    if (face === 2 || face === 3) uv.setXY(i, 0, 0);
    else {
      const start = (shift + face * 5) % WINDOWS;
      uv.setXY(
        i,
        (start + (uv.getX(i) * across) / wide) / WINDOWS,
        (((shift * 3) % WINDOWS) + (uv.getY(i) * h) / high) / WINDOWS,
      );
    }
  }
  return box;
}
