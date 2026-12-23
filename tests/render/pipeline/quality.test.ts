import { describe, expect, it } from 'vitest';
import { settings } from '../../../src/engine/settings.ts';
import { internalScale, PRESETS, readSwitches } from '../../../src/render/pipeline/quality.ts';

describe('internalScale', () => {
  it('draws Medium at 900 rows for 1080, as the decision file says', () => {
    expect(internalScale(PRESETS.medium, settings.graphics.resolutionScale) * 1080).toBeCloseTo(900);
  });

  it('follows the setting within limits', () => {
    expect(internalScale(PRESETS.medium, 0.5)).toBeLessThan(internalScale(PRESETS.medium, 0.67));
    expect(internalScale(PRESETS.medium, 2)).toBe(1);
    expect(internalScale(PRESETS.low, 0.01)).toBe(0.4);
  });
});

describe('readSwitches', () => {
  const read = (query: string) => readSwitches(new URLSearchParams(query));

  it('leaves the preset alone without any', () => {
    expect(read('')(PRESETS.medium)).toEqual(PRESETS.medium);
  });

  it('switches effects on and off, and ignores other names', () => {
    const quality = read('with=motion-blur,occlusion,nonsense&without=bloom,shadows')(PRESETS.low);
    expect(quality).toMatchObject({ motionBlur: true, bloom: false, cascades: 0 });
    expect(quality.occlusion).toBeGreaterThan(0);
    expect(quality.lamps).toBe(PRESETS.low.lamps);
  });
});
