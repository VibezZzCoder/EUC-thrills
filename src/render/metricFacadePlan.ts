/*! EUC Thrills — (c) 2026 VibezZzCoder — MIT — https://github.com/VibezZzCoder/EUC-thrills */
/** R20 SOURCE-ONLY ARCHITECTURAL CADENCE PROPOSAL. Intended target: src/render/metricFacadePlan.ts.
 * CPU descriptors only; no GPU allocation, producer edits or physics writes.
 * Installation is guarded by an explicit, source-indexed exemplar selection. */
import { dwellingSpans, existingEntryWalkBottom } from './metricArchitecture.ts';
import type { BuildingPiece } from '../data/buildingLooks.ts';
import type { LevelPlan, Prop, BoxCollider } from '../level/plan.ts';
import type { Vec3 } from '../simulation/world.ts';
import { exactBuildingBody } from '../level/protectedSiteEligibility.ts';
import { exteriorComposition } from './districtExteriorSites.ts';
import type { FacadeOpening } from './streetFacadeOpenings.ts';
import { groundOwnsFlushFloor } from './coplanarGround.ts';
import { awningOver, DOOR_STEP, signLettering, streetEntrances, type EntranceRequest, type StreetEntrance } from './buildingEntrances.ts';
import { PREPARATION_SLICE, runSteps, type Steps } from '../shared/preparationSteps.ts';

export type MetricFinish = 'masonry' | 'frame' | 'roofEdge' | 'entry' | 'glazing';
/** A colour role inside a finish's batch: every finish, and a shop board's cream (2026-10-22). */
export type MetricColour = MetricFinish | 'signBoard';
export type MetricSurfaceKind = 'wall' | 'reveal' | 'closed-pane' | 'pane-frame'
  | 'closed-entry' | 'closed-service' | 'service-slat' | 'roof' | 'roof-joint' | 'cap' | 'structural-return'
  /** Street entrances (2026-10-22): a shop's fascia board, a front door's canopy, a side door's hood,
   * and the step in front of a door that opens onto turf. */
  | 'sign' | 'canopy' | 'step';
export interface MetricSurface {
  readonly propIndex: number;
  readonly pieceKey: string;
  readonly kind: MetricSurfaceKind;
  readonly finish: MetricFinish;
  /** Ordered convex polygon with outward winding. Already cut by accepted masks. */
  readonly vertices: readonly Vec3[];
  readonly normal: Vec3;
  readonly batchKey: string;
  /** The colour role, when it is not the batch's own finish (2026-10-22): a
   * street door's leaf, board or canopy draws in the frame batch every
   * metric cell already submits, in the entry or roof colour. */
  readonly colour?: MetricColour;
  /** Exact selected residential roof hull owns near and static-far casting. */
  readonly roofCaster?: boolean;
}
export interface MetricReplacement {
  readonly key: string;
  readonly propIndex: number;
  readonly pieceIndex: number;
  /** Exact source emission record, never a newly authored body/roof envelope. */
  readonly source: BuildingPiece;
  readonly replacement: 'facade-shell' | 'residential-roof';
}
export interface MetricAperture {
  readonly id: string;
  readonly kind: 'window' | 'entry' | 'service';
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  readonly recess: number;
  /** Owning wall plane; 0 outside, negative inside a structural vestibule. */
  readonly wallDepth?: number;
  readonly propIndex: number;
  readonly pieceKey: string;
  readonly side: number;
  readonly floor: number;
  /** World corners at the owning wall plane and its closed pane. */
  readonly mouth: readonly Vec3[];
  readonly back: readonly Vec3[];
}
export interface MetricFace {
  readonly propIndex: number;
  readonly pieceKey: string;
  readonly side: number;
  readonly width: number;
  readonly height: number;
  readonly floorHeight: number;
  /** Mean pitch; module end remainders may have different actual cells. */
  readonly roomPitch: number;
  readonly rooms: number;
  readonly roomCells?: readonly { readonly x: number; readonly pitch: number }[];
  readonly floors: number;
  readonly family: 'commercial' | 'residential' | 'industrial' | 'untagged';
  readonly origin: Vec3;
  readonly yaw: number;
  readonly apertures: readonly MetricAperture[];
  readonly acceptedMaskRects: readonly Rect[];
}
export interface MetricArchitectureRecord {
  readonly propIndex: number; readonly pieceKey: string;
  readonly kind: 'roof-module' | 'wall-seam' | 'served-portal' | 'walk-entry' | 'street-portal';
  readonly origin: Vec3; readonly yaw: number;
  readonly rect: Rect; readonly recess: number;
}
export interface MetricFacadePlan {
  readonly selectedPropIndices: readonly number[];
  readonly replacements: readonly MetricReplacement[];
  readonly faces: readonly MetricFace[];
  readonly apertures: readonly MetricAperture[];
  readonly surfaces: readonly MetricSurface[];
  readonly protectedOpenings: readonly FacadeOpening[];
  readonly batchMetres: number;
  /** Polygon split pitch; each chunk nests in one batch cell. */
  readonly chunkMetres?: number;
  readonly architecture?: readonly MetricArchitectureRecord[];
  /** Set once an installed view has written every surface into its own
   * buffers (`withoutEmittedSurfaces`); `surfaces` is then empty and every
   * surface reader refuses. */
  readonly surfacesEmitted?: true;
}
export interface MetricFacadeSelection {
  /** Mandatory. Start with one complete served frontage, then its immediate neighbour. */
  readonly propIndices: readonly number[];
  readonly protectedOpenings: readonly FacadeOpening[];
  /** Finite merged chunks are mandatory; 32 metres when absent. Production
   * reads ENVIRONMENT_BATCHING.metricFacadeBatchMetres (RL-4). */
  readonly batchMetres?: number;
  /** RL-4: split pitch when it differs from the draw-batch pitch. The batch
   * pitch must be a whole multiple, so regrouping keeps every split polygon
   * and triangle exactly. Defaults to batchMetres. */
  readonly chunkMetres?: number;
}
export interface Rect { readonly left: number; readonly right: number; readonly bottom: number; readonly top: number }
interface FaceFrame { readonly origin: Vec3; readonly yaw: number }
interface Plane { readonly normal: Vec3; readonly limit: number }

const EPS = 1e-9;
/** Twice EPS: any coordinate gap beyond it is a distinct point under `Math.hypot`. */
const DISTINCT = 2e-9;
const BODY_PARTS = new Set(['buildingBody', 'buildingLow', 'buildingTall']);
const NORMAL_LOOKS = new Set(['commercial', 'residential', 'industrial']);
/** Metre geometry targets, not appearance/lighting or physical tuning. */
const METRIC = Object.freeze({
  commercial: { storey: 3.2, room: 3.0, paneWidth: 1.65, paneHeight: 1.60, sill: 0.85 },
  residential: { storey: 3.1, room: 2.7, paneWidth: 1.25, paneHeight: 1.40, sill: 0.88 },
  industrial: { storey: 3.7, room: 3.2, paneWidth: 2.15, paneHeight: 1.10, sill: 1.70 },
  recess: 0.18, border: 0.065, doorWidth: 1.08, doorHeight: 2.12,
  serviceWidth: 3.2, serviceHeight: 3.05,
});

