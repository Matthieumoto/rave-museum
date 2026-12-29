// The dance floor's repertoire: UK rave moves of 1988-1994, written against the beat clock.
// Each move is a function (beat, style) => pose, periodic over `beats`. Units: metres for hips and
// feet, radians for turns, arm lengths for hands (measured from the shoulder: out from the body,
// up, forward). Index 0 is the dancer's left side, which is +X.
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const wave = (beat, period, phase = 0) => Math.sin(TAU * (beat / period + phase));

/** Dip that lands on every beat: knees soft on the kick, tall in between. */
const bounce = (beat, sharp = 1) => (0.5 + 0.5 * Math.cos(TAU * beat)) ** sharp;
/** Accent on the beat that relaxes before the next one. */
const punch = (beat) => {
  const t = beat - Math.floor(beat);
  return t > 0.72 ? ease((t - 0.72) / 0.28) : 1 - ease(t / 0.72);
};

/**
 * Looped keyframes with eased travel: the move happens in the last `travel` of each interval,
 * so positions land on the beat and then hold.
 * @param {number} beat
 * @param {number} length loop length in beats
 * @param {Array<[number, number]>} keys [beat, value], sorted
 */
function keys(beat, length, list, travel = 0.55) {
  const b = ((beat % length) + length) % length;
  let i = list.length - 1;
  while (i > 0 && list[i][0] > b) i -= 1;
  const [t0, v0] = list[i];
  const [t1, v1] = i + 1 < list.length ? list[i + 1] : [list[0][0] + length, list[0][1]];
  const span = Math.min(travel, t1 - t0);
  return mix(v0, v1, ease(clamp01((b - (t1 - span)) / span)));
}

function neutral(style) {
  const w = 0.13 + style.stance;
  return {
    hips: { x: 0, y: -0.03, z: 0, pitch: 0, yaw: 0, roll: 0 },
    torso: { pitch: 0.06 + style.lean, yaw: 0, roll: 0 },
    head: { pitch: 0, yaw: 0, roll: 0 },
    feet: [
      { x: w, z: 0.02, lift: 0, yaw: 0.22, heel: 0 },
      { x: -w, z: -0.02, lift: 0, yaw: -0.22, heel: 0 },
    ],
    hands: [
      { out: 0.16, up: -0.62, fwd: 0.42, fist: 0.35 },
      { out: 0.16, up: -0.62, fwd: 0.42, fist: 0.35 },
    ],
  };
}

/** Side step and close, elbows swinging: the default of any house floor. */
function twoStep(beat, s) {
  const p = neutral(s);
  const w = 0.17 + s.stance * 0.6;
  const left = [[0, w], [1, w], [2, 0.03], [3, w]];
  const right = [[0, -0.03], [1, -w], [2, -w], [3, -w]];
  p.feet[0].x = keys(beat, 4, left);
  p.feet[1].x = keys(beat, 4, right);
  p.feet[0].lift = 0.05 * Math.abs(keys(beat, 4, [[0, 0], [1.5, 1], [2, 0], [2.5, 1], [3, 0]], 0.5));
  p.feet[1].lift = 0.05 * Math.abs(keys(beat, 4, [[0, 0], [0.5, 1], [1, 0], [3.5, 1]], 0.5));
  p.hips.x = 0.075 * Math.cos(TAU * beat / 4);
  p.hips.y = -0.05 - 0.05 * s.energy * bounce(beat);
  p.hips.roll = 0.07 * Math.cos(TAU * beat / 4);
  p.torso.yaw = 0.2 * s.energy * wave(beat, 4, 0.1);
  p.torso.roll = -0.06 * Math.cos(TAU * beat / 4);
  p.torso.pitch += 0.05 * bounce(beat);
  p.head.pitch = 0.12 * bounce(beat + 0.08);
  p.hands.forEach((h, i) => {
    const swing = wave(beat, 2, i * 0.5);
    h.out = 0.12 + 0.04 * swing; h.up = -0.42 + 0.14 * swing; h.fwd = 0.46 + 0.1 * swing; h.fist = 0.75;
  });
  return p;
}

