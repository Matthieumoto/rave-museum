// World layout in metres. The warehouse is lifted so its floor sits at y = 0.
// The hall runs along X: DJ booth at the far end (x ≈ -10), entrance doors at x ≈ 16.
export const WAREHOUSE_FLOOR_OFFSET = 2.93;
export const HALL = { minX: -11.6, maxX: 16.2, minZ: -11.4, maxZ: -0.5, centreZ: -6 };
// Inner faces of the walls, where the light beams stop.
export const WALLS = { minX: -12.2, maxX: 16.7, minZ: -11.88, maxZ: 0.1, minY: 0, maxY: 6 };
export const EYE_HEIGHT = 1.7;
export const START = { position: [14.5, EYE_HEIGHT, -6], lookAt: [-10, 1.8, -6] };
export const BOOTH = { x: -9.6, z: -6, djX: -10.75, top: 1.02 };
// Lighting truss across the hall: beam underside, towers at both ends, moving heads underneath.
export const TRUSS = { x: -7.4, height: 4.3, section: 0.3, towers: [-11.15, -0.65], heads: [-10, -8.4, -6.8, -5.2, -3.6, -2] };
// The player can come right up to the booth, but not behind it.
export const WALK = { minX: -8.3, maxX: 16.3, minZ: -11.5, maxZ: -0.3 };
export const DANCEFLOOR = { minX: -8.2, maxX: 13.4, minZ: -11.2, maxZ: -0.5 };
export const CROWD = {
  dancers: 104,
  watchers: 10, // arms crossed, along the walls
  watchArea: { minX: -4, maxX: 15.8, minZ: -11.7, maxZ: -0.3 },
};
// Concrete pillars: two rows of five, footprints read from the model.
export const PILLARS = [-2.65, 2.2, 7, 11.85, 16.7].flatMap((x) => [
  { minX: x - 0.22, maxX: x + 0.22, minZ: -10.07, maxZ: -9.61 },
  { minX: x - 0.22, maxX: x + 0.22, minZ: -0.55, maxZ: 0.17 },
]);
