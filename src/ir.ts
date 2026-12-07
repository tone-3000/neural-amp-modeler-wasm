/**
 * IrNode: an impulse response (a cabinet, a room) as a stage in a graph.
 *
 *   input ─┬→ convolver → makeup → wet ─┬→ output
 *          └→ dry ──────────────────────┘
 *
 * Gain staging is unity in-band. An IR file's absolute level is an accident
 * of capture and export, so the kernel is scaled until its mean power
 * response over the guitar band (100 Hz – 5 kHz, log-spaced, i.e.
 * pink-weighted) is 0 dB. A cabinet then leaves the loudness of a normalized
 * model essentially unchanged: model-only and model → IR sit at the same
 * level. The ConvolverNode's own `normalize` is switched off.
 */

const RAMP = 0.01;

export interface IrOptions {
  /** Wet/dry in [0, 1]. 1 (the default) is fully wet: a cabinet. */
  mix?: number;
  /** Scale the IR to unity in-band gain. On by default. */
  normalize?: boolean;
}

export class IrNode {
  readonly input: GainNode;
  readonly output: GainNode;

  private readonly convolver: ConvolverNode;
  private readonly makeup: GainNode;
  private readonly wet: GainNode;
  private readonly dry: GainNode;
  private _mix = 1;

  constructor(readonly context: BaseAudioContext) {
    this.input = new GainNode(context);
    this.output = new GainNode(context);
    this.convolver = new ConvolverNode(context, { disableNormalization: true });
    this.makeup = new GainNode(context);
    this.wet = new GainNode(context, { gain: 0 });
    this.dry = new GainNode(context, { gain: 1 });

    this.input.connect(this.convolver);
    this.convolver.connect(this.makeup);
    this.makeup.connect(this.wet);
    this.wet.connect(this.output);
    this.input.connect(this.dry);
    this.dry.connect(this.output);
  }

  /** The loaded impulse response; `null` passes the input through. */
  get buffer(): AudioBuffer | null {
    return this.convolver.buffer;
  }

  /** Wet/dry of the loaded IR, in [0, 1]. */
  get mix(): number {
    return this._mix;
  }

  /** Load an impulse response, or `null` to pass the input through. */
  load(buffer: AudioBuffer | null, options: IrOptions = {}): void {
    this.convolver.buffer = buffer;
    if (buffer === null) {
      this.crossfade(0);
      return;
    }
    const gainDb = options.normalize === false ? 0 : irInBandGainDb(buffer);
    this.makeup.gain.setTargetAtTime(
      Math.pow(10, gainDb / 20),
      this.context.currentTime,
      RAMP
    );
    this.setMix(options.mix ?? 1);
  }

  setMix(mix: number): void {
    this._mix = Math.max(0, Math.min(1, mix));
    if (this.buffer !== null) this.crossfade(this._mix);
  }

  private crossfade(wet: number): void {
    const t = this.context.currentTime;
    this.wet.gain.setTargetAtTime(wet, t, RAMP);
    this.dry.gain.setTargetAtTime(1 - wet, t, RAMP);
  }
}

/*
 * The measurement: a 64-point DFT of the kernel at log-spaced frequencies.
 * For a 4096-tap cabinet that is ~256K MACs, a few ms once per load. Stereo
 * IRs are measured on their left channel.
 */

const BAND_LO_HZ = 100;
const BAND_HI_HZ = 5000;
const BAND_POINTS = 64;
/**
 * Sanity clamps. Boosting a quiet IR more than +24 dB is a broken file; a
 * dense multi-second reverb peaked at 0 dBFS legitimately needs -30 to
 * -40 dB, so the floor is -48 dB rather than symmetric.
 */
const MAX_BOOST_DB = 24;
const MAX_CUT_DB = 48;

/** Make-up gain, in dB, that brings an IR to unity in-band response. */
export function irInBandGainDb(buffer: AudioBuffer): number {
  const taps = buffer.getChannelData(0);
  const n = taps.length;
  const sampleRate = buffer.sampleRate;
  let acc = 0;
  for (let k = 0; k < BAND_POINTS; k++) {
    const f =
      BAND_LO_HZ * Math.pow(BAND_HI_HZ / BAND_LO_HZ, k / (BAND_POINTS - 1));
    const w = (2 * Math.PI * f) / sampleRate;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    // Recurrence for cos(w·i), sin(w·i): no per-tap transcendental.
    let c = 1;
    let s = 0;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const x = taps[i];
      re += x * c;
      im += x * s;
      const c2 = c * cw - s * sw;
      s = s * cw + c * sw;
      c = c2;
    }
    acc += re * re + im * im;
  }
  const meanH2 = acc / BAND_POINTS;
  if (!(meanH2 > 0) || !Number.isFinite(meanH2)) return 0;
  const db = -10 * Math.log10(meanH2);
  return Math.max(-MAX_CUT_DB, Math.min(MAX_BOOST_DB, db));
}
