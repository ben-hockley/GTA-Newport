/** One vehicle of the traffic: where it is on the lanes, where it is going, and who drives it. */
import type { Vehicle } from '../../engine/vehicles.ts';
import type { Size } from './models.ts';
import type { Track } from './network.ts';
import type { Bay } from './parking.ts';

/** How somebody drives. */
export interface Temper {
  /** Of the speed limit. */
  readonly pace: number;
  /** Seconds that they keep behind others. */
  readonly headway: number;
  /** m/s². */
  readonly pull: number;
  /** 0 is timid and 1 fears nothing. */
  readonly nerve: number;
}

/**
 * `drives` is ordinary traffic. `stopped` stands with its hazard lights on after a crash, `parked` waits in a bay, and
 * `left` has nobody at the wheel, or nobody who can still drive it.
 */
export type Mood = 'drives' | 'stopped' | 'parked' | 'left';

export class Car {
  readonly vehicle: Vehicle;
  readonly size: Size;
  /** Half its length. */
  readonly half: number;
  /** From its middle to the end of whatever it pulls. The same as `half` for all but articulated lorries. */
  readonly back: number;
  readonly temper: Temper;
  /** Spreads the work over the steps. */
  readonly number: number;
  mood: Mood = 'drives';

  /** The lane that it is on and those that it will take next. */
  readonly route: Track[] = [];
  /** Lanes that its rear has not left yet, latest first. */
  readonly tail: Track[] = [];
  /** The paths through junctions that it may drive, with a number that says who was allowed first. */
  readonly leave = new Map<Track, number>();
  /** Metres along the first lane of the route, and m/s. */
  s = 0;
  v = 0;
  /** What the driver wants, in m/s². */
  accel = 0;
  /** The speed that the pedals aim for. */
  aim = 0;
  /** Metres to the right of the lane's middle: planned, how fast that changes, where it should end up, and in truth. */
  side = 0;
  sideSpeed = 0;
  wantedSide = 0;
  offset = 0;
  /** While it changes lanes: the old one, and how far along. */
  from: Track | undefined;
  fromS = 0;

  /** Seconds for which it has stood still, with a reason that will end by itself or without one. */
  still = 0;
  stuck = 0;
  /** Seconds at a line with nothing but other cars in the way. */
  waited = 0;
  /** It could go into the junction, if only there were a gap in the traffic with right of way. */
  starved = false;
  /** Something other than the junction ahead keeps it where it is. */
  blocked = false;
  /** Has stood behind another car for a while, so that nobody needs to wait for it. */
  boxed = false;
  /** A road that was full when it wanted to go there. */
  avoid: Track | undefined;
  /** What it waits for. */
  reason: 'nothing' | 'signal' | 'turn' | 'car' | 'thing' = 'nothing';
  /** Has decided to drive round something on the other side of the road. */
  passing = false;
  /** Seconds left of being in a hurry to get away. */
  panic = 0;
  /** Seconds left to stand after a crash. */
  shaken = 0;
  /** Seconds left of backing out, and how often it has tried. */
  backing = 0;
  tries = 0;
  /** Metres to what it has to drive round, or 0. */
  close = 0;
  /** Seconds of pulling without moving. */
  jammed = 0;
  /** Seconds off its line. */
  lost = 0;
  /** Seconds left of making room for someone behind who sounds the horn. */
  nudged = 0;
  /** Seconds for which it stays where it is, because someone has walked up to the door, and how many it has left for that. */
  wary = 0;
  courage = 6;
  /** Seconds left of swerving away from something, and to which side: 1 is right. */
  dodge = 0;
  dodgeSide = 0;
  /** Seconds left of being pulled out of a jam that the driver could not get out of. */
  freed = 0;
  /** Seconds left of going past something with too little room. */
  squeeze = 0;
  /** Seconds for which something in the road has held it up, on and off. */
  thwarted = 0;
  /** Seconds left of edging forward through people who stand in the way. They step aside. */
  edging = 0;
  /** The parking bay that it is in, or on its way to, and the seconds before it leaves again. Infinity if it stays. */
  bay: Bay | undefined;
  parked = 0;
  /** Change of speed in a crash that has only just begun, in m/s, and the seconds since then. */
  hit = 0;
  hitFor = 0;
  /** Where the district and the hour want it: whether it belongs to the traffic, or only stands in a bay. */
  scenery = false;
  /** Seconds left of the horn, and until it may sound again. */
  horn = 0;
  hush = 0;
  /** Speed over the ground after the last step, to notice crashes. */
  readonly last = { x: 0, z: 0, known: false };
  indicator: 'off' | 'left' | 'right' = 'off';

  constructor(vehicle: Vehicle, size: Size, temper: Temper, number: number) {
    this.vehicle = vehicle;
    this.size = size;
    this.half = size.length / 2;
    this.back = size.back;
    this.temper = temper;
    this.number = number;
  }

  get track(): Track {
    const [track] = this.route;
    if (!track) throw new Error('A car in traffic has no lane');
    return track;
  }

  /** How far along a lane its middle is, or undefined if it has nothing to do with it. Negative before its start. */
  along(track: Track): number | undefined {
    let start = -this.s;
    for (const each of this.route) {
      if (each === track) return -start;
      start += each.length;
    }
    let end = this.s;
    for (const each of this.tail) {
      if (each === track) return each.length + end;
      end += each.length;
    }
    return this.from === track ? this.fromS : undefined;
  }

  /** Whether others may count on it staying in its lane. */
  get loose(): boolean {
    return this.mood !== 'drives' || this.lost > 0.3 || this.backing > 0 || Math.abs(this.offset) > 0.95;
  }
}
