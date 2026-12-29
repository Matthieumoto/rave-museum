import * as THREE from 'three';
import { BOOTH, HALL, TRUSS, WALLS } from './layout.js';
import { createLasers, distanceToWall } from './lasers.js';
import { BARS_PER_PHRASE, kickAt, showAt } from './show.js';

const LASERS_PER_BANK = 11;
// One mood per 16-bar phrase: [behind the DJ, washes, moving heads, lasers]
const PALETTES = [
  [0x4a7bff, 0xff1a8c, 0xff5ab4, 0x2cff50],
  [0xff2f6a, 0x5a24ff, 0x38b6ff, 0x18e0ff],
  [0x18c8a8, 0x2a5cff, 0xffc02e, 0xff2050],
  [0xff7a1a, 0xd01aff, 0x9d6bff, 0x2cff50],
].map((row) => row.map((hex) => new THREE.Color(hex)));
const UV = new THREE.Color(0x5a18ff);
const WHITE = new THREE.Color(0xffffff);
const SMILEY_YELLOW = new THREE.Color(1, 0.72, 0.02);

/** Where each moving head points, one choreography per section of the music. */
const HEAD_MOVES = {
  drop(i, side, beat, out) {
    const t = beat * Math.PI / 8;
    out.set(2.5 + 6.5 * Math.sin(t + i * 0.45), 0, HALL.centreZ + side * (2.2 + 3.4 * Math.cos(t * 2)));
  },
  groove(i, side, beat, out) {
    const t = beat * Math.PI / 16 + i * 1.05;
    out.set(1 + 5 * Math.sin(t), 0, HALL.centreZ + 4 * Math.cos(t * 1.3));
  },
  breakdown(i, side, beat, out) {
    out.set(TRUSS.x + 9 + 1.2 * Math.sin(beat * 0.2 + i), 4.6, HALL.centreZ + side * 7);
  },
  build(i, side, beat, out, progress) {
    const spread = 4.5 * (1 - progress);
    const t = beat * Math.PI * (0.25 + 0.5 * progress);
    out.set(0.5 + spread * Math.sin(t + i), 0, HALL.centreZ + spread * Math.cos(t + i));
  },
};

/** The spotlight behind the DJ is the only one that casts shadows: it draws the crowd's outlines. */
function createBacklight(scene) {
  const light = new THREE.SpotLight(0xffffff, 0, 34, 0.98, 0.45, 1.1);
  light.position.set(WALLS.minX + 0.5, 5.25, BOOTH.z);
  light.target.position.set(1.5, 0.2, HALL.centreZ);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 32;
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.02;
  light.shadow.radius = 2;
  scene.add(light, light.target);
  return light;
}

/**
 * The whole light show, driven by the music's beat clock.
 * @param {THREE.Scene} scene
 * @param {{ movingHeads: object[], smiley: THREE.Mesh, noise: THREE.Data3DTexture }} options
 */
