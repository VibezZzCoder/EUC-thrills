/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { BLOCKOUT_COLOURS as C } from '../data/tuning.ts';
import { tintOver, type Tint } from './blockoutKit.ts';

/**
 * One opaque, vertex-coloured mesh under the visor. Work in millimetres in
 * the neck frame, then convert to metres once. Concentrate the old face's
 * triangle budget on the opening, particularly the bridge, eyes and mouth.
 * None of this runs when a joint moves.
 */
const HAIR = tintOver(C.coolSkin, C.coolHair);
const TEMPLE = tintOver(C.coolSkin, C.coolTemple);
const LASH = tintOver(C.coolSkin, C.coolLash);
const IRIS = tintOver(C.coolSkin, C.coolIris);
const EYE = tintOver(C.coolSkin, C.coolEye);
const LIP = tintOver(C.coolSkin, C.coolLip);
const SHADOW = tintOver(C.coolSkin, C.coolSkinShadow);
const INK = tintOver(C.coolSkin, C.coolInk, .52);
const GLINT = tintOver(C.coolSkin, 0xfff6e3, 1.8);
const bell = (v: number) => Math.exp(-v * v);
const mix = (a: Tint, b: Tint, k: number): Tint =>
  [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), a[2] + k * (b[2] - a[2])];
const light = (t: Tint, k: number): Tint => [t[0] * k, t[1] * k, t[2] * k];

// Height, half-width, front plane and depth radius. The closer rows at the
// nose make the tip and nostrils part of the cheek surface in profile.
const SECTIONS = [
  [90, 40, 64, 48], [112, 43, 81, 52], [127, 50, 91, 58], [137, 56, 95, 60],
  [144, 60, 96, 61], [149, 63, 96, 62], [153, 65, 96, 63], [157, 67, 96, 64],
  [161, 69, 96, 65], [165, 70, 96, 66], [170, 72, 95, 66], [174, 73, 95, 66],
  [176, 74, 95, 66], [179, 75, 95, 66], [182, 75.5, 95, 66], [185, 76, 95, 66],
  [189, 77, 95, 66], [194, 78, 95, 66], [201, 79, 94, 66], [207, 79, 93, 66],
  [212, 78, 92, 66], [216, 78, 92, 66], [220, 77, 92, 66], [224, 77, 92, 66],
  [228, 77, 92, 66], [232, 77, 93, 66], [236, 77, 93, 66], [240, 76, 93, 66],
  [245, 76, 92, 66], [251, 75, 91, 65], [257, 74, 91, 65], [267, 71, 89, 64],
  [285, 60, 78, 57], [303, 28, 48, 42],
] as const;

function relief(x: number, y: number): number {
  const a = Math.abs(x);
  const cheek = 4.7 * bell((a - 39) / 25) * bell((y - 197) / 24);
  const socket = -3.7 * bell((a - 31) / 17) * bell((y - 219) / 8);
  const brow = 3.1 * bell((a - 29) / 24) * bell((y - 234) / 7);
  const bridge = 13 * bell(a / 10.2) * bell((y - 204) / 24);
  const tip = 15.8 * bell(a / 11.7) * bell((y - 186) / 9.6);
  const wing = 10 * bell((a - 12) / 5.7) * bell((y - 182) / 6.2);
  const mouth = 4.3 * bell(a / 22) * bell((y - 155) / 10)
    - 2 * bell((a - 26) / 6) * bell((y - 158) / 6);
  return cheek + socket + brow + bridge + tip + wing + mouth;
}

function complexion(x: number, y: number, front: number, hair: number, strand: number): Tint {
  const a = Math.abs(x);
  const temple = Math.max(0, Math.min(1, (a - 49) / 22));
  const cropped = light(mix(HAIR, TEMPLE, temple * (.17 + .57 * strand)), .67 + .9 * strand);
  const eye = bell((a - 31) / 21) * bell((y - 221) / 12);
  const cheek = bell((a - 37) / 21) * bell((y - 196) / 12);
  const nostril = bell((a - 10) / 3.6) * bell((y - 179) / 2.4);
  const jaw = Math.max(0, Math.min(1, (159 + .53 * a - y) / 17));
  const lipShadow = bell(a / 25) * bell((y - 164) / 4.6);
  const shade = 1.12 - .21 * (1 - front) - .47 * eye - .88 * nostril - .22 * lipShadow;
  const skin: Tint = [1.085 * shade + .14 * cheek, 1.02 * shade, shade - .06 * cheek];
  return mix(mix(skin, LASH, .41 * jaw), cropped, hair);
}

