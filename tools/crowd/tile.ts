/** Turns triangles into one tile of navigation data, with Recast. Runs in the browser and in tests. */
import {
  allocCompactHeightfield, allocContourSet, allocHeightfield, allocPolyMesh, allocPolyMeshDetail, buildCompactHeightfield, buildContours, buildDistanceField, buildPolyMesh,
  buildPolyMeshDetail, buildRegions, createHeightfield, createNavMeshData, erodeWalkableArea, filterLedgeSpans, filterLowHangingWalkableObstacles, filterWalkableLowHeightSpans, freeCompactHeightfield,
  freeContourSet, freeHeightfield, freePolyMesh, freePolyMeshDetail, markConvexPolyArea, NavMeshCreateParams, rasterizeTriangles, Recast, RecastBuildContext, TriangleAreasArray, TrianglesArray, VerticesArray,
} from 'recast-navigation';
import { Area, Flag, ORIGIN, TALL, TILE } from '../../src/ai/crowd/grid.ts';

/** Size of a cell on the ground, and its height, in metres. */
const CELL = 0.16;
const RISE = 0.05;
/** In cells: how far the middle of a person keeps from walls, how tall they are and what they step up. */
const RADIUS = 2;
const HEAD = Math.ceil(1.85 / RISE);
const CLIMB = Math.floor(0.3 / RISE);
const BORDER = RADIUS + 3;
const SIDE = Math.round(TILE / CELL);
/** Metres around a tile whose triangles matter to it. */
export const MARGIN = BORDER * CELL;
const DETAIL = { distance: 2, error: 0.08 };

/** Triangles with what each is to walk on, or 0 for what nobody walks on. */
export interface Ground {
  /** Nine numbers for each triangle, in world metres. */
  corners: number[];
  areas: number[];
}

/** Where people cross a road: a convex outline, and its lowest and highest point. */
export interface CrossingShape {
  corners: readonly (readonly [x: number, z: number])[];
  low: number;
  high: number;
}

/** Undefined if there is nowhere to walk. */
export function buildTile(x: number, z: number, { corners, areas }: Ground, crossings: readonly CrossingShape[]): Uint8Array | undefined {
  if (areas.length === 0) return undefined;
  const context = new RecastBuildContext();
  const undo: (() => void)[] = [() => { context.destroy(); }];
  const check = (done: boolean, what: string): void => {
    if (!done) throw new Error(`cannot ${what} of tile ${String(x)}, ${String(z)}`);
  };
  try {
    const [minX, minZ] = [ORIGIN.x + x * TILE - MARGIN, ORIGIN.z + z * TILE - MARGIN];
    const size = SIDE + BORDER * 2;
    const min: [number, number, number] = [minX, ORIGIN.y, minZ];
    const max: [number, number, number] = [minX + size * CELL, ORIGIN.y + TALL, minZ + size * CELL];
    const field = allocHeightfield();
    undo.push(() => { freeHeightfield(field); });
    check(createHeightfield(context, field, size, size, min, max, CELL, RISE), 'make the heights');

    const [points, triangles, kinds] = [new VerticesArray(), new TrianglesArray(), new TriangleAreasArray()];
    undo.push(() => { points.destroy(); triangles.destroy(); kinds.destroy(); });
    points.copy(corners);
    triangles.copy(areas.flatMap((_, i) => [i * 3, i * 3 + 1, i * 3 + 2]));
    kinds.copy(areas);
    check(rasterizeTriangles(context, points, areas.length * 3, triangles, kinds, areas.length, field, 1), 'draw the triangles');
    filterLowHangingWalkableObstacles(context, CLIMB, field);
    filterLedgeSpans(context, HEAD, CLIMB, field);
    filterWalkableLowHeightSpans(context, HEAD, field);

    const open = allocCompactHeightfield();
    undo.push(() => { freeCompactHeightfield(open); });
    check(buildCompactHeightfield(context, HEAD, CLIMB, field, open), 'find the open space');
    check(erodeWalkableArea(context, RADIUS, open), 'keep off the walls');
    for (const { corners: outline, low, high } of crossings) {
      const verts = new VerticesArray();
      verts.copy(outline.flatMap(([cx, cz]) => [cx, 0, cz]));
      markConvexPolyArea(context, verts, outline.length, low, high, Area.crossing, open);
      verts.destroy();
    }
    check(buildDistanceField(context, open), 'measure the open space');
    check(buildRegions(context, open, BORDER, 40, 400), 'find the regions');
    const contours = allocContourSet();
    undo.push(() => { freeContourSet(contours); });
    check(buildContours(context, open, 1.2, Math.round(12 / CELL), contours, Recast.RC_CONTOUR_TESS_WALL_EDGES), 'trace the regions');
    const mesh = allocPolyMesh();
    undo.push(() => { freePolyMesh(mesh); });
    check(buildPolyMesh(context, contours, 6, mesh), 'make the polygons');
    if (mesh.npolys() === 0) return undefined;
    const detail = allocPolyMeshDetail();
    undo.push(() => { freePolyMeshDetail(detail); });
    check(buildPolyMeshDetail(context, mesh, open, DETAIL.distance, DETAIL.error, detail), 'find the heights');
    for (let i = 0; i < mesh.npolys(); i++) {
      const area = mesh.areas(i);
      mesh.setFlags(i, area === Area.road ? Flag.road : area === Area.crossing ? Flag.foot | Flag.crossing : Flag.foot);
    }
    const params = new NavMeshCreateParams();
    undo.push(() => { params.destroy(); });
    params.setPolyMeshCreateParams(mesh);
    params.setPolyMeshDetailCreateParams(detail);
    params.setWalkableHeight(HEAD * RISE);
    params.setWalkableRadius(RADIUS * CELL);
    params.setWalkableClimb(CLIMB * RISE);
    params.setCellSize(CELL);
    params.setCellHeight(RISE);
    params.setBuildBvTree(true);
    params.setTileX(x);
    params.setTileY(z);
    const made = createNavMeshData(params);
    if (!made.success || !made.navMeshData) throw new Error(`cannot store tile ${String(x)}, ${String(z)}`);
    const data = Uint8Array.from(made.navMeshData.toTypedArray());
    made.navMeshData.destroy();
    return data;
  } finally {
    for (const each of undo.reverse()) each();
  }
}