/** Hands in the air, weight rocking from one foot to the other. */
function handsUp(beat, s) {
  const p = neutral(s);
  const sway = wave(beat, 4);
  p.hips.x = 0.06 * sway; p.hips.y = -0.05 - 0.05 * s.energy * bounce(beat);
  p.hips.roll = 0.06 * sway;
  p.torso.pitch = -0.06 + 0.04 * bounce(beat); p.torso.roll = -0.1 * sway;
  p.head.pitch = -0.2 + 0.1 * bounce(beat + 0.1);
  p.feet[0].heel = 0.35 * clamp01(-sway); p.feet[1].heel = 0.35 * clamp01(sway);
  p.hands.forEach((h, i) => {
    const side = i ? -1 : 1;
    h.out = 0.16 + s.arms * 0.1 + 0.12 * side * wave(beat, 4, 0.06);
    h.up = 0.78 + 0.1 * s.energy * bounce(beat + 0.5); h.fwd = 0.2 + 0.06 * wave(beat, 2, i * 0.5);
    h.fist = 0.05; h.elbow = [0.8, -0.1, 0.3];
  });
  return p;
}

/** One fist hammering the kick drum, the other arm loose. */
function fistPump(beat, s) {
  const p = neutral(s);
  const hit = punch(beat);
  p.hips.y = -0.04 - 0.06 * s.energy * bounce(beat);
  p.hips.yaw = -0.12; p.hips.x = -0.03 + 0.02 * wave(beat, 4);
  p.torso.yaw = 0.12 + 0.08 * hit; p.torso.pitch = 0.04 + 0.06 * hit;
  p.head.pitch = -0.08 + 0.16 * hit;
  p.feet[0].heel = 0.4 * bounce(beat + 0.5);
  Object.assign(p.hands[1], { out: 0.1, up: 0.62 + 0.3 * hit, fwd: 0.3 + 0.12 * hit, fist: 1, elbow: [0.9, -0.2, 0.2] });
  Object.assign(p.hands[0], { out: 0.14, up: -0.5 + 0.08 * bounce(beat), fwd: 0.44, fist: 0.5 });
  return p;
}

/** "Big fish, little fish, cardboard box": the one everybody's uncle still knows. */
function cardboardBox(beat, s) {
  const p = neutral(s);
  const tap = 0.04 * bounce(beat);
  // Half distance between the palms, measured outwards from each shoulder.
  const out = keys(beat, 8, [[0, 0.26], [2, -0.2], [4, -0.06], [6, 0.02]], 0.5);
  const top = keys(beat, 8, [[0, -0.12], [2, -0.12], [4, 0.1], [6, -0.12]], 0.5);
  const low = keys(beat, 8, [[0, -0.12], [2, -0.12], [4, -0.42], [6, -0.12]], 0.5);
  p.hands[0] = { out: out + tap, up: top, fwd: 0.6, fist: 0, elbow: [0.6, -0.8, -0.1] };
  p.hands[1] = { out: out + tap, up: low, fwd: 0.6, fist: 0, elbow: [0.6, -0.8, -0.1] };
  p.hips.y = -0.05 - 0.05 * s.energy * bounce(beat); p.hips.x = 0.05 * wave(beat, 4);
  p.hips.roll = 0.05 * wave(beat, 4);
  p.head.pitch = 0.1 + 0.1 * bounce(beat); p.head.roll = 0.08 * wave(beat, 4);
  p.feet[0].heel = 0.3 * clamp01(-wave(beat, 4)); p.feet[1].heel = 0.3 * clamp01(wave(beat, 4));
  return p;
}

/** The running man: knee up, stamp, slide back. */
function runningMan(beat, s) {
  const p = neutral(s);
  p.feet.forEach((f, i) => {
    const t = (((beat + i) % 2) + 2) % 2;
    const lifting = clamp01((t - 1) / 0.95);
    f.x = (i ? -1 : 1) * 0.1; f.yaw = (i ? -1 : 1) * 0.08;
    f.z = t < 1 ? mix(0.15, -0.17, ease(t)) : mix(-0.17, 0.15, ease(lifting));
    f.lift = (0.2 + 0.08 * s.energy) * Math.sin(Math.PI * lifting) ** 0.8;
    f.heel = 0.55 * Math.sin(Math.PI * lifting);
    const h = p.hands[i];
    const swing = Math.cos(Math.PI * t);
    h.out = 0.08; h.up = -0.3 - 0.12 * swing; h.fwd = 0.44 - 0.14 * swing; h.fist = 1;
  });
  p.hips.y = -0.06 - 0.04 * bounce(beat); p.hips.yaw = 0.1 * Math.cos(Math.PI * beat);
  p.torso.pitch = 0.16; p.torso.yaw = -0.2 * Math.cos(Math.PI * beat);
  p.head.pitch = -0.04 + 0.08 * bounce(beat);
  return p;
}

