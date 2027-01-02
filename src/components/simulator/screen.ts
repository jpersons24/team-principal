import * as THREE from "three";
import type { Moment } from "./lap";
import { heightAt, type World } from "./world";

// The wraparound screen: three pictures side by side, drawn from the driver's
// eye and bent around the rig. The room is lit by what the screen shows.

export const RADIUS = 4.5;
/** The driver's eye, which the picture is right for. */
export const EYE = 1.62;
const BOTTOM = 0.42;
const TOP = 3.55;
/** Each of the three pictures covers this angle. */
const PANEL = (62 * Math.PI) / 180;
export const HALF_SCREEN = PANEL * 1.5;

const HALF_X = Math.tan(PANEL / 2);
const TOP_Y = ((TOP - EYE) / RADIUS / Math.cos(PANEL / 2)) * 1.01;
const BOTTOM_Y = ((BOTTOM - EYE) / RADIUS / Math.cos(PANEL / 2)) * 1.01;
/** Eye height above the road. Higher than in the car, to see more road. */
const ROAD_EYE = 1.25;

const LOOKUP = /* glsl */ `
  uniform sampler2D uScreen;
  uniform float uPanelPixels;
  const float PANEL = ${PANEL.toFixed(6)};
  /** An angle from straight ahead and a slope upward, to the picture. */
  vec2 screenUv(float angle, float rise, float lod) {
    float panel = clamp(floor(angle / PANEL + 1.5), 0., 2.);
    float inside = clamp(angle - (panel - 1.) * PANEL, -PANEL / 2., PANEL / 2.);
    vec2 uv = vec2(
      tan(inside) / ${HALF_X.toFixed(6)} * .5 + .5,
      (rise / cos(inside) - ${BOTTOM_Y.toFixed(6)}) / ${(TOP_Y - BOTTOM_Y).toFixed(6)}
    );
    float edge = min(.5, .5 * exp2(lod) / uPanelPixels);
    uv = clamp(uv, vec2(edge), vec2(1. - edge));
    return vec2((panel + uv.x) / 3., uv.y);
  }
`;

export interface Screen {
  mesh: THREE.Group;
  /** Draws the track as the driver sees it at that moment. */
  draw: (renderer: THREE.WebGLRenderer, moment: Moment) => void;
  /** Makes a material in the room take light and reflections from the screen. */
  light: <T extends THREE.MeshStandardMaterial>(
    material: T,
    strength?: { soft?: number; shine?: number; blur?: number },
  ) => T;
  dispose: () => void;
}

