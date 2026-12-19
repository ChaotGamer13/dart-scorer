export type SoundName = 'click' | 'hit' | 'bust' | 'win';
export type SoundCategory = 'ui' | 'sfx' | 'announcer';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  options: {
    type: OscillatorType;
    freq: number;
    endFreq?: number;
    duration: number;
    gain: number;
    delay?: number;
  }
): void {
  const start = ctx.currentTime + (options.delay ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = options.type;
  osc.frequency.setValueAtTime(options.freq, start);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), start + options.duration);
  }

  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(Math.max(0.0001, options.gain), start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + options.duration + 0.02);
}

/**
 * Low-latency, polyphonic Web Audio synthesizer for tactile UI clicks and dart SFX.
 * No announcer voice output — purely crisp mechanical/electronic terminal feedback.
 */
export function playSound(name: SoundName, volume = 1.0): void {
  if (!Number.isFinite(volume) || volume <= 0) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const v = Math.max(0, Math.min(1, volume));

  switch (name) {
    case 'click':
      playTone(ctx, { type: 'triangle', freq: 780, endFreq: 320, duration: 0.032, gain: 0.14 * v });
      break;
    case 'hit':
      playTone(ctx, { type: 'sine', freq: 240, endFreq: 95, duration: 0.065, gain: 0.22 * v });
      playTone(ctx, { type: 'triangle', freq: 1120, endFreq: 680, duration: 0.03, gain: 0.07 * v });
      break;
    case 'bust':
      playTone(ctx, { type: 'sawtooth', freq: 190, endFreq: 115, duration: 0.14, gain: 0.14 * v });
      playTone(ctx, {
        type: 'sawtooth',
        freq: 145,
        endFreq: 85,
        duration: 0.18,
        gain: 0.13 * v,
        delay: 0.09,
      });
      break;
    case 'win':
      playTone(ctx, { type: 'triangle', freq: 523.25, duration: 0.11, gain: 0.18 * v });
      playTone(ctx, { type: 'triangle', freq: 659.25, duration: 0.11, gain: 0.18 * v, delay: 0.09 });
      playTone(ctx, { type: 'triangle', freq: 783.99, duration: 0.14, gain: 0.2 * v, delay: 0.18 });
      playTone(ctx, { type: 'triangle', freq: 1046.5, duration: 0.28, gain: 0.2 * v, delay: 0.28 });
      break;
  }
}
