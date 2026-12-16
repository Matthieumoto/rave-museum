import * as THREE from 'three';
import { placeProp, loadModel, normalize } from './loaders.js';
import { BOOTH, TRUSS_HEIGHT, HALL } from './layout.js';

const textureLoader = new THREE.TextureLoader();
const FACE_HALL = Math.PI / 2; // models face +Z; the hall opens towards +X
const BOOTH_TOP = 1.02;

/** Plywood material from the Poly Haven PBR maps. */
function plywoodMaterial(repeat) {
  const load = (map, colour) => {
    const texture = textureLoader.load(`${import.meta.env.BASE_URL}textures/plywood/${map}.jpg`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat, repeat / 3);
    if (colour) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return new THREE.MeshStandardMaterial({
    map: load('diff', true), normalMap: load('nor_gl'), roughnessMap: load('rough'), color: 0x8a7a68,
  });
}

async function createBooth() {
  const booth = new THREE.Group();
  // One row of crates, flush under the table: nothing stands in front of the decks.
  const crateSpots = [[-0.25, -1.05], [-0.25, 0], [-0.25, 1.05]];
  const crates = await Promise.all(crateSpots.map(([x, z], i) =>
    placeProp('ph_wooden_crate_02', { height: 0.96 }, [x, 0, z], FACE_HALL + (i % 2 ? 0.08 : -0.05))));
  booth.add(...crates);

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.04, 3.2), plywoodMaterial(2));
  top.position.set(-0.2, BOOTH_TOP - 0.02, 0);
  booth.add(top);

  const [deckA, deckB, mixer] = await Promise.all([
    placeProp('technics', { width: 0.453 }, [-0.2, BOOTH_TOP, -0.62], FACE_HALL + Math.PI),
    placeProp('technics', { width: 0.453 }, [-0.2, BOOTH_TOP, 0.62], FACE_HALL + Math.PI),
    placeProp('mixer', { depth: 0.36 }, [-0.2, BOOTH_TOP, 0], FACE_HALL + Math.PI),
  ]);
  booth.add(deckA, deckB, mixer);

  const bottles = await placeProp('bottles', { width: 0.7 }, [0.25, BOOTH_TOP, 1.25], 0.4);
  booth.add(bottles);
  booth.position.set(BOOTH.x, 0, BOOTH.z);
  return booth;
}

/** Footprint of a prop once rotated, so cabinets are stacked edge to edge, never inside each other. */
function footprint(object) {
  object.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
}

async function createSpeakerStack(z) {
  const stack = new THREE.Group();
  const SUB_HEIGHT = 0.7;
  const TOP_HEIGHT = 0.9;
  const GAP = 0.02;
  const probe = await placeProp('subwoofer', { height: SUB_HEIGHT }, [0, 0, 0], FACE_HALL);
  const subSize = footprint(probe);
  const cells = [];
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) cells.push([row, col]);
  }
  const subs = await Promise.all(cells.map(([row, col]) => placeProp('subwoofer', { height: SUB_HEIGHT },
    [0, row * (subSize.y + GAP), (col - 0.5) * (subSize.z + GAP)], FACE_HALL)));
  const top = await placeProp('pa_speaker', { height: TOP_HEIGHT }, [0, 0, 0], FACE_HALL);
  const topSize = footprint(top);
  const topY = 2 * (subSize.y + GAP);
  const tops = [-0.5, 0.5].map((col) => {
    const cabinet = col < 0 ? top : top.clone(true);
    cabinet.position.set(0, topY, col * (topSize.z + GAP));
    return cabinet;
  });
  stack.add(...subs, ...tops);
  stack.position.set(BOOTH.x - 0.4, 0, z);
  return stack;
}

async function createTruss() {
  const truss = new THREE.Group();
  const segmentLength = 2.5;
  const span = HALL.maxZ - HALL.minZ - 0.6;
  const count = Math.floor(span / segmentLength);
  const gltf = await loadModel('truss');
  for (let i = 0; i < count; i += 1) {
    const segment = normalize(gltf.scene.clone(true), { width: segmentLength });
    segment.rotation.y = Math.PI / 2;
    const start = (HALL.minZ + HALL.maxZ) / 2 - (count * segmentLength) / 2;
    segment.position.set(0, 0, start + segmentLength * (i + 0.5));
    truss.add(segment);
  }
  truss.position.set(BOOTH.x + 2.2, TRUSS_HEIGHT, 0);
  return truss;
}

/**
 * Moving-head fixtures hung under the truss. Returned so the light rig can aim them.
 * @returns {Promise<{ group: THREE.Group, heads: THREE.Object3D[] }>}
 */
async function createMovingHeads() {
  const group = new THREE.Group();
  const zs = [-9.6, -7.4, -4.6, -2.4];
  const heads = await Promise.all(zs.map((z) =>
    placeProp('moving_head', { height: 0.48 }, [BOOTH.x + 2.2, TRUSS_HEIGHT - 0.05, z], 0)));
  heads.forEach((head) => { head.rotation.x = Math.PI; });
  group.add(...heads);
  return { group, heads };
}

async function createClutter() {
  const props = await Promise.all([
    placeProp('ph_flood_lights', { height: 1.6 }, [-6.5, 0, -11], 0.5),
    placeProp('ph_flood_lights', { height: 1.6 }, [-6.5, 0, -1.0], Math.PI - 0.5),
    placeProp('work_light', { height: 1.7 }, [9, 0, -0.9], Math.PI + 0.4),
    placeProp('ph_barrel_03', { height: 0.88 }, [11.5, 0, -10.8], 0.3),
    placeProp('ph_barrel_02', { height: 0.88 }, [12.2, 0, -10.6], 1.2),
    placeProp('ph_metal_jerrycan', { height: 0.47 }, [-10.8, 0, -10.9], 0.9),
    placeProp('ph_cardboard_box_01', { height: 0.4 }, [-10.6, 0, -1.4], 0.2),
    placeProp('ph_trashbag', { height: 0.55 }, [15.4, 0, -11], 0),
    placeProp('ph_metal_trash_can', { height: 0.9 }, [15.6, 0, -1.2], 0.6),
  ]);
  const group = new THREE.Group();
  group.add(...props);
  return group;
}

/**
 * Build the DJ end of the hall.
 * @returns {Promise<{ group: THREE.Group, movingHeads: THREE.Object3D[] }>}
 */
export async function createStage() {
  const group = new THREE.Group();
  const [booth, left, right, truss, heads, clutter] = await Promise.all([
    createBooth(), createSpeakerStack(BOOTH.z - 3.3), createSpeakerStack(BOOTH.z + 3.3),
    createTruss(), createMovingHeads(), createClutter(),
  ]);
  group.add(booth, left, right, truss, heads.group, clutter);
  return { group, movingHeads: heads.heads };
}
