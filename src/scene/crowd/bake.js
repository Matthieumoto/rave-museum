import { Quaternion, Vector3 } from 'three';
import { boneName } from './rig.js';
import { MOVES, mirrored } from './moves.js';

// Every move is turned once, while loading, into a loop of skinning matrices. Playing it back is
// then a cheap blend between two frames, and its footprint (how much room it takes) is known.
export const FRAMES_PER_BEAT = 12;
const SECONDS_PER_BEAT = 60 / 124;
const FLESH = 0.07; // half thickness of a hand or a shoe around its bone, in metres
const BLEND_BEATS = 1; // captured clips: how long the end melts into the start
const UP = new Vector3(0, 1, 0);
// Joints that can be the furthest from the body; the others always stay inside them.
const EXTREMITY = /^(head|shoulder|upperarm|lowerarm|hand|(index|middle|pinky|thumb)_(03|end)|lowerleg|foot|ball)_?/;

/** Captured grooves: the calm parts of the scans' own clips. Jumps, kicks and turns are left out. */
export const CAPTURED = [
  { name: 'groove', from: 'dancer_manuel', start: 4.17, seconds: 3.73, beats: 8, energy: 0.45 },
  { name: 'shoulders', from: 'dancer_manuel', start: 9.5, seconds: 4.07, beats: 8, energy: 0.5 },
  { name: 'swing', from: 'dancer_manuel', start: 33.77, seconds: 3.67, beats: 8, energy: 0.6 },
];
export const CAPTURED_IDLE = { name: 'watch', from: 'dancer_sophia', start: 2, seconds: 32 * SECONDS_PER_BEAT, beats: 32, energy: 0 };

/**
 * @typedef {Object} Loop
 * @property {string} name
 * @property {number} beats
 * @property {number} frames
 * @property {number} energy
 * @property {number} radius metres: no joint ever leaves this circle, centred on the dancer
 * @property {{ x: number, z: number }} centre where that circle was before centring
 * @property {Float32Array} data frames × bones × 12
 */

/** Smallest circle around a cloud of [x, z, x, z...] points (Badoiu-Clarkson iteration). */
function enclosingCircle(points) {
  let x = 0;
  let z = 0;
  let radius = 0;
  for (let step = 1; step <= 160; step += 1) {
    let far = 0;
    radius = 0;
    for (let i = 0; i < points.length; i += 2) {
      const d = Math.hypot(points[i] - x, points[i + 1] - z);
      if (d > radius) { radius = d; far = i; }
    }
    if (step === 160) break;
    x += (points[far] - x) / (step + 1);
    z += (points[far + 1] - z) / (step + 1);
  }
  return { x, z, radius };
}

/**
 * Bake a loop, then centre it on the room it needs: arms reach forward, so the middle of a
 * dancer's space is in front of the hips. Dancers can then stand close without ever touching.
 */
function record(rig, { name, beats, energy }, poseAt) {
  const frames = beats * FRAMES_PER_BEAT;
  const stride = rig.count * 12;
  const data = new Float32Array(frames * stride);
  const reach = [];
  for (let f = 0; f < frames; f += 1) {
    poseAt(f / FRAMES_PER_BEAT);
    rig.position.forEach((p, i) => { if (EXTREMITY.test(rig.bones[i].name)) reach.push(p.x, p.z); });
    rig.write(data, f * stride);
  }
  const circle = enclosingCircle(reach);
  for (let i = 0; i < data.length; i += 12) { data[i + 3] -= circle.x; data[i + 11] -= circle.z; }
  return { name, beats, frames, energy, radius: circle.radius + FLESH, centre: { x: circle.x, z: circle.z }, data };
}

/** @returns {Loop} */
export function bakeWritten(rig, name, move, style, flip = false) {
  return record(rig, { name, ...move }, (beat) => {
    const pose = move.pose(beat + style.lag, style);
    rig.solve(flip ? mirrored(pose) : pose);
  });
}

