// Outfit masks for the two scanned dancers, so the shader can give each clone its own clothes.
// Usage: npm run assets:masks. Output: public/textures/outfits/<name>.png, two 512 px squares:
//   left  R = top, G = trousers, B = skin      right  R = hair, G = shoes
// Regions come from the bones (which part of the body) and the scan's own colours (which fabric).
import { mkdirSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const SIZE = 512;
const OUT = 'public/textures/outfits';
const HEAD = 1;
const TORSO = 2;
const ARM = 3;
const LEG = 4;
const FOOT = 5;

function boneRegion(name) {
  if (/foot|ball/.test(name)) return FOOT;
  if (/upperleg|lowerleg/.test(name)) return LEG;
  if (/upperarm|lowerarm|hand|thumb|index|middle|ring|pinky/.test(name)) return ARM;
  if (/head|jaw|eye|mouth|neck/.test(name)) return HEAD;
  return TORSO;
}

function toHsv(r, g, b) {
  const max = Math.max(r, g, b);
  const c = max - Math.min(r, g, b);
  let h = 0;
  if (c > 0) {
    if (max === r) h = ((g - b) / c + 6) % 6;
    else if (max === g) h = (b - r) / c + 2;
    else h = (r - g) / c + 4;
  }
  return [h * 60, max ? c / max : 0, max / 255];
}

const isDenim = (h, s, v) => (h > 190 && h < 250 && s > 0.17) || v < 0.17;

/** One classifier per scan: they wear different clothes. */
const CLASSIFY = {
  dancer_manuel(region, h, s, v) {
    if (region === FOOT) return isDenim(h, s, v) && s > 0.3 ? 'bottom' : 'shoes';
    if (region === HEAD) return v < 0.42 ? 'hair' : 'skin';
    if (s < 0.17 && v > 0.25) return 'top';
    if (isDenim(h, s, v)) return region === ARM ? 'top' : 'bottom';
    if (h < 45 || h > 335) return region === ARM || region === TORSO ? 'skin' : 'bottom';
    return region === LEG ? 'bottom' : 'top';
  },
  dancer_sophia(region, h, s, v) {
    const orange = h < 45 || h > 335;
    if (region === FOOT) return orange && s > 0.35 && v > 0.55 ? 'skin' : isDenim(h, s, v) ? 'bottom' : 'shoes';
    if (region === HEAD) return orange && (v < 0.62 || s > 0.68) ? 'hair' : 'skin';
    if (s < 0.2 && v > 0.6) return 'top';
    if (isDenim(h, s, v)) return 'bottom';
    if (orange && region === LEG) return v > 0.7 ? 'top' : 'bottom';
    if (orange) return v < 0.6 || s > 0.68 ? (region === ARM ? 'skin' : 'hair') : 'skin';
    return v < 0.65 ? 'bottom' : 'top'; // faded denim is almost grey
  },
};

/** Region of the body for every texel, from the triangles' UVs and dominant bones. */
function rasterRegions(primitive, joints) {
  const uv = primitive.getAttribute('TEXCOORD_0');
  const jointIndex = primitive.getAttribute('JOINTS_0');
  const weight = primitive.getAttribute('WEIGHTS_0');
  const indices = primitive.getIndices().getArray();
  const regions = new Uint8Array(SIZE * SIZE);
  const vertexRegion = new Uint8Array(uv.getCount());
  const j = [];
  const w = [];
  for (let i = 0; i < vertexRegion.length; i += 1) {
    jointIndex.getElement(i, j);
    weight.getElement(i, w);
    vertexRegion[i] = boneRegion(joints[j[w.indexOf(Math.max(...w))]].getName());
  }
  const a = [];
  const b = [];
  const c = [];
  for (let i = 0; i < indices.length; i += 3) {
    uv.getElement(indices[i], a); uv.getElement(indices[i + 1], b); uv.getElement(indices[i + 2], c);
    const [ax, ay, bx, by, cx, cy] = [...a, ...b, ...c].map((v) => v * SIZE);
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    // One pixel of margin, so island borders are covered for bilinear filtering.
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1); y <= Math.min(SIZE - 1, Math.max(ay, by, cy) + 1); y += 1) {
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1); x <= Math.min(SIZE - 1, Math.max(ax, bx, cx) + 1); x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const wb = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / area;
        const wc = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / area;
        const wa = 1 - wb - wc;
        const inside = wa >= 0 && wb >= 0 && wc >= 0;
        if (!inside && regions[y * SIZE + x]) continue;
        const margin = 1.5 / Math.sqrt(Math.abs(area));
        if (Math.min(wa, wb, wc) < -margin) continue;
        const corner = wa >= wb && wa >= wc ? 0 : wb >= wc ? 1 : 2;
        regions[y * SIZE + x] = vertexRegion[indices[i + corner]];
      }
    }
  }
  return regions;
}

