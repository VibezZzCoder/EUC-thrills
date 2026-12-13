/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
import type { BoxCollider, Heightfield, LevelPlan, Surround } from '../level/plan.ts';
import type { GroundSample, GroundSupportWindow, GroundSupportWindowResult, ObstacleHit, ObstacleInitialExit, RagdollObstacleQuery, SurfaceId, TerrainSampler, Vec3 } from './world.ts';
import { GROUND_CERTIFICATE as CERT } from '../data/tuning.ts';

/**
 * A `TerrainSampler` built from a `LevelPlan`.
 *
 * Architecture invariant 3: simulation reaches the world only through this
 * interface, and the renderer answers no gameplay question. Invariant 2 puts
 * both downstream of the same plan — and at M4 that finally has teeth, because
 * the renderer's own copy of the ground is gone. The heightfield read below and
 * the mesh in `render/terrain.ts` are two readings of one array.
 *
 * **The two readings agree to the millimetre, and that took a decision.** A
 * heightfield cell is a quadrilateral whose four corner heights generally do
 * not lie in a plane, so "the height at a point inside it" has two reasonable
 * answers: bilinear interpolation, or the plane of whichever triangle the mesh
 * split it into. Bilinear is marginally smoother and disagrees with the drawn
 * surface everywhere except at the corners — the "rendered and collision
 * geometry need one owner" trap (master §5.4), whose symptom is a wheel that
 * floats a centimetre on one diagonal and sinks on the other. This samples the
 * triangle, split along the same diagonal the renderer uses, and returns that
 * triangle's exact plane normal. Faceting on a curved hill is a *presentation*
 * problem, and `EucController` smooths the rendered tilt without touching the
 * force.
 *
 * Nothing in this file may import three.js (invariant 1). That restriction is
 * what lets the whole controller — and this sampler with it — be tested under
 * `node --test` with no browser at all.
 */

/** A collider with its yaw pre-resolved into a cosine and a sine. */
interface PreparedCollider {
  readonly collider: BoxCollider;
  readonly cos: number;
  readonly sin: number;
  /** World-space XZ bounds, for the broadphase below. */
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  /** Does a chase camera behind this lose the rider? See `BoxCollider`. */
  readonly occludes: boolean;
}

/** Exact fragments are indexed by source cell, never walked world-wide. */
interface PreparedGroundTriangle {
  readonly surface: SurfaceId;
  readonly sourceSurface?: SurfaceId;
  readonly vertices: readonly [Vec3, Vec3, Vec3];
}

/**
 * The broadphase — M8.6, and the change that made solid dressing affordable.
 *
 * **Every query used to walk every collider.** That was the right shape for 95
 * authored blocks and it is the reason `level/plan.ts` spent three years'
 * worth of comment explaining why props could never be solid: the ground probe
 * runs twice per step at 120 Hz and the wheel-clearance ray up to three times
 * more, so per-query cost multiplied by 600 colliders was a real fraction of
 * the frame, spent almost entirely on boxes hundreds of metres away.
 *
 * A uniform grid over XZ replaces it. Colliders are bucketed once at
 * construction into a compressed-row layout — one `starts` array of offsets and
 * one flat `items` array — so a query touches one contiguous run of integers
 * per cell and allocates nothing. A ground probe reads a single cell; a ray
 * reads the cells its own bounding box covers, which for the longest arm the
 * camera asks about is four of them.
 *
 * The result is that per-query cost tracks *local* density rather than the
 * level's total, and adding dressing to the far side of the map costs the step
 * exactly nothing. The slice went from 95 colliders walked per probe to a
 * typical two or three, out of 633.
 *
 * A DDA march would visit fewer cells than the bounding box does on a long
 * diagonal ray. It is not worth the code here: every ray this sampler is asked
 * for is short — half a metre for wheel clearance, the camera arm for
 * obstruction — and a bounding box over four cells cannot be meaningfully
 * beaten while being much harder to get wrong.
 */
const GRID_TARGET_CELL = 8;
/**
 * Cap on the grid's own dimensions.
 *
 * The cell size grows to fit rather than the array growing without bound. M12's
 * generator decides how large a world is and this file does not get a say, so
 * "8 m cells" is a target and this is the actual guarantee: at most 65,536
 * cells, whatever anybody generates.
 */
const GRID_MAX_SPAN = 256;
/** Power of two. A short working set of non-flat triangle gradients, 12 KiB
 * per live sampler regardless of world extent. Flat worlds need no table. */
const SLOPE_SLOTS = 512;

/**
 * How far apart consecutive samples are while marching a ray over terrain, as
 * a fraction of the heightfield's spacing, and how many bisections refine the
 * crossing once one is found.
 *
 * Half a cell cannot step over a ridge in a one-metre field, and eight
 * bisections resolve the hit to under a millimetre across the longest arm the
 * camera ever asks about. The iteration cap is a runaway guard, not a range
 * limit: `Math.max` and `Math.floor` are not input validation, and a
 * `maxDistance` of `Infinity` reaching an unbounded loop is exactly the class
 * of bug that froze the tab once already (`docs/LESSONS_LEARNED.md`).
 */
const MARCH_FRACTION = 0.5;
const MARCH_REFINEMENTS = 8;
const MARCH_MAX_STEPS = 512;

export class PlanTerrainSampler implements TerrainSampler {
  /** Optional obstacle metadata scratch; no allocation on the ray path. */
  private readonly obstacleNormal: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly obstacleFace: ObstacleHit = { distance: 0, halfExtentX: 0, halfExtentZ: 0, inside: false, faceOffset: 0 };
  private readonly colliders: readonly PreparedCollider[];
  private readonly field: Heightfield;
  private slopes?: Float64Array;
  /** The field's transition flags (C1); undefined on every world but Foundry Yard. */
  private readonly transition: Heightfield['transition'];
  /** `LevelPlan.recovery` asks for a restart at rest (C5). */
  private readonly atRest: boolean;
  private readonly surround: Surround;
  private readonly groundPatches: ReadonlyMap<number, readonly PreparedGroundTriangle[]> | undefined;
  /** Detached geometry of ALL authored hazards, including painted spills.
   * X-sorted prefix bounds permit a complete local query with a finite visit cap.
   * No certificate cache or actor identity is retained. World replacement drops
   * these two sampler-owned arrays with the existing collider/field owner. */
  private readonly supportHazards: readonly GroundSupportWindow[];
  private readonly supportHazardPrefixMaxX: readonly number[];
  private readonly supportHazardsValid: boolean;

