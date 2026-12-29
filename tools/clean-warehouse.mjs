// Second pass on the web-ready assets: `npm run assets:clean`, after `npm run assets`.
// - warehouse.glb: drops the duplicated specular textures, the sunlight baked into the floor's
//   emissive map, the rubble outside the walls, and the chairs and the pallet left on the dance floor.
// - heavy props (sound system, flood lights, mixer) lose the triangles nobody can see.
// - plywood: the 2K JPG maps become 1K WebP; the unused AO and displacement maps go away.
import { existsSync, rmSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, simplify, simplifyPrimitive, weld, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const WAREHOUSE = 'public/models/warehouse.glb';
const PLYWOOD = 'public/textures/plywood';
const FLOOR_OFFSET = 2.93; // same value as WAREHOUSE_FLOOR_OFFSET in src/scene/layout.js
const HALL = { minX: -12.3, maxX: 17, minZ: -12, maxZ: 0.3 };
// Footprints of the chairs, in world metres.
const PALLET = 'palette'; // material name of the pallet lying in the middle of the hall
const CHAIRS = [[3.5, -6.2, 4.15, -5.6], [6.8, -6.75, 7.95, -6], [5.05, -7.8, 6.3, -7]];
// Dense meshes nobody looks at closely: share of triangles to keep.
const SIMPLIFY = { PaletteMaterial001: 0.35, PaletteMaterial002: 0.5 };
const STONES_KEPT = 0.3;
const HEAVY_PROPS = {
  subwoofer: 0.4, ph_flood_lights: 0.15, mixer: 0.25, work_light: 0.5, bottles: 0.5, truss: 0.16, moving_head: 0.18,
  ph_metal_jerrycan: 0.25, ph_cardboard_box_01: 0.15,
};

const insideHall = (x, z) => x > HALL.minX && x < HALL.maxX && z > HALL.minZ && z < HALL.maxZ;
const onChair = (x, y, z) => y > 0 && y < 1.2
  && CHAIRS.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1);

/** Keep only the triangles whose centre passes the test (world space). */
function filterTriangles(primitive, matrix, keep) {
  const position = primitive.getAttribute('POSITION');
  const indices = primitive.getIndices();
  const source = indices.getArray();
  const kept = [];
  const v = [0, 0, 0];
  for (let i = 0; i < source.length; i += 3) {
    const centre = [0, 0, 0];
    for (let k = 0; k < 3; k += 1) {
      position.getElement(source[i + k], v);
      for (let axis = 0; axis < 3; axis += 1) {
        centre[axis] += (matrix[axis] * v[0] + matrix[4 + axis] * v[1] + matrix[8 + axis] * v[2] + matrix[12 + axis]) / 3;
      }
    }
    if (keep(centre[0], centre[1] + FLOOR_OFFSET, centre[2])) kept.push(source[i], source[i + 1], source[i + 2]);
  }
  indices.setArray(new Uint32Array(kept));
}

/** Drop whole stones at random (seeded by their index, so the result is repeatable). */
function thinStones(primitive) {
  const position = primitive.getAttribute('POSITION');
  const indices = primitive.getIndices();
  const source = indices.getArray();
  const parent = Int32Array.from({ length: position.getCount() }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  // Flat-shaded stones split their vertices: join the ones that share a position first.
  const seen = new Map();
  const v = [0, 0, 0];
  for (let i = 0; i < parent.length; i += 1) {
    const key = position.getElement(i, v).join();
    if (seen.has(key)) parent[find(i)] = find(seen.get(key)); else seen.set(key, i);
  }
  for (let i = 0; i < source.length; i += 3) {
    parent[find(source[i + 1])] = find(source[i]);
    parent[find(source[i + 2])] = find(source[i]);
  }
  const keep = (id) => ((id * 2654435761) % 4294967296) / 4294967296 < STONES_KEPT;
  const kept = [];
  for (let i = 0; i < source.length; i += 3) {
    if (keep(find(source[i]))) kept.push(source[i], source[i + 1], source[i + 2]);
  }
  indices.setArray(new Uint32Array(kept));
}

async function cleanWarehouse(io) {
  const document = await io.read(WAREHOUSE);
  const root = document.getRoot();

  root.listExtensionsUsed()
    .filter((e) => ['KHR_materials_specular', 'KHR_materials_ior'].includes(e.extensionName))
    .forEach((e) => e.dispose());
  root.listMaterials().forEach((material) => material.setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]));

  for (const node of root.listNodes()) {
    if (node.getMesh()?.listPrimitives().some((p) => p.getMaterial()?.getName() === PALLET)) node.dispose();
    for (const primitive of node.getMesh()?.listPrimitives() ?? []) {
      const name = primitive.getMaterial()?.getName() ?? '';
      if (!primitive.getIndices()) weldPrimitive(primitive);
      if (name === 'gravas' || name.startsWith('TexturesCom_Cardboard')) {
        filterTriangles(primitive, node.getWorldMatrix(), (x, _y, z) => insideHall(x, z));
      }
      if (name === 'gravas') thinStones(primitive);
      if (name === 'PaletteMaterial002') {
        filterTriangles(primitive, node.getWorldMatrix(), (x, y, z) => insideHall(x, z) && !onChair(x, y, z));
      }
      if (SIMPLIFY[name]) {
        weldPrimitive(primitive);
        simplifyPrimitive(primitive, { simplifier: MeshoptSimplifier, ratio: SIMPLIFY[name], error: 0.002 });
      }
    }
  }
  await document.transform(prune(), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(WAREHOUSE, document);
}

async function lightenProps(io) {
  for (const [name, ratio] of Object.entries(HEAVY_PROPS)) {
    const path = `public/models/${name}.glb`;
    const document = await io.read(path);
    await document.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.002 }),
      prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
    await io.write(path, document);
  }
}

async function cleanPlywood() {
  for (const map of ['diff', 'nor_gl', 'rough']) {
    const source = `${PLYWOOD}/${map}.jpg`;
    if (!existsSync(source)) continue;
    await sharp(source).resize(1024).webp({ quality: 82 }).toFile(`${PLYWOOD}/${map}.webp`);
    rmSync(source);
  }
  for (const map of ['ao', 'disp']) rmSync(`${PLYWOOD}/${map}.jpg`, { force: true });
}

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const before = statSync(WAREHOUSE).size;
await cleanWarehouse(io);
await lightenProps(io);
await cleanPlywood();
console.log(`warehouse.glb ${(before / 1e6).toFixed(1)} Mo -> ${(statSync(WAREHOUSE).size / 1e6).toFixed(1)} Mo`);
