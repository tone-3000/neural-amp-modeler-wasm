/**
 * Message protocol between NamEngine (main thread) and the NAM worklet
 * processor (audio thread). Every request carries a requestId and receives
 * exactly one response.
 */

/** What a loaded model says about itself. */
export interface NamModelInfo {
  /** Supports dynamic size reduction (A2 models). */
  slimmable: boolean;
  /**
   * Slimmable-size breakpoints in (0, 1), ascending. A slim size below a
   * breakpoint selects the smaller submodel on that side of it. Empty for
   * models that are not slimmable.
   */
  slimBreakpoints: number[];
  /** Loudness of the model's output in dB, the basis of normalization. */
  loudnessDb: number | null;
  /** Analog level, in dBu, a full-scale input corresponded to at capture. */
  inputLevelDbu: number | null;
  /** Analog level, in dBu, a full-scale output corresponds to. */
  outputLevelDbu: number | null;
  /** Sample rate the model was trained at, in Hz. */
  sampleRate: number | null;
}

/** Requests: main thread -> worklet. */
export type NamWorkletRequest =
  | {
      type: 'init';
      requestId: number;
      /** Compiled wasm binary; the worklet scope has no fetch. */
      wasmBytes: ArrayBuffer;
    }
  | {
      type: 'load-model';
      requestId: number;
      /** Contents of a .nam file (JSON). */
      json: string;
      /** Raw NAM-core slimmable size; negative = full model. */
      slimSize: number;
    }
  | { type: 'unload-model'; requestId: number }
  | { type: 'set-slim-size'; requestId: number; slimSize: number }
  | { type: 'set-normalize'; requestId: number; normalize: boolean }
  | {
      type: 'set-calibration';
      requestId: number;
      /** dBu at the interface's full scale; `null` turns calibration off. */
      inputLevelDbu: number | null;
    }
  | {
      /**
       * Destroy the wasm instance and stop the processor for good (its
       * process() returns false afterwards, letting the browser collect it).
       */
      type: 'destroy';
      requestId: number;
    };

/** Responses: worklet -> main thread. */
export type NamWorkletResponse =
  | { type: 'response'; requestId: number; ok: true; modelInfo?: NamModelInfo }
  | { type: 'response'; requestId: number; ok: false; error: string };

/** Name under which the processor is registered in the worklet scope. */
export const NAM_PROCESSOR_NAME = 'nam-processor';

/** The processor's AudioParams (linear gain, k-rate). */
export const INPUT_GAIN = 'inputGain';
export const OUTPUT_GAIN = 'outputGain';
