import type { InputState, Medal } from '../../engine/contracts.ts';
import { bounds } from '../../../tools/map/geometry.ts';
import { placeName } from '../../../tools/map/names.ts';
import { add, Text } from '../dom.ts';
import { distance } from '../format.ts';
import { context2d } from '../hud/minimap.ts';
import { readings } from '../hud/readings.ts';
import { city, type Name, type Point, type Street } from '../map/city.ts';
import { markerLabel, markerScale, MEDALS, paintMarker, type MarkerKind } from '../map/markers.ts';
import { COLOURS, paintCity, paintRoute, paintSearch, trace } from '../map/paint.ts';
import { closestTarget, type Target, targetsOf } from '../map/targets.ts';
import type { Guide } from '../nav/guide.ts';
import { PlaceCard } from './card.ts';

/** Zoom limits in CSS pixels to the metre. The lower one also shrinks to fit the whole city. */
const MAX_SCALE = 5;
const START_SCALE = 1.1;
const ZOOM_STEP = 1.25;
/** Moving further than this turns a click into a drag, in pixels. */
const DRAG = 5;
/** The mouse this close to a marker means the marker, in pixels. */
const SNAP = 16;
/** The same for the crosshair. No marker lies between two steps of the arrow keys. */
const AIM_SNAP = 44;
/** Pixels that an arrow key moves the map. */
const KEY_STEP = 60;
/** Milliseconds that a card stays when the mouse has left its marker, so that it can cross to the card, and before the card of another marker takes over. */
const LINGER = 350;
const SWITCH = 160;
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
  readonly #card: PlaceCard;
  #targets: readonly Target[] = [];
  /** The one whose card is open. */
  #shown: Target | undefined;
  /** What the card changes to when the timer runs out. */
  #pending: { readonly target: Target | undefined; readonly timer: number } | undefined;
  /** Where the mouse is on the map, in pixels. */
  #mouse: { readonly x: number; readonly y: number } | undefined;
  /** What the keyboard or gamepad points at, in world metres. Missing while the mouse is in use. */
  #aim: { x: number; z: number } | undefined;
  /** The button that chooses what the crosshair is on. */
  #key = '';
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
      `Map of ${placeName('Newport')}. Arrow keys move it, plus and minus zoom, Enter sets the place in the middle as your destination.`,
    );
    this.#context = context2d(this.#canvas);
    this.#card = new PlaceCard(frame, () => {
      if (this.#shown) this.#toggle(this.#shown);
      this.#canvas.focus();
    });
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
        this.#zoomIn(factor);
      }).setAttribute('aria-label', name);
    };
    zoom('+', 'Zoom in', ZOOM_STEP);
    zoom('−', 'Zoom out', 1 / ZOOM_STEP);
    button('Find me', () => {
      this.#aim = undefined;
      this.#show(undefined);
      this.#look(this.#player.x, this.#player.z);
    });
    this.#remove = button('Remove waypoint', () => {
      guide.clear();
      this.#changed();
      this.#canvas.focus();
    });

    add(side, 'p', 'ui-note', 'Drag to move, scroll to zoom, point at a marker to see what it is');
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
        this.#aim = undefined;
        this.#look(place.x, place.z);
        this.#setWaypoint([place.x, place.z]);
        this.#show(this.#targets.find(({ kind, x, z }) => kind === 'landmark' && x === place.x && z === place.z));
      });
    }

    this.#listen(frame);
    this.#resizes = new ResizeObserver(() => {
      this.#resize();
    });
    this.#resizes.observe(this.#canvas);
  }

  open(player: PlayerPlace): void {
    this.#player = player;
    this.#targets = targetsOf(city.landmarks, readings.markers);
    this.#aim = undefined;
    this.#mouse = undefined;
    this.#show(undefined);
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
      this.#key = 'A';
      this.#steer((x * STICK_SPEED * dt) / this.#scale, (-y * STICK_SPEED * dt) / this.#scale);
    }
    const zoom = input.axis('accelerate') - input.axis('brake');
    if (zoom !== 0) this.#zoomIn(Math.exp(zoom * 2 * dt));
    if (this.#dirty) this.#paint();
  }

  /** What the open card or the crosshair is about becomes the destination, or stops being it. `key` is the button that was pressed. */
  chooseMiddle(key = 'A'): void {
    this.#key = key;
    if (this.#shown?.fixed) {
      this.#toggle(this.#shown);
      return;
    }
    this.#aim ??= { x: this.#x, z: this.#z };
    this.#choose(this.#screenX(this.#aim.x), this.#screenY(this.#aim.z), AIM_SNAP);
  }

  dispose(): void {
    this.#cancel();
    this.#resizes.disconnect();
  }

  // --- Input -----------------------------------------------------------------------------------

  #listen(frame: HTMLElement): void {
    const canvas = this.#canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      this.#drag = { x: event.offsetX, y: event.offsetY, moved: false };
    });
    canvas.addEventListener('pointermove', (event) => {
      const { offsetX: x, offsetY: y } = event;
      // Browsers repeat the last position when the page changes under a mouse that lies still.
      if (this.#mouse?.x === x && this.#mouse.y === y) return;
      const wasAiming = this.#aim !== undefined && this.#mouse === undefined;
      this.#mouse = { x, y };
      // The first position after the map opens or the mouse comes back is no movement either.
      if (wasAiming && event.movementX === 0 && event.movementY === 0) return;
      if (this.#aim) {
        this.#aim = undefined;
        this.#dirty = true;
      }
      const drag = this.#drag;
      if (!drag) {
        this.#hover();
        return;
      }
      const dx = event.offsetX - drag.x;
      const dy = event.offsetY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG) return;
      drag.moved = true;
      this.#show(undefined);
      drag.x = event.offsetX;
      drag.y = event.offsetY;
      this.#move(-dx / this.#scale, -dy / this.#scale);
    });
    canvas.addEventListener('pointerup', (event) => {
      const drag = this.#drag;
      this.#drag = undefined;
      if (!drag) return;
      this.#mouse = { x: event.offsetX, y: event.offsetY };
      if (drag.moved) this.#hover();
      else this.#choose(event.offsetX, event.offsetY, this.#snap);
    });
    canvas.addEventListener('pointerleave', () => {
      this.#mouse = undefined;
      if (!this.#aim) this.#later(undefined);
    });
    this.#card.element.addEventListener('pointerenter', () => {
      this.#cancel();
    });
    this.#card.element.addEventListener('pointerleave', () => {
      if (!this.#aim) this.#later(undefined);
    });
    canvas.addEventListener('pointercancel', () => {
      this.#drag = undefined;
    });
    frame.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        const factor = Math.exp(-event.deltaY * 0.0016);
        if (event.target === canvas) {
          this.#aim = undefined;
          this.#zoom(factor, event.offsetX, event.offsetY);
          if (!this.#drag) this.#hover();
        } else if (this.#shown) {
          // Over the card, which stays beside its marker.
          this.#zoom(factor, this.#screenX(this.#shown.x), this.#screenY(this.#shown.z));
        }
      },
      { passive: false },
    );
    canvas.addEventListener('keydown', (event) => {
      const step = KEY_STEP / this.#scale;
      this.#key = 'Enter';
      if (event.code === 'ArrowLeft' || event.code === 'KeyA') this.#steer(-step, 0);
      else if (event.code === 'ArrowRight' || event.code === 'KeyD') this.#steer(step, 0);
      else if (event.code === 'ArrowUp' || event.code === 'KeyW') this.#steer(0, -step);
      else if (event.code === 'ArrowDown' || event.code === 'KeyS') this.#steer(0, step);
      else if (event.key === '+' || event.key === '=') this.#zoomIn(ZOOM_STEP);
      else if (event.key === '-') this.#zoomIn(1 / ZOOM_STEP);
      else if (event.code === 'Enter' || event.code === 'Space') this.chooseMiddle('Enter');
      else return;
      event.preventDefault();
    });
  }

  /** The marker within `reach` pixels of x, y, or else the waypoint there, or else the spot itself. */
  #choose(x: number, y: number, reach: number): void {
    const { waypoint } = this.#guide;
    const away = waypoint ? Math.hypot(this.#screenX(waypoint[0]) - x, this.#screenY(waypoint[1]) - y) : Infinity;
    const target = this.#targetAt(x, y, Math.min(reach, away));
    if (target?.fixed) {
      this.#show(target);
      this.#toggle(target);
      return;
    }
    if (away < SNAP) {
      this.#guide.clear();
      this.#changed();
      return;
    }
    const point: Point = [this.#worldX(x), this.#worldZ(y)];
    const outside =
      point[0] < bounds.minX ||
      point[0] > bounds.maxX ||
      point[1] < bounds.minZ ||
      point[1] > bounds.maxZ;
    if (!outside) this.#setWaypoint(point);
  }

  #toggle(target: Target): void {
    if (this.#isWaypoint(target)) {
      this.#guide.clear();
      this.#changed();
    } else {
      this.#setWaypoint([target.x, target.z], target.door);
    }
  }

  #isWaypoint({ x, z }: Target): boolean {
    const { waypoint } = this.#guide;
    return waypoint?.[0] === x && waypoint[1] === z;
  }

  #setWaypoint(point: Point, door = false): void {
    this.#guide.setWaypoint(point, this.#player.x, this.#player.z, door);
    this.#changed();
  }

  #changed(): void {
    const { route, distance: metres, waypoint } = this.#guide;
    const place = this.#targets.find((target) => target.fixed && this.#isWaypoint(target));
    const set = place ? `Going to ${place.name}` : 'Waypoint set';
    this.#status.set(waypoint ? (route ? `${set}, ${distance(metres)} by road` : set) : 'Click the map to set a waypoint');
    this.#remove.disabled = !waypoint;
    this.#dirty = true;
    this.#fillCard();
  }

  // --- The card --------------------------------------------------------------------------------

  /** How close the mouse must be to a marker, which grows with the text. */
  get #snap(): number {
    return Math.max(SNAP, this.#text * 0.9);
  }

  #targetAt(x: number, y: number, reach: number): Target | undefined {
    return closestTarget(this.#targets, this.#worldX(x), this.#worldZ(y), reach / this.#scale);
  }

  /** Opens the card of the marker under the mouse. */
  #hover(): void {
    if (!this.#mouse) return;
    const target = this.#targetAt(this.#mouse.x, this.#mouse.y, this.#snap);
    if (target === this.#shown) this.#cancel();
    else if (this.#shown) this.#later(target);
    else this.#show(target);
  }

  #later(target: Target | undefined): void {
    if (this.#pending && this.#pending.target === target) return;
    this.#cancel();
    const timer = window.setTimeout(() => {
      this.#show(target);
    }, target ? SWITCH : LINGER);
    this.#pending = { target, timer };
  }

  #cancel(): void {
    if (this.#pending) window.clearTimeout(this.#pending.timer);
    this.#pending = undefined;
  }

  /** Opens the card at once. Undefined closes it. */
  #show(target: Target | undefined): void {
    this.#cancel();
    if (target === this.#shown) return;
    this.#shown = target;
    this.#dirty = true;
    this.#fillCard();
  }

  #fillCard(): void {
    const target = this.#shown;
    if (target) {
      this.#card.show(target, this.#isWaypoint(target), this.#aim ? this.#key : '');
      return;
    }
    // A hidden button would lose the keyboard.
    if (this.#card.element.contains(document.activeElement)) this.#canvas.focus();
    this.#card.hide();
  }

  /** Moves the crosshair, and the map with it as far as it goes. */
  #steer(dx: number, dz: number): void {
    const { x, z } = this.#aim ?? { x: this.#x, z: this.#z };
    this.#aim = {
      x: Math.min(bounds.maxX, Math.max(bounds.minX, x + dx)),
      z: Math.min(bounds.maxZ, Math.max(bounds.minZ, z + dz)),
    };
    this.#look(this.#aim.x, this.#aim.z);
    this.#showAim();
  }

  #showAim(): void {
    if (!this.#aim) return;
    this.#show(closestTarget(this.#targets, this.#aim.x, this.#aim.z, AIM_SNAP / this.#scale));
  }

  // --- View ------------------------------------------------------------------------------------

  #screenX(x: number): number {
    return (x - this.#x) * this.#scale + this.#width / 2;
  }

  #screenY(z: number): number {
    return (z - this.#z) * this.#scale + this.#height / 2;
  }

  #worldX(x: number): number {
    return this.#x + (x - this.#width / 2) / this.#scale;
  }

  #worldZ(y: number): number {
    return this.#z + (y - this.#height / 2) / this.#scale;
  }

  #look(x: number, z: number): void {
    this.#x = keep(x, bounds.minX, bounds.maxX, this.#width / this.#scale);
    this.#z = keep(z, bounds.minZ, bounds.maxZ, this.#height / this.#scale);
    this.#dirty = true;
  }

  #move(dx: number, dz: number): void {
    this.#look(this.#x + dx, this.#z + dz);
  }

  /** Around the crosshair, or without one the middle. */
  #zoomIn(factor: number): void {
    this.#zoom(factor, this.#width / 2, this.#height / 2);
    if (!this.#aim) return;
    this.#look(this.#aim.x, this.#aim.z);
    this.#showAim();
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

    const marker = (kind: MarkerKind, wx: number, wz: number, size: number, angle = 0, medal?: Medal): void => {
      const at = [this.#screenX(wx) * ratio, this.#screenY(wz) * ratio] as const;
      paintMarker(context, kind, ...at, (size / 18) * this.#text * ratio, angle, medal);
    };
    for (const place of city.landmarks) {
      // The waypoint's pin would half cover it.
      const chosen = waypoint?.[0] === place.x && waypoint[1] === place.z;
      if (!chosen) marker('landmark', place.x, place.z, 20);
    }
    this.#paintNames(ratio);
    for (const { kind, position, medal } of readings.markers) marker(kind, position.x, position.z, 22, 0, medal);
    const player = this.#player;
    marker('player', player.x, player.z, 26, player.facing);
    // The pin's tip marks the spot.
    if (waypoint) marker('waypoint', waypoint[0], waypoint[1] - 14 / this.#scale, 28);
    this.#paintShown(ratio, marker);
    if (this.#aim) this.#paintCrosshair(ratio, this.#screenX(this.#aim.x), this.#screenY(this.#aim.z));
  }

  /** The marker of the open card stands out, and the card follows it. */
  #paintShown(ratio: number, marker: (kind: MarkerKind, x: number, z: number, size: number, angle?: number, medal?: Medal) => void): void {
    const target = this.#shown;
    if (!target) return;
    const [x, y] = [this.#screenX(target.x), this.#screenY(target.z)];
    if (x < 0 || y < 0 || x > this.#width || y > this.#height) {
      this.#show(undefined);
      return;
    }
    const context = this.#context;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.beginPath();
    context.arc(x, y, this.#text * 1.15, 0, 2 * Math.PI);
    context.fillStyle = COLOURS.outline;
    context.fill();
    context.strokeStyle = COLOURS.text;
    context.lineWidth = this.#text * 0.14;
    context.stroke();
    marker(target.kind, target.x, target.z, 26 / Math.sqrt(markerScale(target.kind)), 0, target.medal);
    // The pin moves up on to the ring, to leave the marker in view.
    if (this.#isWaypoint(target)) marker('waypoint', target.x, target.z - (this.#text * 1.9) / this.#scale, 28);
    // Above the credit at the bottom.
    this.#card.place(x, y, { width: this.#width, height: this.#height - this.#text * 1.4 }, this.#text * 1.7);
  }

  #paintCrosshair(ratio: number, x: number, y: number): void {
    const context = this.#context;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const [near, far] = [this.#text * 0.35, this.#text * 0.95];
    context.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      context.moveTo(x + dx * near, y + dy * near);
      context.lineTo(x + dx * far, y + dy * far);
    }
    context.lineCap = 'round';
    for (const [colour, width] of [[COLOURS.outline, 0.36], [COLOURS.text, 0.14]] as const) {
      context.strokeStyle = colour;
      context.lineWidth = this.#text * width;
      context.stroke();
    }
    context.lineCap = 'butt';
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
    // The open card says the name of its own marker.
    const isShown = (x: number, z: number): boolean => this.#shown?.x === x && this.#shown.z === z;
    for (const place of city.landmarks) {
      if (!isShown(place.x, place.z)) this.#paintPlace(place, this.#screenX(place.x), this.#screenY(place.z), size);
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
        if (isShown(position.x, position.z)) continue;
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
    const beside = this.#context.measureText(english).width / 2 + size * (1.2 * markerSize - 0.25);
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
    if (readings.markers.some(({ medal }) => medal)) {
      for (const { label, colour } of Object.values(MEDALS)) {
        line(label, (context) => {
          context.beginPath();
          context.arc(28, 28, 15, 0, 2 * Math.PI);
          context.lineWidth = 8;
          context.strokeStyle = COLOURS.outline;
          context.stroke();
          context.fillStyle = colour;
          context.fill();
        });
      }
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
