import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { DirectionalLight, type Scene } from 'three/webgpu';

/** How far the sun's shadows reach, in metres. From docs/decisions/001-renderer.md, as is the rest here. */
const REACH = 220;

/**
 * Gives the sun the shadows of the approved Medium preset, until #16 does so for the whole game.
 * Returns what to call before every frame: the first map is drawn every frame, the second every 2nd
 * and the third every 4th, never both of those in the same one.
 */
export function addCascades(scene: Scene): () => void {
  const sun = scene.children.find((child) => child instanceof DirectionalLight);
  if (!sun) throw new Error('The scene has no sun');
  sun.position.sub(sun.target.position).setLength(200).add(sun.target.position);
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 700;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.06;
  const cascades = new CSMShadowNode(sun, { cascades: 3, maxFar: REACH, lightMargin: 200 });
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- three's types for TSL nodes trip this rule on correct code
  sun.shadow.shadowNode = cascades;
  let frame = 0;
  return () => {
    frame++;
    cascades.lights.forEach(({ shadow }, i) => {
      if (!shadow || i === 0) return;
      shadow.autoUpdate = false;
      if (frame % 2 ** i === 2 ** (i - 1)) shadow.needsUpdate = true;
    });
  };
}
