import { Color } from 'three';

// 1988-1994 wardrobe. Two scanned bodies, but every clone gets its own clothes, skin and hair.
export const PATTERN = { plain: 0, smiley: 1, tieDye: 2, stripes: 3, dungarees: 4, vest: 5 };
const FLUO = ['#ffe100', '#ff2e88', '#12c8c0', '#ff7a14', '#86e01e', '#7b3cff'];
const BASICS = ['#f2f2ee', '#17171a', '#d9d4c5', '#1f3fae', '#b91f26', '#2d6b46'];
const DARKS = ['#141416', '#20222b', '#3a3d46', '#3b2f27', '#1d2f52'];
const LIGHTS = ['#cfc9b8', '#8f8a7c', '#d8d8d8'];
const SHOES = ['#f0f0ee', '#f0f0ee', '#1a1a1c', '#7a4a2a', '#c8322f'];
const HAIR = [
  { colour: '#ffffff', strength: 0 }, { colour: '#ffffff', strength: 0 }, { colour: '#0d0b0b', strength: 1 },
  { colour: '#2a1710', strength: 1 }, { colour: '#a8783c', strength: 1 }, { colour: '#7c2414', strength: 1 },
];
const linear = (hex) => new Color(hex).toArray(); // linear RGB, like the shader

/** What people wear on their heads and carry: see accessories.js. */
const EXTRAS = [
  [], [], [], ['hat'], ['hat'], ['headband'], ['glasses'], ['glowstick'], ['glowstick'], ['hat', 'glowstick'],
  ['headband', 'glowstick'], ['glasses', 'hat'],
];

/**
 * @param {ReturnType<import('../random.js').createRandom>} random
 * @returns {{ pattern: number, top: number[], accent: number[], bottom: number[] | null, skin: number,
 *             hair: number[], hairStrength: number, shoes: number[], extras: string[], extra: number[] }}
 */
export function randomLook(random) {
  const pattern = random.pick([
    PATTERN.plain, PATTERN.plain, PATTERN.plain, PATTERN.smiley, PATTERN.smiley, PATTERN.tieDye,
    PATTERN.stripes, PATTERN.dungarees, PATTERN.vest,
  ]);
  let top = random.pick(random.chance(0.45) ? FLUO : BASICS);
  let accent = random.pick(FLUO);
  let bottom = random.chance(0.45) ? null : random.pick(random.chance(0.75) ? DARKS : LIGHTS); // null: keep the denim
  if (pattern === PATTERN.smiley) { top = random.pick(['#f4f4f0', '#141416', '#f4f4f0', '#ff2e88']); accent = '#ffe100'; }
  if (pattern === PATTERN.stripes) { top = random.pick(['#f2f2ee', '#1f3fae', '#17171a']); accent = random.pick(['#b91f26', '#ff7a14', '#12c8c0', '#f2f2ee']); }
  if (pattern === PATTERN.vest) { top = random.pick(['#17171a', '#f2f2ee', '#3a3d46']); accent = random.pick(['#ff6a00', '#d8ff1a']); }
  if (pattern === PATTERN.dungarees) { bottom = random.pick(['#2f4a78', '#26375c', '#d9d4c5', '#7b3cff']); accent = bottom; }
  const hair = random.pick(HAIR);
  return {
    pattern, top: linear(top), accent: linear(accent), bottom: bottom && linear(bottom),
    skin: random.pick([0, 0, 0.08, 0.2, 0.45, 0.7, 0.95]),
    hair: linear(hair.colour), hairStrength: hair.strength, shoes: linear(random.pick(SHOES)),
    extras: random.pick(EXTRAS), extra: linear(random.pick([...FLUO, '#f2f2ee', '#17171a'])),
  };
}

export const DJ_LOOK = {
  pattern: PATTERN.smiley, top: linear('#141416'), accent: linear('#ffe100'), bottom: linear('#20222b'), skin: 0.1,
  hair: [1, 1, 1], hairStrength: 0, shoes: linear('#f0f0ee'), extras: ['headphones'], extra: linear('#26262a'),
};

/** Texels after the bones in the palette texture: position, look. Must match material.js. */
export const LOOK_TEXELS = 7;

/** Write the part of the palette that never changes. */
export function writeLook(out, start, look, { widthScale, heightScale, seed }) {
  out.set([widthScale, heightScale, seed, 0], start + 4);
  out.set([...look.top, look.pattern], start + 8);
  out.set([...(look.bottom ?? [1, 1, 1]), look.bottom ? 1 : 0], start + 12);
  out.set([...look.accent, look.skin], start + 16);
  out.set([...look.hair, look.hairStrength], start + 20);
  out.set([...look.shoes, 0], start + 24);
}
