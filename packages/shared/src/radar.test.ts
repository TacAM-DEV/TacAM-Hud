import { describe, expect, it } from 'vitest';
import { RADAR_CALIBRATION, SETPOS_CALIBRATION, radarStyleFor } from './radar.js';

/** World position → pixel on the 1024 px radar image. */
const project = (map: string, [x, y]: [number, number]) => {
  const l = RADAR_CALIBRATION[map][0];
  return [l.originX + x * l.pxPerUX, l.originY + y * l.pxPerUY];
};

describe('radar calibration', () => {
  it('uses the same scale in both directions', () => {
    // The images are not stretched; a difference means a wrong calibration (Cache was 3.7 % off).
    for (const [map, layers] of Object.entries(RADAR_CALIBRATION)) {
      if (layers.length > 1) continue;
      const ratio = layers[0].pxPerUX / -layers[0].pxPerUY;
      expect(Math.abs(ratio - 1), map).toBeLessThan(0.02);
    }
  });

  it('puts the bottom right end of Cache on the drawing', () => {
    // World position of the image pixel (966, 878), the bottom right end of the drawn map.
    const [x, y] = project('de_cache', [3336, -1567]);
    expect(x).toBeCloseTo(966, -0.5);
    expect(y).toBeCloseTo(878, -0.5);
  });

  it('splits the floors at the heights of the CS2 overview files', () => {
    const split = (map: string) => RADAR_CALIBRATION[map].map((l) => l.minHeight ?? l.maxHeight);
    expect(split('de_nuke')).toEqual([-495, -495]);
    expect(split('de_vertigo')).toEqual([11700, 11700]);
  });

  it('has a setpos.gg radar for every map and falls back to it', () => {
    for (const map of Object.keys(RADAR_CALIBRATION)) expect(SETPOS_CALIBRATION[map]?.length, map).toBeGreaterThan(0);
    expect(radarStyleFor('de_cache', 'tacam')).toBe('tacam');
    expect(radarStyleFor('de_cache', 'setpos')).toBe('setpos');
    expect(radarStyleFor('cs_office', 'tacam')).toBe('setpos');
  });

  it('shares scale and x position between the stacked floors', () => {
    for (const map of ['de_nuke', 'de_vertigo']) {
      const [high, low] = SETPOS_CALIBRATION[map];
      expect([low.originX, low.pxPerUX, low.pxPerUY]).toEqual([high.originX, high.pxPerUX, high.pxPerUY]);
      expect(low.originY).toBeGreaterThan(high.originY);
    }
  });
});
