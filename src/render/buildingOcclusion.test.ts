/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { createProvingGround } from '../level/provingGround.ts';
import { createProps } from './props.ts';
import { StaticDrawRanges } from './staticDrawRanges.ts';
import { ordinaryVegetationBuilders } from './sharedVegetation.ts';
import { installConiferDistanceCell } from './vegetationDistance.ts';
import type { FacadeOpening } from './streetFacadeOpenings.ts';

function fixture(height = 18, yaw = 0) {
  const props = createProps({ ...createProvingGround(), props: [{
    kind: 'building', position: { x: 0, y: 0, z: 0 }, scale: 1, rotationY: yaw, size: { x: 12, y: height, z: 8 },
  }] });
  const wall = props.group.children.find(m => /building(Body|Low|Tall)$/.test(m.name));
  assert.ok(wall instanceof THREE.InstancedMesh && wall.count === 1);
  const material = wall.material;
  assert.ok(material instanceof THREE.MeshStandardMaterial);
  // Same known 12 x 12 x 8 m footprint for each of the three actual templates.
  wall.setMatrixAt(0, new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(12, 12, 8)));
  wall.computeBoundingSphere();
  props.group.updateMatrixWorld();
  wall.matrixWorldAutoUpdate = false;
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 500);
  camera.position.set(0, 6, 16); camera.updateMatrixWorld();
  const prepare = (openings: FacadeOpening[] = []) => {
    const ranges = new StaticDrawRanges();
    ranges.addInstances(wall);
    ranges.occlusion.add(wall, openings);
    ranges.prepare(camera);
    return ranges;
  };
  return { wall, material, camera, prepare, group: props.group, dispose: () => props.dispose() };
}
const sphere = (x = 0, y = 6, z = -12, radius = 1) => new THREE.Sphere(new THREE.Vector3(x, y, z), radius);

test('occlusion requires an entire sphere, a clear wall and a depth gap in the current eye', () => {
  const { camera, prepare, dispose } = fixture();
  try {
    const ranges = prepare(), cover = ranges.occlusion;
    const hidden = (s: THREE.Sphere) => cover.hides(camera, s);
    assert.ok(hidden(sphere()));
    assert.ok(!cover.hides(camera.clone(), sphere()));
    assert.ok(!hidden(sphere(0, 6, 10)), 'in front of the house');
    assert.ok(!hidden(sphere(0, 6, 1)), 'too near the depth plane');
    for (const sign of [-1, 1]) {
      assert.ok(hidden(sphere(10 * sign)), 'inside side edge');
      assert.ok(!hidden(sphere(13 * sign)), 'part of plant around side edge');
      assert.ok(hidden(sphere(0, 6 + 10 * sign)), 'inside horizontal edge');
      assert.ok(!hidden(sphere(0, 6 + 13 * sign)), 'part of plant over roof or below floor');
    }
    ranges.restore(); assert.ok(!hidden(sphere()));
    camera.position.z = 4.12; ranges.prepare(camera); assert.ok(!hidden(sphere()), 'near clip');
    ranges.restore();
    camera.position.z = 16;
    for (const depth of [undefined, 4]) {
      const bay = prepare([{ position: { x: 4, y: 0, z: depth ? 7.9 : 4 }, yaw: 0, faceWidth: 1, depth }]);
      assert.ok(!bay.occlusion.hides(camera, sphere()), 'a single bay excludes the entire face');
      bay.restore();
    }
  } finally { dispose(); }
});

