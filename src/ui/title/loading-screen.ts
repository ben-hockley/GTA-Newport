import { add } from '../dom.ts';
import { shuffled, slideFrames } from './slides.ts';

const FILES = import.meta.glob<string>('../../../assets/loading/*.webp', { query: '?url', import: 'default', eager: true });
const BLUR = '.blur.webp';
/** Also in loading.css. */
const LEAVE_MS = 700;

/** Pictures from around the city in a new order each time, until the game is ready. */
class LoadingScreen {
  #root: HTMLElement | undefined;

  /** Whether it covers the game. False once it has begun to leave. */
  get isUp(): boolean {
    return this.#root !== undefined;
  }

  show(): void {
    if (this.#root) return;
    document.body.classList.add('loading');
    const root = add(document.body, 'div', 'loading-screen');
    root.setAttribute('aria-hidden', 'true');
    this.#root = root;
    this.#play(root).catch(console.error);
  }

  /** Fades to the game underneath. */
  hide(): void {
    const root = this.#root;
    if (!root) return;
    this.#root = undefined;
    document.body.classList.remove('loading');
    root.classList.add('loading-done');
    setTimeout(() => {
      root.remove();
    }, LEAVE_MS);
  }

  /** Keeps the picture, but gives the corner back to the message that says what went wrong. */
  fail(): void {
    document.body.classList.remove('loading');
  }

  async #play(root: HTMLElement): Promise<void> {
    const edges = add(root, 'div', 'loading-edges');
    const frame = add(root, 'div', 'loading-frame');
    const names = Object.keys(FILES).filter((name) => !name.endsWith(BLUR));
    const slides = shuffled(names).map((name, index) => {
      const picture = add(frame, 'img');
      picture.src = FILES[name] ?? '';
      const edge = add(edges, 'img');
      edge.src = FILES[name.replace(/\.webp$/, BLUR)] ?? '';
      // The first on top. See `slideFrames`.
      for (const image of [picture, edge]) {
        image.alt = '';
        image.style.zIndex = String(names.length - index);
      }
      return { picture, edge };
    });

    const [first] = slides;
    if (!first) return;
    await Promise.allSettled([first.picture.decode(), first.edge.decode()]);
    root.classList.add('loading-shown');

    // One that cannot be shown must not leave a gap in the show.
    const loaded = await Promise.all(
      slides.map(({ picture }) => picture.decode().then(() => true, () => false)),
    );
    const good = slides.filter((slide, index) => {
      if (loaded[index]) return true;
      slide.picture.remove();
      slide.edge.remove();
      return false;
    });
    if (good.length < 2) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const [index, { picture, edge }] of good.entries()) {
      const { duration, fade, zoom } = slideFrames(index, good.length);
      const timing = { duration, iterations: Infinity };
      picture.animate(fade, timing);
      edge.animate(fade, timing);
      if (!still) picture.animate(zoom, timing);
    }
  }
}

export const loadingScreen = new LoadingScreen();