/** Stomping on the spot, arms chopping across: the sweaty end of the night. */
function stomp(beat, s) {
  const p = neutral(s);
  p.feet.forEach((f, i) => {
    const t = (((beat + i) % 2) + 2) % 2;
    f.lift = t > 1 ? (0.1 + 0.07 * s.energy) * Math.sin(Math.PI * (t - 1)) : 0;
    f.z += t > 1 ? 0.07 * Math.sin(Math.PI * (t - 1)) : 0;
    f.heel = f.lift * 2.2;
    const h = p.hands[i];
    const chop = wave(beat, 2, 0.25 + i * 0.5);
    h.out = 0.02 + 0.08 * chop; h.up = -0.3 + 0.22 * chop; h.fwd = 0.5; h.fist = 0.9;
  });
  p.hips.x = 0.045 * Math.cos(Math.PI * beat); p.hips.y = -0.08 - 0.05 * bounce(beat);
  p.hips.roll = 0.06 * Math.cos(Math.PI * beat);
  p.torso.pitch = 0.2 + s.lean; p.torso.yaw = 0.16 * Math.cos(Math.PI * beat);
  p.head.pitch = 0.05 + 0.14 * bounce(beat);
  return p;
}

/** Eyes shut, head down, hardly moving: every rave has a few. */
function headNod(beat, s) {
  const p = neutral(s);
  const sway = wave(beat, 4);
  p.hips.x = 0.045 * sway; p.hips.y = -0.03 - 0.03 * bounce(beat); p.hips.roll = 0.06 * sway;
  p.hips.yaw = 0.08 * wave(beat, 8);
  p.torso.roll = -0.05 * sway; p.torso.pitch = 0.09 + 0.03 * bounce(beat);
  p.head.pitch = 0.12 + 0.2 * bounce(beat + 0.06); p.head.roll = -0.05 * sway;
  p.feet[s.arms > 0 ? 0 : 1].heel = 0.3 * bounce(beat + 0.5);
  p.hands.forEach((h, i) => {
    h.out = 0.14; h.up = -0.7 + 0.06 * wave(beat, 2, i * 0.5); h.fwd = 0.34 + 0.06 * wave(beat, 4, i * 0.5); h.fist = 0.45;
  });
  return p;
}

/** "Stacking the shelves": one hand after the other pushes up and forward. */
function shelves(beat, s) {
  const p = neutral(s);
  p.hands.forEach((h, i) => {
    const push = keys(beat + i * 2, 4, [[0, 0], [1, 1], [2, 1], [3, 0]], 0.6);
    h.out = 0.1 + 0.06 * push; h.up = mix(-0.34, 0.5, push) + 0.04 * bounce(beat);
    h.fwd = mix(0.36, 0.56, push); h.fist = 0; h.elbow = [0.7, -0.7, 0];
  });
  p.hips.y = -0.05 - 0.05 * s.energy * bounce(beat); p.hips.x = 0.06 * wave(beat, 4, 0.12);
  p.torso.yaw = -0.14 * wave(beat, 4, 0.12); p.torso.roll = -0.05 * wave(beat, 4, 0.12);
  p.head.pitch = -0.1 + 0.1 * bounce(beat);
  p.feet[0].heel = 0.35 * clamp01(-wave(beat, 4, 0.12)); p.feet[1].heel = 0.35 * clamp01(wave(beat, 4, 0.12));
  return p;
}

/** Slow hands tracing the melody: what the floor does when the kick drops out. */
function liquidHands(beat, s) {
  const p = neutral(s);
  p.hands.forEach((h, i) => {
    const phase = i * 0.5;
    h.out = 0.02 + 0.16 * wave(beat, 8, phase); h.up = 0.08 + 0.26 * wave(beat, 4, phase + 0.1);
    h.fwd = 0.52 + 0.08 * wave(beat, 8, phase + 0.25); h.fist = 0.05; h.wrist = 0.5 * wave(beat, 4, phase + 0.35);
    h.elbow = [0.8, -0.6, 0];
  });
  p.hips.x = 0.06 * wave(beat, 8); p.hips.y = -0.04 - 0.02 * bounce(beat);
  p.hips.roll = 0.07 * wave(beat, 8); p.hips.yaw = 0.12 * wave(beat, 8, 0.2);
  p.torso.roll = -0.08 * wave(beat, 8); p.torso.pitch = -0.02;
  p.head.pitch = -0.12 + 0.06 * wave(beat, 4); p.head.roll = 0.1 * wave(beat, 8, 0.1);
  return p;
}

