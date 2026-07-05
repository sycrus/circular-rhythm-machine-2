import { describe, it, expect } from 'vitest';
import {
  cartesianToPolar,
  getTrackIndex,
  getPositionForMode,
  computePlayheadPosition,
  computePlayheadAngle,
  isPlayheadOverObject,
  normalizeAngle,
  angularDistance,
  isAngleInWedge,
  TWO_PI,
  PI,
  WEDGE_WIDTH,
  LINEAR_TOLERANCE,
} from '../polar';
import type { CalibrationData, DetectedObject } from '../../types';

// ─── cartesianToPolar ───

describe('cartesianToPolar', () => {
  it('returns radius=0.2, angle=0 for point at 3-o\'clock', () => {
    const result = cartesianToPolar({ x: 0.7, y: 0.5 }, { x: 0.5, y: 0.5 });
    expect(result.radius).toBeCloseTo(0.2, 5);
    expect(result.angle).toBeCloseTo(0, 5);
  });

  it('returns correct angle for point at 6-o\'clock', () => {
    const result = cartesianToPolar({ x: 0.5, y: 0.7 }, { x: 0.5, y: 0.5 });
    expect(result.radius).toBeCloseTo(0.2, 5);
    expect(result.angle).toBeCloseTo(PI / 2, 5);
  });

  it('returns radius=0, angle=0 at center', () => {
    const result = cartesianToPolar({ x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 });
    expect(result.radius).toBe(0);
    expect(result.angle).toBe(0);
  });

  it('handles negative dx (point to the left of center)', () => {
    const result = cartesianToPolar({ x: 0.3, y: 0.5 }, { x: 0.5, y: 0.5 });
    expect(result.radius).toBeCloseTo(0.2, 5);
    expect(result.angle).toBeCloseTo(PI, 5);
  });
});

// ─── getTrackIndex ───

describe('getTrackIndex', () => {
  const boundaries = [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78];

  it('returns 0 for radius in first ring', () => {
    expect(getTrackIndex(0.12, boundaries)).toBe(0);
  });

  it('returns 3 for radius in fourth ring', () => {
    expect(getTrackIndex(0.38, boundaries)).toBe(3);
  });

  it('returns 7 for radius in outermost ring', () => {
    expect(getTrackIndex(0.75, boundaries)).toBe(7);
  });

  it('returns null for radius in inner dead zone', () => {
    expect(getTrackIndex(0.03, boundaries)).toBeNull();
  });

  it('returns null for radius outside outermost ring', () => {
    expect(getTrackIndex(0.85, boundaries)).toBeNull();
  });

  it('returns correct index for radius exactly at boundary edge', () => {
    // 0.15 is the boundary for ring 0; radius < 0.15 is ring 0
    expect(getTrackIndex(0.14, boundaries)).toBe(0);
    expect(getTrackIndex(0.15, boundaries)).toBe(1);
  });
});

// ─── getPositionForMode ───

describe('getPositionForMode', () => {
  const cal: CalibrationData = {
    version: 2,
    sweepMode: 'circular',
    centerX: 0.5,
    centerY: 0.5,
    trackBoundaries: [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78],
    timestamp: 0,
  };

  it('circular: maps point at 3-o\'clock to correct track and angle', () => {
    const pos = getPositionForMode({ x: 0.62, y: 0.5 }, cal, 'circular');
    expect(pos.trackIndex).toBe(0);
    expect(pos.angle).toBeCloseTo(0, 3);
    expect(pos.xPosition).toBeNull();
    expect(pos.yPosition).toBeNull();
  });

  it('horizontal: maps y position to track, x to xPosition', () => {
    const pos = getPositionForMode({ x: 0.7, y: 0.3 }, cal, 'horizontal-lr');
    expect(pos.trackIndex).not.toBeNull();
    expect(pos.xPosition).toBeCloseTo(0.7, 5);
    expect(pos.yPosition).toBeNull();
    expect(pos.angle).toBeNull();
  });

  it('vertical: maps x position to track, y to yPosition', () => {
    const pos = getPositionForMode({ x: 0.2, y: 0.6 }, cal, 'vertical-tb');
    expect(pos.trackIndex).not.toBeNull();
    expect(pos.yPosition).toBeCloseTo(0.6, 5);
    expect(pos.xPosition).toBeNull();
    expect(pos.angle).toBeNull();
  });

  it('returns null trackIndex for point in dead zone', () => {
    const pos = getPositionForMode({ x: 0.5, y: 0.5 }, cal, 'circular');
    expect(pos.trackIndex).toBeNull();
  });
});

// ─── computePlayheadPosition ───

