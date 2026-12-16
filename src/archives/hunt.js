import * as THREE from 'three';
import { ARCHIVES } from './data.js';
import { paintArchive } from './art.js';

// Archives sit in dark corners and are hard to spot; they light up as you walk past.
const GLOW_RADIUS = 4.2; // metres: starts glowing
const READ_RADIUS = 2.3; // metres: close enough to read
const BASE_GLOW = 0.015;
const FOUND_GLOW = 0.22;
const MAX_GLOW = 0.75;
const LIGHT_LIFT = new THREE.Vector3(0, 0.4, 0);
const SIZES = {
  flyer: [0.3, 0.42], page: [0.4, 0.55], notice: [0.32, 0.44], document: [0.3, 0.41],
};

function haloTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,120,0.9)');
  g.addColorStop(0.35, 'rgba(255,220,60,0.25)');
  g.addColorStop(1, 'rgba(255,200,40,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function archiveMesh(archive, texture) {
  const material = new THREE.MeshStandardMaterial({
    map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: BASE_GLOW, roughness: 0.85,
  });
  if (archive.kind === 'record') {
    material.side = THREE.DoubleSide;
    return new THREE.Mesh(new THREE.CircleGeometry(0.16, 48), material);
  }
  if (archive.kind === 'object') {
    const box = new THREE.BoxGeometry(0.5, 0.07, 0.31);
    const body = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6 });
    // Artwork only on the top face (+Y is index 2 in BoxGeometry's material order).
    return new THREE.Mesh(box, [body, body, material, body, body, body]);
  }
  const [w, h] = SIZES[archive.kind];
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
}

/**
 * Place the archives and run the proximity glow.
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {{ onNear: (archive: object|null) => void, onOpen: (archive: object, image: string) => void,
 *           onProgress: (found: number, total: number) => void }} events
 */
export function createHunt(scene, camera, events) {
  const halo = haloTexture();
  const light = new THREE.PointLight(0xffe680, 0, 4.5, 1.5);
  scene.add(light);
  const found = new Set();
  const items = ARCHIVES.map((archive) => {
    const art = paintArchive(archive);
    const texture = new THREE.CanvasTexture(art);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const mesh = archiveMesh(archive, texture);
    const group = new THREE.Group();
    const { position, yaw = 0, lie = false } = archive.place;
    group.position.set(...position);
    group.rotation.y = yaw;
    if (lie && archive.kind !== 'object') mesh.rotation.x = -Math.PI / 2;
    if (archive.kind === 'object') mesh.position.y = 0.035;
    group.add(mesh);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: halo, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    sprite.scale.setScalar(1.1);
    sprite.position.copy(group.position).add(new THREE.Vector3(0, lie ? 0.05 : 0, 0));
    scene.add(group, sprite);
    const materials = Array.isArray(mesh.material) ? mesh.material.filter((m) => m.emissiveMap) : [mesh.material];
    return { archive, group, sprite, materials, image: art.toDataURL('image/jpeg', 0.85) };
  });

  let nearest = null;
  const eye = new THREE.Vector3();
  const flatEye = new THREE.Vector3();

  events.onProgress(0, items.length);

  return {
    total: items.length,
    get found() { return found.size; },
    /** @param {number} time seconds, for the pulse */
    update(time) {
      camera.getWorldPosition(eye);
      let best = null;
      let bestDistance = Infinity;
      items.forEach((item) => {
        // Horizontal distance, so items on the floor or high on a wall count the same.
        flatEye.set(eye.x, item.group.position.y, eye.z);
        const d = flatEye.distanceTo(item.group.position);
        const near = THREE.MathUtils.clamp(1 - (d - 1) / (GLOW_RADIUS - 1), 0, 1);
        const pulse = 0.75 + 0.25 * Math.sin(time * 4 + item.group.position.x);
        const isFound = found.has(item.archive.id);
        const glow = isFound ? FOUND_GLOW + near * 0.3 : BASE_GLOW + near * near * MAX_GLOW * pulse;
        item.materials.forEach((m) => { m.emissiveIntensity = glow; });
        item.sprite.material.opacity = isFound ? 0 : near * near * 0.5 * pulse;
        if (d < bestDistance) { bestDistance = d; best = item; }
      });
      const inReach = best && bestDistance < READ_RADIUS ? best : null;
      const glowItem = best && bestDistance < GLOW_RADIUS ? best : null;
      if (glowItem && !found.has(glowItem.archive.id)) {
        light.position.copy(glowItem.group.position).add(LIGHT_LIFT);
        light.intensity = 4 * THREE.MathUtils.clamp(1 - (bestDistance - 1) / (GLOW_RADIUS - 1), 0, 1);
      } else {
        light.intensity = 0;
      }
      if (inReach !== nearest) {
        nearest = inReach;
        events.onNear(nearest ? { ...nearest.archive, found: found.has(nearest.archive.id) } : null);
      }
    },
    /** Open the archive in reach, if any. @returns {boolean} */
    tryOpen() {
      if (!nearest) return false;
      found.add(nearest.archive.id);
      events.onProgress(found.size, items.length);
      events.onOpen(nearest.archive, nearest.image);
      return true;
    },
  };
}
