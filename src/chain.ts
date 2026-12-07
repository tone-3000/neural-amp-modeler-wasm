/**
 * Chain: stages in series, with a gain at each end and a bypass around them.
 *
 *   input ─┬→ stage → stage → … → wet ─┬→ output
 *          └→ dry ─────────────────────┘
 *
 * A stage is anything with a way in and a way out: a `NamNode`, an `IrNode`,
 * or any Web Audio node of your own. The chain only wires; each stage keeps
 * its own controls. `input.gain` and `output.gain` are the chain's input and
 * output gain.
 */

/** An AudioNode, or a group of them with one way in and one way out. */
export type Stage = AudioNode | { input: AudioNode; output: AudioNode };

const RAMP = 0.005;
/** Long enough for a ramp to settle before the wiring changes. */
const SETTLE_MS = 30;

const entry = (stage: Stage) => ('input' in stage ? stage.input : stage);
const exit = (stage: Stage) => ('output' in stage ? stage.output : stage);

export class Chain {
  readonly input: GainNode;
  readonly output: GainNode;

  private readonly wet: GainNode;
  private readonly dry: GainNode;
  private _stages: Stage[] = [];
  private _bypassed = false;
  private rewiring: Promise<void> = Promise.resolve();

  constructor(
    readonly context: BaseAudioContext,
    stages: Stage[] = []
  ) {
    this.input = new GainNode(context);
    this.output = new GainNode(context);
    this.wet = new GainNode(context);
    this.dry = new GainNode(context, { gain: 0 });
    this.input.connect(this.dry);
    this.dry.connect(this.output);
    this.wet.connect(this.output);
    this.input.connect(this.wet);
    this.wire(stages);
  }

  get stages(): readonly Stage[] {
    return this._stages;
  }

  get bypassed(): boolean {
    return this._bypassed;
  }

  /**
   * Replace the stages. The processed path is faded out around the change,
   * so it is click-free while audio runs. Stages that leave the chain are
   * disconnected from it, not disposed.
   */
  setStages(stages: Stage[]): Promise<void> {
    this.rewiring = this.rewiring.then(async () => {
      const running = this.context.state === 'running';
      if (running) {
        this.wet.gain.setTargetAtTime(0, this.context.currentTime, RAMP);
        await new Promise(resolve => setTimeout(resolve, SETTLE_MS));
      }
      this.wire(stages);
      this.wet.gain.setTargetAtTime(
        this._bypassed ? 0 : 1,
        this.context.currentTime,
        RAMP
      );
    });
    return this.rewiring;
  }

  /** Send the input straight to the output, around every stage. */
  setBypass(bypassed: boolean): void {
    if (this._bypassed === bypassed) return;
    this._bypassed = bypassed;
    const t = this.context.currentTime;
    this.dry.gain.setTargetAtTime(bypassed ? 1 : 0, t, RAMP);
    this.wet.gain.setTargetAtTime(bypassed ? 0 : 1, t, RAMP);
  }

  /** Disconnect the chain from its stages and from whatever it feeds. */
  dispose(): void {
    this.wire([]);
    this.input.disconnect();
    this.output.disconnect();
  }

  private wire(stages: Stage[]): void {
    const old = this._stages;
    const first = old.length ? entry(old[0]) : this.wet;
    this.input.disconnect(first);
    old.forEach((stage, i) =>
      exit(stage).disconnect(i + 1 < old.length ? entry(old[i + 1]) : this.wet)
    );

    this._stages = [...stages];
    let tail: AudioNode = this.input;
    for (const stage of stages) {
      tail.connect(entry(stage));
      tail = exit(stage);
    }
    tail.connect(this.wet);
  }
}
