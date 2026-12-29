import { Matrix4, Quaternion, Vector3, Euler } from 'three';

// Both Renderpeople scans share one skeleton in a true T-pose, facing +Z, left arm along +X.
// A pose is written as "how far each part turns away from the T-pose" plus targets for the hands
// and feet, which two-bone IK then reaches. So one move fits every body, and feet stay planted.
const CM = 0.01;
const UP = new Vector3(0, 1, 0);
const REACH = 0.985; // never fully lock an elbow or a knee
const KNEE_FORWARD = new Vector3(0, 0, 1);
const ELBOW_BACK = new Vector3(0, 0, -1);
const SIDES = [{ id: 'l', sign: 1 }, { id: 'r', sign: -1 }]; // index 0 is the dancer's left
// Finger joints: how far they curl (radians) for a relaxed hand and for a fist.
const CURL = { '01': [0.45, 1.2], '02': [0.6, 1.65], '03': [0.35, 1.1] };

/** "rp_manuel_animated_001_dancing_upperarm_l_024" becomes "upperarm_l". */
export const boneName = (raw) => raw.replace(/^rp_[a-z]+_animated_\d+_[a-z]+_/, '').replace(/_\d+$/, '');

/**
 * @typedef {Object} BoneInfo
 * @property {string} name clean name
 * @property {number} parent index, or -1
 * @property {Vector3} offset position in the parent, in centimetres
 * @property {Matrix4} inverseBind mesh space to bone space
 */

/** Read the bones of a loaded SkinnedMesh. @returns {BoneInfo[]} */
export function describeSkeleton(skeleton) {
  return skeleton.bones.map((bone, i) => ({
    name: boneName(bone.name),
    parent: skeleton.bones.indexOf(bone.parent),
    offset: bone.position.clone(),
    inverseBind: skeleton.boneInverses[i],
  }));
}

