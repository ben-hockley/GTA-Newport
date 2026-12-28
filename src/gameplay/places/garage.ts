/** The four cars in the lock-up, as plain data. A car is either in here or in the streets, never both. */
import type { VehiclePaint, VehicleState, VehicleWear } from '../../engine/vehicles.ts';

export const BAYS = 4;

export interface StoredCar {
  readonly name: string;
  readonly state: VehicleState;
}

/** Too long or too tall for the door, or in the colours of whoever wants it back. */
const REFUSED: ReadonlySet<string> = new Set(['ambulance', 'articulated-lorry', 'box-lorry', 'bus', 'double-decker', 'flatbed', 'police-car', 'trailer']);

/** Whether a garage takes this model in, to keep it or to paint it. */
export const isWelcome = (model: string): boolean => !REFUSED.has(model);

export class CarStore {
  readonly #bays: (StoredCar | undefined)[] = Array.from({ length: BAYS }, () => undefined);

  get bays(): readonly (StoredCar | undefined)[] {
    return this.#bays;
  }

  get isFull(): boolean {
    return this.#bays.every((bay) => bay !== undefined);
  }

  /** Returns false, and keeps nothing, if there is no room. */
  put(car: StoredCar): boolean {
    const free = this.#bays.indexOf(undefined);
    if (free < 0) return false;
    this.#bays[free] = car;
    return true;
  }

  /** It is gone from here once this has returned it. */
  take(bay: number): StoredCar | undefined {
    const car = this.#bays[bay];
    this.#bays[bay] = undefined;
    return car;
  }

  /** To save it. `others` go into the places that are free. */
  read(others: readonly StoredCar[] = []): (StoredCar | null)[] {
    const left = [...others];
    return this.#bays.map((car) => car ?? left.shift() ?? null);
  }

  /** `known` are the models that exist. Whatever makes no sense is left out. */
  restore(data: unknown, known: readonly string[]): void {
    const list: unknown[] = Array.isArray(data) ? data : [];
    for (let i = 0; i < BAYS; i++) this.#bays[i] = readCar(list[i], known);
  }
}

type Loose = Readonly<Record<string, unknown>>;
const loose = (data: unknown): Loose | undefined => (typeof data === 'object' && data !== null ? (data as Loose) : undefined);
const number = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
const list = <T>(value: unknown, is: (item: unknown) => item is T): T[] => (Array.isArray(value) ? value.filter(is) : []);
const isNumber = (item: unknown): item is number => typeof item === 'number' && Number.isFinite(item);
const isText = (item: unknown): item is string => typeof item === 'string';
const isFlag = (item: unknown): item is boolean => typeof item === 'boolean';

function readCar(data: unknown, known: readonly string[]): StoredCar | undefined {
  const car = loose(data);
  const state = loose(car?.state);
  if (!car || !state || !isText(state.model) || !known.includes(state.model) || !isWelcome(state.model)) return undefined;
  const [paint, wear] = [loose(state.paint), loose(state.wear)];
  return {
    name: isText(car.name) ? car.name : state.model,
    state: { model: state.model, paint: paint && readPaint(paint), wear: wear && readWear(wear) },
  };
}

function readPaint({ colour, metallic, dirt, plate, smashed }: Loose): VehiclePaint {
  return { colour: number(colour, 0xa9adb0) & 0xffffff, metallic: number(metallic, 0), dirt: number(dirt, 0.35), plate: number(plate, 0), smashed: list(smashed, isText) };
}

function readWear({ health, soot, dents, panes, lamps, flat, bend, lost, loose: swinging }: Loose): VehicleWear {
  return {
    health: number(health, 1000),
    soot: number(soot, 0),
    dents: list(dents, isNumber),
    panes: Object.fromEntries(Object.entries(loose(panes) ?? {}).filter((entry): entry is [string, number] => isNumber(entry[1]))),
    lamps: list(lamps, isFlag),
    flat: list(flat, isFlag),
    bend: number(bend, 0),
    lost: list(lost, isText),
    loose: list(swinging, isText),
  };
}

/** In a word, for the list. */
export function conditionOf({ wear }: VehicleState): string {
  if (!wear) return 'As good as new';
  const { health, dents, flat, lost } = wear;
  if (flat.includes(true)) return 'Flat tyre';
  if (health < 450) return 'Barely runs';
  if (lost.length > 0) return 'Parts missing';
  if (health < 800) return 'Battered';
  return dents.length > 0 || health < 1000 ? 'Dented' : 'As good as new';
}
