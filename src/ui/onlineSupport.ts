/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/**
 * Whether this browser can run EUC Thrills Online — 2.0.1.
 *
 * Spawn's games draw with WebGPU only, and this game does not, so a player can
 * be riding happily here in a browser the banner would send to a page that
 * never starts. The title asks once, in the background, and changes the banner
 * only when the answer is no (`Menus.checkOnline`).
 *
 * A page that is not a secure context hides `navigator.gpu` even from a browser
 * that has it, so there the question has no answer and the banner stays as is.
 */
interface GpuLike {
  requestAdapter(): Promise<unknown>;
}

export async function lacksWebGpu(
  gpu: GpuLike | null | undefined = (globalThis.navigator as { gpu?: GpuLike } | undefined)?.gpu,
  secure: boolean = globalThis.isSecureContext,
): Promise<boolean> {
  if (!secure) return false;
  if (gpu === undefined || gpu === null) return true;
  try {
    return (await gpu.requestAdapter() ?? null) === null;
  } catch {
    return true;
  }
}
