import type { InputState } from '../../engine/contracts.ts';
import { bounds } from '../../../tools/map/geometry.ts';
import { placeName } from '../../../tools/map/names.ts';
import { add, Text } from '../dom.ts';
import { distance } from '../format.ts';
import { context2d } from '../hud/minimap.ts';
import { readings } from '../hud/readings.ts';
import { city, type Name, type Point, type Street } from '../map/city.ts';
import { markerLabel, markerScale, paintMarker, type MarkerKind } from '../map/markers.ts';
import { COLOURS, paintCity, paintRoute, paintSearch, trace } from '../map/paint.ts';
import type { Guide } from '../nav/guide.ts';

/** Zoom limits in CSS pixels to the metre. The lower one also shrinks to fit the whole city. */
const MAX_SCALE = 5;
const START_SCALE = 1.1;
const ZOOM_STEP = 1.25;
/** Moving further than this turns a click into a drag, in pixels. */
const DRAG = 5;
/** A click this close to a marker means the marker, in pixels. */
const SNAP = 16;
/** Pixels that an arrow key moves the map. */
const KEY_STEP = 80;
/** Pixels per second at full stick. */
const STICK_SPEED = 900;
const FONT = "'Barlow Semi Condensed', sans-serif";

/** Which streets get their names first where there is no room for all. */
const RANK: Readonly<Record<Street['class'], number>> = {
  motorway: 0,
  trunk: 1,
  primary: 1,
  secondary: 2,
  residential: 3,
  pedestrian: 3,
  service: 4,
};

export interface PlayerPlace {
  readonly x: number;
  readonly z: number;
  /** Clockwise from north. */
  readonly facing: number;
}

/** A name that is already on the map, as points along it. */
type Taken = readonly (readonly [x: number, y: number, room: number])[];

/** The whole city, north up. */
export class MapScreen {
  readonly root: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  readonly #guide: Guide;
  readonly #legend: HTMLElement;
  readonly #status: Text;
  readonly #remove: HTMLButtonElement;
  readonly #resizes: ResizeObserver;

  #player: PlayerPlace = { x: 0, z: 0, facing: 0 };
  #x = 0;
  #z = 0;
  #scale = START_SCALE;
  #width = 0;
  #height = 0;
  /** Size of the page's text here, in pixels. */
  #text = 16;
  #dirty = true;
  #drag: { x: number; y: number; moved: boolean } | undefined;
  #taken: Taken[] = [];

  constructor(parent: HTMLElement, guide: Guide) {
    this.#guide = guide;
    this.root = add(parent, 'div', 'ui-map');
    const frame = add(this.root, 'div', 'ui-map-frame');
    this.#canvas = add(frame, 'canvas');
    this.#canvas.tabIndex = 0;
    this.#canvas.setAttribute('role', 'application');
    this.#canvas.setAttribute(
      'aria-label',
      `Map of ${placeName('Newport')}. Arrow keys move it, plus and minus zoom, Enter sets a waypoint in the middle.`,
    );
    this.#context = context2d(this.#canvas);
    add(frame, 'p', 'ui-credit', 'Streets adapted from OpenStreetMap, © OpenStreetMap contributors');

