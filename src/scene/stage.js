import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { placeMany, placeProp, loadModel } from './loaders.js';
import { BOOTH, TRUSS, WALLS } from './layout.js';
import { BPM } from './audio.js';

const textureLoader = new THREE.TextureLoader();
const FACE_HALL = Math.PI / 2; // models face +Z; the hall opens towards +X
const DECK_X = -0.36; // decks sit on the DJ's side of the table, relative to the booth
const DECK_Z = 0.6;
const DECK_WIDTH = 0.453;
const VINYL_RPM = 33.3 * (BPM / 120); // pitched up a little, like every record that night

/** Plywood material from the Poly Haven PBR maps. */
function plywoodMaterial(repeatX, repeatY, colour) {
  const load = (map, isColour) => {
    const texture = textureLoader.load(`${import.meta.env.BASE_URL}textures/plywood/${map}.webp`);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeatX, repeatY);
    if (isColour) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return new THREE.MeshStandardMaterial({
    map: load('diff', true), normalMap: load('nor_gl'), roughnessMap: load('rough'), color: colour,
  });
}

/** @param {boolean} casts small props only receive: the backlight never shows their shadow */
function solid(casts, ...objects) {
  objects.forEach((object) => object.traverse((node) => { node.castShadow = casts && node.isMesh; node.receiveShadow = node.isMesh; }));
}

/** A plain box that is only there to cast the shadow of something much more detailed. */
function shadowBox({ minX, maxX, minZ, maxZ }, height) {
  const box = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, height, maxZ - minZ),
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  box.position.set((minX + maxX) / 2, height / 2, (minZ + maxZ) / 2);
  box.castShadow = true;
  return box;
}

/** A record on the platter: black grooves, coloured label with an off-centre mark so it visibly spins. */
function createVinyl(colour) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const disc = (r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(size / 2, size / 2, r, 0, 7); ctx.fill(); };
  disc(size / 2, '#0b0b0c');
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  for (let r = 50; r < 124; r += 3) { ctx.beginPath(); ctx.arc(size / 2, size / 2, r, 0, 7); ctx.stroke(); }
  disc(43, colour);
  ctx.fillStyle = '#101010';
  ctx.fillRect(size / 2 - 26, size / 2 - 24, 52, 7);
  ctx.fillRect(size / 2 - 18, size / 2 - 13, 36, 4);
  disc(4, '#101010');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const vinyl = new THREE.Mesh(new THREE.CircleGeometry(0.15, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map, roughness: 0.32 }));
  vinyl.receiveShadow = true;
  return vinyl;
}

async function createBooth() {
  const booth = new THREE.Group();
  const crate = await placeProp('ph_wooden_crate_02', { height: BOOTH.top - 0.04 }, [0, 0, 0]);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.04, 3.1), plywoodMaterial(0.8, 2, 0x8a7a68));
  top.position.set(-0.04, BOOTH.top - 0.02, 0);
  const [deckA, deckB, mixer, bottles] = await Promise.all([
    placeProp('technics', { width: DECK_WIDTH }, [DECK_X, BOOTH.top, -DECK_Z], FACE_HALL + Math.PI),
    placeProp('technics', { width: DECK_WIDTH }, [DECK_X, BOOTH.top, DECK_Z], FACE_HALL + Math.PI),
    placeProp('mixer', { depth: 0.36 }, [DECK_X, BOOTH.top, 0], FACE_HALL + Math.PI),
    placeProp('bottles', { width: 0.36 }, [-0.1, BOOTH.top, 1.25], 0.4),
  ]);
  solid(true, crate, top);
  solid(false, deckA, deckB, mixer, bottles);
  booth.add(crate, top, deckA, deckB, mixer, bottles);

  const vinyls = [[deckA, '#ffd400'], [deckB, '#ff3d8b']].map(([deck, colour]) => {
    const vinyl = createVinyl(colour);
    // The platter is left of the tone arm, seen from the DJ's side.
    vinyl.position.set(-0.049, 0.097, 0);
    deck.add(vinyl);
    return vinyl;
  });
  booth.position.set(BOOTH.x, 0, BOOTH.z);
  return { group: booth, vinyls, table: { minX: BOOTH.x - 0.66, maxX: BOOTH.x + 0.58, minZ: BOOTH.z - 1.55, maxZ: BOOTH.z + 1.55 } };
}