type MetricFamily = 'commercial' | 'residential' | 'industrial' | 'untagged';
/** Service bay spans on an industrial ground storey, exactly as the floor loop admits them. */
function serviceBays(width: number): readonly { left: number; right: number }[] {
  const services = Math.max(1, Math.floor(width / 6.4)), pitch = width / services;
  return Array.from({ length: services }, (_, bay) => {
    const x = -width / 2 + pitch * (bay + 0.5);
    return { left: x - METRIC.serviceWidth / 2, right: x + METRIC.serviceWidth / 2 };
  });
}
/**
 * Street doors for an unserved body (2026-10-22). A building the district
 * layer gave no frontage still has a face onto a street or path, and that
 * face gets the same closed human entry a served one does: a shop's glazed
 * vestibule under a fascia, a house's front door under a canopy, a shed's
 * side door between its roller shutters. Positions are the face's own room
 * cells (or dwelling spans, or the gaps between service bays), so the door
 * stands under a window column rather than across one.
 */
function metricStreetRequest(family: MetricFamily, room: number, floorHeight: number,
  piece: BuildingPiece): EntranceRequest {
  const cells = (width: number, pitch: number): number[] => {
    const rooms = Math.max(1, Math.round(width / pitch)), step = width / rooms;
    return Array.from({ length: rooms }, (_, index) => -width / 2 + step * (index + 0.5));
  };
  if (family === 'industrial') return { halfWidth: METRIC.doorWidth / 2 + 0.12, spacing: 6, secondaryFaces: 0,
    maximumSill: floorHeight - METRIC.doorHeight - 0.6, doorsOnFace: (_face, primary) => primary ? 1 : 0,
    candidates: face => {
      const bays = serviceBays(face.width), edges = [-face.width / 2 + 0.15, ...bays.flatMap(bay => [bay.left, bay.right]), face.width / 2 - 0.15];
      const gaps: number[] = [];
      for (let index = 0; index < edges.length; index += 2) if (edges[index + 1] - edges[index] >= METRIC.doorWidth + 0.5)
        gaps.push((edges[index] + edges[index + 1]) / 2);
      return gaps; } };
  if (family === 'residential') {
    const spans = (width: number) => width >= Math.max(piece.sx, piece.sz) - EPS ? dwellingSpans(width, 0) : [];
    return { halfWidth: 1.15, spacing: 3.5, secondaryFaces: 0, maximumSill: floorHeight - 2.6,
      doorsOnFace: (face, primary) => primary ? Math.min(4, Math.max(1, spans(face.width).length)) : 0,
      candidates: face => { const own = spans(face.width);
        return own.length > 1 ? own.map(span => (span.left + span.right) / 2) : cells(face.width, room); } };
  }
  return { halfWidth: 2.0, spacing: 8, secondaryFaces: 1, maximumSill: floorHeight - 2.6,
    doorsOnFace: (face, primary) => primary ? Math.min(4, Math.max(1, Math.round(face.width / 14))) : 1,
    candidates: face => cells(face.width, room).filter(x => Math.abs(x) <= face.width / 2 - 1.85) };
}
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const scale = (a: Vec3, amount: number): Vec3 => ({ x: a.x * amount, y: a.y * amount, z: a.z * amount });
const at = (origin: Vec3, yaw: number, x: number, y: number, z: number): Vec3 => ({
  x: origin.x + Math.cos(yaw) * x + Math.sin(yaw) * z,
  y: origin.y + y, z: origin.z - Math.sin(yaw) * x + Math.cos(yaw) * z,
});
const uv = (frame: FaceFrame, x: number, y: number, depth = 0): Vec3 => at(frame.origin, frame.yaw, x, y, depth);
const intersects = (a: Rect, b: Rect): boolean => a.left < b.right - EPS && a.right > b.left + EPS
  && a.bottom < b.top - EPS && a.top > b.bottom + EPS;
const normalOf = (vertices: readonly Vec3[]): Vec3 => {
  const n = cross(sub(vertices[1], vertices[0]), sub(vertices[2], vertices[0]));
  const length = Math.hypot(n.x, n.y, n.z);
  if (!(length > EPS)) throw new Error('Metric facade emitted a degenerate polygon');
  return scale(n, 1 / length);
};
const polygonArea = (vertices: readonly Vec3[]): number => {
  if (vertices.length < 3) return 0;
  let area = 0;
  for (let index = 1; index < vertices.length - 1; index++) {
    const n = cross(sub(vertices[index], vertices[0]), sub(vertices[index + 1], vertices[0]));
    area += Math.hypot(n.x, n.y, n.z) / 2;
  }
  return area;
};

/** Exact legacy shader mask volume, including its 2 cm lateral and 5 cm bottom expansion.
 * The closed park-case mask is the same type; caller supplies the combined original list. */
export function metricOpeningPlanes(opening: FacadeOpening): readonly Plane[] {
  const p = opening.position, c = Math.cos(opening.yaw), s = Math.sin(opening.yaw);
  const lateral = { x: c, y: 0, z: -s }, depth = { x: s, y: 0, z: c };
  const halfWidth = opening.faceWidth / 2 + 0.02;
  // Explicit default mirrors STREET_LIFE.frontageHeight in the frozen source.
  // Caller must normalize omitted heights at integration (see HOOKS.md).
  if (opening.height === undefined) throw new Error('Normalize legacy opening heights before metric extraction');
  return [
    { normal: lateral, limit: dot(lateral, p) + halfWidth },
    { normal: scale(lateral, -1), limit: -dot(lateral, p) + halfWidth },
    { normal: depth, limit: dot(depth, p) + 0.8 },
    { normal: scale(depth, -1), limit: -dot(depth, p) + (opening.depth ?? 0.8) },
    { normal: { x: 0, y: 1, z: 0 }, limit: p.y + opening.height },
    { normal: { x: 0, y: -1, z: 0 }, limit: -p.y + 0.05 },
  ];
}

/** Convex polygon split. Coplanar mask boundaries stay in the inside remainder,
 * matching the accepted opening with conservative edge coverage. */
function splitByPlane(polygon: readonly Vec3[], plane: Plane): { inside: Vec3[]; outside: Vec3[] } {
  const inside: Vec3[] = [], outside: Vec3[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const da = dot(plane.normal, a) - plane.limit, db = dot(plane.normal, b) - plane.limit;
    const aInside = da <= EPS, bInside = db <= EPS;
    (aInside ? inside : outside).push(a);
    if (aInside !== bInside) {
      const intersection = add(a, scale(sub(b, a), da / (da - db)));
      inside.push(intersection); outside.push(intersection);
    }
  }
  cleanSplit(inside); cleanSplit(outside);
  return { inside, outside };
}

