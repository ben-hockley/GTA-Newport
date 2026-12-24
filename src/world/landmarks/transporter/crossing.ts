/**
 * How the gondola runs: when it leaves, how it moves and when its gates open. Numbers only, so that it can be tested.
 *
 * By day it goes to and fro by itself. At night it waits until somebody rings for it or uses the desk on board.
 */
import { TOWER } from './frame.ts';

/** -1 at the west bank, 1 at the east bank. */
export type Bank = -1 | 1;

/** Hours. */
const FIRST = 5.5;
const LAST = 23;
/** Metres per second, and per second squared. */
const FASTEST = 3;
const PUSH = 0.3;
/** Seconds that it waits at a bank, and with the player on board. */
const WAIT = 35;
const WAIT_ABOARD = 9;
const GATES = 3;
/** Stopped in the middle, it goes on by itself after this long. */
const REST = 45;

export interface Riders {
  /** The player is on the gondola. */
  readonly aboard: boolean;
  /** Somebody stands where the gates close. */
  readonly blocked: boolean;
}

export class Crossing {
  /** From the middle of the river to the middle of the gondola. */
  x = -TOWER;
  speed = 0;
  /** 0 with the gates shut, 1 with them open. */
  gate = 1;
  /** Where it lies, or where it is going. */
  bank: Bank = -1;
  /** On its way, gates and all. */
  leaving = false;
  /** Somebody has pulled the lever on the way. */
  halted = false;
  /** Runs when the bell rings. */
  onBell: (() => void) | undefined;
  #hours = 12;
  #left = WAIT;
  #called = false;

  get docked(): boolean {
    return this.x === this.bank * TOWER;
  }

  /** The timetable runs. */
  get running(): boolean {
    return this.#hours >= FIRST && this.#hours < LAST;
  }

  set hours(value: number) {
    this.#hours = value;
  }

  /** Whether ringing at a landing changes anything: not if it lies there, comes there or has heard the bell already. */
  canCall(from: Bank): boolean {
    return this.bank !== from && !this.#called;
  }

  /** Somebody rings at a landing. It comes at once, or straight back if it is on its way to the other one. */
  call(from: Bank): void {
    if (!this.canCall(from)) return;
    this.onBell?.();
    this.#called = true;
    if (this.docked) this.#left = Math.min(this.#left, 3);
  }

  /** The lever on board: sends it off, stops it and lets it go on. */
  pull(): void {
    if (this.docked && !this.leaving) {
      this.#called = true;
      this.#left = 0;
    } else if (!this.docked) {
      this.halted = !this.halted;
      this.#left = REST;
    }
  }

  step(dt: number, { aboard, blocked }: Riders): void {
    if (this.docked && !this.leaving) {
      this.gate = Math.min(1, this.gate + dt / GATES);
      if (aboard) this.#left = Math.min(this.#left, WAIT_ABOARD);
      if (this.gate === 1 && (this.running || this.#called)) this.#left -= dt;
      if (this.#left > 0 || blocked) return;
      this.leaving = true;
      this.#called = false;
      this.onBell?.();
    }
    if (this.docked) {
      if (blocked && this.gate > 0) {
        // Somebody has stepped in between.
        this.leaving = false;
        this.#called = true;
        this.#left = 3;
        return;
      }
      this.gate = Math.max(0, this.gate - dt / GATES);
      if (this.gate > 0) return;
      this.bank = this.bank === 1 ? -1 : 1;
    }
    this.#move(dt);
  }

  #move(dt: number): void {
    if (this.halted) {
      this.speed = Math.max(0, this.speed - PUSH * 2 * dt);
      this.#left -= dt;
      if (this.#left <= 0) this.halted = false;
    } else {
      const left = Math.abs(this.bank * TOWER - this.x);
      // As fast as it can still stop from.
      const most = Math.min(FASTEST, Math.sqrt(2 * PUSH * left) + 0.01);
      this.speed = Math.min(most, this.speed + PUSH * dt);
      if (left <= this.speed * dt + 0.001) {
        this.x = this.bank * TOWER;
        this.speed = 0;
        this.leaving = false;
        this.#left = this.#called ? 6 : WAIT;
        this.onBell?.();
        return;
      }
    }
    this.x += this.bank * this.speed * dt;
  }
}
