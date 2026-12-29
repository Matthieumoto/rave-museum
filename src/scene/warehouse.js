import * as THREE from 'three';
import { loadModel } from './loaders.js';
import { WAREHOUSE_FLOOR_OFFSET } from './layout.js';

// Only the glass panes ("fenetre.00x"); brick walls named "briques-sur-fenetre" stay solid.
const WINDOW_NIGHT = new THREE.Color(0x0b1424);
const FLOOR = 'material';
const CASTS_SHADOW = /^(colonne|poutre|briques)/;

/** @returns {Promise<THREE.Object3D>} */
export async function createWarehouse() {
  const gltf = await loadModel('warehouse');
  const root = gltf.scene;
  root.position.y = WAREHOUSE_FLOOR_OFFSET;
  root.traverse((node) => {
    if (!node.isMesh) return;
    node.material = node.material.clone();
    const material = node.material;
    material.roughness = Math.max(material.roughness ?? 1, 0.55);
    if (/^fenetre/i.test(material.name)) {
      // Dirty glass: the night city shows through, the frames stay dark.
      material.color.copy(WINDOW_NIGHT);
      material.transparent = true;
      material.opacity = 0.45;
      material.depthWrite = false;
      return;
    }
    node.receiveShadow = true;
    node.castShadow = CASTS_SHADOW.test(material.name);
    if (material.map) material.map.anisotropy = 8;
    // The scans come without relief: read it from the photo itself.
    if (material.map && !material.normalMap) {
      material.bumpMap = material.map;
      material.bumpScale = material.name === FLOOR ? 1.2 : 2.5;
    }
  });
  return root;
}
