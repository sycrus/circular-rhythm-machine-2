# Coordinate System

## Overview

All positions use a normalized coordinate space (0–1) relative to the calibration region. The origin (0,0) is top-left. The calibration center and track boundaries define how positions map to track indices. The sweep mode determines which spatial dimension the playhead moves along.

## Types

```ts
interface Point {
  x: number; // 0–1, normalized
  y: number; // 0–1, normalized
}

interface PolarCoordinate {
  radius: number;   // distance from calibration center (normalized)
  angle: number;    // radians, 0 = 3 o'clock, clockwise positive
}

type SweepMode = 'circular' | 'horizontal-lr' | 'horizontal-rl' | 'vertical-tb' | 'vertical-bt';

interface ObjectPosition {
  trackIndex: number | null;  // 0–7, or null if in dead zone
  // Exactly one of these is set, depending on sweep mode:
  angle: number | null;       // for circular: 0–2π
  xPosition: number | null;   // for horizontal: normalized x within track
  yPosition: number | null;   // for vertical: normalized y within track
}
```

## Coordinate Conversion Functions

### `cartesianToPolar(point: Point, center: Point): PolarCoordinate`

Convert screen-normalized cartesian coordinates to polar relative to the calibration center.

```
dx = point.x - center.x
dy = point.y - center.y
radius = sqrt(dx² + dy²)
angle = atan2(dy, dx)
```

### `getTrackIndex(radius: number, trackBoundaries: number[]): number | null`

Map a radial distance (circular mode) or axis position (linear mode) to a track index (0–7). Returns null for dead zones.

For circular mode, `trackBoundaries` are ring radii. For linear modes, they're band edge positions along the sweep axis.

```
if radius < INNER_DEAD_ZONE: return null
for i = 0..7:
  if radius < trackBoundaries[i]: return i
return null
```

### `getPositionForMode(point: Point, calibration: CalibrationData, mode: SweepMode): ObjectPosition`

The main mapping function. Converts a raw point to an ObjectPosition depending on sweep mode.

**Circular mode:**
```
polar = cartesianToPolar(point, calibration.center)
trackIndex = getTrackIndex(polar.radius, calibration.trackBoundaries)
return { trackIndex, angle: normalizeAngle(polar.angle), xPosition: null, yPosition: null }
```

**Horizontal mode (L→R or R→L):**
```
trackIndex = getTrackIndex(point.y, calibration.trackBoundaries)  // tracks are horizontal bands
xPos = point.x  // playhead moves along x-axis
return { trackIndex, angle: null, xPosition: xPos, yPosition: null }
```

**Vertical mode (T→B or B→T):**
```
trackIndex = getTrackIndex(point.x, calibration.trackBoundaries)  // tracks are vertical bands
yPos = point.y  // playhead moves along y-axis
return { trackIndex, angle: null, xPosition: null, yPosition: yPos }
```

Note: For linear modes, `trackBoundaries` are interpreted as band edge positions along the perpendicular axis (y for horizontal, x for vertical). In horizontal mode, track 0 is the topmost band; in vertical mode, track 0 is the leftmost band.

### `computePlayheadPosition(elapsed: number, bpm: number, mode: SweepMode): number`

Returns a normalized 0–1 position representing where the playhead is along its path.

**Circular**: `(elapsed / secondsPerBeat) % 1` — wraps continuously. Maps to angle via `phase * TWO_PI`.

**Horizontal L→R**: `(elapsed / secondsPerBeat) % 1` — ramps 0→1 then snaps back at beat boundary.

**Horizontal R→L**: `1 - ((elapsed / secondsPerBeat) % 1)` — same but reversed.

**Vertical T→B**: `(elapsed / secondsPerBeat) % 1` — ramps top to bottom.

**Vertical B→T**: `1 - ((elapsed / secondsPerBeat) % 1)` — same but reversed.

### `isPlayheadOverObject(playheadPos: number, object: ObjectPosition, mode: SweepMode, tolerance: number): boolean`

Check if the playhead overlaps an object.

**Circular**: `angularDistance(playheadAngle, object.angle) <= WEDGE_WIDTH / 2`

**Horizontal/vertical**: `abs(playheadPos - object.xPosition) <= tolerance` (or yPosition for vertical)

Where `tolerance` is a small normalized distance (default 0.02 = 2% of the sweep axis).

## Angle Utilities

### `normalizeAngle(angle: number): number`

Wrap any angle to [0, 2π).

### `angularDistance(a: number, b: number): number`

Shortest signed angular distance. Positive = a is clockwise from b.

### `isAngleInWedge(handAngle: number, objectAngle: number, wedgeWidth: number): boolean`

Check if hand angle is within the trigger wedge of an object angle.

## Constants

```ts
const TWO_PI = 2 * Math.PI;
const PI = Math.PI;
const WEDGE_WIDTH = Math.PI / 24;        // 7.5° for circular mode
const LINEAR_TOLERANCE = 0.02;           // 2% of axis width for linear modes
const INNER_DEAD_ZONE = 0.05;            // 5% of calibration area
const OUTER_DEAD_ZONE = 0.90;            // objects beyond 90% are ignored
const DEFAULT_TRACK_BOUNDARIES = [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78];
```

## Test Scenarios

1. `cartesianToPolar` center (0.5,0.5), point (0.7,0.5) → radius=0.2, angle=0
2. `cartesianToPolar` center (0.5,0.5), point (0.5,0.3) → radius=0.2, angle=π/2
3. `getTrackIndex` with radius at exact boundary → correct track
4. `getTrackIndex` with radius in dead zone → null
5. `getPositionForMode` circular: point at 3-o'clock on ring 2 → trackIndex=2, angle≈0
6. `getPositionForMode` horizontal: point at (0.7, 0.3) → trackIndex depends on y, xPosition=0.7
7. `getPositionForMode` vertical: point at (0.25, 0.6) → trackIndex depends on x, yPosition=0.6
8. `computePlayheadPosition` circular at 120 BPM, 250ms → 0.5 (π)
9. `computePlayheadPosition` horizontal L→R at 120 BPM, 250ms → 0.5
10. `computePlayheadPosition` horizontal R→L at 120 BPM, 250ms → 0.5 (reversed)
11. `isPlayheadOverObject` circular with hand at π, object at π+0.1 → true (within wedge)
12. `isPlayheadOverObject` linear with playhead at 0.5, object at 0.51 → true (within tolerance)
13. `isPlayheadOverObject` linear with playhead at 0.5, object at 0.6 → false (outside tolerance)
14. `angularDistance` across 0 boundary (350° to 10° = 20°)
