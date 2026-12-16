import * as THREE from 'three';
import { BOOTH, DANCEFLOOR, HALL, TRUSS_HEIGHT } from './layout.js';

const BEAM_LENGTH = 9;
const LASER_LENGTH = 30;
const LASER_COUNT = 13;
const WASH_COLOURS = [0xff1a8c, 0x2a5cff, 0x7a1aff, 0x00d0ff];
const BEAM_COLOURS = [0xffffff, 0xff2a9a, 0x30a0ff, 0xffd040];

/** Soft volumetric cone: brighter at the source, fading with distance and at the edges. */
function beamMaterial(colour) {
  return new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color(colour) }, uIntensity: { value: 0.5 } },
    vertexShader: /* glsl */`
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      uniform float uLength;
      void main() {
        vAlong = position.z / ${BEAM_LENGTH.toFixed(1)};
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz; vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColour; uniform float uIntensity;
      varying float vAlong; varying vec3 vNormal; varying vec3 vView;
      void main() {
        float edge = pow(abs(dot(normalize(vView), normalize(vNormal))), 2.0);
        float fade = pow(1.0 - clamp(vAlong, 0.0, 1.0), 1.6);
        gl_FragColor = vec4(uColour * uIntensity * edge * fade, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

function beamGeometry(radius) {
  const geometry = new THREE.ConeGeometry(radius, BEAM_LENGTH, 40, 1, true);
  geometry.translate(0, -BEAM_LENGTH / 2, 0);
  geometry.rotateX(-Math.PI / 2); // apex at origin, opening along +Z so lookAt() aims it
  return geometry;
}

function createMovingHeadRig(heads, scene) {
  return heads.map((head, i) => {
    const origin = head.position.clone().add(new THREE.Vector3(0, -0.4, 0));
    const material = beamMaterial(BEAM_COLOURS[i % BEAM_COLOURS.length]);
    const beam = new THREE.Mesh(beamGeometry(0.55), material);
    beam.position.copy(origin);
    const spot = new THREE.SpotLight(BEAM_COLOURS[i % BEAM_COLOURS.length], 60, 18, 0.16, 0.5, 1.6);
    spot.position.copy(origin);
    scene.add(beam, spot, spot.target);
    return { beam, spot, material, phase: i * 1.7, colour: new THREE.Color() };
  });
}

/**
 * A laser bank: a fan of thin beams. Beams run along the group's +X.
 * @param {{ position: number[], yaw: number, colour: THREE.Color }} options
 */
function createLasers(scene, { position, yaw, colour }) {
  const group = new THREE.Group();
  group.position.set(...position);
  group.rotation.y = yaw;
  const material = new THREE.MeshBasicMaterial({
    color: colour, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const geometry = new THREE.CylinderGeometry(0.006, 0.012, LASER_LENGTH, 6, 1, true);
  geometry.translate(0, LASER_LENGTH / 2, 0);
  geometry.rotateZ(-Math.PI / 2); // beams run along +X, towards the crowd
  const beams = Array.from({ length: LASER_COUNT }, (_, i) => {
    const beam = new THREE.Mesh(geometry, material);
    beam.userData.spread = (i / (LASER_COUNT - 1) - 0.5) * 1.1;
    group.add(beam);
    return beam;
  });
  scene.add(group);
  return { group, beams, material };
}

function createWashes(scene) {
  const spots = [[BOOTH.x + 0.5, 2.2, BOOTH.z - 3.3], [BOOTH.x + 0.5, 2.2, BOOTH.z + 3.3],
    [2, 4.6, HALL.minZ + 1], [2, 4.6, HALL.maxZ - 1],
    [10, 4.6, HALL.minZ + 1], [10, 4.6, HALL.maxZ - 1], [15, 3.5, HALL.centreZ]];
  return spots.map((position, i) => {
    const light = new THREE.PointLight(WASH_COLOURS[i % WASH_COLOURS.length], 0, 16, 1.4);
    light.position.set(...position);
    scene.add(light);
    return light;
  });
}

/** Soft smoke texture drawn once on a canvas. */
function smokeTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 40; i += 1) {
    const x = size * (0.25 + Math.random() * 0.5);
    const y = size * (0.25 + Math.random() * 0.5);
    const r = size * (0.12 + Math.random() * 0.25);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.10)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createSmoke(scene) {
  const texture = smokeTexture();
  return Array.from({ length: 48 }, () => {
    const material = new THREE.SpriteMaterial({
      map: texture, color: 0x8899bb, transparent: true, opacity: 0.08, depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    const s = 4 + Math.random() * 5;
    sprite.scale.set(s, s * 0.6, 1);
    sprite.position.set(
      THREE.MathUtils.lerp(DANCEFLOOR.minX - 2, HALL.maxX, Math.random()),
      0.8 + Math.random() * 3.2,
      THREE.MathUtils.lerp(HALL.minZ + 1, HALL.maxZ - 1, Math.random()),
    );
    sprite.userData.drift = new THREE.Vector3((Math.random() - 0.5) * 0.15, 0, (Math.random() - 0.5) * 0.1);
    scene.add(sprite);
    return sprite;
  });
}

/**
 * The whole light show, driven by the music's beat clock.
 * @param {THREE.Scene} scene
 * @param {THREE.Object3D[]} movingHeads
 */
export function createLightRig(scene, movingHeads) {
  scene.add(new THREE.AmbientLight(0x1a2036, 0.6));
  const entrance = new THREE.PointLight(0xff9a40, 6, 9, 1.6);
  entrance.position.set(14.5, 3.2, HALL.centreZ);
  scene.add(entrance);

  const heads = createMovingHeadRig(movingHeads, scene);
  // Front bank fires from the booth towards the crowd; the back bank answers from the entrance.
  const laserBanks = [
    createLasers(scene, { position: [BOOTH.x + 0.3, 1.35, BOOTH.z], yaw: 0, colour: new THREE.Color(0.1, 1.6, 0.25) }),
    createLasers(scene, { position: [HALL.maxX - 0.6, 3.6, HALL.centreZ], yaw: Math.PI, colour: new THREE.Color(1.6, 0.1, 0.35) }),
  ];
  const washes = createWashes(scene);
  const smoke = createSmoke(scene);
  const strobes = [-2, 9].map((x) => {
    const light = new THREE.PointLight(0xffffff, 0, 40, 1.2);
    light.position.set(x, TRUSS_HEIGHT + 0.5, HALL.centreZ);
    scene.add(light);
    return light;
  });
  const target = new THREE.Vector3();
  const washColour = new THREE.Color();
  const smokeMinX = DANCEFLOOR.minX - 2;
  let strobeEnabled = true;

  return {
    setStrobe(enabled) { strobeEnabled = enabled; },
    /**
     * @param {number} beat beats since the track started (fractional)
     * @param {number} delta seconds since last frame
     */
    update(beat, delta) {
      const bar = Math.floor(beat / 4);
      const inBeat = beat % 1;
      const kick = Math.exp(-inBeat * 6);
      const section = bar % 16; // 16-bar phrases: build, drop, breakdown

      heads.forEach((h, i) => {
        const t = beat * 0.25 + h.phase;
        target.set(
          THREE.MathUtils.lerp(DANCEFLOOR.minX, DANCEFLOOR.maxX, 0.5 + 0.45 * Math.sin(t * 1.3)),
          0,
          HALL.centreZ + 4.2 * Math.sin(t * 0.9 + i),
        );
        h.beam.lookAt(target);
        h.spot.target.position.copy(target);
        h.colour.setHSL(((bar + i * 4) % 16) / 16, 0.9, 0.6);
        h.material.uniforms.uColour.value.copy(h.colour);
        h.spot.color.copy(h.colour);
        const on = section < 12 ? 1 : 0.35;
        h.material.uniforms.uIntensity.value = (0.35 + 0.35 * kick) * on;
        h.spot.intensity = 70 * on;
      });

      // Front lasers in bars 4-11, back lasers in bars 8-15: they overlap at the peak.
      laserBanks.forEach((bank, b) => {
        const on = b === 0 ? section >= 4 && section < 12 : section >= 8;
        bank.group.visible = on;
        if (!on) return;
        const sweep = Math.sin(beat * Math.PI * 0.25 + b * 1.3);
        const tilt = b === 0 ? 0.04 : -0.1; // the back bank hangs high, so it aims down at the crowd
        bank.beams.forEach((beam) => {
          beam.rotation.set(0, beam.userData.spread + sweep * 0.25,
            tilt + 0.12 * Math.sin(beat * 0.5 + beam.userData.spread * 3));
        });
        bank.material.opacity = 0.4 + 0.3 * kick;
      });

      washes.forEach((light, i) => { light.intensity = (i < 2 ? 26 : 18) * (0.3 + 0.7 * kick); });

      const strobeOn = strobeEnabled && section >= 8 && section < 10;
      const flash = strobeOn && (beat * 4) % 1 < 0.12 ? 900 : 0;
      strobes.forEach((light) => { light.intensity = flash; });

      washColour.setHex(WASH_COLOURS[bar % WASH_COLOURS.length]);
      smoke.forEach((sprite) => {
        sprite.position.addScaledVector(sprite.userData.drift, delta);
        const p = sprite.position;
        if (p.x > HALL.maxX) p.x = smokeMinX;
        if (p.x < smokeMinX) p.x = HALL.maxX;
        if (p.z > HALL.maxZ - 1) p.z = HALL.minZ + 1;
        if (p.z < HALL.minZ + 1) p.z = HALL.maxZ - 1;
        sprite.material.color.copy(washColour).multiplyScalar(0.25 + 0.25 * kick);
        sprite.material.rotation += delta * 0.02;
      });
    },
  };
}
