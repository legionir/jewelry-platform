import { describe, expect, it } from 'vitest';
import { microsToWeight, weightToMicros } from './report-inventory.kysely.js';

describe('report-inventory weight helpers', () => {
  it('converts decimal weight strings to micro-units without float drift', () => {
    expect(weightToMicros('12.5')).toBe(12_500_000n);
    expect(weightToMicros('0.000001')).toBe(1n);
    expect(weightToMicros('100')).toBe(100_000_000n);
    expect(weightToMicros('.25')).toBe(250_000n);
    expect(weightToMicros('7.123456')).toBe(7_123_456n);
  });

  it('round-trips through 4-decimal output strings', () => {
    expect(microsToWeight(12_500_000n)).toBe('12.5000');
    expect(microsToWeight(65_000_000n)).toBe('65.0000');
    expect(microsToWeight(1_250_000n)).toBe('1.2500');
    expect(microsToWeight(0n)).toBe('0.0000');
  });

  it('handles negative deltas (out movements) consistently', () => {
    expect(weightToMicros('-2.5')).toBe(-2_500_000n);
    expect(microsToWeight(-2_500_000n)).toBe('-2.5000');
  });
});
