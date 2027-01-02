import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Puts many small shapes together into one mesh for each material, so that a
// scene full of detail stays quick to draw.

export type Triple = [x: number, y: number, z: number];

export class Kit {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private place = new THREE.Object3D();
  private base = new THREE.Matrix4();

  /** Everything added from here on is moved and turned by this. */
  from(at: Triple = [0, 0, 0], turn = 0, size = 1): this {
    this.base.compose(
      new THREE.Vector3(...at),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
      new THREE.Vector3(size, size, size),
    );
    return this;
  }

  add(
    material: THREE.Material,
    shape: THREE.BufferGeometry,
    at: Triple = [0, 0, 0],
    turn: Triple = [0, 0, 0],
    size: Triple = [1, 1, 1],
  ): this {
    this.place.position.set(...at);
    this.place.rotation.set(...turn);
    this.place.scale.set(...size);
    this.place.updateMatrix();
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    for (const name of Object.keys(geometry.attributes)) {
      if (!["position", "normal", "uv"].includes(name)) {
        geometry.deleteAttribute(name);
      }
    }
    if (!geometry.getAttribute("uv")) {
      const { count } = geometry.getAttribute("position");
      geometry.setAttribute(
        "uv",
        new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2),
      );
    }
    geometry.applyMatrix4(this.place.matrix).applyMatrix4(this.base);
    shape.dispose();
    this.parts.set(material, [...(this.parts.get(material) ?? []), geometry]);
    return this;
  }

  /** A box that stands on the given spot. */
  box(
    material: THREE.Material,
    [w, h, d]: Triple,
    [x, y, z]: Triple = [0, 0, 0],
    turn = 0,
    round = 0,
  ): this {
    return this.add(
      material,
      round > 0
        ? new RoundedBoxGeometry(w, h, d, 2, round)
        : new THREE.BoxGeometry(w, h, d),
      [x, y + h / 2, z],
      [0, turn, 0],
    );
  }

  /** A round post or beam between two points. */
  rod(
    material: THREE.Material,
    from: Triple,
    to: Triple,
    radius: number,
    sides = 8,
  ): this {
    const start = new THREE.Vector3(...from);
    const way = new THREE.Vector3(...to).sub(start);
    const shape = new THREE.CylinderGeometry(
      radius,
      radius,
      way.length(),
      sides,
    );
    shape.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        way.clone().normalize(),
      ),
    );
    const middle = start.addScaledVector(way, 0.5);
    return this.add(material, shape, [middle.x, middle.y, middle.z]);
  }

  /** One mesh for each material. Lights cast no shadow. */
  build(): THREE.Group {
    const group = new THREE.Group();
    for (const [material, geometries] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
      geometries.forEach((geometry) => geometry.dispose());
      const solid = !(material instanceof THREE.MeshBasicMaterial);
      mesh.castShadow = solid && !material.transparent;
      mesh.receiveShadow = solid;
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

/** A picture drawn in code, to paint a surface with. */
export function picture(
  width: number,
  height: number,
  draw: (pen: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/** The same row of numbers between 0 and 1 every time. */
export function numbers(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Frees everything below an object, materials and their pictures included. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((item) => {
    if (item instanceof THREE.InstancedMesh) item.dispose();
    if (!(item instanceof THREE.Mesh || item instanceof THREE.Points)) return;
    item.geometry.dispose();
    for (const material of [item.material].flat() as THREE.Material[]) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) value.dispose();
      }
      material.dispose();
    }
  });
}