    const side = add(this.root, 'div', 'ui-side');
    this.#status = new Text(add(side, 'p', 'ui-map-status'));
    this.#status.element.setAttribute('role', 'status');
    const buttons = add(side, 'div', 'ui-buttons');
    const button = (label: string, action: () => void): HTMLButtonElement => {
      const created = add(buttons, 'button', '', label);
      created.type = 'button';
      created.addEventListener('click', action);
      return created;
    };
    const zoom = (label: string, name: string, factor: number): void => {
      button(label, () => {
        this.#zoom(factor, this.#width / 2, this.#height / 2);
      }).setAttribute('aria-label', name);
    };
    zoom('+', 'Zoom in', ZOOM_STEP);
    zoom('−', 'Zoom out', 1 / ZOOM_STEP);
    button('Find me', () => {
      this.#look(this.#player.x, this.#player.z);
    });
    this.#remove = button('Remove waypoint', () => {
      guide.clear();
      this.#changed();
      this.#canvas.focus();
    });

    add(side, 'p', 'ui-note', 'Drag to move, scroll to zoom');
    const lists = add(side, 'div', 'ui-lists');
    add(lists, 'h2', '', 'Key');
    this.#legend = add(lists, 'ul', 'ui-legend');
    add(lists, 'h2', '', 'Go to');
    const places = add(lists, 'ul', 'ui-places');
    const sorted = [...city.landmarks].sort((a, b) => a.english.localeCompare(b.english, 'en-GB'));
    for (const place of sorted) {
      const choose = add(add(places, 'li'), 'button');
      choose.type = 'button';
      add(choose, 'span', '', place.english);
      if (place.welsh) add(choose, 'span', 'ui-welsh', place.welsh).lang = 'cy';
      choose.addEventListener('click', () => {
        this.#look(place.x, place.z);
        this.#setWaypoint([place.x, place.z]);
      });
    }

    this.#listen();
    this.#resizes = new ResizeObserver(() => {
      this.#resize();
    });
    this.#resizes.observe(this.#canvas);
  }

  open(player: PlayerPlace): void {
    this.#player = player;
    this.#look(player.x, player.z);
    this.#fillLegend();
    this.#changed();
  }

  focus(): void {
    this.#canvas.focus();
  }

  /** `dt` is real time, because the game's stands still while paused. */
  update(input: InputState, dt: number): void {
    const x = input.axis('moveX');
    const y = input.axis('moveY');
    if (x !== 0 || y !== 0) {
      this.#move((x * STICK_SPEED * dt) / this.#scale, (-y * STICK_SPEED * dt) / this.#scale);
    }
    const zoom = input.axis('accelerate') - input.axis('brake');
    if (zoom !== 0) this.#zoom(Math.exp(zoom * 2 * dt), this.#width / 2, this.#height / 2);
    if (this.#dirty) this.#paint();
  }

  /** The place in the middle of the map becomes the waypoint, or stops being it. */
  chooseMiddle(): void {
    this.#choose(this.#width / 2, this.#height / 2);
  }

  dispose(): void {
    this.#resizes.disconnect();
  }

  // --- Input -----------------------------------------------------------------------------------

  #listen(): void {
    const canvas = this.#canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      this.#drag = { x: event.offsetX, y: event.offsetY, moved: false };
    });
    canvas.addEventListener('pointermove', (event) => {
      const drag = this.#drag;
      if (!drag) return;
      const dx = event.offsetX - drag.x;
      const dy = event.offsetY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG) return;
      drag.moved = true;
      drag.x = event.offsetX;
      drag.y = event.offsetY;
      this.#move(-dx / this.#scale, -dy / this.#scale);
    });
    canvas.addEventListener('pointerup', (event) => {
      if (this.#drag && !this.#drag.moved) this.#choose(event.offsetX, event.offsetY);
      this.#drag = undefined;
    });
    canvas.addEventListener('pointercancel', () => {
      this.#drag = undefined;
    });
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        this.#zoom(Math.exp(-event.deltaY * 0.0016), event.offsetX, event.offsetY);
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (event) => {
      const step = KEY_STEP / this.#scale;
      const middle = [this.#width / 2, this.#height / 2] as const;
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') this.#move(-step, 0);
      else if (event.code === 'ArrowRight' || event.code === 'KeyD') this.#move(step, 0);
      else if (event.code === 'ArrowUp' || event.code === 'KeyW') this.#move(0, -step);
      else if (event.code === 'ArrowDown' || event.code === 'KeyS') this.#move(0, step);
      else if (event.key === '+' || event.key === '=') this.#zoom(ZOOM_STEP, ...middle);
      else if (event.key === '-') this.#zoom(1 / ZOOM_STEP, ...middle);
      else if (event.code === 'Enter' || event.code === 'Space') this.chooseMiddle();
      else return;
      event.preventDefault();
    });
  }

  #choose(x: number, y: number): void {
    const waypoint = this.#guide.waypoint;
    if (waypoint && this.#isNear(waypoint[0], waypoint[1], x, y)) {
      this.#guide.clear();
      this.#changed();
      return;
    }
    const landmark = city.landmarks.find((place) => this.#isNear(place.x, place.z, x, y));
    const point: Point = landmark
      ? [landmark.x, landmark.z]
      : [this.#x + (x - this.#width / 2) / this.#scale, this.#z + (y - this.#height / 2) / this.#scale];
    const outside =
      point[0] < bounds.minX ||
      point[0] > bounds.maxX ||
      point[1] < bounds.minZ ||
      point[1] > bounds.maxZ;
    if (!outside) this.#setWaypoint(point);
  }

  #isNear(worldX: number, worldZ: number, x: number, y: number): boolean {
    return Math.hypot(this.#screenX(worldX) - x, this.#screenY(worldZ) - y) < SNAP;
  }

  #setWaypoint(point: Point): void {
    this.#guide.setWaypoint(point, this.#player.x, this.#player.z);
    this.#changed();
  }

  #changed(): void {
    const { route, distance: metres, waypoint } = this.#guide;
    this.#status.set(
      waypoint
        ? route
          ? `Waypoint set, ${distance(metres)} by road`
          : 'Waypoint set'
        : 'Click the map to set a waypoint',
    );
    this.#remove.disabled = !waypoint;
    this.#dirty = true;
  }

  // --- View ------------------------------------------------------------------------------------

  #screenX(x: number): number {
    return (x - this.#x) * this.#scale + this.#width / 2;
  }

  #screenY(z: number): number {
    return (z - this.#z) * this.#scale + this.#height / 2;
  }

  #look(x: number, z: number): void {
    this.#x = keep(x, bounds.minX, bounds.maxX, this.#width / this.#scale);
    this.#z = keep(z, bounds.minZ, bounds.maxZ, this.#height / this.#scale);
    this.#dirty = true;
  }

  #move(dx: number, dz: number): void {
    this.#look(this.#x + dx, this.#z + dz);
  }

  /** Keeps the place under the pixel (x, y) where it is. */
  #zoom(factor: number, x: number, y: number): void {
    const whole = 0.94 * Math.min(
      this.#width / (bounds.maxX - bounds.minX),
      this.#height / (bounds.maxZ - bounds.minZ),
    );
    const scale = Math.min(MAX_SCALE, Math.max(whole, this.#scale * factor));
    const dx = x - this.#width / 2;
    const dy = y - this.#height / 2;
    const x2 = this.#x + dx / this.#scale - dx / scale;
    const z2 = this.#z + dy / this.#scale - dy / scale;
    this.#scale = scale;
    this.#look(x2, z2);
  }

  #resize(): void {
    const { clientWidth, clientHeight } = this.#canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.#text = parseFloat(getComputedStyle(this.#canvas).fontSize);
    this.#width = clientWidth;
    this.#height = clientHeight;
    this.#canvas.width = Math.round(clientWidth * window.devicePixelRatio);
    this.#canvas.height = Math.round(clientHeight * window.devicePixelRatio);
    this.#zoom(1, this.#width / 2, this.#height / 2);
    // Changing the size cleared the canvas, so fill it before it is shown.
    this.#paint();
  }

  // --- Drawing ---------------------------------------------------------------------------------

  #paint(): void {
    if (this.#width === 0) return;
    this.#dirty = false;
    const context = this.#context;
    const ratio = window.devicePixelRatio;
    const scale = this.#scale * ratio;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = COLOURS.outside;
    context.fillRect(0, 0, this.#canvas.width, this.#canvas.height);
    const left = this.#x - this.#width / 2 / this.#scale;
    const top = this.#z - this.#height / 2 / this.#scale;
    context.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    paintCity(
      context,
      {
        minX: left,
        maxX: left + this.#width / this.#scale,
        minZ: top,
        maxZ: top + this.#height / this.#scale,
      },
      scale,
    );
    if (readings.search) paintSearch(context, readings.search, 2 / this.#scale);
    const { route, waypoint, next, x, z } = this.#guide;
    if (route) {
      const rest = trace([[x, z], ...route.points.slice(next)]);
      const end = route.points.at(-1);
      if (end && waypoint) {
        // On foot from the street to a waypoint away from it.
        context.setLineDash([4 / this.#scale, 5 / this.#scale]);
        context.strokeStyle = COLOURS.route;
        context.lineWidth = 3 / this.#scale;
        context.stroke(trace([end, waypoint]));
        context.setLineDash([]);
      }
      paintRoute(context, rest, Math.max(3, 4.5 / this.#scale));
    }

    const marker = (kind: MarkerKind, wx: number, wz: number, size: number, angle = 0): void => {
      const at = [this.#screenX(wx) * ratio, this.#screenY(wz) * ratio] as const;
      paintMarker(context, kind, ...at, (size / 18) * this.#text * ratio, angle);
    };
    for (const place of city.landmarks) {
      // The waypoint's pin would half cover it.
      const chosen = waypoint?.[0] === place.x && waypoint[1] === place.z;
      if (!chosen) marker('landmark', place.x, place.z, 20);
    }
    this.#paintNames(ratio);
    for (const { kind, position } of readings.markers) marker(kind, position.x, position.z, 22);
    const player = this.#player;
    marker('player', player.x, player.z, 26, player.facing);
    // The pin's tip marks the spot.
    if (waypoint) marker('waypoint', waypoint[0], waypoint[1] - 14 / this.#scale, 28);
  }

  #paintNames(ratio: number): void {
    const context = this.#context;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    this.#taken = [];
    // Nothing may cover the markers.
    for (const { x, z } of city.landmarks) this.#taken.push([[this.#screenX(x), this.#screenY(z), 9]]);
    for (const { kind, position } of readings.markers) {
      this.#taken.push([[this.#screenX(position.x), this.#screenY(position.z), 9 * markerScale(kind)]]);
    }
    const size = this.#text * 0.95;
    for (const place of city.landmarks) {
      this.#paintPlace(place, this.#screenX(place.x), this.#screenY(place.z), size);
    }
    for (const area of city.areas) {
      const [x, z] = middleOf(area.border);
      const y = this.#screenY(z);
      this.#paintLine(area.english.toUpperCase(), this.#screenX(x), y, 0, size * 0.9, '#aab4b5', 500);
    }
    if (this.#scale >= 0.5) this.#paintStreetNames(size);
    // Last, because a shop matters less than the street it is in.
    if (this.#scale >= 0.8) {
      for (const { kind, label, position } of readings.markers) {
        const name: Name = { english: label, welsh: undefined };
        this.#paintPlace(name, this.#screenX(position.x), this.#screenY(position.z), size, true, markerScale(kind));
      }
    }
  }

  /** Below the marker if there is room, and otherwise above or beside it, or not at all. */
  #paintPlace(
    { english, welsh }: Name,
    x: number,
    y: number,
    size: number,
    besideFirst = false,
    markerSize = 1,
  ): void {
    const both = welsh !== undefined && this.#scale >= 0.8;
    this.#context.font = `600 ${String(size)}px ${FONT}`;
    const beside = this.#context.measureText(english).width / 2 + size * 0.95 * markerSize;
    // Further out from a larger marker.
    const out = size * 0.6 * (markerSize - 1);
    const spots: [x: number, y: number][] = [
      [x, y + size * 1.15 + out],
      [x, y - size * (both ? 2.15 : 1.15) - out],
      [x + beside, y],
      [x - beside, y],
    ];
    if (besideFirst) spots.unshift(...spots.splice(2));
    for (const [atX, atY] of spots) {
      if (!this.#paintLine(english, atX, atY, 0, size, COLOURS.text, 600)) continue;
      // Even over another name: the two lines belong together.
      if (both) this.#paintLine(welsh, atX, atY + size, 0, size * 0.88, '#c9d3d2', 500, true, true);
      return;
    }
  }

  #paintStreetNames(size: number): void {
    const parts: { street: Street; a: Point; b: Point; length: number }[] = [];
    for (const street of city.streets) {
      for (let i = 1; i < street.points.length; i++) {
        const from = street.points[i - 1];
        const to = street.points[i];
        if (!from || !to) continue;
        const a: Point = [this.#screenX(from[0]), this.#screenY(from[1])];
        const b: Point = [this.#screenX(to[0]), this.#screenY(to[1])];
        const x = (a[0] + b[0]) / 2;
        const y = (a[1] + b[1]) / 2;
        if (x < 0 || y < 0 || x > this.#width || y > this.#height) continue;
        parts.push({ street, a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) });
      }
    }
    parts.sort((p, q) => RANK[p.street.class] - RANK[q.street.class] || q.length - p.length);
    const named = new Set<string>();
    const context = this.#context;
    for (const { street, a, b, length } of parts) {
      const english = [street.number, street.english].filter(Boolean).join(' ');
      if (named.has(english)) continue;
      let text = street.welsh ? `${english} (${street.welsh})` : english;
      context.font = `600 ${String(size)}px ${FONT}`;
      if (context.measureText(text).width > length * 0.92) text = english;
      if (context.measureText(text).width > length * 0.92) continue;
      let angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (angle > Math.PI / 2) angle -= Math.PI;
      if (angle <= -Math.PI / 2) angle += Math.PI;
      const x = (a[0] + b[0]) / 2;
      const y = (a[1] + b[1]) / 2;
      if (this.#paintLine(text, x, y, angle, size, COLOURS.text, 600)) named.add(english);
    }
  }

  /** Returns false, and draws nothing, if another name is in the way. */
  #paintLine(
    text: string,
    x: number,
    y: number,
    angle: number,
    size: number,
    colour: string,
    weight: number,
    italic = false,
    force = false,
  ): boolean {
    const context = this.#context;
    context.font = `${italic ? 'italic ' : ''}${String(weight)} ${String(size)}px ${FONT}`;
    const half = context.measureText(text).width / 2;
    const steps = Math.max(1, Math.ceil(half / (size * 0.5)));
    const own: [number, number, number][] = [];
    for (let i = -steps; i <= steps; i++) {
      const along = (i / steps) * half;
      own.push([x + along * Math.cos(angle), y + along * Math.sin(angle), size * 0.5]);
    }
    const blocked = this.#taken.some((other) =>
      other.some(([ox, oy, room]) =>
        own.some(([px, py, mine]) => Math.hypot(px - ox, py - oy) < room + mine),
      ),
    );
    if (blocked && !force) return false;
    this.#taken.push(own);
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.strokeStyle = COLOURS.outline;
    context.lineWidth = size * 0.36;
    context.strokeText(text, 0, 0);
    context.fillStyle = colour;
    context.fillText(text, 0, 0);
    context.restore();
    return true;
  }

  /** Lists only the kinds of marker that are on the map now. */
  #fillLegend(): void {
    this.#legend.replaceChildren();
    const kinds = new Set<MarkerKind>(['player', 'waypoint', 'landmark']);
    for (const { kind } of readings.markers) kinds.add(kind);
    const line = (label: string, draw: (context: CanvasRenderingContext2D) => void): void => {
      const item = add(this.#legend, 'li');
      const icon = add(item, 'canvas');
      icon.width = 56;
      icon.height = 56;
      icon.setAttribute('aria-hidden', 'true');
      draw(context2d(icon));
      add(item, 'span', '', label);
    };
    for (const kind of kinds) {
      line(markerLabel(kind), (context) => {
        paintMarker(context, kind, 28, 28, 40 / Math.sqrt(markerScale(kind)));
      });
    }
    const stroke = (colour: string, width: number, dash: number[] = []) =>
      (context: CanvasRenderingContext2D): void => {
        for (const [style, extra] of [[COLOURS.casing, 6], [colour, 0]] as const) {
          context.setLineDash(extra ? [] : dash);
          context.strokeStyle = style;
          context.lineWidth = width + extra;
          context.beginPath();
          context.moveTo(2, 28);
          context.lineTo(54, 28);
          context.stroke();
        }
      };
    line('Route', stroke(COLOURS.route, 12));
    if (readings.search) line('Police search', stroke('#56b4e9', 12));
    line('Main road', stroke(COLOURS.motorway, 16));
    line('Street', stroke(COLOURS.street, 12));
    line('No cars', stroke(COLOURS.pedestrian, 10, [12, 7]));
    line('Railway', stroke(COLOURS.rail, 7, [14, 10]));
  }
}

/** Keeps the view, `size` metres across, on the city. Centres the city if it is smaller. */
function keep(middle: number, min: number, max: number, size: number): number {
  if (size >= max - min) return (min + max) / 2;
  return Math.min(max - size / 2, Math.max(min + size / 2, middle));
}

/** The middle of the corners' box: near enough for a name. */
function middleOf(border: readonly Point[]): Point {
  const xs = border.map(([x]) => x);
  const zs = border.map(([, z]) => z);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
}
