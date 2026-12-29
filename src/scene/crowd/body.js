import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { createAccessories } from './accessories.js';
import { createAccessoryMaterial, createBodyMaterial, createShadowMaterial } from './material.js';
import { LOOK_TEXELS } from './looks.js';

// Triangles kept at each level of detail, and the distance (metres) where the level stops.
export const LEVELS = [
  { keep: 1, until: 3.5 },
  { keep: 0.28, until: 9 },
  { keep: 0.08, until: Infinity },
];
const ACCESSORY_RANGE = 14; // metres: nobody can see a pair of shades further away

/** Average brightness of each fabric in the photo (linear), so a new dye keeps the folds. */
const FABRIC = {
  dancer_manuel: [0.33, 0.085, 0.02],
  dancer_sophia: [0.78, 0.03, 0.1],
};

/** Plain float positions: the GLB stores them as normalized 16-bit integers. */
function floatPositions(geometry) {
  const { position } = geometry.attributes;
  const out = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    out[i * 3] = position.getX(i); out[i * 3 + 1] = position.getY(i); out[i * 3 + 2] = position.getZ(i);
  }
  return out;
}

/**
 * The scans ship with the normals of another pose: raised arms are lit as if they hung down.
 * Rebuild them from the T-pose, welded across texture seams.
 */
function rebuildNormals(positions, index) {
  const groups = new Map();
  const group = new Uint32Array(positions.length / 3);
  for (let i = 0; i < group.length; i += 1) {
    const key = `${positions[i * 3]},${positions[i * 3 + 1]},${positions[i * 3 + 2]}`;
    if (!groups.has(key)) groups.set(key, groups.size);
    group[i] = groups.get(key);
  }
  const sums = new Float32Array(groups.size * 3);
  const [a, b, c, ab, ac] = Array.from({ length: 5 }, () => new THREE.Vector3());
  for (let i = 0; i < index.length; i += 3) {
    a.fromArray(positions, index[i] * 3); b.fromArray(positions, index[i + 1] * 3); c.fromArray(positions, index[i + 2] * 3);
    ab.subVectors(b, a).cross(ac.subVectors(c, a)); // length = 2 × area: big faces weigh more
    for (let k = 0; k < 3; k += 1) {
      const g = group[index[i + k]] * 3;
      sums[g] += ab.x; sums[g + 1] += ab.y; sums[g + 2] += ab.z;
    }
  }
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < group.length; i += 1) a.fromArray(sums, group[i] * 3).normalize().toArray(normals, i * 3);
  return normals;
}

