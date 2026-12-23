/** Walks the player about the review page. A stand-in for #21, with no walls. */
import { type Group, MathUtils, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import type { CharacterAnimator, Stance } from '../../characters/animation/animator.ts';
import { Actor } from './scenes.ts';

const HELD = ['none', 'pistol', 'rifle', 'fists'] as const satisfies readonly Stance[];

export class Controls {
  readonly #actor: Actor;
  readonly #camera: PerspectiveCamera;
  readonly #keys = new Set<string>();
  readonly #props: Partial<Record<Stance, Group>> = {};
  #yaw = 0;
  #pitch = -0.12;
  #aiming = false;
  #punch = false;

  constructor(canvas: HTMLCanvasElement, animator: CharacterAnimator, camera: PerspectiveCamera, prop: (kind: 'pistol' | 'rifle') => Group) {
    this.#actor = new Actor(animator);
    this.#actor.course = true;
    this.#camera = camera;
    for (const kind of ['pistol', 'rifle'] as const) {
      const held = prop(kind);
      held.visible = false;
      animator.grip(kind).add(held);
      this.#props[kind] = held;
    }
    window.addEventListener('keydown', (event) => {
      if (event.target instanceof HTMLSelectElement) return;
      event.preventDefault();
      if (!event.repeat) this.#press(event.code);
      this.#keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => this.#keys.delete(event.code));
    window.addEventListener('blur', () => {
      this.#keys.clear();
    });
    canvas.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });
    canvas.addEventListener('pointerdown', (event) => {
      if (document.pointerLockElement !== canvas) void canvas.requestPointerLock();
      else if (event.button === 0) this.#use();
      if (event.button === 2) this.#aiming = true;
    });
    window.addEventListener('pointerup', (event) => {
      if (event.button === 2) this.#aiming = false;
    });
    window.addEventListener('pointermove', (event) => {
      if (document.pointerLockElement !== canvas) return;
      this.#yaw -= event.movementX * 0.0025;
      this.#pitch = MathUtils.clamp(this.#pitch - event.movementY * 0.0025, -1.1, 0.8);
    });
  }

  #press(code: string): void {
    const { animator } = this.#actor;
    const stance = HELD[Number(code.replace('Digit', '')) - 1];
    if (stance) {
      animator.stance = stance;
      for (const [kind, prop] of Object.entries(this.#props)) prop.visible = kind === stance;
    } else if (code === 'Space' && animator.mode === 'ground') this.#actor.jump();
    else if (code === 'KeyQ' && animator.mode === 'ground') {
      this.#actor.speed = 0;
      animator.turn(Math.PI);
    } else if (code === 'KeyR' && animator.stance === 'pistol') animator.play('pistol-reload', { over: 'arms' });
    else if (code === 'KeyR' && animator.stance === 'rifle') animator.play('rifle-reload', { over: 'upper' });
    else if (code === 'KeyT') {
      if (animator.isPlaying('phone-talk')) animator.stop('layer');
      else animator.play('phone-talk', { over: 'upper' });
    } else if (code === 'KeyG') animator.play('hit-shoulder', { over: 'added', strength: 0.5, rate: 1.5 });
    else if (code === 'KeyX') animator.play('knocked-down', { hold: false });
  }

  #use(): void {
    const { animator } = this.#actor;
    if (animator.stance === 'pistol') animator.play('pistol-fire', { over: 'added' });
    else if (animator.stance === 'rifle') animator.play('rifle-fire', { over: 'added' });
    else {
      this.#punch = !this.#punch;
      animator.stance = 'fists';
      animator.play(this.#punch ? 'punch-left' : 'punch-right', { rate: 1.3, blend: 0.15 });
    }
  }

  update(dt: number): string {
    const actor = this.#actor;
    const { animator } = actor;
    const key = (code: string): number => (this.#keys.has(code) ? 1 : 0);
    const ahead = key('KeyW') - key('KeyS');
    const right = key('KeyD') - key('KeyA');
    const moving = ahead !== 0 || right !== 0;
    const armed = animator.stance === 'pistol' || animator.stance === 'rifle';
    animator.crouched = key('ControlLeft') > 0;
    animator.aim.active = armed && this.#aiming;
    const fast = key('ShiftLeft') > 0;
    const top = animator.crouched ? 1.4 : fast ? 5.8 : armed ? 2 : 1.7;

    if (animator.moves) actor.wanted = actor.speed = actor.side = 0;
    else if (animator.aim.active) {
      actor.heading = this.#yaw;
      actor.wanted = ahead * top;
      actor.side = right * top;
      animator.aim.pitch = this.#pitch;
    } else {
      actor.side = 0;
      actor.wanted = moving ? top : 0;
      if (moving) {
        const to = this.#yaw + Math.atan2(-right, ahead);
        const off = Math.atan2(Math.sin(to - actor.heading), Math.cos(to - actor.heading));
        actor.heading += MathUtils.clamp(off, -9 * dt, 9 * dt);
      }
    }
    actor.change = actor.wanted > actor.speed ? 7 : 10;
    actor.step(dt);

    const { position } = animator.object;
    const back = new Vector3(0.45, 0, 3.2).applyAxisAngle(new Vector3(1, 0, 0), this.#pitch).applyAxisAngle(new Vector3(0, 1, 0), this.#yaw);
    this.#camera.position.copy(position).add(back).add(new Vector3(0, 1.5, 0));
    this.#camera.position.y = Math.max(0.2, this.#camera.position.y);
    this.#camera.rotation.set(this.#pitch, this.#yaw, 0, 'YXZ');
    const { state, clip } = animator.playing;
    return `${state}: ${clip}, ${actor.speed.toFixed(1)} m/s`;
  }
}
