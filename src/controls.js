import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { EYE_HEIGHT, WALK } from './scene/layout.js';
import { pushOut } from './scene/crowd/packing.js';

const SPEED = 2.6; // m/s, a slow walk through a crowd
const SQUEEZE_SPEED = 1.5; // m/s, when dancers have to make room
const BODY_RADIUS = 0.28;
const BOB_FREQ = 9;
const BOB_AMOUNT = 0.035;

/**
 * First-person walk: mouse to look, WASD / arrows to move, kept inside the hall.
 * @param {THREE.PerspectiveCamera} camera
 * @param {HTMLElement} element
 */
export function createWalkControls(camera, element) {
  const controls = new PointerLockControls(camera, element);
  const keys = new Set();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const place = { x: 0, z: 0 };
  let boxes = [];
  let collideWithCrowd = () => false;
  let speed = SPEED;
  let bob = 0;

  const onKey = (down) => (event) => {
    const code = event.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      if (down) keys.add(code); else keys.delete(code);
    }
  };
  addEventListener('keydown', onKey(true));
  addEventListener('keyup', onKey(false));
  // event.code is physical: KeyW/KeyA are already Z/Q on AZERTY keyboards.
  addEventListener('blur', () => keys.clear());
  controls.addEventListener('unlock', () => keys.clear());

  return {
    controls,
    lock() { controls.lock(); },
    /**
     * @param {Array<{ minX: number, maxX: number, minZ: number, maxZ: number }>} solidBoxes
     * @param {(position: { x: number, z: number }) => boolean} collide keeps out of the dancers
     */
    setObstacles(solidBoxes, collide) { boxes = solidBoxes; collideWithCrowd = collide; },
    /** @param {number} delta */
    update(delta) {
      const ahead = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0)
        - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const side = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0)
        - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const moving = controls.isLocked && (ahead || side);
      if (moving) {
        camera.getWorldDirection(forward);
        forward.y = 0; forward.normalize();
        right.crossVectors(forward, camera.up).normalize();
        const step = speed * delta / Math.hypot(ahead, side);
        camera.position.addScaledVector(forward, ahead * step).addScaledVector(right, side * step);
        place.x = camera.position.x;
        place.z = camera.position.z;
        const squeezed = collideWithCrowd(place);
        pushOut(place, BODY_RADIUS, boxes);
        speed += ((squeezed ? SQUEEZE_SPEED : SPEED) - speed) * Math.min(1, delta * 6);
        camera.position.x = THREE.MathUtils.clamp(place.x, WALK.minX, WALK.maxX);
        camera.position.z = THREE.MathUtils.clamp(place.z, WALK.minZ, WALK.maxZ);
        bob += delta * BOB_FREQ * (speed / SPEED);
      }
      camera.position.y = EYE_HEIGHT + (moving ? Math.sin(bob) * BOB_AMOUNT : 0);
    },
  };
}
