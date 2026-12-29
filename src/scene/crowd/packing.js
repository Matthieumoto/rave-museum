// Who stands where. Every dancer owns a circle as wide as their widest move, and circles never
// overlap each other, a pillar, a prop or an archive. That is what keeps the crowd untangled.

/** Distance from a point to a box on the floor (0 inside). */
function boxDistance(x, z, box) {
  const dx = Math.max(box.minX - x, 0, x - box.maxX);
  const dz = Math.max(box.minZ - z, 0, z - box.maxZ);
  return Math.hypot(dx, dz);
}

/**
 * @param {Object} options
 * @param {number[]} options.radii one per dancer, any order
 * @param {{ minX: number, maxX: number, minZ: number, maxZ: number }} options.area
 * @param {Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>} options.boxes solid things
 * @param {Array<{ x: number, z: number, radius: number }>} options.keepClear circles to leave free
 * @param {ReturnType<import('../random.js').createRandom>} options.random
 * @param {number} [options.frontBias] above 1 packs the front of the floor
 * @returns {Array<{ x: number, z: number, radius: number } | null>} null when there is no room left
 */
export function packCircles({ radii, area, boxes, keepClear, random, frontBias = 1.6 }) {
  const placed = [];
  const result = new Array(radii.length).fill(null);
  // The widest dancers choose first: small circles fit in the gaps later, never the reverse.
  const order = radii.map((_, i) => i).sort((a, b) => radii[b] - radii[a]);
  order.forEach((i) => {
    const radius = radii[i];
    for (let attempt = 0; attempt < 900; attempt += 1) {
      const x = area.minX + radius + (area.maxX - area.minX - 2 * radius) * random.next() ** frontBias;
      const z = random.range(area.minZ + radius, area.maxZ - radius);
      const free = boxes.every((b) => boxDistance(x, z, b) > radius)
        && keepClear.every((c) => Math.hypot(c.x - x, c.z - z) > c.radius + radius)
        && placed.every((c) => Math.hypot(c.x - x, c.z - z) > c.radius + radius);
      if (!free) continue;
      result[i] = { x, z, radius };
      placed.push(result[i]);
      return;
    }
  });
  return result;
}

/** Push a circle out of any box it overlaps. Mutates and returns the point. */
export function pushOut(point, radius, boxes) {
  boxes.forEach((box) => {
    const nearX = Math.min(box.maxX, Math.max(box.minX, point.x));
    const nearZ = Math.min(box.maxZ, Math.max(box.minZ, point.z));
    const dx = point.x - nearX;
    const dz = point.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) return;
    if (distance > 1e-6) {
      point.x = nearX + (dx / distance) * radius;
      point.z = nearZ + (dz / distance) * radius;
      return;
    }
    // Centre inside the box: leave by the nearest side.
    const exits = [
      [point.x - box.minX, () => { point.x = box.minX - radius; }],
      [box.maxX - point.x, () => { point.x = box.maxX + radius; }],
      [point.z - box.minZ, () => { point.z = box.minZ - radius; }],
      [box.maxZ - point.z, () => { point.z = box.maxZ + radius; }],
    ];
    exits.sort((a, b) => a[0] - b[0])[0][1]();
  });
  return point;
}
