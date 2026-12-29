import { BOOTH, CROWD, DANCEFLOOR, START } from '../layout.js';
import { packCircles } from './packing.js';

/** Friends dance facing each other: turn some neighbours towards their common centre. */
function formCircles(dancers, random) {
  const free = new Set(dancers.filter((d) => !d.idle));
  dancers.forEach((dancer) => {
    if (!free.has(dancer) || !random.chance(0.22)) return;
    const friends = [...free].filter((d) => d !== dancer && Math.hypot(d.x - dancer.x, d.z - dancer.z) < 1.5).slice(0, 2);
    if (!friends.length) return;
    const circle = [dancer, ...friends];
    const cx = circle.reduce((sum, d) => sum + d.x, 0) / circle.length;
    const cz = circle.reduce((sum, d) => sum + d.z, 0) / circle.length;
    circle.forEach((d) => {
      d.yaw = Math.atan2(cx - d.x, cz - d.z) + random.range(-0.3, 0.3);
      free.delete(d);
    });
  });
}

/**
 * Choose who comes tonight: a body, a height, a temper, a few moves, and a spot of their own.
 * @param {Object} options
 * @param {Array<{ loops: { dances: import('./bake.js').Loop[], idle: import('./bake.js').Loop[] } }>} options.bodies
 * @param {Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>} options.boxes
 * @param {Array<{ x: number, z: number, radius: number }>} options.keepClear
 * @param {ReturnType<import('../random.js').createRandom>} options.random
 */
export function castCrowd({ bodies, boxes, keepClear, random }) {
  const cast = Array.from({ length: CROWD.dancers + CROWD.watchers }, (_, i) => {
    const body = bodies[random.chance(0.5) ? 0 : 1];
    const heightScale = random.range(0.93, 1.05);
    const idle = i >= CROWD.dancers;
    const loops = idle ? body.loops.idle : body.loops.dances;
    // Room sets the repertoire: most people keep to compact moves, a few get space for wide ones.
    const generous = idle || random.chance(0.1);
    const sizes = loops.map((l) => l.radius).sort((a, b) => a - b);
    const room = sizes[Math.floor((sizes.length - 1) * (generous ? 1 : random.range(0.45, 0.72)))];
    const widthScale = heightScale * random.range(0.96, 1.07);
    return {
      body, idle, heightScale, widthScale, radius: room * widthScale, temper: random.range(-0.2, 0.2),
      repertoire: loops.filter((l) => l.radius <= room + 1e-6),
    };
  });
  const clear = [...keepClear, { x: START.position[0], z: START.position[2], radius: 1.6 }];
  const place = (people, options) => {
    const spots = packCircles({ radii: people.map((d) => d.radius), boxes, random, ...options });
    return people.flatMap((d, i) => (spots[i] ? [Object.assign(d, spots[i])] : []));
  };
  const dancers = place(cast.filter((d) => !d.idle), { area: DANCEFLOOR, keepClear: clear });
  // Watchers stand along the walls, wherever the dancers left some room.
  const watchers = place(cast.filter((d) => d.idle), { area: CROWD.watchArea, keepClear: [...clear, ...dancers], frontBias: 1 });

  const people = [...dancers, ...watchers];
  people.forEach((d) => { d.yaw = Math.atan2(BOOTH.x - d.x, BOOTH.z - d.z) + random.range(-0.45, 0.45); });
  formCircles(people, random);
  return people;
}
