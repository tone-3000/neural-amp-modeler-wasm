/**
 * Fetch-and-cache for the two kinds of file the engine consumes: NAM models
 * (JSON text) and impulse responses (decoded audio).
 *
 * Model text is cached per document; IRs per `BaseAudioContext` (a buffer
 * belongs to the context that decoded it). A failed fetch is evicted, so a
 * retry fetches again.
 */

const models = new Map<string, Promise<string>>();
const irs = new WeakMap<BaseAudioContext, Map<string, Promise<AudioBuffer>>>();

async function fetchOk(url: string, what: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${what} (${response.status}): ${url}`);
  }
  return response;
}

function cached<T>(
  cache: Map<string, Promise<T>>,
  url: string,
  load: () => Promise<T>
): Promise<T> {
  let promise = cache.get(url);
  if (!promise) {
    promise = load();
    cache.set(url, promise);
    promise.catch(() => cache.delete(url));
  }
  return promise;
}

/** The contents of a `.nam` file, for `NamNode.loadModel`. */
export function fetchModel(url: string): Promise<string> {
  return cached(models, url, () => fetchOk(url, 'model').then(r => r.text()));
}

/** A decoded impulse response, for `IrNode.load`. */
export function fetchIr(
  context: BaseAudioContext,
  url: string
): Promise<AudioBuffer> {
  let byUrl = irs.get(context);
  if (!byUrl) {
    byUrl = new Map();
    irs.set(context, byUrl);
  }
  return cached(byUrl, url, () =>
    fetchOk(url, 'IR')
      .then(r => r.arrayBuffer())
      .then(bytes => context.decodeAudioData(bytes))
  );
}
