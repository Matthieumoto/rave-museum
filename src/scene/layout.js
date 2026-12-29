// World layout in metres. The warehouse is lifted so its floor sits at y = 0.
// The hall runs along X: DJ booth at the far end (x ≈ -10), entrance doors at x ≈ 16.
export const WAREHOUSE_FLOOR_OFFSET = 2.93;
export const HALL = { minX: -11.6, maxX: 16.2, minZ: -11.4, maxZ: -0.5, centreZ: -6 };
export const EYE_HEIGHT = 1.7;
export const START = { position: [14.5, EYE_HEIGHT, -6], lookAt: [-10, 1.8, -6] };
export const BOOTH = { x: -9.6, z: -6 };
export const TRUSS_HEIGHT = 4.3;
// The player cannot walk into the booth and speaker area.
export const WALK = { minX: -7.4, maxX: 16.3, minZ: -11.4, maxZ: -0.6 };
export const DANCEFLOOR = { minX: -6.6, maxX: 13.2, minZ: -10.6, maxZ: -1.4 };