export function coolFace(): THREE.BufferGeometry {
  const xyz: number[] = [], colours: number[] = [], uv: number[] = [], indices: number[] = [];
  function vertex(x: number, y: number, z: number, tint: Tint): number {
    xyz.push(x * .001, y * .001, z * .001);
    colours.push(...tint);
    uv.push(0, 0);
    return xyz.length / 3 - 1;
  }
  function quad(a: number, b: number, c: number, d: number): void {
    indices.push(a, b, c, b, d, c);
  }
  // A closed head, with more columns across the face than under the shell.
  const columns = 56;
  for (const [row, [station, width, front, depth]] of SECTIONS.entries()) {
    for (let i = 0; i < columns; i++) {
      const u = 2 * Math.PI * i / columns, angle = u - .65 * Math.sin(u);
      const x = width * Math.sin(angle), facing = Math.cos(angle);
      // The two fringe rings follow the hairline. Keep all rings touched
      // by the fitted features level, including the top of each eyebrow.
      const strand = .5 + .5 * Math.sin(4.2 * i + .077 * station);
      const fringe = 2.4 * Math.sin(.12 * x) - 1.5 * Math.cos(.29 * x) + 2 * strand - 1;
      const y = station === 251 || station === 257 ? station + fringe : station;
      const temple = Math.min(1, Math.max(0, (.68 - facing) / .36));
      const hairline = 251 + fringe - 72 * temple ** 1.65;
      const hair = Math.min(1, Math.max(0, (y - hairline) / 4, (.21 - facing) * 8));
      const z = front + depth * (facing - 1)
        + (facing > 0 ? relief(x, y) + (1 + strand * 3) * hair * facing : 0);
      const a = vertex(x, y, z, complexion(x, y, facing, hair, strand));
      const b = row * columns + (i + 1) % columns;
      if (row) quad(a - columns, b - columns, a, b);
    }
  }
  for (const row of [0, SECTIONS.length - 1]) {
    const [y, , z, depth] = SECTIONS[row]!;
    const centre = vertex(0, y, z - depth, row ? HAIR : SHADOW);
    for (let i = 0; i < columns; i++) {
      const a = row * columns + i, b = row * columns + (i + 1) % columns;
      if (row) indices.push(centre, a, b);
      else indices.push(centre, b, a);
    }
  }

  // Fit features to the emitted triangles. A smooth analytic approximation
  // leaves a line of daylight under a brow when seen along the glass.
  function surface(x: number, y: number): number {
    let row = 0;
    while (y > SECTIONS[row + 1]![0]) row++;
    const v = (y - SECTIONS[row]![0]) / (SECTIONS[row + 1]![0] - SECTIONS[row]![0]);
    const between = (a: number, b: number, axis: 0 | 2) =>
      (xyz[3 * a + axis]! * (1 - v) + xyz[3 * b + axis]! * v) * 1000;
    const start = row * columns;
    for (let j = 0; j < columns / 4 + 2; j++) {
      const a = start + (x < 0 ? columns - j - 1 : j);
      const b = start + (a + 1) % columns;
      const c = a + columns, d = b + columns;
      const left = between(a, c, 0), right = between(b, d, 0);
      if (x < left - 1e-8 || x > right + 1e-8) continue;
      // quad() splits this strip on b–c. The horizontal section of
      // each triangle is linear, even where the two slopes differ.
      const diagonal = between(b, c, 0);
      const z = between(b, c, 2);
      if (x < diagonal) {
        const zLeft = between(a, c, 2);
        return zLeft + (z - zLeft) * ((x - left) / Math.max(1e-9, diagonal - left));
      }
      return z + (between(b, d, 2) - z) * ((x - diagonal) / Math.max(1e-9, right - diagonal));
    }
    throw new Error('Facial feature outside the front surface');
  }

  function patch(side: number, width: number, height: number,
    point: (s: number, t: number) => readonly [number, number, number, Tint]): void {
    for (let r = 0; r <= height; r++) for (let c = 0; c <= width; c++) {
      const [x, y, lift, tint] = point(c / width, r / height);
      const d = vertex(x, y, surface(x, y) + lift, tint);
      if (!r || !c) continue;
      const a = d - width - 2;
      if (side > 0) quad(a, a + 1, d - 1, d);
      else quad(a, d - 1, a + 1, d);
    }
  }
  for (const side of [-1, 1]) {
    const lid = (s: number, t: number) => {
      const arch = Math.sin(Math.PI * s) ** .77;
      const x = side * (15 + 32 * s);
      const y = 218.6 + 1.5 * s + (.45 + 8.7 * arch) * (t - .46);
      const lift = .33 + arch * (1.05 + 2.9 * 4 * t * (1 - t));
      return { x, y, lift };
    };
    // A single almond-shaped surface carries the sclera, iris, pupil and
    // catchlight. The lid clips the iris at both ends without a decal.
    patch(side, 36, 9, (s, t) => {
      const { x, y, lift } = lid(s, t);
      const u = x - side * 30.5, v = y - 219.5, radius = Math.hypot(u, v);
      const iris = mix(INK, IRIS, Math.min(1, Math.max(0, radius - 2.0)) * (.78 + .22 * (1 - t)));
      const eye = mix(iris, light(EYE, .79 - .48 * t), Math.min(1, Math.max(0, radius - 5.4)));
      return [x, y, lift, mix(eye, GLINT, bell((u + 1.5) / .88) * bell((v - 1.6) / .83))];
    });
    patch(side, 13, 4, (s, t) => {
      const { x, y, lift } = lid(s, 1);
      return [x, y + 3.8 * t, (1 - t) * lift + .68 * Math.sin(t * Math.PI) - .12 * t, mix(light(SHADOW, .75), [1, 1, 1], t)];
    });
    patch(side, 16, 4, (s, t) => {
      const a = Math.sin(Math.PI * s);
      const y = 231 + 5.2 * Math.sin(2.9 * s) - 1.2 * s + side * .8;
      const thick = 1.2 + 6 * a ** .42 * (1.25 - .65 * s);
      const tip = Math.sin(t * Math.PI);
      return [side * (10 + 46 * s), y + (t - .45) * thick, .22 + 1.4 * tip * a, light(LASH, .77 + .39 * t + .22 * Math.sin(32 * s + 2 * t))];
    });

    // The original 15 upper and 12 lower tapered hairs per eye. Share the
    // first column at each ring, with roots on the same curves as the lids.
    for (const upper of [true, false]) {
      const count = upper ? 15 : 12;
      for (let i = 0; i < count; i++) {
        const s = (i + .55) / count, { x, y, lift } = lid(s, upper ? 1 : 0);
        const z = surface(x, y) + lift - .12;
        const length = (upper ? 6.8 : 4.8) * (.73 + .27 * Math.sin(Math.PI * s)) * (1 + .13 * Math.sin(i * 2.4));
        for (let r = 0; r <= 4; r++) {
          const t = r / 4, radius = (upper ? .38 : .30) * (.06 + .94 * (1 - t) ** .8);
          const first = xyz.length / 3;
          for (let k = 0; k < 4; k++) {
            const angle = k * Math.PI / 2;
            const a = vertex(x + side * (s - .38) * 2.4 * t + radius * Math.cos(angle),
              y + (upper ? 2.6 : -2.2) * t * (.4 + .6 * t) + radius * Math.sin(angle),
              z + length * t, LASH);
            const b = first + (k + 1) % 4;
            if (r) quad(a - 4, b - 4, a, b);
          }
        }
      }
    }
  }
  // A slight asymmetric smile, with a darker lip seam and a soft lower lip.
  const lips = [SHADOW, light(LIP, 1.38), light(LIP, 1.17), light(LASH, 1.25), light(LIP, .77), SHADOW];
  patch(1, 26, 5, (s, t) => {
    const u = 2 * s - 1, arch = 1 - u * u;
    const y = 155 + 2.5 * u * u + .92 * u + (.85 + 8.4 * arch) * (t - .58)
      + 1.4 * t * bell((Math.abs(u) - .26) / .18);
    const tint = lips[Math.round(t * 5)]!;
    return [25 * u, y, .18 + 1.9 * arch * Math.sin(Math.PI * t), tint];
  });

  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3));
  face.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  face.setIndex(indices);
  face.computeVertexNormals();
  return face;
}
