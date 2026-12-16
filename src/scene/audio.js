// Original acid-house loop synthesised with Web Audio (no copyrighted music).
// It also provides the beat clock that drives the lights.
export const BPM = 124;
const BEAT = 60 / BPM;
const STEP = BEAT / 4;
const LOOKAHEAD = 0.2;
const LATE = 0.05; // steps later than this (throttled tab) are skipped, not played in a burst
const BASS_NOTES = [36, 36, 48, 36, 39, 36, 43, 36, 36, 48, 36, 41, 36, 46, 36, 39];
const ACCENTS = new Set([2, 6, 10, 13]);

const midiToHz = (note) => 440 * 2 ** ((note - 69) / 12);

export function createAudio() {
  let ctx = null;
  let master = null;
  let startTime = 0;
  let nextStep = 0;
  let timer = 0;
  let muted = false;
  let noise = null;

  function kick(t) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    gain.gain.setValueAtTime(1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(gain).connect(master);
    osc.start(t); osc.stop(t + 0.45);
  }

  function hat(t, open) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass'; filter.frequency.value = 7000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(open ? 0.18 : 0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (open ? 0.22 : 0.05));
    src.connect(filter).connect(gain).connect(master);
    src.start(t); src.stop(t + 0.25);
  }

  function clap(t) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1500; filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(filter).connect(gain).connect(master);
    src.start(t); src.stop(t + 0.2);
  }

  function bass(t, step, bar) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToHz(BASS_NOTES[step]);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 14;
    const sweep = 500 + 1400 * (0.5 + 0.5 * Math.sin(bar * 0.4));
    const peak = ACCENTS.has(step) ? sweep * 2.2 : sweep;
    filter.frequency.setValueAtTime(peak, t);
    filter.frequency.exponentialRampToValueAtTime(180, t + STEP * 0.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(ACCENTS.has(step) ? 0.22 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + STEP * 0.95);
    osc.connect(filter).connect(gain).connect(master);
    osc.start(t); osc.stop(t + STEP);
  }

  function schedule() {
    while (startTime + nextStep * STEP < ctx.currentTime + LOOKAHEAD) {
      const t = startTime + nextStep * STEP;
      if (t < ctx.currentTime - LATE) { nextStep += 1; continue; }
      const step = nextStep % 16;
      const bar = Math.floor(nextStep / 16);
      if (step % 4 === 0) kick(t);
      if (step % 4 === 2) hat(t, true); else hat(t, false);
      if (step === 4 || step === 12) clap(t);
      bass(t, step, bar);
      nextStep += 1;
    }
  }

  return {
    /** Must be called from a user gesture (browser autoplay rules). */
    start() {
      if (ctx) return;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.55;
      const compressor = ctx.createDynamicsCompressor();
      master.connect(compressor).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      startTime = ctx.currentTime + 0.1;
      timer = setInterval(schedule, 25);
    },
    /** Pause with the overlay; the beat clock stops with the context, so lights stay in sync. */
    pause() { if (ctx?.state === 'running') ctx.suspend(); },
    resume() { if (ctx?.state === 'suspended') ctx.resume(); },
    toggleMute() {
      if (!ctx) return muted;
      muted = !muted;
      master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.05);
      return muted;
    },
    /** Beat position in beats since start (fractional), or a free-running clock before start. */
    beat(fallbackSeconds) {
      if (!ctx) return fallbackSeconds / BEAT;
      return Math.max(0, (ctx.currentTime - startTime) / BEAT);
    },
    stop() { clearInterval(timer); ctx?.close(); },
  };
}
