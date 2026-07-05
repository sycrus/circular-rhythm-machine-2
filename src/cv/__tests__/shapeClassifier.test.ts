import { describe, it, expect } from 'vitest';
import { classifyShape, type ShapeBucket, DEFAULT_SHAPE_BUCKETS } from '../shapeClassifier';

describe('classifyShape', () => {
  it('classifies a perfect circle (circularity ~1)', () => {
    const result = classifyShape(0.95, 0.78, 10, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).toBe('circle');
    expect(result.confidence).toBeGreaterThan(0.3);
  });

  it('classifies a rectangle (high rectangularity, 4 vertices)', () => {
    const result = classifyShape(0.78, 0.92, 4, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).toBe('rectangle');
  });

  it('classifies a triangle (3 vertices)', () => {
    const result = classifyShape(0.6, 0.5, 3, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).toBe('triangle');
  });

  it('classifies unknown shape as irregular', () => {
    const result = classifyShape(0.3, 0.3, 12, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).toBe('irregular');
  });

  it('circle check requires high circularity', () => {
    const result = classifyShape(0.75, 0.78, 10, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).not.toBe('circle');
  });

  it('rectangle check requires high rectangularity', () => {
    const result = classifyShape(0.78, 0.6, 4, DEFAULT_SHAPE_BUCKETS);
    expect(result.label).not.toBe('rectangle');
  });

  it('respects disabled shape buckets', () => {
    const buckets: ShapeBucket[] = DEFAULT_SHAPE_BUCKETS.map(b =>
      b.label === 'circle' ? { ...b, enabled: false } : b,
    );
    const result = classifyShape(0.95, 0.78, 10, buckets);
    expect(result.label).not.toBe('circle');
  });

  it('returns low confidence for borderline shapes', () => {
    const result = classifyShape(0.81, 0.7, 6, DEFAULT_SHAPE_BUCKETS);
    // Borderline circle: circularity 0.81 is just above 0.80 threshold
    if (result.label === 'circle') {
      expect(result.confidence).toBeLessThan(0.5);
    }
  });
});