/** A mesh whose instances are rows of the palette texture. */
function instanced(source, index, material, capacity) {
  const geometry = new THREE.InstancedBufferGeometry();
  Object.entries(source.attributes).forEach(([name, attribute]) => geometry.setAttribute(name, attribute));
  geometry.setIndex(index);
  const slots = new THREE.InstancedBufferAttribute(new Float32Array(capacity), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aSlot', slots);
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false; // instances are culled one by one, see index.js
  mesh.matrixAutoUpdate = false;
  return { mesh, geometry, slots };
}

function setSlots({ geometry, slots }, list) {
  list.forEach((slot, i) => { slots.array[i] = slot; });
  slots.needsUpdate = true;
  geometry.instanceCount = list.length;
}

/**
 * Everything needed to draw all the clones of one scan.
 * @param {Object} options
 * @param {string} options.name
 * @param {THREE.SkinnedMesh} options.source
 * @param {ReturnType<import('./rig.js').createRig>} options.rig
 * @param {THREE.Texture} options.mask
 * @param {Array<{ extras: string[], extra: number[] }>} options.looks one per slot
 * @param {{ rim: { value: THREE.Color }, blacklight: { value: number } }} options.mood
 */
export async function createBody({ name, source, rig, mask, looks, mood }) {
  await MeshoptSimplifier.ready;
  const capacity = looks.length;
  const width = rig.count * 3 + LOOK_TEXELS;
  const data = new Float32Array(width * capacity * 4);
  const palette = new THREE.DataTexture(data, width, capacity, THREE.RGBAFormat, THREE.FloatType);
  palette.needsUpdate = true;

  const positions = floatPositions(source.geometry);
  const fullIndex = Uint32Array.from(source.geometry.index.array);
  const { uv, skinIndex, skinWeight } = source.geometry.attributes;
  const base = new THREE.BufferGeometry();
  base.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  base.setAttribute('normal', new THREE.BufferAttribute(rebuildNormals(positions, fullIndex), 3));
  base.setAttribute('uv', uv);
  base.setAttribute('skinIndex', skinIndex);
  base.setAttribute('skinWeight', skinWeight);

  const height = (bone) => rig.bindPosition[rig.at(bone)].y / rig.metresPerUnit;
  const uniforms = {
    uPalette: { value: palette },
    uMask: { value: mask },
    uFabric: { value: new THREE.Vector3(...FABRIC[name]) },
    uBody: { value: new THREE.Vector4(height('neck'), height('hip'), rig.bindPosition[rig.at('spine_03')].x / rig.metresPerUnit, rig.metresPerUnit) },
    uRim: mood.rim,
    uBlacklight: mood.blacklight,
  };

  const bones = rig.count;
  const material = createBodyMaterial({ map: source.material.map, bones, uniforms });
  const indices = LEVELS.map(({ keep }) => {
    if (keep === 1) return new THREE.BufferAttribute(fullIndex, 1);
    const target = Math.floor((fullIndex.length * keep) / 3) * 3;
    const [simplified] = MeshoptSimplifier.simplify(fullIndex, positions, 3, target, 0.05);
    return new THREE.BufferAttribute(simplified, 1);
  });
  const levels = indices.map((index) => {
    const level = instanced(base, index, material, capacity);
    level.mesh.receiveShadow = true;
    return level;
  });

  // One light mesh casts everybody's shadow, including dancers outside the view.
  const caster = instanced(base, indices[LEVELS.length - 1], new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), capacity);
  caster.mesh.castShadow = true;
  caster.mesh.customDepthMaterial = createShadowMaterial({ bones, uniforms });
  setSlots(caster, looks.map((_, slot) => slot));
  caster.mesh.onBeforeShadow = () => { caster.geometry.instanceCount = capacity; };
  caster.mesh.onBeforeRender = () => { caster.geometry.instanceCount = 0; };

  const accessoryGeometry = createAccessories(base, rig);
  const accessories = Object.entries(accessoryGeometry).flatMap(([kind, geometry]) => {
    const owners = looks.flatMap((look, slot) => (look.extras.includes(kind) ? [slot] : []));
    if (!owners.length) return [];
    const glow = kind === 'glowstick' ? 2.2 : 0;
    const shiny = kind === 'glasses' || kind === 'headphones';
    const part = instanced(geometry, geometry.index, createAccessoryMaterial({ bones, uniforms, glow, roughness: shiny ? 0.25 : 0.85 }), owners.length);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(owners.length * 3), 3).setUsage(THREE.DynamicDrawUsage);
    part.geometry.setAttribute('aTint', tint);
    const colour = (slot) => (kind === 'glasses' ? [0.012, 0.012, 0.015] : looks[slot].extra);
    return [{ ...part, owners, tint, colour }];
  });

  const meshes = [...levels, caster, ...accessories].map((part) => part.mesh);
  return {
    meshes, palette, data, width, capacity,
    triangles: indices.map((index) => index.count / 3),
    /**
     * @param {number[][]} byLevel slots to draw at each level of detail
     * @param {Map<number, number>} distances distance to the camera of every visible slot
     */
    show(byLevel, distances) {
      levels.forEach((level, i) => setSlots(level, byLevel[i]));
      accessories.forEach((part) => {
        const visible = part.owners.filter((slot) => (distances.get(slot) ?? Infinity) < ACCESSORY_RANGE);
        setSlots(part, visible);
        visible.forEach((slot, i) => part.tint.array.set(part.colour(slot), i * 3));
        part.tint.needsUpdate = true;
      });
      palette.needsUpdate = true;
    },
  };
}