/** Majority vote in a small window: removes speckles from dark folds and seams. */
function smooth(classes, radius = 2) {
  const out = new Array(classes.length);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      if (!classes[y * SIZE + x]) continue;
      const votes = {};
      for (let dy = -radius; dy <= radius; dy += 1) {
        for (let dx = -radius; dx <= radius; dx += 1) {
          const c = classes[Math.min(SIZE - 1, Math.max(0, y + dy)) * SIZE + Math.min(SIZE - 1, Math.max(0, x + dx))];
          if (c) votes[c] = (votes[c] ?? 0) + 1;
        }
      }
      out[y * SIZE + x] = Object.entries(votes).sort((p, q) => q[1] - p[1])[0][0];
    }
  }
  return out;
}

/** Badges, buttons and faded patches: small islands take the class that surrounds them. */
function absorbIslands(classes, minSize = 900) {
  const out = classes.slice();
  const visited = new Uint8Array(classes.length);
  for (let start = 0; start < classes.length; start += 1) {
    if (!classes[start] || visited[start]) continue;
    const island = [start];
    const around = {};
    visited[start] = 1;
    for (let k = 0; k < island.length; k += 1) {
      const i = island[k];
      const x = i % SIZE;
      const neighbours = [x > 0 ? i - 1 : -1, x < SIZE - 1 ? i + 1 : -1, i - SIZE, i + SIZE];
      neighbours.forEach((n) => {
        if (n < 0 || n >= classes.length || !classes[n]) return;
        if (classes[n] !== classes[start]) around[classes[n]] = (around[classes[n]] ?? 0) + 1;
        else if (!visited[n]) { visited[n] = 1; island.push(n); }
      });
    }
    const [winner] = Object.entries(around).sort((p, q) => q[1] - p[1]);
    // Only swallow islands that sit inside another fabric, not real parts such as an ear.
    if (winner && island.length < minSize && winner[1] > 1.5 * Math.sqrt(island.length)) {
      island.forEach((i) => { out[i] = winner[0]; });
    }
  }
  return out;
}

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
mkdirSync(OUT, { recursive: true });
for (const [name, classify] of Object.entries(CLASSIFY)) {
  const root = (await io.read(`public/models/${name}.glb`)).getRoot();
  const primitive = root.listMeshes()[0].listPrimitives()[0];
  const regions = rasterRegions(primitive, root.listSkins()[0].listJoints());
  const { data } = await sharp(root.listTextures()[0].getImage()).resize(SIZE, SIZE).removeAlpha().raw()
    .toBuffer({ resolveWithObject: true });
  let classes = Array.from(regions, (region, i) => (region
    ? classify(region, ...toHsv(data[i * 3], data[i * 3 + 1], data[i * 3 + 2])) : null));
  classes = absorbIslands(smooth(smooth(classes)));
  const pixels = Buffer.alloc(SIZE * 2 * SIZE * 3);
  const slot = { top: [0, 0], bottom: [0, 1], skin: [0, 2], hair: [1, 0], shoes: [1, 1] };
  classes.forEach((c, i) => {
    if (!c) return;
    const [half, channel] = slot[c];
    const x = (i % SIZE) + half * SIZE;
    pixels[(Math.floor(i / SIZE) * SIZE * 2 + x) * 3 + channel] = 255;
  });
  await sharp(pixels, { raw: { width: SIZE * 2, height: SIZE, channels: 3 } }).blur(0.6).png({ compressionLevel: 9 })
    .toFile(`${OUT}/${name}.png`);
  const share = Object.fromEntries(Object.keys(slot).map((k) => [k, classes.filter((c) => c === k).length]));
  console.log(name, share);
}