  /** Precomputed field extent, so the bounds test is two comparisons. */
  private readonly maxX: number;
  private readonly maxZ: number;

  // -- The collider grid ----------------------------------------------------
  private readonly gridOriginX: number;
  private readonly gridOriginZ: number;
  private readonly gridCell: number;
  private readonly gridColumns: number;
  private readonly gridRows: number;
  /** Compressed rows: `items[starts[c] .. starts[c + 1])` is cell `c`. */
  private readonly gridStarts: Int32Array;
  private readonly gridItems: Int32Array;
  /**
   * Per-collider query stamp, so a ray that gathers several cells tests each
   * collider once without allocating a Set or clearing an array.
   */
  private readonly stamps: Int32Array;
  private stamp = 0;

  /**
   * One flat array of colliders is built once at construction.
   *
   * Walking `plan.segments[].colliders[]` per query would put a nested loop and
   * two property lookups inside the 120 Hz step for no benefit; the plan is
   * immutable once emitted, by a hand-authored producer today and by a
   * generator at M12. The yaw is resolved here for the same reason — a
   * `Math.cos` per collider per query is thirty transcendentals a step on the
   * proving ground, to recompute a constant.
   *
   * **`plan.solids` is read on exactly the same terms as a segment's blocks**
   * (M8.6). A wall is a wall: the sampler is told what is solid and does not
   * care whether a level author drew it or the prop kit derived it from a tree.
   */
  constructor(plan: LevelPlan) {
    this.colliders = [
      ...plan.segments.flatMap((segment) => segment.colliders),
      ...(plan.solids ?? []),
    ].map((collider) => {
      const cos = Math.cos(collider.rotationY);
      const sin = Math.sin(collider.rotationY);
      // The box's own frame maps to the world by the transpose of the inverse
      // used below, so a half extent of (hx, hz) reaches this far on each world
      // axis. Absolute values because the extent is the same in both
      // directions whatever quadrant the yaw is in.
      const spanX = Math.abs(cos) * collider.halfExtents.x
        + Math.abs(sin) * collider.halfExtents.z;
      const spanZ = Math.abs(sin) * collider.halfExtents.x
        + Math.abs(cos) * collider.halfExtents.z;
      return {
        collider,
        cos,
        sin,
        minX: collider.centre.x - spanX,
        maxX: collider.centre.x + spanX,
        minZ: collider.centre.z - spanZ,
        maxZ: collider.centre.z + spanZ,
        occludes: collider.occludes !== false,
      };
    });
    this.field = plan.heightfield;
    this.transition = plan.heightfield.transition;
    this.atRest = plan.recovery?.speed === 'rest';
    this.surround = plan.surround;
    this.maxX = this.field.originX + (this.field.columns - 1) * this.field.spacing;
    this.maxZ = this.field.originZ + (this.field.rows - 1) * this.field.spacing;
    this.groundPatches = undefined;
    if (plan.groundSurfacePatches?.length) {
      const patches = new Map<number, PreparedGroundTriangle[]>();
      for (const patch of plan.groundSurfacePatches) for (const triangle of patch.triangles) {
        let cell = patches.get(triangle.cell);
        if (cell === undefined) { cell = []; patches.set(triangle.cell, cell); }
        cell.push({ surface: patch.surface, sourceSurface: patch.sourceSurface, vertices: triangle.vertices });
      }
      this.groundPatches = patches;
    }

    // -- Bucket every collider, once ----------------------------------------
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const prepared of this.colliders) {
      if (prepared.minX < minX) minX = prepared.minX;
      if (prepared.maxX > maxX) maxX = prepared.maxX;
      if (prepared.minZ < minZ) minZ = prepared.minZ;
      if (prepared.maxZ > maxZ) maxZ = prepared.maxZ;
    }
    // An empty plan still needs a grid a query can index into without a branch
    // on every read. One cell containing nothing answers every query correctly.
    if (this.colliders.length === 0) {
      minX = 0;
      maxX = 0;
      minZ = 0;
      maxZ = 0;
    }
    const spanX = Math.max(maxX - minX, 1e-6);
    const spanZ = Math.max(maxZ - minZ, 1e-6);
    this.gridCell = Math.max(
      GRID_TARGET_CELL,
      spanX / GRID_MAX_SPAN,
      spanZ / GRID_MAX_SPAN,
    );
    this.gridOriginX = minX;
    this.gridOriginZ = minZ;
    this.gridColumns = Math.max(1, Math.ceil(spanX / this.gridCell));
    this.gridRows = Math.max(1, Math.ceil(spanZ / this.gridCell));

