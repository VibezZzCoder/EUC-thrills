/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import * as THREE from 'three';
import { CAMERA, ENVIRONMENT_BATCHING } from '../data/tuning.ts';
import type { FacadeOpening } from './streetFacadeOpenings.ts';
import { METRIC_PROXY_ATTRIBUTE } from './metricSourceProxy.ts';

const inset = ENVIRONMENT_BATCHING.wallInsetMetres;

/** Only for the four vertical sides of the rigid unit facadeBox.
 * x/z is the outward unit normal, u along the face and v straight up.
 * The last seven fields are scratch for the current eye, in metres. */
interface Face {
  instance: number;
  bounds: THREE.Sphere;
  nx: number; nz: number; halfWidth: number; halfHeight: number;
  d: number; u: number; v: number;
  left: number; right: number; bottom: number; top: number;
}

interface Source {
  mesh: THREE.InstancedMesh;
  material: THREE.MeshStandardMaterial;
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  instances: THREE.InstancedBufferAttribute;
  version: number;
  faces: Face[];
}

/** One installed world's building faces. An opening anywhere on a face
 * disqualifies the whole face, including its upper floors. Use a larger
 * horizontal disc than the shader's oriented opening rectangle. */
function touchesOpening(face: Face, opening: FacadeOpening): boolean {
  const { x, z } = face.bounds.center;
  const dx = opening.position.x - x, dz = opening.position.z - z;
  const lateral = Math.max(0, Math.abs(dx * face.nz - dz * face.nx) - face.halfWidth - inset);
  const reach = Math.hypot(opening.faceWidth / 2 + inset, Math.max(1, opening.depth ?? 1)) + inset;
  return Math.hypot(lateral, dx * face.nx + dz * face.nz) <= reach;
}

function opaque(material: THREE.MeshStandardMaterial): boolean {
  return material.visible && !material.transparent && material.opacity === 1 && material.side === THREE.FrontSide
    && material.depthWrite && material.depthTest && material.colorWrite && !material.wireframe && !material.alphaTest
    && !material.alphaHash && !material.displacementMap && !material.polygonOffset && !material.clippingPlanes?.length;
}

/** Skip a plant only if one complete, opaque wall hides its enlarged
 * bounding sphere. No depth readback or result carried from a previous eye.
 * The shadows and the distance decision still see the original cell. */
export class BuildingOcclusion {
  private readonly sources: Source[] = [];
  private readonly active: Face[] = [];
  private eye: THREE.Camera | null = null;

