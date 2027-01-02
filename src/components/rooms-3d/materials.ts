import * as THREE from "three";
import { numbers, picture } from "../three/kit";

export const ORANGE = "#ff5a1f";

/** Long boards next to each other. */
const boards = () => {
  const random = numbers(3);
  return picture(1024, 1024, (pen) => {
    for (let x = 0; x < 8; x++) {
      let y = -random() * 500;
      while (y < 1024) {
        const long = 380 + random() * 320;
        const tone = 0.72 + random() * 0.3;
        pen.fillStyle = `rgb(${150 * tone} ${104 * tone} ${70 * tone})`;
        pen.fillRect(x * 128, y, 128, long);
        pen.strokeStyle = "#0003";
        for (let i = 0; i < 9; i++) {
          const at = x * 128 + random() * 128;
          pen.lineWidth = 0.5 + random() * 2;
          pen.beginPath();
          pen.moveTo(at, y);
          pen.bezierCurveTo(
            at + random() * 16 - 8,
            y + long * 0.3,
            at + random() * 16 - 8,
            y + long * 0.7,
            at,
            y + long,
          );
          pen.stroke();
        }
        pen.strokeStyle = "#1a0f08";
        pen.lineWidth = 2;
        pen.strokeRect(x * 128, y, 128, long);
        y += long;
      }
    }
  });
};

/** What the rooms, the people and the cars are made of. */
export function buildMaterials() {
  const plain = (
    color: string,
    roughness: number,
    metalness = 0,
    more: THREE.MeshStandardMaterialParameters = {},
  ) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const lacquer = (color: string) =>
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.3,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      side: THREE.DoubleSide,
    });
  const glowing = (color: string, power: number) =>
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(power),
    });
  return {
    wall: plain("#39434f", 0.75, 0.1),
    panel: plain("#4b5765", 0.6, 0.2),
    dark: plain("#151a21", 0.5, 0.4),
    ceiling: plain("#171c23", 0.95),
    desk: plain("#8994a1", 0.5, 0.1),
    shell: plain("#cfd7df", 0.45, 0.1),
    steel: plain("#b9c4cf", 0.25, 0.9),
    carbon: new THREE.MeshPhysicalMaterial({
      color: "#14171c",
      roughness: 0.35,
      metalness: 0.3,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
      side: THREE.DoubleSide,
    }),
    orange: lacquer(ORANGE),
    white: lacquer("#f0f3f7"),
    rubber: plain("#17181b", 0.82),
    wood: plain("#ffffff", 0.5, 0, { map: boards() }),
    walnut: plain("#4a2f20", 0.42),
    leather: plain("#1c1a1b", 0.42, 0.05),
    rug: plain("#6b2410", 0.95),
    leaf: plain("#3f7440", 0.75, 0, { side: THREE.DoubleSide }),
    gold: plain("#e8b04a", 0.22, 1),
    cool: glowing("#dcecff", 2.6),
    warm: glowing("#ffdcae", 2.4),
    accent: glowing(ORANGE, 2.6),
    red: glowing("#ff2418", 3),
    green: glowing("#3dff8b", 2),
    // Clothes and people.
    suit: plain("#e8501b", 0.8),
    pale: plain("#e9edf2", 0.82),
    navy: plain("#232c39", 0.85),
    cloth: plain("#161a20", 0.88),
    skin: [
      plain("#e2b293", 0.6),
      plain("#a8714e", 0.6),
      plain("#6d4630", 0.6),
      plain("#cf9876", 0.6),
    ],
    hair: [
      plain("#1d1613", 0.7),
      plain("#5a3a22", 0.7),
      plain("#8d8a86", 0.7),
      plain("#b0803f", 0.7),
    ],
  };
}

export type Materials = ReturnType<typeof buildMaterials>;

export function disposeMaterials(materials: Materials): void {
  for (const material of Object.values(materials).flat()) {
    if (material instanceof THREE.MeshStandardMaterial) material.map?.dispose();
    material.dispose();
  }
}

/** A screen that shows a picture drawn in code. */
export function screenMaterial(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
  power = 1.25,
): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: picture(width, height, (pen) => {
      pen.fillStyle = "#071521";
      pen.fillRect(0, 0, width, height);
      pen.lineJoin = pen.lineCap = "round";
      draw(pen);
    }),
    color: new THREE.Color(power, power, power),
  });
}
