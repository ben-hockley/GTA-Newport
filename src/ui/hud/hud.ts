import type { WantedLevel } from '../../engine/events.ts';
import { police } from '../../engine/police.ts';
import { add, Fader, roadSign, Text } from '../dom.ts';
import { clock, distance, money } from '../format.ts';
import { areaAt, closestStreet, streetSpot, type Street } from '../map/city.ts';
import type { Guide } from '../nav/guide.ts';
import { Minimap, type MinimapPose } from './minimap.ts';
import { readings, type Weapon } from './readings.ts';

const HEART =
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0 9.5-8.6.8A5.2 5.2 0 0 1 0-5.6 5.2 5.2 0 0 1 8.6.8Z"/></svg>';
const STARS = 6;
const STAR =
  '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10.5 3.1-3.6 10.5-3 4.9 2 6.6 9.5 0 5.5-6.6 9.5-4.9 2-10.5-3-3.1-3.6Z"/></svg>';
/** Seconds that a reading stays after it changed. */
const LINGER = 6;
/** Seconds between looks at which street the player is in. */
const STREET_INTERVAL = 0.25;
/** The share of health up to which the reading is orange, as on the minimap. */
const LOW = 0.25;
/** How far from the edge of a street the player still counts as being in it, in metres. */
const KERB = 10;

/** The readings shown during play. */
export class Hud {
  readonly root: HTMLElement;
  readonly minimap = new Minimap();

  readonly #sign: Text;
  readonly #english: Text;
  readonly #welsh: Text;
  readonly #area: Text;
  readonly #vehicle: Text;
  readonly #distance: Text;
  readonly #clock: Text;
  readonly #money: Text;
  readonly #health: HTMLElement;
  readonly #healthBar: HTMLElement;
  readonly #points: Text;
  readonly #weapon: Text;
  readonly #loaded: Text;
  readonly #spare: Text;
  readonly #stars: HTMLElement;
  readonly #subtitle: HTMLElement;
  readonly #speaker: Text;
  readonly #speech: Text;

  readonly #placeFader: Fader;
  readonly #vehicleFader: Fader;
  readonly #clockFader: Fader;
  readonly #weaponFader: Fader;
  readonly #wantedFader: Fader;

  readonly #spot = streetSpot();
  #street: Street | undefined;
  #sinceStreet = STREET_INTERVAL;
  #shownWeapon: Weapon | undefined;
  #shownVehicle: string | undefined;
  /** The route's length as shown, in steps too small to matter. */
  #shownDistance = -1;
  #subtitleSeconds = 0;
  /** Out of 100. */
  #shownHealth = -1;
  #wanted: WantedLevel = 0;
  #escaping = false;

  constructor(parent: HTMLElement) {
    this.root = add(parent, 'div', 'ui-hud');

    const near = add(this.root, 'div', 'ui-near');
    this.minimap.canvas.className = 'ui-minimap';
    this.minimap.canvas.setAttribute('role', 'img');
    this.minimap.canvas.setAttribute('aria-label', 'Map of the streets around you');
    near.append(this.minimap.canvas);
    const place = add(near, 'div', 'ui-place');
    const vehicle = add(place, 'p', 'ui-vehicle');
    this.#vehicle = new Text(vehicle);
    this.#distance = new Text(add(place, 'p', 'ui-distance'));
    const names = add(place, 'div', 'ui-names');
    const line = add(names, 'p', 'ui-street');
    this.#sign = new Text(add(line, 'span'));
    this.#english = new Text(add(line, 'span'));
    const welsh = add(names, 'p', 'ui-welsh');
    welsh.lang = 'cy';
    this.#welsh = new Text(welsh);
    this.#area = new Text(add(names, 'p', 'ui-area'));

    const corner = add(this.root, 'div', 'ui-corner');
    this.#money = new Text(add(corner, 'p', 'ui-money'));
    this.#health = add(corner, 'div', 'ui-health');
    this.#health.innerHTML = HEART;
    this.#health.hidden = true;
    this.#healthBar = add(add(this.#health, 'span', 'ui-health-bar'), 'span');
    this.#points = new Text(add(this.#health, 'span', 'ui-points'));
    this.#stars = add(corner, 'div', 'ui-stars');
    this.#stars.setAttribute('role', 'img');
    this.#stars.innerHTML = STAR.repeat(STARS);
    const weapon = add(corner, 'div', 'ui-weapon');
    this.#weapon = new Text(add(weapon, 'p', 'ui-weapon-name'));
    const ammunition = add(weapon, 'p', 'ui-ammunition');
    this.#loaded = new Text(add(ammunition, 'span', 'ui-loaded'));
    this.#spare = new Text(add(ammunition, 'span', 'ui-spare'));
    const time = add(corner, 'p', 'ui-clock');
    this.#clock = new Text(time);

    this.#subtitle = add(this.root, 'p', 'ui-subtitle');
    this.#speaker = new Text(add(this.#subtitle, 'span', 'ui-speaker'));
    this.#speech = new Text(add(this.#subtitle, 'span'));
    this.#subtitle.hidden = true;

    this.#placeFader = new Fader(names);
    this.#vehicleFader = new Fader(vehicle);
    this.#clockFader = new Fader(time);
    this.#weaponFader = new Fader(weapon);
    this.#wantedFader = new Fader(this.#stars);
  }

