import type { Vec3 } from '../../engine/contracts.ts';

const TURN = Math.PI * 2;
/** Newport. */
const LATITUDE = (51.588 * Math.PI) / 180;
const LONGITUDE_HOURS = -2.998 / 15;
const TILT = (23.44 * Math.PI) / 180;
const YEAR = 365.25;
/** Day of the year on which the sun crosses the equator going north. */
const EQUINOX = 80;
const MOON_MONTH = 29.53;
/** A little before full on the first night, so that the game's first nights are moonlit. */
const FIRST_PHASE = 0.42;

/** How far the sun has moved around the year, as an angle from the spring equinox. */
function yearAngle(dayOfYear: number): number {
  return ((dayOfYear - EQUINOX) / YEAR) * TURN;
}

/** 0 at local noon, growing westwards. */
export function hourAngle(hours: number): number {
  return ((hours - 12 + LONGITUDE_HOURS) / 24) * TURN;
}

/** Unit vector towards a point of the sky: +x east, y up, +z south. */
function direction<T extends Vec3>(declination: number, angle: number, out: T): T {
  const north = Math.cos(LATITUDE) * Math.sin(declination) - Math.sin(LATITUDE) * Math.cos(declination) * Math.cos(angle);
  out.x = -Math.cos(declination) * Math.sin(angle);
  out.y = Math.sin(LATITUDE) * Math.sin(declination) + Math.cos(LATITUDE) * Math.cos(declination) * Math.cos(angle);
  out.z = -north;
  return out;
}

/** The season stays put however many days pass, so `dayOfYear` is the season's. */
export function sunDirection<T extends Vec3>(hours: number, dayOfYear: number, out: T): T {
  return direction(Math.asin(Math.sin(TILT) * Math.sin(yearAngle(dayOfYear))), hourAngle(hours), out);
}

/** 0 is new and 0.5 full. `day` counts from the start of the game. */
export function moonPhase(hours: number, day: number): number {
  return (FIRST_PHASE + (day + hours / 24) / MOON_MONTH) % 1;
}

/** The moon follows the sun's path, behind it by its phase. */
export function moonDirection<T extends Vec3>(hours: number, day: number, dayOfYear: number, out: T): T {
  const behind = moonPhase(hours, day) * TURN;
  const declination = Math.asin(Math.sin(TILT) * Math.sin(yearAngle(dayOfYear) + behind));
  return direction(declination, hourAngle(hours) - behind, out);
}

/** Direction of the sky's north pole, around which the stars turn. */
export const POLE: Readonly<Vec3> = { x: 0, y: Math.sin(LATITUDE), z: -Math.cos(LATITUDE) };

/** How far the stars have turned, in radians. */
export function starAngle(hours: number, dayOfYear: number): number {
  return hourAngle(hours) + yearAngle(dayOfYear);
}
