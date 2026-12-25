import { Vector3 } from 'three/webgpu';
import type { System, World } from '../../engine/contracts.ts';
import { effects } from '../../engine/effects.ts';
import { graphics } from '../../engine/graphics.ts';
import { type Lamp, lamps } from '../../engine/lamps.ts';
import { queryGroups } from '../../engine/layers.ts';
import { CastHit, castRay } from '../../engine/physics.ts';
import { SystemOrder, systems } from '../../engine/registry.ts';
import { skyUniforms } from '../sky/shader.ts';
import { currentSky } from '../sky/sky.system.ts';
import { createNoise, seeded } from './noise.ts';
import { air, Particles } from './particles.ts';
import { Sources } from './sources.ts';

const COUNT = 3584;
/** An explosion of this radius, in metres, is drawn at its usual size. */
const USUAL = 8;
/** Seconds, and candela at its brightest. */
const [FLASH, GLARE] = [0.42, 900];
const FLASHES = 3;
const GROUND = queryGroups('static');
const DOWN = { x: 0, y: -1, z: 0 };

/** Draws fire, smoke and what flies about, for `src/engine/effects.ts` and for every explosion. */
class EffectsSystem implements System {
  #world: World | undefined;
  #particles: Particles | undefined;
  #sources: Sources | undefined;
  readonly #eye = new Vector3();
  readonly #hit = new CastHit();
  readonly #flashes: { readonly lamp: Lamp; left: number; strength: number }[] = [];
  #nextFlash = 0;
  #unsubscribe: (() => void) | undefined;

  init(world: World): void {
    this.#world = world;
    const particles = (this.#particles = new Particles(COUNT, createNoise()));
    const sources = (this.#sources = new Sources(particles, seeded(34), this.#eye));
    particles.addTo(world.scene);
    effects.provide(sources);
    for (let i = 0; i < FLASHES; i++) {
      this.#flashes.push({ lamp: lamps.add({ position: [0, -100, 0], colour: '#ffb060', candela: 0, range: 34, angle: 1.5, shadows: false, always: true }), left: 0, strength: 0 });
    }
    this.#unsubscribe = world.events.on('explosion', ({ position, radius }) => {
      const size = radius / USUAL;
      const above = castRay(world.physics, position, DOWN, 8, GROUND, this.#hit);
      const { x, y, z } = position;
      sources.explode(position, size, above ? this.#hit.point.y : y - 4);
      const flash = this.#flashes[this.#nextFlash];
      this.#nextFlash = (this.#nextFlash + 1) % FLASHES;
      if (!flash) return;
      flash.lamp.position.set(x, y + 3.2 * size, z);
      flash.left = FLASH;
      flash.strength = GLARE * size;
    });
  }

  update(dt: number): void {
    const [world, particles, sources] = [this.#world, this.#particles, this.#sources];
    if (!world || !particles || !sources) return;
    world.camera.camera.getWorldPosition(this.#eye);
    sources.quality = world.settings.graphics.preset === 'low' ? 0.6 : 1;
    sources.update(dt);
    if (particles.alive) this.#light();
    particles.update(dt);
    for (const flash of this.#flashes) {
      if (flash.left <= 0) continue;
      flash.left -= dt;
      flash.lamp.candela = flash.strength * Math.max(0, flash.left / FLASH) ** 2;
      if (flash.left <= 0) flash.lamp.position.y = -100;
    }
  }

  /** Smoke is lit by the sun or moon, by the sky and by what the street throws back. */
  #light(): void {
    const sky = currentSky();
    const { cloudLight, hazeSide, hazeAway, ground, cityGlow } = skyUniforms;
    air.sun.value.copy(cloudLight.value);
    if (sky) air.sunlight.value.copy(sky.light.color).multiplyScalar(sky.light.intensity / Math.PI);
    air.sky.value.copy(hazeSide.value).add(hazeAway.value).multiplyScalar(0.42).add(cityGlow.value);
    air.ground.value.copy(ground.value).add(cityGlow.value);
    air.fire.value = graphics.renderer.toneMappingExposure ** -0.65;
  }

  dispose(): void {
    this.#unsubscribe?.();
    effects.provide(undefined);
    this.#particles?.dispose();
    for (const { lamp } of this.#flashes) lamps.remove(lamp);
    this.#flashes.length = 0;
  }
}

// After everything that moves, so that smoke comes from where its car is drawn.
systems.register({ id: 'render/effects', order: SystemOrder.render - 10, create: () => new EffectsSystem() });
