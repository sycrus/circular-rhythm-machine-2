# Calibration System

## Overview

Maps the physical track surface to normalized coordinates. The calibration defines the active region (center point or origin) and track boundaries. Calibration data persists in localStorage. The calibration UI adapts to the current sweep mode.

## Types

```ts
type SweepMode = 'circular' | 'horizontal-lr' | 'horizontal-rl' | 'vertical-tb' | 'vertical-bt';

interface CalibrationData {
  version: 2;
  sweepMode: SweepMode;
  centerX: number;             // normalized 0–1 (circular: circle center; linear: origin point)
  centerY: number;
  trackBoundaries: number[];   // length 8, monotonically increasing, normalized 0–1
  timestamp: number;
}

interface CalibrationStore {
  get(): CalibrationData | null;
  save(data: CalibrationData): void;
  clear(): void;
  hasCalibration(): boolean;
}
```

## Default Calibration

```ts
const DEFAULT_CALIBRATION: CalibrationData = {
  version: 2,
  sweepMode: 'circular',
  centerX: 0.5,
  centerY: 0.5,
  trackBoundaries: [0.15, 0.24, 0.33, 0.42, 0.51, 0.60, 0.69, 0.78],
  timestamp: 0,
};
```

Track boundaries are always interpreted as perpendicular distances from the origin:
- **Circular**: radial distances (rings)
- **Horizontal**: y-axis positions (horizontal bands)
- **Vertical**: x-axis positions (vertical bands)

## Calibration Flow (Universal)

Two steps, same regardless of sweep mode:

### Step 1: Set Origin

- Camera feed shown full-frame with crosshair cursor
- User clicks/taps the reference point:
  - **Circular**: center of the printed rings
  - **Horizontal**: top-left corner of the track area
  - **Vertical**: top-left corner of the track area
- A marker appears. User can re-click.
- "Next" proceeds.

### Step 2: Set Track Boundaries

- Camera feed overlaid with draggable track boundary lines
- **Circular**: 8 concentric rings, draggable at 3-o'clock
- **Horizontal**: 8 horizontal divider lines, draggable at right edge
- **Vertical**: 8 vertical divider lines, draggable at bottom edge
- Lines are constrained: each must be > previous line's position
- Minimum gap between tracks: 0.03 (prevents degenerate tracks)
- Live preview highlights the region between each pair of boundaries
- "Save" persists and returns to main view

## Validation

```ts
function validateCalibration(data: unknown): data is CalibrationData {
  if (!data || typeof data !== 'object') return false;
  if (data.version !== 2) return false;
  if (typeof data.centerX !== 'number' || data.centerX < 0 || data.centerX > 1) return false;
  if (typeof data.centerY !== 'number' || data.centerY < 0 || data.centerY > 1) return false;
  if (!Array.isArray(data.trackBoundaries) || data.trackBoundaries.length !== 8) return false;
  for (let i = 0; i < 8; i++) {
    if (typeof data.trackBoundaries[i] !== 'number') return false;
    if (data.trackBoundaries[i] < 0 || data.trackBoundaries[i] > 1) return false;
    if (i > 0 && data.trackBoundaries[i] <= data.trackBoundaries[i-1] + 0.02) return false;
  }
  return true;
}
```

## localStorage Key

```
crm2_calibration_v2
```

Versioned key to avoid conflicts with v1 data. On load, validate structure. On failure, fall back to defaults.

## Recalibration on Mode Switch

When the user switches sweep mode, the calibration data may become less meaningful (e.g., ring radii don't map cleanly to horizontal bands). The app does NOT force recalibration — it uses the existing trackBoundaries and just interprets them differently. The user can recalibrate if needed.

A subtle hint appears after mode switch: "Track boundaries were calibrated for circular mode. Recalibrate for best results with horizontal sweep."

## Edge Cases

- **No localStorage** (private browsing): Works for the session, lost on reload. No error.
- **Corrupted data**: Falls back to defaults with console warning.
- **Screen/camera resize**: Normalized coordinates survive. No recalibration needed.
- **Mode switch after calibration**: Track boundaries reinterpreted. Hint shown.
- **Version migration**: v1 data (old circular-only format) is detected and migrated to v2.
- **Very small calibration region**: If the user calibrates a tiny area, track boundaries are very close together. The minimum gap constraint (0.03) prevents unusable tracks.

## Test Scenarios

1. Save/load round-trip preserves all fields
2. `get()` with no stored data → null
3. `get()` with corrupted JSON → null (no throw)
4. Validation rejects non-monotonic boundaries
5. Validation rejects < 8 boundaries
6. Validation rejects boundaries outside [0,1]
7. `clear()` removes key from localStorage
8. `hasCalibration()` true after save, false after clear
9. Default calibration is valid according to validation
10. v1 data migration → upgraded to v2 format
