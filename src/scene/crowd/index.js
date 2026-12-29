import * as THREE from 'three';
import { loadModel } from '../loaders.js';
import { BOOTH } from '../layout.js';
import { createRandom } from '../random.js';
import { showAt } from '../show.js';
import { bakeLoops, bakeWritten, FRAMES_PER_BEAT, STYLES } from './bake.js';
import { createBody, LEVELS } from './body.js';
import { DJ_LOOK, randomLook, writeLook } from './looks.js';
import { DJ_MOVE } from './moves.js';
import { castCrowd } from './cast.js';
import { pushOut } from './packing.js';
import { createRig, describeSkeleton } from './rig.js';

const BODIES = ['dancer_manuel', 'dancer_sophia'];
const SEED = 1989;
const PLAYER_ROOM = 0.42; // metres around the visitor that dancers keep free
const BODY_CORE = 0.24; // the visitor never walks through this part of a dancer
const STEP_ASIDE_SPEED = 1.5; // m/s
const FADE_BEATS = 1.5; // from one move to the next
const FOOT_BLOB = 0.34;
const BODY_BLOB = 0.95;

const textureLoader = new THREE.TextureLoader();

/** Soft dark spots under shoes and bodies: without them everybody seems to float. */
function createContactShadows(count) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,0.75)');
  gradient.addColorStop(0.45, 'rgba(0,0,0,0.35)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const material = new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, fog: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}

/**
 * The dance floor: about a hundred people, each with their own clothes, moves and temper.
 * @param {THREE.Scene} scene
 * @param {{ boxes: Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>,
 *           keepClear: Array<{ x: number, z: number, radius: number }>,
 *           decks: { deck: number[], mixer: number[] } }} hall
 */
export async function createCrowd(scene, { boxes, keepClear, decks }) {
  const random = createRandom(SEED);
  const gltfs = await Promise.all(BODIES.map((name) => loadModel(name)));
  const masks = await Promise.all(BODIES.map((name) =>
    textureLoader.loadAsync(`${import.meta.env.BASE_URL}textures/outfits/${name}.png`)
      .catch(() => { throw new Error(`Could not load the outfits of "${name}"`); })));
  masks.forEach((mask) => { mask.flipY = false; mask.generateMipmaps = false; mask.minFilter = THREE.LinearFilter; });

  const captures = new Map();
  const bodies = BODIES.map((name, i) => {
    let source = null;
    gltfs[i].scene.traverse((node) => { if (node.isSkinnedMesh) source = node; });
    if (!source || !gltfs[i].animations.length) throw new Error(`Model "${name}" has no animated body`);
    const rig = createRig(describeSkeleton(source.skeleton));
    captures.set(name, { clip: gltfs[i].animations[0], standing: rig.standing });
    return { name, source, rig, mask: masks[i], looks: [], dancers: [] };
  });
  bodies.forEach((body) => { body.loops = bakeLoops(body.rig, captures); });

  const people = castCrowd({ bodies, boxes, keepClear, random });
  const [djBody] = bodies;
  const mix = bakeWritten(djBody.rig, 'dj', DJ_MOVE, { ...STYLES[0], reach: decks });
  // Loops are centred on their footprint: shift the DJ back so the hands stay on the decks.
  // Facing +X, the dancer's forward is +X and their left is -Z.
  const dj = {
    body: djBody, dj: true, heightScale: 1, widthScale: 1, temper: 0, radius: 0.5, repertoire: [mix],
    x: BOOTH.djX + mix.centre.z, z: BOOTH.z - mix.centre.x, yaw: Math.PI / 2,
  };
  const everyone = [...people, dj];

  everyone.forEach((d) => {
    d.look = d.dj ? DJ_LOOK : randomLook(random);
    d.slot = d.body.looks.push(d.look) - 1;
    d.body.dancers.push(d);
    d.phase = 4 * Math.floor(random.next() * 8); // same beat for everyone, different moment of the loop
    d.reaction = random.range(-0.05, 0.09); // nobody is a machine: a little early or late
    d.current = random.pick(d.repertoire);
    d.previous = d.current;
    d.changedAt = -10;
    d.nextChange = random.range(8, 40);
    d.offset = { x: 0, z: 0 };
    d.neighbours = [];
  });
  people.forEach((a) => {
    a.neighbours = people.filter((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < 2.4);
  });

  // --- Drawing
  const mood = { rim: { value: new THREE.Color(0, 0, 0) }, blacklight: { value: 0.12 } };
  await Promise.all(bodies.map(async (body) => {
    body.view = await createBody({ ...body, mood });
    scene.add(...body.view.meshes);
    body.dancers.forEach((d) => {
      d.start = d.slot * body.view.width * 4;
      d.lookStart = d.start + body.rig.count * 12;
      writeLook(body.view.data, d.lookStart, d.look, { ...d, seed: random.next() });
    });
    body.feet = ['ball_l', 'ball_r'].map((name) => {
      const bone = body.rig.at(name);
      const rest = body.rig.bindPosition[bone].clone().multiplyScalar(1 / body.rig.metresPerUnit);
      return { bone, rest };
    });
  }));
  const blobs = createContactShadows(everyone.length * 3);
  scene.add(blobs);

  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.35);
  const blob = new THREE.Matrix4();
  const eye = new THREE.Vector3();
  let lastSection = '';

  /** Pick another move that suits the music and the dancer's temper. */
  function changeMove(d, beat, energy) {
    const wanted = Math.min(1, Math.max(0, energy + d.temper));
    const options = d.repertoire.filter((l) => l !== d.current && l.name !== d.current.name);
    if (!options.length) return;
    const weights = options.map((l) => Math.exp(-(((l.energy - wanted) / 0.22) ** 2)) + 0.02);
    let ticket = random.next() * weights.reduce((sum, w) => sum + w, 0);
    const choice = options.find((_, i) => { ticket -= weights[i]; return ticket <= 0; }) ?? options[options.length - 1];
    d.previous = d.current;
    d.current = choice;
    d.changedAt = beat;
    d.nextChange = beat + 4 * Math.floor(random.range(4, 11));
  }

  /** Blend the two nearest frames of a loop into the palette row. */
  function play(loop, d, beat, weight, data, start, floats) {
    const position = ((((beat + d.phase + d.reaction) % loop.beats) + loop.beats) % loop.beats) * FRAMES_PER_BEAT;
    const f0 = Math.floor(position) % loop.frames;
    const f1 = (f0 + 1) % loop.frames;
    const t = position - Math.floor(position);
    const a = f0 * floats;
    const b = f1 * floats;
    const wa = (1 - t) * weight;
    const wb = t * weight;
    const source = loop.data;
    if (weight === 1) for (let i = 0; i < floats; i += 1) data[start + i] = source[a + i] * wa + source[b + i] * wb;
    else for (let i = 0; i < floats; i += 1) data[start + i] += source[a + i] * wa + source[b + i] * wb;
  }

  function stepAside(delta, player) {
    const ease = 1 - Math.exp(-7 * delta);
    const maxStep = STEP_ASIDE_SPEED * delta;
    people.forEach((d) => {
      const px = d.x + d.offset.x - player.x;
      const pz = d.z + d.offset.z - player.z;
      const distance = Math.hypot(px, pz) || 1e-3;
      const room = d.radius + PLAYER_ROOM;
      let goalX = 0;
      let goalZ = 0;
      if (distance < room) {
        goalX = d.offset.x + (px / distance) * (room - distance);
        goalZ = d.offset.z + (pz / distance) * (room - distance);
      } else if (distance < room + 0.6) { goalX = d.offset.x; goalZ = d.offset.z; } // wait until the visitor has gone
      const dx = (goalX - d.offset.x) * ease;
      const dz = (goalZ - d.offset.z) * ease;
      const step = Math.hypot(dx, dz);
      const share = step > maxStep ? maxStep / step : 1;
      d.offset.x += dx * share; d.offset.z += dz * share;
      d.moved = Math.hypot(d.offset.x, d.offset.z) > 0.01;
    });
    // Whoever steps aside may crowd a neighbour: share the push, then stay out of the walls.
    people.forEach((a) => {
      if (!a.moved) return;
      a.neighbours.forEach((b) => {
        const dx = b.x + b.offset.x - a.x - a.offset.x;
        const dz = b.z + b.offset.z - a.z - a.offset.z;
        const distance = Math.hypot(dx, dz) || 1e-3;
        const overlap = a.radius + b.radius - distance;
        if (overlap <= 0) return;
        const push = (overlap / distance) * 0.5;
        a.offset.x -= dx * push; a.offset.z -= dz * push;
        b.offset.x += dx * push; b.offset.z += dz * push;
      });
      const place = pushOut({ x: a.x + a.offset.x, z: a.z + a.offset.z }, a.radius * 0.8, boxes);
      a.offset.x = place.x - a.x; a.offset.z = place.z - a.z;
    });
  }

  return {
    people, dj, bodies, mood,
    /**
     * Keep the visitor out of the dancers' bodies.
     * @param {{ x: number, z: number }} position mutated
     * @returns {boolean} true when the visitor is squeezing through
     */
    collide(position) {
      let squeezed = false;
      people.forEach((d) => {
        const dx = position.x - d.x - d.offset.x;
        const dz = position.z - d.z - d.offset.z;
        const distance = Math.hypot(dx, dz);
        if (distance < d.radius + 0.25) squeezed = true;
        const limit = BODY_CORE + 0.2;
        if (distance >= limit || distance < 1e-4) return;
        position.x += (dx / distance) * (limit - distance);
        position.z += (dz / distance) * (limit - distance);
      });
      return squeezed;
    },

    /**
     * @param {number} beat
     * @param {number} delta seconds
     * @param {THREE.PerspectiveCamera} camera
     */
    update(beat, delta, camera) {
      const show = showAt(beat);
      const newSection = show.section !== lastSection;
      lastSection = show.section;
      camera.getWorldPosition(eye);
      stepAside(delta, eye);
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

      bodies.forEach((body) => {
        const { data } = body.view;
        const floats = body.rig.count * 12;
        const byLevel = LEVELS.map(() => []);
        const distances = new Map();
        body.dancers.forEach((d) => {
          // The whole floor reacts when the music changes, but over four beats, not all at once.
          if (newSection && !d.dj) d.nextChange = Math.min(d.nextChange, beat + random.range(0, 4));
          if (beat >= d.nextChange) changeMove(d, beat, show.energy);

          const fade = Math.min(1, Math.max(0, (beat - d.changedAt) / FADE_BEATS));
          const smooth = fade * fade * (3 - 2 * fade);
          if (smooth >= 1) play(d.current, d, beat, 1, data, d.start, floats);
          else {
            data.fill(0, d.start, d.start + floats);
            play(d.previous, d, beat, 1 - smooth, data, d.start, floats);
            play(d.current, d, beat, smooth, data, d.start, floats);
          }

          const x = d.x + d.offset.x;
          const z = d.z + d.offset.z;
          const sin = Math.sin(d.yaw);
          const cos = Math.cos(d.yaw);
          data[d.lookStart] = x; data[d.lookStart + 1] = z; data[d.lookStart + 2] = sin; data[d.lookStart + 3] = cos;

          const first = (d.index ??= everyone.indexOf(d)) * 3;
          body.feet.forEach(({ bone, rest }, k) => {
            const m = d.start + bone * 12;
            const at = (row) => data[m + row] * rest.x + data[m + row + 1] * rest.y + data[m + row + 2] * rest.z + data[m + row + 3];
            const fx = at(0) * d.widthScale;
            const fy = at(4);
            const fz = at(8) * d.widthScale;
            const s = FOOT_BLOB * Math.max(0.25, 1 - Math.max(0, fy - 0.03) * 4);
            blob.makeScale(s, 1, s).setPosition(x + cos * fx + sin * fz, 0.014, z - sin * fx + cos * fz);
            blobs.setMatrixAt(first + k, blob);
          });
          blobs.setMatrixAt(first + 2, blob.makeScale(BODY_BLOB, 1, BODY_BLOB).setPosition(x, 0.013, z));

          sphere.center.set(x, 0.95, z);
          if (!frustum.intersectsSphere(sphere)) return;
          const distance = Math.hypot(x - eye.x, z - eye.z);
          distances.set(d.slot, distance);
          byLevel[LEVELS.findIndex((l) => distance < l.until)].push(d.slot);
        });
        body.view.show(byLevel, distances);
      });
      blobs.instanceMatrix.needsUpdate = true;
    },
  };
}
