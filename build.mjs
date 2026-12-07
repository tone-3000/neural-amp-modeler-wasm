// Builds dist/: the library (ESM), its type declarations, the self-contained
// worklet and the wasm binary beside it.
import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync } from 'node:fs';
import { build } from 'esbuild';

rmSync('dist', { recursive: true, force: true });

await build({
  entryPoints: ['src/index.ts', 'src/library.ts'],
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  target: 'es2020',
});

// One file with the Emscripten glue inlined: a worklet module cannot resolve
// relative imports once a bundler has moved it, and Firefox does not support
// static imports in worklets.
await build({
  entryPoints: ['src/worklet.ts'],
  outfile: 'dist/nam-worklet.js',
  bundle: true,
  format: 'esm',
  target: 'es2020',
  // Node-only dynamic import inside the glue; never runs in the browser.
  external: ['node:*'],
});

copyFileSync('src/wasm/nam-engine.wasm', 'dist/nam-engine.wasm');
execFileSync('npx', ['tsc', '-p', 'tsconfig.json'], { stdio: 'inherit' });
