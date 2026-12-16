import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALL } from './layout.js';

// A night-time industrial skyline seen through the windows. It cannot be reached:
// it only stops the hall from ending in a black void.
const CENTRE = new THREE.Vector2((HALL.minX + HALL.maxX) / 2, HALL.centreZ);
const RING_INNER = 26;
const RING_OUTER = 95;
const BUILDINGS = 140;
const FLOOR_HEIGHT = 3.2;
const BAY_WIDTH = 2.6;
const SKY_RADIUS = 160;

/** Window grid: mostly dark offices, a few lit flats, sodium-orange and cold-blue. */
function windowsTexture() {
  const cols = 16;
  const rows = 32;
  const cell = 16;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = rows * cell;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#07080b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const r = Math.random();
      if (r < 0.78) ctx.fillStyle = '#0d0f14';
      else if (r < 0.93) ctx.fillStyle = '#c98a3e';
      else if (r < 0.98) ctx.fillStyle = '#8fa6c9';
      else ctx.fillStyle = '#e0d0a0';
      ctx.fillRect(x * cell + 4, y * cell + 4, cell - 8, cell - 6);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  return texture;
}

/** Box whose UVs are scaled so windows keep a real-world size on every face. */
function buildingGeometry(width, height, depth) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const uv = geometry.attributes.uv;
  const normal = geometry.attributes.normal;
  const offset = Math.random();
  for (let i = 0; i < uv.count; i += 1) {
    const side = Math.abs(normal.getX(i)) > 0.5 ? depth : width;
    const isRoof = Math.abs(normal.getY(i)) > 0.5;
    uv.setXY(i, isRoof ? 0 : offset + uv.getX(i) * side / BAY_WIDTH / 16,
      isRoof ? 0 : uv.getY(i) * height / FLOOR_HEIGHT / 32);
  }
  geometry.translate(0, height / 2, 0);
  return geometry;
}

function createBuildings() {
  const geometries = [];
  for (let i = 0; i < BUILDINGS; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = THREE.MathUtils.lerp(RING_INNER, RING_OUTER, Math.random() ** 0.8);
    // Low sheds and warehouses close by, tower blocks further out.
    const tall = distance > 55 && Math.random() < 0.35;
    const height = tall ? THREE.MathUtils.randFloat(25, 60) : THREE.MathUtils.randFloat(5, 16);
    const width = THREE.MathUtils.randFloat(8, tall ? 16 : 26);
    const depth = THREE.MathUtils.randFloat(8, 18);
    const geometry = buildingGeometry(width, height, depth);
    geometry.rotateY(-angle + Math.PI / 2 + THREE.MathUtils.randFloatSpread(0.3));
    geometry.translate(CENTRE.x + Math.cos(angle) * distance, -0.2, CENTRE.y + Math.sin(angle) * distance);
    geometries.push(geometry);
  }
  const material = new THREE.MeshBasicMaterial({ map: windowsTexture(), color: 0x9a9aa6, fog: false });
  return new THREE.Mesh(mergeGeometries(geometries), material);
}

/** Chimneys with red aircraft lights, the classic industrial silhouette. */
function createChimneys() {
  const group = new THREE.Group();
  const stack = new THREE.MeshBasicMaterial({ color: 0x0a0b0e, fog: false });
  const beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.2, 0.1), fog: false });
  [[70, 0.6], [85, 2.3], [62, 4.1]].forEach(([distance, angle]) => {
    const height = THREE.MathUtils.randFloat(45, 70);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.4, height, 12), stack);
    chimney.position.set(CENTRE.x + Math.cos(angle) * distance, height / 2, CENTRE.y + Math.sin(angle) * distance);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), beacon);
    light.position.y = height / 2 + 0.6;
    chimney.add(light);
    group.add(chimney);
  });
  return group;
}

/** Sodium street lamps glowing along the ground outside. */
function createStreetGlow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,170,80,1)');
  gradient.addColorStop(0.25, 'rgba(255,140,50,0.35)');
  gradient.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const material = new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(canvas), fog: false, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const group = new THREE.Group();
  for (let i = 0; i < 60; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const distance = THREE.MathUtils.randFloat(18, 70);
    const sprite = new THREE.Sprite(material);
    sprite.scale.setScalar(THREE.MathUtils.randFloat(3, 6));
    sprite.position.set(CENTRE.x + Math.cos(angle) * distance, 5, CENTRE.y + Math.sin(angle) * distance);
    group.add(sprite);
  }
  return group;
}

/** Night sky with orange light pollution low on the horizon. */
function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      varying float vHeight;
      void main() { vHeight = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      varying float vHeight;
      void main() {
        vec3 horizon = vec3(0.16, 0.08, 0.05);
        vec3 zenith = vec3(0.005, 0.008, 0.02);
        gl_FragColor = vec4(mix(horizon, zenith, smoothstep(-0.02, 0.35, vHeight)), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 32, 16), material);
  sky.position.set(CENTRE.x, 0, CENTRE.y);
  return sky;
}

function createGround() {
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(SKY_RADIUS, 32),
    new THREE.MeshBasicMaterial({ color: 0x050506, fog: false }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(CENTRE.x, -0.25, CENTRE.y);
  return ground;
}

/** @returns {THREE.Group} */
export function createCity() {
  const city = new THREE.Group();
  city.add(createSky(), createGround(), createBuildings(), createChimneys(), createStreetGlow());
  return city;
}
