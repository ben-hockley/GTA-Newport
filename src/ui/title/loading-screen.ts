import { add } from '../dom.ts';
import { Problem } from './problem.ts';
import { keepTimes, Progress, recallTimes, type Stretch } from './progress.ts';
import { shuffled, slideFrames } from './slides.ts';

const FILES = import.meta.glob<string>('../../../assets/loading/*.webp', { query: '?url', import: 'default', eager: true });
const BLUR = '.blur.webp';
/** Also in loading.css. */
const LEAVE_MS = 700;

/** Pictures from around the city in a new order each time, until the game is ready. */
class LoadingScreen {
  #root: HTMLElement | undefined;
  #bar: HTMLElement | undefined;
  /** Call `begin` as each step starts, and `plan` when all of them are known. */
  readonly progress = new Progress(recallTimes(), (stretch) => {
    this.#stretch(stretch);
  });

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
    this.#bar = add(add(root, 'div', 'loading-bar'), 'div');
    this.#play(root).catch(console.error);
  }

  /** Fades to the game underneath. */
  hide(): void {
    const root = this.#root;
    if (!root) return;
    this.#root = undefined;
    keepTimes(this.progress.end());
    document.body.classList.remove('loading');
    root.classList.add('loading-done');
    setTimeout(() => {
      root.remove();
    }, LEAVE_MS);
  }

  /** Keeps the picture, and says on top of it what went wrong and what to do. */
  fail(error: unknown): void {
    const root = this.#root;
    if (!root) return;
    document.body.classList.remove('loading');
    root.classList.add('loading-failed');
    root.removeAttribute('aria-hidden');
    root.querySelector('.loading-problem')?.remove();
    const problem = error instanceof Problem ? error : new Problem('The game could not start', [
      'Reload the page to try again.',
      `If that does not help, this is what went wrong: ${error instanceof Error ? error.message : String(error)}`,
    ]);
    const card = add(root, 'div', 'loading-problem');
    card.setAttribute('role', 'alert');
    add(card, 'h1', '', problem.message);
    const list = add(card, 'ul');
    for (const line of problem.advice) add(list, 'li', '', line);
  }

  /** The browser moves the bar by itself, because loading keeps the page busy for seconds at a time. */
  #stretch({ from, to, ms }: Stretch): void {
    this.#bar?.animate([{ transform: `scaleX(${String(from)})` }, { transform: `scaleX(${String(to)})` }], { duration: ms, easing: 'ease-out', fill: 'forwards' });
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