/** Each half belongs to this split. Compact it in place, always comparing
 * against the preceding unfiltered point (including the wraparound). */
function cleanSplit(points: Vec3[]): void {
  let kept = 0, previous = points[points.length - 1];
  for (let i = 0; i < points.length; ++i) {
    const point = points[i];
    const dx = point.x - previous.x, dy = point.y - previous.y, dz = point.z - previous.z;
    previous = point;
    if (Math.abs(dx) > DISTINCT || Math.abs(dy) > DISTINCT || Math.abs(dz) > DISTINCT
      || Math.hypot(dx, dy, dz) > EPS) points[kept++] = point;
  }
  points.length = kept;
}

/** Subtraction is on the CPU once per rebuilt world, never per fragment.
 * Six sequential half-spaces produce disjoint retained convex polygons. */
export function metricSubtractOpening(polygon: readonly Vec3[], opening: FacadeOpening): readonly (readonly Vec3[])[] {
  return subtractOpeningPlanes(polygon, metricOpeningPlanes(opening));
}

/** `metricSubtractOpening` against an opening's already computed planes. */
function subtractOpeningPlanes(polygon: readonly Vec3[], planes: readonly Plane[]): readonly (readonly Vec3[])[] {
  let remainder = [...polygon];
  const retained: Vec3[][] = [];
  for (const plane of planes) {
    if (remainder.length < 3) break;
    const split = splitByPlane(remainder, plane);
    if (polygonArea(split.outside) > EPS) retained.push(split.outside);
    remainder = split.inside;
  }
  return retained;
}

/** Actual polygons stop at world chunk boundaries, including long spandrels/caps.
 * A centroid-only batch of an 80 m wall would retain an 80 m frustum bound. */
function splitIntoChunks(polygon: readonly Vec3[], pitch: number): readonly (readonly Vec3[])[] {
  let pieces: readonly (readonly Vec3[])[] = [polygon];
  for (const axis of ['x', 'z'] as const) {
    const low = Math.min(...polygon.map(point => point[axis])), high = Math.max(...polygon.map(point => point[axis]));
    if (high - low <= EPS) continue;
    for (let cell = Math.floor(low / pitch) + 1; cell * pitch < high - EPS; cell++) {
      const plane: Plane = { normal: axis === 'x' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }, limit: cell * pitch };
      pieces = pieces.flatMap(piece => {
        const divided = splitByPlane(piece, plane);
        return [divided.inside, divided.outside].filter(part => polygonArea(part) > EPS);
      });
    }
  }
  return pieces;
}

/** Intersection of a vertical wall plane with the exact three-dimensional mask.
 * The mask yaw need not be parallel to the source body. */
function maskRect(frame: FaceFrame, width: number, height: number, opening: FacadeOpening, depth: number): Rect | undefined {
  let low = -width / 2, high = width / 2;
  const origin = uv(frame, 0, 0, depth), tangent = { x: Math.cos(frame.yaw), y: 0, z: -Math.sin(frame.yaw) };
  for (const plane of metricOpeningPlanes(opening).slice(0, 4)) {
    const coefficient = dot(plane.normal, tangent), room = plane.limit - dot(plane.normal, origin);
    if (Math.abs(coefficient) <= EPS) { if (room < -EPS) return undefined; }
    else if (coefficient > 0) high = Math.min(high, room / coefficient);
    else low = Math.max(low, room / coefficient);
  }
  const bottom = Math.max(0, opening.position.y - frame.origin.y - 0.05);
  const top = Math.min(height, opening.position.y - frame.origin.y + opening.height!);
  return high > low + EPS && top > bottom + EPS ? { left: low, right: high, bottom, top } : undefined;
}

/** Partition only along opening boundaries. Vertical room divisions are real piers;
 * no second painted window grid survives behind these wall rectangles. */
export function metricWallRects(width: number, height: number, cuts: readonly Rect[]): readonly Rect[] {
  const ys = [...new Set([0, height, ...cuts.flatMap(cut => [cut.bottom, cut.top])])].sort((a, b) => a - b);
  const walls: Rect[] = [];
  for (let row = 1; row < ys.length; row++) {
    const bottom = Math.max(0, ys[row - 1]), top = Math.min(height, ys[row]);
    if (top <= bottom + EPS) continue;
    const active = cuts.filter(cut => cut.bottom < top - EPS && cut.top > bottom + EPS)
      .map(cut => ({ left: Math.max(-width / 2, cut.left), right: Math.min(width / 2, cut.right) }))
      .filter(cut => cut.right > cut.left + EPS).sort((a, b) => a.left - b.left);
    let cursor = -width / 2;
    for (const cut of active) {
      if (cut.left > cursor + EPS) walls.push({ left: cursor, right: cut.left, bottom, top });
      cursor = Math.max(cursor, cut.right);
    }
    if (cursor < width / 2 - EPS) walls.push({ left: cursor, right: width / 2, bottom, top });
  }
  return walls;
}

/** Guard source extraction by complete emission identity, not a kind-wide regex. */
export function metricPieceIdentity(piece: BuildingPiece): string {
  return JSON.stringify([piece.part, piece.x, piece.y, piece.z, piece.sx, piece.sy, piece.sz,
    piece.yaw, piece.tone, piece.jitter]);
}

