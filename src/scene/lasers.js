import * as THREE from 'three';
import { WALLS } from './layout.js';
import { smokeGLSL } from './smoke.js';

const SEGMENTS = 10;
const RADIUS = 0.007; // metres
const DOT = 0.06;

/** Distance from a point inside the hall to the wall it is aimed at. */
export function distanceToWall(origin, direction) {
  const exits = [['x', 'minX', 'maxX'], ['y', 'minY', 'maxY'], ['z', 'minZ', 'maxZ']].map(([axis, min, max]) => {
    const d = direction[axis];
    if (Math.abs(d) < 1e-6) return Infinity;
    return ((d > 0 ? WALLS[max] : WALLS[min]) - origin[axis]) / d;
  });
  return Math.max(0, Math.min(...exits));
}

/** Every beam is a ribbon facing the camera, never thinner than a pixel: no shimmering far away. */
function beamMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 aFrom; attribute vec3 aTo; attribute vec3 aColour;
      uniform float uPixel;
      varying vec3 vWorld; varying vec3 vColour; varying float vAcross; varying float vAlong;
      void main() {
        vWorld = mix(aFrom, aTo, position.x);
        vec4 view = viewMatrix * vec4(vWorld, 1.0);
        vec3 along = normalize((viewMatrix * vec4(aTo - aFrom, 0.0)).xyz);
        vec3 side = normalize(cross(along, normalize(view.xyz)) + vec3(1e-5));
        float radius = max(${RADIUS}, uPixel * -view.z);
        view.xyz += side * position.y * radius * 2.0;
        vAcross = position.y * 2.0;
        vAlong = distance(vWorld, aFrom);
        vColour = aColour * ${RADIUS} / radius;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      varying vec3 vWorld; varying vec3 vColour; varying float vAcross; varying float vAlong;
      ${smokeGLSL}
      void main() {
        float core = exp(-vAcross * vAcross * 3.0) - 0.05;
        float smoke = 0.18 + 1.3 * smokeAt(vWorld * 1.6, uTime * 2.0);
        gl_FragColor = vec4(vColour * core * smoke * (1.0 / (1.0 + vAlong * 0.05)), 1.0);
      }`,
  });
}

/** "Liquid sky": one laser opened into a sheet, so the smoke drifts over the crowd like water. */
function createSheet(uniforms, reach) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uColour: { value: new THREE.Color(0, 0, 0) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vWorld; varying vec2 vLocal;
      void main() {
        vLocal = position.xz;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform vec3 uColour;
      varying vec3 vWorld; varying vec2 vLocal;
      ${smokeGLSL}
      void main() {
        if (vWorld.z < ${WALLS.minZ.toFixed(2)} || vWorld.z > ${WALLS.maxZ.toFixed(2)} || vWorld.x > ${WALLS.maxX.toFixed(2)}) discard;
        float away = length(vLocal);
        float wisps = pow(smokeAt(vWorld * vec3(1.5, 1.0, 1.5), uTime * 5.0), 1.6);
        float rays = 0.75 + 0.25 * sin(atan(vLocal.y, vLocal.x) * 90.0);
        float facing = abs(normalize(cameraPosition - vWorld).y); // a sheet seen edge-on is brighter
        gl_FragColor = vec4(uColour * wisps * rays / (0.25 + facing) / (1.0 + away * 0.12), 1.0);
      }`,
  });
  const half = 0.62; // radians either side
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(reach, 48, -half, half * 2).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * All the lasers of the show: two draw calls for the beams and their dots, one for the sheet.
 * @param {{ capacity: number, noise: THREE.Data3DTexture, sheetOrigin: THREE.Vector3 }} options
 */
export function createLasers({ capacity, noise, sheetOrigin }) {
  const uniforms = { uSmoke: { value: noise }, uTime: { value: 0 }, uPixel: { value: 0.001 } };
  const geometry = new THREE.InstancedBufferGeometry();
  const strip = new THREE.PlaneGeometry(1, 1, SEGMENTS, 1).translate(0.5, 0, 0);
  geometry.setAttribute('position', strip.attributes.position);
  geometry.setIndex(strip.index);
  const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const from = attribute();
  const to = attribute();
  const colours = attribute();
  geometry.setAttribute('aFrom', from);
  geometry.setAttribute('aTo', to);
  geometry.setAttribute('aColour', colours);
  geometry.instanceCount = 0;
  const beams = new THREE.Mesh(geometry, beamMaterial(uniforms));
  beams.frustumCulled = false;

  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(DOT, 8, 6),
    new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), capacity);
  dots.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dots.frustumCulled = false;
  dots.count = 0;

  const sheet = createSheet(uniforms, WALLS.maxX - sheetOrigin.x + 6);
  sheet.position.copy(sheetOrigin);
  const end = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const dim = new THREE.Color();
  let count = 0;

  return {
    objects: [beams, dots, sheet],
    sheet,
    begin() { count = 0; },
    /** @param {THREE.Vector3} origin @param {THREE.Vector3} direction unit vector @param {THREE.Color} colour */
    add(origin, direction, colour) {
      if (count >= capacity) return;
      end.copy(origin).addScaledVector(direction, distanceToWall(origin, direction));
      from.setXYZ(count, origin.x, origin.y, origin.z);
      to.setXYZ(count, end.x, end.y, end.z);
      colours.setXYZ(count, colour.r, colour.g, colour.b);
      dots.setMatrixAt(count, matrix.makeTranslation(end.x, end.y, end.z));
      dots.setColorAt(count, dim.copy(colour).multiplyScalar(0.35));
      count += 1;
    },
    /** @param {number} time seconds @param {number} pixel size of a pixel at one metre */
    end(time, pixel) {
      uniforms.uTime.value = time;
      uniforms.uPixel.value = pixel;
      geometry.instanceCount = count;
      dots.count = count;
      [from, to, colours, dots.instanceMatrix, dots.instanceColor].forEach((a) => { a.needsUpdate = true; });
      const { r, g, b } = sheet.material.uniforms.uColour.value;
      sheet.visible = r + g + b > 0.001;
    },
  };
}
