import * as THREE from 'three';
import { loadModel } from './loaders.js';
import { WAREHOUSE_FLOOR_OFFSET } from './layout.js';

// The model has daylight baked into its textures: darken it to a night-time hall.
const NIGHT_DIM = 0.16;
const WINDOW_NIGHT = new THREE.Color(0x0b1424);

/** @returns {Promise<THREE.Object3D>} */
export async function createWarehouse() {
  const gltf = await loadModel('warehouse');
  const root = gltf.scene;
  root.position.y = WAREHOUSE_FLOOR_OFFSET;
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = node.material.clone();
    const material = node.material;
    if (/fenetre|window/i.test(material.name)) {
      material.color.copy(WINDOW_NIGHT);
      material.emissive = new THREE.Color(0x0a1830);
      material.emissiveIntensity = 0.6;
      if (material.map) material.emissiveMap = material.map;
    } else {
      material.color.multiplyScalar(NIGHT_DIM * 6);
      material.envMapIntensity = 0.25;
    }
    material.roughness = Math.max(material.roughness ?? 1, 0.55);
  });
  return root;
}
