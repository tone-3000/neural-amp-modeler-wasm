/**
 * Live input and output routing: playing through a chain with an instrument
 * plugged into an audio interface.
 *
 *   const live = await LiveInput.open(context, { deviceId });
 *   live.output.connect(chain.input);
 */

const METER_FFT = 2048;
const RAMP = 0.02;
/** Most channels to ask the browser for. */
const MAX_CHANNELS = 32;

const dbToLinear = (db: number) => Math.pow(10, db / 20);

export interface LiveInputOptions {
  /** The interface to open; the system default when omitted. */
  deviceId?: string;
  /** The channel the instrument is on. Defaults to the first. */
  channel?: number;
  /** Input gain per channel, in dB. Defaults to 0 for each. */
  gainsDb?: number[];
  /** The device went away (unplugged, permission revoked). */
  onEnded?: () => void;
}

/** One channel of an audio interface, as a mono source. */
export class LiveInput {
  /** The selected channel, after its gain. Connect this to your graph. */
  readonly output: ChannelMergerNode;
  /** One analyser per channel, after gain, for level meters. */
  readonly meters: AnalyserNode[];
  /** The device the browser actually opened. */
  readonly deviceId: string;
  /** Channels the browser delivers for this device. */
  readonly channelCount: number;

  private _channel: number;
  private _gainsDb: number[];
  private closed = false;

  private constructor(
    readonly context: AudioContext,
    readonly stream: MediaStream,
    private readonly source: MediaStreamAudioSourceNode,
    private readonly gain: GainNode,
    private readonly splitter: ChannelSplitterNode,
    private readonly handleEnded: () => void,
    options: LiveInputOptions
  ) {
    const settings = stream.getAudioTracks()[0].getSettings();
    this.deviceId = settings.deviceId ?? options.deviceId ?? '';
    this.channelCount = settings.channelCount ?? 1;
    this._gainsDb = Array.from(
      { length: this.channelCount },
      (_, i) => options.gainsDb?.[i] ?? 0
    );
    this._channel =
      options.channel !== undefined && options.channel < this.channelCount
        ? options.channel
        : 0;

    this.output = context.createChannelMerger(1);
    this.meters = Array.from(
      { length: this.channelCount },
      () => new AnalyserNode(context, { fftSize: METER_FFT })
    );
    gain.gain.value = dbToLinear(this._gainsDb[this._channel]);
    source.connect(gain);
    gain.connect(splitter);
    this.meters.forEach((meter, i) => splitter.connect(meter, i));
    splitter.connect(this.output, this._channel, 0);
  }

  /**
   * Open an interface with the browser's voice processing switched off
   * (echo cancellation, noise suppression, auto gain). Asks for microphone
   * permission if the page does not have it. Falls back to the default
   * device when `deviceId` is gone.
   */
  static async open(
    context: AudioContext,
    options: LiveInputOptions = {}
  ): Promise<LiveInput> {
    // Ask for every channel the interface has; the browser clamps to what it
    // supports (Chrome and Safari usually stop at 2, Firefox hands over the
    // device's channels) and `getSettings()` says what we got.
    const constraints: MediaTrackConstraints = {
      channelCount: { ideal: MAX_CHANNELS },
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
    const { deviceId } = options;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          ...constraints,
          deviceId: deviceId ? { exact: deviceId } : undefined,
        },
      });
    } catch (error) {
      if (
        deviceId &&
        error instanceof DOMException &&
        error.name === 'OverconstrainedError'
      ) {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: constraints,
        });
      } else {
        throw error;
      }
    }

    const track = stream.getAudioTracks()[0];
    const channelCount = track.getSettings().channelCount ?? 1;
    let live: LiveInput | null = null;
    // Only a device that goes away is "ended"; close() detaches this before
    // stopping the track.
    const handleEnded = () => {
      if (live && !live.closed) options.onEnded?.();
    };
    track.addEventListener('ended', handleEnded);
    live = new LiveInput(
      context,
      stream,
      context.createMediaStreamSource(stream),
      new GainNode(context),
      context.createChannelSplitter(channelCount),
      handleEnded,
      options
    );
    if (context.state === 'suspended') await context.resume();
    return live;
  }

  get channel(): number {
    return this._channel;
  }

  /** Input gain per channel, in dB. */
  get gainsDb(): readonly number[] {
    return this._gainsDb;
  }

  /** Switch to another channel, at the gain last set for it. */
  selectChannel(channel: number): void {
    if (this.closed || channel < 0 || channel >= this.channelCount) return;
    this.splitter.disconnect(this.output);
    this.splitter.connect(this.output, channel, 0);
    this._channel = channel;
    this.rampGain();
  }

  /** Gain of the selected channel, remembered per channel. */
  setGainDb(gainDb: number): void {
    if (this.closed) return;
    this._gainsDb = this._gainsDb.map((db, i) =>
      i === this._channel ? gainDb : db
    );
    this.rampGain();
  }

  /** Release the device and disconnect from the graph. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.stream.getTracks().forEach(track => {
      track.removeEventListener('ended', this.handleEnded);
      track.stop();
    });
    this.source.disconnect();
    this.gain.disconnect();
    this.splitter.disconnect();
    this.output.disconnect();
    this.meters.forEach(meter => meter.disconnect());
  }

  private rampGain(): void {
    this.gain.gain.setTargetAtTime(
      dbToLinear(this._gainsDb[this._channel]),
      this.context.currentTime,
      RAMP
    );
  }
}

type Sinkable = { setSinkId?: (id: string) => Promise<void> };

/**
 * Sends a node to an output device.
 *
 *   const out = new OutputRouter(context, chain.output);
 *   await out.setDevice(deviceId);   // `null` is the system default
 *
 * Chromium routes the whole context (`AudioContext.setSinkId`). Firefox and
 * Safari cannot, so there the node plays through an `<audio>` element that
 * can.
 */
export class OutputRouter {
  private deviceId: string | null = null;
  private destination: MediaStreamAudioDestinationNode | null = null;
  private element: HTMLAudioElement | null = null;

  constructor(
    readonly context: AudioContext,
    readonly source: AudioNode
  ) {
    source.connect(context.destination);
  }

  async setDevice(deviceId: string | null): Promise<void> {
    const previous = this.deviceId;
    this.deviceId = deviceId;
    const context = this.context as AudioContext & Sinkable;
    if (typeof context.setSinkId === 'function') {
      // Default → default is a no-op. Skipping it matters inside a
      // cross-origin frame, where `setSinkId('')` still needs the
      // `speaker-selection` permissions policy and would reject.
      if (deviceId || previous) await context.setSinkId(deviceId ?? '');
      return;
    }

    this.release();
    this.source.disconnect();
    if (!deviceId) {
      this.source.connect(this.context.destination);
      return;
    }
    const destination = this.context.createMediaStreamDestination();
    this.source.connect(destination);
    const element: HTMLAudioElement & Sinkable = new Audio();
    element.srcObject = destination.stream;
    if (typeof element.setSinkId === 'function') {
      await element.setSinkId(deviceId);
    }
    this.destination = destination;
    this.element = element;
    await element.play();
  }

  /** Stop routing and disconnect the node. */
  dispose(): void {
    this.release();
    this.source.disconnect();
  }

  private release(): void {
    if (this.element) {
      this.element.pause();
      this.element.srcObject = null;
      this.element = null;
    }
    this.destination?.disconnect();
    this.destination = null;
  }
}
