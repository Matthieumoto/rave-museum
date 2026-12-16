import * as THREE from 'three';
import { createWarehouse } from './scene/warehouse.js';
import { createStage } from './scene/stage.js';
import { createLightRig } from './scene/lights.js';
import { createCrowd } from './scene/crowd.js';
import { createCity } from './scene/city.js';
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

async function build() {
  const [warehouse, stage] = await Promise.all([createWarehouse(), createStage()]);
  scene.add(createCity(), warehouse, stage.group);
  lights = createLightRig(scene, stage.movingHeads);
  crowd = await createCrowd(scene);
}

function enter(withStrobe) {
  lights?.setStrobe(withStrobe);
  audio.start();
  audio.resume();
  overlay.classList.add('hidden');
  pause.hidden = true;
  walk.lock();
}

function frame() {
  timer.update();
  const delta = Math.min(timer.getDelta(), 0.1);
  const time = timer.getElapsed();
  walk.update(delta);
  lights?.update(audio.beat(time), delta);
  crowd?.update(delta);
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
  pause.hidden = false;
  audio.pause();
});
document.getElementById('resume').addEventListener('click', () => {
  pause.hidden = true;
  audio.resume();
  walk.lock();
});
addEventListener('keydown', (event) => {
  if (event.code === 'KeyM') hud.dataset.muted = String(audio.toggleMute());
});
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  post.resize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(frame);

if (import.meta.env.DEV) window.__rave = { camera, scene, renderer };
