import * as THREE from "three";
import type { Sky } from "../campus/backdrop";
import { disposeAll, Kit, numbers } from "../three/kit";
import { addPerson, buildCar } from "./car";
import { buildGrounds } from "./grounds";
import { buildSky, buildSnow, LIGHTS } from "./light";
import { buildMaterials } from "./materials";

/** Everything that depends on the light: the valley, the track, the cars. */
export function buildValley(sky: Sky, renderer: THREE.WebGLRenderer) {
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
