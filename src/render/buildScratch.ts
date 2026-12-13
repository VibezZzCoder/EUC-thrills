/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * Release a finished, privately allocated construction buffer before
 * the first view is built. Clearing a reference alone can
 * leave tens of megabytes waiting for the next collection. Older engines
 * still collect these normally. Never pass shared, installed or saved data.
 */
export function releaseBuildScratch(view: ArrayBufferView): void {
  const buffer = view.buffer as ArrayBufferLike & { transfer?: (length: number) => ArrayBuffer };
  if (view.byteLength && view.byteLength === buffer.byteLength) buffer.transfer?.(0);
}