    // Count and scatter in one grid. Inclusive sums give each bucket's
    // exclusive end. Walk colliders backwards to preserve tie order while
    // turning those ends into starts. The sentinel stays at the total.
    const cells = this.gridColumns * this.gridRows;
    const starts = this.gridStarts = new Int32Array(cells + 1);
    const count = (cell: number): void => { starts[cell]++; };
    for (const prepared of this.colliders) this.eachCell(prepared, count);
    for (let cell = 1; cell <= cells; cell++) starts[cell] += starts[cell - 1];
    const items = this.gridItems = new Int32Array(starts[cells]);
    let index = this.colliders.length;
    const insert = (cell: number): void => { items[--starts[cell]] = index; };
    while (index > 0) this.eachCell(this.colliders[--index], insert);
    this.stamps = new Int32Array(this.colliders.length);
    this.supportHazardsValid = (plan.hazards ?? []).every(hazard =>
      [hazard.centre.x, hazard.centre.z, hazard.radius].every(Number.isFinite) && hazard.radius >= 0);
    this.supportHazards = Object.freeze((plan.hazards ?? []).map(hazard => Object.freeze({
      minX: hazard.centre.x - hazard.radius, maxX: hazard.centre.x + hazard.radius,
      minZ: hazard.centre.z - hazard.radius, maxZ: hazard.centre.z + hazard.radius,
    })).sort((a, b) => a.minX - b.minX));
    let prefixMaxX = -Infinity;
    this.supportHazardPrefixMaxX = Object.freeze(this.supportHazards.map(hazard => {
      prefixMaxX = Math.max(prefixMaxX, hazard.maxX); return prefixMaxX;
    }));
  }

  /** How many colliders back this sampler. For diagnostics and tests. */
  get colliderCount(): number {
    return this.colliders.length;
  }

  /** Whole CLOSED rectangle, never endpoint samples. Requiring both complete
   * native triangles of every touched cell to be identical is conservative;
   * this first capability deliberately refuses partial triangles/raised roofs,
   * surround and mixed grades rather than approximating them. Field equality
   * is exact: there is no new height, normal, grip or collision tolerance.
   * Ground surface patches change labels only (see sampleField); their geometry
   * cannot affect this support-only result. Any touched authored hazard refuses.
   * Each call owns bounded ephemeral Sets/results; no memoized mutable source. */
  certifyFlatSupportWindow(input: GroundSupportWindow): GroundSupportWindowResult {
    const bounds = Object.freeze({ ...input });
    let fieldCells = 0, gridCells = 0, colliderReferences = 0, hazardReferences = 0;
    // The same keys in the same order, without a spread of a temporary per call.
    const result = (status: GroundSupportWindowResult['status'], reason: string, height?: number): GroundSupportWindowResult =>
      height === undefined ? Object.freeze({ status, reason, bounds, fieldCells, gridCells, colliderReferences, hazardReferences })
        : Object.freeze({ status, reason, bounds, height, fieldCells, gridCells, colliderReferences, hazardReferences });
    if (!(Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX) && Number.isFinite(bounds.minZ) && Number.isFinite(bounds.maxZ))
      || bounds.minX > bounds.maxX || bounds.minZ > bounds.maxZ)
      return result('unsupported', 'invalid-window');
    const field = this.field;
    if (!(Number.isFinite(field.originX) && Number.isFinite(field.originZ) && Number.isFinite(field.spacing)) || !(field.spacing > 0)
      || !Number.isInteger(field.columns) || !Number.isInteger(field.rows) || field.columns < 2 || field.rows < 2
      || bounds.minX < field.originX || bounds.maxX > this.maxX
      || bounds.minZ < field.originZ || bounds.maxZ > this.maxZ)
      return result('unsupported', 'surround-or-invalid-field');
    if (!this.supportHazardsValid) return result('unsupported', 'invalid-source-hazard');
    // Include BOTH owners at an exact grid edge; also include the cell selected
    // by native floor/clamp at the outer boundary. A closed proof cannot omit it.
    // Scalars, not pairs: this runs per source span of every anticipation scan.
    const lower = (minimum: number, origin: number, count: number) => {
      const first = (minimum - origin) / field.spacing;
      return Math.max(0, Math.min(count - 2, Math.floor(first) - (Number.isInteger(first) ? 1 : 0)));
    };
    const upper = (maximum: number, origin: number, count: number) =>
      Math.max(0, Math.min(count - 2, Math.floor((maximum - origin) / field.spacing)));
    const fc = lower(bounds.minX, field.originX, field.columns), tc = upper(bounds.maxX, field.originX, field.columns);
    const fr = lower(bounds.minZ, field.originZ, field.rows), tr = upper(bounds.maxZ, field.originZ, field.rows);
    if ((tc - fc + 1) * (tr - fr + 1) > CERT.maximumFieldCells)
      return result('overflow', 'field-cell-cap');
    let height: number | undefined;
    for (let row = fr; row <= tr; row++) for (let column = fc; column <= tc; column++) {
      fieldCells++;
      const base = row * field.columns + column;
      // The cell's four corners in the original order, indexed (no array).
      for (let corner = 0; corner < 4; corner++) {
        const index = corner === 0 ? base : corner === 1 ? base + 1 : corner === 2 ? base + field.columns : base + field.columns + 1;
        const value = field.heights[index];
        if (!Number.isFinite(value)) return result('unsupported', 'invalid-source-height');
        if (height === undefined) height = value;
        if (value !== height) return result('unsupported', 'nonflat-source-triangle');
      }
    }
    const fromColumn = this.columnAt(bounds.minX), toColumn = this.columnAt(bounds.maxX);
    const fromRow = this.rowAt(bounds.minZ), toRow = this.rowAt(bounds.maxZ);
    if ((toColumn - fromColumn + 1) * (toRow - fromRow + 1) > CERT.maximumGridCells)
      return result('overflow', 'collider-grid-cap');
    const visited = new Set<number>();
    const touches = (other: GroundSupportWindow) => other.maxX >= bounds.minX && other.minX <= bounds.maxX
      && other.maxZ >= bounds.minZ && other.minZ <= bounds.maxZ;
    for (let row = fromRow; row <= toRow; row++) for (let column = fromColumn; column <= toColumn; column++) {
      gridCells++;
      const cell = row * this.gridColumns + column;
      for (let slot = this.gridStarts[cell]; slot < this.gridStarts[cell + 1]; slot++) {
        if (colliderReferences >= CERT.maximumColliderReferences) return result('overflow', 'collider-reference-cap');
        colliderReferences++;
        const index = this.gridItems[slot];
        if (visited.has(index)) continue;
        visited.add(index);
        const box = this.colliders[index], top = box.collider.centre.y + box.collider.halfExtents.y;
        if (!Number.isFinite(top)) return result('unsupported', 'invalid-source-top');
        // AABB may include a rotated box's empty corners: false refusal is safe.
        if (top > height! && touches(box)) return result('unsupported', 'higher-solid-top');
      }
    }
    let low = 0, high = this.supportHazards.length;
    while (low < high) { const middle = (low + high) >>> 1;
      if (this.supportHazardPrefixMaxX[middle] < bounds.minX) low = middle + 1; else high = middle; }
    for (let index = low; index < this.supportHazards.length && this.supportHazards[index].minX <= bounds.maxX; index++) {
      if (hazardReferences >= CERT.maximumHazardReferences) return result('overflow', 'hazard-reference-cap');
      hazardReferences++;
      const hazard = this.supportHazards[index];
      if (!(Number.isFinite(hazard.minX) && Number.isFinite(hazard.maxX) && Number.isFinite(hazard.minZ) && Number.isFinite(hazard.maxZ)))
        return result('unsupported', 'invalid-source-hazard');
      if (touches(hazard)) return result('unsupported', 'authored-hazard');
    }
    return result('flat', 'complete-native-flat-window', height);
  }

  sampleGround(x: number, z: number, out: GroundSample): GroundSample {
    this.sampleField(x, z, out);
    if(out.base!==undefined){out.base.height=out.height;out.base.normal.x=out.normal.x;out.base.normal.y=out.normal.y;out.base.normal.z=out.normal.z;}

    // Anything solid standing on the terrain wins if its top face is higher.
    // Every collider is upright, so its top face is level and its normal is up
    // whatever its yaw — which is the whole reason a kerb is a collider rather
    // than heightfield detail: the step has to be a genuine vertical face.
    //
    // Only the colliders in this point's own grid cell are candidates, which is
    // where the 120 Hz ground probe stopped caring how large the level is.
    const cell = this.cellAt(x, z);
    const end = this.gridStarts[cell + 1];
    for (let slot = this.gridStarts[cell]; slot < end; slot += 1) {
      const { collider, cos, sin } = this.colliders[this.gridItems[slot]];
      const dx = x - collider.centre.x;
      const dz = z - collider.centre.z;
      // Into the box's own frame. A yaw of h maps local +Z onto the world
      // heading and local +X onto the rider's left (see `level/segments.ts`),
      // so the inverse is the transpose below.
      const localX = cos * dx - sin * dz;
      const localZ = sin * dx + cos * dz;
      if (Math.abs(localX) > collider.halfExtents.x) continue;
      if (Math.abs(localZ) > collider.halfExtents.z) continue;

      const top = collider.centre.y + collider.halfExtents.y;
      if (top <= out.height) continue;

      out.height = top;
      out.surface = collider.surface;
      out.traction = undefined;
      out.normal.x = 0;
      out.normal.y = 1;
      out.normal.z = 0;
      out.offCourse = false;
    }

    return out;
  }

  /**
   * Visit every grid cell a collider's bounds touch.
   *
   * Called twice at construction and never again. A collider spanning several
   * cells is listed in all of them, which is what makes a single-cell lookup a
   * complete answer for a point query.
   */
  private eachCell(prepared: PreparedCollider, visit: (cell: number) => void): void {
    const fromColumn = this.columnAt(prepared.minX);
    const toColumn = this.columnAt(prepared.maxX);
    const fromRow = this.rowAt(prepared.minZ);
    const toRow = this.rowAt(prepared.maxZ);
    for (let row = fromRow; row <= toRow; row += 1) {
      for (let column = fromColumn; column <= toColumn; column += 1) {
        visit(row * this.gridColumns + column);
      }
    }
  }

  /**
   * Grid column and row for a world coordinate, clamped into the grid.
   *
   * Clamping rather than rejecting is correct and not a shortcut: the grid's
   * bounds are the union of every collider's bounds, so a point outside them is
   * outside every collider. It lands in a border cell, whose colliders then
   * fail the exact test they were always going to fail.
   */
  private columnAt(x: number): number {
    const column = Math.floor((x - this.gridOriginX) / this.gridCell);
    return column < 0 ? 0 : column >= this.gridColumns ? this.gridColumns - 1 : column;
  }

  private rowAt(z: number): number {
    const row = Math.floor((z - this.gridOriginZ) / this.gridCell);
    return row < 0 ? 0 : row >= this.gridRows ? this.gridRows - 1 : row;
  }

  private cellAt(x: number, z: number): number {
    return this.rowAt(z) * this.gridColumns + this.columnAt(x);
  }

  /**
   * Nearest intersection along a ray, or null.
   *
   * Boxes are solved exactly with the standard slab test; terrain is marched,
   * because a heightfield has no closed form and the alternative — testing
   * every triangle the ray's footprint crosses — is more code for an answer
   * that is not more correct at half-cell steps.
   *
   * A ray whose origin is already inside geometry, or already below the
   * terrain, reports distance 0 rather than the far face: a feeler that has
   * been swallowed has found something, and reporting the exit point would tell
   * the caller the obstruction is ahead of them rather than around them.
   */
  raycast(origin: Vec3, direction: Vec3, maxDistance: number): number | null {
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length === 0 || !(maxDistance > 0) || !Number.isFinite(maxDistance)) return null;

    const dx = direction.x / length;
    const dy = direction.y / length;
    const dz = direction.z / length;

    let nearest = this.raycastTerrain(origin, dx, dy, dz, maxDistance);
    // **Occluders only** (M8.6). This ray exists for the chase camera, and the
    // camera's job is to keep the rider in shot rather than to avoid touching
    // scenery. A lamp post is narrower than the rider and crosses the ray for a
    // handful of frames; obeying it would slam the arm in at its 0.05 s attack
    // and crawl it back out over 0.55 s, over and over down a lamp-lined
    // avenue, for an occlusion the player never had. Every authored block still
    // occludes — `occludes` defaults true and only derived dressing sets it
    // false — so the M4 gateway pull-in the obstruction was tuned against is
    // untouched. Nothing here changes what stops a wheel; see `raycastObstacle`.
    const obstacle = this.raycastPreparedBoxes(origin, dx, dy, dz, maxDistance, true);
    if (obstacle !== null && (nearest === null || obstacle < nearest)) nearest = obstacle;
    return nearest;
  }

  /**
   * Exact box-only cast for physical machine clearance around authored props.
   *
   * With no width this is the old ray. A positive `sweepHalfWidth` turns it
   * into a sideways line-segment cast for post-sized boxes: the exact
   * Minkowski expansion of that oriented box by the machine's cross-track
   * envelope. Broad walls and route-edge structures keep the centre-ray
   * behaviour their slide resolver and authored clearances were built around.
   * This still keeps one grid query and one slab test per candidate while
   * allowing a pedal to meet a narrow post even when the tyre centreline
   * passes beside it.
   */
  raycastObstacle(
    origin: Vec3,
    direction: Vec3,
    maxDistance: number,
    sweepHalfWidth = 0,
    sweepLateral?: Vec3,
    out?: ObstacleHit,
    initialExit?: ObstacleInitialExit,
    limb?: RagdollObstacleQuery,
  ): number | null {
    const length = Math.hypot(direction.x, direction.y, direction.z);
    if (length === 0 || !(maxDistance > 0) || !Number.isFinite(maxDistance)) return null;
    const width = Number.isFinite(sweepHalfWidth) && sweepHalfWidth > 0
      ? sweepHalfWidth
      : 0;
    const dx = direction.x / length;
    const dy = direction.y / length;
    const dz = direction.z / length;
    const horizontal = Math.hypot(dx, dz);
    const suppliedLateralLength = sweepLateral === undefined
      ? 0
      : Math.hypot(sweepLateral.x, sweepLateral.z);
    const lateralX = suppliedLateralLength > 0
      ? sweepLateral!.x / suppliedLateralLength
      : horizontal > 0 ? -dz / horizontal : 0;
    const lateralZ = suppliedLateralLength > 0
      ? sweepLateral!.z / suppliedLateralLength
      : horizontal > 0 ? dx / horizontal : 0;
    return this.raycastPreparedBoxes(
      origin,
      dx,
      dy,
      dz,
      maxDistance,
      // Everything solid, because this one is the wheel meeting the world.
      false,
      width,
      lateralX,
      lateralZ,
      out,
      initialExit,
      limb,
    );
  }

  /**
   * Nearest box along a ray, gathered through the grid.
   *
   * The ray's own XZ bounding box picks the candidate cells and the stamp array
   * keeps a collider listed in several of them from being tested twice. Exact
   * slab tests then run on what survives — the broadphase narrows the set and
   * decides nothing.
   */
  private raycastPreparedBoxes(
    origin: Vec3,
    dx: number,
    dy: number,
    dz: number,
    maxDistance: number,
    occludersOnly: boolean,
    sweepHalfWidth = 0,
    suppliedLateralX?: number,
    suppliedLateralZ?: number,
    out?: ObstacleHit,
    initialExit?: ObstacleInitialExit,
    limb?: RagdollObstacleQuery,
  ): number | null {
    const endX = origin.x + dx * maxDistance;
    const endZ = origin.z + dz * maxDistance;
    // The broadphase has to gather boxes touched by the swept width as well as
    // by the centre ray. Expanding by the full half-width is conservative by
    // at most one adjacent cell and cannot change the exact answer below.
    let minimumX=Math.min(origin.x,endX)-sweepHalfWidth,maximumX=Math.max(origin.x,endX)+sweepHalfWidth;
    let minimumZ=Math.min(origin.z,endZ)-sweepHalfWidth,maximumZ=Math.max(origin.z,endZ)+sweepHalfWidth;
    if(limb!==undefined){minimumX=Math.min(minimumX,limb.minX);maximumX=Math.max(maximumX,limb.maxX);minimumZ=Math.min(minimumZ,limb.minZ);maximumZ=Math.max(maximumZ,limb.maxZ);}
    const fromColumn=this.columnAt(minimumX),toColumn=this.columnAt(maximumX),fromRow=this.rowAt(minimumZ),toRow=this.rowAt(maximumZ);

    const horizontal = Math.hypot(dx, dz);
    const lateralX = suppliedLateralX ?? (horizontal > 0 ? -dz / horizontal : 0);
    const lateralZ = suppliedLateralZ ?? (horizontal > 0 ? dx / horizontal : 0);

    this.stamp += 1;
    const stamp = this.stamp;
    let nearest: number | null = null;
    let exitSeen = false;
    if(limb!==undefined){limb.count=0;limb.overflow=false;limb.fulfilled=true;}
    if (initialExit !== undefined && (!Number.isInteger(initialExit.colliderIndex)
      || initialExit.colliderIndex < 0 || initialExit.colliderIndex >= this.colliders.length
      || !validInitialExit(origin, dx, dy, dz, maxDistance, sweepHalfWidth,
        this.colliders[initialExit.colliderIndex], initialExit))) return 0;
    for (let row = fromRow; row <= toRow; row += 1) {
      const rowBase = row * this.gridColumns;
      for (let column = fromColumn; column <= toColumn; column += 1) {
        const cell = rowBase + column;
        const end = this.gridStarts[cell + 1];
        for (let slot = this.gridStarts[cell]; slot < end; slot += 1) {
          const index = this.gridItems[slot];
          if (this.stamps[index] === stamp) continue;
          this.stamps[index] = stamp;
          const prepared = this.colliders[index];
          if (occludersOnly && !prepared.occludes) continue;
          if(limb!==undefined) {
            const box=prepared.collider;
            if(prepared.maxX>=limb.minX&&prepared.minX<=limb.maxX
              &&box.centre.y+box.halfExtents.y>=limb.minY&&box.centre.y-box.halfExtents.y<=limb.maxY
              &&prepared.maxZ>=limb.minZ&&prepared.minZ<=limb.maxZ) {
              if(limb.count>=limb.capacity)limb.overflow=true;
              else {const at=limb.recordOffset+limb.count++*9,records=limb.records;
                records[at]=index;records[at+1]=box.centre.x;records[at+2]=box.centre.y;records[at+3]=box.centre.z;
                records[at+4]=box.halfExtents.x;records[at+5]=box.halfExtents.y;records[at+6]=box.halfExtents.z;
                records[at+7]=prepared.cos;records[at+8]=prepared.sin;}
            }
          }
          if (initialExit !== undefined) {
            // One traversal checks the entire prefix and suffix. A nearest-hit
            // reversal would hide another collider behind the initial overlap.
            if (index === initialExit.colliderIndex) { exitSeen = true; continue; }
            if (intersectBox(origin, dx, dy, dz, prepared, maxDistance, 0, 0, 0,
              undefined, undefined, sweepHalfWidth) !== null) return 0;
            continue;
          }
          // The widened query exists for pole-like colliders whose entire
          // footprint can hide beside the tyre. Applying it to a long fence or
          // wall changes the established navigation corridor by a pedal width
          // and makes the axis-slide resolver fight authored route edges. A
          // box that is no wider than the envelope in both local horizontal
          // axes is point-like; everything else keeps the centre-ray contract.
          const effectiveSweep = prepared.collider.halfExtents.x <= sweepHalfWidth
            && prepared.collider.halfExtents.z <= sweepHalfWidth
            ? sweepHalfWidth
            : 0;
          const hit = intersectBox(
            origin,
            dx,
            dy,
            dz,
            prepared,
            maxDistance,
            lateralX,
            lateralZ,
            effectiveSweep,
            out?.normal === undefined ? undefined : this.obstacleNormal,
            out?.inside === undefined ? undefined : this.obstacleFace,
          );
          if (hit !== null && (nearest === null || hit < nearest)) {
            nearest = hit;
            if (out !== undefined) {
              out.distance = hit;
              out.halfExtentX = prepared.collider.halfExtents.x;
              out.halfExtentZ = prepared.collider.halfExtents.z;
              if (out.normal !== undefined) { out.normal.x = this.obstacleNormal.x; out.normal.y = this.obstacleNormal.y; out.normal.z = this.obstacleNormal.z; }
              if (out.inside !== undefined) { out.inside = this.obstacleFace.inside; out.colliderIndex = index; out.faceOffset = this.obstacleFace.faceOffset; }
            }
          }
        }
      }
    }
    return initialExit === undefined ? nearest : exitSeen ? null : 0;
  }

  /**
   * Terrain height, surface, and plane normal at a point, written into `out`.
   *
   * Off the field this is the surround, which is real ground rather than a
   * fallback — the M2 sampler's `fallbackHeight` hack is gone, and with it the
   * idea that leaving the level is an error state.
   */
  private sampleField(x: number, z: number, out: GroundSample): void {
    const field = this.field;

    if (x < field.originX || x > this.maxX || z < field.originZ || z > this.maxZ) {
      out.height = this.surround.height;
      out.surface = this.surround.surface;
      out.traction = undefined;
      out.normal.x = 0;
      out.normal.y = 1;
      out.normal.z = 0;
      out.offCourse = true;
      return;
    }

    const fx = (x - field.originX) / field.spacing;
    const fz = (z - field.originZ) / field.spacing;
    // Clamped so a point exactly on the far edge lands in the last cell rather
    // than one past it.
    const column = Math.min(field.columns - 2, Math.max(0, Math.floor(fx)));
    const row = Math.min(field.rows - 2, Math.max(0, Math.floor(fz)));
    const u = fx - column;
    const v = fz - row;

    const base = row * field.columns + column;
    const h00 = field.heights[base];
    const h10 = field.heights[base + 1];
    const h01 = field.heights[base + field.columns];
    const h11 = field.heights[base + field.columns + 1];

    // Split along the (0,0)-(1,1) diagonal, which is the diagonal
    // `render/terrain.ts` emits. Below it (v < u) the triangle is
    // (h00, h10, h11); above it, (h00, h01, h11).
    let dhdu: number;
    let dhdv: number;
    let height: number;
    if (v < u) {
      dhdu = h10 - h00;
      dhdv = h11 - h10;
      height = h00 + dhdu * u + dhdv * v;
    } else {
      dhdu = h11 - h01;
      dhdv = h01 - h00;
      height = h00 + dhdu * u + dhdv * v;
    }

    // u runs along +X and v along +Z, so the surface gradient is those two
    // differences over the spacing, and the normal is (-dh/dx, 1, -dh/dz)
    // normalised.
    // The `=== 0` guards normalise negative zero away. `-0` compares equal to
    // `0` but is not deep-equal to it, so without them a flat surface reports a
    // normal that reads as `{x: -0, y: 1, z: -0}` in every assertion, every
    // debug print, and every serialised snapshot.
    const gx = dhdu === 0 ? 0 : -dhdu / field.spacing;
    const gz = dhdv === 0 ? 0 : -dhdv / field.spacing;
    // Flat roads and pavements are the common case for foot, wheel and
    // hull supports. Their unit normal already has length exactly one.
    const inverse = gx === 0 && gz === 0 ? 1 : this.slopeInverse(base * 2 + (v < u ? 1 : 0), gx, gz);

    out.height = height;
    out.normal.x = gx === 0 ? 0 : gx * inverse;
    out.normal.y = inverse;
    out.normal.z = gz === 0 ? 0 : gz * inverse;
    out.surface = field.surfaces[row * (field.columns - 1) + column];
    // Paving replaces the field's surface only. sampleGround applies higher
    // box tops afterwards, so a narrow apron never paints a building roof.
    if (this.groundPatches) {
      const cell = row * (field.columns - 1) + column;
      const sourceSurface = out.surface;
      this.applyGroundPatches(cell, x, z, sourceSurface, out);
      // The sampler assigns a grid edge to its +X/+Z cell. A paving fragment
      // ending exactly on that edge can belong only to the other cell, so
      // visit its touching neighbour as well at that boundary.
      if (u < 1e-9 && column > 0) this.applyGroundPatches(cell - 1, x, z, sourceSurface, out);
      if (v < 1e-9 && row > 0) this.applyGroundPatches(cell - (field.columns - 1), x, z, sourceSurface, out);
      if (u < 1e-9 && v < 1e-9 && column > 0 && row > 0) this.applyGroundPatches(cell - field.columns, x, z, sourceSurface, out);
    }
    // A grip-only cell rides as its own surface unless paving replaced the
    // ground it lies under.
    const gripCell = row * (field.columns - 1) + column;
    const ridden = field.traction?.[gripCell];
    out.traction = ridden !== undefined && out.surface === field.surfaces[gripCell] ? ridden : undefined;
    out.offCourse = false;
  }

  /** Wheels and foot probes repeatedly visit the same few planes. A triangle
   * picks a slot, but both current gradients must match before reusing the
   * norm. Aliases and height changes are misses. A zero-filled slot cannot
   * match since the level case is handled above. No ground answer is cached. */
  private slopeInverse(triangle: number, gx: number, gz: number): number {
    const slopes = this.slopes ??= new Float64Array(SLOPE_SLOTS * 3);
    const offset = (triangle & (SLOPE_SLOTS - 1)) * 3;
    if (slopes[offset] === gx && slopes[offset + 1] === gz) return slopes[offset + 2];
    const inverse = 1 / Math.hypot(gx, 1, gz);
    slopes[offset] = gx;
    slopes[offset + 1] = gz;
    slopes[offset + 2] = inverse;
    return inverse;
  }

  private applyGroundPatches(cell: number, x: number, z: number, sourceSurface: SurfaceId, out: GroundSample): void {
    const patches = this.groundPatches!.get(cell);
    if (patches) for (const patch of patches) {
      // A touching fragment from the other cell may cover this exact edge,
      // but must not replace this cell's distinct original road semantics.
      if (patch.sourceSurface !== undefined && patch.sourceSurface !== sourceSurface) continue;
      if (containsGroundTriangle(patch.vertices, x, z)) out.surface = patch.surface;
    }
  }

  /**
   * The flagged-transition answer (`TerrainSampler.transitionAt`, C1): the
   * cell `sampleField` would interpolate in, by the same index arithmetic, so
   * a point on a grid line belongs to its +X/+Z cell here too.
   */
  transitionAt(x: number, z: number): boolean {
    const flags = this.transition;
    if (flags === undefined) return false;
    const field = this.field;
    if (x < field.originX || x > this.maxX || z < field.originZ || z > this.maxZ) return false;
    const column = Math.min(field.columns - 2, Math.max(0, Math.floor((x - field.originX) / field.spacing)));
    const row = Math.min(field.rows - 2, Math.max(0, Math.floor((z - field.originZ) / field.spacing)));
    return flags[row * (field.columns - 1) + column] === true;
  }

  /** `LevelPlan.recovery` (`TerrainSampler.restartsAtRest`, C5). */
  restartsAtRest(): boolean {
    return this.atRest;
  }

  /** Terrain height alone. The marcher's inner loop; no normal, no surface. */
  private heightAt(x: number, z: number): number {
    const field = this.field;
    if (x < field.originX || x > this.maxX || z < field.originZ || z > this.maxZ) {
      return this.surround.height;
    }

    const fx = (x - field.originX) / field.spacing;
    const fz = (z - field.originZ) / field.spacing;
    const column = Math.min(field.columns - 2, Math.max(0, Math.floor(fx)));
    const row = Math.min(field.rows - 2, Math.max(0, Math.floor(fz)));
    const u = fx - column;
    const v = fz - row;

    const base = row * field.columns + column;
    const h00 = field.heights[base];
    if (v < u) {
      const h10 = field.heights[base + 1];
      const h11 = field.heights[base + field.columns + 1];
      return h00 + (h10 - h00) * u + (h11 - h10) * v;
    }
    const h01 = field.heights[base + field.columns];
    const h11 = field.heights[base + field.columns + 1];
    return h00 + (h11 - h01) * u + (h01 - h00) * v;
  }

  private raycastTerrain(
    origin: Vec3,
    dx: number,
    dy: number,
    dz: number,
    maxDistance: number,
  ): number | null {
    if (origin.y <= this.heightAt(origin.x, origin.z)) return 0;

    const step = Math.max(this.field.spacing * MARCH_FRACTION, maxDistance / MARCH_MAX_STEPS);
    let previous = 0;

    for (let t = step; ; t += step) {
      const capped = Math.min(t, maxDistance);
      const height = this.heightAt(origin.x + dx * capped, origin.z + dz * capped);
      if (origin.y + dy * capped <= height) {
        // Bisect between the last point known to be above ground and this one.
        let low = previous;
        let high = capped;
        for (let i = 0; i < MARCH_REFINEMENTS; i += 1) {
          const mid = (low + high) / 2;
          const midHeight = this.heightAt(origin.x + dx * mid, origin.z + dz * mid);
          if (origin.y + dy * mid <= midHeight) high = mid;
          else low = mid;
        }
        return high;
      }
      if (capped >= maxDistance) return null;
      previous = capped;
    }
  }
}

