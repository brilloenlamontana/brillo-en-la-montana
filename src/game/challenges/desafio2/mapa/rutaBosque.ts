import { isPointInPolygon } from '@/game/engine/geometry/polygon';
import { BOSQUE_POLYGON } from '@/game/world/geography';
import { tocaUnArbol } from '../bosqueOscuridad/obstaculos';
import { SENDERO_BOSQUE } from './senderoBosque';

// The way out of the Dark Forest from wherever the player stands. The hand-laid trail (senderoBosque.ts) is the
// "happy path" through the forest; A* finds the cheapest way from the player's feet onto it, counting what is left of
// the trail from each point where it could be joined, and then the route follows the trail to the exit. So a player
// standing on the trail just follows it, and one off to a side is first led back to it (at the point that makes the
// whole way shortest) instead of across the hills.
//
// Off the trail, the search goes around the trunks, never climbs ground steeper than MAX_SLOPE, pays dearly for every
// metre climbed (a hill is never a short cut) and for leaving the forest, and prefers open ground.

type Point3 = readonly [number, number, number];
type TerrainHeight = (x: number, z: number, fromY: number, maxDrop: number) => number | null;

// Side of a cell of the grid (m).
const CELL = 1.5;
// The route keeps this far from every trunk (m).
const CLEAR = 1.1;
// Steepest ground the route climbs (rise over run between two cells).
const MAX_SLOPE = 0.6;
// Each metre of height gained or lost off the trail costs as much as this many metres walked on the flat.
const CLIMB_COST = 6;
// Walking next to a trunk or a steep bank costs this many extra metres per cell, so the route stays in the open.
const NEAR_BLOCKED_COST = 3;
// Each cell outside the forest (and away from the trail) costs this many extra metres: the route stays in the forest.
const OUTSIDE_COST = 12;
// Cells this close to the trail (m) count as inside the forest even where the trail runs past its edge.
const TRAIL_CORRIDOR = 8;
// The terrain is looked for from this height down (over every peak of the forest).
const SKY = 140;
const DROP = 220;
// Points of the found way onto the trail kept for the arrows (1 of every THIN; the grid's zigzag is smoothed away).
const THIN = 2;

type Grid = {
  x0: number;
  z0: number;
  columns: number;
  rows: number;
  height: Float32Array;
  blocked: Uint8Array;
  near: Uint8Array;
  outside: Uint8Array;
};

// The trail resampled every CELL metres: each sample knows the trail point it follows and how much trail is left.
type TrailSample = { x: number; z: number; segment: number; left: number };

const TRAIL: TrailSample[] = (() => {
  const lengths = SENDERO_BOSQUE.slice(1).map(([x, , z], i) => Math.hypot(x - SENDERO_BOSQUE[i][0], z - SENDERO_BOSQUE[i][2]));
  let left = lengths.reduce((sum, each) => sum + each, 0);
  const samples: TrailSample[] = [];
  lengths.forEach((length, segment) => {
    const [ax, , az] = SENDERO_BOSQUE[segment];
    const [bx, , bz] = SENDERO_BOSQUE[segment + 1];
    const steps = Math.max(1, Math.ceil(length / CELL));
    for (let step = 0; step < steps; step++) {
      const t = step / steps;
      samples.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, segment, left: left - length * t });
    }
    left -= length;
  });
  const [ex, , ez] = SENDERO_BOSQUE[SENDERO_BOSQUE.length - 1];
  samples.push({ x: ex, z: ez, segment: SENDERO_BOSQUE.length - 1, left: 0 });
  return samples;
})();

const nearTrail = (x: number, z: number) => TRAIL.some((sample) => Math.hypot(sample.x - x, sample.z - z) < TRAIL_CORRIDOR);

let grid: Grid | null = null;

// The forest floor as cells: its height, whether a trunk stands there, whether one stands next to it and whether the
// cell is out of the forest. Measured once (the terrain and the trees do not change), the first time a route is asked
// for.
function measure(terrainHeight: TerrainHeight): Grid | null {
  const points = [...BOSQUE_POLYGON, ...SENDERO_BOSQUE.map(([x, , z]) => [x, z] as const)];
  const x0 = Math.min(...points.map(([x]) => x)) - 6;
  const z0 = Math.min(...points.map(([, z]) => z)) - 6;
  const columns = Math.ceil((Math.max(...points.map(([x]) => x)) + 6 - x0) / CELL);
  const rows = Math.ceil((Math.max(...points.map(([, z]) => z)) + 6 - z0) / CELL);
  const height = new Float32Array(columns * rows);
  const blocked = new Uint8Array(columns * rows);
  const outside = new Uint8Array(columns * rows);
  let found = 0;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = x0 + (column + 0.5) * CELL;
      const z = z0 + (row + 0.5) * CELL;
      const ground = terrainHeight(x, z, SKY, DROP);
      const i = row * columns + column;
      if (!isPointInPolygon(x, z, BOSQUE_POLYGON) && !nearTrail(x, z)) outside[i] = 1;
      if (ground === null) blocked[i] = 1;
      else {
        found++;
        height[i] = ground;
        if (tocaUnArbol(x, ground, z, CLEAR)) blocked[i] = 1;
      }
    }
  }
  // The terrain collider is not there yet: nothing to walk on.
  if (found === 0) return null;
  const near = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const i = row * columns + column;
      if (blocked[i]) continue;
      for (const [dc, dr] of STEPS) {
        const c = column + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        const j = r * columns + c;
        if (blocked[j] || Math.abs(height[j] - height[i]) > MAX_SLOPE * CELL * Math.hypot(dc, dr)) near[i] = 1;
      }
    }
  }
  return { x0, z0, columns, rows, height, blocked, near, outside };
}

