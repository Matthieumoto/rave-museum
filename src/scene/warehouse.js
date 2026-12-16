import * as THREE from 'three';
import { loadModel } from './loaders.js';
import { WAREHOUSE_FLOOR_OFFSET } from './layout.js';

// The model has daylight baked into its textures: darken it to a night-time hall.
const NIGHT_DIM = 0.16;
// Only the glass panes ("fenetre.00x"); brick walls named "briques-sur-fenetre" stay solid.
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
    if (/^fenetre/i.test(material.name)) {
      // Dirty glass: the night city shows through, the frames stay dark.
      material.color.copy(WINDOW_NIGHT);
      material.transparent = true;
      material.opacity = 0.45;
      material.depthWrite = false;
    } else {
      material.color.multiplyScalar(NIGHT_DIM * 6);
      material.envMapIntensity = 0.25;
    }
    material.roughness = Math.max(material.roughness ?? 1, 0.55);
  });
  return root;
}
