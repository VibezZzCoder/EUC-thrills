/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { ULTRA } from '../../data/tuning.ts';
import { paintFacadeNormal, paintFacadeOrm } from './facadeMaterialAtlas.ts';
import { paintedGroundDetail } from './ultraGroundDetail.ts';

// Recorded from the 1.7.1 painters before reusing blur and reduction
// storage. Check the bytes a view actually uploads, including the distant
// mips, since aliasing a child too soon can leave level zero untouched.
function digest(chain: readonly Uint8Array[]): string {
  const hash = createHash('sha256');
  for (const bytes of chain) hash.update(bytes);
  return hash.digest('hex');
}

test('the Ultra facade keeps both 1.7.1 mip chains after the last blur buffer retires', () => {
  const size = ULTRA.facade.mapSize;
  assert.equal(digest(paintFacadeNormal(size)), '67e9e4a502ec7389b75ede24b97bf19a11f69cff73d61f700363cf5d27cb306b');
  assert.equal(digest(paintFacadeOrm(size)), 'baf40aa2d3f481ae3d995b4b2eaec279059ce7756a232e0c796f2c6b513452e5');
});

test('reducing in place preserves every level of all four 1.7.1 ground maps', () => {
  const { grass, stone, soil, broad } = paintedGroundDetail();
  assert.equal(digest(grass), '6b1de8837f9402e601d214de44bac86acfd7cfb98bf4738584103c83336e758b');
  assert.equal(digest(stone), 'db172ed99a09ca020a898dc188820563d400b8f346ae781b891e3bf7c845f88e');
  assert.equal(digest(soil), '82ca4c61f5a4dfc43e5e831163afea7c955c41eabf505c634e24ca2459aab1e0');
  assert.equal(digest(broad), '863434bd92f3388d6c2cd28315e17143ef8a9fa37c7e7d4972ba6968af004c8d');
});
