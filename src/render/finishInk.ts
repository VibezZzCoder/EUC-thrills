/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { releaseBuildScratch } from './buildScratch.ts';
import { toSrgbBytes, type InkSheet } from './inkKit.ts';

/** Only for a painter's private sheet at its last use. Keep the public
 * toSrgbBytes conversion non-destructive for callers still sampling ink.
 * Sign faces run bottom first. Swap one row at a time in the final RGBA
 * buffer instead of allocating and copying a second whole atlas. */
export function finishInk(sheet: InkSheet, order: 'as-painted' | 'bottom-first'): Uint8Array {
  const pixels = toSrgbBytes(sheet);
  releaseBuildScratch(sheet.data);
  if (order === 'bottom-first') {
    const stride = sheet.width * 4, row = new Uint8Array(stride);
    for (let y = 0; y < Math.floor(sheet.height / 2); y++) {
      const top = y * stride, bottom = (sheet.height - y - 1) * stride;
      row.set(pixels.subarray(top, top + stride));
      pixels.copyWithin(top, bottom, bottom + stride);
      pixels.set(row, bottom);
    }
  }
  return pixels;
}
