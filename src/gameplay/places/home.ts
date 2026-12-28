/** What there is to do in a safehouse. */
import { closet, type Fitting } from './closet.ts';
import { clothes } from './counter.ts';
import type { Outcome, Page, Screen } from './page.ts';
import type { Home } from './places.ts';

const [MORNING, EVENING] = [7, 19];
/** Less than this is no sleep. */
const NAP = 0.5;

/** Hours from now until it is this time, today or tomorrow. */
export function hoursUntil(hour: number, now: number): number {
  const hours = (((hour - now) % 24) + 24) % 24;
  return hours < NAP ? hours + 24 : hours;
}

export function homePage(home: Home, sleep: (until: number) => Outcome, dress: (screen: (fitting: Fitting) => Screen) => Outcome): Screen {
  const page = (): Page => ({
    title: home.name,
    under: home.where,
    choices: [
      { label: 'Sleep until the morning', note: 'Up at seven, as good as new', choose: () => sleep(MORNING) },
      { label: 'Sleep until the evening', note: 'Up at seven, when it gets dark', choose: () => sleep(EVENING) },
      { label: 'Change clothes', note: 'Whatever you have bought hangs here', choose: () => dress((fitting) => () => ({ title: 'Wardrobe', under: home.name, choices: closet.clothes.map((clothing) => clothes(clothing, fitting)), back: page })) },
    ],
  });
  return page;
}
