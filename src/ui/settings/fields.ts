/** Every setting that the player can change: what it is called, where it lies, and what it may be. */
import type { Settings } from '../../engine/contracts.ts';

type Group = keyof Settings;

interface Base {
  /** Never changes, because it is what is kept between sessions. */
  readonly id: string;
  readonly group: Group;
  readonly label: string;
  readonly note?: string;
}

export interface NumberField extends Base {
  readonly kind: 'number';
  readonly range: readonly [least: number, most: number, step: number];
  readonly show: (value: number) => string;
}
export interface FlagField extends Base {
  readonly kind: 'flag';
}
export interface ChoiceField extends Base {
  readonly kind: 'choice';
  readonly choices: readonly (readonly [value: string, label: string])[];
}
export type Field = NumberField | FlagField | ChoiceField;
export type Value = number | boolean | string;

const percent = (value: number): string => `${String(Math.round(value * 100))}%`;
/** `resolutionScale` when the player has not touched it. Shown as 100%. */
const USUAL_SCALE = 0.67;

export const SECTIONS: readonly (readonly [title: string, fields: readonly Field[]])[] = [
  ['Graphics', [
    { id: 'preset', group: 'graphics', kind: 'choice', label: 'Quality', choices: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']], note: 'The picture may stand still for a moment after a change.' },
    { id: 'resolutionScale', group: 'graphics', kind: 'number', label: 'Sharpness', range: [0.469, 1.005, 0.067], show: (value) => percent(value / USUAL_SCALE), note: 'Less is faster. High is as sharp as it gets at 100%.' },
    { id: 'fieldOfView', group: 'camera', kind: 'number', label: 'Field of view', range: [50, 80, 1], show: (value) => `${String(value)}°` },
  ]],
  ['Sound', [
    { id: 'master', group: 'audio', kind: 'number', label: 'Everything', range: [0, 1, 0.05], show: percent },
    { id: 'effects', group: 'audio', kind: 'number', label: 'Effects', range: [0, 1, 0.05], show: percent },
    { id: 'voices', group: 'audio', kind: 'number', label: 'Voices', range: [0, 1, 0.05], show: percent },
  ]],
  ['Camera and controls', [
    { id: 'lookSensitivity', group: 'controls', kind: 'number', label: 'Look sensitivity', range: [0.2, 3, 0.1], show: percent },
    { id: 'invertLookY', group: 'controls', kind: 'flag', label: 'Invert up and down' },
    { id: 'shake', group: 'camera', kind: 'number', label: 'Camera shake', range: [0, 1, 0.1], show: percent },
  ]],
  ['Reading', [
    { id: 'textScale', group: 'accessibility', kind: 'number', label: 'Text size', range: [0.8, 1.6, 0.1], show: percent },
    { id: 'subtitles', group: 'accessibility', kind: 'flag', label: 'Subtitles' },
  ]],
];

export const FIELDS: readonly Field[] = SECTIONS.flatMap(([, fields]) => fields);

/** What to use of something that was kept, or undefined if it makes no sense. */
export function accept(field: Field, value: unknown): Value | undefined {
  if (field.kind === 'flag') return typeof value === 'boolean' ? value : undefined;
  if (field.kind === 'choice') return field.choices.some(([known]) => known === value) ? (value as string) : undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return Math.min(field.range[1], Math.max(field.range[0], value));
}