export function buildMetricFacadePlan(plan: LevelPlan, selection: MetricFacadeSelection): MetricFacadePlan {
  return runSteps(buildMetricFacadePlanSteps(plan, selection));
}
/** `buildMetricFacadePlan` as slices, one per selected building (`shared/preparationSteps.ts`). */
export function* buildMetricFacadePlanSteps(plan: LevelPlan, selection: MetricFacadeSelection): Steps<MetricFacadePlan> {
  const pitch = selection.batchMetres ?? 32, chunk = selection.chunkMetres ?? pitch;
  if (!Number.isFinite(pitch) || pitch <= 0) throw new RangeError('Metric facade requires a finite positive batch pitch');
  if (!Number.isFinite(chunk) || chunk <= 0 || !Number.isInteger(pitch / chunk))
    throw new RangeError('Metric facade chunks must nest in whole batch cells');
  if (!selection.propIndices.length || new Set(selection.propIndices).size !== selection.propIndices.length)
    throw new Error('Metric facade needs a nonempty explicit unique exemplar selection');
  const openings = selection.protectedOpenings;
  for (const opening of openings) {
    if (![opening.position.x, opening.position.y, opening.position.z, opening.yaw, opening.faceWidth,
      opening.height, opening.depth ?? 0.8].every(value => typeof value === 'number' && Number.isFinite(value))
      || opening.faceWidth <= 0 || opening.height! <= 0) throw new Error('Invalid normalized accepted opening');
  }
  const replacements: MetricReplacement[] = [], faces: MetricFace[] = [], apertures: MetricAperture[] = [];
  const surfaces: MetricSurface[] = [], architecture: MetricArchitectureRecord[] = [];
  const roofKeys = new Set<string>();
  // Each opening's six half-spaces depend only on the opening; derive them
  // once rather than once per emitted polygon.
  const openingPlanes = openings.map(opening => metricOpeningPlanes(opening));
  const emit = (propIndex: number, pieceKey: string, kind: MetricSurfaceKind, finish: MetricFinish,
    vertices: readonly Vec3[], colour?: MetricColour): void => {
    const normal = normalOf(vertices);
    // Preserve the accepted masonry landing inside the original protecting
    // body, but give a flush architectural floor 2 cm of construction height.
    // Removing it exposed lawn; a duplicate plane flickered. This is the
    // existing inaccessible room floor, never a new ground patch or doormat.
    if ((kind === 'structural-return' || kind === 'reveal') && normal.y > 1 - EPS
      && groundOwnsFlushFloor(plan, vertices)) {
      const raised = vertices.map(v => ({ ...v, y: v.y + 0.02 }));
      // Close the outer landing's 2 cm edge. A raised sheet with no riser
      // exposed a grass-coloured slit beneath it. Inner reveals meet this
      // same floor height and need no second edge face.
      if (kind === 'structural-return') emit(propIndex, pieceKey, kind, finish,
        [vertices[0], vertices[1], raised[1], raised[0]]);
      vertices = raised;
    }
    const roofCaster = roofKeys.has(pieceKey);
    let polygons: readonly (readonly Vec3[])[] = [vertices];
    for (const planes of openingPlanes) polygons = polygons.flatMap(poly => subtractOpeningPlanes(poly, planes));
    for (const poly of polygons.flatMap(polygon => splitIntoChunks(polygon, chunk))) {
      if (poly.length < 3) continue;
      const centroid = scale(poly.reduce(add, { x: 0, y: 0, z: 0 }), 1 / poly.length);
      surfaces.push({ propIndex, pieceKey, kind, finish, vertices: poly, normal, roofCaster,
        batchKey: `${finish}/${Math.floor(centroid.x / pitch)},${Math.floor(centroid.z / pitch)}${roofCaster ? '/roof-caster' : ''}`,
        ...(colour !== undefined && colour !== finish ? { colour } : {}) });
    }
  };
  const rect = (propIndex: number, key: string, kind: MetricSurfaceKind, finish: MetricFinish,
    frame: FaceFrame, r: Rect, depth = 0, colour?: MetricColour): void => {
    if (r.right <= r.left + EPS || r.top <= r.bottom + EPS) return;
    emit(propIndex, key, kind, finish, [uv(frame, r.left, r.bottom, depth), uv(frame, r.right, r.bottom, depth),
      uv(frame, r.right, r.top, depth), uv(frame, r.left, r.top, depth)], colour);
  };

  for (const propIndex of selection.propIndices) {
    yield PREPARATION_SLICE;
    if (!Number.isInteger(propIndex) || propIndex < 0) throw new Error('Invalid source prop index');
    const building = plan.props?.[propIndex], body = building && exactBuildingBody(plan, building);
    if (!building || !body || (building.look !== undefined && !NORMAL_LOOKS.has(building.look)))
      throw new Error(`Metric facade selection ${propIndex} is not an exact original ordinary building body`);
    const family = building.look ?? 'untagged';
    const dimensions = family === 'industrial' ? METRIC.industrial
      : family === 'residential' ? METRIC.residential : METRIC.commercial;
    const pieces = exteriorComposition(building);
    const frontage = plan.districtAdjacency?.frontages.find(front => front.propIndex === propIndex
      && !front.retainedOpening && front.role !== 'civic-margin');
    for (const [pieceIndex, piece] of pieces.entries()) {
      const key = `${propIndex}/${pieceIndex}`;
      const isBody = BODY_PARTS.has(piece.part), isRoof = family === 'residential' && piece.part === 'roofGable';
      if (!isBody && !isRoof) continue;
      const origin = at(building.position, building.rotationY, piece.x, piece.y, piece.z), yaw = building.rotationY + piece.yaw;
      replacements.push({ key, propIndex, pieceIndex, source: { ...piece },
        replacement: isBody ? 'facade-shell' : 'residential-roof' });
      if (isRoof) {
        roofKeys.add(key);
        // Actual longitudinal dwelling sections. Source prism remains the
        // outer bound: every new rise <= source sy, same outer eaves/ends.
        // Domestic height applies to EVERY module, including the served
        // entry and a single-section roof. Source peak is an upper bound,
        // deliberately no longer an equality requirement for one section.
        const bodyLength = Math.max(building.size!.x, building.size!.z);
        const entryDelta = frontage ? sub(frontage.position, origin) : { x: 0, y: 0, z: 0 };
        const anchor = entryDelta.x * Math.sin(yaw) + entryDelta.z * Math.cos(yaw);
        const spans = dwellingSpans(bodyLength, anchor);
        const rises = spans.map((_, index) =>
          Math.min(piece.sy * (index % 2 ? 0.84 : 0.72), 2.55 + (index % 2) * 0.35));
        const local = (x: number, y: number, z: number): Vec3 => at(origin, yaw, x, y, z);
        for (const [index, span] of spans.entries()) {
          const z0 = index === 0 ? -piece.sz / 2 : span.left;
          const z1 = index === spans.length - 1 ? piece.sz / 2 : span.right, rise = rises[index];
          architecture.push({ propIndex, pieceKey: key, kind: 'roof-module', origin, yaw,
            rect: { left: z0, right: z1, bottom: 0, top: rise }, recess: 0 });
          emit(propIndex, key, 'roof', 'roofEdge', [local(-piece.sx / 2, 0, z1), local(0, rise, z1),
            local(0, rise, z0), local(-piece.sx / 2, 0, z0)]);
          emit(propIndex, key, 'roof', 'roofEdge', [local(piece.sx / 2, 0, z0), local(0, rise, z0),
            local(0, rise, z1), local(piece.sx / 2, 0, z1)]);
          // Partition the underside at the same eave points. A single long
          // bottom edge would leave T junctions in the closed roof hull.
          emit(propIndex, key, 'cap', 'roofEdge', [local(-piece.sx / 2, 0, z0),
            local(piece.sx / 2, 0, z0), local(piece.sx / 2, 0, z1), local(-piece.sx / 2, 0, z1)]);
          if (index < spans.length - 1 && Math.abs(rise - rises[index + 1]) > EPS) {
            // Only the EXPOSED difference between adjacent triangular caps.
            // No duplicate coplanar internal cap or stripe lies under a roof.
            const low = Math.min(rise, rises[index + 1]), high = Math.max(rise, rises[index + 1]);
            const wedges = [[local(-piece.sx / 2, 0, z1), local(0, low, z1), local(0, high, z1)],
              [local(0, low, z1), local(piece.sx / 2, 0, z1), local(0, high, z1)]];
            for (const wedge of wedges) emit(propIndex, key, 'cap', 'roofEdge', rise > rises[index + 1] ? wedge : wedge.reverse());
          }
        }
        emit(propIndex, key, 'cap', 'roofEdge', [local(-piece.sx / 2, 0, piece.sz / 2),
          local(piece.sx / 2, 0, piece.sz / 2), local(0, rises[rises.length - 1], piece.sz / 2)]);
        emit(propIndex, key, 'cap', 'roofEdge', [local(piece.sx / 2, 0, -piece.sz / 2),
          local(-piece.sx / 2, 0, -piece.sz / 2), local(0, rises[0], -piece.sz / 2)]);
        continue;
      }
      const floors = Math.max(1, Math.round(piece.sy / dimensions.storey)), floorHeight = piece.sy / floors;
      // A body the district layer gave no approach at all (no served, retained
      // or civic frontage) still faces a street: its ground storey gets street
      // doors on the faces that look onto one. A served body keeps exactly the
      // one entrance its frontage owns.
      const unserved = pieceIndex === 0 && piece.y === 0 && METRIC.doorHeight <= floorHeight - 0.25
        && !(plan.districtAdjacency?.frontages.some(front => front.propIndex === propIndex) ?? false);
      const street: readonly StreetEntrance[] = unserved
        ? streetEntrances(plan, building, piece, metricStreetRequest(family as MetricFamily, dimensions.room, floorHeight, piece)) : [];
      for (let side = 0; side < 4; side++) {
        const faceYaw = yaw + side * Math.PI / 2, width = side % 2 ? piece.sz : piece.sx;
        const depth = side % 2 ? piece.sx : piece.sz;
        const frame: FaceFrame = { origin: at(origin, faceYaw, 0, 0, depth / 2), yaw: faceYaw };
        const rooms = Math.max(1, Math.round(width / dimensions.room)), roomPitch = width / rooms;
        const maskRects = openings.map(opening => maskRect(frame, width, piece.sy, opening, 0)).filter((r): r is Rect => !!r);
        const portalFamily = family === 'commercial' || family === 'untagged' || family === 'residential';
        const portalDepth = portalFamily ? Math.min(family === 'residential' ? 0.35 : 0.68, depth / 6) : 0;
        const maskDepthRects = openings.flatMap(opening => [0, -METRIC.recess].map(d => maskRect(frame, width, piece.sy, opening, d)))
          .filter((r): r is Rect => !!r);
        const zoneMaskRects = [...maskDepthRects, ...openings.flatMap(opening => [-portalDepth, -portalDepth - METRIC.recess]
          .map(d => maskRect(frame, width, piece.sy, opening, d))).filter((r): r is Rect => !!r)];
        const faceApertures: MetricAperture[] = [];
        /** Street doors' leaves draw in the frame batch, in the entry colour. */
        const streetApertures = new Set<string>();
        const zones: { rect: Rect; recess: number; kind: 'wall-seam' | 'served-portal' | 'walk-entry' | 'street-portal' }[] = [];
        const addZone = (kind: typeof zones[number]['kind'], r: Rect, recess: number): boolean => {
          if (r.left < -width / 2 + 0.15 || r.right > width / 2 - 0.15 || r.bottom < 0 || r.top > piece.sy - 0.10
            || zoneMaskRects.some(mask => intersects(r, mask)) || zones.some(zone => intersects(r, zone.rect))) return false;
          zones.push({ rect: r, recess, kind });
          architecture.push({ propIndex, pieceKey: key, kind, origin: frame.origin, yaw: frame.yaw, rect: r, recess });
          return true;
        };
        const entryDelta = frontage ? sub(frontage.position, frame.origin) : { x: 0, y: 0, z: 0 };
        const servedX = entryDelta.x * Math.cos(faceYaw) - entryDelta.z * Math.sin(faceYaw);
        const longFace = width >= Math.max(piece.sx, piece.sz) - EPS;
        const dwelling = family === 'residential' && longFace ? dwellingSpans(width, servedX) : [];
        for (const span of dwelling.slice(0, -1)) if (piece.sy > 2.5)
          addZone('wall-seam', { left: span.right - 0.16, right: span.right + 0.16, bottom: 0.10, top: piece.sy - 0.15 }, Math.min(0.28, depth / 8));
        // Recessed bay panels leave the original outer masonry piers intact.
        // Pair/triple grouping and horizontal reveals are metre-scale volumes,
        // so their cadence survives a chase camera instead of becoming thin ink.
        if ((family === 'commercial' || family === 'untagged') && floors > 1) {
          const style = Math.abs(Math.round(building.position.x * 7 + building.position.z * 11)) % 3;
          if (style !== 1) {
            const groupSize = style === 0 ? 2 : 3;
            for (let start = 0; start < rooms; start += groupSize) {
              const end = Math.min(rooms, start + groupSize);
              addZone('wall-seam', { left: -width / 2 + start * roomPitch + 0.30,
                right: -width / 2 + end * roomPitch - 0.30,
                bottom: floorHeight + 0.38, top: piece.sy - 0.32 }, Math.min(0.30, depth / 8));
            }
          } else {
            for (let floor = 1; floor < floors; floor++) addZone('wall-seam', {
              left: -width / 2 + 0.26, right: width / 2 - 0.26,
              bottom: floor * floorHeight + 0.48,
              top: Math.min(piece.sy - 0.25, (floor + 1) * floorHeight - 0.32),
            }, Math.min(0.24, depth / 8));
          }
        }
        const admit = (kind: MetricAperture['kind'], r: Rect, floor: number): void => {
          if (r.left < -width / 2 + 0.15 || r.right > width / 2 - 0.15 || r.bottom < 0 || r.top > piece.sy - 0.15
            || maskDepthRects.some(mask => intersects(r, mask)) || faceApertures.some(old => intersects(r, old))) return;
          const zone = zones.find(zone => r.left > zone.rect.left + EPS && r.right < zone.rect.right - EPS
            && r.bottom >= zone.rect.bottom && r.top < zone.rect.top - EPS);
          if (zones.some(other => intersects(r, other.rect) && other !== zone)) return;
          const commercialBay = (family === 'commercial' || family === 'untagged') && (!zone || zone.kind === 'wall-seam');
          const recess = Math.min(commercialBay ? 0.28 : METRIC.recess, depth / 4), wallDepth = zone ? -zone.recess : 0;
          if (zone && openings.flatMap(opening => [wallDepth, wallDepth - recess].map(d => maskRect(frame, width, piece.sy, opening, d)))
            .some(mask => !!mask && intersects(r, mask))) return;
          const mouth = [uv(frame, r.left, r.bottom, wallDepth), uv(frame, r.right, r.bottom, wallDepth),
            uv(frame, r.right, r.top, wallDepth), uv(frame, r.left, r.top, wallDepth)];
          const back = [uv(frame, r.left, r.bottom, wallDepth - recess), uv(frame, r.right, r.bottom, wallDepth - recess),
            uv(frame, r.right, r.top, wallDepth - recess), uv(frame, r.left, r.top, wallDepth - recess)];
          faceApertures.push({ id: `${key}/${side}/${floor}/${faceApertures.length}`, kind, ...r, recess, wallDepth,
            propIndex, pieceKey: key, side, floor, mouth, back });
        };
        const commercialFamily = family === 'commercial' || family === 'untagged';
        /** One closed human entry: the door, and for a portal family its vestibule,
         * transom and (shops) sidelights. Returns the vestibule when it was built. */
        const doorway = (x: number, y: number, kind: 'served-portal' | 'street-portal'): Rect | null => {
          const doorTop = y + METRIC.doorHeight;
          const portalWidth = commercialFamily ? 3.3 : 1.7, portalTop = Math.min(y + (commercialFamily ? 2.95 : 2.7), floorHeight - 0.15);
          const portal = { left: x - portalWidth / 2, right: x + portalWidth / 2, bottom: y, top: portalTop };
          const hasPortal = portalFamily && portalTop >= doorTop + 0.25 && addZone(kind, portal, portalDepth);
          admit('entry', { left: x - METRIC.doorWidth / 2, right: x + METRIC.doorWidth / 2, bottom: y, top: doorTop }, 0);
          if (hasPortal) {
            admit('window', { left: portal.left + 0.16, right: portal.right - 0.16, bottom: doorTop + 0.10, top: portalTop - 0.10 }, 0);
            if (commercialFamily) for (const sign of [-1, 1]) {
              const a = x + sign * (METRIC.doorWidth / 2 + 0.14), b = x + sign * (portalWidth / 2 - 0.16);
              admit('window', { left: Math.min(a, b), right: Math.max(a, b), bottom: y + 0.20, top: doorTop - 0.10 }, 0);
            }
          }
          return hasPortal ? portal : null;
        };
        /** A closed box standing proud of the wall plane by `out`; its back face is the wall.
         * A step buried in the ground has no underside to draw. */
        const slab = (kind: 'sign' | 'canopy' | 'step', colour: MetricColour, r: Rect, out: number): void => {
          if (r.right <= r.left + EPS || r.top <= r.bottom + EPS || !(out > EPS)) return;
          const p = (x: number, y: number, z: number): Vec3 => uv(frame, x, y, z);
          const { left: l, right: q, bottom: b, top: t } = r;
          emit(propIndex, key, kind, 'frame', [p(l, b, out), p(q, b, out), p(q, t, out), p(l, t, out)], colour);
          emit(propIndex, key, kind, 'frame', [p(l, t, out), p(q, t, out), p(q, t, 0), p(l, t, 0)], colour);
          if (kind !== 'step') emit(propIndex, key, kind, 'frame', [p(l, b, 0), p(q, b, 0), p(q, b, out), p(l, b, out)], colour);
          emit(propIndex, key, kind, 'frame', [p(l, b, 0), p(l, b, out), p(l, t, out), p(l, t, 0)], colour);
          emit(propIndex, key, kind, 'frame', [p(q, b, out), p(q, b, 0), p(q, t, 0), p(q, t, out)], colour);
        };
        // Entrances remain tied to native served ground. A wide vestibule
        // surrounds the same human-scale closed door; its geometry supplies
        // jamb/lintel depth, sidelights and a transom visible above the rider.
        if (pieceIndex === 0 && frontage && Math.cos(frontage.yaw - faceYaw) > 1 - 1e-7) {
          if (METRIC.doorHeight <= floorHeight - 0.25) {
            doorway(servedX, Math.max(0, entryDelta.y), 'served-portal');
            if (family === 'residential') for (const span of dwelling) {
              const x = (span.left + span.right) / 2;
              if (Math.abs(x - servedX) < 2.5) continue;
              const bottom = existingEntryWalkBottom(plan, frame.origin, faceYaw, x, servedX, METRIC.doorWidth / 2);
              if (bottom === null || bottom + 2.5 > floorHeight - 0.15) continue;
              const secondary = { left: x - 0.85, right: x + 0.85, bottom, top: bottom + 2.5 };
              if (addZone('walk-entry', secondary, Math.min(0.25, depth / 8)))
                admit('entry', { left: x - METRIC.doorWidth / 2, right: x + METRIC.doorWidth / 2, bottom, top: bottom + METRIC.doorHeight }, 0);
            }
          }
        }
        // Street doors on an unserved body's street faces: the same closed entry,
        // with a fascia board over a shop, a canopy over a house door and a hood
        // over a shed's side door. Each stands proud of the wall plane only.
        // Doors fix (2026-10-22): the board is cream inside a keyline in the
        // roof's tone and carries a painted name in the door's colour, never a
        // dark slab, and a shop under an authored awning needs no board; a door
        // whose doorstep is turf stands on a concrete step as wide as its portal.
        for (const door of street.find(entrance => entrance.face.side === side)?.doors ?? []) {
          const before = faceApertures.length, portal = doorway(door.x, door.y, 'street-portal');
          for (const aperture of faceApertures.slice(before)) streetApertures.add(aperture.id);
          if (!faceApertures.slice(before).some(aperture => aperture.kind === 'entry')) continue;
          if (!door.paved) {
            const half = portal ? (portal.right - portal.left) / 2 : METRIC.doorWidth / 2 + METRIC.border + 0.07;
            slab('step', 'frame', { left: Math.max(-width / 2, door.x - half - DOOR_STEP.overhang),
              right: Math.min(width / 2, door.x + half + DOOR_STEP.overhang),
              bottom: Math.min(door.y, door.stepLow) - DOOR_STEP.footing,
              top: Math.max(door.y, door.stepHigh) + DOOR_STEP.rise }, DOOR_STEP.depth);
          }
          if (commercialFamily && portal && !awningOver(plan, frame, door.x, 2.6)) {
            const board: Rect = { left: Math.max(-width / 2 + 0.24, portal.left - 1.0),
              right: Math.min(width / 2 - 0.24, portal.right + 1.0), bottom: portal.top + 0.14,
              top: Math.min(portal.top + 0.52, floorHeight + 0.33, piece.sy - 0.25) };
            if (board.top - board.bottom >= 0.2) {
              slab('sign', 'roofEdge', { left: board.left - 0.04, right: board.right + 0.04,
                bottom: board.bottom - 0.04, top: board.top + 0.04 }, 0.08);
              slab('sign', 'signBoard', board, 0.10);
              const spot = uv(frame, door.x, 0), middle = (board.left + board.right) / 2;
              const y = (board.bottom + board.top) / 2, half = (board.top - board.bottom) * 0.2;
              // The name is paint: one sealed quad per word, just proud of the board.
              for (const word of signLettering(board.right - board.left, spot.x, spot.z)) {
                const l = middle + word.x - word.width / 2, q = middle + word.x + word.width / 2;
                emit(propIndex, key, 'sign', 'frame', [uv(frame, l, y - half, 0.112), uv(frame, q, y - half, 0.112),
                  uv(frame, q, y + half, 0.112), uv(frame, l, y + half, 0.112)], 'entry');
              }
            }
          } else if (family === 'residential' && portal) slab('canopy', 'roofEdge', { left: Math.max(-width / 2 + 0.1, portal.left - 0.2),
            right: Math.min(width / 2 - 0.1, portal.right + 0.2), bottom: portal.top + 0.06, top: portal.top + 0.18 }, 0.78);
          else if (family === 'industrial' && door.y + METRIC.doorHeight + 0.38 <= floorHeight) slab('canopy', 'roofEdge', {
            left: door.x - 0.64, right: door.x + 0.64, bottom: door.y + METRIC.doorHeight + 0.16,
            top: door.y + METRIC.doorHeight + 0.28 }, 0.5);
        }
        const roomCells = dwelling.length ? dwelling.flatMap(span => {
          const count = Math.max(1, Math.round((span.right - span.left) / dimensions.room)), cellPitch = (span.right - span.left) / count;
          return Array.from({ length: count }, (_, index) => ({ x: span.left + cellPitch * (index + 0.5), pitch: cellPitch }));
        }) : Array.from({ length: rooms }, (_, room) => ({ x: -width / 2 + roomPitch * (room + 0.5), pitch: roomPitch }));
        for (let floor = 0; floor < floors; floor++) {
          if (family === 'industrial' && floor === 0) {
            const services = Math.max(1, Math.floor(width / 6.4)), servicePitch = width / services;
            for (let bay = 0; bay < services; bay++) {
              const x = -width / 2 + servicePitch * (bay + 0.5), serviceHeight = Math.min(METRIC.serviceHeight, floorHeight - 0.35);
              if (serviceHeight >= 2.5) admit('service', { left: x - METRIC.serviceWidth / 2,
                right: x + METRIC.serviceWidth / 2, bottom: 0.10, top: 0.10 + serviceHeight }, floor);
            }
          } else for (const cell of roomCells) {
            const x = cell.x;
            const shop = floor === 0 && (family === 'commercial' || family === 'untagged');
            const paneWidth = Math.min(shop ? cell.pitch - 0.45 : dimensions.paneWidth, cell.pitch - 0.5);
            const sill = shop ? 0.48 : dimensions.sill;
            const paneHeight = Math.min(shop ? 2.15 : dimensions.paneHeight, floorHeight - sill - 0.30);
            if (paneWidth >= 0.75 && paneHeight >= 0.8) admit('window', { left: x - paneWidth / 2,
              right: x + paneWidth / 2, bottom: floor * floorHeight + sill,
              top: floor * floorHeight + sill + paneHeight }, floor);
          }
        }
        const cuts = [...maskRects, ...faceApertures, ...zones.map(zone => zone.rect)];
        for (const wall of metricWallRects(width, piece.sy, cuts)) rect(propIndex, key, 'wall', 'masonry', frame, wall);
        for (const zone of zones) {
          const r = zone.rect, middle = (r.left + r.right) / 2, w = r.right - r.left, h = r.top - r.bottom;
          const ownCuts = faceApertures.filter(aperture => intersects(aperture, r)).map(aperture => ({
            left: aperture.left - middle, right: aperture.right - middle, bottom: aperture.bottom - r.bottom, top: aperture.top - r.bottom }));
          for (const wall of metricWallRects(w, h, ownCuts)) rect(propIndex, key, 'wall', 'masonry', frame,
            { left: wall.left + middle, right: wall.right + middle, bottom: wall.bottom + r.bottom, top: wall.top + r.bottom }, -zone.recess);
          const a = uv(frame, r.left, r.bottom), b = uv(frame, r.right, r.bottom), c = uv(frame, r.right, r.top), d = uv(frame, r.left, r.top);
          const aa = uv(frame, r.left, r.bottom, -zone.recess), bb = uv(frame, r.right, r.bottom, -zone.recess),
            cc = uv(frame, r.right, r.top, -zone.recess), dd = uv(frame, r.left, r.top, -zone.recess);
          emit(propIndex, key, 'structural-return', 'masonry', [a, aa, dd, d]);
          emit(propIndex, key, 'structural-return', 'masonry', [b, c, cc, bb]);
          emit(propIndex, key, 'structural-return', 'masonry', [a, b, bb, aa]);
          emit(propIndex, key, 'structural-return', 'masonry', [d, dd, cc, c]);
        }
        for (const aperture of faceApertures) {
          const r = aperture, [a, b, c, d] = aperture.mouth, [aa, bb, cc, dd] = aperture.back;
          // Cavity returns meet the outer wall exactly and seal against opaque panes.
          emit(propIndex, key, 'reveal', 'masonry', [a, aa, dd, d]);
          emit(propIndex, key, 'reveal', 'masonry', [b, c, cc, bb]);
          emit(propIndex, key, 'reveal', 'masonry', [a, b, bb, aa]);
          emit(propIndex, key, 'reveal', 'masonry', [d, dd, cc, c]);
          const border = (family === 'commercial' || family === 'untagged') && r.kind === 'window' ? 0.105 : METRIC.border, inner: Rect = { left: r.left + border, right: r.right - border,
            bottom: r.bottom + border, top: r.top - border };
          for (const ring of metricWallRects(r.right - r.left, r.top - r.bottom,
            [{ left: -((r.right - r.left) / 2) + border, right: (r.right - r.left) / 2 - border,
              bottom: border, top: r.top - r.bottom - border }])) {
            rect(propIndex, key, 'pane-frame', 'frame', frame, { left: ring.left + (r.left + r.right) / 2,
              right: ring.right + (r.left + r.right) / 2, bottom: ring.bottom + r.bottom, top: ring.top + r.bottom }, (r.wallDepth ?? 0) - r.recess);
          }
          if (r.kind === 'service') {
            const slats = Math.ceil((inner.top - inner.bottom) / 0.30), step = (inner.top - inner.bottom) / slats;
            for (let slat = 0; slat < slats; slat++) {
              const bottom = inner.bottom + slat * step, top = bottom + step;
              rect(propIndex, key, 'closed-service', 'entry', frame, { ...inner, bottom, top: top - 0.025 }, (r.wallDepth ?? 0) - r.recess);
              rect(propIndex, key, 'service-slat', 'frame', frame, { ...inner, bottom: top - 0.025, top }, (r.wallDepth ?? 0) - r.recess);
            }
          } else if (r.kind === 'entry') rect(propIndex, key, 'closed-entry', streetApertures.has(r.id) ? 'frame' : 'entry', frame, inner,
            (r.wallDepth ?? 0) - r.recess, 'entry');
          else {
            const middle = (inner.left + inner.right) / 2, mullion = inner.right - inner.left > 1.45 ? 0.045 : 0;
            if (mullion) {
              rect(propIndex, key, 'closed-pane', 'glazing', frame, { ...inner, right: middle - mullion / 2 }, (r.wallDepth ?? 0) - r.recess);
              rect(propIndex, key, 'pane-frame', 'frame', frame, { ...inner, left: middle - mullion / 2, right: middle + mullion / 2 }, (r.wallDepth ?? 0) - r.recess);
              rect(propIndex, key, 'closed-pane', 'glazing', frame, { ...inner, left: middle + mullion / 2 }, (r.wallDepth ?? 0) - r.recess);
            } else rect(propIndex, key, 'closed-pane', 'glazing', frame, inner, (r.wallDepth ?? 0) - r.recess);
          }
        }
        faces.push({ propIndex, pieceKey: key, side, width, height: piece.sy, floorHeight,
          roomPitch: width / roomCells.length, rooms: roomCells.length, roomCells,
          floors, family: family as MetricFace['family'], origin: frame.origin, yaw: faceYaw,
          apertures: faceApertures, acceptedMaskRects: maskRects });
        apertures.push(...faceApertures);
      }
      // Source bottom and top close the exact body envelope. Mask subtraction applies
      // here too for unusually short accepted hosts; interiors own their masked region.
      emit(propIndex, key, 'cap', 'masonry', [at(origin, yaw, -piece.sx / 2, 0, -piece.sz / 2),
        at(origin, yaw, piece.sx / 2, 0, -piece.sz / 2), at(origin, yaw, piece.sx / 2, 0, piece.sz / 2), at(origin, yaw, -piece.sx / 2, 0, piece.sz / 2)]);
      emit(propIndex, key, 'cap', 'masonry', [at(origin, yaw, -piece.sx / 2, piece.sy, piece.sz / 2),
        at(origin, yaw, piece.sx / 2, piece.sy, piece.sz / 2), at(origin, yaw, piece.sx / 2, piece.sy, -piece.sz / 2), at(origin, yaw, -piece.sx / 2, piece.sy, -piece.sz / 2)]);
    }
  }
  return { selectedPropIndices: [...selection.propIndices], replacements, faces, apertures, surfaces,
    protectedOpenings: openings, batchMetres: pitch, ...(chunk !== pitch ? { chunkMetres: chunk } : {}), architecture };
}

