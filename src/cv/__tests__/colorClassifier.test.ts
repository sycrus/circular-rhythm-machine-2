import { describe, it, expect } from 'vitest';
import { classifyColor, type ColorBucket } from '../colorClassifier';

const defaultBuckets: ColorBucket[] = [
  { label: 'white', hMin: 0, hMax: 360, sMin: 0, sMax: 20, vMin: 70, vMax: 100, enabled: true },
  { label: 'red', hMin: 0, hMax: 15, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'red', hMin: 345, hMax: 360, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'green', hMin: 80, hMax: 160, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'blue', hMin: 180, hMax: 260, sMin: 30, sMax: 100, vMin: 30, vMax: 100, enabled: true },
  { label: 'yellow', hMin: 40, hMax: 70, sMin: 30, sMax: 100, vMin: 50, vMax: 100, enabled: true },
  { label: 'dark', hMin: 0, hMax: 360, sMin: 0, sMax: 100, vMin: 0, vMax: 35, enabled: true },
];

describe('classifyColor', () => {
  it('classifies pure red (HSV 0, 100, 100) as red', () => {
    const result = classifyColor(0, 100, 100, defaultBuckets);
    expect(result.label).toBe('red');
    expect(result.confidence).toBeGreaterThan(0.25);
  });

  it('classifies pure green (HSV 120, 80, 60) as green', () => {
    const result = classifyColor(120, 80, 60, defaultBuckets);
    expect(result.label).toBe('green');
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it('classifies pure blue (HSV 240, 80, 60) as blue', () => {
    const result = classifyColor(240, 80, 60, defaultBuckets);
    expect(result.label).toBe('blue');
  });

  it('classifies pure yellow (HSV 55, 80, 90) as yellow', () => {
    const result = classifyColor(55, 80, 90, defaultBuckets);
    expect(result.label).toBe('yellow');
  });

  it('classifies dark pixel (HSV 0, 0, 20) as dark', () => {
    const result = classifyColor(0, 0, 20, defaultBuckets);
    expect(result.label).toBe('dark');
  });

  it('classifies bright desaturated pixel as white', () => {
    const result = classifyColor(0, 5, 90, defaultBuckets);
    expect(result.label).toBe('white');
  });

  it('returns unclassified for pixel matching no bucket', () => {
    // Orange hue (30), medium saturation — doesn't match any default bucket
    const result = classifyColor(30, 50, 50, defaultBuckets);
    expect(result.label).toBe('unclassified');
    expect(result.confidence).toBe(0);
  });

  it('respects disabled buckets', () => {
    const buckets = defaultBuckets.map(b =>
      b.label === 'green' ? { ...b, enabled: false } : b,
    );
    const result = classifyColor(120, 80, 60, buckets);
    // Without green enabled, this shouldn't match green
    // It has high saturation so won't match white or dark
    expect(result.label).not.toBe('green');
  });

  it('handles red at hue boundary (near 0)', () => {
    const result = classifyColor(2, 80, 80, defaultBuckets);
    expect(result.label).toBe('red');
  });

  it('handles red at hue boundary (near 360)', () => {
    const result = classifyColor(358, 80, 80, defaultBuckets);
    expect(result.label).toBe('red');
  });

  it('white takes priority over other colors', () => {
    // A very light red could match both white and red
    // White should win since it's checked first
    const result = classifyColor(0, 10, 90, defaultBuckets);
    expect(result.label).toBe('white');
  });
});