  add(mesh: THREE.InstancedMesh, openings: readonly FacadeOpening[]): void {
    const { material, geometry, instanceMatrix } = mesh;
    if (!/^level-props-building(Body|Tall|Low)$/.test(mesh.name)
      || !(material instanceof THREE.MeshStandardMaterial) || !opaque(material)
      || mesh.matrixWorldAutoUpdate || geometry.hasAttribute(METRIC_PROXY_ATTRIBUTE)
      || geometry.hasAttribute('ultraRelief') || geometry.groups.length) return;
    const faces: Face[] = [], world = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; ++i) {
      mesh.getMatrixAt(i, world); world.premultiply(mesh.matrixWorld);
      const e = world.elements;
      if (e[1] || e[4] || e[6] || e[9] || e[5] <= 0 || e[0] * e[10] <= e[2] * e[8]) continue;
      const halfHeight = e[5] / 2 - inset;
      for (let side = 0; side < 4; ++side) {
        const axis = side < 2 ? 0 : 8, along = 8 - axis, sign = side % 2 ? 1 : -1;
        const width = Math.hypot(e[along], e[along + 2]), halfWidth = width / 2 - inset;
        if (!(halfWidth > 0 && halfHeight > 0)) continue;
        const turn = axis === 0 ? sign : -sign;
        const center = new THREE.Vector3(e[12] + sign * e[axis] / 2, e[13] + e[5] / 2, e[14] + sign * e[axis + 2] / 2);
        const face: Face = { instance: i, nx: turn * e[along + 2] / width, nz: -turn * e[along] / width,
          halfWidth, halfHeight, bounds: new THREE.Sphere(center, Math.hypot(halfWidth, halfHeight)),
          d: 0, u: 0, v: 0, left: 0, right: 0, bottom: 0, top: 0 };
        if (!openings.some(opening => touchesOpening(face, opening))) faces.push(face);
      }
    }
    if (faces.length) this.sources.push({ mesh, material, geometry, matrix: mesh.matrixWorld.clone(),
      instances: instanceMatrix, version: instanceMatrix.version, faces });
  }

  prepare(camera: THREE.Camera, view: THREE.Frustum): void {
    this.restore();
    if (!this.sources.length || !(camera instanceof THREE.PerspectiveCamera)
      || camera.near < CAMERA.near || camera.far > CAMERA.far || camera.reversedDepth) return;
    const p = camera.projectionMatrix.elements;
    // A point in the near rectangle cannot reach a face this far from the eye.
    const limit = camera.near * Math.hypot(1, (1 + Math.abs(p[8])) / p[0], (1 + Math.abs(p[9])) / p[5]) + inset;
    const eye = camera.matrixWorld.elements;
    this.eye = camera;
    sources: for (const source of this.sources) {
      const { mesh, geometry, instances, material } = source;
      if (mesh.material !== material || !opaque(material) || !mesh.layers.test(camera.layers)
        || mesh.instanceMatrix !== instances || source.version !== instances.version
        || mesh.matrixWorldAutoUpdate || !source.matrix.equals(mesh.matrixWorld)
        || mesh.geometry !== geometry || geometry.drawRange.start !== 0 || geometry.drawRange.count !== Infinity) continue;
      for (let parent: THREE.Object3D | null = mesh; parent; parent = parent.parent) if (!parent.visible) continue sources;
      for (const f of source.faces) {
        if (f.instance >= mesh.count) continue;
        const c = f.bounds.center, x = eye[12] - c.x, z = eye[14] - c.z;
        const d = f.nx * x + f.nz * z;
        if (!(d > limit) || !view.intersectsSphere(f.bounds)) continue;
        f.d = d; f.u = x * f.nz - z * f.nx; f.v = eye[13] - c.y;
        const w = f.halfWidth, h = f.halfHeight;
        f.left = Math.sqrt(d * d + (w + f.u) ** 2); f.right = Math.sqrt(d * d + (w - f.u) ** 2);
        f.bottom = Math.sqrt(d * d + (h + f.v) ** 2); f.top = Math.sqrt(d * d + (h - f.v) ** 2);
        this.active.push(f);
      }
    }
  }

  hides(camera: THREE.Camera, sphere: THREE.Sphere): boolean {
    if (camera !== this.eye) return false;
    const { center, radius } = sphere;
    for (let i = 0; i < this.active.length; i++) {
      const f = this.active[i], c = f.bounds.center;
      const x = center.x - c.x, z = center.z - c.z;
      const behind = -(x * f.nx + z * f.nz);
      // A quarter of the eye-to-wall distance leaves over three 16-bit
      // depth steps even at the shipped far plane (near/far = 1/5000).
      if (!(behind > radius + f.d / 4)) continue;
      // Each inequality is a plane through the eye and a wall edge.
      // Keep the whole sphere inside by its radius times the normal length.
      const span = f.d + behind, w = f.halfWidth * span;
      const u = f.d * (x * f.nz - z * f.nx) + behind * f.u;
      if (!(w - u > radius * f.right && w + u > radius * f.left)) continue;
      const h = f.halfHeight * span, v = f.d * (center.y - c.y) + behind * f.v;
      if (h - v > radius * f.top && h + v > radius * f.bottom) return true;
    }
    return false;
  }

  restore(): void { this.active.length = 0; this.eye = null; }
}
