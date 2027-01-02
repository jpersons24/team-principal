import * as THREE from "three";
import type { Sky } from "../campus/backdrop";
import type { Triple } from "../three/kit";

/** The light and colors of a sky, which changes from race to race. */
export interface Light {
  high: string;
  middle: string;
  low: string;
  /** Around the sun or moon. */
  glow: string;
  /** Where the sun or moon stands. */
  sun: Triple;
  sunColor: string;
  sunPower: number;
  /** Light from everywhere: from above and from the ground. */
  above: string;
  below: string;
  fill: number;
  mist: string;
  grass: string;
  hills: string;
  rock: string;
  stars: number;
  clouds: number;
  /** How bright windows and lamps look against the daylight. */
  lamps: number;
}

export const LIGHTS: Record<Sky, Light> = {
  dusk: {
    high: "#0d1a3d",
    middle: "#4b3a6b",
    low: "#f0794a",
    glow: "#ff8a4a",
    sun: [-70, 15, -38],
    sunColor: "#ff9a5e",
    sunPower: 2.5,
    above: "#a9b4d8",
    below: "#4a3c3c",
    fill: 1.3,
    mist: "#84566a",
    grass: "#456a3c",
    hills: "#35443c",
    rock: "#5b5064",
    stars: 0.35,
    clouds: 0.8,
    lamps: 1,
  },
  night: {
    high: "#030714",
    middle: "#0a1a3a",
    low: "#2b5687",
    glow: "#7fb2ff",
    sun: [-46, 44, -40],
    sunColor: "#a9c8ff",
    sunPower: 1.7,
    above: "#5a7fc4",
    below: "#141c2c",
    fill: 0.8,
    mist: "#1a3356",
    grass: "#2c4238",
    hills: "#22343c",
    rock: "#33445c",
    stars: 1,
    clouds: 0.35,
    lamps: 1.35,
  },
  dawn: {
    high: "#2d6296",
    middle: "#8fb0cb",
    low: "#ffc59a",
    glow: "#ffd9a8",
    sun: [-58, 26, 30],
    sunColor: "#ffdcb4",
    sunPower: 5.6,
    above: "#bcd6f2",
    below: "#5a5a50",
    fill: 1.5,
    mist: "#e0c0aa",
    grass: "#5f8a3e",
    hills: "#557052",
    rock: "#7f8796",
    stars: 0,
    clouds: 1,
    lamps: 0.6,
  },
  snow: {
    high: "#55718a",
    middle: "#8ea6b8",
    low: "#cfdbe4",
    glow: "#eef4f8",
    sun: [-50, 40, 24],
    sunColor: "#eaf2ff",
    sunPower: 1.9,
    above: "#cfe0f0",
    below: "#8795a2",
    fill: 1.6,
    mist: "#b4c4d0",
    grass: "#e6edf4",
    hills: "#dbe5ee",
    rock: "#8b9aaa",
    stars: 0,
    clouds: 1,
    lamps: 1,
  },
};

/** The sky as a great ball around everything. */
export function buildSky(light: Light): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      high: { value: new THREE.Color(light.high) },
      middle: { value: new THREE.Color(light.middle) },
      low: { value: new THREE.Color(light.low) },
      glow: { value: new THREE.Color(light.glow) },
      mist: { value: new THREE.Color(light.mist) },
      sun: { value: new THREE.Vector3(...light.sun).normalize() },
      stars: { value: light.stars },
      clouds: { value: light.clouds },
      time: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 high, middle, low, glow, mist, sun;
      uniform float stars, clouds, time;
      varying vec3 dir;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
                   mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      float cloud(vec2 p) {
        float sum = 0., size = .5;
        for (int i = 0; i < 5; i++) { sum += size * noise(p); p = p * 2.03 + 7.; size *= .5; }
        return sum;
      }
      void main() {
        vec3 d = normalize(dir);
        float rise = max(d.y, 0.);
        vec3 color = mix(low, middle, smoothstep(0., .2, rise));
        color = mix(color, high, smoothstep(.12, .5, rise));
        float near = max(dot(d, sun), 0.);
        color += glow * (pow(near, 5.) * .35 + pow(near, 40.) * .6);
        color += glow * smoothstep(.9988, .9994, near) * 3.;
        vec2 p = vec2(d.x * 2.2 + d.z * .6, d.z * 2.2) / (rise + .16);
        float c = smoothstep(.46, .78, cloud(p * vec2(.8, 1.9) + time * .01));
        c *= smoothstep(.02, .12, rise) * clouds;
        vec3 lit = mix(middle * 1.15, low * 1.1 + glow * .25, pow(near, 2.) * .7 + .2);
        color = mix(color, lit, c * .6);
        vec2 cell = vec2(atan(d.z, d.x) * 90., d.y * 110.);
        vec2 inside = fract(cell) - .5;
        float star = step(.965, hash(floor(cell))) * smoothstep(.2, .02, length(inside));
        color += star * stars * (.4 + hash(floor(cell) + 3.) * 1.4) * (1. - c) * smoothstep(.03, .2, rise);
        color = mix(color, mist, smoothstep(.045, 0., rise) * .75);
        gl_FragColor = vec4(color, 1.);
      }
    `,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(380, 48, 32), material);
  ball.frustumCulled = false;
  ball.name = "sky";
  return ball;
}

/** Snow that falls around the campus. */
export function buildSnow(random: () => number): THREE.Points {
  const count = 2600;
  const spots = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    spots[i * 3] = (random() - 0.5) * 60;
    spots[i * 3 + 1] = random() * 24;
    spots[i * 3 + 2] = (random() - 0.5) * 60;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(spots, 3));
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, dot: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float time, dot;
      varying float fade;
      void main() {
        vec3 p = position;
        float own = fract(p.x * 7.13 + p.z * 3.7);
        p.y = mod(p.y - time * (1.1 + own * .9), 24.);
        p.x += sin(time * .7 + own * 40.) * .5;
        p.z += cos(time * .5 + own * 60.) * .5;
        vec4 seen = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * seen;
        gl_PointSize = dot * (46. + own * 50.) / -seen.z;
        fade = .55 + own * .4;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float fade;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vec3(.95, .98, 1.), smoothstep(.5, .15, d) * fade);
      }
    `,
  });
  const snow = new THREE.Points(geometry, material);
  snow.frustumCulled = false;
  return snow;
}
