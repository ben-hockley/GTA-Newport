import { color, float, fwidth, max, mix, positionWorld, smoothstep, vec2 } from 'three/tsl';
import {
  BackSide,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicNodeMaterial,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  SpotLight,
  type Texture,
  type WebGPURenderer,
} from 'three/webgpu';

export const LIGHTS = ['neutral', 'noon', 'night'] as const;
export type Light = (typeof LIGHTS)[number];

interface Sky {
  /** Colours at the top, at the horizon and below it. Linear, and may go above 1. */
  zenith: Color;
  horizon: Color;
  ground: Color;
}

const SKIES: Record<Light, Sky> = {
  // Even studio light, for judging colour and surface.
  neutral: {
    zenith: new Color(1.5, 1.5, 1.5),
    horizon: new Color(0.7, 0.7, 0.7),
    ground: new Color(0.16, 0.16, 0.16),
  },
  // Clear midday in Newport: the sun is never very high.
  noon: {
    zenith: new Color(0.36, 0.44, 0.56),
    horizon: new Color(0.8, 0.85, 0.9),
    ground: new Color(0.22, 0.21, 0.19),
  },
  night: {
    zenith: new Color(0.034, 0.036, 0.042),
    horizon: new Color(0.06, 0.06, 0.066),
    ground: new Color(0.03, 0.026, 0.022),
  },
};

function skyScene({ zenith, horizon, ground }: Sky): Scene {
  const height = positionWorld.normalize().y;
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  const above = mix(color(horizon), color(zenith), smoothstep(0, 0.7, height));
  material.colorNode = mix(color(ground), above, smoothstep(-0.04, 0.02, height));
  const scene = new Scene();
  scene.add(new Mesh(new SphereGeometry(50, 48, 32), material));
  return scene;
}

/** Grey ground with a line every metre and a faint one every 10 cm. */
function ground(): Mesh {
  const line = (every: number, width: number) => {
    const p = positionWorld.xz.div(every);
    const distance = p.fract().sub(0.5).abs().oneMinus().sub(0.5).mul(every);
    const blur = fwidth(positionWorld.xz).mul(1.5);
    const strength = vec2(float(width)).add(blur).sub(distance).div(blur).clamp(0, 1);
    // Fades out where the lines are too fine to draw.
    return max(strength.x, strength.y).mul(float(1).sub(max(blur.x, blur.y).div(every * 0.4)).clamp(0, 1));
  };
  const material = new MeshStandardNodeMaterial({ roughness: 0.95 });
  material.colorNode = mix(
    mix(color(0x8d8c88), color(0x7f7e7a), line(0.1, 0.0004)),
    color(0x55544f),
    line(1, 0.003),
  );
  const mesh = new Mesh(new PlaneGeometry(60, 60).rotateX(-Math.PI / 2), material);
  mesh.receiveShadow = true;
  return mesh;
}

/** A 1.8 m pole, about as tall as a person, with a band every 20 cm. */
function measuringPole(): Group {
  const pole = new Group();
  const colours = [0xb5402f, 0xe6e2d8].map((value) => new MeshStandardMaterial({ color: value, roughness: 0.6 }));
  for (let i = 0; i < 9; i++) {
    const band = new Mesh(new CylinderGeometry(0.02, 0.02, 0.2, 16), colours[i % 2]);
    band.position.y = 0.1 + i * 0.2;
    band.castShadow = true;
    band.receiveShadow = true;
    pole.add(band);
  }
  return pole;
}

export interface Stage {
  scene: Scene;
  /** Stands beside the asset for scale. */
  pole: Group;
  setLight(light: Light): void;
  /** Fits the shadows around something with this radius, standing at the origin. */
  fit(radius: number): void;
}

export function createStage(renderer: WebGPURenderer): Stage {
  const scene = new Scene();
  const pole = measuringPole();
  scene.add(ground(), pole);

  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);

  // An orange street lamp overhead and a weak cool light from the other side, such as a shop window.
  const lamp = new SpotLight(0xffb878, 0, 0, 0.9, 0.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.bias = -0.0005;
  const window = new SpotLight(0xdce6ff, 0, 0, 0.7, 1);
  scene.add(lamp, lamp.target, window, window.target);

  const generator = new PMREMGenerator(renderer);
  const environments = new Map<Light, Texture>();
  let size = 1;

  const place = (light: Light): void => {
    // On the camera's side (-z), to one side and above.
    sun.position.set(-0.55, light === 'noon' ? 0.75 : 0.95, -0.6).multiplyScalar(size * 4);
    const { camera } = sun.shadow;
    camera.left = camera.bottom = -size * 1.6;
    camera.right = camera.top = size * 1.6;
    camera.near = size * 0.5;
    camera.far = size * 9;
    camera.updateProjectionMatrix();
    sun.shadow.normalBias = size * 0.002;

    lamp.position.set(-size * 0.9, size * 2.6, -size * 1.1);
    lamp.shadow.normalBias = size * 0.01;
    window.position.set(size * 3, size, -size * 1.5);
    // Light falls off with the square of distance, so this keeps the same brightness at any size.
    lamp.intensity = light === 'night' ? 42 * size ** 2 : 0;
    window.intensity = light === 'night' ? 9 * size ** 2 : 0;
  };

  let current: Light = 'neutral';
  return {
    scene,
    pole,
    setLight(light) {
      current = light;
      let environment = environments.get(light);
      if (!environment) {
        environment = generator.fromScene(skyScene(SKIES[light])).texture;
        environments.set(light, environment);
      }
      scene.environment = environment;
      scene.background = environment;
      scene.backgroundBlurriness = 0.15;
      sun.visible = light !== 'night';
      lamp.visible = window.visible = light === 'night';
      sun.color.set(light === 'noon' ? 0xfff0da : 0xffffff);
      sun.intensity = light === 'noon' ? 5 : 1.4;
      place(light);
    },
    fit(radius) {
      size = Math.max(radius, 0.05);
      place(current);
    },
  };
}
