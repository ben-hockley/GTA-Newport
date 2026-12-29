/** Where the cars of a train are: each hangs between its two bogies, which follow the track. */
import { Euler, Quaternion, Vector3 } from 'three/webgpu';
import { InterpolatedTransform } from '../../engine/interpolation.ts';
import { CARS, type CarKind } from './cars.ts';
import type { RailPlace } from './line.ts';
import type { Train } from './train.ts';

const [front, rear]: [RailPlace, RailPlace] = [{ x: 0, y: 0, z: 0, tx: 0, tz: 0 }, { x: 0, y: 0, z: 0, tx: 0, tz: 0 }];
const angles = new Euler(0, 0, 0, 'YXZ');
const [at, turn] = [new Vector3(), new Quaternion()];

/** Turned so that -z points along this. */
export function facing(x: number, y: number, z: number, out: Quaternion): Quaternion {
  return out.setFromEuler(angles.set(Math.atan2(y, Math.hypot(x, z)), Math.atan2(-x, -z), 0));
}

export class Car {
  readonly kind: CarKind;
  /** Metres from the front of the train to its middle. */
  readonly behind: number;
  /** The last car of a passenger train looks back. */
  readonly turned: boolean;
  /** Which of the drawn copies of its kind it is. */
  readonly copy: number;
  readonly place = new InterpolatedTransform();
  readonly bogies = [new InterpolatedTransform(), new InterpolatedTransform()] as const;
  /** Metres a second in the world, after the latest step. */
  readonly velocity = new Vector3();
  #fresh = true;

  constructor(kind: CarKind, behind: number, turned: boolean, copy: number) {
    this.kind = kind;
    this.behind = behind;
    this.turned = turned;
    this.copy = copy;
  }

  /** Call in every fixed step, once the train has moved. */
  follow(train: Train, dt: number): void {
    const { bogies } = CARS[this.kind];
    const ahead = train.journey.way * (this.turned ? -1 : 1);
    train.path.at(train.along(this.behind - bogies * (this.turned ? -1 : 1)), front);
    train.path.at(train.along(this.behind + bogies * (this.turned ? -1 : 1)), rear);
    for (const [i, spot] of [front, rear].entries()) {
      facing(spot.tx * ahead, 0, spot.tz * ahead, turn);
      const bogie = this.bogies[i];
      if (this.#fresh) bogie?.snap(spot, turn);
      else bogie?.record(spot, turn);
    }
    at.set((front.x + rear.x) / 2, (front.y + rear.y) / 2, (front.z + rear.z) / 2);
    facing(front.x - rear.x, front.y - rear.y, front.z - rear.z, turn);
    if (this.#fresh) this.place.snap(at, turn);
    else {
      this.velocity.subVectors(at, this.place.position).divideScalar(dt);
      this.place.record(at, turn);
    }
    this.#fresh = false;
  }
}

/** The cars of a train, from its front. `copies` hands out numbers for each kind. */
export function carsOf(train: Train, copies: (kind: CarKind) => number): Car[] {
  let behind = 0;
  return train.cars.map((kind, i) => {
    const { pitch } = CARS[kind];
    behind += pitch;
    return new Car(kind, behind - pitch / 2, kind === 'cab' && i > 0, copies(kind));
  });
}
