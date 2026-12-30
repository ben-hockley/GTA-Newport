import type { Medal } from '../../engine/contracts.ts';
import type { Guide } from '../nav/guide.ts';
import { COLOURS, paintCity, paintRoute, paintSearch, trace } from '../map/paint.ts';
import { paintMarker } from '../map/markers.ts';
import { Projection } from './projection.ts';
import { readings } from './readings.ts';

/** Metres from the centre to the rim: on foot, and at `FAST` or above. */
const NEAR = 95;
const FAR = 210;
const FAST = 30;
/** How far the player can go before the drawn part of the city must move with them, in metres. */
const SLACK = 60;
/** Half the width of the drawn part. */
const REACH = FAR + SLACK + 10;
/** Share of the canvas taken by the arcs around the map. */
const RIM = 0.075;

const RANKS: readonly Medal[] = ['none', 'bronze', 'silver', 'gold'];

/** Changes too small to see, in the order that `#changed` lists the values. */
const TOLERANCE = [0.02, 0.02, 0.002, 0.01, 0.001, 0.05, 0, 0.001, 0, 0.1, 0.1, 0, 0.1, 0];

export interface MinimapPose {
  x: number;
  z: number;
  /** Where the camera looks, which is up on the map. Clockwise from north. */
  heading: number;
  /** Where the player faces. */
  facing: number;
  /** In m/s. */
  speed: number;
  /** 0 to 1, or -1 if the player has no health yet. */
  health: number;
}

/**
 * The round map. The city is drawn once around the player on a hidden canvas, which is then only
 * turned and moved each frame, and drawn again every `SLACK` metres.
 */
export class Minimap {
  readonly canvas = document.createElement('canvas');
  readonly projection = new Projection();
  readonly #context = context2d(this.canvas);
  readonly #city = document.createElement('canvas');
  readonly #cityContext = context2d(this.#city);
  #cityScale = 0;
  #cityX = Infinity;
  #cityZ = Infinity;

  #font = '';
  #fontSize = 0;
  #size = 0;
  #radius = NEAR;
  #route: Path2D | undefined;
  #routeVersion = -1;
  /** What was last drawn, to skip frames in which nothing changed. */
  readonly #drawn = new Float64Array(TOLERANCE.length).fill(NaN);
  readonly #now = new Float64Array(TOLERANCE.length);

