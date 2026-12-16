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
