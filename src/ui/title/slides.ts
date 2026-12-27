/** The order and movement of the loading screens' pictures. No page needed, so it can be tested. */

/** How long each picture is up, including the fade to the next. */
export const SLIDE_SECONDS = 6;
export const FADE_SECONDS = 0.9;
/** How much a picture grows or shrinks while it is up. */
const ZOOM = 1.05;

/** A shuffled copy: every order is equally likely. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const left = [...items];
  const order: T[] = [];
  while (left.length > 0) order.push(...left.splice(Math.floor(random() * left.length), 1));
  return order;
}

export interface SlideFrames {
  /** Of one whole round of the show, in milliseconds. */
  readonly duration: number;
  readonly fade: Keyframe[];
  readonly zoom: Keyframe[];
}

/**
 * Keyframes for picture `index` of `count`, to repeat for ever. The pictures lie in a pile with the
 * first on top. Each fades away to show the one below it, and at the end of the round the first
 * fades back in over the last.
 *
 * Every picture's keyframes cover the whole round, so that the browser can run the show without any
 * script: loading keeps the main thread busy for seconds at a time, and timers would stall.
 */
export function slideFrames(index: number, count: number): SlideFrames {
  const round = SLIDE_SECONDS * count;
  const at = (seconds: number): number => Math.min(1, Math.max(0, seconds / round));
  const begins = index * SLIDE_SECONDS;
  const ends = begins + SLIDE_SECONDS;

  const fade: Keyframe[] = [{ offset: 0, opacity: 1 }];
  if (index < count - 1) {
    fade.push({ offset: at(ends - FADE_SECONDS), opacity: 1 }, { offset: at(ends), opacity: 0 });
    if (index === 0) fade.push({ offset: at(round - FADE_SECONDS), opacity: 0 });
  }
  // The others come back at once, hidden under the first.
  fade.push({ offset: 1, opacity: index === 0 || index === count - 1 ? 1 : 0 });

  // In and out by turns, so that the logo, which all pictures share, is the same size in both during a fade.
  const [from, to] = (index % 2 === 0 ? [1, ZOOM] : [ZOOM, 1]).map((scale) => `scale(${String(scale)})`);
  const zoom: Keyframe[] = [
    { offset: 0, transform: from },
    { offset: at(begins), transform: from },
  ];
  // An odd one out goes there and back, to match the first, which follows it.
  const returns = index > 0 && index === count - 1 && count % 2 === 1;
  if (returns) zoom.push({ offset: at((begins + ends) / 2), transform: to });
  zoom.push({ offset: at(ends), transform: returns ? from : to });
  // Ready for its return at the end of the round.
  if (index === 0 && count > 1) zoom.push({ offset: at(ends), transform: from });
  zoom.push({ offset: 1, transform: returns || (index === 0 && count > 1) ? from : to });
  return { duration: round * 1000, fade, zoom };
}
