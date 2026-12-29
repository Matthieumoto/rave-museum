import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();

/**
 * Load a web-ready model from /models. Results are cached so props can be cloned cheaply.
 * @param {string} name file name without extension
 * @returns {Promise<import('three/addons/loaders/GLTFLoader.js').GLTF>}
 */
export function loadModel(name) {
  if (!cache.has(name)) {
    cache.set(name, loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).catch((error) => {
      cache.delete(name);
      throw new Error(`Could not load model "${name}": ${error.message}`);
    }));
  }
  return cache.get(name);
}

/**
 * Wrap an object so it stands on y=0, centred on x/z, scaled to a real-world size.
 * @param {THREE.Object3D} object
 * @param {{ height?: number, width?: number, depth?: number }} target size in metres (one axis)
 * @returns {THREE.Group}
 */
export function normalize(object, target) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const scale = target.height ? target.height / size.y
    : target.width ? target.width / size.x
      : target.depth / size.z;
  object.scale.multiplyScalar(scale);
  const scaled = new THREE.Box3().setFromObject(object);
  const centre = scaled.getCenter(new THREE.Vector3());
  object.position.sub(new THREE.Vector3(centre.x, scaled.min.y, centre.z));
  const wrapper = new THREE.Group();
  wrapper.add(object);
  return wrapper;
}

/**
 * Place a normalized clone of a cached static model.
 * @param {string} name
 * @param {{ height?: number, width?: number, depth?: number }} size
 * @param {[number, number, number]} position
 * @param {number} [rotationY]
 */
export async function placeProp(name, size, position, rotationY = 0) {
  const gltf = await loadModel(name);
  const prop = normalize(gltf.scene.clone(true), size);
  prop.position.set(...position);
  prop.rotation.y = rotationY;
  return prop;
}

/**
 * Place many copies of a model with one draw call per material.
 * @param {string} name
 * @param {{ height?: number, width?: number, depth?: number }} size
 * @param {Array<{ position: [number, number, number], rotationY?: number }>} places
 * @returns {Promise<THREE.InstancedMesh[]>}
 */
export async function placeMany(name, size, places) {
  const model = await placeProp(name, size, [0, 0, 0]);
  model.updateMatrixWorld(true);
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const matrices = places.map(({ position, rotationY = 0 }) => new THREE.Matrix4().compose(
    new THREE.Vector3(...position), new THREE.Quaternion().setFromAxisAngle(up, rotationY), one));
  const meshes = [];
  const matrix = new THREE.Matrix4();
  model.traverse((node) => {
    if (!node.isMesh) return;
    const copies = new THREE.InstancedMesh(node.geometry, node.material, places.length);
    matrices.forEach((place, i) => copies.setMatrixAt(i, matrix.multiplyMatrices(place, node.matrixWorld)));
    copies.receiveShadow = true;
    meshes.push(copies);
  });
  return meshes;
}