/**
 * A horn-loaded cabinet as stacked by the free-party sound systems: a plywood box whose front
 * flares into a narrow throat. Faces +Z, stands on y = 0.
 */
function hornCabinet(width, height, depth, throatWidth, throatHeight) {
  const wall = 0.03;
  const [w, h, d] = [width / 2, height / 2, depth / 2];
  const back = d - depth * 0.72;
  const quad = (a, b, c, e) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...e], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    return g;
  };
  const board = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  const shell = mergeGeometries([
    board(width, wall, depth, 0, h - wall / 2, 0), board(width, wall, depth, 0, -h + wall / 2, 0),
    board(wall, height, depth, w - wall / 2, 0, 0), board(wall, height, depth, -w + wall / 2, 0, 0),
    board(width, height, wall, 0, 0, -d + wall / 2),
  ]).translate(0, h, 0);
  const [iw, ih, tw, th] = [w - wall, h - wall, throatWidth / 2, throatHeight / 2];
  const front = d - 0.012;
  const flare = mergeGeometries([
    quad([-iw, -ih, front], [iw, -ih, front], [tw, -th, back], [-tw, -th, back]),
    quad([iw, ih, front], [-iw, ih, front], [-tw, th, back], [tw, th, back]),
    quad([-iw, ih, front], [-iw, -ih, front], [-tw, -th, back], [-tw, th, back]),
    quad([iw, -ih, front], [iw, ih, front], [tw, th, back], [tw, -th, back]),
  ]).translate(0, h, 0);
  const throat = quad([-tw, -th, back], [tw, -th, back], [tw, th, back], [-tw, th, back]).translate(0, h, 0);
  return { shell, flare, throat };
}

/** One wall of sound: six bass bins, two mid horns, three tweeter horns. */
async function createSpeakerWall(z, materials) {
  const wall = new THREE.Group();
  const GAP = 0.012;
  const SUB = 0.72;
  const probe = await placeProp('subwoofer', { height: SUB }, [0, 0, 0], FACE_HALL);
  const sub = new THREE.Box3().setFromObject(probe).getSize(new THREE.Vector3());
  const pitch = sub.z + GAP;
  const width = 3 * pitch;
  wall.add(...await placeMany('subwoofer', { height: SUB }, Array.from({ length: 6 }, (_, i) => ({
    position: [0, Math.floor(i / 3) * (sub.y + GAP), ((i % 3) - 1) * pitch], rotationY: FACE_HALL,
  }))));

  const horns = (count, height, depth, throat, y) => {
    const w = width / count - GAP;
    const parts = hornCabinet(w, height, depth, w * throat[0], height * throat[1]);
    for (let i = 0; i < count; i += 1) {
      const cabinet = new THREE.Group();
      Object.entries(parts).forEach(([name, geometry]) => cabinet.add(new THREE.Mesh(geometry, materials[name])));
      cabinet.rotation.y = FACE_HALL;
      cabinet.position.set((sub.x - depth) / 2, y, (i - (count - 1) / 2) * (w + GAP));
      wall.add(cabinet);
    }
  };
  const bass = 2 * (sub.y + GAP);
  horns(2, 0.62, 0.62, [0.18, 0.72], bass);
  horns(3, 0.4, 0.5, [0.3, 0.16], bass + 0.62 + GAP);
  solid(false, wall);
  wall.position.set(BOOTH.x - 0.25, 0, z);
  return wall;
}

