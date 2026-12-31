import { describe, expect, it } from 'vitest';
import { contrast, matchPoint, roundText, textOn } from './format.js';

const rules = { regulationMR: 12, overtimeMR: 3 };

describe('roundText', () => {
  it('counts regulation and overtime', () => {
    expect(roundText(0, rules)).toBe('Round 1 / 24');
    expect(roundText(23, rules)).toBe('Round 24 / 24');
    expect(roundText(24, rules)).toBe('OT 1, round 1 / 6');
    expect(roundText(30, rules)).toBe('OT 2, round 1 / 6');
  });
});

describe('matchPoint', () => {
  it('finds the team one round short of the map', () => {
    expect(matchPoint(9, 12, rules)).toBe('right');
    expect(matchPoint(11, 11, rules)).toBeNull();
    expect(matchPoint(12, 11, rules)).toBe('left');
    expect(matchPoint(12, 12, rules)).toBeNull();
    expect(matchPoint(15, 13, rules)).toBe('left');
    expect(matchPoint(15, 15, rules)).toBeNull();
    expect(matchPoint(15, 18, rules)).toBe('right');
  });
  it('is over once the map is won', () => expect(matchPoint(13, 4, rules)).toBeNull());
});

describe('textOn', () => {
  it('picks the readable text color', () => {
    expect(textOn('#ffffff')).toBe('#0e1116');
    expect(textOn('#c8f04a')).toBe('#0e1116');
    expect(textOn('rgb(36, 82, 136)')).toBe('#ffffff');
    expect(contrast('#fff', '#000')).toBeCloseTo(21);
    expect(contrast('red', '#000')).toBeNull();
  });
});