test('inactive, changed or incomplete building owners cannot hide vegetation', () => {
  const { wall, material, camera, group, prepare, dispose } = fixture();
  const ranges = prepare();
  try {
    assert.ok(ranges.occlusion.hides(camera, sphere())); ranges.restore();
    const check = () => {
      ranges.prepare(camera); assert.ok(!ranges.occlusion.hides(camera, sphere())); ranges.restore();
    };
    wall.visible = false; check(); wall.visible = true;
    group.visible = false; check(); group.visible = true;
    wall.layers.set(3); check(); wall.layers.set(0);
    wall.count = 0; check(); wall.count = 1;
    material.transparent = true; check(); material.transparent = false;
    material.depthWrite = false; check(); material.depthWrite = true;
    wall.geometry.setDrawRange(0, 3); check(); wall.geometry.setDrawRange(0, Infinity);
    wall.matrixWorld.makeTranslation(0, 0, -2); check(); wall.matrixWorld.identity();
    ranges.prepare(camera); assert.ok(ranges.occlusion.hides(camera, sphere())); ranges.restore();
    wall.instanceMatrix.needsUpdate = true; check();
  } finally { ranges.restore(); dispose(); }
});

// Independent positive control. Cast rays straight at sampled plant silhouettes
// against the shipped triangles, including uneven floor bands and all four sides.
test('every culled test silhouette is behind actual opaque facade triangles from oblique views', () => {
  const ray = new THREE.Raycaster(), point = new THREE.Vector3();
  for (const height of [5, 18, 34]) {
    const { wall, camera, prepare, dispose } = fixture(height, 0.47);
    const ranges = prepare(); ranges.restore();
    let hidden = 0, shown = 0;
    try {
      for (let i = 0; i < 32; ++i) {
        const angle = i * Math.PI / 16;
        const eye = camera.position.set(21 * Math.sin(angle), 1 + i % 17, 21 * Math.cos(angle));
        camera.lookAt(0, 6, 0);
        ranges.prepare(camera);
        for (const x of [-17, -6, 0, 6, 17]) for (const y of [-3, 4, 10, 18]) {
          const plant = sphere(x, y, -16, 1.3);
          plant.center.applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle);
          if (!ranges.occlusion.hides(camera, plant)) { ++shown; continue; }
          ++hidden;
          for (let j = 0; j < 12; j++) {
            point.setFromSphericalCoords(plant.radius, Math.acos((j - 5.5) / 6), j * 2.4).add(plant.center);
            ray.far = eye.distanceTo(point) - 0.05;
            ray.set(eye, point.sub(eye).normalize());
            assert.ok(ray.intersectObject(wall, false).length > 0, 'a ray reached the plant');
          }
        }
        ranges.restore();
      }
      assert.ok(hidden > 50 && shown > 50, 'both blocked and exposed plants were tested');
    } finally { ranges.restore(); dispose(); }
  }
});

test('a wall trims only a trailing colour run and leaves the original caster and next pane intact', () => {
  const { camera, prepare, dispose } = fixture();
  const ranges = prepare();
  const geometry = ordinaryVegetationBuilders(1, true).shrub();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true });
  const cell = new THREE.InstancedMesh(geometry, material, 3);
  for (const [i, x] of [0, 17, 0].entries()) cell.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 5, -12));
  cell.computeBoundingSphere();
  const release = installConiferDistanceCell(cell, undefined, ranges.occlusion);
  const renderer = {} as THREE.WebGLRenderer, scene = new THREE.Scene(), noGroup = null as unknown as THREE.Group;
  const light = new THREE.OrthographicCamera(-50, 50, 50, -50, 0.1, 100);
  light.position.z = 15; light.updateMatrixWorld();
  try {
    cell.onBeforeRender(renderer, scene, camera, geometry, material, noGroup);
    assert.equal(cell.count, 2, 'the hidden first instance stays in place');
    const detail = { ...geometry.drawRange };
    cell.onBeforeShadow(renderer, scene, camera, light, geometry, material, noGroup);
    assert.equal(cell.count, 3, 'even an interrupted colour draw leaves all casters available');
    cell.onAfterShadow(renderer, scene, camera, light, geometry, material, noGroup);
    ranges.restore();
    cell.onBeforeRender(renderer, scene, camera, geometry, material, noGroup);
    assert.equal(cell.count, 3); assert.deepEqual(geometry.drawRange, detail);
    cell.onAfterRender(renderer, scene, camera, geometry, material, noGroup);
  } finally { release(); cell.dispose(); geometry.dispose(); material.dispose(); ranges.restore(); dispose(); }
});
