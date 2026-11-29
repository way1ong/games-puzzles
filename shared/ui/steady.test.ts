import { describe, expect, it } from 'vitest';
import { fits } from './steady.ts';

describe('fits', () => {
  it('a game as tall as the screen fits', () => {
    expect(fits(803, 803, 803)).toBe(true);
  });

  it('a fraction of a pixel does not count', () => {
    expect(fits(803.4, 804, 803.2)).toBe(true);
  });

  it('a game laid out taller than what is seen does not fit', () => {
    expect(fits(859, 859, 803)).toBe(false);
  });

  it('content that runs over the box counts (very large text)', () => {
    expect(fits(803, 912, 803)).toBe(false);
  });
});