/** Local rotations and hip position of a captured clip, for the bones of this skeleton. */
function reader(clip, bones) {
  const index = new Map(bones.map((b, i) => [b.name, i]));
  const rotations = [];
  let hipTrack = null;
  clip.tracks.forEach((track) => {
    const dot = track.name.lastIndexOf('.');
    const bone = index.get(boneName(track.name.slice(0, dot)));
    if (bone === undefined) return;
    if (track.name.endsWith('.quaternion')) rotations.push({ bone, at: track.createInterpolant() });
    else if (track.name.endsWith('.position') && bones[bone].name === 'hip') hipTrack = track.createInterpolant();
  });
  return (time) => {
    const locals = [];
    rotations.forEach(({ bone, at }) => { locals[bone] = new Quaternion().fromArray(at.evaluate(time)); });
    return { locals, hip: new Vector3().fromArray(hipTrack.evaluate(time)).multiplyScalar(0.01) };
  };
}

/**
 * Cut a captured clip into a loop that stays on the spot: its drift across the floor and its
 * average direction are removed, and the last beat melts into the first.
 * @returns {Loop}
 */
export function bakeCaptured(rig, clip, source, sourceStanding, flip = false) {
  const read = reader(clip, rig.bones);
  const hips = rig.at('hip');
  const mirror = rig.bones.map(({ name }) => {
    const other = name.replace(/_([lr])$/, (_, side) => (side === 'l' ? '_r' : '_l'));
    return rig.bones.findIndex((b) => b.name === other);
  });
  const bindInverse = rig.bones.map((_, i) => {
    const q = new Quaternion();
    rig.bones[i].inverseBind.decompose(new Vector3(), q, new Vector3());
    return q;
  });
  const scale = source.seconds / source.beats;

  function sample(beat) {
    const now = read(source.start + beat * scale);
    const left = source.beats - beat;
    if (left < BLEND_BEATS) {
      const w = 1 - left / BLEND_BEATS;
      const t = w * w * (3 - 2 * w);
      const before = read(Math.max(0, source.start + (beat - source.beats) * scale));
      now.locals.forEach((q, i) => q.slerp(before.locals[i], t));
      now.hip.lerp(before.hip, t);
    }
    return now;
  }

  const centre = new Vector3();
  let sin = 0;
  let cos = 0;
  const forward = new Vector3();
  const count = source.beats * 4;
  for (let i = 0; i < count; i += 1) {
    const { locals, hip } = sample(i / 4);
    centre.addScaledVector(hip, 1 / count);
    forward.set(0, 0, 1).applyQuaternion(locals[hips].clone().multiply(bindInverse[hips]));
    sin += forward.x; cos += forward.z;
  }
  const straighten = new Quaternion().setFromAxisAngle(UP, -Math.atan2(sin, cos));

  return record(rig, source, (beat) => {
    const { locals, hip } = sample(beat);
    hip.set(hip.x - centre.x, hip.y + rig.standing - sourceStanding, hip.z - centre.z).applyQuaternion(straighten);
    locals[hips].premultiply(straighten);
    rig.playback(locals, hip);
    if (!flip) return;
    const turned = mirror.map((other) => {
      const q = rig.rotation[other].clone().multiply(bindInverse[other]);
      return new Quaternion(q.x, -q.y, -q.z, q.w);
    });
    const world = turned.map((q, i) => q.multiply(bindInverse[i].clone().invert()));
    const flipped = world.map((q, i) => (i === hips || rig.bones[i].parent < 0 ? q.clone()
      : world[rig.bones[i].parent].clone().invert().multiply(q)));
    rig.playback(flipped, hip.setX(-hip.x));
  });
}

/** Personal takes on a move, so two people doing the same step still look different. */
export const STYLES = [
  { energy: 1, stance: 0.02, lean: 0, arms: 1, lag: 0 },
  { energy: 0.65, stance: 0.06, lean: 0.07, arms: -1, lag: -0.07 },
];

/** The written repertoire, each move in every style; odd styles are mirrored. @returns {Loop[]} */
export function bakeRepertoire(rig) {
  return Object.entries(MOVES).flatMap(([name, move]) =>
    STYLES.map((style, k) => bakeWritten(rig, name, move, style, k % 2 === 1)));
}

/** The loops of one body, and what the crowd needs to pick from them. */
export function bakeLoops(rig, captures) {
  const captured = CAPTURED.flatMap((clip) => [false, true].map((flip) =>
    bakeCaptured(rig, captures.get(clip.from).clip, clip, captures.get(clip.from).standing, flip)));
  const idle = [false, true].map((flip) =>
    bakeCaptured(rig, captures.get(CAPTURED_IDLE.from).clip, CAPTURED_IDLE, captures.get(CAPTURED_IDLE.from).standing, flip));
  return { dances: [...bakeRepertoire(rig), ...captured], idle };
}
