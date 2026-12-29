import * as THREE from 'three';
import { createRandom } from './random.js';

const SIZE = 32;

/** Seamless 3D noise, used as the density of the smoke by the haze, the lasers and the puddles. */
export function createSmokeNoise() {
  const random = createRandom(303);
  const octave = (cells) => {
    const lattice = Float32Array.from({ length: cells ** 3 }, () => random.next());
    const at = (x, y, z) => lattice[(x % cells) + cells * ((y % cells) + cells * (z % cells))];
    const ease = (t) => t * t * (3 - 2 * t);
    const lerp = (a, b, t) => a + (b - a) * t;
    return (x, y, z) => {
      const [px, py, pz] = [x, y, z].map((v) => (v / SIZE) * cells);
      const [ix, iy, iz] = [px, py, pz].map(Math.floor);
      const [fx, fy, fz] = [ease(px - ix), ease(py - iy), ease(pz - iz)];
      const plane = (k) => lerp(lerp(at(ix, iy, k), at(ix + 1, iy, k), fx), lerp(at(ix, iy + 1, k), at(ix + 1, iy + 1, k), fx), fy);
      return lerp(plane(iz), plane(iz + 1), fz);
    };
  };
  const [large, medium, small] = [4, 8, 16].map(octave);
  const data = new Uint8Array(SIZE ** 3);
  for (let i = 0; i < data.length; i += 1) {
    const [x, y, z] = [i % SIZE, Math.floor(i / SIZE) % SIZE, Math.floor(i / SIZE / SIZE)];
    data[i] = 255 * (0.55 * large(x, y, z) + 0.3 * medium(x, y, z) + 0.15 * small(x, y, z));
  }
  const texture = new THREE.Data3DTexture(data, SIZE, SIZE, SIZE);
  texture.format = THREE.RedFormat;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

/** GLSL: density of the smoke at a point in metres, around 0.5, drifting slowly along the hall. */
export const smokeGLSL = /* glsl */`
  uniform mediump sampler3D uSmoke;
  float smokeAt(vec3 p, float time) {
    float slow = texture(uSmoke, p * vec3(0.085, 0.13, 0.085) + vec3(time * 0.006, -time * 0.004, time * 0.003)).r;
    float fine = texture(uSmoke, p * vec3(0.27, 0.36, 0.27) + vec3(-time * 0.013, -time * 0.009, time * 0.011)).r;
    return smoothstep(0.22, 0.78, slow * 0.62 + fine * 0.38);
  }
`;
