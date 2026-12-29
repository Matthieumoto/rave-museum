// Original acid-house track synthesised with Web Audio (no copyrighted music). It follows the
// night's structure (show.js) and provides the beat clock that drives the lights and the crowd.
import { BARS_PER_PHRASE, showAt } from './show.js';

export const BPM = 124;
const BEAT = 60 / BPM;
const STEP = BEAT / 4;
const LOOKAHEAD = 0.2;
const LATE = 0.05; // steps later than this (throttled tab) are skipped, not played in a burst
const BASS_NOTES = [36, 36, 48, 36, 39, 36, 43, 36, 36, 48, 36, 41, 36, 46, 36, 39];
const ACCENTS = new Set([2, 6, 10, 13]);
const PAD_CHORDS = [[48, 55, 60, 63, 67], [44, 51, 56, 60, 63]]; // Cm, A flat: the "hands in the air" chords
const VOLUME = 0.55;
const NEAR = 3; // metres from the speakers: full sound
const FAR = 24; // by the door: the bass goes through walls, the treble does not

const midiToHz = (note) => 440 * 2 ** ((note - 69) / 12);

export function createAudio() {
  let ctx = null;
  let master = null;
  let room = null;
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

  function clap(t, level = 0.35) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1500; filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    src.connect(filter).connect(gain).connect(master);
    src.start(t); src.stop(t + 0.2);
  }

  /** Slow strings for the breakdown: two detuned saws per note, filter opening. */
  function pad(t, chord, seconds) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.linearRampToValueAtTime(2600, t + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.5);
    gain.gain.setValueAtTime(0.05, t + seconds - 0.3);
    gain.gain.linearRampToValueAtTime(0, t + seconds + 0.2);
    filter.connect(gain).connect(master);
    chord.forEach((note) => [-6, 6].forEach((detune) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = midiToHz(note);
      osc.detune.value = detune;
      osc.connect(filter);
      osc.start(t); osc.stop(t + seconds + 0.25);
    }));
  }

  /** Rising noise under the build. */
  function riser(t, seconds) {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(8000, t + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + seconds);
    src.connect(filter).connect(gain).connect(master);
    src.start(t); src.stop(t + seconds);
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
      playStep(t, step, bar);
      nextStep += 1;
    }
  }

  function playStep(t, step, bar) {
    const { section } = showAt(nextStep / 4 + 0.01);
    const lastBeat = bar % BARS_PER_PHRASE === BARS_PER_PHRASE - 1 && step >= 12;
    if (section === 'breakdown') {
      if (step === 0) pad(t, PAD_CHORDS[bar % 2], 16 * STEP);
      if (step % 4 === 2) hat(t, false);
      if (step % 2 === 0) bass(t, step, bar);
      return;
    }
    if (section === 'build') {
      const late = bar % 2 === 1;
      if (step === 0 && !late) riser(t, 32 * STEP - 0.05);
      if (step % 4 === 0 && !lastBeat) kick(t);
      if (late || step % 2 === 0) clap(t, 0.08 + 0.2 * ((bar % 2) * 16 + step) / 32); // snare roll
      bass(t, step, bar);
      return;
    }
    if (step % 4 === 0) kick(t);
    hat(t, step % 4 === 2);
    if (step === 4 || step === 12) clap(t);
    bass(t, step, bar);
  }

  return {
    /** Must be called from a user gesture (browser autoplay rules). */
    start() {
      if (ctx) return;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : VOLUME;
      room = ctx.createBiquadFilter();
      room.type = 'lowpass';
      room.frequency.value = 20000;
      const compressor = ctx.createDynamicsCompressor();
      master.connect(room).connect(compressor).connect(ctx.destination);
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
      master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.05);
      return muted;
    },
    /**
     * Sound changes as you walk: bright and loud by the speakers, muffled near the door.
     * @param {number} distance metres from the DJ
     */
    listen(distance) {
      if (!ctx || ctx.state !== 'running') return;
      const away = Math.min(1, Math.max(0, (distance - NEAR) / (FAR - NEAR)));
      room.frequency.setTargetAtTime(20000 * (2400 / 20000) ** away, ctx.currentTime, 0.1);
      if (!muted) master.gain.setTargetAtTime(VOLUME * (1 - 0.35 * away), ctx.currentTime, 0.1);
    },
    /** Beat position in beats since start (fractional), or a free-running clock before start. */
    beat(fallbackSeconds) {
      if (!ctx) return fallbackSeconds / BEAT;
      // Bluetooth headphones play late: wait for the sound before moving to it.
      return Math.max(0, (ctx.currentTime - (ctx.outputLatency || 0) - startTime) / BEAT);
    },
    stop() { clearInterval(timer); ctx?.close(); },
  };
}