/** The surface records are the largest resident holder of a city world (2026-10-17
 * audit §5: ~28 MB in Chromium) and nothing reads them once the installed view has
 * written them into its own vertex buffers. The slim twin keeps every other field by
 * reference; memoised so the prepared owner and the view hold the same object and the
 * full plan becomes collectable. */
const EMITTED_SURFACES: readonly MetricSurface[] = Object.freeze([]);
const EMITTED_PLANS = new WeakMap<MetricFacadePlan, MetricFacadePlan>();
export function withoutEmittedSurfaces(plan: MetricFacadePlan): MetricFacadePlan {
  if (plan.surfacesEmitted) return plan;
  let emitted = EMITTED_PLANS.get(plan);
  if (emitted === undefined) {
    emitted = Object.freeze({ ...plan, surfaces: EMITTED_SURFACES, surfacesEmitted: true as const });
    EMITTED_PLANS.set(plan, emitted);
  }
  return emitted;
}
function refuseEmittedSurfaces(plan: MetricFacadePlan): void {
  if (plan.surfacesEmitted) throw new Error('Metric facade surfaces were released after emission');
}

/** Reserve 0xffff for primitive restart in WebGL2. */
export function facadeIndexType(vertices: number): Uint16ArrayConstructor | Uint32ArrayConstructor {
  return vertices <= 65535 ? Uint16Array : Uint32Array;
}