describe('computePlayheadPosition', () => {
  it('returns 0 at start of beat (120 BPM, 0s)', () => {
    expect(computePlayheadPosition(0, 120, 'circular')).toBeCloseTo(0, 5);
  });

  it('returns 0.5 at half beat (120 BPM, 0.25s)', () => {
    expect(computePlayheadPosition(0.25, 120, 'circular')).toBeCloseTo(0.5, 5);
  });

  it('returns 0 at beat boundary (120 BPM, 0.5s)', () => {
    expect(computePlayheadPosition(0.5, 120, 'circular')).toBeCloseTo(0, 5);
  });

  it('horizontal-rl returns 1 at start (reversed)', () => {
    expect(computePlayheadPosition(0, 120, 'horizontal-rl')).toBeCloseTo(1, 5);
  });

  it('horizontal-rl returns 0.5 at half beat', () => {
    expect(computePlayheadPosition(0.25, 120, 'horizontal-rl')).toBeCloseTo(0.5, 5);
  });

  it('vertical-bt returns 1 at start (reversed)', () => {
    expect(computePlayheadPosition(0, 120, 'vertical-bt')).toBeCloseTo(1, 5);
  });

  it('60 BPM gives half the speed of 120 BPM', () => {
    const pos60 = computePlayheadPosition(0.25, 60, 'circular');
    expect(pos60).toBeCloseTo(0.25, 5); // half as far in same time
  });
});

// ─── computePlayheadAngle ───

describe('computePlayheadAngle', () => {
  it('converts 0 to 0 radians', () => {
    expect(computePlayheadAngle(0)).toBe(0);
  });

  it('converts 0.5 to PI radians', () => {
    expect(computePlayheadAngle(0.5)).toBeCloseTo(PI, 5);
  });

  it('converts 0.25 to PI/2 radians', () => {
    expect(computePlayheadAngle(0.25)).toBeCloseTo(PI / 2, 5);
  });
});

// ─── normalizeAngle ───

describe('normalizeAngle', () => {
  it('passes through angles in [0, 2π)', () => {
    expect(normalizeAngle(1.5)).toBe(1.5);
    expect(normalizeAngle(0)).toBe(0);
  });

  it('wraps negative angles', () => {
    expect(normalizeAngle(-PI / 2)).toBeCloseTo(3 * PI / 2, 5);
  });

  it('wraps angles above 2π', () => {
    expect(normalizeAngle(3 * PI)).toBeCloseTo(PI, 5);
  });
});

// ─── angularDistance ───

describe('angularDistance', () => {
  it('returns 0 for identical angles', () => {
    expect(angularDistance(1, 1)).toBe(0);
  });

  it('returns positive when a is clockwise from b', () => {
    // 0.2 rad clockwise
    expect(angularDistance(1.0, 0.8)).toBeCloseTo(0.2, 5);
  });

  it('returns negative when a is counter-clockwise from b', () => {
    expect(angularDistance(0.8, 1.0)).toBeCloseTo(-0.2, 5);
  });

  it('handles wrap-around at 0/2π boundary', () => {
    // 10° is 20° clockwise from 350° → positive
    const dist = angularDistance(
      (10 * Math.PI) / 180,
      (350 * Math.PI) / 180,
    );
    expect(dist).toBeCloseTo((20 * Math.PI) / 180, 5);
  });

  it('returns shortest path (never exceeds π)', () => {
    const dist = angularDistance(0, PI * 1.5);
    expect(Math.abs(dist)).toBeLessThanOrEqual(PI);
  });
});

// ─── isAngleInWedge ───

describe('isAngleInWedge', () => {
  const wedge = Math.PI / 24;

  it('returns true when hand is exactly at object angle', () => {
    expect(isAngleInWedge(1.0, 1.0, wedge)).toBe(true);
  });

  it('returns true when hand is within wedge', () => {
    expect(isAngleInWedge(1.0, 1.0 + wedge * 0.4, wedge)).toBe(true);
  });

  it('returns false when hand is outside wedge', () => {
    expect(isAngleInWedge(1.0, 1.0 + wedge * 0.6, wedge)).toBe(false);
  });

  it('handles boundary at 0/2π', () => {
    // object near 2π, hand near 0
    expect(isAngleInWedge(0.01, TWO_PI - 0.01, wedge)).toBe(true);
  });
});

// ─── isPlayheadOverObject ───

describe('isPlayheadOverObject', () => {
  it('circular: returns true when hand overlaps object angle', () => {
    // playheadPosition 0.159 → handAngle = 0.159 * 2π ≈ 1.0 rad
    const obj: Partial<DetectedObject> = { polarAngle: 1.0, xPosition: null, yPosition: null };
    expect(isPlayheadOverObject(1.0 / TWO_PI, obj as DetectedObject, 'circular', WEDGE_WIDTH)).toBe(true);
  });

  it('linear: returns true when playhead within tolerance of xPosition', () => {
    const obj: Partial<DetectedObject> = { xPosition: 0.5, polarAngle: null, yPosition: null };
    expect(isPlayheadOverObject(0.51, obj as DetectedObject, 'horizontal-lr', LINEAR_TOLERANCE)).toBe(true);
  });

  it('linear: returns false when playhead outside tolerance', () => {
    const obj: Partial<DetectedObject> = { xPosition: 0.5, polarAngle: null, yPosition: null };
    expect(isPlayheadOverObject(0.6, obj as DetectedObject, 'horizontal-lr', LINEAR_TOLERANCE)).toBe(false);
  });
});
