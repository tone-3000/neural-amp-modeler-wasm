# Neural Amp Modeler Wasm

[![npm version](https://img.shields.io/npm/v/neural-amp-modeler-wasm.svg)](https://www.npmjs.com/package/neural-amp-modeler-wasm)

[Neural Amp Modeler](https://github.com/sdatkinson/NeuralAmpModelerCore) in the browser: a WebAssembly engine that runs `.nam` models and impulse responses in real time, as Web Audio nodes. By [TONE3000](https://www.tone3000.com).

It is an engine, not a player. There is no UI and no framework: you get nodes to connect, and a small set of helpers for building things with them.

```bash
npm install neural-amp-modeler-wasm
```

## Quick start

An amp into a cabinet, playing a guitar recording:

```ts
import {
  Chain,
  IrNode,
  NamEngine,
  fetchIr,
  fetchModel,
} from 'neural-amp-modeler-wasm';
import { inputs, irs, models } from 'neural-amp-modeler-wasm/library';

const context = new AudioContext();
const engine = await NamEngine.attach(context);

const amp = await engine.createNode();
await amp.loadModel(await fetchModel(models[0].url));

const cab = new IrNode(context);
cab.load(await fetchIr(context, irs[0].url));

const chain = new Chain(context, [amp, cab]);
chain.output.connect(context.destination);

const guitar = new Audio(inputs[0].url);
guitar.crossOrigin = 'anonymous';
context.createMediaElementSource(guitar).connect(chain.input);
await guitar.play();
```

Create the `AudioContext` from a user gesture, as browsers require.

## API

### `NamEngine`

One per `AudioContext`. It registers the worklet and fetches the wasm binary once; every node it creates shares one wasm module.

|                                      |                                                               |
| ------------------------------------ | ------------------------------------------------------------- |
| `NamEngine.attach(context, assets?)` | The engine for a context. Repeated calls return the same one. |
| `engine.createNode()`                | A new `NamNode`.                                              |

### `NamNode`

An `AudioWorkletNode` running one model, mono in and mono out. Without a model it passes its input through.

```
input → inputGain → calibration → model → normalization → outputGain
```

|                                  |                                                                                                                                                                              |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loadModel(json, { slimSize? })` | Load the contents of a `.nam` file. Resolves with the model's `NamModelInfo`.                                                                                                |
| `unloadModel()`                  | Back to pass-through.                                                                                                                                                        |
| `setSlimSize(size)`              | Re-slim a slimmable (A2) model, in `[0, 1]`, without reloading it.                                                                                                           |
| `setNormalize(on)`               | Loudness normalization. On by default: a model that states its loudness is levelled to −18 dB.                                                                               |
| `setCalibration(dBu \| null)`    | Input calibration. Off by default. Give the analog level that drives your interface to full scale, and a model that states its capture level is driven as the real gear was. |
| `inputGain`, `outputGain`        | `AudioParam`s, linear.                                                                                                                                                       |
| `info`                           | The loaded model's `NamModelInfo`, or `null`.                                                                                                                                |
| `dispose()`                      | Free the model and stop the node.                                                                                                                                            |

`NamModelInfo` is what a model says about itself: `slimmable`, `slimBreakpoints`, `loudnessDb`, `inputLevelDbu`, `outputLevelDbu`, `sampleRate`.

### `IrNode`

An impulse response with a wet/dry mix: a cabinet at `mix: 1`, a reverb below it.

|                                              |                                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `new IrNode(context)`                        |                                                                                                                                                                                 |
| `load(buffer \| null, { mix?, normalize? })` | Load a decoded IR, or `null` to pass through. `normalize` (on by default) scales the IR to unity gain across the guitar band, so a cabinet does not change the level of a tone. |
| `setMix(mix)`                                | Wet/dry in `[0, 1]`.                                                                                                                                                            |
| `input`, `output`                            | The nodes to connect.                                                                                                                                                           |

### `Chain`

Stages in series, with a gain at each end and a bypass around them. A stage is a `NamNode`, an `IrNode`, or any `AudioNode` of your own.

```
input ─┬→ stage → stage → … ─┬→ output
       └→ bypass ────────────┘
```

|                               |                                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| `new Chain(context, stages?)` |                                                                                            |
| `setStages(stages)`           | Replace the stages, click-free while audio runs.                                           |
| `setBypass(on)`               | Send the input straight to the output.                                                     |
| `input`, `output`             | `GainNode`s: connect them, and set `input.gain` / `output.gain` for input and output gain. |
| `stages`, `bypassed`          |                                                                                            |
| `dispose()`                   |                                                                                            |

The chain only wires. Each stage keeps its own controls, so anything you can do to a node you can do to it in a chain:

```ts
const pedal = await engine.createNode();
await pedal.loadModel(await fetchModel(pedalUrl));
await chain.setStages([pedal, amp, cab]);

amp.inputGain.value = 2;
cab.setMix(0.8);
chain.output.gain.value = 0.5;
```

### `LiveInput` and `OutputRouter`

For playing through a chain with an instrument plugged into an audio interface.

```ts
import { LiveInput, OutputRouter } from 'neural-amp-modeler-wasm';

const live = await LiveInput.open(context, { deviceId });
live.output.connect(chain.input);
live.selectChannel(1);
live.setGainDb(6);

const out = new OutputRouter(context, chain.output);
await out.setDevice(outputDeviceId);
```

`LiveInput.open` asks for the microphone permission, opens the interface with the browser's voice processing off, and gives you one channel of it as a mono source, with an analyser per channel (`meters`) for level displays. `OutputRouter` sends a node to a chosen output device on every browser.

### `fetchModel` and `fetchIr`

`fetchModel(url)` resolves with a `.nam` file's text; `fetchIr(context, url)` with a decoded `AudioBuffer`. Both cache, so going back to something already loaded is instant.

## Serving the engine files

The engine is three files: your bundle, `nam-worklet.js` and `nam-engine.wasm`. Bundlers that understand `new URL(…, import.meta.url)` (Vite, webpack 5) ship the last two for you. Otherwise copy them from `node_modules/neural-amp-modeler-wasm/dist/` to somewhere you serve, and say where:

```ts
const engine = await NamEngine.attach(context, { assetBaseUrl: '/engine/' });
```

An `AudioWorklet` needs a secure context: https, or localhost. Nothing here needs `SharedArrayBuffer` or cross-origin isolation.

## Library

[`library/`](./library) holds open-source content to build and test with: DI [inputs](./library/inputs/README.md), [impulse responses](./library/irs/README.md) and NAM A2 [models](./library/models/README.md). `neural-amp-modeler-wasm/library` lists them by name and URL; the files are served from this repository and are not part of the npm package.

```ts
import { inputs, irs, models } from 'neural-amp-modeler-wasm/library';
```

Contributions are welcome. Each folder's README says what it takes.

## Repository

- `core/` — [NeuralAmpModelerCore](https://github.com/sdatkinson/NeuralAmpModelerCore) 0.6.1, a submodule at [TONE3000's fork](https://github.com/tone-3000/NeuralAmpModelerCore), which adds the hook that lets another implementation run A2 models
- `nam-a2-engine/` — [nam-a2-engine](https://github.com/tone-3000/nam-a2-engine), a submodule: the engine A2 models run on (WebAssembly simd128)
- `wasm/` — the C API around it and the Emscripten build
- `src/` — the TypeScript package
- `library/` — inputs, impulse responses and models
- `ui/public/` — the same files at the path 3.x releases load them from
- `examples/` — a page that plays a model
- `test/` — the engine's tests

The wasm module is small and single-threaded, with a plain C API that runs any number of models. It is instantiated once, inside a hand-written `AudioWorkletProcessor`, and the main thread hands it the wasm bytes. That keeps the heap small (64 MB, growing on demand), avoids the recompile an Emscripten-threaded module triggers on the audio thread in WebKit, and reports a bad model file as an error instead of aborting.

## Development

```bash
git clone --recurse-submodules https://github.com/tone-3000/neural-amp-modeler-wasm.git
cd neural-amp-modeler-wasm
npm install
npm run build      # dist/
npm test           # the engine, in Node
```

To hear it, serve the repository root and open `examples/`:

```bash
npx serve .
```

### Rebuilding the wasm engine

Only needed after changing `wasm/`, `core/` or `nam-a2-engine/`. Requires [Emscripten](https://emscripten.org):

```bash
git clone https://github.com/emscripten-core/emsdk.git ~/emsdk
cd ~/emsdk && ./emsdk install latest && ./emsdk activate latest

source ~/emsdk/emsdk_env.sh
./wasm/build.bash
```

This writes `src/wasm/nam-engine.{js,wasm}`, which are checked in.

### Updating NAM core

```bash
cd core && git fetch --tags && git checkout vX.Y.Z && cd ..
./wasm/build.bash && npm test
```

Also update the version string in `nam_getVersion()` (`wasm/nam-engine.cpp`).

## Credits

- [Steve Atkinson's NeuralAmpModelerCore](https://github.com/sdatkinson/NeuralAmpModelerCore), the DSP library this is built on.
- [nam-a2-engine](https://github.com/tone-3000/nam-a2-engine), the engine A2 models run on.
- [openDAW](https://github.com/andremichelle/openDAW) by André Michelle, for the single-module AudioWorklet architecture.
- [Kutalia's NeuralAmpModelerCore_WASM](https://github.com/Kutalia/NeuralAmpModelerCore_WASM), prior art for loading models from JSON in a wasm build.

## License

MIT