/** Same final records are consumed by the mesh builder. No independent cost catalogue. */
export function metricFacadeCost(plan: MetricFacadePlan): {
  drawCalls: number; colourTriangles: number; geometryBytes: number; instanceBytes: 0;
  geometryOwners: number; materialOwners: 0; textureBytes: 0;
} {
  refuseEmittedSurfaces(plan);
  const batches = new Map<string, { vertices: number; triangles: number }>();
  for (const surface of plan.surfaces) {
    let batch = batches.get(surface.batchKey);
    if (!batch) {
      batch = { vertices: 0, triangles: 0 };
      batches.set(surface.batchKey, batch);
    }
    batch.vertices += surface.vertices.length;
    batch.triangles += surface.vertices.length - 2;
  }
  let triangles = 0, geometryBytes = 0;
  for (const batch of batches.values()) {
    triangles += batch.triangles;
    geometryBytes += batch.vertices * 9 * Float32Array.BYTES_PER_ELEMENT
      + batch.triangles * 3 * facadeIndexType(batch.vertices).BYTES_PER_ELEMENT;
  }
  return { drawCalls: batches.size, colourTriangles: triangles, geometryBytes,
    instanceBytes: 0, geometryOwners: batches.size, materialOwners: 0, textureBytes: 0 };
}

