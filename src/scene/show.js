// The night's structure, shared by the music, the lights and the crowd so they all move together.
// It repeats every 16 bars, like the records of the time: drop, groove, breakdown, build.
export const BEATS_PER_BAR = 4;
export const BARS_PER_PHRASE = 16;
const SECTIONS = [
  { name: 'drop', from: 0, to: 8, energy: [1, 0.85] },
  { name: 'groove', from: 8, to: 12, energy: [0.6, 0.5] },
  { name: 'breakdown', from: 12, to: 14, energy: [0.12, 0.12] },
  { name: 'build', from: 14, to: 16, energy: [0.35, 0.7] },
];

/**
 * @param {number} beat beats since the start (fractional)
 * @returns {{ bar: number, phraseBar: number, section: string, progress: number, energy: number }}
 */
export function showAt(beat) {
  const bars = Math.max(0, beat) / BEATS_PER_BAR;
  const phraseBar = bars % BARS_PER_PHRASE;
  const section = SECTIONS.find((s) => phraseBar < s.to);
  const progress = (phraseBar - section.from) / (section.to - section.from);
  const [start, end] = section.energy;
  return {
    bar: Math.floor(bars), phraseBar, section: section.name, progress,
    energy: start + (end - start) * progress,
  };
}

/**
 * Loudness of the kick drum right now, from 1 on the hit to 0: what the lights pulse with.
 * Silent in the breakdown, and on the last beat of the build so the drop lands harder.
 * @param {number} beat
 */
export function kickAt(beat) {
  const { section, phraseBar } = showAt(beat);
  if (section === 'breakdown' || phraseBar >= BARS_PER_PHRASE - 0.25) return 0;
  return Math.exp(-(Math.max(0, beat) % 1) * 5);
}