const STEPS: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

const cellIndex = ({ x0, z0, columns, rows }: Grid, x: number, z: number): number | null => {
  const column = Math.floor((x - x0) / CELL);
  const row = Math.floor((z - z0) / CELL);
  return column < 0 || row < 0 || column >= columns || row >= rows ? null : row * columns + column;
};

// The free cell nearest to a point (the point may be against a trunk or just off the grid).
function cellAt({ x0, z0, columns, rows, blocked }: Grid, x: number, z: number): number | null {
  const column = Math.min(columns - 1, Math.max(0, Math.floor((x - x0) / CELL)));
  const row = Math.min(rows - 1, Math.max(0, Math.floor((z - z0) / CELL)));
  for (let reach = 0; reach <= 6; reach++) {
    let best: number | null = null;
    let bestDistance = Infinity;
    for (let r = Math.max(0, row - reach); r <= Math.min(rows - 1, row + reach); r++) {
      for (let c = Math.max(0, column - reach); c <= Math.min(columns - 1, column + reach); c++) {
        if (blocked[r * columns + c]) continue;
        const distance = Math.hypot(c - column, r - row);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = r * columns + c;
        }
      }
    }
    if (best !== null) return best;
  }
  return null;
}

// A binary heap of cells by their estimated total cost.
function pushHeap(heap: number[], score: Float32Array, cell: number) {
  let i = heap.push(cell) - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (score[heap[parent]] <= score[cell]) break;
    heap[i] = heap[parent];
    i = parent;
  }
  heap[i] = cell;
}

function popHeap(heap: number[], score: Float32Array): number {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    let i = 0;
    for (;;) {
      let child = i * 2 + 1;
      if (child >= heap.length) break;
      if (child + 1 < heap.length && score[heap[child + 1]] < score[heap[child]]) child++;
      if (score[heap[child]] >= score[last]) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = last;
  }
  return top;
}

// The route from (x, z) to the forest exit as points on the ground (world x, y, z), or null when there is none (the
// terrain is not loaded yet, or the player is somewhere closed off): the caller falls back on the hand-laid trail.
//
// The search runs backwards, as A* from every cell of the trail toward the player: a trail cell starts with the length
// of trail left from it to the exit, the heuristic is the straight distance to the player, and so the first time the
// player's cell is reached it holds the cheapest "walk to the trail + follow it to the end". Following the cells back
// from the player then walks forward, onto the trail.
export function rutaALaSalida(x: number, z: number, terrainHeight: TerrainHeight): Point3[] | null {
  grid ??= measure(terrainHeight);
  if (!grid) return null;
  const { x0, z0, columns, rows, height, blocked, near, outside } = grid;
  const start = cellAt(grid, x, z);
  if (start === null) return null;
  const startColumn = start % columns;
  const startRow = Math.floor(start / columns);

  const cost = new Float32Array(columns * rows).fill(Infinity);
  const score = new Float32Array(columns * rows).fill(Infinity);
  const from = new Int32Array(columns * rows).fill(-1);
  // For a trail cell, the sample of the trail it stands for (-1 elsewhere).
  const joins = new Int32Array(columns * rows).fill(-1);
  const closed = new Uint8Array(columns * rows);
  const heap: number[] = [];
  const estimate = (cell: number) => CELL * Math.hypot((cell % columns) - startColumn, Math.floor(cell / columns) - startRow);

  TRAIL.forEach((sample, index) => {
    const cell = cellIndex(grid!, sample.x, sample.z);
    if (cell === null || blocked[cell] || sample.left >= cost[cell]) return;
    cost[cell] = sample.left;
    joins[cell] = index;
    score[cell] = sample.left + estimate(cell);
    pushHeap(heap, score, cell);
  });

  let reached = false;
  while (heap.length > 0) {
    const current = popHeap(heap, score);
    if (closed[current]) continue;
    closed[current] = 1;
    if (current === start) {
      reached = true;
      break;
    }
    const column = current % columns;
    const row = Math.floor(current / columns);
    for (const [dc, dr] of STEPS) {
      const c = column + dc;
      const r = row + dr;
      if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
      const next = r * columns + c;
      if (blocked[next] || closed[next]) continue;
      // A diagonal step does not cut the corner of a trunk.
      if (dc !== 0 && dr !== 0 && (blocked[row * columns + c] || blocked[r * columns + column])) continue;
      const run = CELL * Math.hypot(dc, dr);
      const rise = Math.abs(height[next] - height[current]);
      if (rise > MAX_SLOPE * run) continue;
      const total = cost[current] + run + CLIMB_COST * rise + (near[next] ? NEAR_BLOCKED_COST : 0) + (outside[next] ? OUTSIDE_COST : 0);
      if (total >= cost[next]) continue;
      cost[next] = total;
      from[next] = current;
      score[next] = total + estimate(next);
      pushHeap(heap, score, next);
    }
  }
  if (!reached) return null;

  // From the player's feet to the trail (thinned), then the trail itself from that point on.
  const way: number[] = [];
  let cell = start;
  while (from[cell] !== -1) {
    way.push(cell);
    cell = from[cell];
  }
  const join = TRAIL[joins[cell]];
  const route: Point3[] = way
    .filter((_, i) => i % THIN === 0)
    .map((each) => [x0 + ((each % columns) + 0.5) * CELL, height[each], z0 + (Math.floor(each / columns) + 0.5) * CELL] as const);
  route.push([join.x, height[cell], join.z]);
  for (const point of SENDERO_BOSQUE.slice(join.segment + 1)) route.push(point);
  return route;
}