export function buildScreen(
  world: World,
  accent: string,
  panelPixels: number,
): Screen {
  const height = Math.round((panelPixels * (TOP_Y - BOTTOM_Y)) / (2 * HALF_X));
  const target = new THREE.WebGLRenderTarget(panelPixels * 3, height, {
    type: THREE.HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  target.scissorTest = true;

  const eye = new THREE.PerspectiveCamera();
  const near = 0.3;
  eye.near = near;
  eye.far = 4000;
  eye.projectionMatrix.makePerspective(
    -HALF_X * near,
    HALF_X * near,
    TOP_Y * near,
    BOTTOM_Y * near,
    near,
    4000,
  );
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();

  const shared = {
    uScreen: { value: target.texture },
    uPanelPixels: { value: panelPixels },
  };
  const own = { uSpeed: { value: 0 } };

  const face = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...shared, ...own },
    vertexShader: /* glsl */ `
      varying vec3 place;
      void main() {
        place = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      ${LOOKUP}
      uniform float uSpeed;
      varying vec3 place;
      void main() {
        float angle = atan(place.x, -place.z);
        float rise = (place.y - ${EYE.toFixed(3)}) / ${RADIUS.toFixed(3)};
        float size = max(fwidth(angle), fwidth(rise));
        float lod = clamp(log2(size * uPanelPixels / PANEL), 0., 4.);
        // Things near the car smear outward from the point it drives to.
        float pull = uSpeed * (max(-rise - .03, 0.) / ${ROAD_EYE.toFixed(2)} + abs(sin(angle)) / 14.);
        pull = min(pull / 110., .16);
        float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.99, 78.23))) * 43758.5);
        vec3 color = vec3(0.);
        for (int i = 0; i < 12; i++) {
          float back = 1. - pull * (float(i) + noise) / 12.;
          color += textureLod(uScreen, screenUv(angle * back, rise * back, lod), lod).rgb;
        }
        color /= 12.;
        float side = smoothstep(${HALF_SCREEN.toFixed(4)}, ${(HALF_SCREEN - 0.05).toFixed(4)}, abs(angle));
        gl_FragColor = vec4(min(color, vec3(5.)) * side * 1.05, 1.);
      }
    `,
  });

  const mesh = new THREE.Group();
  // A cylinder starts at +z and turns toward +x, so straight ahead is half way.
  const arc = (radius: number, high: number, extra = 0) =>
    new THREE.CylinderGeometry(
      radius,
      radius,
      high,
      96,
      1,
      true,
      Math.PI - HALF_SCREEN - extra,
      (HALF_SCREEN + extra) * 2,
    );
  const middle = (TOP + BOTTOM) / 2;
  const picture = new THREE.Mesh(arc(RADIUS, TOP - BOTTOM), face);
  picture.position.y = middle;

  const shellMaterial = light(
    new THREE.MeshStandardMaterial({
      color: "#14181f",
      roughness: 0.45,
      metalness: 0.5,
      side: THREE.DoubleSide,
    }),
    { soft: 0.1 },
  );
  const back = new THREE.Mesh(
    arc(RADIUS + 0.12, TOP - BOTTOM + 0.16, 0.015),
    shellMaterial,
  );
  back.position.y = middle;
  const rim = (y: number, high: number) => {
    const outline = new THREE.Shape();
    const turn = HALF_SCREEN + 0.015;
    const from = Math.PI / 2 - turn;
    const to = Math.PI / 2 + turn;
    outline.absarc(0, 0, RADIUS + 0.14, from, to, false);
    outline.absarc(0, 0, RADIUS - 0.05, to, from, true);
    const geometry = new THREE.ExtrudeGeometry(outline, {
      depth: high,
      bevelEnabled: false,
      curveSegments: 96,
    });
    geometry.rotateX(-Math.PI / 2);
    const part = new THREE.Mesh(geometry, shellMaterial);
    part.position.y = y;
    return part;
  };
  const glow = new THREE.Mesh(
    arc(RADIUS - 0.055, 0.025, 0.01),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(accent).multiplyScalar(4),
      side: THREE.DoubleSide,
    }),
  );
  glow.position.y = BOTTOM - 0.05;
  mesh.add(picture, back, rim(TOP, 0.07), rim(BOTTOM - 0.1, 0.1), glow);

  function light<T extends THREE.MeshStandardMaterial>(
    material: T,
    { soft = 0.5, shine = 0.6, blur = 4 } = {},
  ): T {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, {
        uSoft: { value: soft },
        uShine: { value: shine },
        uBlur: { value: blur },
      });
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRoom;")
        .replace(
          "#include <project_vertex>",
          /* glsl */ `#include <project_vertex>
          vec4 roomPlace = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            roomPlace = instanceMatrix * roomPlace;
          #endif
          vRoom = (modelMatrix * roomPlace).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          /* glsl */ `#include <common>
          ${LOOKUP}
          uniform float uSoft, uShine, uBlur;
          varying vec3 vRoom;
          /** What the screen shows from a place in the room, in a direction. */
          vec3 screenFrom(vec3 from, vec3 way, float lod) {
            float a = max(dot(way.xz, way.xz), 1e-5);
            float b = dot(from.xz, way.xz);
            float c = dot(from.xz, from.xz) - ${(RADIUS * RADIUS).toFixed(4)};
            float reach = (-b + sqrt(max(b * b - a * c, 0.))) / a;
            vec3 hit = from + way * reach;
            float angle = atan(hit.x, -hit.z);
            float soft = .04 + lod * .07;
            float seen = smoothstep(${HALF_SCREEN.toFixed(4)} + soft, ${HALF_SCREEN.toFixed(4)} - soft, abs(angle))
              * smoothstep(${BOTTOM.toFixed(2)} - soft, ${BOTTOM.toFixed(2)} + soft, hit.y)
              * smoothstep(${TOP.toFixed(2)} + soft, ${TOP.toFixed(2)} - soft, hit.y);
            float rise = (hit.y - ${EYE.toFixed(3)}) / ${RADIUS.toFixed(3)};
            // Curved parts squeeze the picture, which would sparkle.
            float squeeze = max(fwidth(hit.x), max(fwidth(hit.y), fwidth(hit.z)));
            lod = clamp(log2(squeeze * uPanelPixels / ${(PANEL * RADIUS).toFixed(4)} + 1e-4), lod, 8.);
            return min(textureLod(uScreen, screenUv(angle, rise, lod), lod).rgb, vec3(4.)) * seen;
          }`,
        )
        .replace(
          "#include <emissivemap_fragment>",
          /* glsl */ `#include <emissivemap_fragment>
          {
            vec3 n = inverseTransformDirection(normal, viewMatrix);
            vec3 ray = normalize(vRoom - cameraPosition);
            vec3 bounce = reflect(ray, n);
            float facing = clamp(.5 - n.z * .5 + .12, 0., 1.);
            vec3 flat_ = normalize(vec3(n.x, clamp(n.y, -.1, .1), min(n.z, 0.) - .35));
            vec3 wash = screenFrom(vec3(0., ${EYE.toFixed(2)}, 0.), flat_, 7.);
            totalEmissiveRadiance += diffuseColor.rgb * wash * facing * facing * uSoft;
            float rim_ = pow(1. - clamp(-dot(ray, n), 0., 1.), 4.);
            totalEmissiveRadiance += screenFrom(vRoom, bounce, uBlur) * mix(.09, 1., rim_) * uShine;
          }`,
        );
    };
    material.customProgramCacheKey = () => "lit-by-screen";
    return material;
  }

  const ahead = new THREE.Vector3();
  const level = new THREE.Vector3(0, 1, 0);
  const draw = (renderer: THREE.WebGLRenderer, moment: Moment) => {
    own.uSpeed.value = moment.speed;
    const ground = heightAt(moment.x, moment.z);
    const far = 12;
    const next = heightAt(
      moment.x + moment.alongX * far,
      moment.z + moment.alongZ * far,
    );
    const shake =
      moment.onCurb *
      0.02 *
      Math.sin(moment.point * 9) *
      Math.min(1, moment.speed / 30);
    eye.position.set(moment.x, ground + ROAD_EYE + shake, moment.z);
    ahead.set(
      moment.x + moment.alongX * far,
      next + ROAD_EYE - moment.push * 0.003,
      moment.z + moment.alongZ * far,
    );
    eye.up.copy(level);
    eye.lookAt(ahead);
    const straight = eye.quaternion.clone();

    // The shadows follow the car in whole steps, so that they do not shimmer.
    const snap = (value: number) => Math.round(value / 5) * 5;
    world.sun.target.position.set(
      snap(moment.x + moment.alongX * 50),
      ground,
      snap(moment.z + moment.alongZ * 50),
    );
    world.sun.position
      .copy(world.sun.target.position)
      .addScaledVector(world.sunFrom, 200);
    world.sky.position.copy(eye.position);

    const { autoUpdate } = renderer.shadowMap;
    const tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    for (let panel = 0; panel < 3; panel++) {
      eye.quaternion.copy(straight);
      eye.rotateY(-(panel - 1) * PANEL);
      eye.updateMatrixWorld(true);
      target.viewport.set(panel * panelPixels, 0, panelPixels, height);
      target.scissor.copy(target.viewport);
      // The mipmaps and the smoothing are only needed once all three are in.
      target.texture.generateMipmaps = panel === 2;
      renderer.setRenderTarget(target);
      // The effects turn the renderer's own clearing off.
      renderer.clear();
      renderer.render(world.scene, eye);
      renderer.shadowMap.autoUpdate = false;
    }
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.toneMapping = tone;
    renderer.setRenderTarget(null);
  };

  return {
    mesh,
    draw,
    light,
    dispose: () => {
      target.dispose();
      face.dispose();
      shellMaterial.dispose();
      mesh.traverse((item) => {
        if (item instanceof THREE.Mesh) item.geometry.dispose();
      });
    },
  };
}
