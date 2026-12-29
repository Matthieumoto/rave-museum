import * as THREE from 'three';
import { createWarehouse } from './scene/warehouse.js';
import { createStage } from './scene/stage.js';
import { createLightRig } from './scene/lights.js';
import { createCrowd } from './scene/crowd/index.js';
import { createSmokeNoise } from './scene/smoke.js';
import { createCity } from './scene/city.js';
import { ARCHIVES } from './archives/data.js';
import { createHunt } from './archives/hunt.js';
import { createHuntUI } from './archives/ui.js';
import { BPM, createAudio } from './scene/audio.js';
import { BOOTH, PILLARS, START } from './scene/layout.js';
import { createWalkControls } from './controls.js';
import { createPost } from './post.js';

const canvas = document.getElementById('scene');
const overlay = document.getElementById('overlay');
const status = document.getElementById('status');
const hud = document.getElementById('hud');
const pause = document.getElementById('pause');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020306);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 400);
camera.position.set(...START.position);
camera.lookAt(...START.lookAt);

const walk = createWalkControls(camera, canvas);
const noise = createSmokeNoise();
const post = createPost(renderer, scene, camera, noise);
const audio = createAudio();
const timer = new THREE.Timer();
let stage = null;
let lights = null;
let crowd = null;
let hunt = null;
const huntUI = createHuntUI();
let entered = false;
let dawnShown = false;
const DJ = new THREE.Vector3(BOOTH.x, 1.5, BOOTH.z);

/** One soft picture of the empty hall, so metal and plastic have something to reflect. */
function captureReflections() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(scene, 0.03, 0.1, 60, { position: new THREE.Vector3(0, 2.2, -6) }).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();
}

async function build() {
  const [warehouse, builtStage] = await Promise.all([createWarehouse(), createStage()]);
  stage = builtStage;
  scene.add(createCity(), warehouse, stage.group);
  lights = createLightRig(scene, { ...stage, noise });
  lights.update(0, 1, 0, post.pixel);
  captureReflections();
  const boxes = [...PILLARS, ...stage.boxes];
  // Nobody dances on an archive, or right in front of one.
  const keepClear = ARCHIVES.map(({ place: { position: [x, , z] } }) => ({ x, z, radius: 0.6 }));
  crowd = await createCrowd(scene, { boxes, keepClear, decks: stage.decks });
  walk.setObstacles(boxes, crowd.collide);
  post.setLights(lights.haze);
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

/** Move the whole party to a moment of the music, without drawing it. */
function advance(beat, delta, time) {
  walk.update(delta);
  audio.listen(camera.position.distanceTo(DJ));
  lights?.update(beat, delta, time, post.pixel);
  stage?.update(delta);
  if (crowd) {
    crowd.mood.rim.value.copy(lights.mood.rim);
    crowd.mood.blacklight.value = lights.mood.blacklight;
    crowd.update(beat, delta, camera);
  }
  if (entered && !huntUI.cardOpen) hunt?.update(time);
}

function frame() {
  timer.update();
  const delta = Math.min(timer.getDelta(), 0.1);
  const time = timer.getElapsed();
  advance(audio.beat(time), delta, time);
  post.render(time, delta);
}

let loading = true;
THREE.DefaultLoadingManager.onProgress = (_url, loaded, total) => {
  if (!loading) return; // never write over an error message
  status.textContent = loaded < total ? `Loading the warehouse… ${Math.round((loaded / total) * 100)}%` : 'Setting up the party…';
};

build()
  .then(() => {
    loading = false;
    // Looking around needs a mouse that the page can hold: say so instead of failing on a phone.
    status.textContent = canvas.requestPointerLock ? '' : 'This museum needs a computer with a mouse and a keyboard.';
    overlay.classList.add('ready');
    document.getElementById('enter').addEventListener('click', () => enter(true));
    document.getElementById('enter-safe').addEventListener('click', () => enter(false));
  })
  .catch((error) => {
    loading = false;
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
  post.resize();
});
renderer.setAnimationLoop(frame);

if (import.meta.env.DEV) {
  window.__rave = {
    camera, scene, renderer, post, audio, THREE,
    /** Jump to a beat, a few seconds of run-up included, and draw one picture (tests, screenshots). */
    step(beat, runUp = 48) {
      const delta = 1 / 24;
      for (let i = runUp; i >= 0; i -= 1) advance(Math.max(0, beat - i * delta * (BPM / 60)), delta, (beat * 60) / BPM - i * delta);
      renderer.info.autoReset = false;
      renderer.info.reset();
      post.render((beat * 60) / BPM, delta);
    },
    get hunt() { return hunt; }, get crowd() { return crowd; }, get lights() { return lights; }, get stage() { return stage; },
  };
}
