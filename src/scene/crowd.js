import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadModel, normalize } from './loaders.js';
import { BOOTH, DANCEFLOOR } from './layout.js';

const CROWD_SIZE = 38;
const DANCER_FILES = ['dancer_manuel', 'dancer_sophia'];

/** Denser near the booth, thinner towards the back of the hall. */
function crowdPositions(count) {
  const positions = [];
  let guard = 0;
  while (positions.length < count && guard < 5000) {
    guard += 1;
    const depth = Math.random() ** 1.6;
    const x = THREE.MathUtils.lerp(DANCEFLOOR.minX, DANCEFLOOR.maxX, depth);
    const z = THREE.MathUtils.lerp(DANCEFLOOR.minZ, DANCEFLOOR.maxZ, Math.random());
    if (positions.every((p) => Math.hypot(p.x - x, p.z - z) > 0.85)) positions.push({ x, z });
  }
  return positions;
}

/**
 * Animated dancers cloned from the Renderpeople scans.
 * @param {THREE.Scene} scene
 * @returns {Promise<{ update: (delta: number) => void }>}
 */
export async function createCrowd(scene) {
  const sources = await Promise.all(DANCER_FILES.map(loadModel));
  const mixers = [];
  crowdPositions(CROWD_SIZE).forEach(({ x, z }, i) => {
    const source = sources[i % sources.length];
    const model = SkeletonUtils.clone(source.scene);
    const dancer = normalize(model, { height: THREE.MathUtils.randFloat(1.62, 1.86) });
    dancer.position.set(x, 0, z);
    // Models face +Z: yaw = atan2(dx, dz) turns them towards the booth.
    dancer.rotation.y = Math.atan2(BOOTH.x - x, BOOTH.z - z) + THREE.MathUtils.randFloatSpread(0.6);
    dancer.traverse((node) => { if (node.isMesh) node.frustumCulled = false; });
    scene.add(dancer);

    if (source.animations.length) {
      const mixer = new THREE.AnimationMixer(model);
      const action = mixer.clipAction(source.animations[0]);
      action.play();
      action.time = Math.random() * source.animations[0].duration;
      action.timeScale = THREE.MathUtils.randFloat(0.9, 1.15);
      mixers.push(mixer);
    }
  });
  return { update(delta) { mixers.forEach((m) => m.update(delta)); } };
}
