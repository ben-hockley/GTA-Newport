import { agxToneMapping, dot, max, mix, pow, smoothstep, uniform, vec3 } from 'three/tsl';
import { Color, type Node, type ToneMapping, type WebGPURenderer } from 'three/webgpu';

/** Follows the clock. The sky's system writes to it. */
export const grade = {
  /** 0 is grey, 1 leaves colours alone. */
  saturation: uniform(1),
  /** Above 1 darkens the dark half of the picture and brightens the light half. */
  contrast: uniform(1),
  /** Multiply the dark and the bright parts. White leaves them alone. */
  shadows: uniform(new Color(1, 1, 1)),
  highlights: uniform(new Color(1, 1, 1)),
};

const MID = 0.18;

/** Colours a picture whose tones are already between 0 and 1, still linear. */
export function applyGrade(picture: Node<'vec3'>): Node<'vec3'> {
  const bright = dot(picture, vec3(0.2126, 0.7152, 0.0722));
  const tinted = picture.mul(mix(grade.shadows, grade.highlights, smoothstep(0.02, 0.45, bright)));
  const muted = max(mix(vec3(bright), tinted, grade.saturation), vec3(0));
  return pow(muted.div(MID), vec3(grade.contrast)).mul(MID).clamp(0, 1);
}

/** Not one of three's own numbers, which are all small. */
const GRADED = 1501 as ToneMapping;

/**
 * Makes AgX and the grade the way in which the renderer turns light into a picture. Any pipeline that ends in
 * three's own output step gets it too. Returns what puts the renderer back.
 */
export function installGrade(renderer: WebGPURenderer): () => void {
  const before = renderer.toneMapping;
  const exposure = renderer.toneMappingExposure;
  renderer.library.addToneMapping(
    (color, amount) => applyGrade(agxToneMapping(color, amount) as Node<'vec3'>),
    GRADED,
  );
  renderer.toneMapping = GRADED;
  return () => {
    renderer.toneMapping = before;
    renderer.toneMappingExposure = exposure;
  };
}