  /** Call when the canvas or the screen's pixel density changes. */
  resize(): void {
    const size = Math.round(this.canvas.clientWidth * window.devicePixelRatio);
    if (size === this.#size || size === 0) return;
    this.#size = size;
    this.canvas.width = size;
    this.canvas.height = size;
    // Sharp on foot. Whole numbers keep the hidden canvas from changing with every small resize.
    this.#cityScale = Math.min(4, Math.ceil((size * (0.5 - RIM)) / NEAR));
    this.#city.width = 2 * REACH * this.#cityScale;
    this.#city.height = this.#city.width;
    this.#cityX = Infinity;
    this.#drawn.fill(NaN);
  }

  update(pose: Readonly<MinimapPose>, guide: Guide, dt: number): void {
    const size = this.#size;
    if (size === 0) return;
    // Far enough out to see the edge of the search area, if there is one.
    const least = Math.min(FAR, Math.max(NEAR, (readings.search?.radius ?? 0) * 1.25));
    const wanted = Math.max(least, NEAR + (FAR - NEAR) * Math.min(1, Math.abs(pose.speed) / FAST));
    this.#radius += (wanted - this.#radius) * Math.min(1, dt * 1.5);
    if (!this.#changed(pose, guide)) return;

    if (Math.max(Math.abs(pose.x - this.#cityX), Math.abs(pose.z - this.#cityZ)) > SLACK) {
      this.#paintCity(pose.x, pose.z);
    }

    const context = this.#context;
    const middle = size / 2;
    const rim = size * RIM;
    const inner = middle - rim;
    const scale = inner / this.#radius;
    const { projection } = this;
    projection.set(pose.x, pose.z, pose.heading, scale, middle, middle);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, size, size);
    context.save();
    context.beginPath();
    context.arc(middle, middle, inner, 0, 2 * Math.PI);
    context.fillStyle = COLOURS.outside;
    context.fill();
    context.clip();
    projection.apply(context);
    context.drawImage(this.#city, this.#cityX - REACH, this.#cityZ - REACH, 2 * REACH, 2 * REACH);
    if (readings.search) paintSearch(context, readings.search, this.#radius * 0.02);
    this.#paintRoute(context, guide, scale);
    context.restore();

    this.#paintRim(context, middle, rim, pose.health);
    const mark = size * 0.075;
    for (const { kind, position, medal } of readings.markers) {
      this.#paintAt(position.x, position.z, kind, mark, inner, false, medal);
    }
    const { waypoint } = guide;
    if (waypoint) this.#paintAt(waypoint[0], waypoint[1], 'waypoint', mark * 1.15, inner, true);
    this.#paintNorth(context, middle, inner, pose.heading);
    paintMarker(context, 'player', middle, middle, mark * 1.1, pose.facing - pose.heading);
  }

  /** Whether the picture would differ from the last one. Remembers the new values if so. */
  #changed(pose: Readonly<MinimapPose>, guide: Guide): boolean {
    const { markers, search } = readings;
    const now = this.#now;
    now[0] = pose.x;
    now[1] = pose.z;
    now[2] = pose.heading;
    now[3] = pose.facing;
    now[4] = pose.health;
    now[5] = this.#radius;
    now[6] = guide.version;
    now[7] = readings.armour;
    now[8] = search?.radius ?? 0;
    now[9] = search?.x ?? 0;
    now[10] = search?.z ?? 0;
    now[11] = markers.length;
    // Markers can move by themselves, but shops do not.
    let where = 0;
    for (const { position } of markers) where += Math.abs(position.x) + Math.abs(position.z) * 1.7;
    now[12] = where;
    let won = 0;
    for (let i = 0; i < markers.length; i++) won += (i + 1) * RANKS.indexOf(markers[i]?.medal ?? 'none');
    now[13] = won;
    let changed = false;
    for (let i = 0; i < now.length && !changed; i++) {
      // Written so that NaN, the state after a resize, counts as a change.
      changed = !(Math.abs((now[i] ?? 0) - (this.#drawn[i] ?? 0)) <= (TOLERANCE[i] ?? 0));
    }
    if (changed) this.#drawn.set(now);
    return changed;
  }

  #paintCity(x: number, z: number): void {
    const context = this.#cityContext;
    const scale = this.#cityScale;
    this.#cityX = x;
    this.#cityZ = z;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = COLOURS.outside;
    context.fillRect(0, 0, this.#city.width, this.#city.height);
    context.setTransform(scale, 0, 0, scale, (REACH - x) * scale, (REACH - z) * scale);
    paintCity(
      context,
      { minX: x - REACH, maxX: x + REACH, minZ: z - REACH, maxZ: z + REACH },
      scale,
    );
  }

  #paintRoute(context: CanvasRenderingContext2D, guide: Guide, scale: number): void {
    const { route, next } = guide;
    if (!route) return;
    if (guide.version !== this.#routeVersion) {
      this.#routeVersion = guide.version;
      this.#route = trace(route.points.slice(next));
    }
    if (!this.#route) return;
    const width = (this.#size * 0.026) / scale;
    const ahead = route.points[next];
    if (ahead) {
      context.beginPath();
      context.moveTo(guide.x, guide.z);
      context.lineTo(ahead[0], ahead[1]);
      context.lineCap = 'round';
      context.strokeStyle = COLOURS.outline;
      context.lineWidth = width * 1.6;
      context.stroke();
    }
    paintRoute(context, this.#route, width);
    if (ahead) {
      context.strokeStyle = COLOURS.route;
      context.stroke();
    }
  }

  /** Health on the left and armour on the right, both filling upwards from the bottom. */
  #paintRim(
    context: CanvasRenderingContext2D,
    middle: number,
    rim: number,
    health: number,
  ): void {
    const radius = middle - rim * 0.5;
    context.lineCap = 'butt';
    context.strokeStyle = 'rgb(17 22 26 / 88%)';
    context.lineWidth = rim;
    context.beginPath();
    context.arc(middle, middle, radius, 0, 2 * Math.PI);
    context.stroke();
    if (health < 0) return;

    const gap = 0.09;
    const span = Math.PI - 2 * gap;
    const bottom = Math.PI / 2;
    const low = health <= 0.25;
    context.lineWidth = rim * 0.56;
    context.strokeStyle = 'rgb(255 255 255 / 16%)';
    context.beginPath();
    context.arc(middle, middle, radius, bottom + gap, bottom + gap + span);
    context.stroke();
    context.beginPath();
    context.arc(middle, middle, radius, bottom - gap, bottom - gap - span, true);
    context.stroke();
    if (health > 0) {
      context.strokeStyle = low ? '#ff7a33' : '#3fc79a';
      context.beginPath();
      context.arc(middle, middle, radius, bottom + gap, bottom + gap + span * health);
      context.stroke();
    }
    if (readings.armour > 0) {
      context.strokeStyle = '#56b4e9';
      context.beginPath();
      context.arc(middle, middle, radius, bottom - gap, bottom - gap - span * readings.armour, true);
      context.stroke();
    }
  }

  #paintAt(
    x: number,
    z: number,
    kind: Parameters<typeof paintMarker>[1],
    size: number,
    inner: number,
    /** Keep it on the rim when it is out of range. */
    always: boolean,
    medal?: Medal,
  ): void {
    const middle = this.#size / 2;
    let dx = this.projection.x(x, z) - middle;
    let dy = this.projection.y(x, z) - middle;
    const distance = Math.hypot(dx, dy);
    const edge = inner - size * 0.5;
    if (distance > edge) {
      if (!always) return;
      dx *= edge / distance;
      dy *= edge / distance;
    }
    paintMarker(this.#context, kind, middle + dx, middle + dy, size, 0, medal);
  }

  #paintNorth(
    context: CanvasRenderingContext2D,
    middle: number,
    inner: number,
    heading: number,
  ): void {
    const size = this.#size * 0.085;
    const x = middle - Math.sin(heading) * (inner - size * 0.7);
    const y = middle - Math.cos(heading) * (inner - size * 0.7);
    context.setTransform(1, 0, 0, 1, x, y);
    context.beginPath();
    context.arc(0, 0, size * 0.62, 0, 2 * Math.PI);
    context.fillStyle = COLOURS.outline;
    context.fill();
    context.fillStyle = COLOURS.text;
    if (this.#fontSize !== size) {
      this.#fontSize = size;
      this.#font = `600 ${size.toFixed(1)}px 'Barlow Semi Condensed', sans-serif`;
    }
    context.font = this.#font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('N', 0, size * 0.06);
  }
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw the map');
  return context;
}