  setMoney(balance: number, previous: number): void {
    this.#money.set(money(balance));
    if (balance !== previous) this.#clockFader.show(LINGER);
  }

  /** The clock shows for a while when the money changes. */
  setTime(hours: number): void {
    this.#clock.set(clock(hours));
  }

  setWanted(level: WantedLevel): void {
    if (level === this.#wanted) return;
    const more = level > this.#wanted;
    this.#wanted = level;
    if (level === 0) return; // The stars fade out as they were.
    this.#stars.setAttribute('aria-label', `Wanted level ${String(level)} of ${String(STARS)}`);
    [...this.#stars.children].forEach((star, i) => {
      star.classList.toggle('ui-lit', i < level);
      star.classList.toggle('ui-new', more && i === level - 1);
    });
  }

  say(speaker: string, text: string, seconds: number): void {
    this.#speaker.set(speaker && `${speaker}:`);
    this.#speech.set(text);
    this.#subtitleSeconds = seconds;
  }

  /** `reveal` shows everything there is, for a player who asks. */
  update(
    pose: Readonly<MinimapPose>,
    guide: Guide,
    dt: number,
    reveal: boolean,
    subtitles: boolean,
  ): void {
    this.#showHealth(pose.health);
    this.#sinceStreet += dt;
    if (this.#sinceStreet >= STREET_INTERVAL) {
      this.#sinceStreet = 0;
      this.#findStreet(pose.x, pose.z);
    }

    const left = guide.route ? Math.round(guide.distance / 9) : -1;
    if (left !== this.#shownDistance) {
      this.#shownDistance = left;
      this.#distance.set(left < 0 ? '' : distance(guide.distance));
    }
    if (readings.vehicleName !== this.#shownVehicle) {
      this.#shownVehicle = readings.vehicleName;
      // The old name stays while it fades.
      if (readings.vehicleName) this.#vehicle.set(readings.vehicleName);
      if (readings.vehicleName) this.#vehicleFader.show(LINGER);
      else this.#vehicleFader.hide();
    }
    if (readings.weapon !== this.#shownWeapon) this.#showWeapon(readings.weapon);

    this.#subtitleSeconds = Math.max(0, this.#subtitleSeconds - dt);
    const silent = this.#subtitleSeconds === 0 || !subtitles;
    if (silent !== this.#subtitle.hidden) this.#subtitle.hidden = silent;

    this.#placeFader.update(dt, reveal);
    this.#vehicleFader.update(dt, reveal && readings.vehicleName !== undefined);
    this.#clockFader.update(dt, reveal);
    this.#weaponFader.update(dt, reveal && readings.weapon !== undefined);
    this.#wantedFader.update(dt, this.#wanted > 0);
    if (police.escaping !== this.#escaping) {
      this.#escaping = police.escaping;
      this.#stars.classList.toggle('ui-escaping', this.#escaping);
    }
    this.minimap.update(pose, guide, dt);
  }

  /** `share` is 0 to 1, or below 0 before there is a player. */
  #showHealth(share: number): void {
    // Rounded up, so that only the dead have none.
    const points = share < 0 ? -1 : Math.ceil(share * 100);
    if (points === this.#shownHealth) return;
    this.#shownHealth = points;
    this.#health.hidden = points < 0;
    if (points < 0) return;
    this.#points.set(String(points));
    this.#healthBar.style.width = `${String(points)}%`;
    this.#health.classList.toggle('ui-low', share <= LOW);
  }

  #showWeapon(weapon: Weapon | undefined): void {
    this.#shownWeapon = weapon;
    if (!weapon) {
      this.#weaponFader.hide();
      return;
    }
    this.#weapon.set(weapon.name);
    this.#loaded.set(weapon.loaded === null ? '' : String(weapon.loaded));
    this.#spare.set(weapon.spare === null ? '' : `/ ${String(weapon.spare)}`);
    this.#weaponFader.show(LINGER);
  }

  #findStreet(x: number, z: number): void {
    const spot = this.#spot;
    closestStreet(x, z, spot);
    const found = spot.street && spot.distance < spot.street.width / 2 + KERB ? spot.street : undefined;
    if (found === this.#street) return;
    const old = this.#street;
    this.#street = found;
    // The name of the last street stays right until there is another.
    if (!found || (old?.english === found.english && old.number === found.number)) return;
    this.#sign.set(found.number ?? '');
    if (found.number) this.#sign.element.className = roadSign(found.number);
    this.#english.set(found.english);
    this.#welsh.set(found.welsh ?? '');
    this.#area.set(areaAt(x, z)?.english ?? '');
    this.#placeFader.show(LINGER);
  }
}
