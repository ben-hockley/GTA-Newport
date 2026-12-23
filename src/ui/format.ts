const METRES_PER_MILE = 1609.344;
const METRES_PER_YARD = 0.9144;

const pounds = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  maximumFractionDigits: 0,
});
const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });

export function money(amount: number): string {
  return pounds.format(amount);
}

export function count(value: number): string {
  return whole.format(value);
}

/** `hours` as in the `timeChanged` event. */
export function clock(hours: number): string {
  // Rounded, because a time such as 17:20 is not exact as a fraction.
  const minutes = Math.floor(hours * 60 + 1e-6) % (24 * 60);
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** As on British road signs: yards, then miles from a tenth of a mile. */
export function distance(metres: number): string {
  const miles = metres / METRES_PER_MILE;
  if (miles >= 0.1) return `${miles.toFixed(1)} mi`;
  return `${String(Math.round(metres / METRES_PER_YARD / 10) * 10)} yd`;
}

export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${String(hours)} h ${String(minutes % 60)} min` : `${String(minutes)} min`;
}
