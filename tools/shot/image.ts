/** Works on PNG data URLs inside a browser page, which saves a dependency on an image library. */
import type { Browser, Page } from 'playwright-core';

export interface Difference {
  /** Share of pixels that are not identical, from 0 to 1. */
  share: number;
  /** The largest difference in any colour channel, from 0 to 255. */
  largest: number;
}

export interface Images {
  /** Share of the picture, from 0 to 1, that is one single colour. A blank picture gives 1. */
  flatness(png: string): Promise<number>;
  difference(a: string, b: string): Promise<Difference>;
  /** The two pictures next to each other, each with a caption. */
  sideBySide(a: string, captionA: string, b: string, captionB: string): Promise<string>;
  close(): Promise<void>;
}

// Everything here is used only inside the page, through `window.__images`.
interface PageImages {
  load(png: string): Promise<HTMLImageElement>;
  pixels(png: string): Promise<Uint32Array>;
}

declare global {
  interface Window {
    __images: PageImages;
  }
}

function installImages(): void {
  const load = async (png: string): Promise<HTMLImageElement> => {
    const image = new Image();
    image.src = png;
    await image.decode();
    return image;
  };
  window.__images = {
    load,
    async pixels(png) {
      const image = await load(png);
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D canvas');
      context.drawImage(image, 0, 0);
      return new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer);
    },
  };
}

export async function openImages(browser: Browser): Promise<Images> {
  const page: Page = await browser.newPage();
  await page.evaluate(installImages);

  return {
    flatness: (png) =>
      page.evaluate(async (source) => {
        const pixels = await window.__images.pixels(source);
        const counts = new Map<number, number>();
        // Not Math.max(...counts.values()): a detailed picture has too many colours for one call.
        let most = 0;
        for (const pixel of pixels) {
          const count = (counts.get(pixel) ?? 0) + 1;
          counts.set(pixel, count);
          most = Math.max(most, count);
        }
        return most / pixels.length;
      }, png),

    difference: (a, b) =>
      page.evaluate(
        async ([first, second]) => {
          const p = await window.__images.pixels(first);
          const q = await window.__images.pixels(second);
          if (p.length !== q.length) return { share: 1, largest: 255 };
          let changed = 0;
          let largest = 0;
          for (let i = 0; i < p.length; i++) {
            const x = p[i] ?? 0;
            const y = q[i] ?? 0;
            if (x === y) continue;
            changed++;
            for (let bit = 0; bit < 32; bit += 8) {
              largest = Math.max(largest, Math.abs(((x >>> bit) & 255) - ((y >>> bit) & 255)));
            }
          }
          return { share: changed / p.length, largest };
        },
        [a, b] as const,
      ),

    sideBySide: (a, captionA, b, captionB) =>
      page.evaluate(
        async ([first, firstCaption, second, secondCaption]) => {
          const left = await window.__images.load(first);
          const right = await window.__images.load(second);
          const bar = 32;
          const gap = 8;
          const canvas = document.createElement('canvas');
          canvas.width = left.width + gap + right.width;
          canvas.height = bar + Math.max(left.height, right.height);
          const context = canvas.getContext('2d');
          if (!context) throw new Error('No 2D canvas');
          context.fillStyle = '#10161a';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.fillStyle = '#fff';
          context.font = '18px sans-serif';
          context.textBaseline = 'middle';
          context.fillText(firstCaption, 12, bar / 2);
          context.fillText(secondCaption, left.width + gap + 12, bar / 2);
          context.drawImage(left, 0, bar);
          context.drawImage(right, left.width + gap, bar);
          return canvas.toDataURL('image/png');
        },
        [a, captionA, b, captionB] as const,
      ),

    close: () => page.close(),
  };
}

export function pngBytes(dataUrl: string): Buffer {
  const prefix = 'data:image/png;base64,';
  if (!dataUrl.startsWith(prefix)) throw new Error('The page did not return a PNG');
  return Buffer.from(dataUrl.slice(prefix.length), 'base64');
}
