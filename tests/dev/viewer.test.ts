import { expect, test } from 'vitest';
import { formatState, parseState } from '../../src/dev/viewer/state.ts';

test('an empty address shows the first asset from the front', () => {
  expect(parseState('', 'bench')).toMatchObject({
    asset: 'bench',
    light: 'neutral',
    view: 'lit',
    lod: 0,
    zoom: 1,
    panel: true,
  });
});

test('a written address reads back the same', () => {
  const state = {
    ...parseState('', 'bench'),
    light: 'night' as const,
    view: 'collider' as const,
    lod: 'all' as const,
    yaw: -120.5,
    zoom: 2.25,
    panel: false,
  };
  expect(parseState(formatState(state), 'other')).toEqual(state);
});

test('values that make no sense fall back to the defaults', () => {
  const state = parseState('?light=disco&view=xray&lod=-3&zoom=0&yaw=left', 'bench');
  expect(state).toMatchObject({ light: 'neutral', view: 'lit', lod: 0, zoom: 0.05, yaw: 35 });
});
