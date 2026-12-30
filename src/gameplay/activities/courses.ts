/** Where the races and time trials go, from `data/activities/races.json`, which `tools/activities/races.ts` writes. */
import type { Vec3 } from '../../engine/contracts.ts';
import { LINE_STRIDE } from '../../engine/racing.ts';
import data from '../../../data/activities/races.json';

export interface CourseFile {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly kind: 'race' | 'trial';
  /** 0 for a line that does not come back to its start. */
  readonly laps: number;
  /** What the others drive, the best driver first. */
  readonly rivals: readonly string[];
  /** Seconds for gold, silver and bronze. Only trials have them. */
  readonly medals?: readonly number[];
  /** Pounds for the first, second and third place, or medal. */
  readonly prizes: readonly number[];
  readonly line: readonly (readonly number[])[];
}

/** Metres about which the gates are apart, and the least number of them in a lap. */
const [APART, LEAST] = [170, 3];
/** Metres that the line begins before the start, for the grid, and goes on after the finish. */
export const LEAD = 90;
const BEYOND = 80;

export interface Gate extends Vec3 {
  /** Metres along the line. */
  readonly metres: number;
}

export class Course {
  readonly file: CourseFile;
  /** With a point every `LINE_STRIDE` metres, from the back of the grid to beyond the finish. */
  readonly line: readonly Readonly<Vec3>[];
  /** Metres along the line of the start and of the finish. */
  readonly start: number;
  readonly finish: number;
  /** All that have to be passed, one after the other. The last is the finish. */
  readonly gates: readonly Gate[];
  /** In one lap. */
  readonly inLap: number;

  constructor(file: CourseFile) {
    this.file = file;
    const round = file.laps > 0;
    const points = spread(file.line);
    // The last point of a lap is the first of the next.
    const count = points.length - 1;
    this.line = round ? wind(points.slice(0, count), LEAD / LINE_STRIDE, file.laps, BEYOND / LINE_STRIDE) : points;
    const long = count * LINE_STRIDE;
    this.start = round ? LEAD : 0;
    this.finish = this.start + long * Math.max(1, file.laps);
    this.inLap = Math.max(LEAST, Math.round(long / APART));
    this.gates = Array.from({ length: this.inLap * Math.max(1, file.laps) }, (_, i): Gate => {
      const metres = this.start + (long * (i + 1)) / this.inLap;
      return { ...this.at(metres), metres };
    });
  }

  get id(): string {
    return this.file.id;
  }

  /** The closest point of the line to this many metres along it. */
  at(metres: number): Readonly<Vec3> {
    const point = this.line[Math.max(0, Math.min(this.line.length - 1, Math.round(metres / LINE_STRIDE)))];
    if (!point) throw new Error(`${this.file.id} has no line`);
    return point;
  }

  /** The way it goes there, along the ground, as a unit vector. */
  wayAt(metres: number): { x: number; z: number } {
    const at = Math.max(0, Math.min(this.line.length - 3, metres)) ;
    const [a, b] = [this.at(at), this.at(at + 2 * LINE_STRIDE)];
    const [x, z] = [b.x - a.x, b.z - a.z];
    const long = Math.hypot(x, z) || 1;
    return { x: x / long, z: z / long };
  }
}

/** The same line with a point every `LINE_STRIDE` metres, as close as its length allows. */
function spread(line: CourseFile['line']): Vec3[] {
  const long: number[] = [0];
  line.forEach(([x = 0, , z = 0], i) => {
    const before = line[i - 1];
    if (before) long.push((long[i - 1] ?? 0) + Math.hypot(x - (before[0] ?? 0), z - (before[2] ?? 0)));
  });
  const total = long.at(-1) ?? 0;
  const count = Math.max(2, Math.round(total / LINE_STRIDE));
  const points: Vec3[] = [];
  let i = 1;
  for (let n = 0; n <= count; n++) {
    const metres = (total * n) / count;
    while (i < line.length - 1 && (long[i] ?? 0) < metres) i++;
    const [from, to] = [long[i - 1] ?? 0, long[i] ?? 0];
    const [[ax = 0, ay = 0, az = 0], [bx = 0, by = 0, bz = 0]] = [line[i - 1] ?? [], line[i] ?? []];
    const part = Math.min(1, Math.max(0, (metres - from) / (to - from || 1)));
    points.push({ x: ax + (bx - ax) * part, y: ay + (by - ay) * part, z: az + (bz - az) * part });
  }
  return points;
}

/** Lap after lap, with the end of one before the start and a part of another after the finish. */
function wind(lap: readonly Vec3[], before: number, laps: number, after: number): Vec3[] {
  const line: Vec3[] = [];
  for (let i = -before; i <= lap.length * laps + after; i++) {
    const point = lap[((i % lap.length) + lap.length) % lap.length];
    if (point) line.push(point);
  }
  return line;
}

export const COURSES: readonly Course[] = (data as readonly unknown[] as readonly CourseFile[]).map((file) => new Course(file));