export function createLightRig(scene, { movingHeads, smiley, noise }) {
  scene.add(new THREE.HemisphereLight(0x2a3a66, 0x140c14, 0.5));
  const point = (colour, distance, decay, ...position) => {
    const light = new THREE.PointLight(colour, 0, distance, decay);
    light.position.set(...position);
    scene.add(light);
    return light;
  };
  const entrance = point(0xff9a40, 9, 1.6, 14.9, 3.2, HALL.centreZ);
  entrance.intensity = 7;
  const washes = [
    point(0xffffff, 15, 1.4, TRUSS.x - 0.7, 4.2, BOOTH.z - 3.3), point(0xffffff, 15, 1.4, TRUSS.x - 0.7, 4.2, BOOTH.z + 3.3),
    point(0xffffff, 16, 1.4, 4, 4.7, HALL.minZ + 1.2), point(0xffffff, 16, 1.4, 4, 4.7, HALL.maxZ - 1.2),
  ];
  const neon = point(SMILEY_YELLOW, 9, 1.4, BOOTH.x - 0.4, 2.7, BOOTH.z); // in front of the DJ, or their face stays black
  const strobe = point(0xffffff, 40, 1.1, 1, 5.2, HALL.centreZ);
  const backlight = createBacklight(scene);
  const spots = movingHeads.map((head) => {
    const spot = new THREE.SpotLight(0xffffff, 0, 24, 0.075, 0.6, 0.6);
    spot.position.copy(head.origin);
    scene.add(spot, spot.target);
    return spot;
  });

  // Lasers fire over people's heads, as the safety rules ask: from the speaker walls and the door.
  const laserSources = [
    { origin: new THREE.Vector3(BOOTH.x + 0.1, 2.72, BOOTH.z - 3.15), yaw: 0.16 },
    { origin: new THREE.Vector3(BOOTH.x + 0.1, 2.72, BOOTH.z + 3.15), yaw: -0.16 },
    { origin: new THREE.Vector3(HALL.maxX - 0.3, 3.9, HALL.centreZ), yaw: Math.PI },
  ];
  const lasers = createLasers({
    capacity: laserSources.length * LASERS_PER_BANK, noise, sheetOrigin: new THREE.Vector3(BOOTH.x - 1.2, 2.5, BOOTH.z),
  });
  scene.add(...lasers.objects);

  // What the haze needs to know, read by post.js. Colours are the light scattered per metre.
  const haze = {
    heads: movingHeads.map((head) => ({ origin: head.origin, direction: head.direction, colour: new THREE.Color(), length: 10 })),
    glows: [...washes, smiley, entrance].map((lamp) => ({ origin: lamp.position, colour: new THREE.Color() })),
    key: { light: backlight, colour: new THREE.Color() },
    flash: 0,
  };
  const mood = { rim: new THREE.Color(), blacklight: 0.1 };

  const target = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const colour = new THREE.Color();
  const palette = PALETTES[0].map((c) => c.clone());
  const headLevel = movingHeads.map(() => 0);
  let backLevel = 0;
  let neonLevel = 0;
  let washLevel = 0;
  let strobeEnabled = true;

  function updateHeads(show, beat, kick, ease) {
    movingHeads.forEach((head, i) => {
      const side = i < movingHeads.length / 2 ? -1 : 1;
      HEAD_MOVES[show.section](i, side, beat, target, show.progress);
      head.aim(target, ease(show.section === 'drop' ? 5 : 2.5));
      // In the drop, odd and even fixtures answer each other every two beats.
      const answer = Math.floor(beat / 2) % 2 === i % 2 ? 1 : 0.25;
      const goal = { drop: answer * (0.65 + 0.35 * kick), groove: 0.55, breakdown: 0.16, build: 0.3 + 0.7 * show.progress }[show.section];
      headLevel[i] += (goal - headLevel[i]) * ease(14);
      colour.copy(palette[2]).lerp(WHITE, i % 2 ? 0.55 : 0.05);
      const length = distanceToWall(head.origin, head.direction);
      spots[i].color.copy(colour);
      spots[i].intensity = 13 * headLevel[i];
      spots[i].target.position.copy(head.origin).addScaledVector(head.direction, 5);
      head.lens.color.copy(colour).multiplyScalar(0.05 + 7 * headLevel[i]);
      haze.heads[i].colour.copy(colour).multiplyScalar(headLevel[i]);
      haze.heads[i].length = length;
    });
  }

  function updateLasers(show, beat, kick, time, pixel) {
    lasers.begin();
    const { section, phraseBar, progress } = show;
    const level = [
      section === 'drop' ? 1 : section === 'build' ? 0.35 * progress : 0,
      section === 'drop' ? 1 : section === 'build' ? 0.35 * progress : 0,
      (section === 'drop' && phraseBar >= 4) || section === 'groove' ? 0.8 : 0,
    ];
    laserSources.forEach(({ origin, yaw }, bank) => {
      if (level[bank] < 0.02) return;
      colour.copy(palette[3]).multiplyScalar(level[bank] * (3.2 + 2.4 * kick));
      if (bank === 2) colour.setRGB(level[2] * 5, level[2] * 0.25, level[2] * 0.9);
      const open = section === 'build' ? progress : 0.75 + 0.25 * Math.sin(beat * Math.PI / 8 + bank);
      const swing = Math.sin(beat * Math.PI / 8 + bank * 1.6);
      for (let i = 0; i < LASERS_PER_BANK; i += 1) {
        const spread = (i / (LASERS_PER_BANK - 1) - 0.5) * 1.05 * open;
        const angle = yaw + spread + swing * 0.12;
        const pitch = (bank === 2 ? -0.02 : 0.03) + (bank === 2 ? 0.028 : 0.055) * Math.sin(beat * Math.PI / 4 + spread * 5);
        direction.set(Math.cos(angle) * Math.cos(pitch), Math.sin(pitch), Math.sin(angle) * Math.cos(pitch));
        lasers.add(origin, direction, colour);
      }
    });
    const sky = section === 'breakdown' ? Math.min(1, progress * 4) : section === 'build' ? 1 - progress : 0;
    lasers.sheet.material.uniforms.uColour.value.copy(palette[3]).multiplyScalar(0.55 * sky);
    lasers.sheet.rotation.z = 0.012 * Math.sin(beat * 0.3);
    lasers.end(time, pixel);
  }

  return {
    haze, mood, backlight,
    setStrobe(enabled) { strobeEnabled = enabled; },
    /**
     * @param {number} beat beats since the track started (fractional)
     * @param {number} delta seconds since last frame
     * @param {number} time seconds, for the drifting smoke
     * @param {number} pixel size of a pixel one metre away
     */
    update(beat, delta, time, pixel) {
      const show = showAt(beat);
      const kick = kickAt(beat);
      const ease = (speed) => 1 - Math.exp(-speed * delta);
      const goal = PALETTES[Math.floor(show.bar / BARS_PER_PHRASE) % PALETTES.length];
      palette.forEach((c, i) => c.lerp(show.section === 'breakdown' && i < 2 ? UV : goal[i], ease(2)));

      updateHeads(show, beat, kick, ease);
      updateLasers(show, beat, kick, time, pixel);

      const back = { drop: 0.55 + 0.75 * kick, groove: 0.45 + 0.3 * kick, breakdown: 0.3, build: 0.3 + 0.8 * show.progress }[show.section];
      backLevel += (back - backLevel) * ease(18);
      backlight.color.copy(palette[0]).lerp(WHITE, 0.12);
      backlight.intensity = 95 * backLevel;
      haze.key.colour.copy(backlight.color).multiplyScalar(backLevel);

      const wash = { drop: 0.35 + 0.75 * kick, groove: 0.4 + 0.4 * kick, breakdown: 0.4, build: 0.25 + 0.4 * kick }[show.section];
      washLevel += (wash - washLevel) * ease(20);
      washes.forEach((light, i) => {
        light.color.copy(i % 2 ? palette[1] : palette[0]);
        light.intensity = (i < 2 ? 16 : 13) * washLevel;
        haze.glows[i].colour.copy(light.color).multiplyScalar(washLevel);
      });

      // The neon is the only thing left burning in the breakdown.
      const buzz = 0.96 + 0.04 * Math.sin(time * 47);
      const glow = { drop: 0.55 + 0.45 * kick, groove: 0.6 + 0.2 * kick, breakdown: 1, build: 0.75 }[show.section];
      neonLevel += (glow * buzz - neonLevel) * ease(20);
      neon.intensity = 5 * neonLevel;
      smiley.material.color.copy(SMILEY_YELLOW).multiplyScalar(5.5 * neonLevel);
      haze.glows[washes.length].colour.copy(SMILEY_YELLOW).multiplyScalar(0.34 * neonLevel);
      haze.glows[washes.length + 1].colour.copy(entrance.color).multiplyScalar(0.4);

      // Two bars of strobe in the middle of the drop, never in the first one: people need a warning.
      const strobing = strobeEnabled && show.bar >= BARS_PER_PHRASE && show.section === 'drop'
        && show.phraseBar >= 4 && show.phraseBar < 6;
      haze.flash = strobing && (beat * 2) % 1 < 0.14 ? 1 : 0; // four flashes a second, soft enough to still see the room
      strobe.intensity = 55 * haze.flash;

      mood.rim.copy(backlight.color).multiplyScalar(0.9 * backLevel);
      mood.blacklight = show.section === 'breakdown' ? 0.5 : 0.08 + 0.1 * kick;
    },
  };
}
