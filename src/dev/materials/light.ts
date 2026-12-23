import { color, mix, positionWorld, smoothstep } from 'three/tsl';
import {
  BackSide,
  Color,
  DirectionalLight,
  FogExp2,
  Mesh,
  MeshBasicNodeMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Vector3,
  type WebGPURenderer,
} from 'three/webgpu';

export const LIGHTS = ['noon', 'overcast', 'dusk'] as const;
export type Light = (typeof LIGHTS)[number];

interface Sky {
  /** Linear, and may go above 1. */
  zenith: Color;
  horizon: Color;
  ground: Color;
  sun: Color;
  sunFrom: Vector3;
  haze: number;
  exposure: number;
}

/** Stand-ins for the real sky (#15) and lighting (#16), close enough to judge materials by. */
const SKIES: Record<Light, Sky> = {
  noon: {
    zenith: new Color(0.42, 0.56, 0.78),
    horizon: new Color(0.95, 1, 1.05),
    ground: new Color(0.24, 0.23, 0.21),
    sun: new Color(4.1, 3.75, 3.2),
    sunFrom: new Vector3(-0.55, 0.75, 0.6),
    haze: 0.0035,
    exposure: 0.85,
  },
  overcast: {
    zenith: new Color(1.15, 1.2, 1.27),
    horizon: new Color(0.78, 0.82, 0.86),
    ground: new Color(0.2, 0.2, 0.19),
    sun: new Color(0.45, 0.45, 0.45),
    sunFrom: new Vector3(-0.3, 0.9, 0.4),
    haze: 0.007,
    exposure: 1,
  },
  dusk: {
    zenith: new Color(0.13, 0.17, 0.28),
    horizon: new Color(0.62, 0.44, 0.33),
    ground: new Color(0.08, 0.07, 0.07),
    sun: new Color(2.1, 1.05, 0.5),
    sunFrom: new Vector3(-0.85, 0.24, 0.55),
    haze: 0.005,
    exposure: 1.5,
  },
};

export interface Lighting {
  /** `skyline` is how high the buildings opposite reach, as the sine of the angle. */
  set(light: Light, skyline?: number): void;
  /** Points the shadows at a place, over an area this many metres wide. */
  aim(at: Vector3, width: number): void;
}

export function createLighting(renderer: WebGPURenderer, scene: Scene): Lighting {
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const fog = new FogExp2(0xffffff, 0);
  scene.fog = fog;
  const generator = new PMREMGenerator(renderer);
  let current: Light = 'noon';
  let width = 20;

  const place = (): void => {
    sun.position.copy(SKIES[current].sunFrom).normalize().multiplyScalar(width * 2).add(sun.target.position);
    const { camera } = sun.shadow;
    camera.left = camera.bottom = -width / 2;
    camera.right = camera.top = width / 2;
    camera.near = 1;
    camera.far = width * 4;
    camera.updateProjectionMatrix();
  };

  return {
    set(light, skyline = 0) {
      current = light;
      const sky = SKIES[light];
      const height = positionWorld.normalize().y;
      const material = new MeshBasicNodeMaterial({ side: BackSide });
      const above = mix(color(sky.horizon), color(sky.zenith), smoothstep(0, 0.7, height));
      material.colorNode = mix(color(sky.ground), above, smoothstep(-0.04, 0.02, height));
      const dome = new Scene();
      dome.add(new Mesh(new SphereGeometry(50, 48, 32), material));
      scene.background = scene.environment = generator.fromScene(dome).texture;
      if (skyline > 0) {
        // Seen only in reflections and shade: without it, a wet street mirrors open sky.
        const buildings = color(sky.horizon).mul(0.22);
        material.colorNode = mix(material.colorNode, buildings, smoothstep(skyline + 0.12, skyline, height).mul(smoothstep(-0.02, 0, height)));
        material.needsUpdate = true;
        scene.environment = generator.fromScene(dome).texture;
      }
      scene.backgroundBlurriness = 0.2;
      sun.color.copy(sky.sun);
      fog.color.copy(sky.horizon).multiplyScalar(0.85);
      fog.density = sky.haze;
      renderer.toneMappingExposure = sky.exposure;
      place();
    },
    aim(at, size) {
      sun.target.position.copy(at);
      width = size;
      place();
    },
  };
}
