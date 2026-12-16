import * as THREE from 'three';
import { createWarehouse } from './scene/warehouse.js';
import { createStage } from './scene/stage.js';
import { createLightRig } from './scene/lights.js';
import { createCrowd } from './scene/crowd.js';
import { createCity } from './scene/city.js';
import { createHunt } from './archives/hunt.js';
import { createHuntUI } from './archives/ui.js';
import { createAudio } from './scene/audio.js';
import { START } from './scene/layout.js';
import { createWalkControls } from './controls.js';
import { createPost } from './post.js';

const canvas = document.getElementById('scene');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
const hud = document.getElementById('hud');
const pause = document.getElementById('pause');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020306);
scene.fog = new THREE.FogExp2(0x05070d, 0.045);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
camera.position.set(...START.position);
camera.lookAt(...START.lookAt);

const walk = createWalkControls(camera, canvas);
const post = createPost(renderer, scene, camera);
const audio = createAudio();
const timer = new THREE.Timer();
let lights = null;
let crowd = null;
let hunt = null;
const huntUI = createHuntUI();
let entered = false;
let dawnShown = false;

async function build() {
  const [warehouse, stage] = await Promise.all([createWarehouse(), createStage()]);
  scene.add(createCity(), warehouse, stage.group);
  lights = createLightRig(scene, stage.movingHeads);
  crowd = await createCrowd(scene);
  hunt = createHunt(scene, camera, {
    onNear: (archive) => huntUI.near(archive),
    onProgress: (found, total) => huntUI.progress(found, total),
    onOpen: (archive, image) => {
      huntUI.openCard(archive, image);
      walk.controls.unlock(); // free the mouse to read; the unlock handler skips the pause panel
    },
  });
}

/** Open the last room once, when every archive is found. @returns {boolean} */
function maybeDawn() {
  if (!hunt || hunt.found !== hunt.total || dawnShown) return false;
  dawnShown = true;
  pause.hidden = true;
  huntUI.openDawn();
  return true;
}

/** Leave a card or the dawn room and go back to walking. */
function backToParty() {
  huntUI.closeCard();
  huntUI.closeDawn();
  if (maybeDawn()) return;
  audio.resume();
  walk.lock();
}

function enter(withStrobe) {
  lights?.setStrobe(withStrobe);
  audio.start();
  audio.resume();
  overlay.classList.add('hidden');
  pause.hidden = true;
  entered = true;
  huntUI.showCounter();
  walk.lock();
}

function frame() {
  timer.update();
  const delta = Math.min(timer.getDelta(), 0.1);
  const time = timer.getElapsed();
  walk.update(delta);
  lights?.update(audio.beat(time), delta);
  crowd?.update(delta);
  if (entered && !huntUI.cardOpen) hunt?.update(time);
  post.render(time);
}

build()
  .then(() => {
    status.textContent = '';
    overlay.classList.add('ready');
    document.getElementById('enter').addEventListener('click', () => enter(true));
    document.getElementById('enter-safe').addEventListener('click', () => enter(false));
  })
  .catch((error) => {
    status.textContent = `Loading failed: ${error.message}`;
  });

// After the first entry, Esc shows a small pause panel instead of the whole flyer.
walk.controls.addEventListener('unlock', () => {
  if (huntUI.cardOpen || huntUI.dawnOpen) return; // reading, not pausing
  pause.hidden = false;
  audio.pause();
});
document.getElementById('card-close').addEventListener('click', backToParty);
document.getElementById('dawn-close').addEventListener('click', backToParty);
canvas.addEventListener('click', () => { if (walk.controls.isLocked && !huntUI.cardOpen) hunt?.tryOpen(); });
// A refused re-lock (e.g. too soon after Esc) must not leave the player stuck without a panel.
document.addEventListener('pointerlockerror', () => {
  if (!entered || huntUI.cardOpen || huntUI.dawnOpen) return;
  pause.hidden = false;
  audio.pause();
});
document.getElementById('resume').addEventListener('click', () => {
  if (maybeDawn()) return;
  pause.hidden = true;
  audio.resume();
  walk.lock();
});
addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') hud.dataset.muted = String(audio.toggleMute());
  if (event.code === 'Escape' && huntUI.cardOpen) {
    huntUI.closeCard();
    if (maybeDawn()) return;
    pause.hidden = false;
    audio.pause();
    return;
  }
  if (event.code !== 'KeyE' || event.repeat || !entered) return;
  if (huntUI.cardOpen) backToParty();
  else if (!huntUI.dawnOpen && pause.hidden) hunt?.tryOpen();
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  post.resize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(frame);

if (import.meta.env.DEV) window.__rave = { camera, scene, renderer, THREE, get hunt() { return hunt; } };