/** Aluminium truss across the hall, standing on two towers. One instanced draw call. */
async function createTruss() {
  const gltf = await loadModel('truss');
  let source = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((node) => { if (node.isMesh) source = node; });
  const geometry = source.geometry.clone().applyMatrix4(source.matrixWorld);
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  const centre = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-centre.x, -centre.y, -centre.z).scale(TRUSS.section / size.y, TRUSS.section / size.y, TRUSS.section / size.y);
  const piece = (size.x / size.y) * TRUSS.section;

  const parts = [];
  const line = (from, to, rotation) => {
    const length = from.distanceTo(to);
    const count = Math.max(1, Math.round(length / piece));
    for (let i = 0; i < count; i += 1) {
      const position = from.clone().lerp(to, (i + 0.5) / count);
      parts.push(new THREE.Matrix4().compose(position, new THREE.Quaternion().setFromEuler(rotation), new THREE.Vector3(length / count / piece, 1, 1)));
    }
  };
  const y = TRUSS.height + TRUSS.section / 2;
  const [z0, z1] = TRUSS.towers;
  line(new THREE.Vector3(TRUSS.x, y, z0), new THREE.Vector3(TRUSS.x, y, z1), new THREE.Euler(0, Math.PI / 2, 0));
  TRUSS.towers.forEach((z) => line(new THREE.Vector3(TRUSS.x, 0.02, z), new THREE.Vector3(TRUSS.x, TRUSS.height, z), new THREE.Euler(0, 0, Math.PI / 2)));
  const metal = new THREE.MeshStandardMaterial({ color: 0x8d9096, metalness: 0.75, roughness: 0.38 });
  const truss = new THREE.InstancedMesh(geometry, metal, parts.length);
  parts.forEach((matrix, i) => truss.setMatrixAt(i, matrix));
  truss.castShadow = truss.receiveShadow = true;

  const group = new THREE.Group();
  group.add(truss);
  TRUSS.towers.forEach((z) => {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.6), metal);
    plate.position.set(TRUSS.x, 0.01, z);
    solid(false, plate);
    group.add(plate);
  });
  return group;
}

/**
 * A moving head hung upside down: the yoke pans, the barrel tilts, like the real fixture.
 * @returns {{ object: THREE.Group, origin: THREE.Vector3, direction: THREE.Vector3, aim: (target: THREE.Vector3, ease?: number) => void, lens: THREE.Material }}
 */
async function createMovingHead(z) {
  const PIVOT = 0.364; // height of the tilt axle, in metres
  const object = await placeProp('moving_head', { height: 0.484 }, [TRUSS.x, TRUSS.height, z], 0);
  object.rotation.x = Math.PI;
  object.updateMatrixWorld(true);
  const pan = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.position.y = PIVOT;
  object.add(pan);
  pan.add(tilt);
  object.updateMatrixWorld(true);
  const yoke = object.getObjectByName('Support_0');
  const barrel = object.getObjectByName('Head_0');
  pan.attach(yoke);
  tilt.attach(barrel);
  solid(false, object);
  const lens = new THREE.MeshBasicMaterial({ color: 0x000000 });
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.058, 24).rotateX(-Math.PI / 2), lens);
  glass.position.y = 0.112;
  tilt.add(glass);

  const origin = new THREE.Vector3(TRUSS.x, TRUSS.height - PIVOT, z);
  const direction = new THREE.Vector3(0, -1, 0);
  const local = new THREE.Vector3();
  let panAngle = 0;
  let tiltAngle = 0;
  return {
    object, origin, direction, lens,
    aim(target, ease = 1) {
      local.subVectors(target, origin).normalize();
      local.set(local.x, -local.y, -local.z); // the fixture hangs upside down
      let goal = Math.atan2(local.x, local.z);
      goal += 2 * Math.PI * Math.round((panAngle - goal) / (2 * Math.PI)); // shortest way round
      panAngle += (goal - panAngle) * ease;
      tiltAngle += (Math.acos(THREE.MathUtils.clamp(local.y, -1, 1)) - tiltAngle) * ease;
      pan.rotation.y = panAngle;
      tilt.rotation.x = tiltAngle;
      const s = Math.sin(tiltAngle);
      direction.set(s * Math.sin(panAngle), -Math.cos(tiltAngle), -s * Math.cos(panAngle));
    },
  };
}

/** The acid-house smiley, bent out of neon tube on the back wall. */
function createNeonSmiley() {
  const TUBE = 0.028;
  const tube = (points, closed) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, closed), closed ? 72 : 40, TUBE, 8, closed);
  const arc = (cx, cy, rx, ry, from, to, count = 24) => Array.from({ length: count }, (_, i) => {
    const a = from + ((to - from) * i) / (count - 1);
    return new THREE.Vector3(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 0);
  });
  const ring = (cx, cy, rx, ry) => tube(arc(cx, cy, rx, ry, 0, Math.PI * 2, 33).slice(0, -1), true);
  const mouth = arc(0, 0.05, 0.62, 0.68, Math.PI * 1.06, Math.PI * 1.94);
  const geometry = mergeGeometries([
    ring(0, 0, 1, 1), ring(-0.3, 0.3, 0.085, 0.19), ring(0.3, 0.3, 0.085, 0.19), tube(mouth, false),
    tube(arc(-0.64, 0.0, 0.1, 0.1, Math.PI * 0.9, Math.PI * 1.75, 8), false),
    tube(arc(0.64, 0.0, 0.1, 0.1, Math.PI * 1.25, Math.PI * 2.1, 8), false),
  ]);
  const material = new THREE.MeshBasicMaterial({ color: 0xffd800 });
  const smiley = new THREE.Mesh(geometry, material);
  smiley.rotation.y = FACE_HALL;
  smiley.position.set(WALLS.minX + 0.12, 3.35, BOOTH.z);
  smiley.scale.setScalar(1.35);
  return smiley;
}

