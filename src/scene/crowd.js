import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { loadModel, normalize } from './loaders.js';
import { BOOTH, DANCEFLOOR } from './layout.js';

const CROWD_SIZE = 72;
const MIN_SPACING = 0.72;
// Both Renderpeople scans share one rig; only the bone-name prefix differs.
const DANCERS = [
  { file: 'dancer_manuel', prefix: 'rp_manuel_animated_001_dancing_' },
  { file: 'dancer_sophia', prefix: 'rp_sophia_animated_003_idling_' },
];
// Sophia's own clip is an idle pose, and Manuel's starts and ends standing still:
// everybody dances the active part of Manuel's clip.
const DANCE_FPS = 30;
const DANCE_START_S = 5;
const DANCE_END_S = 38;
const HIPS = /pelvis|hips/i;

/** Denser near the booth, still packed to the back of the hall. */
function crowdPositions(count) {
  const positions = [];
  let guard = 0;
  while (positions.length < count && guard < 20000) {
    guard += 1;
    const depth = Math.random() ** 1.35;
    const x = THREE.MathUtils.lerp(DANCEFLOOR.minX, DANCEFLOOR.maxX, depth);
    const z = THREE.MathUtils.lerp(DANCEFLOOR.minZ, DANCEFLOOR.maxZ, Math.random());
    if (positions.every((p) => Math.hypot(p.x - x, p.z - z) > MIN_SPACING)) positions.push({ x, z });
  }
  return positions;
}

function restPositions(root, prefix) {
  const map = new Map();
  root.traverse((node) => { if (node.isBone) map.set(node.name.replace(prefix, ''), node.position.clone()); });
  return map;
}

/**
 * Copy the dance onto another dancer of the same rig: rotations for every bone,
 * and the hips' movement shifted to that dancer's own rest height.
 */
function retarget(clip, from, to) {
  const fromRest = restPositions(from.scene, from.prefix);
  const toRest = restPositions(to.scene, to.prefix);
  const tracks = clip.tracks.flatMap((track) => {
    const [boneName, property] = track.name.split('.');
    const bone = boneName.replace(from.prefix, '');
    const name = `${to.prefix}${bone}.${property}`;
    if (property === 'quaternion') return [new THREE.QuaternionKeyframeTrack(name, track.times, track.values)];
    if (property !== 'position' || !HIPS.test(bone) || !fromRest.has(bone) || !toRest.has(bone)) return [];
    const shift = toRest.get(bone).clone().sub(fromRest.get(bone));
    const values = track.values.map((v, i) => v + shift.getComponent(i % 3));
    return [new THREE.VectorKeyframeTrack(name, track.times, values)];
  });
  return new THREE.AnimationClip(`${clip.name}_${to.prefix}`, clip.duration, tracks);
}

/**
 * Animated dancers cloned from the Renderpeople scans.
 * @param {THREE.Scene} scene
 * @returns {Promise<{ update: (delta: number) => void }>}
 */
export async function createCrowd(scene) {
  const gltfs = await Promise.all(DANCERS.map((d) => loadModel(d.file)));
  const sources = DANCERS.map((d, i) => ({ ...d, scene: gltfs[i].scene }));
  const [lead] = gltfs;
  if (!lead.animations.length) throw new Error('Dancer model has no animation');
  const dance = THREE.AnimationUtils.subclip(lead.animations[0], 'dance',
    DANCE_START_S * DANCE_FPS, DANCE_END_S * DANCE_FPS, DANCE_FPS);
  const clips = sources.map((source, i) => (i === 0 ? dance : retarget(dance, sources[0], source)));

  const mixers = crowdPositions(CROWD_SIZE).map(({ x, z }, i) => {
    const kind = i % sources.length;
    const model = SkeletonUtils.clone(sources[kind].scene);
    const dancer = normalize(model, { height: THREE.MathUtils.randFloat(1.62, 1.86) });
    dancer.position.set(x, 0, z);
    // Models face +Z: yaw = atan2(dx, dz) turns them towards the booth.
    dancer.rotation.y = Math.atan2(BOOTH.x - x, BOOTH.z - z) + THREE.MathUtils.randFloatSpread(0.7);
    dancer.traverse((node) => { if (node.isMesh) node.frustumCulled = false; });
    scene.add(dancer);

    const mixer = new THREE.AnimationMixer(model);
    const action = mixer.clipAction(clips[kind]);
    action.play();
    action.time = Math.random() * clips[kind].duration;
    action.timeScale = THREE.MathUtils.randFloat(0.85, 1.15);
    return mixer;
  });
  return { update(delta) { mixers.forEach((m) => m.update(delta)); } };
}