/** Jumping on every beat, one or both arms up. Kept for the drop. */
function pogo(beat, s) {
  const p = neutral(s);
  const air = Math.max(0, Math.sin(Math.PI * ((beat % 1 + 1) % 1))) ** 1.3;
  const height = 0.07 + 0.05 * s.energy;
  p.hips.y = -0.1 + (height + 0.09) * air;
  p.feet.forEach((f) => { f.x *= 0.8; f.lift = height * air; f.heel = 0.5 * air; });
  p.torso.pitch = 0.1 - 0.1 * air; p.head.pitch = 0.08 - 0.16 * air;
  Object.assign(p.hands[1], { out: 0.12, up: 0.72 + 0.16 * air, fwd: 0.26, fist: 0.9, elbow: [0.9, -0.1, 0.2] });
  if (s.arms > 0) Object.assign(p.hands[0], { out: 0.12, up: 0.72 + 0.16 * air, fwd: 0.26, fist: 0.9, elbow: [0.9, -0.1, 0.2] });
  else Object.assign(p.hands[0], { out: 0.12, up: -0.4 + 0.12 * air, fwd: 0.44, fist: 0.8 });
  return p;
}

/** The DJ: one hand on the record, one on the mixer, now and then a hand to the headphones. */
function dj(beat, s) {
  const p = neutral(s);
  const { deck, mixer } = s.reach;
  const listen = keys(beat, 16, [[0, 0], [9, 1], [14, 0]], 1.2);
  const nudge = 0.03 * wave(beat, 2);
  p.hips.x = 0.04 * wave(beat, 4); p.hips.y = -0.03 - 0.03 * bounce(beat); p.hips.roll = 0.03 * wave(beat, 4);
  p.torso.pitch = 0.24 + 0.03 * bounce(beat); p.torso.roll = -0.12 * listen;
  p.head.pitch = 0.22 + 0.16 * bounce(beat + 0.05); p.head.roll = -0.22 * listen; p.head.yaw = 0.2 * wave(beat, 16);
  p.hands[0].world = [deck[0] + nudge, deck[1], deck[2]]; p.hands[0].fist = 0.1;
  const cup = [-0.13, 1.6, 0.1]; // right ear, roughly
  p.hands[1].world = mixer.map((v, i) => mix(v + (i === 0 ? 0.03 * wave(beat, 1) : 0), cup[i], listen));
  p.hands[1].fist = 0.3; p.hands[1].elbow = [0.9, -0.5, 0.1];
  return p;
}

/**
 * energy: when the floor picks the move (0 = breakdown, 1 = drop).
 * @type {Record<string, { beats: number, energy: number, pose: Function }>}
 */
export const MOVES = {
  twoStep: { beats: 4, energy: 0.55, pose: twoStep },
  handsUp: { beats: 4, energy: 0.75, pose: handsUp },
  fistPump: { beats: 4, energy: 0.85, pose: fistPump },
  cardboardBox: { beats: 8, energy: 0.6, pose: cardboardBox },
  runningMan: { beats: 2, energy: 0.9, pose: runningMan },
  stomp: { beats: 2, energy: 0.8, pose: stomp },
  headNod: { beats: 8, energy: 0.25, pose: headNod },
  shelves: { beats: 4, energy: 0.65, pose: shelves },
  liquidHands: { beats: 8, energy: 0.15, pose: liquidHands },
  pogo: { beats: 1, energy: 1, pose: pogo },
};
export const DJ_MOVE = { beats: 16, energy: 0.5, pose: dj };

/** Swap left and right. */
export function mirrored(pose) {
  const flip = (part) => ({ ...part, x: -(part.x ?? 0), yaw: -(part.yaw ?? 0), roll: -(part.roll ?? 0) });
  return {
    hips: flip(pose.hips), torso: flip(pose.torso), head: flip(pose.head),
    feet: [flip(pose.feet[1]), flip(pose.feet[0])],
    hands: [pose.hands[1], pose.hands[0]],
  };
}