function containsGroundTriangle(vertices: readonly [Vec3, Vec3, Vec3], x: number, z: number): boolean {
  let positive = false, negative = false;
  for (let index = 0; index < 3; index++) {
    const a = vertices[index], b = vertices[(index + 1) % 3];
    const cross = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
    if (cross > 1e-9) positive = true;
    if (cross < -1e-9) negative = true;
  }
  return !(positive && negative);
}

/** Revalidate the earned raw face and require a full-radius exit through that
 * side. All other boxes are checked separately in the same grid traversal. */
function validInitialExit(origin: Vec3,dx: number,dy: number,dz: number,distance: number,radius: number,
  prepared: PreparedCollider,certificate: ObstacleInitialExit): boolean {
  const {collider,cos,sin}=prepared,{centre:c,halfExtents:h}=collider,n=certificate.normal;
  if (!(radius>=0) || !(certificate.slack>=0) || !Number.isFinite(certificate.faceOffset)) return false;
  const sx=cos*(origin.x-c.x)-sin*(origin.z-c.z),sy=origin.y-c.y,sz=sin*(origin.x-c.x)+cos*(origin.z-c.z);
  if (!(Math.abs(sx)<h.x&&Math.abs(sy)<h.y&&Math.abs(sz)<h.z)) return false;
  const nx=cos*n.x-sin*n.z,ny=n.y,nz=sin*n.x+cos*n.z;
  const axis=Math.abs(nx)>.999999?0:Math.abs(ny)>.999999?1:Math.abs(nz)>.999999?2:-1;
  if(axis<0 || Math.abs(Math.abs(axis===0?nx:axis===1?ny:nz)-1)>1e-7
    || (axis!==0&&Math.abs(nx)>1e-7) || (axis!==1&&Math.abs(ny)>1e-7) || (axis!==2&&Math.abs(nz)>1e-7))return false;
  const offset=n.x*c.x+n.y*c.y+n.z*c.z+(axis===0?h.x:axis===1?h.y:h.z);
  if(Math.abs(offset-certificate.faceOffset)>1e-7)return false;
  const progress=n.x*dx+n.y*dy+n.z*dz,start=n.x*origin.x+n.y*origin.y+n.z*origin.z;
  if(!(progress>0) || start+progress*distance<offset+radius+certificate.slack-1e-7)return false;
  const exit=(offset+radius-start)/progress;
  // At the recorded side's expanded face, the other two coordinates must
  // still lie in their expanded slabs; exiting a different face is refused.
  const ex=sx+(cos*dx-sin*dz)*exit,ey=sy+dy*exit,ez=sz+(sin*dx+cos*dz)*exit;
  return exit>=0&&exit<=distance&&Math.abs(ex)<=h.x+radius+1e-7
    &&Math.abs(ey)<=h.y+radius+1e-7&&Math.abs(ez)<=h.z+radius+1e-7;
}