/** Same roof hull polygons, no second depth proxy or hidden source peak. */
export function metricFacadeShadowCost(plan: MetricFacadePlan): { shadowDrawCalls: number; shadowTriangles: number } {
  refuseEmittedSurfaces(plan);
  const roofSurfaces = plan.surfaces.filter(surface => surface.roofCaster);
  return { shadowDrawCalls: new Set(roofSurfaces.map(surface => surface.batchKey)).size,
    shadowTriangles: roofSurfaces.reduce((sum, surface) => sum + surface.vertices.length - 2, 0) };
}

/** Structural extraction ledger: source emits each replaced record once, unchanged.
 * Tier policy is separate: ordinary skips replaced pieces; Ultra retains body
 * caster proxies while selected residential roof casters are genuinely omitted. */
export function metricExtractionLedger(plan: MetricFacadePlan): {
  consume(propIndex: number, pieceIndex: number, source: BuildingPiece): boolean;
  assertComplete(): void;
} {
  const wanted = new Map(plan.replacements.map(record => [record.key, record]));
  const seen = new Set<string>();
  return { consume(propIndex, pieceIndex, source) {
    const key = `${propIndex}/${pieceIndex}`, record = wanted.get(key);
    if (!record) return false;
    if (seen.has(key)) throw new Error(`Metric source piece ${key} was replaced twice`);
    if (metricPieceIdentity(source) !== metricPieceIdentity(record.source)) throw new Error(`Metric source piece ${key} drifted`);
    seen.add(key); return true;
  }, assertComplete() {
    if (seen.size !== wanted.size) throw new Error(`Metric source extraction omitted ${wanted.size - seen.size} expected records`);
  } };
}

/** Independent source envelope accessor for integration/test controls, never a collider write. */
export function metricOriginalBody(plan: LevelPlan, index: number): BoxCollider | undefined {
  const prop: Prop | undefined = plan.props?.[index];
  return prop ? exactBuildingBody(plan, prop) : undefined;
}
