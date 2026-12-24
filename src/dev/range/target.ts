/** Someone to shoot at, until there are pedestrians. They stand still, fall over, and get up again. */
import RAPIER, { type RigidBody } from '@dimforge/rapier3d-compat';
import type { CharacterAnimator } from '../../characters/animation/animator.ts';
import type { Damageable, DamageHit, World } from '../../engine/contracts.ts';
import { collisionGroups } from '../../engine/layers.ts';

const HEALTH = 100;
/** Seconds on the ground. */
const LIES = 4;
/** As much as #33 may use one day. */
const PARTS = { head: 4, torso: 1, arm: 0.6, leg: 0.7 } as const;

export class Target implements Damageable {
  readonly maxHealth = HEALTH;
  health = HEALTH;
  readonly #animator: CharacterAnimator;
  readonly #body: RigidBody;
  #down = 0;

  constructor(world: World, animator: CharacterAnimator, x: number, z: number) {
    this.#animator = animator;
    const entity = world.createEntity();
    this.#body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, 0, z));
    this.#body.userData = { entity };
    world.physics.createCollider(RAPIER.ColliderDesc.capsule(0.6, 0.3).setTranslation(0, 0.9, 0).setCollisionGroups(collisionGroups('characters')), this.#body);
    world.attach(entity, 'damageable', this);
  }

  applyDamage({ amount, bodyPart }: Readonly<DamageHit>): void {
    if (this.health <= 0) return;
    this.health = Math.max(0, this.health - amount * PARTS[bodyPart ?? 'torso']);
    if (this.health > 0) {
      this.#animator.play('stagger', { over: 'added', strength: 0.4 });
      return;
    }
    this.#animator.play('death-back', { hold: true });
    this.#body.setEnabled(false);
    this.#down = LIES;
  }

  update(dt: number): void {
    if (this.#down <= 0) return;
    this.#down -= dt;
    if (this.#down > 0) return;
    this.#animator.stop();
    this.#body.setEnabled(true);
    this.health = HEALTH;
  }
}