function intersectBox(
  origin: Vec3,
  dx: number,
  dy: number,
  dz: number,
  prepared: PreparedCollider,
  maxDistance: number,
  lateralX = 0,
  lateralZ = 0,
  sweepHalfWidth = 0,
  normal?: Vec3,
  face?: ObstacleHit,
  sphereRadius = 0,
): number | null {
  const { collider, cos, sin } = prepared;
  const { centre, halfExtents } = collider;

  // Both the origin and the direction go into the box's own frame, where the
  // test is the ordinary axis-aligned one. A rotation preserves length, so the
  // distance that comes out needs no correction.
  const rx = origin.x - centre.x;
  const rz = origin.z - centre.z;
  const startX = cos * rx - sin * rz;
  const startZ = sin * rx + cos * rz;
  const startY = origin.y - centre.y;
  const deltaX = cos * dx - sin * dz;
  const deltaZ = sin * dx + cos * dz;

  // Ordinary controller casts ask only for the distance and carry no sphere
  // radius. Keep that hot path on the exact pre-ragdoll slab arithmetic: face
  // selection is observable only through the optional outputs below.
  if (normal === undefined && face === undefined && sphereRadius === 0) {
    const expandedHalfX = halfExtents.x
      + sweepHalfWidth * Math.abs(cos * lateralX - sin * lateralZ);
    const expandedHalfZ = halfExtents.z
      + sweepHalfWidth * Math.abs(sin * lateralX + cos * lateralZ);

    let enter = 0;
    let exit = maxDistance;
    const axes: [number, number, number][] = [
      [startX, deltaX, expandedHalfX],
      [startY, dy, halfExtents.y],
      [startZ, deltaZ, expandedHalfZ],
    ];
    for (const [start, delta, halfExtent] of axes) {
      if (delta === 0) {
        if (start < -halfExtent || start > halfExtent) return null;
        continue;
      }
      const inverse = 1 / delta;
      let near = (-halfExtent - start) * inverse;
      let far = (halfExtent - start) * inverse;
      if (near > far) [near, far] = [far, near];
      if (near > enter) enter = near;
      if (far < exit) exit = far;
      if (enter > exit) return null;
    }
    return enter;
  }

  // A sideways line segment swept along the ray is the Minkowski sum of the
  // box and that segment. Project the segment onto the box's local axes and
  // enlarge only X/Z; its height is still the controller's chosen feeler
  // height, so mountable kerbs remain mountable.
  const expandedHalfX = halfExtents.x
    + sweepHalfWidth * Math.abs(cos * lateralX - sin * lateralZ) + sphereRadius;
  const expandedHalfZ = halfExtents.z
    + sweepHalfWidth * Math.abs(sin * lateralX + cos * lateralZ) + sphereRadius;

  let enter = 0;
  let exit = maxDistance;
  let enterAxis = -1, enterSign = 0, axis = -1;

  const axes: [number, number, number][] = [
    [startX, deltaX, expandedHalfX],
    [startY, dy, halfExtents.y + sphereRadius],
    [startZ, deltaZ, expandedHalfZ],
  ];

  for (const [start, delta, halfExtent] of axes) {
    axis += 1;
    if (delta === 0) {
      // Parallel to this pair of slabs: either always inside them or never.
      if (start < -halfExtent || start > halfExtent) return null;
      continue;
    }

    const inverse = 1 / delta;
    let near = (-halfExtent - start) * inverse;
    let far = (halfExtent - start) * inverse;
    if (near > far) [near, far] = [far, near];

    if (near > enter) { enter = near; enterAxis = axis; enterSign = delta > 0 ? -1 : 1; }
    if (far < exit) exit = far;
    if (enter > exit) return null;
  }

  if (normal !== undefined || face !== undefined) {
    if (enterAxis < 0) {
      // Inside-origin rays keep their established zero distance. Supply the
      // nearest outward face, with deterministic X/Y/Z tie order.
      let nearest = Infinity;
      for (let index = 0; index < axes.length; index += 1) { const [start, , half] = axes[index], depth = half - Math.abs(start);
        if (depth < nearest) { nearest = depth; enterAxis = index; enterSign = start < 0 ? -1 : 1; } }
    }
    const nx = enterAxis === 0 ? cos * enterSign : enterAxis === 2 ? sin * enterSign : 0;
    const ny = enterAxis === 1 ? enterSign : 0;
    const nz = enterAxis === 0 ? -sin * enterSign : enterAxis === 2 ? cos * enterSign : 0;
    if (normal !== undefined) { normal.x = nx; normal.y = ny; normal.z = nz; }
    if (face !== undefined) {
      face.inside = Math.abs(startX) < halfExtents.x && Math.abs(startY) < halfExtents.y && Math.abs(startZ) < halfExtents.z;
      face.faceOffset = nx * centre.x + ny * centre.y + nz * centre.z
        + (enterAxis === 0 ? halfExtents.x : enterAxis === 1 ? halfExtents.y : halfExtents.z);
    }
  }

  return enter;
}

/** Every base-ground surface, including exact sub-cell paving. For tests and QA. */
export function paintedSurfaces(plan: LevelPlan): Set<SurfaceId> {
  const surfaces = new Set(plan.heightfield.surfaces);
  for (const patch of plan.groundSurfacePatches ?? []) surfaces.add(patch.surface);
  return surfaces;
}
