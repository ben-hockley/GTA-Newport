/** Everything that is written on the railway, in one picture. Names are invented: see `data/map/names.json`. */
import type { P2 } from './builder.ts';

const SIZE = 1024;

interface Sign {
  readonly text: string;
  /** Place in the picture, in pixels. */
  readonly at: readonly [x: number, y: number, width: number, height: number];
  readonly ink: string;
  readonly ground: string;
  readonly font: string;
  /** Slants towards the end, as fast things do. */
  readonly arrow?: boolean;
}

const BOLD = '700 1px "Arial Narrow", "Liberation Sans Narrow", Arial, sans-serif';

/** The picture is multiplied with the paint below it, so a white ground shows the paint. */
export const SIGNS = {
  company: { text: 'Severnside', at: [0, 16, 640, 110], ink: '#ffffff', ground: '#0e3b43', font: BOLD.replace('700', 'italic 700') },
  freight: { text: 'DOCKHAUL', at: [0, 136, 640, 130], ink: '#1b2126', ground: '#e0a021', font: BOLD },
  box1: { text: 'KRAKENLINE', at: [0, 276, 640, 120], ink: '#f1ede2', ground: '#8c2f26', font: BOLD },
  box2: { text: 'Bargain Ocean', at: [0, 406, 640, 120], ink: '#ffffff', ground: '#23598a', font: BOLD.replace('700', 'italic 700') },
  box3: { text: 'TUGG & SONS', at: [0, 536, 640, 120], ink: '#20303a', ground: '#b9bdb6', font: BOLD },
  east: { text: 'Cardiff to Port City and the east', at: [0, 670, 420, 44], ink: '#ffae2b', ground: '#0b0b0a', font: BOLD },
  number: { text: '802 051', at: [660, 16, 200, 60], ink: '#ffffff', ground: '#0e3b43', font: BOLD },
  loco: { text: '66 751', at: [660, 90, 200, 60], ink: '#1b2126', ground: '#e0a021', font: BOLD },
  signal: { text: 'PC 51', at: [660, 164, 160, 80], ink: '#16181a', ground: '#f3f2ec', font: BOLD },
  danger: { text: '⚡ Danger of death', at: [660, 254, 300, 90], ink: '#16181a', ground: '#f2c318', font: BOLD },
  whistle: { text: 'W', at: [660, 354, 90, 90], ink: '#16181a', ground: '#f3f2ec', font: BOLD },
  speed: { text: '40', at: [760, 354, 90, 90], ink: '#16181a', ground: '#f3f2ec', font: BOLD },
  tipside: { text: 'Tipside Halt', at: [0, 730, 520, 120], ink: '#ffffff', ground: '#1f5d64', font: BOLD },
  mayday: { text: 'Mayday Parkway', at: [0, 860, 520, 120], ink: '#ffffff', ground: '#1f5d64', font: BOLD },
  notice: { text: 'Mind the doors', at: [660, 454, 300, 50], ink: '#ffffff', ground: '#1d4f9c', font: BOLD },
} as const satisfies Record<string, Sign>;

export type SignName = keyof typeof SIGNS;

/** The corners of a sign in the picture, anticlockwise from its bottom left. */
export function signUv(name: SignName): [P2, P2, P2, P2] {
  const [x, y, w, h] = SIGNS[name].at;
  const [u0, u1] = [(x + 1) / SIZE, (x + w - 1) / SIZE];
  const [v0, v1] = [1 - (y + h - 1) / SIZE, 1 - (y + 1) / SIZE];
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

export function drawSigns(canvas: HTMLCanvasElement): void {
  canvas.width = SIZE;
  canvas.height = SIZE;
  const pen = canvas.getContext('2d');
  if (!pen) throw new Error('The browser gave no canvas');
  pen.fillStyle = '#ffffff';
  pen.fillRect(0, 0, SIZE, SIZE);
  for (const { text, at: [x, y, w, h], ink, ground, font } of Object.values(SIGNS) as Sign[]) {
    pen.fillStyle = ground;
    pen.fillRect(x, y, w, h);
    pen.font = font.replace('1px', `${String(Math.round(h * 0.78))}px`);
    const wide = pen.measureText(text).width;
    pen.save();
    pen.translate(x + w / 2, y + h * 0.54);
    pen.scale(Math.min(1, (w * 0.92) / wide), 1);
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = ink;
    pen.fillText(text, 0, 0);
    pen.restore();
  }
}
