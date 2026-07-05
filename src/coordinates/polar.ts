import type { Point, PolarCoordinate, CalibrationData, SweepMode, DetectedObject } from '../types';

// ─── Constants ───

export const TWO_PI = 2 * Math.PI;
export const PI = Math.PI;
export const WEDGE_WIDTH = Math.PI / 24;       // 7.5 degrees
export const LINEAR_TOLERANCE = 0.02;           // 2% of axis width
export const INNER_DEAD_ZONE = 0.05;

// ─── cartesianToPolar ───

export function cartesianToPolar(point: Point, center: Point): PolarCoordinate {
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const radius = Math.sqrt(dx * dx + dy * dy);
  const angle = radius < 1e-10 ? 0 : Math.atan2(dy, dx);
  return { radius, angle };
}

// ─── getTrackIndex ───

export function getTrackIndex(
  position: number,
  boundaries: number[],
): number | null {
  if (position < INNER_DEAD_ZONE) return null;
  for (let i = 0; i < boundaries.length; i++) {
    if (position < boundaries[i]) return i;
  }
  return null;
}

// ─── getPositionForMode ───

export function getPositionForMode(
  point: Point,
  calibration: CalibrationData,
  mode: SweepMode,
): {
  trackIndex: number | null;
  angle: number | null;
  xPosition: number | null;
  yPosition: number | null;
} {
  switch (mode) {
    case 'circular': {
      const polar = cartesianToPolar(point, { x: calibration.centerX, y: calibration.centerY });
      const trackIndex = getTrackIndex(polar.radius, calibration.trackBoundaries);
      return {
        trackIndex,
        angle: normalizeAngle(polar.angle),
        xPosition: null,
        yPosition: null,
      };
    }
    case 'horizontal-lr':
    case 'horizontal-rl': {
      const trackIndex = getTrackIndex(point.y, calibration.trackBoundaries);
      return {
        trackIndex,
        angle: null,
        xPosition: point.x,
        yPosition: null,
      };
    }
    case 'vertical-tb':
    case 'vertical-bt': {
      const trackIndex = getTrackIndex(point.x, calibration.trackBoundaries);
      return {
        trackIndex,
        angle: null,
        xPosition: null,
        yPosition: point.y,
      };
    }
  }
}

// ─── computePlayheadPosition ───

export function computePlayheadPosition(
  elapsedSeconds: number,
  bpm: number,
  mode: SweepMode,
): number {
  const secondsPerBeat = 60 / bpm;
  const phase = (elapsedSeconds / secondsPerBeat) % 1;

  switch (mode) {
    case 'circular':
    case 'horizontal-lr':
    case 'vertical-tb':
      return phase;
    case 'horizontal-rl':
    case 'vertical-bt':
      return 1 - phase;
  }
}

// ─── computePlayheadAngle ───

export function computePlayheadAngle(playheadPosition: number): number {
  return playheadPosition * TWO_PI;
}

// ─── normalizeAngle ───

export function normalizeAngle(angle: number): number {
  return ((angle % TWO_PI) + TWO_PI) % TWO_PI;
}

// ─── angularDistance ───

export function angularDistance(a: number, b: number): number {
  let raw = normalizeAngle(a - b);
  if (raw > PI) raw -= TWO_PI;
  return raw;
}

// ─── isAngleInWedge ───

export function isAngleInWedge(
  handAngle: number,
  objectAngle: number,
  wedgeWidth: number,
): boolean {
  return Math.abs(angularDistance(handAngle, objectAngle)) <= wedgeWidth / 2;
}

// ─── isPlayheadOverObject ───

export function isPlayheadOverObject(
  playheadPosition: number,
  object: DetectedObject,
  mode: SweepMode,
  tolerance: number,
): boolean {
  switch (mode) {
    case 'circular': {
      if (object.polarAngle === null) return false;
      const handAngle = computePlayheadAngle(playheadPosition);
      return isAngleInWedge(handAngle, object.polarAngle, tolerance);
    }
    case 'horizontal-lr':
    case 'horizontal-rl': {
      if (object.xPosition === null) return false;
      return Math.abs(playheadPosition - object.xPosition) <= tolerance;
    }
    case 'vertical-tb':
    case 'vertical-bt': {
      if (object.yPosition === null) return false;
      return Math.abs(playheadPosition - object.yPosition) <= tolerance;
    }
  }
}
