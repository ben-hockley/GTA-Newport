/** The small drawings in the lists: the weapons as on the wheel, and a vest. */
import { icon } from '../../weapons/screen/icons.ts';
import type { Picture } from '../page.ts';

const VEST = 'M66 8 84 4C88 26 132 26 136 4L154 8C152 30 158 42 168 48V102H52V48C62 42 68 30 66 8Z';

function vest(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 220;
  canvas.height = 110;
  const context = canvas.getContext('2d');
  if (!context) return canvas;
  context.fillStyle = '#f6f4ec';
  context.fill(new Path2D(VEST));
  // Its stripes and pockets are left out of the shape.
  context.globalCompositeOperation = 'destination-out';
  context.fillRect(52, 78, 116, 5);
  context.fillRect(52, 90, 116, 5);
  context.lineWidth = 4;
  context.strokeRect(70, 48, 30, 20);
  context.strokeRect(120, 48, 30, 20);
  return canvas;
}

const drawn = new Map<Picture, HTMLCanvasElement>();

export function pictureOf(name: Picture): HTMLCanvasElement {
  let canvas = drawn.get(name);
  if (!canvas) drawn.set(name, (canvas = name === 'vest' ? vest() : icon(name)));
  return canvas;
}