/** Rotation whose axes are (x, y, x × y); both inputs must be perpendicular unit vectors. */
function frame(x, y, target) {
  const z = new Vector3().crossVectors(x, y);
  return target.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

/** @param {BoneInfo[]} bones parents before children */
export function createRig(bones) {
  const count = bones.length;
  const index = new Map(bones.map((b, i) => [b.name, i]));
  const at = (name) => {
    if (!index.has(name)) throw new Error(`Dancer skeleton has no bone "${name}"`);
    return index.get(name);
  };

  // T-pose, from the inverse bind matrices.
  const bindRotation = [];
  const bindPosition = [];
  let unit = 1;
  bones.forEach((bone) => {
    const position = new Vector3();
    const rotation = new Quaternion();
    const scale = new Vector3();
    bone.inverseBind.clone().invert().decompose(position, rotation, scale);
    bindPosition.push(position);
    bindRotation.push(rotation);
    unit = scale.x;
  });
  const metresPerUnit = CM / unit;
  bindPosition.forEach((p) => p.multiplyScalar(metresPerUnit));
  const bindLocal = bones.map((bone, i) => (bone.parent < 0 ? bindRotation[i].clone()
    : bindRotation[bone.parent].clone().invert().multiply(bindRotation[i])));
  const offsets = bones.map((bone) => bone.offset.clone().multiplyScalar(CM));

  const hips = at('hip');
  const spine = ['spine_01', 'spine_02', 'spine_03'].map(at);
  const neck = at('neck');
  const head = at('head');
  const limb = (names, pole) => {
    const [upper, lower, end] = names.map(at);
    const direction = (a, b) => bindPosition[b].clone().sub(bindPosition[a]).normalize();
    const rest = (dir) => {
      const hinge = new Vector3().crossVectors(dir, pole.clone().negate()).normalize();
      return frame(dir, hinge, new Quaternion()).invert();
    };
    return {
      upper, lower, end,
      upperLength: bindPosition[upper].distanceTo(bindPosition[lower]),
      lowerLength: bindPosition[lower].distanceTo(bindPosition[end]),
      upperRest: rest(direction(upper, lower)),
      lowerRest: rest(direction(lower, end)),
    };
  };
  const arms = SIDES.map(({ id }) => ({ shoulder: at(`shoulder_${id}`), ...limb([`upperarm_${id}`, `lowerarm_${id}`, `hand_${id}`], ELBOW_BACK) }));
  const legs = SIDES.map(({ id }) => {
    const leg = { ball: at(`ball_${id}`), ...limb([`upperleg_${id}`, `lowerleg_${id}`, `foot_${id}`], KNEE_FORWARD) };
    return { ...leg, ballOffset: bindPosition[leg.ball].clone().sub(bindPosition[leg.end]) };
  });
  // Shoe soles are 2.5 cm under the ball joint.
  const ground = Math.min(...legs.map((l) => bindPosition[l.ball].y)) - 0.025;
  const ankleHeight = legs.map((l) => bindPosition[l.end].y - ground);
  const standing = bindPosition[hips].y - ground;

  const fingers = [];
  bones.forEach(({ name }, i) => {
    const match = /^(index|middle|ring|pinky)_(0[123])_([lr])$/.exec(name);
    if (match) fingers[i] = { side: match[3] === 'l' ? 0 : 1, curl: CURL[match[2]] };
  });

  const rotation = bones.map(() => new Quaternion()); // world
  const position = bones.map(() => new Vector3()); // world, metres
  const solved = new Uint8Array(count);

  // Scratch objects: poses are solved thousands of times while loading.
  const euler = new Euler(0, 0, 0, 'YXZ');
  const q = new Quaternion();
  const chest = new Quaternion();
  const v = new Vector3();
  const target = new Vector3();
  const pole = new Vector3();
  const along = new Vector3();
  const joint = new Vector3();
  const upperDir = new Vector3();
  const lowerDir = new Vector3();
  const hinge = new Vector3();

  const turn = ({ pitch = 0, yaw = 0, roll = 0 }, share = 1, out = q) =>
    out.setFromEuler(euler.set(pitch * share, yaw * share, roll * share));

  /** Place a bone from its parent, with a rotation given relative to the T-pose. */
  function place(i, delta) {
    const { parent } = bones[i];
    position[i].copy(offsets[i]).applyQuaternion(rotation[parent]).add(position[parent]);
    rotation[i].copy(delta).multiply(bindRotation[i]);
    solved[i] = 1;
  }

  /** Bend a two-bone limb so its end reaches `target`; the joint points towards `pole`. */
  function reach(l, deltaUpper, deltaLower) {
    const from = position[l.upper];
    along.subVectors(target, from);
    const max = (l.upperLength + l.lowerLength) * REACH;
    const min = Math.abs(l.upperLength - l.lowerLength) + 0.05;
    const distance = Math.min(max, Math.max(min, along.length()));
    along.normalize();
    const cos = (l.upperLength ** 2 + distance ** 2 - l.lowerLength ** 2) / (2 * l.upperLength * distance);
    pole.addScaledVector(along, -pole.dot(along)).normalize();
    joint.copy(from).addScaledVector(along, l.upperLength * cos)
      .addScaledVector(pole, l.upperLength * Math.sqrt(Math.max(0, 1 - cos * cos)));
    upperDir.subVectors(joint, from).normalize();
    lowerDir.copy(from).addScaledVector(along, distance).sub(joint).normalize();
    hinge.crossVectors(upperDir, pole.negate()).normalize();
    frame(upperDir, hinge, deltaUpper).multiply(l.upperRest);
    hinge.addScaledVector(lowerDir, -hinge.dot(lowerDir)).normalize();
    frame(lowerDir, hinge, deltaLower).multiply(l.lowerRest);
  }

  const deltaUpper = new Quaternion();
  const deltaLower = new Quaternion();
  const deltaHips = new Quaternion();
  const deltaFoot = new Quaternion();
  const deltaYaw = new Quaternion();

  /** Everything the pose did not set (fingers, face, twist bones) follows its parent. */
  function finish(locals) {
    for (let i = 0; i < count; i += 1) {
      if (solved[i]) continue;
      const { parent } = bones[i];
      if (parent < 0) { position[i].set(0, 0, 0); rotation[i].copy(bindRotation[i]); continue; }
      position[i].copy(offsets[i]).applyQuaternion(rotation[parent]).add(position[parent]);
      rotation[i].copy(rotation[parent]).multiply(locals?.[i] ?? bindLocal[i]);
    }
  }

  return {
    bones, count, metresPerUnit, bindPosition, position, rotation, standing, ground, at,
    armLength: arms[0].upperLength + arms[0].lowerLength,

    /** Solve a written pose (see moves.js for the fields). */
    solve(pose) {
      solved.fill(0);
      turn(pose.hips, 1, deltaHips);
      position[hips].set(pose.hips.x, standing + pose.hips.y, pose.hips.z);
      rotation[hips].copy(deltaHips).multiply(bindRotation[hips]);
      solved[hips] = 1;
      spine.forEach((bone, k) => place(bone, turn(pose.torso, (k + 1) / 3, chest).premultiply(deltaHips)));
      turn(pose.torso, 1, chest).premultiply(deltaHips);
      place(neck, turn(pose.head, 0.45).premultiply(chest));
      place(head, turn(pose.head, 1).premultiply(chest));

      arms.forEach((arm, s) => {
        const { sign } = SIDES[s];
        const hand = pose.hands[s];
        // The collarbone lifts with the arm, otherwise raised shoulders collapse.
        const lift = Math.max(0, hand.up) * 0.5;
        q.setFromEuler(euler.set(0, -sign * Math.max(0, hand.fwd) * 0.18, sign * lift)).premultiply(chest);
        place(arm.shoulder, q);
        position[arm.upper].copy(offsets[arm.upper]).applyQuaternion(rotation[arm.shoulder]).add(position[arm.shoulder]);
        if (hand.world) target.fromArray(hand.world);
        else {
          target.set(sign * hand.out, hand.up, hand.fwd).multiplyScalar(arm.upperLength + arm.lowerLength)
            .applyQuaternion(chest).add(position[arm.upper]);
        }
        const [out, up, fwd] = hand.elbow ?? [0.55, -0.75, -0.35];
        pole.set(sign * out, up, fwd).applyQuaternion(chest);
        reach(arm, deltaUpper, deltaLower);
        place(arm.upper, deltaUpper);
        place(arm.lower, deltaLower);
        q.setFromEuler(euler.set(0, 0, -sign * (hand.wrist ?? 0))).premultiply(deltaLower);
        place(arm.end, q);
      });

      legs.forEach((leg, s) => {
        const { sign } = SIDES[s];
        const foot = pose.feet[s];
        position[leg.upper].copy(offsets[leg.upper]).applyQuaternion(rotation[hips]).add(position[hips]);
        deltaYaw.setFromAxisAngle(UP, foot.yaw);
        deltaFoot.setFromEuler(euler.set(foot.heel, foot.yaw, 0));
        // The heel lifts around the ball of the foot, which stays where the step put it.
        v.copy(leg.ballOffset).applyQuaternion(deltaYaw);
        target.set(foot.x, ankleHeight[s] + foot.lift, foot.z).add(v);
        target.sub(v.copy(leg.ballOffset).applyQuaternion(deltaFoot));
        pole.set(sign * 0.18, 0, 1).applyAxisAngle(UP, (foot.yaw + pose.hips.yaw) / 2);
        reach(leg, deltaUpper, deltaLower);
        place(leg.upper, deltaUpper);
        place(leg.lower, deltaLower);
        place(leg.end, deltaFoot);
        place(leg.ball, foot.lift > 0.02 ? deltaFoot : deltaYaw);
      });

      const locals = [];
      fingers.forEach((finger, i) => {
        const curl = finger.curl[0] + (finger.curl[1] - finger.curl[0]) * pose.hands[finger.side].fist;
        const world = new Quaternion().setFromEuler(euler.set(0, 0, -SIDES[finger.side].sign * curl));
        locals[i] = bindLocal[i].clone().multiply(bindRotation[i].clone().invert()).multiply(world).multiply(bindRotation[i]);
      });
      finish(locals);
    },

    /** Play back a captured pose: local rotations for every bone and the hips' position. */
    playback(locals, hipPosition) {
      solved.fill(0);
      position[hips].copy(hipPosition);
      rotation[hips].copy(locals[hips]);
      solved[hips] = 1;
      finish(locals);
    },

    /** Write one 3x4 skinning matrix per bone (mesh units in, metres out). */
    write(out, start) {
      const world = new Matrix4();
      const scale = new Vector3(CM, CM, CM);
      for (let i = 0; i < count; i += 1) {
        world.compose(position[i], rotation[i], scale).multiply(bones[i].inverseBind);
        const e = world.elements;
        const o = start + i * 12;
        for (let row = 0; row < 3; row += 1) {
          out[o + row * 4] = e[row]; out[o + row * 4 + 1] = e[row + 4];
          out[o + row * 4 + 2] = e[row + 8]; out[o + row * 4 + 3] = e[row + 12];
        }
      }
    },
  };
}
