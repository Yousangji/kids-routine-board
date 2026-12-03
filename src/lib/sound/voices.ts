/**
 * The board's sounds, made from oscillators and noise on the device: no sound files to load, so they
 * also play offline. Each voice is scheduled to start at `at` (seconds on the context's clock).
 */

const between = (low: number, high: number): number => low + Math.random() * (high - low);

const THUMP_S = 0.4;
const APPLAUSE_S = 3.2;
const CLAPS = 240;
const CROWD_VOICES = 7;

const THUMP_PEAK = 1.4;
const THUMP_HOLD_S = 0.14;
const KNOCK_GAIN = 0.8;

/** One falling tone of the drum: loud at once, still strong through the hold, then gone. */
function drumTone(context: BaseAudioContext, out: AudioNode, at: number, from: number, to: number, peak: number): void {
  const tone = context.createOscillator();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(to, at + 0.16);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(peak * 0.6, at + THUMP_HOLD_S);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + THUMP_S);
  tone.connect(gain).connect(out);
  tone.start(at);
  tone.stop(at + THUMP_S);
}

/**
 * 쿵: a low drum whose pitch falls as it fades, with a short dull knock on top for the wood hitting paper.
 * A triangle wave that stays above 85Hz, because a tablet's small speakers play almost nothing below that;
 * the same tone an octave up carries most of the loudness on those speakers.
 */
export function thump(context: BaseAudioContext, out: AudioNode, at: number): void {
  drumTone(context, out, at, 230, 85, THUMP_PEAK);
  drumTone(context, out, at, 460, 170, THUMP_PEAK * 0.5);

  const knockLength = Math.ceil(context.sampleRate * 0.04);
  const knockBuffer = context.createBuffer(1, knockLength, context.sampleRate);
  const samples = knockBuffer.getChannelData(0);
  for (let i = 0; i < knockLength; i += 1) samples[i] = between(-1, 1) * Math.exp(-i / (knockLength / 5));
  const knock = context.createBufferSource();
  knock.buffer = knockBuffer;
  const dull = context.createBiquadFilter();
  dull.type = "lowpass";
  dull.frequency.value = 900;
  const knockGain = context.createGain();
  knockGain.gain.value = KNOCK_GAIN;
  knock.connect(dull).connect(knockGain).connect(out);
  knock.start(at);
}

/** How dense the clapping is at `seconds` into the applause: a quick rise, a hold, a long tail. */
function clapDensity(seconds: number): number {
  if (seconds < 0.3) return seconds / 0.3;
  if (seconds < 1.9) return 1;
  return (APPLAUSE_S - seconds) / (APPLAUSE_S - 1.9);
}

/** A clap time drawn so that claps crowd together where the applause is loudest. */
function clapTime(): number {
  for (;;) {
    const seconds = between(0, APPLAUSE_S - 0.1);
    if (Math.random() < clapDensity(seconds)) return seconds;
  }
}

const applauseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** The clapping is made once for an audio output and played again each time: making it takes a moment. */
function applauseBuffer(context: BaseAudioContext): AudioBuffer {
  const made = applauseBuffers.get(context) ?? makeApplause(context);
  applauseBuffers.set(context, made);
  return made;
}

/** Many hands: each clap is a few milliseconds of fading noise, placed somewhere between left and right. */
function makeApplause(context: BaseAudioContext): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.ceil(rate * APPLAUSE_S);
  const buffer = context.createBuffer(2, length, rate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  for (let clap = 0; clap < CLAPS; clap += 1) {
    const start = Math.floor(clapTime() * rate);
    const fade = between(0.006, 0.014) * rate;
    const loudness = between(0.3, 1);
    const side = Math.random();
    const samples = Math.min(Math.ceil(fade * 6), length - start);
    for (let i = 0; i < samples; i += 1) {
      const sample = between(-1, 1) * Math.exp(-i / fade) * loudness;
      left[start + i]! += sample * (1 - side);
      right[start + i]! += sample * side;
    }
  }
  return buffer;
}

function applause(context: BaseAudioContext, out: AudioNode, at: number): void {
  const hands = context.createBufferSource();
  hands.buffer = applauseBuffer(context);
  const palm = context.createBiquadFilter();
  palm.type = "bandpass";
  palm.frequency.value = 1700;
  palm.Q.value = 0.6;
  const gain = context.createGain();
  gain.gain.value = 0.9;
  hands.connect(palm).connect(gain).connect(out);
  hands.start(at);
}

/** One voice of the 와아: a buzzing tone that slides up and settles, shaped by two mouth resonances. */
function crowdVoice(context: BaseAudioContext, out: AudioNode, at: number): void {
  const start = at + between(0, 0.25);
  const pitch = between(260, 480);
  const length = between(1.8, 2.6);
  const voice = context.createOscillator();
  voice.type = "sawtooth";
  voice.frequency.setValueAtTime(pitch, start);
  voice.frequency.exponentialRampToValueAtTime(pitch * between(1.25, 1.45), start + 0.5);
  voice.frequency.exponentialRampToValueAtTime(pitch * 1.1, start + length);
  const loudness = context.createGain();
  loudness.gain.setValueAtTime(0.0001, start);
  loudness.gain.exponentialRampToValueAtTime(0.5, start + 0.18);
  loudness.gain.setValueAtTime(0.5, start + length * 0.5);
  loudness.gain.exponentialRampToValueAtTime(0.0001, start + length);
  voice.connect(loudness);
  for (const resonance of [between(800, 1000), between(1250, 1500)]) {
    const mouth = context.createBiquadFilter();
    mouth.type = "bandpass";
    mouth.frequency.value = resonance;
    mouth.Q.value = 5;
    loudness.connect(mouth).connect(out);
  }
  voice.start(start);
  voice.stop(start + length);
}

/** 박수와 함성: clapping with a handful of cheering voices over it. */
export function cheer(context: BaseAudioContext, out: AudioNode, at: number): void {
  applause(context, out, at);
  const voices = context.createGain();
  voices.gain.value = 0.35;
  voices.connect(out);
  for (let voice = 0; voice < CROWD_VOICES; voice += 1) crowdVoice(context, voices, at);
}
