/// <reference types="vite/client" />
/** What `data/handling/*.json` holds: one file per vehicle, named after its model. */

export interface Axles {
  front: number;
  rear: number;
}

/** Metres, kilograms, newton metres and hertz. Angles are in degrees, because people edit them. */
export interface Handling {
  /** The invented make and model. */
  name: string;
  seats: number;
  mass: number;
  size: { length: number; width: number; height: number };
  /** Height of the underside. What bumps into things starts no lower than `UNDERSIDE` in `vehicle.ts`. */
  clearance: number;
  /** The upper box: where it starts and ends along z, with the front negative, and how high up it begins. */
  cabin: { front: number; rear: number; base: number };
  /** Where the middle of the lower box is along z, if that is not midway between the axles. */
  shift?: number;
  /** A third box that hangs below the lower one, down to `low`: the wheels, legs and guards under a trailer. */
  skirt?: { front: number; rear: number; low: number };
  /**
   * The coupling between the halves of an articulated lorry. `load` is what rests on it, in kilograms. The half that pulls
   * names its `trailer`, another file here, which comes and goes with it. Both files give the same `load`.
   */
  hitch?: { z: number; height: number; load: number; trailer?: string };
  /** Only for motorbikes: how far they lean at most, and how far to the left on their stand, in degrees. See `balance.ts`. */
  bike?: { lean: number; stand: number };
  wheelbase: number;
  /** Distance between the left and right wheels. */
  track: Axles;
  wheelRadius: number;
  /** `frontShare` is the part of the weight that the front wheels carry. */
  centreOfMass: { height: number; frontShare: number };
  suspension: {
    /** How often the body would bob in a second. Lower is softer: 1.1 is a barge, 2 a sports car. */
    frequency: Axles;
    /** Damping on the way up and down. 1 stops all bobbing. */
    bump: number;
    rebound: number;
    /** How far a wheel can rise from its place at rest. */
    travel: number;
    /** Stiffness of the anti-roll bar, as a part of the spring's. More at the rear makes the tail looser. */
    antiRoll: Axles;
    /** 0 leans the most in bends; 1 stays flat. */
    rollCentre: number;
  };
  tyres: {
    /** Friction on dry asphalt at the best slip angle. */
    grip: Axles;
    /** The slip angle with the most grip, in degrees. */
    peakSlip: number;
    /** The part of the grip that is left in a full slide. */
    slide: number;
    /** Grip lost when the load doubles. */
    loadSensitivity: number;
  };
  engine: {
    /** Pairs of rpm and torque, by rising rpm. */
    torque: [rpm: number, torque: number][];
    idle: number;
    redline: number;
    /** kg m². */
    inertia: number;
    /** Torque that holds it back at the redline with no throttle. */
    braking: number;
  };
  gearbox: { gears: number[]; reverse: number; final: number; shiftSeconds: number };
  /** The part of the torque that goes to the front wheels: 1 front-wheel drive, 0 rear-wheel drive. */
  frontDrive: number;
  brakes: {
    /** Of all four wheels together. */
    torque: number;
    frontShare: number;
    /** Of both rear wheels together. */
    handbrake: number;
    antiLock: boolean;
  };
  steering: {
    /** Furthest that the front wheels turn, in degrees. */
    lock: number;
    /** Degrees per second. */
    speed: number;
    /** How far past the best slip angle full steering goes at speed. 1 is just at it. */
    slip: number;
    /** 0 to 1: how much the wheels turn into a slide by themselves. */
    assist: number;
  };
  /** Drag coefficient times frontal area, in m². */
  dragArea: number;
  /** How fast the driver can tilt it in the air, in rad/s². */
  airControl: number;
}

const files = import.meta.glob<Handling>('../../../data/handling/*.json', { eager: true, import: 'default' });

/** By model, which is the file's name. */
export const HANDLING: ReadonlyMap<string, Handling> = new Map(
  Object.entries(files).map(([path, handling]) => [path.replace(/^.*\/|\.json$/g, ''), handling]),
);
