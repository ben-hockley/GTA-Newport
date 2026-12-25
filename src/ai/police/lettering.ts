/** Words on signs and on the helicopter, in both languages. */
import { CanvasTexture, SRGBColorSpace } from 'three/webgpu';

export interface Lettering {
  readonly lines: readonly string[];
  /** Pixels. */
  readonly wide: number;
  readonly high: number;
  readonly ink: string;
  /** Nothing behind the letters if left out. */
  readonly ground?: string;
  /** Pixels of the frame round the sign, in the colour of the letters. */
  readonly frame?: number;
}

/** Undefined without a page, such as in the tests. */
export function letter({ lines, wide, high, ink, ground, frame = 0 }: Lettering): CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = wide;
  canvas.height = high;
  const pen = canvas.getContext('2d');
  if (!pen) return undefined;
  if (ground) {
    pen.fillStyle = ground;
    pen.fillRect(0, 0, wide, high);
  }
  pen.strokeStyle = pen.fillStyle = ink;
  if (frame > 0) {
    pen.lineWidth = frame;
    pen.strokeRect(frame * 1.5, frame * 1.5, wide - frame * 3, high - frame * 3);
  }
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  const row = (high - frame * 5) / lines.length;
  lines.forEach((line, i) => {
    pen.font = `700 ${String(Math.round(row * 0.74))}px Arial, Helvetica, sans-serif`;
    // Narrower letters rather than smaller ones.
    pen.fillText(line, wide / 2, frame * 2.5 + row * (i + 0.53), wide - frame * 6 - wide * 0.04);
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