async function createClutter() {
  const props = await Promise.all([
    placeProp('ph_flood_lights', { height: 1.6 }, [-8.35, 0, -11.2], 0.6),
    placeProp('ph_flood_lights', { height: 1.6 }, [-8.35, 0, -0.55], Math.PI - 0.6),
    placeProp('work_light', { height: 1.7 }, [9, 0, -0.9], Math.PI + 0.4),
    placeProp('ph_barrel_03', { height: 0.88 }, [11.5, 0, -10.8], 0.3),
    placeProp('ph_barrel_02', { height: 0.88 }, [12.2, 0, -10.6], 1.2),
    placeProp('ph_metal_jerrycan', { height: 0.47 }, [-10.8, 0, -11.2], 0.9),
    placeProp('ph_cardboard_box_01', { height: 0.4 }, [-11.2, 0, -0.7], 0.2),
    placeProp('ph_trashbag', { height: 0.55 }, [15.4, 0, -11], 0),
    placeProp('ph_metal_trash_can', { height: 0.9 }, [16.1, 0, -0.7], 0.6),
  ]);
  solid(false, ...props);
  return props;
}

/** Room a prop takes on the floor, for the crowd and the visitor to walk around it. */
function footprint(object) {
  object.updateMatrixWorld(true);
  const { min, max } = new THREE.Box3().setFromObject(object);
  return { minX: min.x, maxX: max.x, minZ: min.z, maxZ: max.z };
}

/**
 * Build the DJ end of the hall.
 * @returns {Promise<{ group: THREE.Group, movingHeads: object[], smiley: THREE.Mesh,
 *   boxes: Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>,
 *   decks: { deck: number[], mixer: number[] }, update: (delta: number) => void }>}
 */
export async function createStage() {
  const group = new THREE.Group();
  // Black paint outside, bare varnished wood inside the horns.
  const materials = {
    shell: plywoodMaterial(1, 1, 0x2a2a2e),
    flare: plywoodMaterial(1, 1, 0x4a4238),
    throat: new THREE.MeshBasicMaterial({ color: 0x000000 }),
  };
  const [booth, left, right, truss, movingHeads, clutter] = await Promise.all([
    createBooth(), createSpeakerWall(BOOTH.z - 3.15, materials), createSpeakerWall(BOOTH.z + 3.15, materials),
    createTruss(), Promise.all(TRUSS.heads.map(createMovingHead)), createClutter(),
  ]);
  const smiley = createNeonSmiley();
  group.add(booth.group, left, right, truss, smiley, ...movingHeads.map((h) => h.object), ...clutter);
  const [leftBox, rightBox] = [left, right].map(footprint);
  group.add(shadowBox(leftBox, 2.5), shadowBox(rightBox, 2.5));
  const towers = TRUSS.towers.map((z) => ({ minX: TRUSS.x - 0.3, maxX: TRUSS.x + 0.3, minZ: z - 0.3, maxZ: z + 0.3 }));

  // What the DJ's hands reach for, seen by the DJ: +X to their left, +Z ahead (see crowd/moves.js).
  const ahead = BOOTH.x + DECK_X - BOOTH.djX;
  const hand = BOOTH.top + 0.13;
  return {
    group, movingHeads, smiley,
    boxes: [booth.table, leftBox, rightBox, ...towers, ...clutter.map(footprint)],
    decks: { deck: [DECK_Z - 0.08, hand, ahead - 0.04], mixer: [-0.04, hand, ahead - 0.08] },
    update(delta) { booth.vinyls.forEach((vinyl) => { vinyl.rotation.y -= (VINYL_RPM / 60) * 2 * Math.PI * delta; }); },
  };
}
